// Real /rush cold-stream test. Hold only the non-casting shopfront color texture.
// Run once per build: HOST_URL=http://127.0.0.1:PORT OUT=test-results/run node apps/web/bench/almaty-shadow-load.mjs
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const base = new URL(process.env.HOST_URL ?? 'http://127.0.0.1:3001');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)) throw Error('Local builds only');
const out = path.resolve(process.env.OUT ?? 'test-results/shadow-load');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM,
  args: process.env.SOFTWARE === '1' ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [] });
try {
  const page = await browser.newPage({viewport: {width: 1280, height: 720}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
  const errors = [], pending = new Set();
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => pending.add(r));
  for (const event of ['requestfailed', 'requestfinished']) page.on(event, r => pending.delete(r));
  const isShop = url => new URL(url).pathname === '/rush-art/dusk-glass.webp';
  const hold = Promise.withResolvers(), intercepted = Promise.withResolvers();
  await page.route('**/dusk-glass.webp', async route => { intercepted.resolve(); await hold.promise; await route.continue(); });
  await page.addInitScript(() => {
    const stats = { shadowDraws: 0, sceneDraws: 0, shadowPasses: 0, lastDraw: 0 };
    let fbo = null, square = false, counted = false;
    const proto = WebGL2RenderingContext.prototype;
    for (const method of ['bindFramebuffer', 'viewport', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const original = proto[method];
      proto[method] = function(...args) {
        if (method === 'bindFramebuffer' && (args[0] === this.FRAMEBUFFER || args[0] === this.DRAW_FRAMEBUFFER)) {
          if (fbo !== args[1]) counted = false;
          fbo = args[1];
        } else if (method === 'viewport') {
          square = args[2] === 1024 && args[3] === 1024;
        } else if (method.startsWith('draw')) {
          if (fbo && square) { if (!counted) stats.shadowPasses++; counted = true; stats.shadowDraws++; }
          if (!fbo) stats.sceneDraws++;
          stats.lastDraw = performance.now();
        }
        return original.apply(this, args);
      };
    }
    window.rushShadowStats = stats;
  });
  await page.goto(new URL('/rush?lang=en', base).href, { waitUntil: 'domcontentloaded' });
  await Promise.race([intercepted.promise, page.waitForTimeout(25000).then(() => {throw Error('Retail asset never requested');})]);
  await page.locator('.rush-world-markers i:not([hidden])').nth(3).waitFor();
  async function idle(ignoreShop) {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      const blocked = [...pending].filter(r => !ignoreShop || !isShop(r.url()));
      if (!blocked.length && await page.evaluate(() => window.rushShadowStats.sceneDraws && performance.now() - window.rushShadowStats.lastDraw > 500)) return;
      await page.waitForTimeout(100);
    }
    throw Error('Asset/render activity did not settle: ' + [...pending].map(r => r.url()));
  }
  await idle(true);
  const before = await page.evaluate(() => window.rushShadowStats);
  if (!before.shadowDraws) throw Error('Unable to identify 1024x1024 cached depth pass');
  const resumed = page.waitForResponse(r => isShop(r.url()) && r.ok());
  hold.resolve();
  await resumed;
  await page.waitForFunction(n => window.rushShadowStats.sceneDraws > n, before.sceneDraws);
  await idle(false);
  const after = await page.evaluate(() => window.rushShadowStats);
  const info = await page.locator('canvas').first().evaluate(canvas => {
    const gl = canvas.getContext('webgl2'), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return { drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null };
  });
  const result = { ...info, browser: browser.version(), errors, before, after, addedShadowPasses: after.shadowPasses-before.shadowPasses, addedShadowDraws: after.shadowDraws-before.shadowDraws, addedSceneDraws: after.sceneDraws-before.sceneDraws };
  await page.locator('canvas').first().screenshot({path: path.join(out, 'settled.png'), animations:'disabled'});
  await writeFile(path.join(out, 'shadow-load.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
  if (errors.length) throw Error(errors.join('\n'));
} finally { await browser.close(); }
