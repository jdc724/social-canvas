# Social Canvas

[![Code: MIT](https://img.shields.io/badge/code-MIT-0b5c4e)](LICENSE)
[![Templates: CC BY 4.0](https://img.shields.io/badge/templates-CC%20BY%204.0-0b5c4e)](LICENSE-CONTENT)

Create branded social media graphics in standard platform dimensions, with templates for local health departments.

![The start page. A message, a set of colors and a flu shot graphic that changes shape for each platform.](assets/img/screenshot-start.png)

![The editor. One flu shot graphic in a county's navy, teal and gold, shown in five sizes at once, with the brand settings beside it.](assets/img/screenshot-sizes.png)

## What it does

- **Fits every platform.** Write the message once. It is laid out again for each of 24 sizes, from Instagram posts to YouTube banners and letter flyers.
- **Makes carousels.** Add up to 10 slides, or turn a list into slides with one button.
- **Lets you adjust.** Use different words at one size, move the picture, or add a partner's logo or a QR code.
- **Shows the real thing.** See a graphic on a phone before you post it, or shuffle its look until one fits.
- **Keeps your brand.** Save a logo, three colors and a font, and every graphic uses them. Add a brand for each program.
- **Stays easy to read.** Words never sit on a photo or under an app's buttons, and they switch between dark and white to suit each color.
- **Starts from real messages.** 41 templates cover clinics, alerts, prevention, job openings and more.
- **Writes the alt text.** It comes from the graphic and goes in the download.
- **Keeps your work private.** There are no accounts or analytics, and graphics and photos stay in the browser.

| Icons, patterns and photos | Checks and downloads |
| --- | --- |
| ![The Look panel with background, picture and icon choices beside a portrait post](assets/img/screenshot-look.png) | ![The Download panel with a list of checks beside a story. The areas that the app covers are shaded.](assets/img/screenshot-download.png) |

![A heat alert shown inside an app on a phone](assets/img/screenshot-phone.png)

![A stroke awareness carousel with five slides, and the form that edits each one](assets/img/screenshot-slides.png)

## Sizes

| Platform | Sizes in pixels |
| --- | --- |
| Instagram | Portrait post 1080 × 1350<br>Square post 1080 × 1080<br>Tall post 1080 × 1440<br>Story or Reel cover 1080 × 1920 |
| Facebook | Post 1080 × 1350<br>Link preview 1200 × 630<br>Story or Reel cover 1080 × 1920<br>Event cover 1920 × 1005<br>Page cover 851 × 315 |
| LinkedIn | Post or link preview 1200 × 627<br>Portrait post 1080 × 1350<br>Page cover 1512 × 256<br>Personal banner 1584 × 396 |
| X | Post 1600 × 900<br>Header 1500 × 500 |
| Threads | Post 1080 × 1350 |
| Bluesky | Post 1080 × 1080<br>Banner 1500 × 500 |
| Pinterest | Pin 1000 × 1500 |
| TikTok | Photo post or cover 1080 × 1920 |
| YouTube | Video thumbnail 1280 × 720<br>Channel banner 2560 × 1440 |
| Print and screens | Lobby screen or slide 1920 × 1080<br>Letter flyer 2550 × 3300 |

Platforms change their sizes, and guides don't always agree. Where they differ, the app says so. Sizes were last checked on January 1, 2027.

## Templates

| Group | Templates |
| --- | --- |
| Clinics and services | Vaccine clinic, 988 Lifeline, Quit smoking, Back-to-school vaccines, RSV vaccine, STI testing, Blood pressure check, Prediabetes risk test, Colorectal cancer screening, WIC sign-up, Breastfeeding support group, Medicine take-back day |
| Alerts and emergencies | Extreme heat alert, Boil water notice, Wildfire smoke alert, Generator safety, Swim advisory, Food recall, Children in hot cars |
| Everyday prevention | Handwashing steps, Overdose response, Mosquito bites, Safe sleep for babies, Food safety steps, One number, Animal bites and rabies, Water safety, When to stay home sick, Lead and children, Radon testing |
| Carousels | Signs of a stroke, Emergency kit, How to remove a tick, Your first visit |
| Department news | Community survey, Now hiring, Client or partner quote, Page cover, Public meeting, Office closed, Public health week |

Text in [square brackets] is for your department to fill in. The templates are a starting point, not medical advice. Each one that states a health fact links to its source.

## Run it

You need [Node.js](https://nodejs.org/) 20 or later.

```sh
npm install
npm start          # http://127.0.0.1:8080/
```

The site is plain HTML, CSS and JavaScript with no framework, so it also works from any web server. To put it on GitHub Pages, turn on Pages for the `main` branch.

To use your own content, edit the templates in [`assets/js/data.js`](assets/js/data.js), put your site address in [`site.json`](site.json), replace or remove the `connect` message there, and run `npm run build`.

## Development

```sh
npm run build      # refresh generated pages after editing content
npm run validate   # sizes, layout, contrast, templates and internal links
npm test           # features, downloads and accessibility, in a real browser
npm run links      # source links
npm run assets     # refresh fonts, letter widths and icons from npm packages
```

```text
index.html             The app
assets/js/graphic.js   Sizes, layout, color, drawing, alt text and checks
assets/js/data.js      Templates and their sources
assets/js/app.js       Pages, editing and downloads
assets/js/zip.js       Puts the pictures in one file
assets/js/metrics.js   Letter widths, so layout is the same everywhere
assets/js/icons.js     Icons
assets/js/qr.js        QR codes
assets/js/motion.js    Movement between sizes and looks
scripts/guide.mjs      Guide
templates/, sizes/, guide/   Generated pages
scripts/               Build, checks and tests
site.json              Site address and last-updated date
```

`npm run validate` lays out more than 17,000 graphics, including 1,500 made-up ones with random colors and languages. It fails if words overlap, touch a picture, enter a covered area or have less than 4.5 to 1 contrast. `npm test` downloads every size and checks its dimensions and file limit, and it scans the QR codes.

## Accessibility

The target is WCAG 2.1 AA, for the app and for the words in the graphics it makes. Everything that can be done by dragging can also be done with sliders and a keyboard. Every change is tested with [axe-core](https://github.com/dequelabs/axe-core) at desktop and phone widths, in light and dark themes. Automated tests can't find every barrier, so please [report any you meet](https://github.com/jdc724/social-canvas/issues/new/choose).

A graphic is still a picture. Add the alt text when you post, and repeat dates, phone numbers and steps in the post itself.

## Privacy

Graphics and brands are saved in the browser's local storage, and photos and logos in its database. They aren't sent anywhere, don't follow you to another device, and are lost if browser data is cleared, so download a backup. Photos are saved again when you add them, which removes hidden details such as where they were taken. Fonts and code load from the same site.

## Contributing

Corrections and suggestions are welcome, especially from people who do this work. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License and credits

Code is under the [MIT License](LICENSE). Template and guide content, meaning `assets/js/data.js`, `scripts/guide.mjs` and the pages generated from them, is under [CC BY 4.0](LICENSE-CONTENT). To credit it: "Social Canvas by jdc724, CC BY 4.0", with a link to this repository. Graphics you make are yours.

Icons are from [Health Icons](https://healthicons.org/) ([license](assets/licenses/healthicons-LICENSE.txt)). QR codes use [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT). The typefaces are [Public Sans](https://public-sans.digital.gov/), [Source Serif 4](https://github.com/adobe-fonts/source-serif), [Nunito](https://github.com/googlefonts/nunito) and [Barlow Condensed](https://github.com/jpt/barlow) (SIL Open Font License). The photo of John Corbin isn't covered by either license. This is an independent project, not affiliated with or endorsed by the platforms it names or the agencies it links to.
