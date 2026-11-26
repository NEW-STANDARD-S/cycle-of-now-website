# CYCLE OF NOW

Coming-soon landing page for CYCLE OF NOW: plain HTML, CSS and vanilla JS. No framework, no build step for the page itself.

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Layout

```
index.html                 landing page
privacy.html               privacy policy (placeholder)
assets/css/style.css       all styles (tokens at the top)
assets/js/cycle.js         shader background, phase bar, logo rotation, UI Color switch
assets/js/waitlist.js      waiting-list form states; submit goes through one adapter
assets/fonts/              Marguerite (regular, medium), HAL Timezone
cycle-handbook/            GEO handbook (generated, see below)
content/handbook/          handbook content (JSON, edited by hand)
tools/build-handbook.mjs   writes cycle-handbook/ and sitemap.xml from content/
```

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

- Waiting list: Attio + Brevo. Needs a small server-side endpoint (API keys can't live in the page),
  so it waits for the hosting decision. The form currently uses a demo adapter in `assets/js/waitlist.js`.
- Webfont licences for Marguerite and HAL Timezone: check before going public.
- Site URL in `content/site.json` is a placeholder until the domain is set.
- Privacy policy text.
