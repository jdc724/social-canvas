// Browser tests: editing, keyboard use, photos, brands, downloads, page errors, sideways scrolling and axe rules.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { Graphic, TEMPLATES } from './content.mjs';
import { serve } from './serve.mjs';

const jsqr = readFileSync(createRequire(import.meta.url).resolve('jsqr'), 'utf8');
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE = JSON.parse(readFileSync(ROOT + 'site.json', 'utf8')).site;
const OUT = fileURLToPath(new URL('../test-output/', import.meta.url));
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
const server = await serve(0);
const url = `http://127.0.0.1:${server.address().port}/`;
// CHROMIUM_PATH points to a browser that is already installed
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const problems = [];

async function open(options) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options });
  const page = await context.newPage();
  // 404.html uses full addresses, because it can be shown at any depth
  await context.route(SITE + '**', (r) =>
    r.fulfill({ path: ROOT + new URL(r.request().url()).pathname.replace(new URL(SITE).pathname, '') }),
  );
  page.on('pageerror', (e) => problems.push(`Script error: ${e.message}`));
  page.on('request', (r) => {
    if (!r.url().startsWith(url) && !r.url().startsWith(SITE) && !/^(blob|data):/.test(r.url()))
      problems.push(`Something was requested from ${r.url()}`);
  });
  return page;
}
const visit = async (page, path) => {
  await page.goto(url + path);
  if (!/templates|sizes|guide|404/.test(path)) await page.waitForSelector('body[data-ready]');
};
async function audit(page, label) {
  if (!(await page.evaluate('!!window.axe'))) await page.evaluate(axe);
  const found = await page.evaluate(
    `axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes[0].html.slice(0, 160)))`,
  );
  problems.push(...found.map((f) => `${label}: ${f}`));
  if (await page.evaluate('document.documentElement.scrollWidth > innerWidth'))
    problems.push(`${label}: scrolls sideways`);
}
const store = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('social-canvas-v1')));
const saved = async (page) => {
  const s = await store(page);
  return s.items.find((i) => i.id === s.cur).d;
};
const brand = async (page) => {
  const s = await store(page);
  return s.brands.find((i) => i.id === s.items.find((x) => x.id === s.cur).d.brand).b;
};
const focused = (page) => page.evaluate('document.activeElement.id');
const grab = async (page, button) => {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
  return { name: file.suggestedFilename(), data: readFileSync(await file.path()) };
};
// every file in an uncompressed .zip
function unzip(data) {
  const files = new Map();
  for (let at = 0; data.readUInt32LE(at) === 0x04034b50;) {
    const [size, name] = [data.readUInt32LE(at + 18), data.readUInt16LE(at + 26)];
    files.set(
      data.toString('utf8', at + 30, at + 30 + name),
      data.subarray(at + 30 + name, at + 30 + name + size),
    );
    at += 30 + name + size;
  }
  return files;
}
const pngSize = (d) => [d.readUInt32BE(16), d.readUInt32BE(20)];

