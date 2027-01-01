// Takes the screenshots for the README and the pictures that sites and phones show for links: node scripts/pictures.mjs
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const OUT = fileURLToPath(new URL('../assets/img/', import.meta.url));
const server = await serve(0);
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
).newPage();
const shot = async (name) => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${OUT}${name}.png` });
};
const swap = (id, text) => page.fill(id, text);

await page.goto(url);
await page.click('#connect-close');
await shot('screenshot-start');

await page.goto(`${url}?use=vaccine-clinic`);
await swap('#w-when', 'Saturday, October 4, 9 am to 1 pm');
await swap('#w-where', 'Lincoln High School gym, 200 Main Street');
await swap('#w-cta', 'maplecounty.example/flu');
await page.click('#tab-brand');
await swap('#b-name', 'Maple County Health');
await swap('#b-site', 'maplecounty.example');
await page.click('[data-set=Harbor]');
await page.waitForFunction(() => !document.querySelector('#note').textContent);
await shot('screenshot-sizes');
await page.click('#tab-look');
await page.selectOption('#show', 'instagram-portrait');
await shot('screenshot-look');
await page.click('#tab-out');
await page.selectOption('#show', 'instagram-story');
await page.click('#cover');
await shot('screenshot-download');

await page.goto(`${url}?use=extreme-heat`);
await page.click('#phone');
await shot('screenshot-phone');

await page.goto(`${url}?use=stroke-signs`);
await page.selectOption('#show', 'slides');
await page.evaluate(() => {
  document.querySelector('#side').scrollTop = document.querySelector('#slides-h').offsetTop - 60;
});
await shot('screenshot-slides');

await page.goto(url);
const art = (w, h, body) =>
  `<!DOCTYPE html><link rel="stylesheet" href="${url}assets/css/fonts.css"><style>*{margin:0;box-sizing:border-box}body{width:${w}px;height:${h}px;background:#0c3a34;color:#fff;font-family:'Public Sans';overflow:hidden;position:relative}svg,img{position:absolute;border-radius:10px}</style>${body}`;
const svg = (id, size, style) => `<img style="${style}" src="${url}templates/${id}-${size}.svg" alt="">`;
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(
  art(
    1200,
    630,
    `<div style="position:absolute;left:64px;top:170px;width:470px"><p style="font-size:78px;font-weight:800;line-height:1;letter-spacing:-.02em">Social Canvas</p><p style="font-size:31px;line-height:1.35;margin-top:26px">Branded graphics for public health, in every platform’s size</p></div>${svg('extreme-heat', 'instagram-portrait', 'left:580px;top:-60px;width:290px')}${svg('call-988', 'linkedin-post', 'left:580px;top:332px;width:420px')}${svg('handwashing', 'instagram-story', 'left:890px;top:-170px;width:270px')}${svg('measles-number', 'instagram-portrait', 'left:1020px;top:332px;width:290px')}`,
  ),
);
await page.waitForLoadState('networkidle');
await shot('social-card');
await page.setViewportSize({ width: 180, height: 180 });
await page.setContent(
  art(
    180,
    180,
    `<img src="${url}assets/img/favicon.svg" alt="" style="inset:0;width:180px;border-radius:0">`,
  ),
);
await page.waitForLoadState('networkidle');
await shot('apple-touch-icon');
await browser.close();
server.close();
