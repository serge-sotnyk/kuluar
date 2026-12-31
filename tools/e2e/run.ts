// Plays the built game in Chrome from the first menu to the end: a race and a
// whole cup with the keyboard, the mouse, a finger, and only the arrows, OK
// and Back of a TV remote. A bot inside the page says what a good driver would
// press; this script presses it with real events of the browser. Screenshots
// go to .e2e/. Run after `npm run build`; needs Chrome.
//
//   npm run e2e              everything
//   npm run e2e -- remote    one of keyboard, mouse, touch, remote, screens, edges, webgl, offline

import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { preview } from 'vite';
import type { App } from '../../src/ui/app.ts';

declare global {
  // The page puts it there: src/main.ts.
  var kuluar: App;
}

const PORT = 4187;
const URL_ = `http://localhost:${PORT}/kuluar/`;
const OUT = resolve(import.meta.dirname, '../../.e2e');
/** The rides go faster than life. */
const RUSH = 4;
const PATIENCE = 40_000;

type Screen = App['screen'];
interface Drive { /** Presses what is needed now. */ press(c: { e: number; brake: boolean; hop: boolean }): Promise<void>; /** Lets everything go. */ idle(): Promise<void> }

class Player {
  problems: string[] = [];
  constructor(readonly name: string, readonly page: Page) {
    page.on('pageerror', (e) => this.problems.push(`error on the page: ${e.message}`));
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && this.problems.push(`console: ${m.text()}`));
    page.on('request', (r) => {
      if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) this.problems.push(`asks another server: ${r.url()}`);
    });
  }

  async open(query = ''): Promise<void> {
    // tsx names the functions inside `evaluate` with a helper that the page does not have.
    await this.page.addInitScript('globalThis.__name = (f) => f');
    await this.page.goto(URL_ + query);
    await this.page.waitForFunction(() => globalThis.kuluar?.ready, null, { timeout: PATIENCE });
  }
  async screen(...want: Screen[]): Promise<void> {
    await this.page.waitForFunction((w) => w.includes(kuluar.screen) && document.querySelector<HTMLElement>('.notice')!.hidden, want, { timeout: PATIENCE });
    if (!want.includes('scout')) return;
    // The labels come with their mountain and take their places with the next picture.
    await this.page.waitForFunction(() => !document.querySelector<HTMLElement>('.labels')!.hidden, null, { timeout: PATIENCE });
    await this.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  }
  /** A picture of the screen, and a look for words that do not fit. */
  async shot(what: string): Promise<void> {
    await this.page.waitForTimeout(180);
    const bad = await this.page.evaluate(() => {
      const out: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('.panel *, .corner *, .pads *, .hud *, .labels *, .notice')) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const about = `${el.className || el.tagName} “${(el.textContent ?? '').trim().slice(0, 24)}”`;
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`outside the screen: ${about}`);
        if (getComputedStyle(el).display !== 'inline' && el.scrollWidth > el.clientWidth + 2 && !el.querySelector('.flag') && !el.classList.contains('labels')) out.push(`does not fit: ${about}`);
      }
      const labels = [...document.querySelectorAll<HTMLElement>('.pass')].map((el) => ({ el, r: el.getBoundingClientRect() }));
      labels.forEach((a, i) => labels.slice(0, i).forEach((b) => {
        const [w, h] = [Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)];
        if (w > 3 && h > 3) out.push(`one label covers another: “${a.el.textContent}” and “${b.el.textContent}”`);
      }));
      if (document.documentElement.scrollHeight > innerHeight + 1) out.push('the page scrolls');
      return [...new Set(out)].slice(0, 5);
    });
    this.problems.push(...bad.map((b) => `${what}: ${b}`));
    await this.page.screenshot({ path: `${OUT}/${this.name}-${what}.png` });
  }

  /** From the countdown to the table. */
  async ride(drive: Drive, picture = ''): Promise<void> {
    const { page } = this;
    await page.evaluate((r) => (kuluar.rush = r), RUSH);
    let shown = !picture;
    const from = Date.now();
    let [last, pace] = [from, 80];
    for (;;) {
      // On a busy computer the commands come late, and a bot with late hands only swings from side to side: go slower then.
      pace += (Math.min(Date.now() - last, 1000) - pace) * 0.2;
      last = Date.now();
      const rush = Math.max(1, Math.min(RUSH, Math.round(320 / pace)));
      const now = await page.evaluate((n) => ((kuluar.rush = n), { on: kuluar.screen === 'ride', waits: (kuluar.ride?.wait ?? 0) > 0, t: kuluar.ride?.b.t ?? 0, done: (kuluar.ride?.b.done ?? 0) > 0, c: kuluar.advice() }), rush);
      if (!now.on) break;
      if (!now.waits && !now.done) await drive.press(now.c);
      else await drive.idle();
      if (!shown && now.t > 7) {
        shown = true;
        await page.screenshot({ path: `${OUT}/${this.name}-${picture}.png` });
        // How it looks has been seen: the rest goes faster with the plain picture.
        await page.evaluate(() => kuluar.change({ picture: 'plain' }));
      }
      if (Date.now() - from > PATIENCE) throw new Error('the descent does not end');
    }
    await drive.idle();
    await page.waitForTimeout(750); // presses right after the finish are not heard
  }
  async result(): Promise<{ place: number; t: number; falls: number }> {
    await this.screen('result');
    return this.page.evaluate(() => {
      const f = kuluar.finish!;
      const me = f.rows.find((r) => r.me)!;
      return { place: f.place, t: me.t, falls: me.falls };
    });
  }
  say(text: string): void {
    console.log(`  ${this.name}: ${text}`);
  }
}

