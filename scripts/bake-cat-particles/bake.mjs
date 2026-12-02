/**
 * Bake GLB cat models into particle data (src/assets/cats/<id>.bin).
 *
 * Usage:
 *   npm i --no-save puppeteer-core
 *   node scripts/bake-cat-particles/bake.mjs <glb-dir> <draco-dir> [ids] [count]
 *
 *   <glb-dir>    folder with 1.glb … 13.glb (originals were in public/3Dmodel, see git history:
 *                git show v0.2.0:public/3Dmodel/1.glb > 1.glb)
 *   <draco-dir>  folder with draco_decoder.js / .wasm / draco_wasm_wrapper.js
 *                (git show v0.2.0:public/draco/<file>)
 *   ids          comma list, default 1..13
 *   count        particles per cat, default 30000
 *
 * Needs Google Chrome installed (uses it headless with SwiftShader WebGL).
 */
import { build } from 'esbuild';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const [glbDir, dracoDir, idsArg = '1,2,3,4,5,6,7,8,9,10,11,12,13', countArg = '30000'] =
  process.argv.slice(2);
if (!glbDir || !dracoDir) {
  console.error(
    'usage: node scripts/bake-cat-particles/bake.mjs <glb-dir> <draco-dir> [ids] [count]',
  );
  process.exit(1);
}
const { default: puppeteer } = await import('puppeteer-core');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-bake-'));
await build({
  entryPoints: [path.join(here, 'bake-page.ts')],
  bundle: true,
  format: 'esm',
  outfile: path.join(work, 'bake.js'),
  alias: { three: path.join(root, 'node_modules/three') },
  logLevel: 'warning',
});
fs.writeFileSync(
  path.join(work, 'index.html'),
  '<!doctype html><html><body><script type="module" src="/bake.js"></script></body></html>',
);

const types = { '.js': 'text/javascript', '.wasm': 'application/wasm', '.html': 'text/html' };
const server = http
  .createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = url.startsWith('/glb/')
      ? path.join(glbDir, url.slice(5))
      : url.startsWith('/draco/')
        ? path.join(dracoDir, url.slice(7))
        : path.join(work, url === '/' ? 'index.html' : url);
    fs.readFile(file, (err, data) => {
      if (err) return res.writeHead(404).end();
      res.writeHead(200, {
        'Content-Type': types[path.extname(file)] ?? 'application/octet-stream',
      });
      res.end(data);
    });
  })
  .listen(0);
const port = server.address().port;

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
page.on('console', (m) => m.text().startsWith('cat ') && console.log(m.text()));
await page.goto(
  `http://localhost:${port}/?ids=${idsArg}&n=${countArg}${process.env.BAKE_DEBUG ? '&debug=1' : ''}${process.env.BAKE_WHISKERS ? '&whiskers=1' : ''}`,
);
await page.waitForFunction('window.__done === true', { timeout: 30 * 60 * 1000 });
const error = await page.evaluate(() => window.__error);
if (error) throw new Error(error);
const result = await page.evaluate(() => window.__result);
const outDir = path.join(root, 'src/assets/cats');
fs.mkdirSync(outDir, { recursive: true });
for (const [id, b64] of Object.entries(result)) {
  const buf = Buffer.from(b64, 'base64');
  fs.writeFileSync(path.join(outDir, `${id}.bin`), buf);
  console.log(`wrote src/assets/cats/${id}.bin (${(buf.length / 1024).toFixed(0)} KB)`);
}
await browser.close();
server.close();
fs.rmSync(work, { recursive: true, force: true });
