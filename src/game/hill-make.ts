// What the worker does with a request: raises a mountain and works out how it
// is drawn, and then, while the person already looks at it, lets the rivals
// ski it.

import { Hill, makeHill, type HillData } from '../core/hill.ts';
import { BENCH } from '../core/lands.ts';
import { measure } from '../core/limits.ts';
import { BENCH_RULES } from '../core/ski.ts';
import { buffersOf, buildScene, type SceneData } from '../view/build.ts';
import { LOOKS } from '../view/look.ts';

export interface HillRequest { id: number; seed: number }
export type HillReply = { id: number; type: 'hill'; hill: HillData; scene: SceneData };

export function make(r: HillRequest, send: (reply: HillReply, transfer: ArrayBuffer[]) => void): void {
  const hill: Hill = measure(makeHill(r.seed, BENCH), BENCH_RULES);
  const scene = buildScene(hill, LOOKS.karpaty);
  const { H, N, ice } = hill.data;
  const data: HillData = { ...hill.data, H: H.slice(), N: N.slice(), ice: ice.slice() };
  send({ id: r.id, type: 'hill', hill: data, scene }, [data.H.buffer, data.N.buffer, data.ice.buffer, ...buffersOf(scene)]);
}
