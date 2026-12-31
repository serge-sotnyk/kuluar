// The size of the text and the margins for a screen. The menus are laid out
// by the styles; this decides only which of three shapes they take.

export type Kind = 'tall' | 'wide' | 'low';
export interface Layout { kind: Kind; text: number; pad: number }

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export function computeLayout(w: number, h: number, tv: boolean): Layout {
  const kind: Kind = w < h * 0.85 ? 'tall' : h < 480 ? 'low' : 'wide';
  const text = tv ? clamp(h / 28, 16, 40) : kind === 'wide' ? clamp(Math.min(h / 45, w / 62), 14.5, 21) : clamp(Math.min(w, h) / 25, 13.5, 19);
  // Televisions cut the edges off.
  const pad = tv ? Math.round(h * 0.045) : kind === 'wide' ? 18 : 10;
  return { kind, text, pad };
}
