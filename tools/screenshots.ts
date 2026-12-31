// Takes the pictures for both READMEs: `npm run build && npm run screenshots`
// (needs Google Chrome). The results are committed, in docs/screenshots/. The
// races are real ones, only a bot drives.

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { preview } from 'vite';
import type { App } from '../src/ui/app.ts';

declare global {
  var kuluar: App;
}

const ROOT = resolve(import.meta.dirname, '..');
const PORT = 4195;
const URL_ = `http://localhost:${PORT}/kuluar/`;

const server = await preview({ root: ROOT, preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] });
try {
  await Promise.all((['uk', 'en'] as const).flatMap((language) => {
    const dir = resolve(ROOT, 'docs/screenshots', language);
    mkdirSync(dir, { recursive: true });
    const open = async (seed: number): Promise<Page> => {
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: language === 'uk' ? 'uk-UA' : 'en-GB' })).newPage();
      await page.goto(`${URL_}?seed=${seed}&land=karpaty&level=1`);
      await page.waitForFunction(() => globalThis.kuluar?.ready && kuluar.screen === 'scout' && !document.querySelector<HTMLElement>('.labels')!.hidden);
      await page.evaluate(() => {
        const { tiers, passes, routes } = kuluar.hill!.plan;
        // The labels stand band after band, each from side to side.
        const order = tiers.flatMap((_, k) => passes.filter((p) => p.tier === k).sort((a, b) => a.x - b.x)).map((p) => p.i);
        for (const i of routes[0]!.slice(1, 4)) document.querySelectorAll<HTMLElement>('.pass')[order.indexOf(i)]?.click();
      });
      await page.waitForTimeout(400);
      return page;
    };
    const go = (page: Page, rush: number): Promise<void> => page.evaluate((n) => {
      kuluar.auto = true;
      kuluar.rush = n;
      kuluar.go();
    }, rush);
    return [
      // Four friends who took different ways.
      open(29).then(async (page) => {
        await page.screenshot({ path: `${dir}/scout.png` });
        await go(page, 8);
        await page.waitForFunction(() => kuluar.screen === 'result', null, { timeout: 60_000 });
        await page.waitForTimeout(8200);
        await page.screenshot({ path: `${dir}/result.png` });
      }),
      // Into the forest behind Dzvinka.
      open(12).then(async (page) => {
        await go(page, 1);
        await page.waitForFunction(() => (kuluar.ride?.b.t ?? 0) > 14.6, null, { timeout: 60_000, polling: 'raf' });
        await page.screenshot({ path: `${dir}/ride.png` });
      }),
    ];
  }));
} finally {
  await browser.close();
  await server.close();
}
