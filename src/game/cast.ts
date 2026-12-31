// How the skiers look: everybody is known by the colours, the hat, and the
// name over the head.

import type { RivalId } from '../core/rivals.ts';
import type { Outfit } from '../view/figure.ts';
import type { Vec3 } from '../view/vec.ts';

export const ME: { outfit: Outfit; color: Vec3 } = {
  outfit: { jacket: [0.93, 0.27, 0.1], trousers: [0.13, 0.17, 0.3], hat: [0.97, 0.96, 0.94], scarf: [1, 0.77, 0.05], skis: [0.04, 0.5, 0.6], back: [0.16, 0.36, 0.55], head: 'helmet', braids: 0, bag: true },
  color: [0.91, 0.26, 0.12],
};

export const GHOST: { outfit: Outfit; color: Vec3 } = {
  outfit: { jacket: [0.75, 0.86, 1], trousers: [0.6, 0.72, 0.95], hat: [0.92, 0.96, 1], scarf: [0.85, 0.93, 1], skis: [0.6, 0.78, 1], back: [0.7, 0.82, 1], head: 'helmet', braids: 0, bag: false },
  color: [0.35, 0.47, 0.75],
};

export const CAST: Record<RivalId, { outfit: Outfit; color: Vec3 }> = {
  yurko: { outfit: { jacket: [0.16, 0.42, 0.86], trousers: [0.2, 0.2, 0.24], hat: [0.95, 0.75, 0.1], scarf: [0.95, 0.35, 0.15], skis: [0.9, 0.2, 0.15], back: [0.2, 0.2, 0.3], head: 'pompon', braids: 0, bag: false }, color: [0.1, 0.36, 0.82] },
  ksenia: { outfit: { jacket: [0.15, 0.58, 0.42], trousers: [0.86, 0.86, 0.88], hat: [0.95, 0.95, 0.95], scarf: [0.95, 0.95, 0.95], skis: [0.98, 0.72, 0.1], back: [0.1, 0.4, 0.3], head: 'band', braids: 1, bag: true }, color: [0.05, 0.48, 0.33] },
  dzvinka: { outfit: { jacket: [0.55, 0.2, 0.62], trousers: [0.18, 0.14, 0.26], hat: [0.98, 0.45, 0.6], scarf: [0.2, 0.8, 0.75], skis: [0.95, 0.95, 0.98], back: [0.3, 0.15, 0.4], head: 'pompon', braids: 2, bag: false }, color: [0.5, 0.14, 0.6] },
  ostap: { outfit: { jacket: [0.2, 0.22, 0.25], trousers: [0.55, 0.2, 0.14], hat: [0.6, 0.18, 0.12], scarf: [0.95, 0.95, 0.9], skis: [0.98, 0.5, 0.1], back: [0.3, 0.3, 0.33], head: 'cap', braids: 0, bag: false }, color: [0.24, 0.24, 0.28] },
  solomia: { outfit: { jacket: [0.98, 0.72, 0.15], trousers: [0.12, 0.34, 0.36], hat: [0.12, 0.34, 0.36], scarf: [0.9, 0.2, 0.35], skis: [0.1, 0.5, 0.45], back: [0.7, 0.45, 0.1], head: 'pompon', braids: 1, bag: true }, color: [0.62, 0.42, 0] },
  mykhas: { outfit: { jacket: [0.5, 0.36, 0.24], trousers: [0.9, 0.87, 0.8], hat: [0.25, 0.18, 0.14], scarf: [0.75, 0.12, 0.12], skis: [0.55, 0.38, 0.2], back: [0.35, 0.25, 0.16], head: 'kuchma', braids: 0, bag: true }, color: [0.45, 0.28, 0.14] },
};
