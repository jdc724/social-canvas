// Opens every reference link in the templates. Fails only on links that are clearly gone (404, 410 or no such host).
// Many government sites refuse automated visits, so refusals are listed for a person to check.
import { LINKS } from './content.mjs';

const gone = [],
  unsure = [];
const queue = Object.entries(LINKS);
async function visit(id, [title, url]) {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(30000),
      headers: { 'user-agent': 'social-canvas link check' },
    });
    await res.body?.cancel();
    // fda.gov answers automated visits with 404 even when the page exists
    if ([404, 410].includes(res.status) && !url.startsWith('https://www.fda.gov/'))
      gone.push(`${res.status}  ${id}  ${title}  ${url}`);
    else if (!res.ok) unsure.push(`${res.status}  ${id}  ${title}  ${url}`);
  } catch (error) {
    (error.cause?.code === 'ENOTFOUND' ? gone : unsure).push(
      `${error.cause?.code ?? error.name}  ${id}  ${title}  ${url}`,
    );
  }
}
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (queue.length) await visit(...queue.shift());
  }),
);
if (unsure.length) console.log(`Could not confirm (check by hand):\n  ${unsure.join('\n  ')}\n`);
if (gone.length) {
  console.error(`Broken:\n  ${gone.join('\n  ')}`);
  process.exit(1);
}
console.log('No broken links found.');
