// Local static server for development and tests (127.0.0.1 only). Sends the security headers
// recommended for production hosting (see SECURITY.md) so they can be verified passively.
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PUBLIC = ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons'];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
};
export const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";
const HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

// { githubPagesLike: true } (tests only) mimics GitHub Pages: no CSP / anti-framing headers at all.
export function createServer({ githubPagesLike = false } = {}) {
  const headers = githubPagesLike ? {} : HEADERS;
  return http.createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD', ...headers }).end();
        return;
      }
      const url = new URL(req.url, 'http://localhost');
      let rel;
      try {
        rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', ...headers }).end('Bad request');
        return;
      }
      rel = normalize(rel);
      const top = rel.split(sep)[0];
      const file = join(ROOT, rel);
      if (!PUBLIC.includes(top) || !file.startsWith(ROOT + sep) || rel.includes('\0')) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...headers }).end('Not found');
        return;
      }
      const st = await stat(file).catch(() => null);
      if (!st || !st.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...headers }).end('Not found');
        return;
      }
      let body = await readFile(file);
      const cache = rel === 'sw.js' || rel === 'index.html' ? 'no-cache' : 'public, max-age=300';
      const type = TYPES[extname(file)] || 'application/octet-stream';
      const extra = { Vary: 'Accept-Encoding' };
      if (!type.startsWith('image/png') && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
        body = gzipSync(body);
        extra['Content-Encoding'] = 'gzip';
      }
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache, ...extra, ...headers });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', ...headers }).end('Server error');
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  createServer().listen(port, '127.0.0.1', () => console.log(`SENTINEL on http://127.0.0.1:${port}/`));
}
