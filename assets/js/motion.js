'use strict';
// Moves one graphic into another: each word glides to its new place while the shape and colors change.
// Skipped for people who ask their device for less motion.
const Motion = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
  const HEX = /^#[0-9a-f]{6}$/i;
  const blend = (a, b, t) => {
    if (a === b || !HEX.test(a) || !HEX.test(b)) return b;
    const at = (c, i) => parseInt(c.slice(i, i + 2), 16);
    return '#' + [1, 3, 5].map((i) => Math.round(lerp(at(a, i), at(b, i), t)).toString(16).padStart(2, '0')).join(''); // prettier-ignore
  };
  const faded = (body, k) => (k >= 1 ? body : k <= 0 ? '' : `<g opacity="${k.toFixed(3)}">${body}</g>`);

  // the parts of a graphic, with lines of text split into words, at scale k
  function parts(sc, k) {
    const seen = new Map();
    const list = [];
    const add = (name, s) => {
      const n = seen.get(name) || 0;
      seen.set(name, n + 1);
      const big = { ...s };
      for (const p of ['x', 'y', 'w', 'h', 'r', 's']) if (typeof s[p] === 'number') big[p] = s[p] * k;
      list.push({ key: `${name} ${n}`, s: big, k });
    };
    for (const g of sc.groups) {
      if (g.clip) {
        // the circle and icon move on their own, above the pattern
        const icon = g.out.at(-1).t === 'icon';
        if (icon) {
          add('disc', g.out.at(-2));
          add('face', g.out.at(-1));
        }
        continue;
      }
      for (const s of g.out) {
        if (s.t !== 'text' || s.rtl) {
          add(s.t === 'text' ? `line ${s.f}` : `${s.t} ${s.f || s.id || ''}`, s);
          continue;
        }
        const wide = (t) => Graphic.width(t, s.face) * s.s;
        const left = s.mid ? s.x + (s.w - wide(s.text)) / 2 : s.x;
        for (const m of s.text.matchAll(/\S+/g))
          add(s.f || `mark ${m[0]}`, { ...s, text: m[0], x: left + wide(s.text.slice(0, m.index)), mid: false }); // prettier-ignore
      }
    }
    return list;
  }
  function pattern(sc, images) {
    const g = sc.groups.find((x) => x.clip);
    if (!g) return null;
    const out = g.out.at(-1).t === 'icon' ? g.out.slice(0, -2) : g.out;
    const { x, y, w, h } = g.clip;
    const [wide, high] = [w >= sc.w - 1, h >= sc.h - 1];
    const side = wide && high ? 'all' : wide ? (y < 1 ? 'top' : 'bottom') : x < 1 ? 'left' : 'right';
    return { x, y, w, h, side, body: out.map((s) => Graphic.shape(s, images)).join('') };
  }

  // Returns a function that draws the graphic part of the way from a to b. Each is { sc, k }, with k its scale.
  function between(a, b, images) {
    const k = a.k / b.k;
    const from = parts(a.sc, k);
    const to = parts(b.sc, 1);
    const old = new Map(from.map((p) => [p.key, p]));
    const kept = new Set(to.map((p) => p.key));
    const gone = from.filter((p) => !kept.has(p.key));
    const [pa, pb] = [pattern(a.sc, images), pattern(b.sc, images)];
    const clip = `glide${++between.n}`;
    const draw = (p, s = p.s) =>
      s.t === 'path'
        ? `<g transform="translate(${(s.dx || 0) * p.k} ${(s.dy || 0) * p.k}) scale(${p.k})">${Graphic.shape({ ...s, dx: 0, dy: 0 }, images)}</g>`
        : Graphic.shape(s, images);
    return (time) => {
      const t = ease(time);
      const w = lerp(a.sc.w * k, b.sc.w, t);
      const h = lerp(a.sc.h * k, b.sc.h, t);
      let out = '';
      const [ground, ...rest] = to;
      const was = old.get(ground.key).s;
      out += `<rect width="${w}" height="${h}" fill="${blend(was.fill, ground.s.fill, t)}"/>`;
      // a picture on the same side grows or shrinks; otherwise one closes at its edge before the next one opens
      const same = pa && pb && pa.side === pb.side;
      const view = (p, W, H, u) => {
        const [kx, ky] = [w / W, h / H];
        const full = { x: p.x * kx, y: p.y * ky, w: p.w * kx, h: p.h * ky };
        const open = { ...full };
        if (p.side === 'top' || p.side === 'bottom') open.h *= u;
        else if (p.side !== 'all') open.w *= u;
        if (p.side === 'bottom') open.y = h - open.h;
        if (p.side === 'right') open.x = w - open.w;
        return [full, open];
      };
      const put = (p, [full, open], name) => {
        const s = Math.max(full.w / p.w, full.h / p.h);
        return `<clipPath id="${clip}${name}"><rect x="${open.x}" y="${open.y}" width="${open.w}" height="${open.h}"/></clipPath><g clip-path="url(#${clip}${name})"><g transform="translate(${full.x + full.w / 2} ${full.y + full.h / 2}) scale(${s}) translate(${-p.x - p.w / 2} ${-p.y - p.h / 2})">${p.body}</g></g>`;
      };
      if (same) {
        const box = Object.fromEntries(['x', 'y', 'w', 'h'].map((n) => [n, lerp(pa[n] * k, pb[n], t)]));
        out += put(pa, [box, box], 'a') + faded(put(pb, [box, box], 'b'), t);
      } else {
        const [shut, opened] = [Math.max(0, 1 - t * 2), Math.max(0, t * 2 - 1)];
        if (pa && shut)
          out += faded(put(pa, view(pa, a.sc.w, a.sc.h, shut), 'a'), pa.side === 'all' ? shut : 1);
        if (pb && opened)
          out += faded(put(pb, view(pb, b.sc.w, b.sc.h, opened), 'b'), pb.side === 'all' ? opened : 1);
      }
      for (const p of gone) out += faded(draw(p), 1 - time * 2.5);
      rest.forEach((p, i) => {
        // words leave one after another, and all arrive by the end
        const late = (0.22 * i) / rest.length;
        const u = ease(Math.max(0, Math.min(1, (time - late) / 0.78)));
        const o = old.get(p.key);
        if (!o || p.s.t === 'path' || (p.s.t === 'text' && p.s.rtl) || o.s.text !== p.s.text || o.s.id !== p.s.id) {
          if (o) out += faded(draw(o), 1 - time * 2.5);
          out += faded(draw(p), time * 2.5 - 1.5);
          return;
        }
        const s = { ...p.s, fill: blend(o.s.fill, p.s.fill, u) };
        for (const n of ['x', 'y', 'w', 'h', 'r', 's'])
          if (typeof s[n] === 'number' && typeof o.s[n] === 'number') s[n] = lerp(o.s[n], s[n], u);
        out += draw(p, s);
      }); // prettier-ignore
      return { w, h, body: out };
    };
  }
  between.n = 0;

  // Plays over the finished graphic, which is already in the page for clicks and screen readers.
  function play(svg, a, b, images, ms = 700) {
    const host = svg?.parentElement;
    if (!host || still.matches || document.hidden) return;
    const frame = between(a, b, images);
    const over = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    over.setAttribute('class', 'glide');
    over.setAttribute('aria-hidden', 'true');
    const [at, in_] = [svg.getBoundingClientRect(), host.getBoundingClientRect()];
    over.style.left = `${at.left - in_.left + at.width / 2}px`;
    over.style.top = `${at.top - in_.top + at.height / 2}px`;
    const real = at.width / b.sc.w;
    const start = performance.now();
    const step = (now) => {
      const t = Math.max(0, Math.min(1, (now - start) / ms));
      if (!over.isConnected && t) return;
      if (t >= 1) {
        over.remove();
        svg.style.opacity = '';
        return;
      }
      const { w, h, body } = frame(t);
      over.setAttribute('viewBox', `0 0 ${w} ${h}`);
      over.setAttribute('width', w * real);
      over.setAttribute('height', h * real);
      over.innerHTML = body;
      if (!over.isConnected) host.append(over);
      requestAnimationFrame(step);
    };
    svg.style.opacity = 0;
    step(start);
  }
  return { between, play, still };
})();
