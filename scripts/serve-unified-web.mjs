/**
 * Local preview server for SkyDesk Showcase & Windows/Mac Desktop App (`npm run serve:web`)
 * Serves `web-dist/` on http://127.0.0.1:8088.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT || 8088);
const root = path.resolve(process.cwd(), 'web-dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

if (!fs.existsSync(root)) {
  console.error('web-dist/ not found. Run `npm run build:web` first.');
  process.exit(1);
}

http
  .createServer((req, res) => {
    const rawPath = (req.url || '/').split('?')[0];
    const cleanPath = decodeURIComponent(rawPath);

    let filePath = path.join(root, cleanPath === '/' ? 'index.html' : cleanPath);

    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      const idx = path.join(filePath, 'index.html');
      if (fs.existsSync(idx)) filePath = idx;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      if (
        cleanPath === '/app' ||
        cleanPath.startsWith('/app/') ||
        cleanPath === '/admin' ||
        cleanPath.startsWith('/admin/')
      ) {
        filePath = path.join(root, 'app', 'index.html');
      } else {
        filePath = path.join(root, 'index.html');
      }
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    fs.createReadStream(filePath).pipe(res);
  })
  .listen(PORT, '127.0.0.1', () => {
    console.log(`SKYDESK_WEB_SERVER_READY http://127.0.0.1:${PORT}`);
    console.log(`  Showcase:     http://127.0.0.1:${PORT}/`);
    console.log(`  Desktop App:  http://127.0.0.1:${PORT}/app/`);
    console.log(`  Admin Panel:  http://127.0.0.1:${PORT}/admin`);
    console.log(`  Gate Test:    http://127.0.0.1:${PORT}/flight/SKY777`);
  });
