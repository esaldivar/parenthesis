/** A box in viewport pixels. */
export interface Box {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

/** Where the explanation goes: centred (the default), or a bottom/top sheet on a narrow screen. */
export type DialogMode = 'center' | 'sheet-bottom' | 'sheet-top';

/** Below this width a centred dialog that would cover the target becomes a sheet (#817). */
export const NARROW_WIDTH = 600;

/** Gap kept around the spotlighted target. */
export const SPOTLIGHT_PADDING = 6;

export function intersects(a: Box, b: Box, margin = 0): boolean {
  return (
    a.left < b.left + b.width + margin &&
    b.left < a.left + a.width + margin &&
    a.top < b.top + b.height + margin &&
    b.top < a.top + a.height + margin
  );
}

/** The centred dialog's box, for a dialog of `size` in a viewport of `viewport`. */
export function centered(viewport: { width: number; height: number }, size: { width: number; height: number }): Box {
  return {
    left: Math.max(0, (viewport.width - size.width) / 2),
    top: Math.max(0, (viewport.height - size.height) / 2),
    width: Math.min(size.width, viewport.width),
    height: Math.min(size.height, viewport.height),
  };
}

/**
 * Centred unless that would cover the spotlighted target on a narrow screen. Then it's a sheet at the bottom, or at the
 * top when the target sits in the lower half (the bottom navigation, for example), so the target stays visible.
 */
export function dialogMode(
  viewport: { width: number; height: number },
  dialog: { width: number; height: number },
  target: Box | null,
): DialogMode {
  if (!target || viewport.width >= NARROW_WIDTH) return 'center';
  if (!intersects(centered(viewport, dialog), target, SPOTLIGHT_PADDING)) return 'center';
  return target.top + target.height / 2 > viewport.height / 2 ? 'sheet-top' : 'sheet-bottom';
}

/**
 * The crayon arrow: its tip just outside the target, on the side facing the dialog, and its angle (degrees, 0 = pointing
 * right) from the dialog towards the target.
 */
export function arrowPlacement(target: Box, dialog: Box, gap = 10): { x: number; y: number; angle: number } {
  const tx = target.left + target.width / 2;
  const ty = target.top + target.height / 2;
  const dx = tx - (dialog.left + dialog.width / 2);
  const dy = ty - (dialog.top + dialog.height / 2);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  // Walk back from the target's centre along the line until leaving its box (plus the gap).
  const halfW = target.width / 2 + SPOTLIGHT_PADDING + gap;
  const halfH = target.height / 2 + SPOTLIGHT_PADDING + gap;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const scale = Math.min(ux ? halfW / Math.abs(ux) : Infinity, uy ? halfH / Math.abs(uy) : Infinity);
  return { x: tx - ux * scale, y: ty - uy * scale, angle };
}
