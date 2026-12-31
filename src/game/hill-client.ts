// Asks the worker for mountains. Without workers, or if it fails, the page
// makes them itself: slower, but the game goes on.

import { make, type HillReply, type HillRequest } from './hill-make.ts';

export class HillClient {
  private worker: Worker | null = null;
  private broken = false;
  private id = 0;

  /** Only the answers to the last request are passed on. */
  ask(request: Omit<HillRequest, 'id'>, hear: (reply: HillReply) => void): void {
    const id = ++this.id;
    const full: HillRequest = { ...request, id };
    const listen = (reply: HillReply): void => {
      if (reply.id === this.id) hear(reply);
    };
    const here = (): void => {
      setTimeout(() => {
        if (id === this.id) make(full, listen);
      }, 30);
    };
    if (!this.broken) {
      try {
        // The old mountain is not needed any more: do not wait for its rivals.
        this.worker ??= new Worker(new URL('./hill-worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e: MessageEvent<HillReply>) => listen(e.data);
        this.worker.onerror = () => {
          this.broken = true;
          this.worker?.terminate();
          this.worker = null;
          here();
        };
        this.worker.postMessage(full);
        return;
      } catch {
        this.broken = true;
      }
    }
    here();
  }
}
