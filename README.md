# CYCLE OF NOW

Coming-soon landing page for CYCLE OF NOW: plain HTML, CSS and vanilla JS. No framework, no build step for the page itself.

## Run locally

```sh
php -S 127.0.0.1:8000
# open http://127.0.0.1:8000  (the form needs PHP; python3 -m http.server works for the rest)
```

## Layout

```
index.html                 landing page
privacy.html               privacy policy (placeholder)
assets/css/style.css       all styles (tokens at the top)
api/subscribe.php          sign-up endpoint: Attio (and Brevo once set up)
.env.example               settings for the endpoint (real .env lives outside public_html)
assets/js/cycle.js         shader background, phase bar, logo rotation, accent colour
assets/js/waitlist.js      waiting-list form states; submit goes through one adapter
assets/fonts/              licensed web fonts (WOFF2 + WOFF): Marguerite Grotesk Regular/Medium, HAL Timezone Regular
cycle-handbook/            GEO handbook (generated, see below)
content/handbook/          handbook content (JSON, edited by hand)
tools/build-handbook.mjs   writes cycle-handbook/ and sitemap.xml from content/
tools/version-assets.mjs   adds ?v=<hash> to /assets/ links (CDN cache busting)
```

## Hosting and waiting list

Hostinger pulls `main` from GitHub and puts it live automatically. `.htaccess` hides repo-only files.

**After changing anything in `assets/`, run `node tools/version-assets.mjs`** (the handbook build runs it
too). It adds a content hash to every `/assets/` link (`style.css?v=1a2b3c4d`). Hostinger's CDN keeps
old copies of files whose URL doesn't change, so without a new hash visitors can get stale CSS/JS.

`api/subscribe.php` reads its settings from `.env` (see `.env.example`). On Hostinger the file goes one
level **above** `public_html` (e.g. `~/domains/<domain>/.env`), so it is never deployed or served.
Errors (with the service's own code and message, email addresses masked) go to `waitlist-errors.log` next to `waitlist.csv`, and to the PHP error log.

If no service is configured yet, or the main one fails, sign-ups are appended to `waitlist.csv` next to
`.env` (outside `public_html`, never served; duplicates skipped). Import it into Attio once with
**People → Import**, then delete or empty it. Locally, run
`php -S 127.0.0.1:8000` with a `.env` in the project root.

## Handbook

The handbook is a knowledge hub for search and answer engines (LLMs). Each entry is a JSON file in
`content/handbook/<category>/<topic>.json`; each category has a `_category.json`. See
`content/handbook/README.md` for the fields.

```sh
node tools/build-handbook.mjs
```

The generated HTML is committed, so hosting needs no build step. Entries with `"status": "draft"` are
built with `noindex` and left out of the hub, the JSON-LD and the sitemap.

## Open points

- Brevo is not set up yet; the endpoint skips it until `BREVO_API_KEY` is set.
- Fonts: licensed web fonts (Marguerite Grotesk by Charlotte Rohde, HAL Timezone by HAL Typefaces). The
  web licences cover WOFF/WOFF2 only and are per domain; keep this repo private and the fonts out of
  public places.
- Site URL in `content/site.json` is a placeholder until the domain is set.
- Privacy policy text.
