#!/usr/bin/env node
/**
 * Headless driver for the optional Sprite Extractor browser tool.
 *
 * Usage:
 *   node .dsh/skills/sprite-sheet-extractor/scripts/extract-sprites.mjs \
 *     --input sheet.png --out sprites [--alpha 10] [--min 30] [--mode shape|bounding-box]
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const toolPath = path.resolve(here, '../assets/sprite-extractor.html');

const args = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const arg = process.argv[i];
  if (!arg.startsWith('--')) continue;
  const key = arg.slice(2);
  const value = process.argv[i + 1]?.startsWith('--') ? true : process.argv[++i];
  args[key] = value;
}
const input = path.resolve(String(args.input ?? ''));
const outDir = path.resolve(String(args.out ?? './sprites'));
if (!args.input) {
  console.error('Usage: extract-sprites.mjs --input <sheet> --out <dir> [--alpha 10] [--min 30] [--mode shape|bounding-box]');
  process.exit(1);
}
if (!existsSync(input)) {
  console.error(`Input not found: ${input}`);
  process.exit(1);
}
const alpha = Number(args.alpha ?? 10);
const minSize = Number(args.min ?? 30);
const mode = String(args.mode ?? 'shape');
if (!['shape', 'bounding-box'].includes(mode)) {
  console.error('--mode must be "shape" or "bounding-box"');
  process.exit(1);
}

const localBrowsers = path.resolve(process.cwd(), '.browsers');
if (existsSync(localBrowsers) && !process.env.PLAYWRIGHT_BROWSERS_PATH) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers;
}
const { chromium } = await import('playwright');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ acceptDownloads: true });
  // The extractor's CDN assets are purely cosmetic; block them so the tool
  // also works offline and does not wait for external requests.
  await page.route(/^https?:\/\//, (route) => route.abort());
  await page.goto(pathToFileURL(toolPath).href, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#fileInput', { state: 'attached' });

  await page.locator('#settings-toggle').click();
  await page.evaluate(({ alpha: a, min: m, mode: extractionMode }) => {
    const alphaInput = document.getElementById('alpha-threshold-modal');
    const minInput = document.getElementById('min-size-modal');
    if (alphaInput) {
      alphaInput.value = String(a);
      alphaInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (minInput) {
      minInput.value = String(m);
      minInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const radio = document.querySelector(`input[name="extraction-mode-modal"][value="${extractionMode}"]`);
    if (radio) {
      radio.checked = true;
      radio.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, { alpha, min: minSize, mode });
  await page.locator('#apply-settings-btn').click();

  await page.locator('#fileInput').setInputFiles(input);
  await page.waitForFunction(() => {
    const output = document.querySelector('#output-container');
    const count = Number(document.querySelector('#sprite-count')?.textContent ?? '0');
    return Boolean(output && !output.classList.contains('hidden') && count > 0);
  }, null, { timeout: 60_000 });
  const count = Number(await page.locator('#sprite-count').textContent());
  await page.waitForFunction((expected) => document.querySelectorAll('#output .download-btn').length >= expected, count, { timeout: 10_000 });

  const sprites = await page.$$eval('#output .download-btn', (links) => links.map((link, index) => ({
    name: link.getAttribute('download') || `sprite_${index + 1}.png`,
    href: link.getAttribute('href') || '',
  })));
  mkdirSync(outDir, { recursive: true });
  const written = [];
  for (const [index, sprite] of sprites.entries()) {
    const prefix = sprite.href.slice(sprite.href.indexOf(',') + 1);
    if (!sprite.href.startsWith('data:image/png;base64,') || !prefix) continue;
    const target = path.join(outDir, sprite.name || `sprite_${index + 1}.png`);
    writeFileSync(target, Buffer.from(prefix, 'base64'));
    written.push(target);
  }
  console.log(JSON.stringify({ input, output: outDir, count, files: written }, null, 2));
  if (written.length === 0) process.exitCode = 1;
} finally {
  await browser.close();
}
