// Raises mountains off the main thread: on a TV it takes seconds.

import { make, type HillRequest } from './hill-make.ts';

const post = (data: unknown, transfer: Transferable[]): void => (self as unknown as { postMessage: (d: unknown, t: Transferable[]) => void }).postMessage(data, transfer);
let newest = 0;
addEventListener('message', (e: MessageEvent<HillRequest>) => {
  newest = e.data.id;
  void make(e.data, post, () => newest !== e.data.id);
});
