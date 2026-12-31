#!/usr/bin/env node
/**
 * Minimal Playwright smoke-screen capture for Quest UI pages.
 * Usage: node capture_visual_qa.mjs --url http://127.0.0.1:3100 --out visual-qa
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const get = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const url = get('url', 'http://127.0.0.1:3100');
const out = path.resolve(get('out', 'visual-qa'));
const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
];

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const report = { url, generatedAt: new Date().toISOString(), viewports: [] };
for (const viewport of viewports) {
  const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    bodyText: (document.body.innerText || '').slice(0, 3000),
  }));
  const file = path.join(out, `${viewport.name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  report.viewports.push({ ...viewport, file, overflowX: metrics.scrollWidth > metrics.innerWidth + 1, errors, metrics });
  await page.close();
}
await browser.close();
await writeFile(path.join(out, 'visual-qa.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ out, report: path.join(out, 'visual-qa.json'), viewports: report.viewports.map((v) => ({ name: v.name, file: v.file, overflowX: v.overflowX, errors: v.errors.length })) }, null, 2));
