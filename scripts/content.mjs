// Loads the plain browser scripts in assets/js so Node scripts can use the same content and logic.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (name) => readFileSync(new URL(`../assets/js/${name}.js`, import.meta.url), 'utf8');
export const { Graphic, TEMPLATES, LINKS, GROUPS, sampleColors } = vm.runInThisContext(
  `(() => {${['qr', 'icons', 'metrics', 'graphic', 'data'].map(read).join('\n')}
  return { Graphic, TEMPLATES, LINKS, GROUPS, sampleColors };})()`,
);
// The brand that templates are shown with until someone sets up their own
export const SAMPLE = Graphic.normalizeBrand({ name: 'Your Health Department', site: 'yourcounty.gov' });
export const sampleFor = (t) => ({ ...SAMPLE, ...sampleColors(t) });
