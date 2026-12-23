import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const previewDir = path.join(root, 'preview');
const port = Number(process.env.PREVIEW_PORT || 4180);
const apiTarget = process.env.API_TARGET || 'http://127.0.0.1:8787';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${port}`);
  if (url.pathname.startsWith('/api/')) {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const upstream = await fetch(`${apiTarget}${url.pathname}${url.search}`, {
        method: req.method,
        headers: {
          ...(req.headers.cookie ? { cookie: req.headers.cookie } : {}),
          ...(req.headers.authorization ? { authorization: req.headers.authorization } : {}),
          ...(req.headers['content-type'] ? { 'content-type': req.headers['content-type'] } : {}),
          ...(req.headers['stripe-signature'] ? { 'stripe-signature': req.headers['stripe-signature'] } : {}),
        },
        body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
      });
      res.statusCode = upstream.status;
      upstream.headers.forEach((value, key) => {
        if (key === 'transfer-encoding' || key === 'content-encoding' || key === 'content-length') return;
        res.setHeader(key, value);
      });
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('content-length', String(buffer.length));
      res.end(buffer);
    } catch (error) {
      res.statusCode = 502;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: 'api_unreachable', message: error instanceof Error ? error.message : 'API unreachable' }));
    }
    return;
  }

  const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
  let filePath = path.join(previewDir, relative);
  if (!filePath.startsWith(previewDir)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }
  if (!existsSync(filePath) || statSync(filePath).isDirectory()) filePath = path.join(previewDir, 'index.html');
  const ext = path.extname(filePath).toLowerCase();
  res.setHeader('content-type', MIME[ext] || 'application/octet-stream');
  res.setHeader('cache-control', 'no-cache');
  createReadStream(filePath).pipe(res);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Boostsplug preview storefront: http://127.0.0.1:${port} (API proxy -> ${apiTarget})`);
  console.log('Start the API in another terminal with: npm run dev:api');
});