try {
  const page = await open({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });

  /* ---------- a new graphic, by keyboard ---------- */
  await visit(page, '');
  await page.click('#connect-close');
  await page.focus('[data-kind=list]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#w-headline');
  assert.equal(await focused(page), 'w-headline', 'a new graphic asks for its headline');
  await page.keyboard.type('Beat the heat');
  await page.keyboard.press('Tab');
  assert.equal(await focused(page), 'w-items');
  await page.keyboard.type('Drink water\nRest in the shade\n\nCheck on neighbors');
  let d = await saved(page);
  assert.equal(d.headline, 'Beat the heat');
  assert.deepEqual(d.items, ['Drink water', 'Rest in the shade', 'Check on neighbors']);
  await page.waitForFunction(() => document.querySelector('#h-edit').textContent === 'Beat the heat');
  assert.equal(await page.locator('#canvas [data-size]').count(), Graphic.STARTERS.length);
  await page.keyboard.press('ControlOrMeta+z');
  assert.deepEqual((await saved(page)).items, [], 'undo');
  await page.click('#redo');
  assert.equal((await saved(page)).items.length, 3, 'redo');
  await page.reload();
  await page.waitForSelector('#w-headline');
  assert.equal(await page.inputValue('#w-headline'), 'Beat the heat', 'work survives a reload');

  // changing the kind keeps every word
  await page.focus('#w-kind');
  await page.selectOption('#w-kind', 'quote');
  assert.equal(await focused(page), 'w-kind');
  await page.selectOption('#w-kind', 'list');
  assert.match(await page.inputValue('#w-items'), /Rest in the shade/);

  assert.ok(
    await page.evaluate('document.documentElement.scrollHeight <= innerHeight'),
    'the editor fits the window',
  );

  // tabs by arrow key, sizes by check box
  await page.focus('#tab-words');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  assert.equal(await focused(page), 'tab-sizes');
  await page.click('[data-pick=none]');
  await page.waitForSelector('#canvas .empty');
  await page.check('#z-youtube-banner');
  await page.check('#z-instagram-square');
  assert.deepEqual((await saved(page)).sizes, ['instagram-square', 'youtube-banner'], 'in the usual order');
  await page.waitForSelector('#canvas [data-size=youtube-banner]');
  await page.click('#canvas [data-size=youtube-banner]');
  assert.equal(await page.inputValue('#show'), 'youtube-banner');
  await page.click('#cover');
  assert.equal(await page.getAttribute('#cover', 'aria-pressed'), 'true');
  await page.click('#cover');
  await page.click('#canvas [data-f=headline]');
  assert.equal(await focused(page), 'w-headline', 'words on the graphic lead to their field');

  /* ---------- look and photo ---------- */
  await page.click('#tab-look');
  await page.click('label:has([name=scheme][value=accent])');
  await page.click('label:has([name=icon][value=heart])');
  await page.click('label:has([name=pic][value=photo])');
  assert.equal((await saved(page)).scheme, 'accent');
  const make = async (w, h, paint, type = 'image/png') => {
    const text = await page.evaluate(
      ([w, h, paint, type]) => {
        const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
        new Function('x', 'w', 'h', paint)(c.getContext('2d'), w, h);
        return c.toDataURL(type, 0.95).split(',')[1];
      },
      [w, h, paint, type],
    );
    return Buffer.from(text, 'base64');
  };
  const noisy =
    'for(let i=0;i<w;i+=3)for(let j=0;j<h;j+=3){x.fillStyle=`rgb(${i*j%255},${(i*7+j)%255},${(j*13+i*i)%255})`;x.fillRect(i,j,3,3)}';
  await page.setInputFiles('#photo-file', {
    name: 'p.jpg',
    mimeType: 'image/jpeg',
    buffer: await make(3000, 2000, noisy, 'image/jpeg'),
  });
  await page.waitForSelector('#photo-alt');
  assert.equal(await focused(page), 'photo-alt', 'a photo asks for its description');
  await page.keyboard.type('A family under a tree');
  await page.focus('#photo-x');
  await page.keyboard.press('End');
  assert.equal((await saved(page)).pic.x, 100);
  await page.selectOption('#show', 'instagram-square');
  await page.waitForTimeout(200); // the focus key's redraw
  const photo = await page.locator('#canvas [data-photo]').boundingBox();
  const stage = await page.locator('#canvas svg').boundingBox();
  await page.mouse.move(stage.x + stage.width / 2, stage.y + 20);
  await page.mouse.down();
  await page.mouse.move(stage.x + stage.width / 2, stage.y - 60, { steps: 4 });
  await page.mouse.up();
  assert.ok(photo.height > 50 && (await saved(page)).pic.y > 50, 'dragging moves the photo');
  await page.setInputFiles('#photo-file', {
    name: 'x.png',
    mimeType: 'image/png',
    buffer: Buffer.from('no'),
  });
  await page.waitForFunction(() => /can’t open/.test(document.querySelector('#note').textContent));
  await page.reload();
  await page.waitForSelector('#w-headline');
  await page.selectOption('#show', 'instagram-square');
  assert.equal(await page.locator('#canvas [data-photo]').count(), 1, 'the photo survives a reload');

  /* ---------- brand ---------- */
  await page.click('#tab-brand');
  await page.fill('#b-name', 'Maple County Health');
  await page.fill('#b-site', 'maplecounty.example');
  await page.setInputFiles('#logo-file', {
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: await make(
      400,
      200,
      "x.fillStyle='#7a1f5c';x.fillRect(50,50,200,100);x.fillStyle='#ffc400';x.fillRect(250,50,100,100)",
    ),
  });
  await page.waitForSelector('#logo-colors');
  const logo = await page.evaluate(() => {
    const i = document.querySelector('.logo img');
    return [i.naturalWidth, i.naturalHeight];
  });
  assert.deepEqual(logo, [300, 100], 'empty space around a logo is trimmed');
  await page.click('#logo-colors');
  let b = await brand(page);
  assert.equal(b.main, '#7a1f5c');
  assert.equal(b.accent, '#ffc400');
  await page.fill('#h-pop', '0b5c4e');
  assert.equal((await brand(page)).pop, '#0b5c4e');
  await page.fill('#h-pop', 'green');
  await page.press('#h-pop', 'Tab');
  assert.equal(await page.inputValue('#h-pop'), '#0b5c4e', 'a wrong color is put back');
  await page.click('label:has([name=font][value=Nunito])');
  await page.click('#b-add');
  assert.equal(await focused(page), 'b-name');
  await page.keyboard.type('WIC');
  assert.equal((await store(page)).brands.length, 2);
  await page.selectOption('#b-pick', { label: 'Maple County Health' });
  assert.equal((await brand(page)).font, 'Nunito', 'each brand keeps its own look');
  await page.selectOption('#b-pick', { label: 'WIC' });
  await page.click('#b-drop');
  await page.click('#ask-yes');
  assert.equal((await store(page)).brands.length, 1);
  assert.equal((await brand(page)).name, 'Maple County Health');

  /* ---------- downloads: every size, exact pixels ---------- */
  await page.click('#tab-sizes');
  await page.click('[data-pick=all]');
  await page.click('#tab-out');
  assert.match(
    await page.inputValue('#x-alt'),
    /^Beat the heat\. 1\. Drink water\..*Photo: A family under a tree\. From Maple County Health\.$/,
  );
  const zip = await grab(page, '#x-zip');
  assert.equal(zip.name, 'beat-the-heat.zip');
  const files = unzip(zip.data);
  assert.equal(files.size, Graphic.SIZES.length + 1);
  assert.match(files.get('alt-text.txt').toString(), /^Beat the heat/);
  writeFileSync(`${OUT}all.zip`, zip.data);
  for (const z of Graphic.SIZES) {
    const [name, data] = [...files].find(([n]) => n.includes(`-${z.id}-${z.w}x${z.h}.`));
    writeFileSync(OUT + name, data);
    assert.ok(data.length <= z.max * 1e6, `${z.id} is over the platform's limit`);
    if (name.endsWith('.png')) assert.deepEqual(pngSize(data), [z.w, z.h], z.id);
    else assert.equal(data.readUInt16BE(0), 0xffd8);
  }
  await page.check('#x-double');
  const one = await grab(page, '[data-save=linkedin-cover]');
  assert.match(one.name, /linkedin-cover-3024x512\.(png|jpg)$/);

  const large = await grab(page, '[data-save=bluesky-post]');
  assert.match(large.name, /2160x2160\.jpg$/, 'a picture over the platform’s limit becomes a JPG');
  assert.ok(large.data.length <= 1e6);

  // the downloaded picture matches the preview
  await visit(page, '?use=quit-smoking');
  await page.evaluate(() => document.fonts.ready);
  await page.click('#tab-out');
  const plain = await grab(page, '[data-save=x-post]');
  assert.deepEqual(pngSize(plain.data), [1600, 900]);
  await page.selectOption('#show', 'x-post');
  const off = await page.evaluate(async (bytes) => {
    const read = async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: 400, height: 225 });
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0, 400, 225);
      return x.getImageData(0, 0, 400, 225).data;
    };
    const a = await read(URL.createObjectURL(new Blob([new Uint8Array(bytes)])));
    const svg = document.querySelector('#canvas svg').outerHTML.replace(/<text[\s\S]*?<\/text>/g, '');
    const b = await read('data:image/svg+xml,' + encodeURIComponent(svg));
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) > 90) n++;
    return n / (a.length / 4);
  }, Array.from(plain.data));
  assert.ok(off > 0.01 && off < 0.2, `only the words differ from a preview without words (${off})`);

  /* ---------- carousels ---------- */
  await visit(page, '?use=handwashing');
  await page.click('#s-split');
  assert.equal(await focused(page), 's-1-headline');
  d = await saved(page);
  assert.equal(d.slides.length, 5);
  assert.equal(d.slides[2].headline, 'Scrub for at least 20 seconds');
  await page.click('[data-move="3,-1"]');
  assert.equal(await focused(page), 's-2-headline');
  assert.equal((await saved(page)).slides[1].headline, 'Scrub for at least 20 seconds');
  await page.click('[data-cut="5"]');
  await page.click('#s-add');
  assert.equal(await focused(page), 's-5-headline');
  await page.keyboard.type('All done');
  await page.selectOption('#s-5-icon', 'heart');
  await page.selectOption('#s-5-scheme', 'pop');
  await page.focus('#show');
  await page.selectOption('#show', 'instagram-portrait');
  await page.click('#turn-next');
  assert.equal(await page.textContent('#turn-n'), 'Slide 2 of 6');
  await page.click('#canvas [data-f=headline]');
  assert.equal(await focused(page), 's-1-headline', 'words on a slide lead to their field');
  await page.focus('#s-5-headline');
  await page.waitForFunction(() => document.querySelector('#turn-n').textContent === 'Slide 6 of 6');
  await page.selectOption('#show', 'slides');
  assert.equal(await page.locator('#canvas [data-slide]').count(), 6);
  await page.click('#canvas [data-slide="3"]');
  assert.equal(await page.textContent('#turn-n'), 'Slide 4 of 6');

  // different words at one size
  await page.selectOption('#show', 'facebook-link');
  await page.check('#w-own');
  await page.fill('#w-headline', 'Wash up');
  d = await saved(page);
  assert.equal(d.headline, 'Five steps to clean hands');
  assert.equal(d.over['facebook-link'].headline, 'Wash up');
  await page.selectOption('#show', 'instagram-portrait');
  assert.equal(await page.inputValue('#w-headline'), 'Five steps to clean hands');

  // the flyer's QR code can be scanned
  await page.click('#tab-look');
  await page.fill('#l-qr', 'maplecounty.example/hands');
  await page.click('#l-print');
  await page.click('label:has([name=layout][value=card])');
  await page.click('#tab-sizes');
  for (const id of ['linkedin-post', 'x-post', 'instagram-story']) await page.uncheck('#z-' + id);
  await page.click('#tab-out');
  const deck = unzip((await grab(page, '#x-zip')).data);
  assert.deepEqual(
    [...deck.keys()].filter((n) => n.includes('portrait')).map((n) => n.match(/slide-\d/)[0]),
    [1, 2, 3, 4, 5, 6].map((n) => `slide-${n}`),
  );
  assert.match(
    deck.get('alt-text.txt').toString(),
    /Slide 6: All done\.[\s\S]*Facebook link preview: Wash up\./,
  );
  for (const [name, data] of deck) writeFileSync(OUT + name, data);
  const flyer = [...deck].find(([n]) => n.includes('letter-flyer'))[1];
  assert.deepEqual(pngSize(flyer), [2550, 3300]);
  await page.evaluate(jsqr);
  for (const part of ['letter-flyer', 'lobby-screen']) {
    const code = await page.evaluate(
      async (text) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + text;
        await img.decode();
        const c = Object.assign(document.createElement('canvas'), {
          width: img.width / 2,
          height: img.height / 2,
        });
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0, c.width, c.height);
        return window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data;
      },
      [...deck].find(([n]) => n.includes(part))[1].toString('base64'),
    );
    assert.equal(code, 'https://maplecounty.example/hands', part);
  }

  // partner logo, and the template filter
  await page.click('#tab-look');
  await page.setInputFiles('#partner-file', {
    name: 'p.png',
    mimeType: 'image/png',
    buffer: await make(200, 100, "x.fillStyle='#246';x.fillRect(0,0,w,h)"),
  });
  await page.waitForSelector('#l-partnerName');
  assert.equal(await focused(page), 'l-partnerName');
  await page.keyboard.type('Maple Schools');
  await page.click('#tab-out');
  assert.match(await page.inputValue('#x-alt'), /From Maple County Health and Maple Schools\.$/);
  await page.click('#n-start');
  await page.click('label:has([name=group][value=carousels])');
  assert.equal(
    await page.locator('.thumbs li:visible').count(),
    TEMPLATES.filter((t) => t.group === 'carousels').length,
  );

  // real letters are no wider than the layout expects
  const wide = await page.evaluate(
    async (texts) => {
      const out = [];
      const c = document.createElement('canvas').getContext('2d');
      for (const f of Graphic.FONTS)
        for (const w of [600, 800]) {
          await document.fonts.load(`${w} 100px "${f}"`, texts.join(''));
          c.font = `${w} 100px "${f}"`;
          for (const t of texts) {
            const [real, want] = [c.measureText(t).width, Graphic.width(t, `${f} ${w}`) * 100];
            if (real > want * 1.012 + 1 || real < want * 0.93)
              out.push(`${f} ${w} “${t}”: ${real} and ${want}`);
          }
        }
      return out;
    },
    [
      'Get your flu shot before the holidays',
      'Vacunación gratis para niños',
      'Hãy tiêm vắc-xin cúm',
      'Łódź, Türkçe, 1-800-555-0100',
      'AVAST To Wa Yo.',
    ],
  );
  assert.deepEqual(wide, []);

  /* ---------- editable copies and backups ---------- */
  await visit(page, '#edit');
  await page.click('#tab-out');
  await page.click('#n-start');
  await page.waitForSelector('#mine-list li');
  const backup = await grab(page, '#backup-all');
  assert.equal(backup.name, 'social-canvas-backup.json');
  const fresh = await open({ viewport: { width: 1400, height: 900 } });
  await visit(fresh, '');
  const file = { name: 'b.json', mimeType: 'application/json', buffer: backup.data };
  await fresh.setInputFiles('#restore-file', file);
  await fresh.waitForFunction(() =>
    /3 graphics and 1 brand opened/.test(document.querySelector('#restore-msg').textContent),
  );
  assert.ok((await fresh.locator('#mine-list image').count()) >= 2, 'photos and logos come along');
  assert.ok((await fresh.locator('.thumbs .mine').count()) > 0, 'templates use the brand');
  await fresh.setInputFiles('#restore-file', file);
  await fresh.waitForFunction(() => /already here/.test(document.querySelector('#restore-msg').textContent));
  await fresh.setInputFiles('#restore-file', { ...file, buffer: Buffer.from('{"x":1}') });
  await fresh.waitForFunction(() => /does not hold/.test(document.querySelector('#restore-msg').textContent));
  await fresh.locator('[data-copy]').first().click();
  assert.equal(await fresh.locator('#mine-list li').count(), 4);
  await fresh.locator('[data-drop]').first().click();
  await fresh.click('#ask-yes');
  assert.equal(await fresh.locator('#mine-list li').count(), 3);

  /* ---------- the live demo ---------- */
  const demo = await open({ viewport: { width: 1400, height: 900 } });
  await visit(demo, '');
  for (const [words, icon] of [
    ['Protect your family from ticks', 'animal-tick'],
    ['School starts Monday', 'child-care'],
    ['Treatment works', 'megaphone'],
    ['Get tested for HIV', 'test-tubes'],
  ]) {
    await demo.fill('#t-words', words);
    const path = await demo.evaluate((id) => ICONS[id][2], icon);
    assert.ok(await demo.locator(`#sample path[d="${path}"]`).count(), `${words}: ${icon}`);
  }
  const shown = () => demo.locator('#sample svg').first();
  await demo.fill('#t-words', 'Free lead testing for children');
  assert.match(await shown().getAttribute('aria-label'), /Free lead testing for children/);
  await demo.check('[name=t-set][value=Plum]', { force: true });
  await demo.check('[name=t-size][value=instagram-story]', { force: true });
  assert.equal(await shown().getAttribute('viewBox'), '0 0 1080 1920');
  await demo.press('#t-words', 'Enter');
  await demo.waitForSelector('#w-headline');
  assert.equal(await focused(demo), 'w-headline');
  assert.equal((await saved(demo)).headline, 'Free lead testing for children');
  assert.equal((await saved(demo)).pic.icon, 'test-tubes', 'the picture follows the words');
  assert.equal((await brand(demo)).main, Graphic.PALETTES.Plum[0], 'the colors become the brand');

  /* ---------- shuffle and the phone ---------- */
  const looks = async () => JSON.stringify(await saved(demo));
  const first = await looks();
  await demo.click('#shuffle');
  assert.notEqual(await looks(), first);
  assert.equal((await saved(demo)).headline, 'Free lead testing for children');
  await demo.click('#undo');
  assert.equal(await looks(), first, 'a shuffle can be undone');
  await demo.click('#phone');
  await demo.waitForSelector('#canvas .phone svg[role=img]');
  assert.equal(await demo.getAttribute('#phone', 'aria-pressed'), 'true');
  await audit(demo, 'phone, with the pointer on its button');
  await demo.click('#canvas [data-f=headline]');
  assert.equal(await focused(demo), 'w-headline', 'words on the phone lead to their field');
  await demo.selectOption('#show', 'instagram-story');
  await demo.waitForSelector('.phone.full');
  await audit(demo, 'story on a phone');
  assert.equal(await demo.locator('.glide').count(), 0, 'nothing moves when less motion is asked for');
  await visit(demo, '');
  await demo.click('#t-last');
  await demo.waitForSelector('#w-headline');

  /* ---------- movement ---------- */
  const lively = await open({ viewport: { width: 1400, height: 900 }, reducedMotion: 'no-preference' });
  await visit(lively, '');
  await lively.waitForSelector('.glide', { state: 'attached' });
  await lively.waitForTimeout(4700);
  assert.equal(await lively.locator('.glide').count(), 0, 'the tour stops within five seconds');
  assert.equal(await lively.isChecked('[name=t-size][value=instagram-portrait]'), true);
  await lively.click('#t-make');
  await lively.waitForSelector('#w-headline');
  await lively.click('#phone');
  await lively.waitForSelector('.glide', { state: 'attached' });
  await lively.click('#shuffle');
  await lively.waitForTimeout(1200);
  assert.equal(await lively.locator('.glide').count(), 0);
  assert.equal(await lively.evaluate("getComputedStyle(document.querySelector('.art svg')).opacity"), '1');

  /* ---------- accessibility ---------- */
  const pages = [
    '',
    '404.html',
    'templates/',
    'sizes/',
    'guide/',
    ...TEMPLATES.map((t) => `templates/${t.slug}.html`),
  ];
  let views = 0;
  for (const [width, height, colorScheme] of [
    [1400, 900, 'light'],
    [1400, 900, 'dark'],
    [360, 740, 'light'],
    [320, 640, 'dark'],
  ]) {
    const at = `at ${width}px, ${colorScheme}`;
    const view = await open({ viewport: { width, height }, colorScheme });
    for (const path of pages) {
      await visit(view, path);
      await audit(view, `${path || 'home'} ${at}`);
      views++;
    }
    for (const slug of [
      'vaccine-clinic',
      'extreme-heat',
      'measles-number',
      'client-quote',
      'page-cover',
      'stroke-signs',
    ]) {
      await visit(view, `?use=${slug}`);
      for (const tab of ['words', 'look', 'brand', 'sizes', 'out']) {
        await view.click('#tab-' + tab);
        await audit(view, `${slug} ${tab} ${at}`);
        views++;
      }
      await view.selectOption('#show', { index: 1 });
      await audit(view, `${slug} one size ${at}`);
      views++;
    }
    await view.selectOption('#show', 'slides');
    await audit(view, `slides ${at}`);
    views++;
    await view.click('#tab-look');
    await view.click('label:has([name=pic][value=photo])');
    await view.setInputFiles('#photo-file', {
      name: 'p.png',
      mimeType: 'image/png',
      buffer: await make(300, 200, "x.fillStyle='#888';x.fillRect(0,0,w,h)"),
    });
    await view.waitForSelector('#photo-alt');
    await audit(view, `photo ${at}`);
    await view.click('#tab-sizes');
    await view.click('[data-pick=none]');
    await view.waitForSelector('#canvas .empty');
    await audit(view, `no sizes ${at}`);
    await view.click('#n-start');
    await view.locator('[data-drop]').first().click();
    await audit(view, `delete dialog ${at}`);
    views += 3;
    await view.context().close();
  }
  assert.deepEqual(problems, []);
  console.log(
    `Features work, ${Graphic.SIZES.length} sizes download at the right dimensions, and ${views} views have no automated accessibility violations.`,
  );
} finally {
  await browser.close();
  server.close();
}
