import { describe, expect, it } from 'vitest';
import { makeHill } from '../core/hill.ts';
import { LAND_IDS, LANDS } from '../core/lands.ts';
import { rulesOf } from '../core/levels.ts';
import { measure } from '../core/limits.ts';
import { createRng } from '../core/math.ts';
import { hillName } from '../core/names.ts';
import { pilot } from '../core/pilot.ts';
import { company, descend, mannerOf, race, RIVALS } from '../core/rivals.ts';
import { ski, skier } from '../core/ski.ts';
import { FIELDS, nobody, pack, play, unpack } from '../core/tape.ts';
import { STRINGS } from '../ui/i18n.ts';
import { addressOf, hillOfDay, parseAddress } from './address.ts';
import { bestTimes, newCup, nextOf, table } from './cup.ts';
import { drillHill, DRILLS, GATES } from './drills.ts';
import { remark, type Outcome } from './remarks.ts';
import { Ride } from './ride.ts';
import { DEFAULTS, parseCup, parseSettings } from './storage.ts';

describe('addresses', () => {
  it('open the mountain that they were made for', () => {
    expect(parseAddress('?seed=29&land=alps&level=2')).toEqual({ seed: 29, land: 'alps', level: 2 });
    expect(parseAddress(addressOf(7, 'japan', 0))).toEqual({ seed: 7, land: 'japan', level: 0 });
  });
  it('with nonsense in them open nothing strange', () => {
    expect(parseAddress('?seed=-3&land=moon&level=9')).toEqual({ seed: null, land: null, level: null });
    expect(parseAddress('?seed=1e9')).toEqual({ seed: null, land: null, level: null });
  });
  it('the mountain of the day changes at midnight and is the same all day', () => {
    const at = (d: number, h: number) => hillOfDay(new Date(2027, 0, d, h));
    expect(at(5, 1)).toEqual(at(5, 23));
    expect(at(5, 23)).not.toEqual(at(6, 0));
    expect(new Set([1, 2, 3, 4].map((d) => at(d, 12).land)).size).toBe(4);
  });
});

describe('the cup', () => {
  it('is three different mountains with two attempts, the better one counts, the least sum wins', () => {
    const cup = newCup(5, 'karpaty', 1);
    expect(new Set(cup.hills.map((q) => hillName('karpaty', q.seed).en)).size).toBe(3);
    const rows = [[60, 50, 55, 70], [52, 51, 54, 71], [55, 53, 60, 70], [54, 56, 61, 70], [50, 55, 58, 72], [49, 57, 57, 71]];
    rows.forEach((r, i) => {
      expect(nextOf(cup)).toEqual({ hill: i >> 1, attempt: i % 2 });
      cup.hills[i >> 1]!.times.push(r);
    });
    expect(nextOf(cup)).toBeNull();
    expect(bestTimes(cup.hills[0]!.times)).toEqual([52, 50, 54, 70]);
    expect(table(cup).map((r) => [r.who, r.sum])).toEqual([[0, 155], [1, 158], [2, 171], [3, 211]]);
  });
  it('comes back from the storage only when it is whole', () => {
    const cup = newCup(5, 'alps', 2);
    cup.hills[0]!.times.push([60, 50, 55, 70]);
    expect(parseCup(JSON.parse(JSON.stringify(cup)))).toEqual(cup);
    expect(parseCup(null)).toBeNull();
    expect(parseCup({ ...cup, land: 'moon' })).toBeNull();
    expect(parseCup({ ...cup, who: ['yurko', 'nobody', 'ksenia'] })).toBeNull();
    expect(parseCup({ ...cup, hills: [{ seed: 1, times: [[1, 2]] }, {}, {}] })).toBeNull();
  });
});

describe('storage', () => {
  it('reads damaged settings as the usual ones', () => {
    expect(parseSettings(null)).toEqual(DEFAULTS);
    expect(parseSettings({ land: 'moon', level: 7, effects: { on: 1, volume: 99 }, language: 'uk' })).toEqual({ ...DEFAULTS, language: 'uk' });
    expect(parseSettings({}).level).toBe(0); // the first start is an easy one
  });
});

