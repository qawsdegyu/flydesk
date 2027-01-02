/**
 * SkyDesk Production Web & Desktop App Builder (`npm run build:web`)
 *
 * Outputs a self-contained deployable folder (`web-dist/`) combining:
 *   - `/`              -> Official SkyDesk Brand Showcase & Dynamic Download Center
 *   - `/app/`          -> Standalone Desktop App (Microsoft Windows & MacBook)
 *   - `/manifest.json` & `/sw.js` -> Offline Desktop PWA pre-caching (bundles, NASA Earth, 5 MP3 sounds)
 *   - `/flight/<CODE>` -> Deep-Link Boarding Gate
 *   - `vercel.json` & `_redirects` -> Zero-config routing
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const websiteDir = path.join(root, 'website');
const outDir = path.join(root, 'web-dist');

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

console.log('[SkyDesk Build] 1/4 Exporting Desktop App bundle (Windows / MacBook)...');
execSync('npx expo export --platform web --output-dir dist', {
  cwd: root,
  stdio: 'inherit',
});

console.log('[SkyDesk Build] 2/4 Assembling Showcase + Desktop App web-dist/ folder...');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
copyRecursive(websiteDir, outDir);

const rawEnvOrigin = (process.env.EXPO_PUBLIC_APP_WEB_URL || '').trim();
const vercelProdUrl = (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || '').trim();
const isSingleValidHttpsUrl = /^https:\/\/[a-z0-9.-]+\/?$/i.test(rawEnvOrigin) && !rawEnvOrigin.includes('skydesk.app');
const siteOrigin = (
  isSingleValidHttpsUrl
    ? rawEnvOrigin
    : vercelProdUrl
      ? `https://${vercelProdUrl.replace(/^https?:\/\//, '')}`
      : 'https://www.flydesk.site'
).replace(/\/+$/, '');

for (const seoFile of ['index.html', 'robots.txt', 'sitemap.xml', 'llms.txt']) {
  const targetPath = path.join(outDir, seoFile);
  if (fs.existsSync(targetPath)) {
    const updated = fs.readFileSync(targetPath, 'utf8')
      .replaceAll('https://skydesk.app', siteOrigin)
      .replaceAll('https://flydesk.site', siteOrigin);
    fs.writeFileSync(targetPath, updated, 'utf8');
  }
}

for (const entry of fs.readdirSync(distDir)) {
  if (entry === 'index.html' || entry === 'metadata.json') continue;
  copyRecursive(path.join(distDir, entry), path.join(outDir, entry));
}

const appOutDir = path.join(outDir, 'app');
fs.mkdirSync(appOutDir, { recursive: true });
let appHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
appHtml = appHtml
  .replace('<html lang="en">', '<html lang="ar" dir="rtl">')
  .replace(
    '</head>',
    `  <link rel="manifest" href="/manifest.json" />
  <link rel="apple-touch-icon" href="/logo.png" />
  <meta name="theme-color" content="#0B0D12" />
  <meta name="description" content="SkyDesk Desktop — تطبيق التركيز وكوكب الأرض ثلاثي الأبعاد لـ Microsoft Windows و MacBook." />
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('/sw.js').catch(function () {});
      });
    }
  </script>
</head>`
  );
fs.writeFileSync(path.join(appOutDir, 'index.html'), appHtml, 'utf8');

// Also emit static /admin/index.html so direct Chrome Admin routing works cleanly on every host
const adminOutDir = path.join(outDir, 'admin');
fs.mkdirSync(adminOutDir, { recursive: true });
fs.writeFileSync(path.join(adminOutDir, 'index.html'), appHtml, 'utf8');

console.log('[SkyDesk Build] 3/4 Generating Desktop Manifest & Full-Offline Service Worker...');
const manifest = {
  id: '/app/',
  name: 'SkyDesk Desktop — سكاي ديسك',
  short_name: 'SkyDesk',
  description: 'تطبيق SkyDesk للدراسة والتركيز عبر كوكب الأرض ثلاثي الأبعاد على Windows و MacBook.',
  lang: 'ar',
  dir: 'rtl',
  start_url: '/app/?source=desktop',
  scope: '/',
  display: 'standalone',
  display_override: ['window-controls-overlay', 'standalone'],
  orientation: 'any',
  theme_color: '#080A0F',
  background_color: '#080A0F',
  categories: ['education', 'productivity'],
  icons: [
    { src: '/logo.png', sizes: '1024x1024', type: 'image/png', purpose: 'any' },
    { src: '/logo.png', sizes: '1024x1024', type: 'image/png', purpose: 'maskable' },
  ],
};
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

const precacheSet = new Set(['/', '/app/', '/admin', '/logo.png', '/manifest.json']);
function collectAssetsForPrecache(dirPath, urlPrefix) {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath)) {
    const full = path.join(dirPath, entry);
    const rel = `${urlPrefix}/${entry}`.replace(/\\/g, '/');
    if (fs.statSync(full).isDirectory()) {
      collectAssetsForPrecache(full, rel);
    } else if (!entry.endsWith('.map')) {
      precacheSet.add(rel);
    }
  }
}
collectAssetsForPrecache(path.join(outDir, '_expo', 'static'), '/_expo/static');
collectAssetsForPrecache(path.join(outDir, 'assets'), '/assets');
collectAssetsForPrecache(path.join(outDir, 'textures'), '/textures');
collectAssetsForPrecache(path.join(outDir, 'vendor'), '/vendor');

const swCode = `const CACHE_NAME = 'skydesk-desktop-v4';
const PRECACHE_URLS = ${JSON.stringify(Array.from(precacheSet), null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(PRECACHE_URLS.map((u) => cache.add(u)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (
    url.pathname.startsWith('/_expo/static/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/textures/') ||
    url.pathname.startsWith('/vendor/')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(url.pathname.startsWith('/app') || url.pathname.startsWith('/admin') ? '/app/' : '/'))
    );
  }
});
`;
fs.writeFileSync(path.join(outDir, 'sw.js'), swCode, 'utf8');

console.log('[SkyDesk Build] 4/4 Writing Vercel, Cloudflare Pages & Netlify routing configs...');
const vercelConfig = {
  cleanUrls: true,
  headers: [
    {
      source: '/(_expo|assets|textures|vendor)/(.*)',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    },
    { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    {
      source: '/.well-known/assetlinks.json',
      headers: [
        { key: 'Content-Type', value: 'application/json; charset=utf-8' },
        { key: 'Cache-Control', value: 'public, max-age=300' },
      ],
    },
  ],
  rewrites: [
    { source: '/app', destination: '/app/' },
    { source: '/app/(.*)', destination: '/app/' },
    { source: '/admin', destination: '/admin/' },
    { source: '/admin/(.*)', destination: '/admin/' },
    { source: '/privacy', destination: '/privacy.html' },
    { source: '/terms', destination: '/terms.html' },
    { source: '/flight/(.*)', destination: '/' },
    { source: '/room/(.*)', destination: '/' },
    { source: '/invite', destination: '/' },
  ],
};
fs.writeFileSync(path.join(outDir, 'vercel.json'), JSON.stringify(vercelConfig, null, 2), 'utf8');

const redirects = [
  '/app/*       /app/index.html  200',
  '/admin       /app/index.html  200',
  '/admin/*     /app/index.html  200',
  '/flight/*    /index.html      200',
  '/room/*      /index.html      200',
  '/invite      /index.html      200',
].join('\n');
fs.writeFileSync(path.join(outDir, '_redirects'), redirects + '\n', 'utf8');

console.log('\n[SkyDesk Build] Ready at web-dist/');
console.log('  - Brand Showcase Website:    /');
console.log('  - Windows & Mac Desktop App: /app/ (+ /manifest.json + /sw.js)');
console.log('  - Direct Chrome Admin Panel: /admin');