/** Keys that are held down and let go only when that changes. */
function keys(page: Page, names: { left: string; right: string; brake: string; hop: string }): Drive {
  const held = new Set<string>();
  const set = async (key: string, on: boolean): Promise<void> => {
    if (held.has(key) === on) return;
    if (on) held.add(key);
    else held.delete(key);
    await (on ? page.keyboard.down(key) : page.keyboard.up(key));
  };
  return {
    async press({ e, brake, hop }) {
      await set(names.left, e < -0.35);
      await set(names.right, e > 0.35);
      await set(names.brake, brake);
      await set(names.hop, hop);
    },
    async idle() {
      for (const k of [...held]) await set(k, false);
    },
  };
}

function mouse(page: Page, x0: number, y0: number): Drive {
  const held = new Set<'left' | 'right'>();
  const set = async (button: 'left' | 'right', on: boolean): Promise<void> => {
    if (held.has(button) === on) return;
    if (on) held.add(button);
    else held.delete(button);
    await (on ? page.mouse.down({ button }) : page.mouse.up({ button }));
  };
  return {
    async press({ e, brake, hop }) {
      // Beyond the edge of the window nobody sees the mouse.
      const room = e < 0 ? x0 - 2 : page.viewportSize()!.width - 2 - x0;
      await page.mouse.move(x0 + e * Math.min(158, room), y0);
      await set('left', hop);
      await set('right', brake);
    },
    async idle() {
      await set('left', false);
      await set('right', false);
    },
  };
}

async function finger(page: Page): Promise<Drive & { tap(selector: string): Promise<void> }> {
  const cdp = await page.context().newCDPSession(page);
  const spot = async (selector: string): Promise<{ x: number; y: number }> => {
    const r = (await page.locator(selector).first().boundingBox())!;
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  const size = page.viewportSize()!;
  const home = { x: size.width / 2, y: size.height * 0.62 };
  let pads: { brake: { x: number; y: number }; hop: { x: number; y: number } } | null = null;
  const on = new Map<number, { x: number; y: number }>();
  const send = (type: 'touchStart' | 'touchMove'): Promise<unknown> => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...on].map(([id, p]) => ({ id, ...p })) });
  const set = async (id: number, p: { x: number; y: number } | null): Promise<void> => {
    if (p && !on.has(id)) {
      on.set(id, p);
      await send('touchStart');
    } else if (!p && on.has(id)) {
      const was = on.get(id)!;
      on.delete(id);
      // The event tells which finger goes up, not which ones stay.
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, ...was }] });
    }
  };
  return {
    async press({ e, brake, hop }) {
      pads ??= { brake: await spot('.pads button:first-child'), hop: await spot('.pads button:last-child') };
      await set(1, home);
      on.set(1, { x: home.x + e * 64, y: home.y });
      await send('touchMove');
      await set(2, brake ? pads.brake : null);
      await set(3, hop ? pads.hop : null);
    },
    async idle() {
      for (const id of [...on.keys()]) await set(id, null);
    },
    async tap(selector) {
      const p = await spot(selector);
      await page.touchscreen.tap(p.x, p.y);
    },
  };
}

