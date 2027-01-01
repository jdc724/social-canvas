'use strict';
// Pages, editing and downloads. The graphics themselves are in graphic.js, and templates are in data.js.
{
  const TITLE = document.title;
  const KEY = 'social-canvas-v1';
  const { esc, KINDS, SIZES, SCHEMES, PATTERNS, LAYOUTS, MARKS, PALETTES, FONTS, MOST_SLIDES } = Graphic;
  const $ = (id) => document.getElementById(id);
  const uid = () => Math.random().toString(36).slice(2, 10);
  const called = (z) => `${z.platform} ${z.name[0].toLowerCase()}${z.name.slice(1)}`;
  const times = (w, h) => `${w} × ${h}`;

  /* ---------- pictures people add, kept in the browser's database ---------- */
  const images = new Map(); // id: { w, h, blob, url, img }
  const look = (id) => images.get(id);
  const db = new Promise((done) => {
    try {
      const ask = indexedDB.open('social-canvas', 1);
      ask.onupgradeneeded = () => ask.result.createObjectStore('images');
      ask.onsuccess = () => done(ask.result);
      ask.onerror = () => done(null);
    } catch {
      done(null);
    }
  });
  const table = async (mode, act) => {
    const d = await db;
    if (!d) return null;
    return new Promise((done) => {
      const t = d.transaction('images', mode);
      const ask = act(t.objectStore('images'));
      t.oncomplete = () => done(ask.result ?? true);
      t.onerror = t.onabort = () => done(null);
    });
  };
  async function ready(id, { w, h, blob }) {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.src = url;
    await img.decode();
    images.set(id, { w, h, blob, url, img });
  }
  async function keepImage(id, file) {
    await ready(id, file);
    if (!(await table('readwrite', (s) => s.put(file, id)))) notSaving();
  }
  async function loadImages() {
    const used = new Set([
      ...store.items.flatMap((i) => [i.d.pic.photo, i.d.partner]),
      ...store.brands.map((b) => b.b.logo),
    ]);
    const ids = (await table('readonly', (s) => s.getAllKeys())) || [];
    for (const id of Array.isArray(ids) ? ids : [])
      if (!used.has(id)) await table('readwrite', (s) => s.delete(id));
      else
        try {
          await ready(id, await table('readonly', (s) => s.get(id)));
        } catch {}
  }
  // Draws the file again at a sensible size. This also removes the location and camera details in a photo.
  async function shrink(file, { max, logo }) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      let [w, h] = [img.naturalWidth || 800, img.naturalHeight || 800];
      // drawings can grow without blurring, and photos only shrink
      const fit = max / Math.max(w, h);
      const scale = file.type === 'image/svg+xml' ? fit : Math.min(1, fit);
      w = Math.max(1, Math.round(w * scale));
      h = Math.max(1, Math.round(h * scale));
      let c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const ctx = c.getContext('2d', { willReadFrequently: logo });
      if (!logo) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      if (logo) c = trim(c, ctx);
      const blob = await new Promise((done) => c.toBlob(done, logo ? 'image/png' : 'image/jpeg', 0.88));
      return { w: c.width, h: c.height, blob };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  // cuts empty space from around a logo
  function trim(c, ctx) {
    const { width: w, height: h } = c;
    const { data } = ctx.getImageData(0, 0, w, h);
    let [l, t, r, b] = [w, h, -1, -1];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (data[(y * w + x) * 4 + 3] > 8) {
          l = Math.min(l, x);
          r = Math.max(r, x);
          t = Math.min(t, y);
          b = y;
        }
    if (r < 0) return c;
    const out = Object.assign(document.createElement('canvas'), { width: r - l + 1, height: b - t + 1 });
    out.getContext('2d').drawImage(c, -l, -t);
    return out;
  }
  // The strongest colors in a logo, most used first
  function logoColors(logo) {
    const c = Object.assign(document.createElement('canvas'), { width: 80, height: 80 });
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(logo.img, 0, 0, 80, 80);
    const { data } = ctx.getImageData(0, 0, 80, 80);
    const bins = new Map();
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b, a] = data.slice(i, i + 4);
      const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
      if (a < 200 || lo > 235 || hi - lo < 28) continue;
      const key = [r, g, b].map((v) => v >> 5).join();
      const bin = bins.get(key) || [0, 0, 0, 0];
      bins.set(key, [bin[0] + 1, bin[1] + r, bin[2] + g, bin[3] + b]);
    }
    const found = [];
    for (const [n, r, g, b] of [...bins.values()].sort((a, b) => b[0] - a[0])) {
      const color = [r, g, b].map((v) => Math.round(v / n));
      if (n < 20 || found.length === 3) break;
      if (found.every((f) => f.reduce((s, v, i) => s + Math.abs(v - color[i]), 0) > 110)) found.push(color);
    }
    return found.map((f) => '#' + f.map((v) => v.toString(16).padStart(2, '0')).join(''));
  }

  /* ---------- saved work ---------- */
  let store = { items: [], brands: [], cur: '', brand: '' };
  const tidy = (raw) => ({
    items: (Array.isArray(raw?.items) ? raw.items : [])
      .filter((i) => i && i.d)
      .map((i) => ({
        id:
          String(i.id || uid())
            .replace(/[^\w-]/g, '')
            .slice(0, 40) || uid(),
        t: +i.t || Date.now(),
        d: Graphic.normalize(i.d),
      })),
    brands: (Array.isArray(raw?.brands) ? raw.brands : [])
      .filter((i) => i && i.b)
      .map((i) => ({
        id:
          String(i.id || uid())
            .replace(/[^\w-]/g, '')
            .slice(0, 40) || uid(),
        b: Graphic.normalizeBrand(i.b),
      })),
    cur: String(raw?.cur ?? ''),
    brand: String(raw?.brand ?? ''),
  });
  try {
    store = tidy(JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch {}
  let warned = false;
  function notSaving() {
    if (!warned) note('This browser is not saving your work. Download a backup before you leave.', true);
    warned = true;
  }
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch {
      notSaving();
    }
  };
  // another tab changed something: take its version, except of the graphic that is open here
  addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      const theirs = tidy(JSON.parse(e.newValue));
      const mine = d && item();
      store.items = mine ? [...theirs.items.filter((i) => i.id !== mine.id), mine] : theirs.items;
      const own = d && brandItem();
      store.brands = own ? [...theirs.brands.filter((i) => i.id !== own.id), own] : theirs.brands;
      loadImages().then(() => $('v-start').hidden || startPage());
    } catch {}
  });
  const item = () => store.items.find((i) => i.id === store.cur);
  const FIRST = { id: 'first', b: Graphic.normalizeBrand({}) };
  const brandOf = (x) => store.brands.find((i) => i.id === x.brand) || usual();
  const usual = () => store.brands.find((i) => i.id === store.brand) || store.brands[0] || FIRST;
  function brandItem() {
    if (!store.brands.length) store.brands.push({ id: uid(), b: Graphic.normalizeBrand({}) });
    return brandOf(d);
  }
  const say = (t) => {
    $('say').textContent = '';
    setTimeout(() => ($('say').textContent = t), 60);
  };
  let noteTimer;
  function note(t, bad = false) {
    clearTimeout(noteTimer);
    $('note').textContent = t;
    $('note').classList.toggle('bad', bad);
    noteTimer = setTimeout(() => ($('note').textContent = ''), bad ? 9000 : 4000);
  }

  /* ---------- editing state ---------- */
  let d = null, // the open graphic
    b = null, // its brand
    tab = 'words',
    show = 'all', // a size id, all of them, or every slide
    slide = 0, // the slide in the preview
    covered = false,
    past = [],
    future = [],
    last = { key: '', t: 0 },
    phone = false, // the preview sits in a phone
    glide = false; // move to the next preview instead of jumping
  let before = new Map(); // what each preview showed last
  const TABS = ['words', 'look', 'brand', 'sizes', 'out'];
  const snap = () => JSON.stringify([d, b]);
  // Every edit goes through here, so every edit can be undone. Typing in one field counts as one edit.
  function change(edit, key = '') {
    const now = Date.now();
    if (!key || key !== last.key || now - last.t > 2500) {
      past.push(snap());
      if (past.length > 100) past.shift();
    }
    last = { key, t: now };
    future = [];
    if (!key) glide = true;
    edit();
    keep();
  }
  function keep() {
    const i = item();
    i.d = d;
    i.t = Date.now();
    const own = brandItem();
    own.b = b;
    d.brand = own.id;
    store.brand = own.id;
    save();
    draw();
    buttons();
  }
  function step(from, to, word) {
    if (!from.length) return;
    to.push(snap());
    const [x, y] = JSON.parse(from.pop());
    d = Graphic.normalize(x);
    b = Graphic.normalizeBrand(y);
    last = { key: '', t: 0 };
    glide = true;
    keep();
    panel();
    say(word);
  }
  const buttons = () => {
    $('undo').setAttribute('aria-disabled', !past.length);
    $('redo').setAttribute('aria-disabled', !future.length);
  };
  const nameOf = (x) =>
    x.title.trim() || x.headline.trim().replace(/\s+/g, ' ').slice(0, 70) || 'Untitled graphic';

  /* ---------- the preview ---------- */
  const canvas = $('canvas');
  let frame = 0;
  const draw = () => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (d) paintStage();
      });
  };
  function veil(sc) {
    const s = sc.safe;
    if (!covered || (s.w === sc.w && s.h === sc.h)) return '';
    return `<path d="M0 0H${sc.w}V${sc.h}H0zM${s.x} ${s.y}V${s.y + s.h}H${s.x + s.w}V${s.y}z" fill="#000" fill-opacity=".62" fill-rule="evenodd"/><rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="none" stroke="#fff" stroke-width="${sc.w / 250}" stroke-dasharray="${sc.w / 60}"/>`;
  }
  function paintStage() {
    $('h-edit').textContent = nameOf(d);
    const chosen = d.sizes.map(Graphic.size);
    if (show === 'slides' ? !d.slides.length : show !== 'all' && !d.sizes.includes(show)) show = 'all';
    const one = show !== 'all' && show !== 'slides' ? Graphic.size(show) : null;
    const total = one ? Graphic.slides(d, one) : 1;
    slide = Math.min(slide, total - 1);
    const options = `<option value="all">All ${chosen.length} sizes</option>${d.slides.length ? `<option value="slides">All ${1 + d.slides.length} slides</option>` : ''}${chosen.map((z) => `<option value="${z.id}">${z.platform}: ${z.name}</option>`).join('')}`;
    if ($('show').dataset.made !== options) {
      $('show').innerHTML = options;
      $('show').dataset.made = options;
    }
    $('show').value = show;
    const after = new Map();
    const at = canvas.scrollTop;
    const a = document.activeElement;
    const had = canvas.contains(a) && (a.dataset.size || a.dataset.slide);
    if (!chosen.length)
      canvas.innerHTML =
        '<div class="empty"><p>No sizes are chosen.</p><button type="button" data-go="sizes">Choose sizes</button></div>';
    else if (show === 'all') {
      const big = canvas.clientWidth < 560 ? 150 : chosen.length < 3 ? 380 : chosen.length < 7 ? 270 : 220;
      canvas.innerHTML = `<div class="wall">${chosen
        .map((z) => {
          const sc = Graphic.scene(d, b, z, look);
          const k = Math.min(big / Math.sqrt(z.w * z.h), (big * 2) / z.w);
          const more = Graphic.slides(d, z);
          after.set(z.id, { sc, k });
          return `<button type="button" data-size="${z.id}"${more > 1 ? ' class="deck"' : ''}>${Graphic.svg(sc, { images: look, over: veil(sc), attrs: `width="${Math.round(z.w * k)}" height="${Math.round(z.h * k)}" aria-hidden="true"` })}<b>${called(z)}</b>${times(z.w, z.h)}${more > 1 ? `, ${more} slides` : ''}<span class="vh">. Show it larger</span></button>`;
        })
        .join('')}</div>`;
    } else if (show === 'slides') {
      const z = swipeSize();
      const big = canvas.clientWidth < 560 ? 150 : 250;
      canvas.innerHTML = `<div class="wall">${Array.from({ length: 1 + d.slides.length }, (_, n) => {
        const k = big / Math.sqrt(z.w * z.h);
        const sc = Graphic.scene(d, b, z, look, n);
        after.set(`slide ${n}`, { sc, k });
        return `<button type="button" data-slide="${n}">${Graphic.svg(sc, { images: look, attrs: `width="${Math.round(z.w * k)}" height="${Math.round(z.h * k)}" aria-hidden="true"` })}<b>Slide ${n + 1}</b><span class="vh">. Show it larger</span></button>`;
      }).join('')}</div>`;
    } else {
      const z = one;
      const words = Graphic.altText(d, b, z.id, slide);
      const sc = Graphic.scene(d, b, z, look, slide);
      const held = phone && !z.scan ? phoneFor(z) : null;
      const k = held
        ? held.k
        : Math.min((canvas.clientWidth - 42) / z.w, (canvas.clientHeight - 42) / z.h, 1);
      after.set('one', { sc, k });
      const made = Graphic.svg(sc, {
        images: look,
        over: veil(sc),
        attrs: `width="${Math.round(z.w * k)}" height="${Math.round(z.h * k)}" role="img" aria-label="${esc(words)}"`,
      });
      canvas.innerHTML = `<div class="alone">${held ? held.wrap(made) : made}</div>`;
    }
    if (glide && after.size < 9) {
      const first = before.get('one') || before.get(show);
      for (const [id, to] of after) {
        const from = id === 'one' ? first : before.get(id);
        const svg =
          id === 'one'
            ? canvas.querySelector('.alone svg')
            : canvas.querySelector(
                id.startsWith('slide ') ? `[data-slide="${id.slice(6)}"] svg` : `[data-size="${id}"] svg`,
              );
        if (from && (from.k !== to.k || JSON.stringify(from.sc) !== JSON.stringify(to.sc)))
          Motion.play(svg, from, to, look);
      }
    }
    glide = false;
    before = after;
    canvas.scrollTop = at;
    if (had)
      canvas.querySelector(`[data-size="${had}"],[data-slide="${had}"]`)?.focus({ preventScroll: true });
    const z = one;
    $('turn').hidden = total < 2;
    $('turn-n').textContent = `Slide ${slide + 1} of ${total}`;
    $('turn-back').setAttribute('aria-disabled', !slide);
    $('turn-next').setAttribute('aria-disabled', slide >= total - 1);
    $('tip').textContent = z
      ? `${times(z.w, z.h)} pixels. ${z.note || (z.safe.some(Boolean) ? 'Words stay out of the areas the app covers.' : 'Click any words to change them.')}`
      : show === 'slides'
        ? 'Choose a slide to see it larger.'
        : 'Choose a size to see it larger.';
    $('phone').hidden = show === 'slides' || !!z?.scan;
    $('phone').setAttribute('aria-pressed', phone && !!z);
    $('cover').hidden = show === 'slides' || !(z ? [z] : chosen).some((s) => s.safe.some(Boolean));
    $('cover').setAttribute('aria-pressed', covered);
  }
  $('show').addEventListener('change', (e) => {
    show = e.target.value;
    glide = true;
    paintStage();
    if (tab === 'words') panel(); // words can be different at one size
  });
  // A made-up app around the graphic, so people can judge it at the size others will see
  function phoneFor(z) {
    const W = Math.min(canvas.clientWidth - 42, 350, (Math.max(canvas.clientHeight, 420) - 42) / 1.98);
    const logo = look(b.logo);
    const name = b.name.trim() || 'Your organization';
    const face = `<span class="face" style="background:${b.main};color:${Graphic.colors(b, 'main').ink}">${logo ? `<img src="${logo.url}" alt="">` : esc([...name][0].toUpperCase())}</span>`;
    const full = z.h / z.w > 1.6;
    const bars = '<i></i><i style="width:88%"></i><i style="width:54%"></i>';
    const acts = '<svg viewBox="0 0 84 24" aria-hidden="true"><path d="M12 20S3 15 3 9a4.500 4.500 0 0 1 9-1 4.500 4.500 0 0 1 9 1c0 6-9 11-9 11zM33 5h18v11H41l-5 4v-4h-3zM63 12l17-8-7 17-3-6z"/></svg>';
    const total = Graphic.slides(d, z);
    const dots = total > 1 ? `<div class="dots">${Array.from({ length: total }, (_, n) => `<u${n === slide ? ' class="on"' : ''}></u>`).join('')}</div>` : '';
    const wrap = (made) => {
      const art = `<div class="art" role="presentation">${made}</div>`;
      const who = `<div class="who">${face}<b>${esc(name)}</b></div>`;
      const inside = full
        ? `${art}<div class="over">${who}<div class="reply">Send a message</div></div>`
        : z.cover
          ? `${art}<div class="page">${face}<b>${esc(name)}</b><span>${esc(b.site)}</span><div class="bars">${bars}</div><div class="post"></div></div>`
          : `${who}${art}${dots}<div class="acts">${acts}</div><div class="bars">${bars}</div>`;
      return `<div class="phone${full ? ' full' : ''}" style="width:${W}px;height:${W * 1.98}px;font-size:${W / 23}px"><div class="screen">${inside}</div></div>`;
    };
    return { k: (W - 16) / z.w, wrap };
  } // prettier-ignore
  $('phone').addEventListener('click', () => {
    if (show === 'all') {
      const z = d.sizes.map(Graphic.size).find((s) => !s.scan);
      if (!z) return;
      show = z.id;
      phone = true;
      if (tab === 'words') panel();
    } else phone = !phone;
    glide = true;
    paintStage();
    say(phone ? 'Shown on a phone' : 'Shown on its own');
  });
  $('shuffle').addEventListener('click', () => {
    const any = (o) => Object.keys(o)[Math.floor(Math.random() * Object.keys(o).length)];
    const faults = (x) => Graphic.check(x, b, look).filter((c) => !c.ok).length;
    const now = faults(d);
    const was = JSON.stringify([d.scheme, d.pattern, d.layout]);
    let next;
    // never trade the words or their size for a new look
    for (let i = 0; i < 12; i++) {
      const x = { ...structuredClone(d), scheme: any(SCHEMES), pattern: any(PATTERNS), layout: any(LAYOUTS), align: Math.random() < 0.3 ? 'center' : 'left' };
      if (JSON.stringify([x.scheme, x.pattern, x.layout]) === was || faults(x) > now) continue;
      next = x;
      break;
    }
    if (!next) return say('No other look fits these words');
    change(() => (d = next));
    if (tab === 'look') panel();
    say(`${SCHEMES[d.scheme]}, ${PATTERNS[d.pattern].toLowerCase()}, ${LAYOUTS[d.layout].toLowerCase()}`);
  }); // prettier-ignore
  const swipeSize = () =>
    d.sizes.map(Graphic.size).find((z) => z.swipe) || Graphic.size('instagram-portrait');
  const turn = (by) => {
    const n = slide + by;
    if (n < 0 || n >= Graphic.slides(d, Graphic.size(show))) return;
    slide = n;
    glide = true;
    paintStage();
    say($('turn-n').textContent);
  };
  $('turn-back').addEventListener('click', () => turn(-1));
  $('turn-next').addEventListener('click', () => turn(1));
  $('cover').addEventListener('click', () => {
    covered = !covered;
    paintStage();
  });
  let dragged = false;
  canvas.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) return openTab(go.dataset.go, true);
    const one = e.target.closest('[data-size],[data-slide]');
    if (one) {
      slide = +one.dataset.slide || 0;
      if (one.dataset.slide) {
        show = swipeSize().id;
        if (!d.sizes.includes(show))
          change(() => (d.sizes = SIZES.map((z) => z.id).filter((z) => z === show || d.sizes.includes(z))));
      } else show = one.dataset.size;
      if (one.dataset.slide) before = new Map([['one', before.get(`slide ${slide}`)]]);
      glide = true;
      paintStage();
      if (tab === 'words') panel();
      $('show').focus();
      return;
    }
    const f = e.target.closest?.('[data-f]')?.dataset.f;
    if (f && !dragged) {
      openTab('words');
      $(slide ? `s-${slide}-${f}` : 'w-' + f)?.focus();
    }
  });
  // drag a photo to choose the part that shows; the sliders under Look do the same
  canvas.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (show === 'all' || show === 'slides' || e.button || !e.target.closest('[data-photo]')) return;
    e.preventDefault();
    const svg = canvas.querySelector('svg');
    const k = Graphic.size(show).w / svg.getBoundingClientRect().width;
    const sc = Graphic.scene(d, b, show, look, slide);
    const { out, clip } = sc.groups[1];
    const im = out.find((s) => s.photo);
    const from = { x: e.clientX, y: e.clientY, px: d.pic.x, py: d.pic.y };
    const shift = (start, move, extra) =>
      extra > 1 ? Math.max(0, Math.min(100, start - ((move * k) / extra) * 100)) : start;
    const move = (ev) => {
      dragged = true;
      change(() => {
        d.pic.x = shift(from.px, ev.clientX - from.x, im.w - clip.w);
        d.pic.y = shift(from.py, ev.clientY - from.y, im.h - clip.h);
      }, 'photo-drag');
    };
    const stop = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', stop);
      removeEventListener('pointercancel', stop);
      if (tab === 'look') panel();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  });

  /* ---------- panels ---------- */
  const field = (id, label, value, { hint = '', long = false, max = 200 } = {}) =>
    `<div class="f"><label for="${id}">${esc(label)}</label>${hint ? `<small id="${id}-h">${hint}</small>` : ''}<textarea id="${id}" rows="1"${long ? ' class="long"' : ''} maxlength="${max}"${hint ? ` aria-describedby="${id}-h"` : ''} spellcheck="true" dir="auto">${esc(value)}</textarea></div>`;
  const choice = (name, legend, list, value, kind = '') =>
    `<fieldset><legend>${legend}</legend><div class="pick ${kind}">${list.map(([v, html, style = '']) => `<label><input type="radio" name="${name}" value="${esc(v)}"${v === value ? ' checked' : ''}><span${style ? ` style="${style}"` : ''}>${html}</span></label>`).join('')}</div></fieldset>`;
  const tick = (id, label, on, hint = '') =>
    `<label class="tick"><input type="checkbox" id="${id}"${on ? ' checked' : ''}><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
  const slider = (id, label, value, lo, hi) =>
    `<div class="slide"><label for="${id}" class="lab">${label}</label><input type="range" id="${id}" min="${lo}" max="${hi}" value="${Math.round(value)}"></div>`;

  function wordsPanel() {
    const hints = {
      kicker: 'A few words to name the topic. Optional.',
      headline: d.kind === 'number' ? 'Finish the sentence that the number starts.' : d.kind === 'quote' ? '' : 'The one thing people should remember.',
      figure: 'Such as 95%, 1 in 4 or 2,300.',
      items: 'One on each line. Three to five works best.',
      cta: 'A short link, phone number or action.',
      source: 'Who published the number.',
    }; // prettier-ignore
    const z = show !== 'all' && show !== 'slides' ? Graphic.size(show) : null;
    const own = z && d.over[z.id];
    const words = z ? Graphic.view(d, z.id) : d;
    const others = Object.keys(d.over).filter((id) => Graphic.changed(d, id) && id !== z?.id);
    const fields = KINDS[d.kind][2].map((f) =>
      field('w-' + f, Graphic.fieldName(d.kind, f), f === 'items' ? words.items.join('\n') : words[f], {
        hint: hints[f],
        long: f === 'items',
        max: f === 'items' ? 1200 : Graphic.LIMITS[f],
      }),
    );
    return `<div class="f"><label for="w-kind">Kind of graphic</label><select id="w-kind">${Object.entries(
      KINDS,
    )
      .map(([k, [n]]) => `<option value="${k}"${k === d.kind ? ' selected' : ''}>${n}</option>`)
      .join(
        '',
      )}</select></div>${z ? tick('w-own', `Different words for ${called(z)}`, !!own, own ? 'What you change below shows at this size only. Clear a box to leave it out.' : 'For when this size needs fewer words.') : ''}${
      others.length
        ? `<p class="hint">${others.map((id) => called(Graphic.size(id))).join(', ')} ${others.length > 1 ? 'have' : 'has'} different words. Show that size to change them.</p>`
        : ''
    }${fields.join('')}${
      KINDS[d.kind][2].includes('items')
        ? choice('mark', 'Mark each one with', Object.entries(MARKS), d.mark)
        : ''
    }${slidesPart()}<h2>Your files</h2>${field('w-title', 'Name for your files', d.title, { hint: 'Not shown on the graphic. Leave it blank to use the headline.', max: 120 })}`;
  }
  function slidesPart() {
    const items = ['list', 'alert'].includes(d.kind) && d.items.filter((i) => i.trim()).length > 1;
    const icons = Object.entries(ICONS).sort((x, y) => x[1][0].localeCompare(y[1][0]));
    const select = (id, label, list, value) =>
      `<div class="f"><label for="${id}">${label}</label><select id="${id}">${list.map(([v, n]) => `<option value="${v}"${v === value ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`;
    const last = d.slides.length;
    return `<h2 id="slides-h" tabindex="-1">Slides</h2>
<p>${last ? 'People swipe through these after the first one. Sizes that can’t be swiped show only the first.' : 'Add slides to make a carousel that people swipe through.'}</p>${d.slides
      .map((x, i) => {
        const n = i + 1;
        return `<fieldset class="card"><legend>Slide ${n + 1}</legend>${field(`s-${n}-headline`, 'Headline', x.headline, { max: Graphic.LIMITS.headline })}${field(`s-${n}-body`, 'Details', x.body, { max: Graphic.LIMITS.body })}<div class="pair">${select(`s-${n}-icon`, 'Picture', [['', 'Same as the first'], ['none', 'None'], ...icons.map(([id, [name]]) => [id, name])], x.icon)}${select(`s-${n}-scheme`, 'Background', [['', 'Same as the first'], ...Object.entries(SCHEMES)], x.scheme)}</div>
<div class="row"><button type="button" data-move="${n},-1"${n === 1 ? ' aria-disabled="true"' : ''}>Move up<span class="vh"> slide ${n + 1}</span></button><button type="button" data-move="${n},1"${n === last ? ' aria-disabled="true"' : ''}>Move down<span class="vh"> slide ${n + 1}</span></button><button type="button" data-cut="${n}">Delete<span class="vh"> slide ${n + 1}</span></button></div></fieldset>`;
      })
      .join('')}
<div class="row">${last < MOST_SLIDES - 1 ? '<button type="button" id="s-add">Add a slide</button>' : `<p class="hint">That is the most slides, ${MOST_SLIDES}.</p>`}${items && !last ? '<button type="button" id="s-split">Turn the list into slides</button>' : ''}</div>`;
  }
  function lookPanel() {
    const swatch = ([k, n]) => {
      const c = Graphic.colors(b, k);
      return [k, n, `background:${c.bg};color:${c.ink}`];
    };
    const icons = Object.entries(ICONS).map(([id, [n, even, ...p]]) => [
      id,
      `<svg viewBox="0 0 48 48" aria-hidden="true"${even ? ' fill-rule="evenodd"' : ''}>${p.map((x) => `<path d="${x}"/>`).join('')}</svg><span class="vh">${n}</span>`,
    ]);
    const t = d.pic.type;
    const photo = look(d.pic.photo);
    const partner = look(d.partner);
    return `${choice('scheme', 'Background', Object.entries(SCHEMES).map(swatch), d.scheme)}
${choice('pic', 'Picture', [['icon', 'Icon'], ['photo', 'Photo'], ['pattern', 'Pattern only'], ['none', 'None']], t)}${
      t === 'icon' ? choice('icon', 'Icon', icons, d.pic.icon, 'icons') : ''
    }${
      t === 'photo'
        ? `<div class="row"><button type="button" id="photo-pick"${photo ? '' : ' class="go"'}>${photo ? 'Change photo' : 'Choose a photo'}</button><input type="file" id="photo-file" accept="image/*" aria-label="Choose a photo" hidden></div>
<p class="hint">The photo stays in this browser. Get permission from anyone who can be recognized.</p>${
            photo
              ? `${field('photo-alt', 'What the photo shows', d.pic.alt, { hint: 'For people who can’t see it. Example: A nurse gives a girl a bandage.', max: 300 })}
${slider('photo-x', 'Left to right', d.pic.x, 0, 100)}${slider('photo-y', 'Top to bottom', d.pic.y, 0, 100)}${slider('photo-zoom', 'Zoom', d.pic.zoom, 100, 300)}`
              : ''
          }`
        : ''
    }${
      t === 'icon' || t === 'pattern' ? choice('pattern', 'Pattern', Object.entries(PATTERNS), d.pattern) : ''
    }${t === 'none' ? '' : choice('layout', 'Layout', Object.entries(LAYOUTS), d.layout)}${choice('align', 'Line up words', [['left', 'At the side'], ['center', 'In the center']], d.align)}
<h2>Partner logo</h2>
<p>For an event or campaign you share. It sits next to yours.</p>
<div class="logo">${partner ? `<img src="${partner.url}" alt="Partner logo">` : ''}<button type="button" id="partner-pick">${partner ? 'Change' : 'Add a partner logo'}</button>${partner ? '<button type="button" id="partner-drop">Remove</button>' : ''}<input type="file" id="partner-file" accept="image/*" aria-label="Choose a partner logo file" hidden></div>
${partner ? `<div class="f"><label for="l-partnerName">Partner’s name</label><small id="l-partnerName-h">Used in the alt text.</small><input id="l-partnerName" value="${esc(d.partnerName)}" maxlength="80" autocomplete="off" aria-describedby="l-partnerName-h"></div>` : ''}
<h2>QR code</h2>
<div class="f"><label for="l-qr">Link for a QR code</label><small id="l-qr-h">Shown on flyers and lobby screens only. People who see a post on their phone can’t scan it.</small><input id="l-qr" value="${esc(d.qr)}" maxlength="300" autocomplete="off" inputmode="url" spellcheck="false" aria-describedby="l-qr-h"></div>
<button type="button" id="l-print">Add the flyer and screen sizes</button>`; // prettier-ignore
  }
  function brandPanel() {
    const logo = look(b.logo);
    const ink = (k, label) =>
      `<div class="inkrow"><input type="color" id="c-${k}" value="${b[k]}" aria-label="${label}, color picker"><div class="f"><label for="h-${k}">${label}</label><input type="text" id="h-${k}" value="${b[k]}" maxlength="7" autocomplete="off" spellcheck="false"></div></div>`;
    const many = store.brands.length > 1;
    return `<p>${many ? 'Changes show on every graphic with this brand.' : 'Your brand is saved here and used on all your graphics.'}</p>${
      many
        ? `<div class="f"><label for="b-pick">Brand for this graphic</label><select id="b-pick">${store.brands.map((i) => `<option value="${i.id}"${i.id === d.brand ? ' selected' : ''}>${esc(i.b.name.trim() || 'Unnamed brand')}</option>`).join('')}</select></div>`
        : ''
    }
<div class="f"><label for="b-name">Organization or program name</label><input id="b-name" value="${esc(b.name)}" maxlength="80" autocomplete="organization"></div>
<div class="f"><label for="b-site">Website or handle</label><input id="b-site" value="${esc(b.site)}" maxlength="80" autocomplete="off"></div>
<h2>Logo</h2>
<div class="logo">${logo ? `<img src="${logo.url}" alt="Your logo">` : ''}<button type="button" id="logo-pick">${logo ? 'Change' : 'Add a logo'}</button>${logo ? '<button type="button" id="logo-drop">Remove</button>' : ''}<input type="file" id="logo-file" accept="image/*" aria-label="Choose a logo file" hidden></div>
${logo ? `${tick('b-plate', 'Put a white box behind the logo', b.plate, 'Turn this off if the logo is easy to see on all your colors.')}<button type="button" id="logo-colors">Use the logo’s colors</button>` : '<p class="hint">Your name is shown until you add one.</p>'}
<h2>Colors</h2>
${ink('main', 'Main color')}${ink('accent', 'Second color')}${ink('pop', 'Third color')}
<p class="hint">Words switch between dark and white so they are always easy to read on your colors.</p>
<div><p class="lab" id="sets-l">Or start from a set</p><div class="sets" role="group" aria-labelledby="sets-l">${Object.entries(
      PALETTES,
    )
      .map(([n, c]) => `<button type="button" data-set="${n}"><span aria-hidden="true">${c.map((x) => `<i style="background:${x}"></i>`).join('')}</span>${n}</button>`)
      .join('')}</div></div>
<h2>Style</h2>
${choice('font', 'Font', FONTS.map((f) => [f, f, `font-family:'${f}'`]), b.font, 'faces')}
${choice('round', 'Corners', [['yes', 'Round', 'border-radius:22px'], ['no', 'Square', 'border-radius:0']], b.round ? 'yes' : 'no')}
<h2>More brands</h2>
<p>Add one for each program with its own look.</p>
<div class="row"><button type="button" id="b-add">Add a brand</button>${many ? '<button type="button" id="b-drop">Delete this brand</button>' : ''}</div>`; // prettier-ignore
  }
  function sizesPanel() {
    const platforms = [...new Set(SIZES.map((z) => z.platform))];
    return `<div class="row"><button type="button" data-pick="posts">Posts only</button><button type="button" data-pick="covers">Covers only</button><button type="button" data-pick="all">All</button><button type="button" data-pick="none">None</button></div>
${platforms
  .map(
    (p) =>
      `<fieldset><legend>${p}</legend>${SIZES.filter((z) => z.platform === p)
        .map((z) => tick('z-' + z.id, `<b>${z.name}</b> ${times(z.w, z.h)}`, d.sizes.includes(z.id), z.note))
        .join('')}</fieldset>`,
  )
  .join('')}`;
  }
  let double = false;
  function outPanel() {
    const list = Graphic.check(d, b, look);
    const bad = list.filter((c) => !c.ok);
    const mark = (ok) =>
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ok ? 'm4 13 5 5L20 6' : 'M12 4v10M12 19.5v.1'}"/></svg>`;
    const n = d.sizes.length;
    const count = d.sizes.reduce((t, id) => t + Graphic.slides(d, Graphic.size(id)), 0);
    const big = (z) => (double && !z.scan ? 2 : 1);
    return `<div><h2>${bad.length ? `${bad.length} thing${bad.length > 1 ? 's' : ''} to look at` : 'Ready to post'}</h2>
<ul class="verdicts">${[...bad, ...list.filter((c) => c.ok)].map((c) => `<li${c.ok ? '' : ' class="no"'}>${mark(c.ok)}<span>${c.ok ? esc(c.name) : `<span class="vh">To fix: </span>${esc(c.fail)}`}</span></li>`).join('')}</ul></div>
<h2>Pictures</h2>
${n ? `<button type="button" id="x-zip" class="go">Download ${count === 1 ? 'the picture' : n === 1 ? `all ${count} slides` : `all ${n} sizes`} and alt text</button>` : '<button type="button" data-go="sizes">Choose sizes</button>'}
${tick('x-double', 'Double size', double, 'Twice as many pixels, for a sharper look. The shape stays the same. Flyers and screens are already large.')}
<ul class="files">${d.sizes
      .map(Graphic.size)
      .map((z) => `<li><span><b>${called(z)}</b><small>${times(z.w * big(z), z.h * big(z))}${Graphic.slides(d, z) > 1 ? `, ${Graphic.slides(d, z)} slides` : ''}</small></span><button type="button" data-save="${z.id}">Download<span class="vh"> ${called(z)}</span></button></li>`)
      .join('')}</ul>
<h2>Alt text</h2>
${field('x-alt', d.slides.length ? 'Slide 1' : 'Description for people who can’t see the graphic', Graphic.altText(d, b), { hint: 'Paste this into the alt text box when you post.', long: true, max: 1500 })}
${d.slides.map((x, i) => field(`x-alt-${i + 1}`, `Slide ${i + 2}`, Graphic.altText(d, b, '', i + 1), { max: 1500 })).join('')}
<div class="row"><button type="button" id="x-copy">Copy alt text</button>${d.alt.trim() || d.slides.some((x) => x.alt.trim()) ? '<button type="button" id="x-auto">Write it from the graphic again</button>' : ''}</div>
<h2>Editable copy</h2>
<p>A file that a colleague can open in Social Canvas and change.</p>
<button type="button" id="x-json">Download editable copy</button>`; // prettier-ignore
  }
  const PANELS = { words: wordsPanel, look: lookPanel, brand: brandPanel, sizes: sizesPanel, out: outPanel };
  function panel() {
    const a = document.activeElement;
    const inside = $('side').contains(a);
    const mark = inside && (a.id ? `#${CSS.escape(a.id)}` : a.name ? `[name="${a.name}"]:checked` : a.dataset.set ? `[data-set="${a.dataset.set}"]` : a.dataset.pick ? `[data-pick="${a.dataset.pick}"]` : ''); // prettier-ignore
    for (const t of TABS) {
      const on = t === tab;
      $('tab-' + t).setAttribute('aria-selected', on);
      $('tab-' + t).tabIndex = on ? 0 : -1;
      $('p-' + t).hidden = !on;
      $('p-' + t).innerHTML = on ? PANELS[t]() : '';
    }
    if (mark) $('side').querySelector(mark)?.focus({ preventScroll: true });
  }
  function openTab(t, focus = false) {
    if (tab !== t) {
      tab = t;
      panel();
      $('side').scrollTop = 0;
    }
    if (focus) $('tab-' + t).focus();
  }
  document.querySelector('.tabs').addEventListener('click', (e) => {
    const t = e.target.closest('[role=tab]');
    if (t) openTab(t.id.slice(4));
  });
  document.querySelector('.tabs').addEventListener('keydown', (e) => {
    const go = { ArrowRight: 1, ArrowLeft: -1, Home: -TABS.indexOf(tab), End: TABS.length - 1 - TABS.indexOf(tab) }[e.key]; // prettier-ignore
    if (go === undefined) return;
    e.preventDefault();
    openTab(TABS[(TABS.indexOf(tab) + go + TABS.length) % TABS.length], true);
  });

  /* ---------- edits ---------- */
  // where the words go: the graphic, or the one size that has its own
  const here = () => d.over[show] || d;
  // the preview follows the slide that is being edited
  $('side').addEventListener('focusin', (e) => {
    if (show === 'all' || show === 'slides' || !/^(s-\d+|w)-/.test(e.target.id) || e.target.id === 'w-own')
      return;
    const n = e.target.id[0] === 's' ? +e.target.id.split('-')[1] : 0;
    if (n === slide || n >= Graphic.slides(d, Graphic.size(show))) return;
    slide = n;
    draw();
  });
  // a carousel needs at least one size that can be swiped
  const addSwipe = () => {
    if (d.sizes.some((id) => Graphic.size(id).swipe)) return;
    d.sizes = SIZES.map((z) => z.id).filter((z) => z === 'instagram-portrait' || d.sizes.includes(z));
    keep();
  };
  const isHex = (v) => /^#?[0-9a-f]{6}$/i.test(v.trim());
  $('side').addEventListener('input', (e) => {
    const { id, name, value, checked } = e.target;
    const set = (edit, again = false) => {
      change(edit, name || id);
      if (again) panel();
    };
    if (id === 'w-kind')
      set(() => (d.kind = value), true);
    else if (id === 'w-own') {
      set(() => {
        if (checked) d.over[show] = {};
        else delete d.over[show];
      }, true);
      say(checked ? 'Words below now change this size only' : 'This size uses the same words as the others');
    } else if (id === 'w-items') set(() => (here().items = Graphic.normalize({ items: value.split('\n').filter((l) => l.trim()) }).items));
    else if (id === 'w-title') set(() => (d.title = value));
    else if (/^s-\d+-/.test(id)) {
      const [, n, f] = id.split('-');
      set(() => (d.slides[n - 1][f] = value));
    } else if (id.startsWith('l-')) set(() => (d[id.slice(2)] = value));
    else if (id.startsWith('x-alt-')) set(() => (d.slides[id.slice(6) - 1].alt = value));
    else if (id.startsWith('w-')) set(() => (here()[id.slice(2)] = value));
    else if (name === 'mark' || name === 'scheme' || name === 'pattern' || name === 'align' || name === 'layout') set(() => (d[name] = value));
    else if (name === 'pic') set(() => (d.pic.type = value), true);
    else if (name === 'icon') set(() => (d.pic.icon = value));
    else if (id === 'photo-alt') set(() => (d.pic.alt = value));
    else if (id.startsWith('photo-') && e.target.type === 'range') set(() => (d.pic[id.slice(6)] = +value));
    else if (id === 'b-name' || id === 'b-site') set(() => (b[id.slice(2)] = value));
    else if (id === 'b-plate') set(() => (b.plate = checked));
    else if (id.startsWith('c-')) {
      set(() => (b[id.slice(2)] = value));
      $('h-' + id.slice(2)).value = value;
    } else if (id.startsWith('h-') && isHex(value)) {
      const color = '#' + value.trim().replace('#', '').toLowerCase();
      set(() => (b[id.slice(2)] = color));
      $('c-' + id.slice(2)).value = color;
    } else if (name === 'font') set(() => (b.font = value));
    else if (name === 'round') set(() => (b.round = value === 'yes'));
    else if (id.startsWith('z-'))
      set(() => (d.sizes = SIZES.map((z) => z.id).filter((z) => (z === id.slice(2) ? checked : d.sizes.includes(z)))));
    else if (id === 'x-alt') set(() => (d.alt = value));
    else if (id === 'x-double') {
      double = checked;
      panel();
    }
  }); // prettier-ignore
  $('side').addEventListener('change', async (e) => {
    const { id, value, files } = e.target;
    if (id === 'b-pick') {
      // the other brand keeps its own look, so only the graphic's choice changes
      d.brand = value;
      b = structuredClone(brandOf(d).b);
      past = [];
      future = [];
      keep();
      panel();
    } else if (/^h-/.test(id) && !isHex(value)) {
      e.target.value = b[id.slice(2)];
      note('Use six letters or digits after the #, such as #0b5c4e.', true);
    } else if (['photo-file', 'logo-file', 'partner-file'].includes(id) && files[0]) {
      const partner = id === 'partner-file';
      const logo = id !== 'photo-file';
      try {
        const made = await shrink(files[0], { max: logo ? 1000 : 2400, logo });
        const key = uid();
        await keepImage(key, made);
        change(() => {
          if (partner) Object.assign(d, { partner: key, partnerName: '' });
          else if (logo) b.logo = key;
          else Object.assign(d.pic, { photo: key, x: 50, y: 50, zoom: 100, alt: '' });
        });
        panel();
        $(partner ? 'l-partnerName' : logo ? 'logo-pick' : 'photo-alt').focus();
        note(logo ? 'Logo added' : 'Photo added');
      } catch {
        note('This browser can’t open that file. Try a JPG or PNG.', true);
      }
    }
  });
  $('side').addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    const { id, dataset } = t;
    if (dataset.go) openTab(dataset.go, true);
    else if (id === 'photo-pick') $('photo-file').click();
    else if (id === 'logo-pick') $('logo-file').click();
    else if (id === 'partner-pick') $('partner-file').click();
    else if (id === 'partner-drop') {
      change(() => Object.assign(d, { partner: '', partnerName: '' }));
      panel();
      $('partner-pick').focus();
    } else if (id === 'l-print') {
      change(() => (d.sizes = SIZES.filter((z) => z.scan || d.sizes.includes(z.id)).map((z) => z.id)));
      note('Flyer and screen sizes added');
    } else if (id === 's-add' || id === 's-split') {
      const blank = { headline: '', body: '', icon: '', scheme: '', alt: '' };
      change(() => {
        if (id === 's-add') return d.slides.push(blank);
        d.slides = d.items.filter((i) => i.trim()).map((i) => ({ ...blank, headline: i }));
        d.kind = 'message';
        return 0;
      });
      addSwipe();
      panel();
      $(`s-${id === 's-add' ? d.slides.length : 1}-headline`).focus();
      if (id === 's-split') note('Each line is now a slide');
    } else if (dataset.move) {
      const [n, by] = dataset.move.split(',').map(Number);
      if (t.getAttribute('aria-disabled')) return;
      change(() => ([d.slides[n - 1], d.slides[n - 1 + by]] = [d.slides[n - 1 + by], d.slides[n - 1]]));
      panel();
      $(`s-${n + by}-headline`).focus();
      say(`Moved to slide ${n + by + 1}`);
    } else if (dataset.cut) {
      const n = +dataset.cut;
      change(() => d.slides.splice(n - 1, 1));
      panel();
      (d.slides.length ? $(`s-${Math.min(n, d.slides.length)}-headline`) : $('slides-h')).focus();
      note('Slide deleted. Undo brings it back.');
    }
    else if (id === 'logo-drop') {
      change(() => (b.logo = ''));
      panel();
      $('logo-pick').focus();
    } else if (id === 'logo-colors') {
      const found = logoColors(look(b.logo));
      if (!found.length) return note('The logo has no strong colors to use.');
      found.sort((x, y) => Graphic.contrast(y, '#ffffff') - Graphic.contrast(x, '#ffffff'));
      change(() => found.forEach((c, i) => (b[['main', 'accent', 'pop'][i]] = c)));
      panel();
      note(`${found.length} color${found.length > 1 ? 's' : ''} taken from the logo`);
    } else if (dataset.set) {
      change(() => ([b.main, b.accent, b.pop] = PALETTES[dataset.set]));
      panel();
      say(`${dataset.set} colors`);
    } else if (id === 'b-add') {
      const made = { id: uid(), b: Graphic.normalizeBrand({ ...b, name: '', logo: '' }) };
      store.brands.push(made);
      d.brand = made.id;
      b = structuredClone(made.b);
      past = [];
      future = [];
      keep();
      panel();
      $('b-name').focus();
      note('New brand. Give it a name.');
    } else if (id === 'b-drop') {
      const name = b.name.trim() || 'Unnamed brand';
      confirm(`Delete ${name}?`, 'Graphics that use it will switch to your other brand. This can’t be undone.', () => {
        store.brands = store.brands.filter((i) => i.id !== d.brand);
        for (const i of store.items) if (i.d.brand === d.brand && i.d !== d) i.d.brand = store.brands[0].id;
        d.brand = store.brands[0].id;
        b = structuredClone(store.brands[0].b);
        past = [];
        future = [];
        keep();
        panel();
        $('b-name').focus();
        note(`${name} deleted`);
      });
    } else if (dataset.pick) {
      const on = { posts: (z) => !z.cover && !z.scan, covers: (z) => z.cover, all: () => true, none: () => false }[dataset.pick];
      change(() => (d.sizes = SIZES.filter(on).map((z) => z.id)));
      panel();
      say(`${d.sizes.length} sizes chosen`);
    } else if (id === 'x-copy') {
      try {
        await navigator.clipboard.writeText(altAll());
        note('Alt text copied');
      } catch {
        $('x-alt').select();
        note('Press Ctrl+C or Command+C to copy.');
      }
    } else if (id === 'x-auto') {
      change(() => {
        d.alt = '';
        d.slides.forEach((x) => (x.alt = ''));
      });
      panel();
      $('x-alt').focus();
    } else if (id === 'x-json') backup([item()], fileName(d));
    else if (id === 'x-zip' || dataset.save) {
      if (t.getAttribute('aria-busy') === 'true') return;
      t.setAttribute('aria-busy', true);
      try {
        if (dataset.save) {
          const z = Graphic.size(dataset.save);
          if (Graphic.slides(d, z) > 1) download(makeZip(await pictures(z)), `${fileName(d)}-${z.id}.zip`);
          else {
            const [name, blob] = await picture(d, b, z);
            download(blob, name);
          }
        } else {
          note('Making your pictures…');
          const files = [];
          for (const id of d.sizes) files.push(...(await pictures(Graphic.size(id))));
          const own = d.sizes.filter((id) => Graphic.changed(d, id)).map((id) => `${called(Graphic.size(id))}: ${Graphic.altText(d, b, id)}`);
          files.push(['alt-text.txt', new TextEncoder().encode([altAll(), ...own].join('\n\n') + '\n')]);
          download(makeZip(files), `${fileName(d)}.zip`);
        }
      } catch (error) {
        console.error(error);
        note('That didn’t work. Check your connection and try again.', true);
      }
      t.removeAttribute('aria-busy');
    }
  }); // prettier-ignore

  /* ---------- files ---------- */
  const fileName = (x) =>
    nameOf(x).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 50).replace(/^-|-$/g, '') || 'graphic'; // prettier-ignore
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    note(`${name} downloaded`);
  }
  const altAll = () =>
    d.slides.length
      ? Array.from(
          { length: 1 + d.slides.length },
          (_, n) => `Slide ${n + 1}: ${Graphic.altText(d, b, '', n)}`,
        ).join('\n\n')
      : Graphic.altText(d, b);
  async function pictures(z) {
    const files = [];
    for (let n = 0; n < Graphic.slides(d, z); n++) {
      const [name, blob] = await picture(d, b, z, n);
      files.push([name, new Uint8Array(await blob.arrayBuffer())]);
    }
    return files;
  }
  async function picture(x, brand, z, n = 0) {
    const sc = Graphic.scene(x, brand, z, look, n);
    const texts = sc.groups.flatMap((g) => g.out).filter((s) => s.t === 'text');
    await Promise.all(
      texts.map((s) => document.fonts.load(`${s.face.slice(-3)} 40px "${s.face.slice(0, -4)}"`, s.text)),
    );
    const k = double && !z.scan ? 2 : 1;
    const c = Object.assign(document.createElement('canvas'), { width: z.w * k, height: z.h * k });
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.scale(k, k);
    Graphic.paint(ctx, sc, look);
    const make = (type, q) =>
      new Promise((done, fail) =>
        c.toBlob((blob) => (blob ? done(blob) : fail(new Error('No picture'))), type, q),
      );
    let blob = await make('image/png'),
      ext = 'png';
    // too large for the platform: save it as a JPG instead
    for (let q = 0.94; blob.size > z.max * 1e6 && q > 0.3; q -= 0.08) {
      blob = await make('image/jpeg', q);
      ext = 'jpg';
    }
    return [
      `${fileName(x)}-${z.id}${sc.total > 1 ? `-slide-${n + 1}` : ''}-${z.w * k}x${z.h * k}.${ext}`,
      blob,
    ];
  }
  const toText = (blob) =>
    new Promise((done) => {
      const r = new FileReader();
      r.onload = () => done(r.result);
      r.readAsDataURL(blob);
    });
  async function backup(items, base) {
    const brands = store.brands.filter((i) => items.some((x) => x.d.brand === i.id) || items.length !== 1);
    const pictures = {};
    for (const id of [...items.flatMap((i) => [i.d.pic.photo, i.d.partner]), ...brands.map((i) => i.b.logo)])
      if (look(id) && !pictures[id])
        pictures[id] = { w: look(id).w, h: look(id).h, data: await toText(look(id).blob) };
    const text = JSON.stringify({ app: 'social-canvas', items, brands, pictures }, null, 1);
    download(new Blob([text], { type: 'application/json' }), `${base}.json`);
  }

  /* ---------- start page ---------- */
  function confirm(h, p, yes) {
    $('ask-h').textContent = h;
    $('ask-p').textContent = p;
    $('ask').showModal();
    $('ask-yes').onclick = () => {
      $('ask').close();
      yes();
    };
  }
  $('ask-no').addEventListener('click', () => $('ask').close());
  function open(id) {
    store.cur = id;
    d = structuredClone(item().d);
    b = structuredClone(brandItem().b);
    d.brand = brandOf(d).id;
    past = [];
    future = [];
    tab = 'words';
    show = 'all';
    slide = 0;
    before = new Map();
    save();
  }
  function create(raw) {
    const made = { id: uid(), t: Date.now(), d: Graphic.normalize(raw) };
    made.d.brand = store.brands.length ? usual().id : '';
    store.items.push(made);
    open(made.id);
  }
  const ago = (t) =>
    new Date(t).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  const LINES = {
    message: '<rect class="f" x="4" y="6" width="44" height="7" rx="2"/><path d="M4 21h56M4 28h36"/>',
    list: '<path d="M18 8h42M18 20h34M18 32h42"/><circle class="f" cx="8" cy="8" r="4"/><circle class="f" cx="8" cy="20" r="4"/><circle class="f" cx="8" cy="32" r="4"/>',
    event: '<rect x="4" y="6" width="32" height="29" rx="3"/><path d="M4 15h32M12 2v8M28 2v8M44 18h16M44 26h12"/><circle class="f" cx="20" cy="25" r="4"/>',
    alert: '<path class="f" d="M20 4 36 34H4z"/><path d="M44 14h16M44 22h16M44 30h10"/>',
    number: '<path d="M6 12l7-6v28M24 34c10-9 14-14 14-20a7 7 0 0 0-14-1M24 34h15M48 20h12M48 28h12"/>',
    quote: '<path class="f" d="M4 22V12q0-8 9-9v5q-4 1-4 5h5v9zM20 22V12q0-8 9-9v5q-4 1-4 5h5v9z"/><path d="M4 33h56M40 20h20"/>',
  }; // prettier-ignore
  $('kinds').innerHTML = Object.entries(KINDS)
    .map(
      ([k, [n, about]]) =>
        `<button type="button" data-kind="${k}"><svg viewBox="0 0 64 40" aria-hidden="true">${LINES[k]}</svg><b>${n}</b><span>${about}</span></button>`,
    )
    .join('');
  const ICON_FOR = { message: 'megaphone', list: 'heart', event: 'calendar', alert: 'alert-triangle', number: 'chart-bar', quote: 'people' }; // prettier-ignore
  $('kinds').addEventListener('click', (e) => {
    const k = e.target.closest('[data-kind]')?.dataset.kind;
    if (!k) return;
    create({
      kind: k,
      scheme: k === 'alert' ? 'pop' : 'main',
      kicker: k === 'alert' ? 'Health alert' : '',
      pic: { type: 'icon', icon: ICON_FOR[k] },
      mark: k === 'alert' ? 'check' : 'number',
    });
    go('#edit', k === 'number' ? 'w-figure' : 'w-headline');
  });
  const thumb = (x, brand, id, px) => {
    const z = Graphic.size(id);
    return Graphic.svg(Graphic.scene(x, brand, z, look), {
      images: look,
      attrs: `width="${px}" height="${Math.round((px * z.h) / z.w)}" aria-hidden="true"`,
    });
  };
  /* ---------- the live demo on the start page ---------- */
  const FIRST_WORDS = TEMPLATES[0].design.headline;
  const SHAPES = [['instagram-portrait', 'Post'], ['facebook-link', 'Link preview'], ['instagram-story', 'Story'], ['linkedin-cover', 'Page cover'], ['letter-flyer', 'Flyer']]; // prettier-ignore
  // the picture follows the words
  const TOPICS = [
    [/\b(?:vaccin|shot|immuni|flu\b|measles|mmr|booster)/i, 'syringe-vaccine'], [/\b(?:wash|hygiene|hands)/i, 'wash-hands'], [/\b(?:mask|smoke|smoky|air quality)/i, 'ppe-face-mask'],
    [/\b(?:heat|hot\b|fever|cool)/i, 'high-temp'], [/\b(?:quit|tobacco|vap|smok|cigar)/i, 'smoking-cessation'], [/\b(?:blood pressure|hypertension)/i, 'blood-pressure'],
    [/\b(?:diabet|sugar)/i, 'diabetes-measure'], [/\b(?:blood|naloxone|narcan|overdose)/i, 'drop-medicine'], [/\b(?:mental|988|stress|suicid|anxi)/i, 'mental-health'],
    [/\b(?:dent|teeth|tooth|smile)/i, 'tooth'], [/\b(?:pregnan|prenatal)/i, 'pregnant'], [/\b(?:baby|babies|infant|newborn|breastfe)/i, 'baby-0306m'], [/\b(?:senior|older|elder)/i, 'elderly'], [/\b(?:mosquito|west nile|dengue|bug)/i, 'animal-mosquitos'],
    [/\b(?:ticks?\b|lyme)/i, 'animal-tick'], [/\b(?:rabies|bats?\b)/i, 'animal-bat'], [/\b(?:swim|beach|lake|pool|drown)/i, 'swim'], [/\b(?:water|boil)/i, 'running-water'],
    [/\b(?:food|cook|meal|recall|restaurant)/i, 'hot-meal'], [/\b(?:eat|nutrition|fruit|vegetable)/i, 'vegetables'], [/\b(?:walk|exercise|active|fitness)/i, 'walking'], [/\b(?:bike|bicycl|helmet)/i, 'bike'],
    [/\b(?:medicine|pill|drug|prescription)/i, 'medicine-bottle'], [/\b(?:test|screen|lab\b|sti\b|hiv)/i, 'test-tubes'], [/\b(?:heart|cardi|cpr)/i, 'heart'], [/\b(?:lung|asthma|breath|tb\b|tubercul)/i, 'lungs'],
    [/\b(?:stroke|brain)/i, 'neurology'], [/\b(?:emergency|storm|outage|tornado|hurricane|flood)/i, 'accident-and-emergency'], [/\b(?:survey|data|report)/i, 'chart-bar'],
    [/\b(?:meeting|board|forum|town hall)/i, 'community-meeting'], [/\b(?:job|hiring|career|nurse)/i, 'nurse'], [/\b(?:call|phone|hotline)/i, 'phone'], [/\b(?:home|radon|lead\b|housing)/i, 'home'], [/\b(?:clinic|visit|checkup|doctor)/i, 'stethoscope'],
    [/\b(?:child|kid|school|famil|parent|wic\b)/i, 'child-care'],
  ]; // prettier-ignore
  const iconFor = (text) => TOPICS.find(([re]) => re.test(text))?.[1] || 'megaphone';
  const demo = { set: 'Evergreen', scheme: 'accent', size: SHAPES[0][0], last: null };
  const demoBrand = () =>
    store.brands.length
      ? usual().b
      : Graphic.normalizeBrand({
          name: 'Your Health Department',
          site: 'yourcounty.gov',
          ...Object.fromEntries(['main', 'accent', 'pop'].map((k, i) => [k, PALETTES[demo.set][i]])),
        });
  function demoDesign(filled = true) {
    const words = $('t-words').value.trim() || FIRST_WORDS;
    const x = Graphic.normalize(structuredClone(TEMPLATES[0].design));
    x.scheme = demo.scheme;
    if (words !== FIRST_WORDS) {
      Object.assign(x, { headline: words, kicker: '', body: '', cta: '[yourcounty.gov]' });
      x.pic.icon = iconFor(words);
    }
    if (filled) for (const k of ['when', 'where', 'cta']) x[k] = x[k].replace(/[[\]]/g, '');
    return x;
  }
  function paintDemo(move = false) {
    const box = $('sample');
    if (!box.clientWidth) return;
    const brand = demoBrand();
    const x = demoDesign();
    const sc = Graphic.scene(x, brand, demo.size, look);
    const k = Math.min(box.clientWidth / sc.w, box.clientHeight / sc.h);
    box.innerHTML = Graphic.svg(sc, {
      images: look,
      attrs: `width="${Math.round(sc.w * k)}" height="${Math.round(sc.h * k)}" role="img" aria-label="Example. ${esc(Graphic.altText(x, brand, demo.size))}"`,
    });
    // the page takes on the main color when white words are easy to read on it
    $('try').style.setProperty('--stage', Graphic.contrast(brand.main, '#ffffff') >= 5 ? brand.main : '#0c3a34');
    const now = { sc, k };
    if (demo.last && (move || demo.icon !== x.pic.icon)) Motion.play(box.firstElementChild, demo.last, now, look, 800);
    demo.last = now;
    demo.icon = x.pic.icon;
  } // prettier-ignore
  function tryPage() {
    const own = store.brands.length > 0;
    const c = (k) => Graphic.colors(demoBrand(), k).bg;
    $('t-colors').innerHTML = own
      ? choice('t-scheme', 'Your colors', Object.entries(SCHEMES).map(([k, n]) => [k, `<i style="background:${c(k)}"></i>${n}`]), demo.scheme, 'inks')
      : choice('t-set', 'Colors', Object.entries(PALETTES).map(([n, l]) => [n, `${l.map((x) => `<i style="background:${x}"></i>`).join('')}<em>${n}</em>`]), demo.set, 'inks'); // prettier-ignore
    $('t-shapes').innerHTML = choice('t-size', 'See it as a', SHAPES.map(([id, n]) => {
      const z = Graphic.size(id);
      const k = 26 / Math.sqrt(z.w * z.h);
      return [id, `<s style="width:${Math.min(56, z.w * k)}px;height:${Math.max(10, z.h * k)}px"></s>${n}`];
    }), demo.size, 'shapes'); // prettier-ignore
    const latest = [...store.items].sort((x, y) => y.t - x.t)[0];
    $('t-last').hidden = !latest;
    if (latest) {
      $('t-last').textContent = `Open ${nameOf(latest.d)}`;
      $('t-last').dataset.open = latest.id;
    }
    demo.last = null;
    paintDemo();
  }
  // One short tour of the shapes for a first visit. It stops by itself, or as soon as anything is used.
  let tour = [];
  const stopTour = () => tour.splice(0).forEach(clearTimeout);
  const setShape = (id) => {
    demo.size = id;
    document.querySelector(`[name=t-size][value=${id}]`).checked = true;
    paintDemo(true);
  };
  function startTour() {
    if (Motion.still.matches || store.items.length) return;
    tour = ['facebook-link', 'instagram-story', 'instagram-portrait'].map((id, i) =>
      setTimeout(() => $('v-start').hidden || setShape(id), 900 + i * 1400),
    );
  }
  for (const on of ['pointerdown', 'keydown', 'focusin']) $('try').addEventListener(on, stopTour);
  $('t-words').addEventListener('input', () => paintDemo());
  $('t-words').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    $('t-make').click();
  });
  $('try').addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (name === 't-size') demo.size = value;
    else if (name === 't-set') demo.set = value;
    else if (name === 't-scheme') demo.scheme = value;
    else return;
    paintDemo(true);
  });
  $('t-make').addEventListener('click', () => {
    if (!store.brands.length) firstBrand(demoBrand());
    create(demoDesign(false));
    go('#edit', 'w-headline');
  });
  $('t-last').addEventListener('click', (e) => {
    open(e.currentTarget.dataset.open);
    go('#edit');
  });
  function firstBrand({ main, accent, pop }) {
    store.brands.push({ id: uid(), b: Graphic.normalizeBrand({ main, accent, pop }) });
  }
  addEventListener('resize', () => $('v-start').hidden || paintDemo());

  function startPage() {
    const list = [...store.items].sort((x, y) => y.t - x.t);
    $('mine').hidden = !list.length;
    $('mine-list').innerHTML = list
      .map((i) => {
        const n = esc(nameOf(i.d));
        return `<li><a href="#edit" data-open="${i.id}" class="saved">${thumb(i.d, brandOf(i.d).b, 'instagram-square', 72)}<span><b>${n}</b><small>${KINDS[i.d.kind][0]}, changed ${ago(i.t)}</small></span></a><span class="row"><button type="button" data-copy="${i.id}">Copy<span class="vh"> ${n}</span></button><button type="button" data-drop="${i.id}">Delete<span class="vh"> ${n}</span></button></span></li>`;
      })
      .join('');
    const own = store.brands.length ? usual().b : null;
    tryPage();
    // once there is a brand, show the templates in it
    if (own)
      for (const img of document.querySelectorAll('.thumbs img')) {
        const t = TEMPLATES.find((y) => y.slug === img.dataset.slug);
        if (!t) continue;
        const svg = thumb(Graphic.normalize(t.design), own, img.dataset.size, 250);
        const box = img.nextElementSibling?.matches('.mine')
          ? img.nextElementSibling
          : document.createElement('div');
        box.className = 'mine';
        box.innerHTML = svg;
        img.after(box);
        img.hidden = true;
      }
  }
  $('groups').addEventListener('change', (e) => {
    for (const g of document.querySelectorAll('[data-group]'))
      g.hidden = e.target.value !== 'all' && g.dataset.group !== e.target.value;
  });
  $('mine-list').addEventListener('click', (e) => {
    const t = e.target.closest('[data-open],[data-copy],[data-drop]');
    if (!t) return;
    const { open: o, copy, drop } = t.dataset;
    if (o) open(o);
    else if (copy) {
      const from = store.items.find((i) => i.id === copy);
      const made = { id: uid(), t: Date.now(), d: structuredClone(from.d) };
      made.d.title = `${nameOf(from.d).slice(0, 110)} (copy)`;
      store.items.push(made);
      save();
      startPage();
      $('mine-list').querySelector(`[data-open="${made.id}"]`).focus();
      note('Copied');
    } else {
      const n = nameOf(store.items.find((i) => i.id === drop).d);
      confirm(`Delete “${n}”?`, 'This can’t be undone.', () => {
        store.items = store.items.filter((i) => i.id !== drop);
        if (store.cur === drop) {
          store.cur = '';
          d = null;
          $('n-edit-item').hidden = true;
        }
        save();
        startPage();
        $(store.items.length ? 'h-mine' : 'h-start').focus();
        note('Deleted');
      });
    }
  });
  $('backup-all').addEventListener('click', () => backup(store.items, 'social-canvas-backup'));
  $('restore').addEventListener('click', () => $('restore-file').click());
  $('restore-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      if (raw.app !== 'social-canvas') throw new Error('Not a backup');
      const theirs = tidy(raw);
      const news = theirs.items.filter((i) => !store.items.some((m) => m.id === i.id));
      const looks = theirs.brands.filter((i) => !store.brands.some((m) => m.id === i.id));
      for (const [id, p] of Object.entries(raw.pictures || {})) {
        if (!/^[\w-]{1,40}$/.test(id) || look(id) || !/^data:image\/(png|jpeg);base64,/.test(p?.data))
          continue;
        const blob = await (await fetch(p.data)).blob();
        await keepImage(id, { w: +p.w || 1, h: +p.h || 1, blob });
      }
      store.items.push(...news);
      store.brands.push(...looks);
      save();
      startPage();
      const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
      $('restore-msg').textContent =
        news.length || looks.length
          ? `${many(news.length, 'graphic')} and ${many(looks.length, 'brand')} opened.`
          : 'Everything in that file is already here.';
    } catch {
      $('restore-msg').textContent = 'That file does not hold any graphics from Social Canvas.';
    }
  });

  /* ---------- tools and keys ---------- */
  $('undo').addEventListener('click', () => step(past, future, 'Undone'));
  $('redo').addEventListener('click', () => step(future, past, 'Redone'));
  addEventListener('keydown', (e) => {
    if ($('v-edit').hidden || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'z') {
      e.preventDefault();
      if (e.shiftKey) step(future, past, 'Redone');
      else step(past, future, 'Undone');
    } else if (k === 'y') {
      e.preventDefault();
      step(future, past, 'Redone');
    }
  });
  addEventListener('resize', () => d && !$('v-edit').hidden && draw());

  /* ---------- pages ---------- */
  let focusOn = '';
  function go(hash, id = '') {
    focusOn = id;
    if (location.hash === hash) route();
    else location.hash = hash;
  }
  function route(first = false) {
    const edit = location.hash === '#edit' && !!item();
    if (edit && !d) open(store.cur);
    $('v-start').hidden = edit;
    $('v-edit').hidden = !edit;
    document.body.classList.toggle('editing', edit);
    $('n-edit-item').hidden = !item();
    $('n-start').toggleAttribute('aria-current', !edit);
    $('n-edit').toggleAttribute('aria-current', edit);
    if (!edit) $('n-start').setAttribute('aria-current', 'page');
    else $('n-edit').setAttribute('aria-current', 'page');
    if (edit) {
      panel();
      paintStage();
      buttons();
      document.title = `${nameOf(d)} | Social Canvas`;
    } else {
      startPage();
      document.title = TITLE;
    }
    if (!first) scrollTo(0, 0);
    if (focusOn) $(focusOn)?.focus();
    else if (!first) $(edit ? 'h-edit' : 'h-start').focus();
    focusOn = '';
  }
  $('skip').addEventListener('click', (e) => {
    e.preventDefault();
    $('main').focus();
  });
  addEventListener('hashchange', () => route());

  loadImages().finally(() => {
    const use = new URLSearchParams(location.search).get('use');
    const t = TEMPLATES.find((x) => x.slug === use);
    if (t) {
      if (!store.brands.length) firstBrand(sampleColors(t)); // keep the colors the template was shown in
      create({ ...t.design, title: t.name });
      history.replaceState(null, '', location.pathname + '#edit');
    } else if (location.search) history.replaceState(null, '', location.pathname + location.hash);
    route(true);
    if (!$('v-start').hidden) startTour();
    document.body.dataset.ready = '1';
  });
}