describe('a descent', () => {
  const rules = rulesOf(1, LANDS.karpaty);
  const hill = measure(makeHill(29, LANDS.karpaty), rules);
  const rides = race(hill, rules, 1, company(29), 0);

  it('of the rivals is the same every time, and another one at the next attempt', () => {
    const again = race(hill, rules, 1, company(29), 0);
    expect(again.map((r) => r.tape.t)).toEqual(rides.map((r) => r.tape.t));
    expect(race(hill, rules, 1, company(29), 1).map((r) => r.tape.t)).not.toEqual(rides.map((r) => r.tape.t));
  });
  it('kept as text comes back near to what it was', () => {
    const { tape } = rides[0]!;
    const text = pack(tape);
    expect(text.length).toBeLessThan(24_000);
    const back = unpack(text, tape.t)!;
    const [a, b] = [nobody(), nobody()];
    for (let t = 0; t < tape.t; t += 1.1) {
      play(tape, t, a);
      play(back, t, b);
      expect(Math.hypot(a.x - b.x, a.d - b.d)).toBeLessThan(0.8);
    }
    const lost = { ...tape, data: tape.data.map((v, i) => (i % FIELDS === 13 ? v + 8 : v)) };
    play(unpack(pack(lost), tape.t)!, 20, b);
    expect(b.lost).toBe(2); // the ghost loses its ski too
    expect(unpack('nonsense!', 50)).toBeNull();
    expect(unpack(text.slice(0, 30), 50)).toBeNull();
    expect(tape.data.length % FIELDS).toBe(0);
  });
  it('of a person goes at the pace of the clock whatever the frames are', () => {
    const times = [1 / 60, 1 / 30, 1 / 47].map((dt) => {
      const ride = new Ride(hill, rules, rides.map((r) => r.tape), null);
      const way = hill.way(hill.plan.routes[0]!);
      for (let i = 0; i < 20000 && !ride.over; i++) ride.frame(dt, () => pilot(ride.b, hill, way, { eyes: true, dare: 0.9 }));
      return ride.b.done;
    });
    expect(times[0]).toBeGreaterThan(30);
    expect(times[1]).toBeCloseTo(times[0]!, 6);
    expect(times[2]).toBeCloseTo(times[0]!, 6);
  });
  it('that ends knows its place', () => {
    const ride = new Ride(hill, rules, rides.map((r) => r.tape), null);
    ride.b.d = 400;
    ride.b.t = 1;
    expect(ride.standing().place).toBe(1);
    ride.b.t = 140;
    expect(ride.standing().place).toBe(4);
  });
});

describe('the exercises', () => {
  const rules = rulesOf(0, LANDS.karpaty);
  it.each(DRILLS)('%s can be done without a fall, in less than half a minute', (id) => {
    const hill = measure(drillHill(id), rules);
    const r = descend(hill, rules, hill.plan.routes[0]!, mannerOf('dzvinka', 0), 3);
    expect(r.falls).toBe(0);
    expect(r.t).toBeLessThan(30);
  });
  it('the plan: the nearest way ends at the higher cliff, and the ridge does not let one cross', () => {
    const hill = measure(drillHill('plan'), rules);
    const { greedy, routes } = hill.plan;
    expect(hill.pass(greedy[1]!).h).toBeGreaterThan(8);
    expect(hill.pass(routes[0]![1]!).type).toBe('open');
  });
  it('the gates of the first one stand on open snow', () => {
    const hill = drillHill('arcs');
    for (const g of GATES) for (let x = -5; x <= 5; x += 1) expect(hill.hit(g.x + x, g.d)).toBeNull();
    // Someone who only rides straight on reaches the finish too.
    const b = skier(hill, 3);
    for (let i = 0; i < 120 * 60 && !b.done; i++) ski(b, { e: 0, brake: false, hop: false }, hill, rules);
    expect(b.done).toBeGreaterThan(0);
  });
});

describe('the words', () => {
  const shape = (v: unknown): unknown => (typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, shape(q)])) : typeof v);
  it('are all there in both languages', () => {
    expect(shape(STRINGS.en)).toEqual(shape(STRINGS.uk));
  });
  it('of the friends fit what has happened, and are not said every time', () => {
    const rng = createRng(3);
    const o: Outcome = { place: 2, falls: 0, lostSki: false, near: 3, rivals: [{ id: 'yurko', place: 4, falls: 3 }, { id: 'ksenia', place: 3, falls: 0 }, { id: 'dzvinka', place: 1, falls: 0 }] };
    const said = Array.from({ length: 400 }, () => remark(o, rng));
    const silent = said.filter((s) => !s).length;
    expect(silent).toBeGreaterThan(100);
    expect(silent).toBeLessThan(230);
    expect(new Set(said.flatMap((s) => (s ? [s.id] : [])))).toEqual(new Set(['yurkoFell', 'kseniaSteady', 'dzvinkaWon']));
  });
  it('for every mountain there is a name in both languages', () => {
    for (const land of LAND_IDS) for (let s = 1; s < 300; s++) {
      const { uk, en } = hillName(land, s);
      expect(uk).toMatch(/[а-яіїєґ]/i);
      expect(en).not.toMatch(/[а-яіїєґ]/i);
    }
  });
  it('nobody is forgotten among the rivals', () => {
    expect(new Set(Array.from({ length: 60 }, (_, i) => company(i)).flat())).toEqual(new Set(RIVALS));
  });
});
