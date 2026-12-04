import { arrowPlacement, centered, dialogMode, intersects } from './walkthrough-placement';

describe('walkthrough placement (#817)', () => {
  const phone = { width: 390, height: 844 };
  const dialog = { width: 358, height: 360 };

  it('centres the explanation on wide screens, whatever it covers', () => {
    expect(dialogMode({ width: 1280, height: 800 }, dialog, { top: 380, left: 500, width: 200, height: 40 })).toBe('center');
  });

  it('stays centred on a phone when the target is clear of it (the bottom navigation)', () => {
    expect(dialogMode(phone, dialog, { top: 790, left: 100, width: 90, height: 54 })).toBe('center');
  });

  it('becomes a sheet on a phone when the centred dialog would cover the target, on the side away from it', () => {
    const middle = centered(phone, dialog);
    expect(intersects(middle, { top: 300, left: 20, width: 300, height: 40 })).toBe(true);
    expect(dialogMode(phone, dialog, { top: 300, left: 20, width: 300, height: 40 })).toBe('sheet-bottom');
    expect(dialogMode(phone, dialog, { top: 500, left: 20, width: 300, height: 40 })).toBe('sheet-top');
  });

  it('points the arrow at the target from the dialog, its tip just outside the target', () => {
    const target = { top: 100, left: 0, width: 200, height: 40 };
    const arrow = arrowPlacement(target, { top: 220, left: 460, width: 360, height: 360 });
    // The dialog is to the lower right, so the arrow points up and to the left.
    expect(arrow.angle).toBeLessThan(-90);
    // The tip is outside the target (here just below it, on the dialog's side), never on top of it.
    const inside = arrow.x >= target.left && arrow.x <= target.left + target.width && arrow.y >= target.top && arrow.y <= target.top + target.height;
    expect(inside).toBe(false);
    expect(arrow.y).toBeGreaterThan(target.top + target.height);
  });
});
