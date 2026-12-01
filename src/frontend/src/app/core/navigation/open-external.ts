import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';

/** Leaves the app for an external page, such as Google's consent page. Tests replace it. */
export const OPEN_EXTERNAL = new InjectionToken<(url: string) => void>('OPEN_EXTERNAL', {
  factory: () => {
    const document = inject(DOCUMENT);
    return (url: string) => document.location.assign(url);
  },
});
