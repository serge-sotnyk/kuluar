// The signs on the buttons: lines in a square of 24.

export const icon = (paths: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;

export const speaker = (on: boolean): string =>
  icon(`<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z"/>${on ? '<path d="M15.5 9.2a4 4 0 0 1 0 5.6M18.3 6.6a7.6 7.6 0 0 1 0 10.8"/>' : '<path d="M16 9.5l5 5M21 9.5l-5 5"/>'}`);

export const note = (on: boolean): string =>
  icon(`<path d="M9 17.4V6.2l9.4-2.1v11.2"/><circle cx="6.7" cy="17.4" r="2.3"/><circle cx="16.1" cy="15.3" r="2.3"/>${on ? '' : '<path d="M3.5 4.5l17 16"/>'}`);
