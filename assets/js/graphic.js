'use strict';
// Turns a design, a brand and a size into shapes, then into SVG, a canvas picture or words.
// Nothing here touches the page, so the build and the tests use the same code.
const Graphic = (() => {
  /* ---------- platform sizes ----------
     safe: pixels the platform may cover or crop, from the top, right, bottom and left
     cover: a banner across the top of a profile; its page already shows the name and logo
     flip: a profile photo sits at the lower left, so words go on the right
     max: largest file the platform takes, in megabytes
     swipe: how many pictures one post can hold, for carousels
     scan: seen on a wall or on paper, where a phone can scan a QR code */
  const STORY = [270, 65, 670, 65];
  const SIZES = [
    ['instagram-portrait', 'Instagram', 'Portrait post', 1080, 1350, { swipe: 20, max: 8 }],
    ['instagram-square', 'Instagram', 'Square post', 1080, 1080, { swipe: 20, max: 8 }],
    [
      'instagram-tall',
      'Instagram',
      'Tall post',
      1080,
      1440,
      { swipe: 20, max: 8, note: 'Post this one from the Instagram app. Scheduling tools may stop at 4:5.' },
    ],
    ['instagram-story', 'Instagram', 'Story or Reel cover', 1080, 1920, { max: 8, safe: STORY }],
    ['facebook-post', 'Facebook', 'Post', 1080, 1350, { swipe: 10, max: 8 }],
    ['facebook-link', 'Facebook', 'Link preview', 1200, 630, { max: 8 }],
    ['facebook-story', 'Facebook', 'Story or Reel cover', 1080, 1920, { max: 8, safe: STORY }],
    ['facebook-event', 'Facebook', 'Event cover', 1920, 1005, { max: 8 }],
    [
      'facebook-cover',
      'Facebook',
      'Page cover',
      851,
      315,
      {
        max: 8,
        safe: [12, 96, 40, 96],
        cover: 1,
        note: 'Phones crop the sides, and the profile photo covers part of the lower edge.',
      },
    ],
    ['linkedin-post', 'LinkedIn', 'Post or link preview', 1200, 627, { swipe: 20, max: 5 }],
    ['linkedin-portrait', 'LinkedIn', 'Portrait post', 1080, 1350, { swipe: 20, max: 5 }],
    [
      'linkedin-cover',
      'LinkedIn',
      'Page cover',
      1512,
      256,
      {
        max: 3,
        cover: 1,
        flip: 1,
        note: 'Some guides list 4200 × 700, which is nearly the same shape. Pick double size for a sharper file.',
      },
    ],
    [
      'linkedin-banner',
      'LinkedIn',
      'Personal banner',
      1584,
      396,
      { max: 8, cover: 1, flip: 1, note: 'The profile photo covers the lower left.' },
    ],
    ['x-post', 'X', 'Post', 1600, 900, { swipe: 4, max: 5 }],
    [
      'x-header',
      'X',
      'Header',
      1500,
      500,
      {
        max: 5,
        safe: [60, 0, 60, 0],
        cover: 1,
        flip: 1,
        note: 'The top and bottom can be cropped, and the profile photo covers the lower left.',
      },
    ],
    ['threads-post', 'Threads', 'Post', 1080, 1350, { swipe: 20, max: 8 }],
    ['bluesky-post', 'Bluesky', 'Post', 1080, 1080, { swipe: 4, max: 1 }],
    [
      'bluesky-banner',
      'Bluesky',
      'Banner',
      1500,
      500,
      {
        max: 1,
        safe: [0, 100, 0, 100],
        cover: 1,
        flip: 1,
        note: 'Phones crop the sides, and the profile photo covers the lower left.',
      },
    ],
    ['pinterest-pin', 'Pinterest', 'Pin', 1000, 1500, { swipe: 5, max: 20 }],
    [
      'tiktok-photo',
      'TikTok',
      'Photo post or cover',
      1080,
      1920,
      { swipe: 35, max: 20, safe: [270, 195, 670, 65] },
    ],
    ['youtube-thumbnail', 'YouTube', 'Video thumbnail', 1280, 720, { max: 2 }],
    [
      'youtube-banner',
      'YouTube',
      'Channel banner',
      2560,
      1440,
      {
        max: 6,
        safe: [508, 507, 509, 507],
        cover: 1,
        note: 'Only the middle 1546 × 423 shows on every device.',
      },
    ],
    ['lobby-screen', 'Print and screens', 'Lobby screen or slide', 1920, 1080, { max: 20, scan: 1 }],
    [
      'letter-flyer',
      'Print and screens',
      'Letter flyer',
      2550,
      3300,
      {
        max: 50,
        scan: 1,
        note: '8.5 × 11 inches at 300 dots per inch. Most printers leave a thin white edge.',
      },
    ],
  ].map(([id, platform, name, w, h, more]) => ({ id, platform, name, w, h, safe: [0, 0, 0, 0], ...more }));
  const size = (id) => SIZES.find((s) => s.id === id);
  const STARTERS = ['instagram-portrait', 'facebook-link', 'linkedin-post', 'x-post', 'instagram-story'];

  const KINDS = {
    message: ['Message', 'One idea and what to do next', ['kicker', 'headline', 'body', 'cta']],
    list: ['Steps or tips', 'A short list, numbered or checked', ['kicker', 'headline', 'items', 'cta']],
    event: ['Event', 'What, when and where', ['kicker', 'headline', 'when', 'where', 'body', 'cta']],
    alert: [
      'Alert',
      'What is happening and how to stay safe',
      ['kicker', 'headline', 'body', 'items', 'cta'],
    ],
    number: ['Number', 'One figure and what it means', ['kicker', 'figure', 'headline', 'body', 'source']],
    quote: ['Quote', 'A person’s words', ['headline', 'body']],
  };
  // what goes first when a size is too small for everything
  const DROP = {
    message: ['body', 'kicker', 'cta'],
    list: ['kicker', 'cta', 'items'],
    event: ['body', 'kicker', 'cta', 'where'],
    alert: ['body', 'cta', 'items'],
    number: ['kicker', 'body', 'source'],
    quote: ['body'],
  };
  const FIELDS = {
    kicker: 'Label', headline: 'Headline', figure: 'Number', body: 'Details', items: 'List', when: 'Date and time',
    where: 'Place', cta: 'What to do next', source: 'Source',
  }; // prettier-ignore
  const LIMITS = {
    kicker: 60,
    headline: 220,
    figure: 24,
    body: 400,
    when: 120,
    where: 160,
    cta: 80,
    source: 120,
  };
  const fieldName = (kind, f) =>
    kind === 'quote'
      ? { headline: 'Quote', body: 'Who said it' }[f]
      : kind === 'number' && f === 'headline'
        ? 'What it means'
        : FIELDS[f];
  const FONTS = ['Public Sans', 'Source Serif 4', 'Nunito', 'Barlow Condensed'];
  const SCHEMES = { main: 'Main color', light: 'Light', accent: 'Second color', pop: 'Third color' };
  const PATTERNS = {
    tiles: 'Tiles',
    waves: 'Waves',
    dots: 'Dots',
    rays: 'Rays',
    stripes: 'Stripes',
    plain: 'Plain',
  };
  const LAYOUTS = { first: 'Picture first', last: 'Picture last', card: 'Words on a card' };
  const MOST_SLIDES = 10; // with the first one
  const MARKS = { number: 'Numbers', check: 'Check marks', dot: 'Dots' };
  const PALETTES = {
    Evergreen: ['#0c3a34', '#ffb8a0', '#f4e47c'],
    Harbor: ['#12355b', '#7fd1c7', '#ffc857'],
    Plum: ['#4a1d4f', '#f7a6b9', '#ffd9a0'],
    Clay: ['#7a2e1d', '#f2c14e', '#a9d6d0'],
    Lake: ['#0b5f8a', '#ffd166', '#f4a58a'],
    Slate: ['#2b2f3a', '#9ecbff', '#ffcf70'],
  };

  /* ---------- color ---------- */
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const hex = (c) =>
    '#' +
    c
      .map((v) =>
        Math.round(Math.max(0, Math.min(255, v)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('');
  const mix = (a, b, k) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * k));
  const light = (c) => {
    const [r, g, b] = rgb(c).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [x, y] = [light(a), light(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  // Words on a color: a deep shade of the main color or white, or black when those are too faint
  function inkOn(bg, main) {
    let deep = main;
    for (let k = 0; k < 1 && light(deep) > 0.03; k += 0.1) deep = mix(main, '#000000', k);
    const best = [deep, '#ffffff', '#000000'].map((c) => [c, contrast(c, bg)]);
    if (best[0][1] >= 7) return best[0][0];
    if (best[1][1] >= 4.5) return '#ffffff';
    return best[0][1] >= 4.5 ? best[0][0] : '#000000';
  }
  function colors(brand, scheme) {
    const { main, accent, pop } = brand;
    const pale = mix(main, '#ffffff', 0.92);
    const bg = { main, light: pale, accent, pop }[scheme];
    const ink = inkOn(bg, main);
    const order = {
      main: [accent, pop, pale],
      light: [main, accent, pop],
      accent: [main, pale, pop],
      pop: [main, pale, accent],
    }[scheme];
    const hi = order.find((c) => contrast(c, bg) >= 3) || ink;
    const base = order.find((c) => contrast(c, bg) >= 1.25) || mix(bg, ink, 0.2);
    const tiles = [main, accent, pop, pale].filter((c) => c !== base);
    return { bg, ink, hi, hiInk: inkOn(hi, main), base, tiles, main, pale };
  }

  /* ---------- clean up anything that is opened ---------- */
  const str = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '');
  const pick = (v, list, or) => (list.includes(v) ? v : or);
  const num = (v, lo, hi, or) =>
    Number.isFinite(+v) && v !== '' && v !== null ? Math.max(lo, Math.min(hi, +v)) : or;
  const color = (v, or) => (/^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : or);
  const ident = (v) => str(v, 40).replace(/[^\w-]/g, '');
  function normalize(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const p = r.pic && typeof r.pic === 'object' ? r.pic : {};
    const d = {
      title: str(r.title, 120),
      kind: pick(r.kind, Object.keys(KINDS), 'message'),
      brand: ident(r.brand),
    };
    for (const [f, max] of Object.entries(LIMITS)) d[f] = str(r[f], max);
    d.items = (Array.isArray(r.items) ? r.items : []).map((i) => str(i, 160)).slice(0, 7);
    d.mark = pick(r.mark, Object.keys(MARKS), 'number');
    d.scheme = pick(r.scheme, Object.keys(SCHEMES), 'main');
    d.pattern = pick(r.pattern, Object.keys(PATTERNS), 'tiles');
    d.align = pick(r.align, ['left', 'center'], 'left');
    d.layout = pick(r.layout, Object.keys(LAYOUTS), 'first');
    d.pic = {
      type: pick(p.type, ['icon', 'photo', 'pattern', 'none'], 'icon'),
      icon: Object.hasOwn(ICONS, p.icon) ? p.icon : 'heart',
      photo: ident(p.photo),
      x: num(p.x, 0, 100, 50),
      y: num(p.y, 0, 100, 50),
      zoom: num(p.zoom, 100, 300, 100),
      alt: str(p.alt, 300),
    };
    d.sizes = SIZES.map((s) => s.id).filter((id) =>
      (Array.isArray(r.sizes) ? r.sizes : STARTERS).includes(id),
    );
    d.alt = str(r.alt, 1500);
    d.partner = ident(r.partner);
    d.partnerName = str(r.partnerName, 80);
    d.qr = str(r.qr, 300);
    // the slides after the first; an empty picture or background means the same as the first slide
    d.slides = (Array.isArray(r.slides) ? r.slides : [])
      .filter((x) => x && typeof x === 'object')
      .slice(0, MOST_SLIDES - 1)
      .map((x) => ({
        headline: str(x.headline, LIMITS.headline),
        body: str(x.body, LIMITS.body),
        icon: x.icon === 'none' || Object.hasOwn(ICONS, x.icon) ? x.icon : '',
        scheme: pick(x.scheme, Object.keys(SCHEMES), ''),
        alt: str(x.alt, 1500),
      }));
    // words that are different at one size: { size: { field: words } }
    d.over = {};
    for (const z of SIZES) {
      const o = r.over && typeof r.over === 'object' && Object.hasOwn(r.over, z.id) ? r.over[z.id] : null;
      if (!o || typeof o !== 'object') continue;
      d.over[z.id] = {};
      for (const [f, max] of Object.entries(LIMITS))
        if (typeof o[f] === 'string') d.over[z.id][f] = str(o[f], max);
      if (Array.isArray(o.items)) d.over[z.id].items = o.items.map((i) => str(i, 160)).slice(0, 7);
    }
    return d;
  }
  // How many slides a size shows, and what one slide of one size says
  const slides = (d, z) => (z.swipe ? 1 + d.slides.length : 1);
  function view(d, id = '', n = 0) {
    if (!n) return { ...d, ...d.over[id] };
    const x = d.slides[n - 1];
    const pic = !x.icon
      ? d.pic
      : x.icon === 'none'
        ? { ...d.pic, type: 'none' }
        : { ...d.pic, type: 'icon', icon: x.icon };
    return {
      ...d,
      kind: 'message',
      kicker: '',
      cta: '',
      headline: x.headline,
      body: x.body,
      scheme: x.scheme || d.scheme,
      pic,
      alt: x.alt,
    };
  }
  const qrText = (v) => {
    const t = v.trim();
    if (!t || /[[\]\s]/.test(t)) return '';
    return encodeURI(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : 'https://' + t).replace(/%25/g, '%');
  };
  function qrShape(text, x, y, size) {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount(), m = size / (n + 8); // prettier-ignore
    const d = [];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        let w = 0;
        while (i + w < n && q.isDark(j, i + w)) w++;
        if (w) d.push(`M${x + (i + 4) * m} ${y + (j + 4) * m}h${w * m}v${m * 1.02}h${-w * m}z`);
        i += w;
      }
    return [
      { t: 'rect', x, y, w: size, h: size, r: 0, fill: '#ffffff' },
      { t: 'path', d, fill: '#000000', fine: 1 },
    ];
  }
  function normalizeBrand(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const [main, accent, pop] = PALETTES.Evergreen;
    return {
      name: str(r.name, 80),
      site: str(r.site, 80),
      main: color(r.main, main),
      accent: color(r.accent, accent),
      pop: color(r.pop, pop),
      font: pick(r.font, FONTS, FONTS[0]),
      logo: ident(r.logo),
      plate: r.plate !== false,
      round: r.round !== false,
    };
  }

  /* ---------- measuring and wrapping words ---------- */
  const tables = {};
  function table(face) {
    if (!tables[face]) {
      tables[face] = new Map();
      for (const [from, ...w] of WIDTHS[face]) w.forEach((v, i) => tables[face].set(from + i, v));
    }
    return tables[face];
  }
  const WIDE =
    /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]|\p{Extended_Pictographic}/u;
  const known = new Map();
  function width(text, face) {
    const key = face + text;
    let w = known.get(key);
    if (w === undefined) {
      const t = table(face);
      w = 0;
      for (const c of text)
        w += t.get(c.codePointAt(0)) ?? (/\p{M}/u.test(c) ? 0 : WIDE.test(c) ? 1060 : 680);
      w /= 1000;
      if (known.size > 20000) known.clear();
      known.set(key, w);
    }
    return w;
  }
  const RTL = /^[^\p{L}]*[\u0590-\u08ff\ufb1d-\ufeff]/u;
  // Chinese, Japanese and Thai may break between letters
  const parts = (text) =>
    text.split(/\s+/).flatMap((word, i) => {
      const bits = /[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/.test(word)
        ? word.match(/[^\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]+|./gu)
        : [word];
      return bits.map((b, j) => [b, i && !j ? ' ' : '']);
    });
  // Returns null when one word is wider than the space
  function wrap(text, face, s, room) {
    const lines = [];
    for (const para of text.trim().split(/\n+/)) {
      let line = '';
      for (const [word, gap] of parts(para.trim())) {
        if (width(word, face) * s > room) return null;
        const next = line ? line + gap + word : word;
        if (line && width(next, face) * s > room) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
    }
    return lines;
  }
  // The same number of lines, but of more equal length
  function balance(text, face, s, room) {
    const lines = wrap(text, face, s, room);
    if (!lines || lines.length < 2 || lines.length > 6) return lines;
    let best = lines;
    for (let k = 0.97; k > 0.5; k -= 0.03) {
      const next = wrap(text, face, s, room * k);
      if (!next || next.length > lines.length) break;
      best = next;
    }
    return best;
  }

  /* ---------- layout ---------- */
  // Stacks the words in a box. Returns null if they do not fit.
  function stack(d, brand, c, box, b, hs, skip, o) {
    const bold = brand.font + ' 800', semi = brand.font + ' 600'; // prettier-ignore
    const room = box.w;
    const out = [];
    const center = d.align === 'center';
    let y = 0, last = 0; // prettier-ignore
    const r = brand.round ? 1 : 0;
    const say = (f) => (skip.has(f) ? '' : f === 'items' ? '' : d[f].trim());
    const at = (w) => (center ? (room - w) / 2 : 0);
    const gap = (g) => {
      if (out.length) y += Math.max(g, last) * (o.wide ? 0.78 : 1);
      last = 0;
    };
    const lines = (list, f, face, s, lh, fill, x = 0, w = room, mid = center) => {
      const rtl = RTL.test(list.join(' '));
      for (const t of list) {
        out.push({
          t: 'text',
          f,
          text: t,
          x,
          w,
          y: y + (lh * s) / 2 + 0.355 * s,
          s,
          face,
          fill,
          mid,
          rtl,
        });
        y += lh * s;
      }
    };
    const words = (f, face, s, lh, fill, g, max = 99) => {
      const text = say(f);
      if (!text) return true;
      const list = balance(text, face, s, room);
      if (!list || list.length > max) return false;
      gap(g);
      lines(list, f, face, s, lh, fill);
      return true;
    };
    // a word or two on a filled shape
    const chip = (f, s, px, py, fill, ink, icon) => {
      const text = say(f);
      if (!text) return true;
      const ix = icon ? s * 1.45 : 0;
      const list = balance(text, bold, s, room - px * 2 - ix);
      if (!list) return false;
      gap(b * (f === 'cta' ? 1.1 : 0));
      const w = Math.max(...list.map((l) => width(l, bold))) * s + px * 2 + ix;
      const h = list.length * s * 1.2 + py * 2;
      const rtl = RTL.test(text);
      const x = rtl && !center ? room - w : at(w);
      out.push({ t: 'rect', x, y, w, h, r: r * Math.min(h / 2, s * (f === 'cta' ? 1.2 : 0.35)), fill, f });
      if (icon)
        out.push({
          t: 'icon',
          id: icon,
          x: rtl ? x + w - px - s * 1.15 : x + px - s * 0.15,
          y: y + h / 2 - s * 0.65,
          w: s * 1.3,
          fill: ink,
        });
      const top = y;
      y += py;
      lines(list, f, bold, s, 1.2, ink, x + px + (rtl ? 0 : ix), w - px * 2 - ix, !icon);
      y = top + h;
      last = f === 'kicker' ? b * 0.85 : 0;
      return true;
    };
    const lh = brand.font === 'Barlow Condensed' ? 1.0 : 1.08;
    const head = (g = b * 0.8) => words('headline', bold, hs, lh, c.ink, g, o.lines);
    const alert = d.kind === 'alert';
    if (!chip('kicker', alert ? b * 1.12 : b, b * (alert ? 0.7 : 0.6), b * (alert ? 0.5 : 0.32), c.hi, c.hiInk, alert && 'alert-triangle')) return null; // prettier-ignore

    if (d.kind === 'number') {
      const text = say('figure');
      if (text) {
        const s = Math.min((room * 0.96) / width(text, bold), box.h * (o.wide ? 0.42 : 0.36), hs * 3.4);
        if (s < hs * 1.15) return null;
        gap(b * 0.3);
        lines([text], 'figure', bold, s, 0.95, c.hi);
      }
      if (!head(b * 0.2)) return null;
    } else if (d.kind === 'quote') {
      const s = Math.max(hs * 1.5, b * 2.4);
      out.push({
        t: 'text',
        text: '“',
        x: 0,
        w: room,
        y: y + s * 0.78,
        s,
        face: bold,
        fill: c.hi,
        mid: center,
        rtl: false,
      });
      y += s * 0.52;
      if (!head(0)) return null;
    } else if (!head()) return null;

    if (d.kind === 'event')
      for (const [f, icon] of [
        ['when', 'calendar'],
        ['where', 'geo-location'],
      ]) {
        // prettier-ignore
        const text = say(f);
        if (!text) continue;
        const s = b * (f === 'when' ? 1.2 : 1), face = f === 'when' ? bold : semi; // prettier-ignore
        const ix = b * 1.9;
        const list = wrap(text, face, s, room - ix);
        if (!list) return null;
        gap(b * (f === 'when' ? 1 : 0.5));
        const w = Math.max(...list.map((l) => width(l, face))) * s;
        const x = at(w + ix);
        const back = RTL.test(text) && !center;
        out.push({
          t: 'icon',
          id: icon,
          x: back ? room - b * 1.4 : x,
          y: y + (s * 1.3 - b * 1.4) / 2,
          w: b * 1.4,
          fill: c.hi,
        });
        lines(list, f, face, s, 1.3, c.ink, back ? 0 : x + ix, back ? room - ix : w + 1, false);
      }
    if (d.kind === 'quote') {
      if (!words('body', semi, b, 1.35, c.ink, b * 0.9)) return null;
    } else if (!words('body', semi, b, 1.35, c.ink, b * 0.7)) return null;

    const items =
      skip.has('items') || !['list', 'alert'].includes(d.kind) ? [] : d.items.filter((i) => i.trim());
    if (items.length) {
      const cols = items.length > 3 && room / b > 33 ? 2 : 1;
      const between = b * 1.2, mark = b * 1.95; // prettier-ignore
      const cw = (room - between * (cols - 1)) / cols;
      const sets = items.map((i) => balance(i, semi, b, cw - mark));
      if (sets.some((s) => !s)) return null;
      gap(b * 0.95);
      const rows = Math.ceil(items.length / cols);
      const start = y;
      let low = y;
      // a centered list keeps its marks in one line, so the whole list is centered instead
      const used = Math.max(...sets.flat().map((l) => width(l, semi))) * b + mark;
      const shift = center && cols === 1 ? (room - used) / 2 : 0;
      for (let k = 0; k < cols; k++) {
        y = start;
        const col = k * (cw + between);
        for (let i = k * rows; i < Math.min(items.length, (k + 1) * rows); i++) {
          if (i > k * rows) y += b * 0.5;
          const back = RTL.test(items[i]);
          const mx = back ? col + cw - b * 1.45 : col + shift;
          const my = y + b * 0.65 - b * 0.725;
          if (d.mark === 'dot')
            out.push({
              t: 'rect',
              x: mx + b * 0.45,
              y: my + b * 0.45,
              w: b * 0.55,
              h: b * 0.55,
              r: r * b * 0.28,
              fill: c.hi,
            });
          else {
            out.push({ t: 'rect', x: mx, y: my, w: b * 1.45, h: b * 1.45, r: r * b * 0.73, fill: c.hi });
            if (d.mark === 'number')
              out.push({
                t: 'text',
                text: String(i + 1),
                x: mx,
                w: b * 1.45,
                y: my + b * 0.725 + b * 0.32,
                s: b * 0.9,
                face: bold,
                fill: c.hiInk,
                mid: true,
                rtl: false,
              });
            else
              out.push({
                t: 'path',
                d: [`M${mx + b * 0.36} ${my + b * 0.74}l${b * 0.26} ${b * 0.27}l${b * 0.48} ${-b * 0.54}`],
                line: b * 0.19,
                fill: c.hiInk,
              });
          }
          lines(sets[i], 'items', semi, b, 1.3, c.ink, back ? col : col + shift + mark, cw - mark, false);
        }
        low = Math.max(low, y);
      }
      y = low;
    }
    if (!chip('cta', b * 1.1, b * 0.95, b * 0.55, c.hi, c.hiInk)) return null;
    if (d.kind === 'number' && !words('source', semi, o.min, 1.3, c.ink, b * 0.8)) return null;
    return y <= box.h ? { out, h: y, b, hs } : null;
  }

  // The foot of the words: logos or a name, the website or the slide number, and a QR code
  function footer(d, brand, c, box, min, images, { n = 0, total = 1, scan = false } = {}) {
    const face = brand.font + ' 800', semi = brand.font + ' 600'; // prettier-ignore
    const out = [];
    const code = scan ? qrText(d.qr) : '';
    const side = code ? min * 6.5 : 0;
    const wide = box.w - (side ? side + min : 0);
    const line = (text, f, x, y) =>
      out.push({
        t: 'text',
        text,
        x,
        w: width(text, f) * min,
        y,
        s: min,
        face: f,
        fill: c.ink,
        mid: false,
        rtl: RTL.test(text),
      });
    const wider = (text, f) => width(text, f) * min;
    // the far side: "2 of 5" in a carousel
    const count = total > 1 ? `${n + 1} of ${total}` : '';
    const more = count && n + 1 < total;
    const countW = count ? wider(count, face) + (more ? min * 1.1 : 0) : 0;
    let room = wide - (countW ? countW + min : 0);
    const marks = [brand.logo, d.partner]
      .map((id, i) => [id, images?.(id), i ? true : brand.plate])
      .filter((m) => m[0] && m[1]);
    const own = brand.logo && images?.(brand.logo);
    const name = own ? '' : brand.name.trim();
    const site = count && !(n + 1 === total) ? '' : brand.site.trim();
    let h = 0, x = box.x; // prettier-ignore
    if (name && marks.length && wider(name, face) <= room) {
      line(name, face, x, min);
      h = min * 1.9;
    }
    const top = h;
    for (const [i, [id, im, plate]] of marks.entries()) {
      const pad = plate ? min * 0.4 : 0;
      const k = Math.min(
        (min * 2.3) / im.h,
        (room * (marks.length > 1 ? 0.45 : 0.6) - pad * 2 - min * 0.6) / im.w,
      );
      const [w, lh] = [im.w * k, im.h * k];
      const ph = lh + pad * 2;
      const y = top + Math.max(0, (min * 3.1 - ph) / 2);
      if (plate)
        out.push({ t: 'rect', x, y, w: w + pad * 2, h: ph, r: brand.round ? min * 0.3 : 0, fill: '#ffffff' });
      out.push({ t: 'img', id, x: x + pad, y: y + pad, w, h: lh, iw: im.w, ih: im.h });
      x += w + pad * 2 + min * 0.6;
      h = top + min * 3.1;
      if (i === marks.length - 1 && site && x + wider(site, semi) <= box.x + room)
        line(site, semi, x, top + min * 1.9);
    }
    if (!marks.length) {
      const fits = (t, f) => t && wider(t, f) <= room;
      if (fits(name, face)) line(name, face, x, (h = min));
      if (fits(site, semi)) {
        const w = wider(site, semi);
        if (!h) line(site, semi, x, (h = min));
        else if (side || count || wider(name, face) + w + min * 1.5 > room)
          line(site, semi, x, (h = min * 2.35));
        else line(site, semi, x + room - w, min);
      }
      h += h ? min * 0.25 : 0;
    }
    // centered words get a centered foot, unless something sits at the far side
    if (d.align === 'center' && out.length && !count && !side && !(out.length === 2 && !marks.length)) {
      const end = Math.max(...out.map((s) => s.x + s.w));
      const shift = (box.w - (end - box.x)) / 2;
      out.forEach((s) => (s.x += shift));
    }
    if (count) {
      const y = h ? h - (marks.length ? min * 1.2 : min * 0.25) : min;
      h = h || min * 1.25;
      line(count, face, box.x + wide - countW, y);
      if (more) {
        const ax = box.x + wide - min * 0.55;
        out.push({
          t: 'path',
          d: [`M${ax} ${y - min * 0.68}l${min * 0.36} ${min * 0.34}l${-min * 0.36} ${min * 0.34}`],
          line: min * 0.17,
          fill: c.ink,
        });
      }
    }
    if (side) {
      const drop = Math.max(0, side - h);
      out.forEach((s) => (s.y += drop));
      h = Math.max(h, side);
      out.push(...qrShape(code, box.x + box.w - side, h - side, side));
    }
    return { out, h };
  }

  /* ---------- pictures ---------- */
  // Quarter circles and other simple shapes on a grid, always in the same order
  function tile(kind, x, y, s, fill) {
    const q = [`M${x} ${y}h${s}A${s} ${s} 0 0 1 ${x} ${y + s}z`, `M${x + s} ${y}v${s}A${s} ${s} 0 0 1 ${x} ${y}z`,
      `M${x + s} ${y + s}h${-s}A${s} ${s} 0 0 1 ${x + s} ${y}z`, `M${x} ${y + s}v${-s}A${s} ${s} 0 0 1 ${x + s} ${y + s}z`]; // prettier-ignore
    if (kind < 4) return { t: 'path', d: [q[kind]], fill };
    if (kind === 4)
      return { t: 'rect', x: x + s * 0.14, y: y + s * 0.14, w: s * 0.72, h: s * 0.72, r: s * 0.36, fill };
    if (kind === 5)
      return {
        t: 'path',
        d: [
          `M${x} ${y}h${s}a${s / 2} ${s / 2} 0 0 1 ${-s} 0z`,
          `M${x} ${y + s / 2}h${s}a${s / 2} ${s / 2} 0 0 1 ${-s} 0z`,
        ],
        fill,
      };
    return { t: 'path', d: [`M${x} ${y}h${s}L${x} ${y + s}z`], fill };
  }
  // focus: the part of the box that words will not cover
  function picture(d, c, box, images, seed, focus = box) {
    const out = [{ t: 'rect', x: box.x, y: box.y, w: box.w, h: box.h, r: 0, fill: c.base }];
    const photo = d.pic.type === 'photo' && images?.(d.pic.photo);
    const thick = Math.min(focus.w, focus.h);
    if (photo) {
      const k = (Math.max(box.w / photo.w, box.h / photo.h) * d.pic.zoom) / 100;
      const [w, h] = [photo.w * k, photo.h * k];
      out.push({
        t: 'img',
        id: d.pic.photo,
        x: box.x - ((w - box.w) * d.pic.x) / 100,
        y: box.y - ((h - box.h) * d.pic.y) / 100,
        w,
        h,
        iw: photo.w,
        ih: photo.h,
        photo: 1,
      });
      return { clip: box, out };
    }
    const roll = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const s = thick / 2;
    const mid = [focus.x + focus.w / 2, focus.y + focus.h / 2];
    // the grid is centered on the part that shows, and covers the whole box
    const grid = (from, to, at, fit) => {
      if (focus === box) return [from + (to - from - Math.ceil(fit) * s) / 2, Math.ceil(fit)];
      const before = Math.ceil((at - from) / s);
      return [at - before * s, before + Math.ceil((to - at) / s)];
    };
    const [x0, cols] = grid(box.x, box.x + box.w, mid[0], box.w / s - 0.01);
    const [y0, rows] = grid(box.y, box.y + box.h, mid[1], box.h / s - 0.01);
    const icon = d.pic.type !== 'pattern';
    if (d.pattern === 'tiles') {
      let n = roll(3);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const [x, y] = [x0 + i * s, y0 + j * s];
          const fill = c.tiles[n++ % c.tiles.length];
          const kind = roll(7);
          if (
            icon &&
            x < mid[0] + s - 1 &&
            x + s > mid[0] - s + 1 &&
            y < mid[1] + s - 1 &&
            y + s > mid[1] - s + 1
          )
            continue;
          if (!roll(3))
            out.push({ t: 'rect', x, y, w: s + 0.5, h: s + 0.5, r: 0, fill: c.tiles[n % c.tiles.length] });
          out.push(tile(kind, x, y, s, fill));
        }
    } else if (d.pattern === 'waves') {
      const step = thick / 4;
      for (let k = 0; k * step < box.h + step * 2; k++) {
        const y = box.y + k * step + step * 0.4;
        let p = `M${box.x - step * 2} ${y}`;
        for (let x = box.x - step * 2; x < box.x + box.w + step * 2; x += step * 2)
          p += `q${step / 2} ${-step * 0.55} ${step} 0t${step} 0`;
        out.push({
          t: 'path',
          d: [`${p}V${box.y + box.h + step}H${box.x - step * 2}z`],
          fill: [c.base, ...c.tiles][(k + 1) % (c.tiles.length + 1)],
        });
      }
    }
    if (d.pattern === 'dots') {
      // dots that shrink toward one side
      const gap = thick / 7;
      const across = box.w >= box.h;
      const far = across ? box.w : box.h;
      for (let y = box.y + gap / 2, j = 0; y < box.y + box.h + gap / 2; y += gap, j++)
        for (let x = box.x + (j % 2 ? gap : gap / 2); x < box.x + box.w + gap / 2; x += gap) {
          const k = (across ? x - box.x : y - box.y) / far;
          const q = gap * (0.44 - 0.32 * k);
          out.push({ t: 'rect', x: x - q, y: y - q, w: q * 2, h: q * 2, r: q, fill: c.tiles[0] });
        }
    } else if (d.pattern === 'rays') {
      const far = Math.hypot(box.w, box.h);
      const at = (a) => `${mid[0] + Math.cos(a) * far} ${mid[1] + Math.sin(a) * far}`;
      const turn = (Math.PI * 2) / 24;
      for (let i = 0; i < 12; i++)
        out.push({
          t: 'path',
          d: [`M${mid[0]} ${mid[1]}L${at((i * 2 - 0.5) * turn)}L${at((i * 2 + 0.5) * turn)}z`],
          fill: c.tiles[0],
        });
    } else if (d.pattern === 'stripes') {
      const w = thick / 6;
      for (let x = box.x - box.h, i = 0; x < box.x + box.w; x += w * 2, i++)
        out.push({
          t: 'path',
          d: [`M${x} ${box.y + box.h}h${w}l${box.h} ${-box.h}h${-w}z`],
          fill: c.tiles[i % 2],
        });
    }
    if (icon) {
      const disc = d.pattern === 'plain' ? 0.44 : 0.43;
      const face = [c.pale, c.main].find((x) => contrast(x, c.base) >= 1.5) || c.pale;
      out.push({
        t: 'rect',
        x: mid[0] - thick * disc,
        y: mid[1] - thick * disc,
        w: thick * disc * 2,
        h: thick * disc * 2,
        r: thick * disc,
        fill: face,
      });
      out.push({
        t: 'icon',
        id: d.pic.icon,
        x: mid[0] - thick * 0.27,
        y: mid[1] - thick * 0.27,
        w: thick * 0.54,
        fill: inkOn(face, c.main),
      });
    }
    return { clip: box, out };
  }

  /* ---------- one graphic ---------- */
  function scene(design, brand, sizeId, images, n = 0) {
    const z = typeof sizeId === 'string' ? size(sizeId) : sizeId;
    const d = view(design, z.id, n);
    const total = slides(design, z);
    const c = colors(brand, d.scheme);
    const [top, right, bottom, left] = z.safe;
    const S = { x: left, y: top, w: z.w - left - right, h: z.h - top - bottom };
    const ratio = z.w / z.h;
    const tall = ratio <= 0.6, side = ratio > 1.15, banner = !!z.cover; // prettier-ignore
    const pad = Math.round(Math.sqrt(S.w * S.h) * (banner ? 0.055 : side ? 0.05 : 0.062));
    // smallest words: about 11 pixels when a post fills a 390 pixel phone
    const min = banner ? S.h * 0.085 : z.w * (z.scan ? 0.022 : side ? 0.0272 : 0.0285);
    const shares = d.pic.type === 'none' || (d.pic.type === 'photo' && !images?.(d.pic.photo))
      ? [0]
      : banner ? [0.34, 0.27] : tall ? [0.42] : side ? [0.42, 0.36, 0.3, 0.24, 0.18] : [0.42, 0.36, 0.3, 0.24, 0.18]; // prettier-ignore
    const order = DROP[d.kind];
    const has = (f) => (f === 'items' ? d.items.some((i) => i.trim()) : d[f].trim());
    const mine = new Set(KINDS[d.kind][2]);
    const shown = order.filter((f) => mine.has(f) && has(f));
    const off = Object.keys(FIELDS).filter((f) => !mine.has(f));

    // the picture can go under the words, or behind them with the words on a card
    const under = tall || (!side && d.layout === 'last');
    const before = z.flip || (side && !banner && d.layout === 'last');
    const card = d.layout === 'card' && !banner;
    const region = (share) => {
      const pic = !share ? null
        : side ? (before ? { x: 0, y: 0, w: S.x + S.w * share, h: z.h } : { x: S.x + S.w * (1 - share), y: 0, w: z.w - S.x - S.w * (1 - share), h: z.h })
        : under ? { x: 0, y: z.h * (1 - share), w: z.w, h: z.h * share }
        : { x: 0, y: 0, w: z.w, h: z.h * share }; // prettier-ignore
      if (pic) {
        const [r, b] = [Math.round(pic.x + pic.w), Math.round(pic.y + pic.h)];
        pic.x = Math.round(pic.x);
        pic.y = Math.round(pic.y);
        pic.w = r - pic.x;
        pic.h = b - pic.y;
      }
      const x0 = pic && side && before ? pic.w : S.x;
      const x1 = pic && side && !before ? pic.x : S.x + S.w;
      const y0 = pic && !side && !under ? pic.h : S.y;
      const y1 = pic && under ? pic.y : S.y + S.h;
      if (pic && card) {
        const [edge, inner] = [pad * 0.55, pad * 0.8];
        const near = (safe) => (safe ? 0 : edge);
        const px = x0 + near(x0 === left && left), py = y0 + near(y0 === top && top); // prettier-ignore
        const panel = {
          x: px,
          y: py,
          w: x1 - near(x1 === z.w - right && right) - px,
          h: y1 - (tall ? 0 : edge) - py,
        };
        return {
          pic,
          panel,
          box: { x: px + inner, y: py + inner, w: panel.w - inner * 2, h: panel.h - inner * 2 },
        };
      }
      // where a platform margin already leaves room, less is needed here
      const gapL = x0 === left && left ? (banner ? pad * 0.25 : 0) : pad;
      const gapR = x1 === z.w - right && right ? (banner ? pad * 0.25 : 0) : pad;
      const gapT = tall ? 0 : pad;
      const gapB = tall ? (pic ? pad * 0.8 : 0) : pad;
      return { pic, box: { x: x0 + gapL, y: y0 + gapT, w: x1 - x0 - gapL - gapR, h: y1 - y0 - gapT - gapB } };
    };
    // steps, alerts and events give up the picture before they give up any words
    if (!banner && shares[0] && ['list', 'alert', 'event'].includes(d.kind)) shares.push(0);
    const tries = shares.map((s) => {
      const r = region(s);
      const foot = banner
        ? { out: [], h: 0 }
        : footer(d, brand, c, r.box, min, images, { n, total, scan: z.scan });
      const room = { ...r.box, h: r.box.h - (foot.h ? foot.h + pad * 0.55 : 0) };
      return { ...r, foot, room };
    });
    // a big picture and big words both matter: give up a little of each, a step at a time
    const plans = tries
      .flatMap((t, i) =>
        (n ? [1.9, 1.7, 1.5, 1.35, 1.2, 1.1, 1] : [1.35, 1.2, 1.1, 1]).map((k) => [
          t,
          k,
          (shares[0] - shares[i]) * 1.1 + (1.35 - k),
        ]),
      )
      .sort((a, b) => a[2] - b[2]);
    const goals = [false, true].flatMap((bare) =>
      (banner ? [2.2, 1.6, 1.25] : [2.5, 1.9, 1.3]).map((g) => [g, bare]),
    );
    const found = (() => {
      for (let lost = 0; lost <= shown.length; lost++) {
        const skip = new Set([...off, ...shown.slice(0, lost)]);
        for (const [goal, bare] of goals)
          for (const [t, k] of plans) {
            if (bare !== (shares[0] > 0 && !t.pic)) continue;
            const area = Math.sqrt(t.room.w * t.room.h);
            const most = Math.min(
              area * (d.kind === 'number' || (d.items.length && mine.has('items')) ? 0.13 : 0.19),
              t.room.h * 0.42,
              min * 4.6,
            );
            const b = min * k;
            const o = { lines: banner ? (goal < 1.5 ? 3 : 2) : side ? 4 : 5, wide: side, min };
            // if the smallest headline does not fit, no larger one will
            if (most < b * goal || !stack(d, brand, c, t.room, b, b * goal, skip, o)) continue;
            for (let hs = most; hs >= b * goal; hs *= 0.955) {
              const got = stack(d, brand, c, t.room, b, hs, skip, o);
              if (got) return { ...t, ...got, dropped: shown.slice(0, lost) };
            }
          }
      }
      // far too many words: shrink the headline until it fits, and say so
      const skip = new Set([...off, ...shown]);
      for (const t of tries)
        for (let hs = min * 1.4; hs > min * 0.3; hs *= 0.93) {
          const got = stack(d, brand, c, t.room, Math.min(min, hs), hs, skip, { lines: 40, wide: side, min });
          if (got) return { ...t, ...got, dropped: shown, tight: true };
        }
      return { ...tries[0], out: [], h: 0, dropped: shown, tight: true };
    })();

    const { pic, panel, box, room, foot } = found;
    const y = room.y + (room.h - found.h) * (side || tall || !pic || panel ? 0.5 : 0.4);
    const seed =
      7 + ([...d.pic.icon, ...d.kind, ...d.scheme].reduce((n, l) => n * 3 + l.charCodeAt(0), 1) % 9973);
    const back = [{ t: 'rect', x: 0, y: 0, w: z.w, h: z.h, r: 0, fill: c.bg }];
    const move = (list, dx, dy) =>
      list.map((s) => (s.t === 'path' ? { ...s, dx, dy } : { ...s, x: s.x + dx, y: s.y + dy }));
    return {
      w: z.w, h: z.h, size: z, colors: c, dropped: found.dropped, tight: !!found.tight, smallest: min, pic, panel, safe: S, n, total,
      groups: [
        { out: back },
        ...(pic ? [picture(d, panel ? { ...c, tiles: c.tiles.filter((t) => t !== c.bg) } : c, panel ? { x: 0, y: 0, w: z.w, h: z.h } : pic, images, seed, pic)] : []),
        ...(panel ? [{ out: [{ t: 'rect', ...panel, r: brand.round ? pad * 0.5 : 0, fill: c.bg }] }] : []),
        { out: move(found.out, room.x, y) },
        { out: move(foot.out, 0, box.y + box.h - foot.h) },
      ],
    }; // prettier-ignore
  }

  /* ---------- drawing ---------- */
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const n1 = (v) => Math.round(v * 10) / 10;
  const anchor = (s) => (s.mid ? [s.x + s.w / 2, 'middle'] : s.rtl ? [s.x + s.w, 'start'] : [s.x, 'start']);
  // outline: a function that turns words into paths, for files that must not depend on a font
  function shape(s, images, outline) {
    const fld = s.f ? ` data-f="${s.f}"` : '';
    if (s.t === 'rect')
      return `<rect x="${n1(s.x)}" y="${n1(s.y)}" width="${n1(s.w)}" height="${n1(s.h)}"${s.r ? ` rx="${n1(s.r)}"` : ''} fill="${s.fill}"${fld}/>`;
    if (s.t === 'path') {
      const go = s.dx || s.dy ? ` transform="translate(${n1(s.dx)} ${n1(s.dy)})"` : '';
      const d = s.d
        .join('')
        .replace(/-?\d+\.\d+(e-?\d+)?/g, (v) => (s.fine ? Math.round(+v * 100) / 100 : n1(+v)));
      return s.line
        ? `<path d="${d}" fill="none" stroke="${s.fill}" stroke-width="${n1(s.line)}" stroke-linecap="round" stroke-linejoin="round"${go}/>`
        : `<path d="${d}" fill="${s.fill}"${go}/>`;
    }
    if (s.t === 'icon') {
      const [, even, ...d] = ICONS[s.id];
      return `<g transform="translate(${n1(s.x)} ${n1(s.y)}) scale(${Math.round((s.w / 48) * 1000) / 1000})" fill="${s.fill}"${even ? ' fill-rule="evenodd"' : ''}>${d.map((p) => `<path d="${p}"/>`).join('')}</g>`;
    }
    if (s.t === 'img')
      return `<image href="${esc(images(s.id).url)}" x="${n1(s.x)}" y="${n1(s.y)}" width="${n1(s.w)}" height="${n1(s.h)}" preserveAspectRatio="none"${s.photo ? ' data-photo' : ''}/>`;
    if (outline) return outline(s);
    const [x, a] = anchor(s);
    return `<text x="${n1(x)}" y="${n1(s.y)}" font-family="'${s.face.slice(0, -4)}', sans-serif" font-weight="${s.face.slice(-3)}" font-size="${n1(s.s)}" fill="${s.fill}"${a === 'middle' ? ' text-anchor="middle"' : ''}${s.rtl ? ' direction="rtl"' : ''}${fld}>${esc(s.text)}</text>`;
  }
  let serial = 0;
  function svg(sc, { images, outline, attrs = '', over = '' } = {}) {
    const body = sc.groups.map((g) => {
      const out = g.out.map((s) => shape(s, images, outline)).join('');
      if (!g.clip) return out;
      const id = outline ? `clip-${sc.size.id}` : `clip${++serial}`;
      const b = g.clip;
      return `<clipPath id="${id}"><rect x="${n1(b.x)}" y="${n1(b.y)}" width="${n1(b.w)}" height="${n1(b.h)}"/></clipPath><g clip-path="url(#${id})">${out}</g>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sc.w} ${sc.h}" ${attrs}>${body.join('')}${over}</svg>`;
  }
  // Draws on a canvas. images(id).img must be loaded, and so must the fonts.
  function paint(ctx, sc, images) {
    for (const g of sc.groups) {
      ctx.save();
      if (g.clip) {
        ctx.beginPath();
        ctx.rect(g.clip.x, g.clip.y, g.clip.w, g.clip.h);
        ctx.clip();
      }
      for (const s of g.out) {
        ctx.fillStyle = s.fill;
        if (s.t === 'rect') {
          ctx.beginPath();
          ctx.roundRect(s.x, s.y, s.w, s.h, Math.min(s.r || 0, s.w / 2, s.h / 2));
          ctx.fill();
        } else if (s.t === 'text') {
          const [x, a] = anchor(s);
          ctx.font = `${s.face.slice(-3)} ${s.s}px "${s.face.slice(0, -4)}", sans-serif`;
          ctx.direction = s.rtl ? 'rtl' : 'ltr';
          ctx.textAlign = a === 'middle' ? 'center' : 'start';
          ctx.fillText(s.text, x, s.y);
        } else if (s.t === 'img') ctx.drawImage(images(s.id).img, s.x, s.y, s.w, s.h);
        else {
          ctx.save();
          const icon = s.t === 'icon' ? ICONS[s.id] : null;
          ctx.translate(icon ? s.x : s.dx || 0, icon ? s.y : s.dy || 0);
          if (icon) ctx.scale(s.w / 48, s.w / 48);
          for (const d of icon ? icon.slice(2) : [s.d.join('')]) {
            const p = new Path2D(d);
            if (s.line) {
              ctx.strokeStyle = s.fill;
              ctx.lineWidth = s.line;
              ctx.lineCap = ctx.lineJoin = 'round';
              ctx.stroke(p);
            } else ctx.fill(p, icon?.[1] ? 'evenodd' : 'nonzero');
          }
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }

  /* ---------- words ---------- */
  const end = (t) => (/[.!?:…。！？؟]["”’]?$/.test(t.trim()) ? t.trim() : t.trim() + '.');
  // Alt text: everything the graphic says, in reading order, then what the photo shows
  function describe(d, brand) {
    const f = KINDS[d.kind][2];
    const say = (k) => (f.includes(k) && d[k]?.trim ? d[k].trim().replace(/\s+/g, ' ') : '');
    const items = f.includes('items') ? d.items.filter((i) => i.trim()) : [];
    const figure = say('figure');
    const out = [
      say('kicker') && end(say('kicker')),
      figure ? end(`${figure} ${say('headline')}`) : d.kind === 'quote' && say('headline') ? `“${end(say('headline')).replace(/^[“"]|["”]$/g, '')}”` : say('headline') && end(say('headline')),
      say('when') && end(say('when')),
      say('where') && end(say('where')),
      say('body') && (d.kind === 'quote' ? end('Said by ' + say('body')) : end(say('body'))),
      ...items.map((i, n) => (d.mark === 'number' ? `${n + 1}. ${end(i)}` : end(i))),
      say('cta') && end(say('cta')),
      say('source') && end(say('source')),
      d.pic.type === 'photo' && d.pic.alt.trim() && end('Photo: ' + d.pic.alt),
      (brand.name.trim() || brand.partner) && end('From ' + [brand.name, brand.partner].map((t) => (t || '').trim()).filter(Boolean).join(' and ')),
    ]; // prettier-ignore
    return out.filter(Boolean).join(' ');
  }
  // The words for one slide of one size. A description that someone wrote is for the usual words.
  function altText(d, brand, id = '', n = 0) {
    const own = n ? d.slides[n - 1].alt : changed(d, id) ? '' : d.alt;
    const v = view(d, id, n);
    return (
      own.trim() ||
      describe(
        n && v.pic === d.pic ? { ...v, pic: { ...v.pic, alt: '' } } : v,
        n ? { ...brand, name: '' } : { ...brand, partner: d.partner && d.partnerName },
      )
    );
  }
  const changed = (d, id) => !!d.over[id] && Object.keys(d.over[id]).length > 0;

  function check(d, brand, images) {
    const f = KINDS[d.kind][2];
    const say = (x) => f.flatMap((k) => (k === 'items' ? x.items : [x[k]])).filter((t) => t.trim());
    const texts = say(d);
    const count = texts.join(' ').split(/\s+/).filter(Boolean).length;
    const sizes = d.sizes.map(size);
    const rest = d.slides.map((x) => [x.headline, x.body].filter((t) => t.trim()));
    const every = [
      ...texts,
      ...rest.flat(),
      ...d.sizes.filter((id) => changed(d, id)).flatMap((id) => say(view(d, id))),
    ];
    const scenes = sizes.flatMap((z) =>
      Array.from({ length: slides(d, z) }, (_, n) => scene(d, brand, z, images, n)),
    );
    const label = (s) =>
      `${s.size.platform} ${s.size.name[0].toLowerCase()}${s.size.name.slice(1)}${s.n ? `, slide ${s.n + 1},` : ''}`;
    const few = (list) =>
      list.slice(0, 4).join(', ') + (list.length > 4 ? ` and ${list.length - 4} more` : '');
    const short = scenes.filter((s) => s.tight);
    const cut = scenes.filter((s) => s.dropped.length && !s.tight);
    const holes = [...new Set([...every, brand.name, brand.site, d.qr].join(' ').match(/\[[^\]]+\]/g) || [])];
    const loud = every.filter((t) => t.length > 12 && t === t.toUpperCase() && t !== t.toLowerCase());
    const long = rest
      .map((t, i) => [i + 2, t.join(' ').split(/\s+/).length])
      .filter((t) => t[1] > 40)
      .map((t) => t[0]);
    const blank = rest.map((t, i) => (t.length ? 0 : i + 2)).filter(Boolean);
    const over = d.slides.length ? sizes.filter((z) => z.swipe && z.swipe < 1 + d.slides.length) : [];
    return [
      [!!d.headline.trim(), d.kind === 'quote' ? 'It has a quote' : 'It has a headline', 'Write the main message first.'],
      [!holes.length, 'Every blank is filled in', `Replace ${few(holes)}.`],
      [count <= 50, `It is short enough to read while scrolling (${count} word${count === 1 ? '' : 's'})`, `It has ${count} words. Aim for 50 or fewer, and put the rest in the post.`],
      ...(d.slides.length ? [
        [!blank.length, 'Every slide has words', `Slide ${blank.join(', ')} is empty.`],
        [!long.length, 'Every slide is short', `Slide ${long.join(', ')} has more than 40 words.`],
        [!over.length, 'Each platform takes this many slides', `There are ${1 + d.slides.length} slides, but ${over.map((z) => `${z.platform} takes ${z.swipe}`).join(' and ')}. Post the most important ones there.`],
      ] : []),
      [!short.length, 'The words are large enough to read', `There are too many words for ${few(short.map(label))}.`],
      [!cut.length, 'Every size shows all the words', cut.slice(0, 6).map((s) => `${label(s)} leaves out ${s.dropped.map((k) => fieldName(s.n ? 'message' : d.kind, k).toLowerCase()).join(' and ')}`).join('; ') + (cut.length > 6 ? `; and ${cut.length - 6} more` : '') + '. Put that in the post, use fewer words, or change the words for that size.'],
      ...(d.pic.type === 'photo' ? [[!!d.pic.alt.trim(), 'The photo is described', 'Say what the photo shows, for people who can’t see it.']] : []),
      ...(d.partner ? [[!!d.partnerName.trim(), 'The partner is named in the alt text', 'Type the partner’s name under Look.']] : []),
      ...(d.qr.trim() ? [[!!qrText(d.qr) || holes.length > 0, 'The QR code has a link', 'The QR code link can’t have spaces.']] : []),
      ...(d.kind === 'number' ? [[!!d.source.trim(), 'The number has a source', 'Say where the number comes from.']] : []),
      [!loud.length, 'It avoids words in all capital letters', 'All capitals are harder to read.'],
      [!!(brand.logo || brand.name.trim()), 'It shows who it is from', 'Add your logo or name under Brand.'],
    ].map(([ok, name, fail]) => ({ ok, name, fail })); // prettier-ignore
  }

  return {
    SIZES, STARTERS, KINDS, LIMITS, FONTS, SCHEMES, PATTERNS, LAYOUTS, MARKS, PALETTES, MOST_SLIDES, slides, view, changed, qrText,
    size, fieldName, normalize, normalizeBrand, colors, contrast, width, scene, shape, svg, paint, describe, altText, check, esc, anchor,
  }; // prettier-ignore
})();
