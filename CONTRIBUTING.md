# Contributing

Corrections from people who do this work are the most useful contribution. You don't need to write code: [open an issue](https://github.com/jdc724/social-canvas/issues/new/choose) and describe the change.

Never include client information, photos of clients or anything confidential.

## Edit a template

All templates are in [`assets/js/data.js`](assets/js/data.js). One looks like this:

```js
{
  slug: 'mosquito-bites',
  group: 'prevention',
  name: 'Mosquito bites',
  summary: 'Three ways to avoid bites and the germs they carry.',
  tip: 'If a virus has been found in local mosquitoes, say so and name the area.',
  links: ['mosquito'],
  design: {
    kind: 'list',
    scheme: 'pop',
    headline: 'Don’t let mosquitoes bite',
    items: ['Use an EPA-registered insect repellent', 'Wear loose long sleeves and pants'],
    mark: 'check',
    pic: { type: 'icon', icon: 'animal-mosquitos' },
  },
},
```

- Kinds are `message`, `list`, `event`, `alert`, `number` and `quote`. Schemes are `main`, `light`, `accent` and `pop`.
- Groups are listed in `GROUPS`, just above the templates.
- For a carousel, add `slides`, each with a `headline`, and a `body`, `icon` or `scheme` if it needs one. Use `sizes: SWIPE`.
- Put anything a department must decide in [square brackets].
- Give a source in `LINKS` for every health fact. Prefer public agencies.
- Keep it under 50 words. `npm run validate` fails if the usual sizes have to leave any out.
- Keep the `slug` the same. Links depend on it.

## Change a size

Sizes are at the top of [`assets/js/graphic.js`](assets/js/graphic.js). `safe` is the number of pixels that the platform covers or crops at the top, right, bottom and left. `swipe` is how many pictures one post can hold. Link to the platform's own help page in your pull request if it has one.

## Build and test

You need [Node.js](https://nodejs.org/) 20 or later.

```sh
npm install
npx playwright install chromium   # once, for the browser tests
npm run build                     # refresh generated pages
npm run validate
npm test
npm start                         # http://127.0.0.1:8080/
```

Don't edit files in `templates/`, `sizes/` or `guide/`, `sitemap.xml`, `404.html`, or the marked blocks in `index.html`. The build overwrites them. Update the date in `site.json` when content changes.

## Accessibility

Changes must meet WCAG 2.1 AA. Please also try interface changes with only a keyboard, at 200% zoom, and with a screen reader if you can.

## Licensing

By contributing, you agree that code is shared under the [MIT License](LICENSE) and templates under [CC BY 4.0](LICENSE-CONTENT).
