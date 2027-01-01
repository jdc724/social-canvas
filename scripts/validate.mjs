// Checks the sizes, the layout of thousands of graphics, color contrast, the templates and every internal link.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Graphic, GROUPS, LINKS, SAMPLE, sampleFor, TEMPLATES } from './content.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const errors = [];
const need = (ok, message) => ok || errors.push(message);

/* ---------- sizes ---------- */
const ids = Graphic.SIZES.map((z) => z.id);
need(new Set(ids).size === ids.length, 'Size ids must be unique');
for (const z of Graphic.SIZES) {
  const [t, r, b, l] = z.safe;
  need(z.w - l - r > 200 && z.h - t - b > 150, `${z.id}: no room left inside the covered areas`);
}

/* ---------- layout: words stay inside the graphic, out of covered areas and pictures, and apart ---------- */
const pictures = (id) => ({ logo: { w: 900, h: 300, url: 'x' }, photo: { w: 1600, h: 1200, url: 'x' } })[id];
function problems(d, brand, id, n = 0) {
  const sc = Graphic.scene(d, brand, id, pictures, n);
  const out = [];
  const { safe: s, pic, panel, colors: c } = sc;
  const texts = sc.groups.flatMap((g) => (g.clip ? [] : g.out)).filter((x) => x.t === 'text');
  const boxes = texts.map((x) => {
    const w = Graphic.width(x.text, x.face) * x.s;
    // an opening quote mark fills only the top of its line
    const tall = x.text === '“' ? 0.34 : 0.72;
    const left = x.mid ? x.x + (x.w - w) / 2 : x.rtl ? x.x + x.w - w : x.x;
    return { x: left, y: x.y - x.s * 0.72, w, h: x.s * tall, text: x.text, f: x.f, s: x.s };
  });
  for (const [i, a] of boxes.entries()) {
    if (![a.x, a.y, a.w, a.h].every(Number.isFinite)) out.push(`“${a.text}” has no place`);
    if (a.x < s.x - 1 || a.y < s.y - 1 || a.x + a.w > s.x + s.w + 1 || a.y + a.h > s.y + s.h + 1)
      out.push(`“${a.text}” is in a covered area`);
    if (
      panel &&
      (a.x < panel.x || a.y < panel.y || a.x + a.w > panel.x + panel.w || a.y + a.h > panel.y + panel.h)
    )
      out.push(`“${a.text}” is off the card`);
    if (pic && a.x < pic.x + pic.w && pic.x < a.x + a.w && a.y < pic.y + pic.h && pic.y < a.y + a.h)
      out.push(`“${a.text}” is on the picture`);
    for (const b of boxes.slice(i + 1))
      if (a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1)
        out.push(`“${a.text}” touches “${b.text}”`);
    if (!sc.tight && a.s < sc.smallest * 0.89) out.push(`“${a.text}” is too small`);
  }
  for (const [x, y] of [
    [c.ink, c.bg],
    [c.hiInk, c.hi],
  ])
    if (Graphic.contrast(x, y) < 4.5) out.push(`${x} on ${y} is hard to read`);
  if (!sc.dropped.length && !sc.tight)
    for (const f of Graphic.KINDS[n ? 'message' : d.kind][2])
      if (f !== 'items' && Graphic.view(d, id, n)[f].trim() && !texts.some((x) => x.f === f))
        out.push(`${f} is missing`);
  return out;
}

