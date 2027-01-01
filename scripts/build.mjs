// Writes every generated file: templates/*.html, templates/*.svg, sizes/, guide/, sitemap.xml, 404.html,
// and the marked blocks in index.html.
// Run "npm run build" after editing content. "npm run build -- --check" fails if output is out of date.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { Graphic, SAMPLE, sampleFor, TEMPLATES, LINKS, GROUPS } from './content.mjs';
import { GUIDE } from './guide.mjs';
import { outliner } from './outline.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const {
  site: SITE,
  updated: UPDATED,
  googleSiteVerification: GOOGLE,
  connect: CONNECT,
  repository,
} = JSON.parse(readFileSync(join(ROOT, 'site.json'), 'utf8'));
const checking = process.argv.includes('--check');
const NAME = 'Social Canvas';

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const list = (items, render) => items.map(render).join('\n');
const jsonLd = (data) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')}</script>`;
/* ---------- shared pieces ---------- */
const seo = ({ title, description, path, base, data }) => `<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta name="theme-color" content="#0c3a34">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}assets/img/social-card.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The same flu shot graphic in several sizes beside the words Social Canvas">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${base}assets/img/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${base}assets/img/apple-touch-icon.png">
${jsonLd(data)}`;

const browse = (base) => `<div class="browse"><div>
<nav aria-labelledby="browse-h"><h2 id="browse-h">Templates</h2><ul>
${list(TEMPLATES, (t) => `<li><a href="${base}templates/${t.slug}.html">${esc(t.name)}</a></li>`)}
</ul></nav>
</div></div>`;

// Floating invitation. It stays hidden unless connect.js runs, so it can always be closed.
const connect = (base) =>
  CONNECT
    ? `
<aside class="connect" id="connect" aria-label="Connect with ${esc(CONNECT.name)}" hidden>
<img src="${base}${CONNECT.photo}" alt="${esc(CONNECT.name)}" width="72" height="72">
<div><p><strong>${esc(CONNECT.message)}</strong></p>
<p>${esc(CONNECT.invitation)}</p>
<a href="${esc(CONNECT.url)}" target="_blank" rel="noopener"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7M19 8v6M16 11h6"/></svg>${esc(CONNECT.button)}<span class="vh"> with ${esc(CONNECT.name)} on LinkedIn (opens in a new tab)</span></a></div>
<button type="button" id="connect-close"><span class="vh">Close this message</span><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13"/></svg></button>
</aside>
<script src="${base}assets/js/connect.js" defer></script>`
    : '';

const footer = (base, app) => `<footer>
${app ? '<p>Your graphics, photos and logo stay in this browser. Nothing is sent anywhere.</p>\n' : ''}<p>The templates are a starting point, not medical advice. Check the facts and your local guidance before you post. Social Canvas is not affiliated with any of the platforms it names.</p>
<p>Updated <time datetime="${UPDATED}">${new Date(UPDATED + 'T12:00:00Z').toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}</time>. Templates are free to reuse with credit under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
<nav aria-label="Footer"><ul><li><a href="${base || './'}">Social Canvas</a></li><li><a href="${repository}">Source code on GitHub</a></li><li><a href="${repository}/issues/new/choose">Report a problem</a></li></ul></nav>
</footer>${connect(base)}`;

