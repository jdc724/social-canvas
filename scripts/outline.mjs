// Turns words into paths, so generated pictures look right without loading a font.
// Make one for each picture: a letter is drawn once and then reused.
import { readFileSync } from 'node:fs';
import * as fontkit from 'fontkit';
import { Graphic } from './content.mjs';

const fonts = new Map();
const font = (face, set) => {
  const file = `${face.slice(0, -4).toLowerCase().replace(/ /g, '-')}-${set}-${face.slice(-3)}-normal.woff2`;
  if (!fonts.has(file))
    fonts.set(file, fontkit.create(readFileSync(new URL(`../assets/fonts/${file}`, import.meta.url))));
  return fonts.get(file);
};
const round = (v) => Math.round(v * 10) / 10;

export function outliner() {
  const seen = new Map();
  return (s) => {
    const f = ['latin', 'latin-ext', 'vietnamese']
      .map((set) => font(s.face, set))
      .find((f) => [...s.text].every((c) => f.hasGlyphForCodePoint(c.codePointAt(0))));
    if (!f) throw new Error(`No single font file has every letter in "${s.text}"`);
    const k = s.s / f.unitsPerEm;
    const run = f.layout(s.text);
    const [x, side] = Graphic.anchor(s);
    let at = x - (side === 'middle' ? (run.advanceWidth * k) / 2 : 0);
    const out = run.glyphs.map((g, i) => {
      const [gx, gy] = [round(at + run.positions[i].xOffset * k), round(s.y)];
      at += run.positions[i].xAdvance * k;
      if (!g.path.commands.length) return '';
      const key = `${s.face} ${round(s.s)} ${g.id}`;
      if (seen.has(key)) return `<use href="#${seen.get(key)}" x="${gx}" y="${gy}"/>`;
      seen.set(key, `g${seen.size}`);
      const d = g.path
        .transform(k, 0, 0, -k, 0, 0)
        .toSVG()
        .replace(/-?\d+\.\d+(e-?\d+)?/g, (v) => round(+v));
      return `<g transform="translate(${gx} ${gy})"><path id="${seen.get(key)}" d="${d}"/></g>`;
    });
    return `<g fill="${s.fill}">${out.join('')}</g>`;
  };
}