/** Everything the four ways of control have in common: a race, once more, and a cup. */
interface Way {
  drive: Drive;
  /** Presses a button of the menu. */
  button(selector: string): Promise<void>;
  /** Sets this many flags on the mountain. */
  flags(n: number): Promise<void>;
  go(): Promise<void>;
}

const RACE = '.modes .entry:nth-child(1)';
const CUP = '.modes .entry:nth-child(2)';
const MAIN = '.sheet .main';

async function story(p: Player, way: Way): Promise<void> {
  const { page } = p;
  await p.screen('home');
  await p.shot('1-home');
  await way.button(RACE);
  await p.screen('ask');
  await way.button('.sheet .button:not(.main)');
  await p.screen('scout');
  await way.flags(2);
  const flags = await page.locator('.pass[aria-pressed="true"]').count();
  if (flags !== 2) p.problems.push(`${flags} flags instead of 2`);
  await p.shot('2-scout');
  await way.go();
  await p.screen('ride');
  await p.ride(way.drive, '3-ride');
  const first = await p.result();
  p.say(`race: place ${first.place}, ${first.t.toFixed(1)} s, ${first.falls} falls`);
  await page.waitForTimeout(2500);
  await p.shot('4-result');
  await way.button(MAIN); // again, with the ghost
  await p.screen('ride');
  if (!(await page.evaluate(() => kuluar.ride!.ghost !== null))) p.problems.push('no ghost on the second descent');
  await page.keyboard.press('Escape');
  await p.screen('pause');
  await p.shot('5-pause');
  await page.keyboard.press('Escape');
  await p.screen('ride');
  await p.ride(way.drive);
  await p.result();
  await page.keyboard.press('Escape');
  await p.screen('home');

  await way.button(CUP);
  for (let i = 0; i < 6; i++) {
    await p.screen('scout');
    if (i === 1) await p.shot('6-cup');
    if (i === 3) {
      // The cup waits where it was, also after the page has been closed.
      await page.reload();
      await page.waitForFunction(() => globalThis.kuluar?.ready, null, { timeout: PATIENCE });
      await p.screen('home');
      await way.button(CUP);
      await p.screen('scout');
      const next = await page.evaluate(() => kuluar.cupState?.next);
      if (next?.hill !== 1 || next.attempt !== 1) p.problems.push(`the cup went on from the wrong place: ${JSON.stringify(next)}`);
    }
    await way.go();
    await p.screen('ride');
    await p.ride(way.drive);
    const r = await p.result();
    p.say(`cup ${(i >> 1) + 1}.${(i % 2) + 1}: place ${r.place}, ${r.t.toFixed(1)} s, ${r.falls} falls`);
    await way.button(MAIN);
  }
  await p.screen('cup');
  await p.shot('7-cup-end');
  const order = await page.evaluate(() => kuluar.cupState);
  if (order?.next !== null) p.problems.push('the cup is not over after six descents');
  p.say(`cup: place ${order!.order.indexOf(0) + 1}`);
}

/** Moves the focus with the arrows until this control has it, as a person with a remote does. */
async function walk(page: Page, selector: string, order: readonly string[]): Promise<void> {
  const there = (): Promise<boolean> => page.evaluate((s) => document.querySelector(s) === document.activeElement, selector);
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    if (await there()) return;
    // Towards it: compare the middles of the two boxes.
    const [dx, dy, at] = await page.evaluate((s) => {
      const box = (el: Element): [number, number] => {
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      };
      const [a, b] = [box(document.activeElement!), box(document.querySelector(s)!)];
      return [b[0] - a[0], b[1] - a[1], (document.activeElement!.textContent ?? '').slice(0, 20)] as const;
    }, selector);
    const vertical = Math.abs(dy) > 8 ? (dy > 0 ? 'ArrowDown' : 'ArrowUp') : null;
    const flat = Math.abs(dx) > 8 ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : null;
    const tries = [vertical, flat, ...order].filter((k): k is string => k !== null);
    const key = tries.find((k) => !seen.has(`${at}|${k}`)) ?? tries[i % tries.length]!;
    seen.add(`${at}|${key}`);
    await page.keyboard.press(key);
  }
  throw new Error(`the arrows do not reach ${selector}`);
}