function page({
  title,
  description,
  path,
  heading,
  lead,
  cta,
  main,
  crumbs,
  type = 'WebPage',
  extra = {},
  section,
}) {
  const base = '../';
  const trail = [['Home', '', base], ...crumbs];
  const data = {
    '@graph': [
      {
        '@type': type,
        name: heading,
        description,
        url: SITE + path,
        inLanguage: 'en',
        dateModified: UPDATED,
        isPartOf: { '@type': 'WebSite', name: NAME, url: SITE },
        license: 'https://creativecommons.org/licenses/by/4.0/',
        ...extra,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map(([name, to], i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name,
          item: SITE + to,
        })),
      },
    ],
  };
  const current = (s) => (s === section ? ` aria-current="${path.endsWith('/') ? 'page' : 'true'}"` : '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${seo({ title, description, path, base, data })}
<link rel="stylesheet" href="${base}assets/css/fonts.css">
<link rel="stylesheet" href="${base}assets/css/app.css">
<link rel="stylesheet" href="${base}assets/css/pages.css">
</head>
<body>
<a class="skip" href="#main">Skip to main content</a>
<header>
<a class="brand" href="${base}">${NAME}</a>
<nav aria-label="Main"><ul><li><a href="${base}#start">My graphics</a></li><li><a href="${base}templates/"${current('templates')}>Templates</a></li><li><a href="${base}sizes/"${current('sizes')}>Sizes</a></li><li><a href="${base}guide/"${current('guide')}>Guide</a></li></ul></nav>
</header>
<main id="main" tabindex="-1">
<div class="hero">
<nav class="crumbs" aria-label="Breadcrumb"><ol>${trail.map(([name, , href], i) => (i === trail.length - 1 ? `<li aria-current="page">${esc(name)}</li>` : `<li><a href="${href}">${esc(name)}</a></li>`)).join('')}</ol></nav>
<h1>${esc(heading)}</h1>
<p>${esc(lead)}</p>
${cta}
</div>
<div class="doc">
${main}
</div>
</main>
${browse(base)}
${footer(base)}
</body>
</html>
`;
}

/* ---------- pages ---------- */
const out = new Map();
const SHOTS = {
  posts: ['instagram-portrait', 'instagram-story', 'linkedin-post'],
  slides: ['instagram-portrait'],
  covers: ['facebook-cover', 'linkedin-cover', 'youtube-banner'],
};
const made = new Map(
  TEMPLATES.map((t) => {
    const d = Graphic.normalize(t.design);
    const cover = d.sizes.every((id) => Graphic.size(id).cover);
    return [
      t,
      {
        d,
        sizes: d.slides.length ? SHOTS.slides : SHOTS[cover ? 'covers' : 'posts'],
        alt: Graphic.altText(d, SAMPLE),
      },
    ];
  }),
);
const px = (z) => `${z.w} × ${z.h}`;
const groupList = Object.entries(GROUPS);
const thumbs = (toPage, toApp, h) =>
  list(
    groupList,
    ([
      g,
      name,
    ]) => `<section class="group" data-group="${g}" aria-labelledby="${g}"><${h} id="${g}">${name}</${h}>
<ul class="thumbs">
${list(
  TEMPLATES.filter((t) => t.group === g),
  (t) => {
    const first = made.get(t).sizes[0];
    return `<li><img src="${toPage}${t.slug}-${first}.svg" alt="" data-slug="${t.slug}" data-size="${first}" width="250" height="250" loading="lazy"><div class="about"><b>${esc(t.name)}</b><span>${esc(t.summary)}</span></div><div class="row"><a href="${toPage}${t.slug}.html">Preview<span class="vh"> ${esc(t.name)}</span></a><a class="cta" href="${toApp}?use=${t.slug}">Use<span class="vh"> ${esc(t.name)} template</span></a></div></li>`;
  },
)}
</ul></section>`,
  );
for (const t of TEMPLATES) {
  const { d, sizes, alt } = made.get(t);
  const files = d.slides.length
    ? [0, ...d.slides.map((_, i) => i + 1)].map((n) => [sizes[0], n])
    : sizes.map((id) => [id, 0]);
  const file = ([id, n]) => `${t.slug}-${id}${n ? `-${n + 1}` : ''}.svg`;
  for (const f of files)
    out.set(
      `templates/${file(f)}`,
      Graphic.svg(Graphic.scene(d, sampleFor(t), f[0], null, f[1]), { outline: outliner() }) + '\n',
    );
  const links = (t.links ?? []).map((id) => LINKS[id]);
  out.set(
    `templates/${t.slug}.html`,
    page({
      title: `${t.name} Social Media Template`,
      description: `Free ${t.name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())} graphic for health departments. ${t.summary} Add your brand and download it for each platform.`,
      path: `templates/${t.slug}.html`,
      section: 'templates',
      heading: t.name,
      lead: t.summary,
      crumbs: [
        ['Templates', 'templates/', './'],
        [t.name, `templates/${t.slug}.html`],
      ],
      cta: `<a class="cta" href="../?use=${t.slug}">Use this template</a>`,
      extra: { image: `${SITE}templates/${t.slug}-${sizes[0]}.svg` },
      main: `<div class="shots">
