#!/usr/bin/env node
/**
 * Защищённый LAN-прокси к DSH Web.
 *
 * DSH Web намеренно слушает только 127.0.0.1:3080 и требует браузерную
 * cookie. Этот прокси:
 *  - принимает подключения только в локальной сети;
 *  - пускает по одноразовому ключу из URL (потом ставит access-cookie);
 *  - добавляет подписанную DSH cookie для loopback-авторитета;
 *  - проксирует обычные запросы и WebSocket.
 *
 * Запуск: node scripts/dsh-lan-tunnel.mjs
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

const WORKSPACE = process.cwd();
const LAN_HOST = process.env.DSH_LAN_HOST ?? '192.168.1.50';
const LAN_PORT = Number(process.env.DSH_LAN_PORT ?? 3081);
const TARGET_HOST = '127.0.0.1';
const TARGET_PORT = Number(process.env.DSH_WEB_PORT ?? 3080);
const KEY_FILE = join(WORKSPACE, '.dsh-lan-key');

if (!existsSync(KEY_FILE)) writeFileSync(KEY_FILE, randomBytes(16).toString('hex'), { mode: 0o600 });
const ACCESS_KEY = readFileSync(KEY_FILE, 'utf8').trim();
const ACCESS_COOKIE = 'dsh-lan-access';

function pair(value) {
  return Buffer.from(value).toString('base64url');
}

function makeDshCookie() {
  const credentialsPath = process.env.DSH_CREDENTIALS_FILE ?? join(process.env.HOME ?? '/home/vlad', '.dsh', '.credentials.yaml');
  const credentials = parseYaml(readFileSync(credentialsPath, 'utf8'));
  const secretText = credentials?.records?.['client-connection/browser-session']?.payload?.secret;
  if (typeof secretText !== 'string') throw new Error('DSH browser-session secret not found');
  const secret = Buffer.from(secretText, 'base64url');
  if (secret.length !== 32) throw new Error('DSH browser-session secret has invalid length');
  const authority = `${TARGET_HOST}:${TARGET_PORT}`;
  const issuedAt = Date.now();
  const expiresAt = issuedAt + 7 * 24 * 60 * 60 * 1000;
  const body = pair(JSON.stringify({ version: 1, authority, issuedAt, expiresAt }));
  const signature = createHmac('sha256', secret).update(body).digest('base64url');
  const name = `dsh-auth-${createHash('sha256').update(authority).digest('base64url')}`;
  return `${name}=v1.${body}.${signature}`;
}

const dshCookie = makeDshCookie();

function cookieValue(header, name) {
  for (const segment of String(header ?? '').split(';')) {
    const at = segment.indexOf('=');
    if (at === -1 || segment.slice(0, at).trim() !== name) continue;
    return segment.slice(at + 1).trim();
  }
  return undefined;
}

function safeEqual(a, b) {
  const left = Buffer.from(a ?? '');
  const right = Buffer.from(b ?? '');
  return left.length === right.length && timingSafeEqual(left, right);
}

function authorized(req, url) {
  return safeEqual(url.searchParams.get('key'), ACCESS_KEY) || safeEqual(cookieValue(req.headers.cookie, ACCESS_COOKIE), ACCESS_KEY);
}

function upstreamCookie(cookieHeader) {
  const parts = String(cookieHeader ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .filter((part) => !part.startsWith(`${ACCESS_COOKIE}=`) && !part.startsWith('dsh-auth-'));
  return [...parts, dshCookie].join('; ');
}

function cleanUpstreamUrl(rawUrl) {
  // Не пересобираем URL через searchParams: DSH использует намеренно
  // необычные пути вида /plugins/??module&rev=... — их нельзя нормализовать.
  return rawUrl ?? '/';
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${LAN_HOST}:${LAN_PORT}`);
  const keyFromQuery = url.searchParams.get('key');
  const accessCookie = cookieValue(req.headers.cookie, ACCESS_COOKIE);

  if (req.method === 'GET' && url.pathname === '/' && safeEqual(keyFromQuery, ACCESS_KEY) && !safeEqual(accessCookie, ACCESS_KEY)) {
    res.writeHead(303, {
      Location: '/',
      'Set-Cookie': `${ACCESS_COOKIE}=${ACCESS_KEY}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`,
      'Cache-Control': 'no-store',
    });
    res.end();
    return;
  }
  if (!authorized(req, url)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end('DSH LAN access denied. Open the link with the access key.\n');
    return;
  }

  const upstreamHeaders = {
    ...req.headers,
    host: `${TARGET_HOST}:${TARGET_PORT}`,
    cookie: upstreamCookie(req.headers.cookie),
  };
  // Браузер считает origin LAN-адресом, а DSH проверяет его относительно
  // loopback Host. Прокси уже защищён access-cookie, поэтому убираем Origin.
  delete upstreamHeaders.origin;
  delete upstreamHeaders.referer;
  const upstream = httpRequest({
    host: TARGET_HOST,
    port: TARGET_PORT,
    method: req.method,
    path: cleanUpstreamUrl(req.url),
    headers: upstreamHeaders,
  }, (upstreamRes) => {
    res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
    upstreamRes.pipe(res);
  });
  upstream.on('error', (error) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`DSH Web unavailable: ${error.message}\n`);
    } else {
      res.destroy(error);
    }
  });
  req.pipe(upstream);
});

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', `http://${LAN_HOST}:${LAN_PORT}`);
  if (!authorized(req, url)) {
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  const upstream = connect(TARGET_PORT, TARGET_HOST, () => {
    const lines = [];
    for (let index = 0; index < req.rawHeaders.length; index += 2) {
      const name = req.rawHeaders[index];
      const value = req.rawHeaders[index + 1];
      const lower = name.toLowerCase();
      if (lower === 'host' || lower === 'cookie' || lower === 'origin' || lower === 'referer') continue;
      lines.push(`${name}: ${value}`);
    }
    lines.push(`Host: ${TARGET_HOST}:${TARGET_PORT}`);
    lines.push(`Cookie: ${upstreamCookie(req.headers.cookie)}`);
    upstream.write(`${req.method} ${cleanUpstreamUrl(req.url)} HTTP/1.1\r\n${lines.join('\r\n')}\r\n\r\n`);
    if (head.length) upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
});

server.listen(LAN_PORT, LAN_HOST, () => {
  console.log(`DSH LAN tunnel: http://${LAN_HOST}:${LAN_PORT}/?key=${ACCESS_KEY}`);
  console.log(`Access key saved to ${KEY_FILE}`);
});
