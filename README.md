# Vilktukas website

The new website of UAB Vilktukas in Lithuanian (`/`) and English (`/en/`). It is a set of ready-made pages: no database, no login, no cookies and no forms. Freight enquiries go by email or phone, and tyre fitting is booked in the calendar on the current WordPress site.

## The prototype

The prototype is at <https://gilosa.github.io>. Every change pushed to the `main` branch is built and published there within a few minutes. Search engines are asked not to list it. The tyre booking buttons open the real calendar, so a booking made there is a real booking.

## Before the site goes live

The first item must be done first. Without it, tyre booking stops working on the day the new site replaces the old one.

1. **Move the booking calendar.** It is part of the current WordPress site, at <https://vilktukas.lt/padangu-montavimo-rezervacija/>. Give WordPress its own address, for example `rezervacija.vilktukas.lt`, and make a test booking there. Then the booking address in the new site is changed (see "Booking address" below) and every booking button follows.
2. **Read the privacy text** at `/privatumas/` and `/en/privacy/`. Check that it is true for your company and that someone reads `info@vilktukas.lt`, the address it gives for questions.
3. **Replace the stock photos with your own.** All six photos are free stock photos, not your trucks, workshop or people, and the site says they are for illustration only. Two of them were taken outside Europe: the truck on the mountain road (Argentina) and the forklift (New York). When a photo is replaced, its credit is taken out too, and it disappears from the bottom of the page.
4. **Try the site on real phones**, one iPhone and one Android, and in Safari and Firefox on a computer. So far it has been checked only in Chrome on a computer, also at phone sizes. Try calling, emailing, booking, the menu and the LT / EN switch.
5. **Send old addresses to the new site.** People and Google may have saved pages of the old site. Whoever looks after your hosting should list the old addresses and redirect each one: the old booking page to the calendar's new address, the rest to the home page or the matching section.
6. **Keep your email working.** When the domain is pointed at the new site, the domain's email (MX) settings must stay exactly as they are. After the switch, send a test email to `info@vilktukas.lt` from another address, such as Gmail, and reply to it.

## Where to change things

Every change is made in a file, and the site is then built and uploaded again.

| What | Where |
|---|---|
| Texts, Lithuanian | `src/i18n/lt.ts` |
| Texts, English | `src/i18n/en.ts` |
| Phones, emails, people, company details | `src/data/site.ts` |
| Booking address | `BOOKING_URL`, the first line of `src/data/site.ts` |
| Photos and their credits | `src/assets/photos/` and `src/data/photos.ts` |
| Countries and cities on the map | `scripts/build-map.mjs` |
| Colours, spacing, corner radius | `src/styles/global.css` |

- **Texts:** both language files have the same entries. The build stops if one of them lacks an entry. Do not edit the EU funding notices (`eu`), as their wording is official.
- **People:** a new person also needs a job title under `team.roles` in both language files.
- **An email address or phone number** may also appear inside a text. Search both language files for the old one.

---

## For developers

### Run and build

Needs Node.js 22.23.4 or newer. The browser tests, Lighthouse and the share picture also need Google Chrome.

```sh
npm install
npm run dev         # local preview that follows your edits
npm run build       # quick tests, type check, then the finished site in dist/
npm test            # build plus all tests, about a minute
npm run lighthouse  # after a build: speed and accessibility on a simulated phone
```

Upload the contents of `dist/` to any web host. Set it to show `404.html`, with status 404, for addresses that do not exist. Serve text files compressed, and let browsers keep `/_astro/` for a year: those file names change with their content. The site expects to live at `https://vilktukas.lt`. For another address set `SITE_URL` when building, as `.github/workflows/deploy.yml` does for the prototype. At any address other than `vilktukas.lt` the pages ask search engines not to list them.

Lighthouse measures `/` and `/en/` three times each and fails if the median is under 90 for performance or 95 for accessibility. Run it alone, as a busy computer lowers the score.

### Changes that need more than one file

- **Photo:** put the file in `src/assets/photos/` (at least 1600px on the long side, under 600 KB) and update its entry in `src/data/photos.ts`. Stock photos need a `credit`; for the company's own photos delete it, and the footer leaves them out. The transport photo is cropped around the truck in `src/components/Transport.astro`, so check it at several window widths.
- **Map:** edit `SERVED_COUNTRIES` and `CITIES` in `scripts/build-map.mjs`, run `npm run map`, and update the lists in `tests/unit/map.test.ts`.
- **Share picture:** `public/og.jpg`, shown when someone shares a link, has the Lithuanian page title drawn into it. After changing `meta.title` in `src/i18n/lt.ts`, run `npm run og`.
- **Facts are also written out in the tests** on purpose, to catch accidental changes. When a phone, person or company detail changes, the failing test shows where to update it.

### How it is made

Astro builds plain HTML. `src/components/HomePage.astro` puts the sections in order for both languages. GSAP adds the animations in `src/scripts/animate.ts`. It loads after the page is shown, and only for visitors who have not asked for reduced motion. Everything is readable and every link works without JavaScript.

Tests: `tests/unit` checks the data, `tests/dist` the built pages, `tests/e2e` the site in Chrome, including links, images, keyboard use and accessibility on all five pages.