${list(files, ([id, n], i) => {
  const z = Graphic.size(id);
  const w = Math.round(z.cover ? 560 : z.w > z.h ? 336 : ((d.slides.length ? 400 : 430) * z.w) / z.h);
  return `<figure><img src="${file([id, n])}" alt="${n ? esc(Graphic.altText(d, SAMPLE, '', n)) : i ? 'The same message in a different shape' : esc(alt)}" width="${w}" height="${Math.round((w * z.h) / z.w)}"><figcaption>${d.slides.length ? `Slide ${n + 1}` : `${z.platform} ${z.name[0].toLowerCase()}${z.name.slice(1)}, ${px(z)}`}</figcaption></figure>`;
})}
</div>
<p>It is shown in sample colors. Your own colors, font and logo replace them, and you can download it in ${d.slides.length ? `the ${Graphic.SIZES.filter((z) => z.swipe).length} sizes that hold a carousel` : `${Graphic.SIZES.length} sizes`}.</p>
<h2>Before you post</h2>
<p>${esc(t.tip)}</p>
<h2>Alt text</h2>
<p>Social Canvas writes this from the graphic and updates it as you edit.</p>
${[0, ...d.slides.map((_, i) => i + 1)].map((n) => `<p class="says">${d.slides.length ? `<b>Slide ${n + 1}.</b> ` : ''}${esc(Graphic.altText(d, SAMPLE, '', n))}</p>`).join('\n')}${
        links.length
          ? `
<h2>Where the facts come from</h2>
<ul class="ticks">${links.map(([name, url]) => `<li><a href="${esc(url)}">${esc(name)}</a></li>`).join('')}</ul>`
          : ''
      }`,
    }),
  );
}
out.set(
  'templates/index.html',
  page({
    title: 'Social Media Templates for Health Departments',
    description: `${TEMPLATES.length} free social media templates for local health departments, from clinic flyers to heat alerts. Add your brand and download every platform size.`,
    path: 'templates/',
    section: 'templates',
    heading: 'Social media templates for health departments',
    lead: `${TEMPLATES.length} graphics to adapt, from flu clinics to boil water notices.`,
    crumbs: [['Templates', 'templates/']],
    cta: '<a class="cta" href="../">Open Social Canvas</a>',
    type: 'CollectionPage',
    main: `<nav aria-label="On this page"><ul class="toc">
${list(groupList, ([g, name]) => `<li><a href="#${g}">${name}</a></li>`)}
</ul></nav>
${thumbs('', '../', 'h2')}`,
  }),
);
const platforms = [...new Set(Graphic.SIZES.map((z) => z.platform))];
const divide = (a, b) => (b ? divide(b, a % b) : a);
const shape = (z) => {
  const k = divide(z.w, z.h);
  return Math.max(z.w, z.h) / k <= 20 ? `${z.w / k}:${z.h / k}` : `${Math.round((z.w / z.h) * 100) / 100}:1`;
};
out.set(
  'sizes/index.html',
  page({
    title: 'Social Media Image Sizes in 2027: A Simple Chart',
    description: `Image sizes in pixels for ${platforms.slice(0, -1).join(', ')} and ${platforms.at(-1)}, with the areas each app covers.`,
    path: 'sizes/',
    section: 'sizes',
    heading: 'Social media image sizes',
    lead: `The ${Graphic.SIZES.length} sizes in Social Canvas, by platform.`,
    crumbs: [['Sizes', 'sizes/']],
    cta: '<a class="cta" href="../">Open Social Canvas</a>',
    main: `<p>Platforms change these, and guides don’t always agree. These sizes were last checked in January 2027. Something wrong? <a href="${repository}/issues/new/choose">Tell us</a>.</p>
${list(
  platforms,
  (p) => `<h2 id="${p.toLowerCase().replace(/ /g, '-')}">${p}</h2>
<div class="scroll" role="region" aria-label="${p} sizes" tabindex="0"><table class="data"><thead><tr><th scope="col">Use</th><th scope="col">Pixels</th><th scope="col">Shape</th><th scope="col">Good to know</th></tr></thead><tbody>
${list(
  Graphic.SIZES.filter((z) => z.platform === p),
  (z) => {
    const [top, right, bottom, left] = z.safe;
    const sides = left === right ? [left && `${left} at each side`] : [left && `${left} at the left`, right && `${right} at the right`]; // prettier-ignore
    const keep = [top && `${top} pixels at the top`, bottom && `${bottom} at the bottom`, ...sides].filter(
      Boolean,
    );
    const clear = keep.length && !z.cover ? `Keep words out of ${keep.slice(0, -1).join(', ')} and ${keep.at(-1)}.` : ''; // prettier-ignore
    return `<tr><th scope="row">${z.name}</th><td>${px(z)}</td><td>${shape(z)}</td><td>${[clear, z.note].filter(Boolean).join(' ') || ''}${z.swipe ? ` Holds up to ${z.swipe} pictures.` : ''}${z.scan ? '' : ` Up to ${z.max} MB.`}</td></tr>`;
  },
)}
</tbody></table></div>`,
)}
<h2>Sources</h2>
<ul class="ticks"><li><a href="https://www.iconosquare.com/en/blog/social-media-image-sizes">Social media image sizes (Iconosquare)</a>, checked against each platform’s help pages in November 2026</li><li><a href="https://buffer.com/resources/social-media-image-sizes/">Social media image sizes (Buffer)</a></li><li><a href="https://www.linkedin.com/help/linkedin/answer/a563309">Image specifications for Pages (LinkedIn)</a></li><li><a href="https://help.instagram.com/1631821640426723">Photo resolution on Instagram (Instagram)</a></li></ul>`,
  }),
);
out.set(
  'guide/index.html',
  page({
    title: 'How to Make Social Media Graphics People Read',
    description:
      'A short guide to clear, accessible social media graphics for public health: headlines, plain words, alt text, contrast, photos, sizes and languages.',
    path: 'guide/',
    section: 'guide',
    heading: 'How to make graphics people read',
    lead: 'A short guide to social media graphics for health departments.',
    crumbs: [['Guide', 'guide/']],
    cta: '<a class="cta" href="../">Open Social Canvas</a>',
    main: `<nav aria-label="On this page"><ul class="toc">