const byKeys = (page: Page, drive: Drive): Way => ({
  drive,
  async button(selector) {
    await walk(page, selector, ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft']);
    await page.keyboard.press('Enter');
  },
  async flags(n) {
    // The first label has the focus already.
    for (let i = 0; i < n; i++) {
      if (i) await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
    }
  },
  async go() {
    // Down through all the bands, and from the last one to the button.
    for (let i = 0; i < 8 && !(await page.evaluate(() => document.activeElement?.matches('.go .main'))); i++) await page.keyboard.press('ArrowDown');
    if (!(await page.evaluate(() => document.activeElement?.matches('.go .main')))) throw new Error('Down does not lead to the button Go');
    await page.keyboard.press('Enter');
  },
});

const SCENARIOS: Record<string, (b: Browser, done: (p: Player) => void) => Promise<void>> = {
  async keyboard(b, done) {
    const page = await (await b.newContext({ viewport: { width: 1366, height: 768 }, locale: 'uk-UA' })).newPage();
    const p = new Player('keyboard', page);
    done(p);
    await p.open();
    await story(p, byKeys(page, keys(page, { left: 'ArrowLeft', right: 'ArrowRight', brake: 'ArrowDown', hop: 'Space' })));
  },
  async mouse(b, done) {
    const page = await (await b.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-GB' })).newPage();
    const p = new Player('mouse', page);
    done(p);
    await p.open();
    let at = { x: 640, y: 400 };
    const click = async (selector: string, n = 0): Promise<void> => {
      const r = (await page.locator(selector).nth(n).boundingBox())!;
      at = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      await page.mouse.click(at.x, at.y);
    };
    // The hand stays where the button was: the ride counts from there.
    const drive: Drive = { press: (c) => mouseAt().press(c), idle: () => mouseAt().idle() };
    let made: { at: typeof at; d: Drive } | null = null;
    const mouseAt = (): Drive => {
      if (!made || made.at !== at) made = { at, d: mouse(page, at.x, at.y) };
      return made.d;
    };
    await story(p, { drive, button: (s) => click(s), flags: async (n) => { for (let i = 0; i < n; i++) await click('.pass', i * 3); }, go: () => click('.go .main') });
  },
  async touch(b, done) {
    const page = await (await b.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'uk-UA' })).newPage();
    const p = new Player('touch', page);
    done(p);
    await p.open();
    const drive = await finger(page);
    await story(p, { drive, button: (s) => drive.tap(s), flags: async (n) => { for (let i = 0; i < n; i++) await drive.tap(`.pass:nth-child(${i * 3 + 1})`); }, go: () => drive.tap('.go .main') });
  },
  async remote(b, done) {
    const page = await (await b.newContext({ viewport: { width: 960, height: 540 }, locale: 'uk-UA' })).newPage();
    const p = new Player('remote', page);
    done(p);
    await p.open('?tv=1');
    await story(p, byKeys(page, keys(page, { left: 'ArrowLeft', right: 'ArrowRight', brake: 'ArrowDown', hop: 'Enter' })));
  },

  /** Every menu in both languages at the sizes at the edges. */
  async screens(b, done) {
    const sizes: [name: string, w: number, h: number, query: string][] = [['phone', 360, 640, ''], ['low', 640, 360, ''], ['tablet', 768, 1024, ''], ['laptop', 1366, 768, ''], ['full', 1920, 1080, ''], ['tv', 1920, 1080, 'tv=1']];
    for (const [name, width, height, query] of sizes) {
      await Promise.all((['uk', 'en'] as const).map(async (lang) => {
        const context = await b.newContext({ viewport: { width, height }, locale: lang === 'uk' ? 'uk-UA' : 'en-GB', hasTouch: name === 'phone' || name === 'low' });
        const p = new Player(`${name}-${lang}`, await context.newPage());
        done(p);
        await p.open(`?${query}`);
        await p.shot('home');
        for (const [what, act] of [['ask', () => kuluar.race()], ['settings', () => kuluar.toSettings()]] as const) {
          await p.page.evaluate(act);
          await p.shot(what);
        }
        await p.open(`?seed=54&land=alps&level=2&${query}`);
        await p.screen('scout');
        await p.shot('scout');
        // The labels of other mountains, with flags on them.
        if (lang === 'uk') {
          for (const [i, land] of (['karpaty', 'japan', 'alps', 'alaska', 'karpaty', 'alps'] as const).entries()) {
            await p.page.evaluate(([to, n]) => {
              kuluar.home();
              kuluar.change({ land: to, level: n % 2 === 0 ? 0 : 1 });
              kuluar.newHill();
            }, [land, i] as const);
            await p.screen('scout');
            await p.page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pass')].slice(0, 3).forEach((el) => el.click()));
            await p.shot(`labels-${i + 1}`);
          }
        }
        await p.page.evaluate(() => {
          kuluar.auto = true;
          kuluar.go();
        });
        await p.screen('ride');
        await p.page.waitForTimeout(400);
        await p.shot('start');
        await p.page.evaluate(() => (kuluar.rush = 16));
        await p.screen('result');
        await p.shot('result');
        await p.page.evaluate(() => kuluar.openDrill('plan'));
        await p.screen('scout');
        await p.shot('drill');
        // The widest table there can be: long names, and minutes in every time.
        await p.page.evaluate(() => {
          kuluar.newCup();
          const cup = kuluar.cup!;
          cup.who = ['mykhas', 'dzvinka', 'solomia'];
          for (const q of cup.hills) q.times = [[88.8, 88.8, 88.8, 88.8], [88.8, 88.8, 88.8, 88.8]];
          kuluar.show('cup');
        });
        await p.shot('cup');
        await context.close();
      }));
    }
  },

  /** What people do at the wrong moment. */
  async edges(b, done) {
    const page = await (await b.newContext({ viewport: { width: 1024, height: 700 }, locale: 'uk-UA' })).newPage();
    const p = new Player('edges', page);
    done(p);
    const expect = (what: string, ok: boolean): void => void (ok || p.problems.push(what));
    await p.open('');
    await page.evaluate(() => kuluar.change({ picture: 'plain', met: true }));

    // Away right on the finish line: the attempt of the cup counts all the same.
    await page.evaluate(() => {
      kuluar.openCup();
    });
    await p.screen('scout');
    await page.evaluate(() => {
      kuluar.auto = true;
      kuluar.rush = 8;
      kuluar.go();
    });
    await page.waitForFunction(() => {
      if (!kuluar.ride?.b.done) return false;
      kuluar.show('pause');
      kuluar.home();
      return true;
    }, null, { timeout: PATIENCE, polling: 'raf' });
    const next = await page.evaluate(() => kuluar.cupState!.next);
    expect(`the attempt is lost with the finish: ${JSON.stringify(next)}`, next?.hill === 0 && next.attempt === 1);

    // Home by a button leaves nothing in the history for Back to do.
    await p.screen('home');
    await page.waitForTimeout(200);
    expect('a step of the history is left behind', (await page.evaluate(() => history.state)) === null);
    await page.evaluate(() => {
      kuluar.toSettings();
      kuluar.home();
      kuluar.toSettings();
    });
    await page.waitForTimeout(300);
    expect('home and away at once: thrown out of the settings', (await page.evaluate(() => `${kuluar.screen} ${history.state}`)) === 'settings inside');
    await page.goBack();
    await p.screen('home');

    // A cup in which nobody has ridden follows the settings; another one does not.
    const land = (): Promise<string> => page.evaluate(() => kuluar.cup!.land);
    await page.evaluate(() => {
      kuluar.newCup();
      kuluar.home();
      kuluar.change({ land: 'alaska', level: 2 });
      kuluar.openCup();
    });
    expect('a cup that has not begun does not follow the settings', (await land()) === 'alaska');
    await p.screen('scout');
    await page.evaluate(() => kuluar.home());

    // Off to the menu while the friends are climbing: no race starts by itself.
    await page.evaluate(() => {
      kuluar.newHill();
    });
    await p.screen('scout');
    await page.evaluate(() => {
      (kuluar as unknown as { rides: null }).rides = null;
      kuluar.begin();
      kuluar.home();
    });
    await page.waitForTimeout(1500);
    expect('a race that was left starts by itself', (await page.evaluate(() => kuluar.screen)) === 'home');

    // A mouse that starts by the edge, where the button «Again» is, turns as far to both sides.
    await page.mouse.move(80, 200);
    await page.evaluate(() => {
      kuluar.auto = false;
      kuluar.rush = 1;
      kuluar.newHill();
    });
    await p.screen('scout');
    await page.evaluate(() => kuluar.begin());
    await page.waitForFunction(() => (kuluar.ride?.b.t ?? 0) > 0.3, null, { timeout: PATIENCE });
    for (const [x, side] of [[1, -1], [231, 1]] as const) {
      await page.mouse.move(x, 200, { steps: 4 });
      const full = await page.waitForFunction((s) => kuluar.ride!.b.e * s > 0.95, side, { timeout: 3000 }).then(() => true, () => false);
      expect(`the mouse by the edge does not turn fully to the ${side < 0 ? 'left' : 'right'}`, full);
    }
    p.say('nothing is lost, nothing starts by itself, the mouse turns both ways');
  },

  /** The graphics chip takes the picture away and gives it back; and a browser that has no WebGL at all. */
  async webgl(b, done) {
    const page = await (await b.newContext({ viewport: { width: 1024, height: 700 }, locale: 'uk-UA' })).newPage();
    const p = new Player('webgl', page);
    done(p);
    await p.open('?seed=29');
    await p.screen('scout');
    await page.waitForTimeout(300);
    const before = (await page.screenshot()).length;
    await page.evaluate(() => {
      kuluar.auto = true;
      kuluar.go();
    });
    await page.waitForFunction(() => (kuluar.ride?.b.t ?? 0) > 2, null, { timeout: PATIENCE });
    await page.evaluate(() => {
      const ext = kuluar.stage.renderer.gl!.getExtension('WEBGL_lose_context')!;
      ext.loseContext();
      setTimeout(() => ext.restoreContext(), 900);
    });
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('.notice')!.hidden, null, { timeout: 5000 });
    await p.shot('lost');
    await p.screen('pause');
    await page.keyboard.press('Escape');
    await p.screen('ride');
    await page.waitForTimeout(500);
    await p.shot('back');
    const after = (await page.screenshot()).length;
    // An empty picture is packed much smaller.
    if (after < before * 0.35) p.problems.push(`the picture did not come back: ${after} bytes after, ${before} before`);

    const bare = await (await b.newContext({ viewport: { width: 1024, height: 700 }, locale: 'uk-UA' })).newPage();
    const q = new Player('no-webgl', bare);
    done(q);
    await bare.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind.includes('webgl') ? null : real.call(this, kind, ...rest);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    await bare.goto(URL_);
    await bare.waitForFunction(() => document.querySelector('.notice')?.textContent?.includes('WebGL'), null, { timeout: 5000 });
    await q.shot('told');
    p.say('says what is wrong, and goes on when the chip is back');
  },

  /** The built game without a network. */
  async offline(b, done) {
    const context: BrowserContext = await b.newContext({ viewport: { width: 1024, height: 700 } });
    const page = await context.newPage();
    const p = new Player('offline', page);
    done(p);
    await p.open();
    await page.waitForFunction(() => navigator.serviceWorker?.controller !== undefined && navigator.serviceWorker.ready.then(() => true), null, { timeout: PATIENCE });
    await page.reload(); // now the worker of the site answers
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: PATIENCE });
    await context.setOffline(true);
    await p.open('?seed=29&land=japan&level=1');
    await p.screen('scout');
    await p.shot('scout');
    p.say('opens a mountain without a network');
  },
};

const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : Object.keys(SCENARIOS);
mkdirSync(OUT, { recursive: true });
if (!wanted.length) {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
}
const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--mute-audio', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] });
let failed = false;
const from = Date.now();
await Promise.all(names.map(async (name) => {
  const players: Player[] = [];
  let error = '';
  try {
    await SCENARIOS[name]!(browser, (p) => players.push(p));
  } catch (e) {
    error = e instanceof Error ? e.message.split('\n')[0]! : String(e);
    const p = players[players.length - 1];
    if (p && !p.page.isClosed()) await p.page.screenshot({ path: `${OUT}/${name}-failed.png` }).catch(() => undefined);
  }
  const problems = [...(error ? [error] : []), ...players.flatMap((p) => p.problems.map((q) => `${p.name}: ${q}`))];
  if (problems.length) failed = true;
  console.log(`${problems.length ? 'FAILED' : 'ok'}  ${name}${problems.map((q) => `\n    ${q}`).join('')}`);
}));
await browser.close();
await server.close();
console.log(`${((Date.now() - from) / 1000).toFixed(0)} s, pictures in .e2e/`);
process.exit(failed ? 1 : 0);
