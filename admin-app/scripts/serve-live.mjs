/**
 * Local "live data" preview of Pixora Admin in a browser.
 *
 * Serves the web export in dist-live/ and forwards /api/* to the website
 * running on this computer (default http://localhost:3000), which reads the
 * real database. Same origin for both, so no CORS setup is needed.
 *
 *   EXPO_PUBLIC_API_URL=http://localhost:8091 npx expo export --platform web --output-dir dist-live
 *   node scripts/serve-live.mjs            (then open http://localhost:8091)
 *
 * Development only. The phone app talks to the live website directly.
 */
import { createServer, request as httpRequest } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const PORT = Number(process.env.PORT || 8091);
const API = new URL(process.env.API_TARGET || 'http://localhost:3000');
const ROOT = resolve(process.argv[2] || 'dist-live');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.map': 'application/json',
};

function serveFile(res, file) {
  res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
}

createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);

  if (url.pathname.startsWith('/api/')) {
    const upstream = httpRequest(
      { hostname: API.hostname, port: API.port, path: url.pathname + url.search, method: req.method, headers: { ...req.headers, host: API.host } },
      (up) => { res.writeHead(up.statusCode || 502, up.headers); up.pipe(res); },
    );
    upstream.on('error', () => {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: `The website is not running on ${API.origin}.` }));
    });
    req.pipe(upstream);
    return;
  }

  const safe = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
  const file = join(ROOT, safe);
  if (file.startsWith(ROOT) && existsSync(file) && statSync(file).isFile()) return serveFile(res, file);
  return serveFile(res, join(ROOT, 'index.html')); // single-page app routes
}).listen(PORT, () => {
  console.log(`Pixora Admin (live data) on http://localhost:${PORT} → API ${API.origin}`);
});
