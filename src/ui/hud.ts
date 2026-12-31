// What is written over a ride. The texts change a few times a second, so the
// page is touched only when one of them really changes.

import { h } from './dom.ts';

export type Tone = 'plain' | 'good' | 'bad';

export class Hud {
  private readonly place = h('b');
  private readonly of = h('span', null, '/4');
  private readonly gap = h('div.gap');
  private readonly race = h('div.plate', null, h('div.place', null, this.place, this.of), this.gap);
  private readonly speed = h('b');
  private readonly unit = h('span');
  private readonly meter = h('div.plate.meter', null, this.speed, this.unit);
  private readonly count = h('div.count');
  private readonly word = h('div.word');
  private readonly band = h('div.band');
  private readonly alert = h('div.alert', { hidden: true });
  private readonly text = h('div.task', { hidden: true });
  private readonly steer = h('div.steer', { hidden: true });
  readonly root = h('div.hud', { hidden: true }, h('div.top', null, this.race, this.meter), h('div.middle', null, this.text, this.count, this.band, this.word, this.alert), this.steer);
  private readonly was = new Map<HTMLElement, string>();
  private wordUntil = 0;
  private bandUntil = 0;

  private set(el: HTMLElement, text: string): void {
    if (this.was.get(el) === text) return;
    this.was.set(el, text);
    el.textContent = text;
  }

  show(on: boolean): void {
    this.root.hidden = !on;
  }

  /** A new descent. `racing`: with rivals, so there is a place. */
  reset(racing: boolean, unit: string, steer: string): void {
    this.race.hidden = !racing;
    this.set(this.unit, unit);
    this.set(this.steer, steer);
    this.steer.hidden = false;
    this.alert.hidden = this.text.hidden = true;
    for (const el of [this.count, this.word, this.band]) this.set(el, '');
  }

  frame(place: number, gap: string, speed: string, now: number): void {
    this.set(this.place, String(place));
    this.set(this.gap, gap);
    this.set(this.speed, speed);
    if (this.wordUntil && now > this.wordUntil) {
      this.wordUntil = 0;
      this.set(this.word, '');
    }
    if (this.bandUntil && now > this.bandUntil) {
      this.bandUntil = 0;
      this.set(this.band, '');
    }
  }

  private pop(el: HTMLElement, text: string, tone: Tone): void {
    this.was.set(el, text);
    el.textContent = text;
    el.dataset.tone = tone;
    // Starts the movement anew.
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  beat(text: string, last: boolean): void {
    this.pop(this.count, text, last ? 'good' : 'plain');
    if (!last) return;
    setTimeout(() => {
      if (this.count.textContent === text) this.set(this.count, '');
      this.steer.hidden = true;
    }, 1100);
  }

  say(text: string, tone: Tone, now: number, long = 1400): void {
    this.pop(this.word, text, tone);
    this.wordUntil = now + long;
  }
  passed(text: string, now: number): void {
    this.pop(this.band, text, 'plain');
    this.bandUntil = now + 1200;
  }
  warn(text: string): void {
    this.alert.hidden = !text;
    if (text) this.set(this.alert, text);
  }
  task(text: string): void {
    this.text.hidden = !text;
    if (text) this.set(this.text, text);
  }
}