const styles = [
  {},
  { align: 'center', layout: 'last' },
  { layout: 'card', partner: 'logo', qr: 'example.org/a-long-address/for-testing' },
  { pic: { type: 'none' } },
  { pic: { type: 'photo', photo: 'photo' } },
];
let drawn = 0;
need(new Set(TEMPLATES.map((t) => t.slug)).size === TEMPLATES.length, 'Template slugs must be unique');
for (const t of TEMPLATES) {
  const d = Graphic.normalize(t.design);
  need(Object.hasOwn(GROUPS, t.group), `${t.slug}: unknown group`);
  need(t.tip && t.summary, `${t.slug}: needs a tip and a summary`);
  need(
    (t.links ?? []).every((id) => LINKS[id]),
    `${t.slug}: a source is missing from LINKS`,
  );
  need(!t.design.pic.icon || d.pic.icon === t.design.pic.icon, `${t.slug}: unknown icon`);
  for (const [k, v] of Object.entries(t.design))
    if (typeof v === 'string') need(d[k] === v, `${t.slug}: ${k} is not allowed or is too long`);
  for (const c of Graphic.check(d, sampleFor(t), pictures))
    need(c.ok || /^Replace \[/.test(c.fail), `${t.slug}: ${c.fail}`);
  for (const style of styles)
    for (const font of Object.keys(style).length ? [Graphic.FONTS[0]] : Graphic.FONTS)
      for (const logo of ['', 'logo'])
        for (const id of ids) {
          drawn++;
          const x = Graphic.normalize({ ...t.design, ...style });
          for (let n = 0; n < Graphic.slides(x, Graphic.size(id)); n++)
            for (const p of problems(x, { ...sampleFor(t), font, logo }, id, n))
              errors.push(`${t.slug} ${id} slide ${n + 1} ${font} ${JSON.stringify(style)}: ${p}`);
        }
}
for (const id of Object.keys(LINKS)) {
  need(
    LINKS[id].length === 2 && LINKS[id][1].startsWith('https://'),
    `Link ${id}: needs a title and address`,
  );
  need(
    TEMPLATES.some((t) => t.links?.includes(id)),
    `Link ${id}: not used by any template`,
  );
}

// made-up graphics with every kind of color and far too few or too many words, the same ones each time
let seed = 11;
const roll = (n) => (seed = (seed * 48271) % 2147483647) % n;
const from = (list) => list[roll(list.length)];
const WORDS = ['a', 'flu', 'clinic', 'Saturday', 'immunization', 'neighborhoods', 'vacunación', 'sức khỏe', '健康', 'الصحة', 'здоровье', 'yourcounty.gov/health']; // prettier-ignore
const phrase = (n) => Array.from({ length: roll(n + 1) }, () => from(WORDS)).join(' ');
const shade = () => '#' + (roll(0x1000000) + 0x1000000).toString(16).slice(1);
for (let k = 0; k < 1500; k++) {
  const d = Graphic.normalize({
    kind: from(Object.keys(Graphic.KINDS)),
    kicker: phrase(4), headline: phrase(14), body: phrase(20), figure: phrase(2), when: phrase(8), where: phrase(8),
    cta: phrase(5), source: phrase(5), items: Array.from({ length: roll(8) }, () => phrase(10)),
    mark: from(Object.keys(Graphic.MARKS)), scheme: from(Object.keys(Graphic.SCHEMES)),
    pattern: from(Object.keys(Graphic.PATTERNS)), layout: from(Object.keys(Graphic.LAYOUTS)), partner: from(['', 'logo']), qr: from(['', 'example.org']),
    slides: Array.from({ length: roll(4) }, () => ({ headline: phrase(10), body: phrase(25), icon: from(['', 'none', 'heart']), scheme: from(['', 'pop']) })), align: from(['left', 'center']),
    pic: { type: from(['icon', 'photo', 'pattern', 'none']), photo: 'photo', x: roll(101), y: roll(101), zoom: 100 + roll(200) },
  }); // prettier-ignore
  const brand = Graphic.normalizeBrand({
    name: phrase(5), site: phrase(2), main: shade(), accent: shade(), pop: shade(), font: from(Graphic.FONTS),
    logo: from(['', 'logo']), round: !roll(2), plate: !roll(2),
  }); // prettier-ignore
  const id = from(ids);
  for (const p of problems(d, brand, id, roll(Graphic.slides(d, Graphic.size(id)))))
    errors.push(`Made-up ${k} ${d.kind} ${id}: ${p}`);
  drawn++;
}

/* ---------- opened files cannot break the page ---------- */
const bad = '"><img src=x onerror=alert(1)><script>';
const hostile = Graphic.normalize({
  kind: 'constructor', headline: bad, kicker: bad, body: bad, scheme: '__proto__', items: [bad, null, 4], sizes: [bad, 'x-post'],
  pic: { type: 'icon', icon: 'toString', x: 'NaN', zoom: 1e9 }, brand: bad,
  slides: [null, { headline: bad, icon: 'valueOf', scheme: 'constructor' }], over: { 'x-post': { headline: bad, kind: 'x', items: [bad] }, __proto__: {} }, qr: bad, partner: bad,
}); // prettier-ignore
const evil = Graphic.normalizeBrand({ name: bad, main: 'red;}', font: bad, logo: bad });
for (const id of ids)
  assert.ok(
    !/<script|<img|onerror=a/i.test(
      Graphic.svg(Graphic.scene(hostile, evil, id)).replace(/&lt;.*?&gt;/g, ''),
    ),
  );
assert.equal(hostile.sizes.join(), 'x-post');
for (const x of [null, 7, [], { pic: 3, items: 'x' }])
  for (const id of ids) Graphic.svg(Graphic.scene(Graphic.normalize(x), Graphic.normalizeBrand(x), id));

/* ---------- words for one size, slides and QR links ---------- */
const d2 = Graphic.normalize({
  headline: 'A',
  cta: 'B',
  slides: [{ headline: 'C' }, { headline: 'D', alt: 'E' }],
  over: { 'x-post': { cta: '' } },
});
assert.equal(Graphic.view(d2, 'x-post').cta, '');
assert.equal(Graphic.view(d2, 'x-post').headline, 'A');
assert.equal(Graphic.altText(d2, SAMPLE, 'x-post'), 'A. From Your Health Department.');
assert.deepEqual(
  [1, 2].map((n) => Graphic.altText(d2, SAMPLE, '', n)),
  ['C.', 'E'],
);
assert.equal(Graphic.scene(d2, SAMPLE, 'x-post').total, 3);
assert.equal(Graphic.scene(d2, SAMPLE, 'facebook-link').total, 1);
assert.deepEqual(['a.gov', ' http://a.gov/b ', '[a.gov]', 'two words', ''].map(Graphic.qrText), [
  'https://a.gov',
  'http://a.gov/b',
  '',
  '',
  '',
]);

/* ---------- alt text ---------- */
assert.equal(
  Graphic.describe(
    Graphic.normalize({ kind: 'list', headline: 'Two steps', items: ['Wet', 'Dry?'], mark: 'number' }),
    Graphic.normalizeBrand({ name: 'Maple County' }),
  ),
  'Two steps. 1. Wet. 2. Dry? From Maple County.',
);

/* ---------- pages ---------- */
const files = [
  'index.html',
  ...['templates', 'sizes', 'guide'].flatMap((d) =>
    readdirSync(join(ROOT, d))
      .filter((f) => f.endsWith('.html'))
      .map((f) => `${d}/${f}`),
  ),
];
const text = new Map(files.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]));
const titles = new Map();
for (const [file, page] of text) {
  const title = page.match(/<title>(.*?)<\/title>/)[1];
  need(!titles.has(title), `${file}: same title as ${titles.get(title)}`);
  titles.set(title, file);
  const description = page.match(/<meta name="description" content="(.*?)"/)[1];
  need(description.length <= 200, `${file}: description is ${description.length} characters`);
  for (const [, json] of page.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g))
    JSON.parse(json);
  for (const [, href] of page.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:)/.test(href)) continue;
    const [address, hash] = href.split('#');
    const [path, query] = address.split('?');
    if (query)
      need(
        TEMPLATES.some((t) => query === `use=${t.slug}`),
        `${file}: unknown template ${href}`,
      );
    let target = path ? normalize(join(dirname(file), path)) : file;
    if (target === '.' || target === './') target = 'index.html';
    if (target.endsWith('/') || ['templates', 'sizes', 'guide'].includes(target))
      target = join(target, 'index.html');
    need(existsSync(join(ROOT, target)), `${file}: broken link ${href}`);
    if (hash && target === 'index.html')
      need(['start', 'edit', 'main'].includes(hash), `${file}: unknown view ${href}`);
    else if (hash) need(text.get(target)?.includes(`id="${hash}"`), `${file}: no section for ${href}`);
  }
}
if (errors.length) {
  console.error([...errors.slice(0, 40), `${errors.length} problems`].join('\n'));
  process.exit(1);
}
console.log(
  `${TEMPLATES.length} templates, ${ids.length} sizes, ${drawn} layouts, ${Object.keys(LINKS).length} links and ${files.length} pages are valid.`,
);