${list(GUIDE, ([id, h]) => `<li><a href="#${id}">${esc(h)}</a></li>`)}
</ul></nav>
<div class="guide">
${list(GUIDE, ([id, h, html]) => `<h2 id="${id}">${esc(h)}</h2>\n${html}`)}
</div>`,
  }),
);

/* ---------- home page blocks ---------- */
const HOME = {
  title: 'Social Canvas: Free Social Media Graphics for Public Health',
  description: `Make branded social media graphics in ${Graphic.SIZES.length} platform sizes. Write once, add your logo and colors, and download them all. Free, private and accessible.`,
};
const fill = (html, name, content) => {
  const mark = new RegExp(`(<!-- ${name}:start -->)[\\s\\S]*?(<!-- ${name}:end -->)`);
  if (!mark.test(html)) throw new Error(`index.html is missing the ${name} markers`);
  return html.replace(mark, (_, a, b) => `${a}\n${content}\n${b}`);
};
let home = readFileSync(join(ROOT, 'index.html'), 'utf8');
home = fill(
  home,
  'seo',
  seo({
    ...HOME,
    path: '',
    base: '',
    data: {
      '@graph': [
        { '@type': 'WebSite', name: NAME, url: SITE, inLanguage: 'en' },
        {
          '@type': 'WebApplication',
          name: NAME,
          url: SITE,
          description: HOME.description,
          applicationCategory: 'DesignApplication',
          operatingSystem: 'Any',
          browserRequirements: 'Requires JavaScript',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          image: `${SITE}assets/img/social-card.png`,
          dateModified: UPDATED,
          audience: { '@type': 'Audience', audienceType: 'Local health department staff' },
        },
      ],
    },
  }) + (GOOGLE ? `\n<meta name="google-site-verification" content="${esc(GOOGLE)}">` : ''),
);
home = fill(
  home,
  'templates',
  `<fieldset id="groups"><legend class="vh">Show templates for</legend><div class="pick">${[['all', `All ${TEMPLATES.length}`], ...groupList].map(([g, name], i) => `<label><input type="radio" name="group" value="${g}"${i ? '' : ' checked'}><span>${name}</span></label>`).join('')}</div></fieldset>\n${thumbs('templates/', './', 'h3')}`,
);
home = fill(home, 'footer', footer('', true));
out.set('index.html', home);

/* ---------- 404 and sitemap ---------- */
out.set(
  '404.html',
  `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Page not found | ${NAME}</title>
<meta name="robots" content="noindex">
<link rel="icon" href="${SITE}assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${SITE}assets/css/fonts.css">
<link rel="stylesheet" href="${SITE}assets/css/app.css">
<link rel="stylesheet" href="${SITE}assets/css/pages.css">
</head>
<body>
<main>
<div class="hero"><h1>Page not found</h1><p>The page may have moved. Social Canvas links to everything.</p><a class="cta" href="${SITE}">Open Social Canvas</a></div>
</main>
</body>
</html>
`,
);
const paths = [...out.keys()]
  .filter((p) => p.endsWith('.html') && p !== '404.html')
  .map((p) => p.replace(/index\.html$/, ''))
  .sort();
out.set(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${list(paths, (p) => `<url><loc>${SITE}${p}</loc><lastmod>${UPDATED}</lastmod></url>`)}
</urlset>
`,
);

/* ---------- write or compare ---------- */
const stale = [];
for (const [path, raw] of out) {
  const text = raw.replace(/\n{2,}/g, '\n');
  const file = join(ROOT, path);
  if (existsSync(file) && readFileSync(file, 'utf8') === text) continue;
  stale.push(path);
  if (!checking) {
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text);
  }
}
for (const dir of ['templates', 'sizes', 'guide']) {
  for (const f of existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir)) : [])
    if (!out.has(`${dir}/${f}`)) stale.push(`${dir}/${f} (no longer generated: delete it)`);
}
if (checking && stale.length) {
  console.error(`Out of date. Run "npm run build" and commit:\n  ${stale.join('\n  ')}`);
  process.exit(1);
}
console.log(
  checking ? `${out.size} generated files are up to date.` : `Wrote ${stale.length} of ${out.size} files.`,
);
