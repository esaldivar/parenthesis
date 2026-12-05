import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

/**
 * Whether the browser says it has a network connection (#815). `online` can be true while the server is still out of
 * reach, so pages treat a failed request as the real test; `offline` is reliable for "no connection at all".
 */
@Injectable({ providedIn: 'root' })
export class Connectivity {
  private readonly view = inject(DOCUMENT).defaultView;
  readonly online = signal(this.view?.navigator.onLine ?? true);

  constructor() {
    this.view?.addEventListener('online', () => this.online.set(true));
    this.view?.addEventListener('offline', () => this.online.set(false));
  }
}
