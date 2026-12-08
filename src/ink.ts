/**
 * Text kept inside its box by its ink, not its advance: the kit fits a text
 * by its advance, but some glyphs paint past it (a "T" or an "A" before its
 * start in some fonts, a bold "t" after its width, round digits a little
 * under the baseline), and on a tile's edge that would be cut off.
 */
import type { Graphics, RenderContext } from '@kiosko/sdk';

type Ctx = RenderContext<any, any>;
type TextOpts = Parameters<Ctx['kit']['drawTracked']>[4];

/**
 * How far a text's ink goes past where the kit puts it, in whole pixels: its
 * first letter before its start (a "T" or an "A" in some fonts) and its last
 * one past its width (a bold "t"). Measured with the font that paints it, as
 * each system paints with its own, and rounded up.
 */
export function overhang(g: Graphics, kit: Ctx['kit'], text: string, o: TextOpts): { left: number; right: number } {
  const chars = [...text];
  if (!chars.length) return { left: 0, right: 0 };
  const small = o.smallCaps === true && !kit.hasCjk(text);
  const measure = (ch: string) => {
    const lower = small && ch !== ch.toUpperCase() && ch === ch.toLowerCase();
    g.font = `${lower ? o.size * (o.capRatio ?? 0.76) : o.size}px "${o.family}"`;
    return g.measureText(small ? ch.toUpperCase() : ch);
  };
  g.save();
  const first = measure(chars[0]!);
  const last = measure(chars.at(-1)!);
  g.restore();
  return { left: Math.max(0, Math.ceil(first.actualBoundingBoxLeft)), right: Math.max(0, Math.ceil(last.actualBoundingBoxRight - last.width)) };
}

/**
 * A text from `x` (or, right-aligned, up to `x`), cut to `max` wide by its
 * ink rather than its advance, so a text on the tile's edge paints nothing
 * past it whatever the font.
 */
export function drawFitted(g: Graphics, kit: Ctx['kit'], text: string, x: number, y: number, max: number, o: TextOpts): number {
  const whole = overhang(g, kit, text, o);
  const shown = kit.truncate(g, text, Math.max(0, max - whole.left - whole.right), o);
  const ink = shown === text ? whole : overhang(g, kit, shown, o);
  return kit.drawTracked(g, shown, o.align === 'right' ? x - ink.right : x + ink.left, y, o);
}

/** How far a text's ink goes under its baseline, in whole pixels, measured with the font that paints it. */
export function inkBelow(g: Graphics, text: string, o: TextOpts): number {
  g.save();
  g.font = `${o.size}px "${o.family}"`;
  const m = g.measureText(text);
  g.restore();
  return Math.max(0, Math.ceil(m.actualBoundingBoxDescent));
}
