#!/usr/bin/env node
/*
 * Builds the GEO handbook from content/handbook/ into static HTML.
 *
 *   node tools/build-handbook.mjs
 *
 * Writes:  <hub slug>/index.html, <hub>/<category>/index.html, <hub>/<category>/<topic>/index.html,
 *          sitemap.xml, robots.txt, llms.txt
 * No dependencies. The output is committed, so hosting needs no build step.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { versionAssets } from './version-assets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = path.join(ROOT, 'content');
const site = readJson(path.join(CONTENT, 'site.json'));
const hb = site.handbook;
const SITE_URL = site.url.replace(/\/$/, '');
const HUB_PATH = `/${hb.slug}/`;
const OUT = path.join(ROOT, hb.slug);

/* ---------- helpers ---------- */

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${path.relative(ROOT, file)}: ${e.message}`);
  }
}
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const strip = (s = '') => String(s).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const abs = (p) => SITE_URL + p;
const wordCount = (s) => strip(s).split(' ').filter(Boolean).length;
// body paragraphs: plain strings become <p>; strings starting with "<" are used as HTML
const html = (blocks = []) => [].concat(blocks).map((b) => (b.trim().startsWith('<') ? b : `<p>${b}</p>`)).join('\n');
const fmtDate = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const today = new Date().toISOString().slice(0, 10);

const warnings = [];
function check(item) {
  const where = item.file;
  if (!item.title) warnings.push(`${where}: missing title`);
  if (!item.definition) warnings.push(`${where}: missing definition`);
  else {
    const n = wordCount(item.definition);
    if (n < 40 || n > 60) warnings.push(`${where}: definition is ${n} words (aim for 40–60)`);
  }
  if (item.status === 'published' && !item.reviewed) warnings.push(`${where}: published without a "reviewed" date`);
}

/* ---------- load content ---------- */

const hbDir = path.join(CONTENT, 'handbook');
const categories = fs.readdirSync(hbDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => {
    const dir = path.join(hbDir, d.name);
    const cat = { ...readJson(path.join(dir, '_category.json')), slug: d.name, file: `content/handbook/${d.name}/_category.json` };
    cat.path = `${HUB_PATH}${cat.slug}/`;
    cat.entries = fs.readdirSync(dir)
      .filter((f) => f.endsWith('.json') && f !== '_category.json')
      .map((f) => {
        const e = { ...readJson(path.join(dir, f)), slug: f.replace(/\.json$/, ''), file: `content/handbook/${d.name}/${f}` };
        e.key = `${cat.slug}/${e.slug}`;
        e.path = `${cat.path}${e.slug}/`;
        e.category = cat;
        return e;
      })
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.title.localeCompare(b.title));
    return cat;
  })
  .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.title.localeCompare(b.title));

const isLive = (item) => item.status === 'published' && (!item.category || item.category.status === 'published');
const allEntries = categories.flatMap((c) => c.entries);
const byKey = Object.fromEntries(allEntries.map((e) => [e.key, e]));
[...categories, ...allEntries].forEach(check);

/* ---------- schema ---------- */

const ORG = { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: site.name, url: `${SITE_URL}/`, sameAs: site.sameAs || [] };

function breadcrumbSchema(crumbs, url) {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${url}#breadcrumb`,
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.title, item: abs(c.path) })),
  };
}

function entrySchema(item, crumbs) {
  const url = abs(item.path);
  const graph = [
    {
      '@type': 'Article',
      '@id': `${url}#article`,
      headline: item.title,
      description: strip(item.definition),
      url,
      inLanguage: 'en',
      dateModified: item.reviewed || today,
      ...(item.published ? { datePublished: item.published } : {}),
      author: item.author ? { '@type': 'Person', name: item.author } : { '@id': ORG['@id'] },
      publisher: { '@id': ORG['@id'] },
      about: { '@id': `${url}#term` },
      isPartOf: { '@id': `${abs(HUB_PATH)}#termset` },
    },
    {
      '@type': 'DefinedTerm',
      '@id': `${url}#term`,
      name: item.title,
      description: strip(item.definition),
      url,
      inDefinedTermSet: { '@id': `${abs(HUB_PATH)}#termset` },
    },
  ];
  if (item.faq?.length) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      mainEntity: item.faq.map((q) => ({ '@type': 'Question', name: strip(q.question), acceptedAnswer: { '@type': 'Answer', text: strip(q.answer) } })),
    });
  }
  graph.push(breadcrumbSchema(crumbs, url), ORG);
  return graph;
}

function hubSchema(liveItems, crumbs) {
  const url = abs(HUB_PATH);
  return [
    {
      '@type': 'DefinedTermSet',
      '@id': `${url}#termset`,
      name: hb.title,
      description: strip(hb.description),
      url,
      inLanguage: 'en',
      publisher: { '@id': ORG['@id'] },
      hasDefinedTerm: liveItems.map((t) => ({ '@type': 'DefinedTerm', '@id': `${abs(t.path)}#term`, name: t.title, url: abs(t.path) })),
    },
    breadcrumbSchema(crumbs, url),
    ORG,
  ];
}

/* ---------- templates ---------- */

function layout({ title, description, pathName, noindex, schema, body }) {
  const json = schema ? JSON.stringify({ '@context': 'https://schema.org', '@graph': schema }, null, 2).replace(/</g, '\\u003c') : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(strip(description))}">
  <link rel="canonical" href="${abs(pathName)}">
  ${noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index, follow">'}
  <meta property="og:type" content="article">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(strip(description))}">
  <meta property="og:url" content="${abs(pathName)}">
  <meta name="theme-color" content="#33152D">
  <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/css/style.css">
  <link rel="stylesheet" href="/assets/css/prose.css">
${json ? `  <script type="application/ld+json">\n${json}\n  </script>\n` : ''}</head>
<body>
  <main class="page">
    <header class="page__header">
      <a class="page__home" href="/">CYCLE OF NOW</a>
      <a href="${HUB_PATH}">${esc(hb.title)}</a>
    </header>
${body}
    <footer class="page__footer">
      <a href="/">Back to CYCLE OF NOW</a>
      <a href="/privacy.html">Privacy</a>
      <a href="https://www.instagram.com/thecycleofnow/" target="_blank" rel="noopener noreferrer">Instagram</a>
    </footer>
  </main>
</body>
</html>
`;
}

function crumbsNav(crumbs) {
  return `<nav aria-label="Breadcrumb"><ol class="crumbs">${crumbs
    .map((c, i) => (i === crumbs.length - 1 ? `<li><span aria-current="page">${esc(c.title)}</span></li>` : `<li><a href="${c.path}">${esc(c.title)}</a></li>`))
    .join('')}</ol></nav>`;
}

const linkList = (items) => `<ul class="links">${items.map((t) => `<li><a href="${t.path}">${esc(t.title)}</a></li>`).join('')}</ul>`;

function entryPage(item, { topics = [], siblings = [] } = {}) {
  const live = isLive(item);
  const crumbs = [{ title: 'Home', path: '/' }, { title: hb.title, path: HUB_PATH }];
  if (item.category) crumbs.push({ title: item.category.title, path: item.category.path });
  crumbs.push({ title: item.title, path: item.path });

  const related = (item.related || []).map((k) => byKey[k]).filter(Boolean).filter(isLive);
  const more = related.length ? related : siblings.filter((s) => s !== item && isLive(s));
  const cta = item.cta || hb.cta;
  const reviewed = item.reviewed || today;

  const body = `    <article class="prose">
      ${crumbsNav(crumbs)}
      ${live ? '' : '<p class="draft-note">Draft: not indexed and not listed in the handbook yet.</p>'}
      <h1>${esc(item.title)}</h1>
      <p class="meta">${item.author ? `By ${esc(item.author)} · ` : ''}Last reviewed <time datetime="${reviewed}">${fmtDate(reviewed)}</time></p>
      <p class="lead">${item.definition || ''}</p>
${item.takeaways?.length ? `      <section class="box" aria-labelledby="takeaways">
        <h2 id="takeaways" class="box__label">Key takeaways</h2>
        <ul>${item.takeaways.map((t) => `<li>${t}</li>`).join('')}</ul>
      </section>\n` : ''}${(item.sections || []).map((s) => `      <h2>${esc(s.heading)}</h2>\n      ${html(s.body)}\n`).join('')}${topics.length ? `      <section aria-labelledby="topics">
        <h2 id="topics">Topics in ${esc(item.title)}</h2>
        ${linkList(topics)}
      </section>\n` : ''}${item.faq?.length ? `      <section class="faq" aria-labelledby="faq">
        <h2 id="faq">Frequently asked questions</h2>
${item.faq.map((q) => `        <details><summary><h3>${esc(q.question)}</h3></summary><div>${html(q.answer)}</div></details>`).join('\n')}
      </section>\n` : ''}${more.length ? `      <section aria-labelledby="related">
        <h2 id="related">Related entries</h2>
        ${linkList(more)}
      </section>\n` : ''}      <aside>
        <a class="cta" href="${esc(cta.url)}">${esc(cta.label)} <span aria-hidden="true">→</span></a>
      </aside>
    </article>`;

  return layout({
    title: `${item.title} — ${hb.title} | ${site.name}`,
    description: item.definition,
    pathName: item.path,
    noindex: !live,
    schema: live ? entrySchema(item, crumbs) : null,
    body,
  });
}

function hubPage(liveCats) {
  const crumbs = [{ title: 'Home', path: '/' }, { title: hb.title, path: HUB_PATH }];
  const liveItems = liveCats.flatMap((c) => [c, ...c.entries.filter(isLive)]);
  const body = `    <article class="prose">
      ${crumbsNav(crumbs)}
      <h1>${esc(hb.title)}</h1>
      <p class="lead">${hb.description}</p>
${liveCats.length ? liveCats.map((c) => `      <section aria-labelledby="cat-${c.slug}">
        <h2 id="cat-${c.slug}"><a href="${c.path}">${esc(c.title)}</a></h2>
        <p>${c.definition}</p>
        ${c.entries.filter(isLive).length ? linkList(c.entries.filter(isLive)) : ''}
      </section>`).join('\n') : '      <p>The first entries are being written. Join the waiting list to hear when they are out.</p>'}
      <aside>
        <a class="cta" href="${esc(hb.cta.url)}">${esc(hb.cta.label)} <span aria-hidden="true">→</span></a>
      </aside>
    </article>`;
  return layout({
    title: `${hb.title} | ${site.name}`,
    description: hb.description,
    pathName: HUB_PATH,
    noindex: !liveCats.length,
    schema: liveCats.length ? hubSchema(liveItems, crumbs) : null,
    body,
  });
}

/* ---------- write ---------- */

function write(rel, content) {
  const file = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

fs.rmSync(OUT, { recursive: true, force: true });

const liveCats = categories.filter(isLive);
write(`${hb.slug}/index.html`, hubPage(liveCats));
for (const cat of categories) {
  write(`${hb.slug}/${cat.slug}/index.html`, entryPage(cat, { topics: cat.entries.filter(isLive), siblings: liveCats }));
  for (const e of cat.entries) write(`${hb.slug}/${cat.slug}/${e.slug}/index.html`, entryPage(e, { siblings: cat.entries }));
}

// sitemap, robots, llms.txt
const liveItems = liveCats.flatMap((c) => [c, ...c.entries.filter(isLive)]);
const urls = [{ path: '/', lastmod: today }];
if (liveCats.length) urls.push({ path: HUB_PATH, lastmod: today });
liveItems.forEach((t) => urls.push({ path: t.path, lastmod: t.reviewed || today }));
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${abs(u.path)}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${abs('/sitemap.xml')}\n`);
write('llms.txt', `# ${site.name}

> ${strip(site.description)}

- [Join the waiting list](${abs('/#waitlist')})
- [Instagram](https://www.instagram.com/thecycleofnow/)
${liveCats.length ? `
## ${hb.title}

${liveItems.map((t) => `- [${t.title}](${abs(t.path)}): ${strip(t.definition)}`).join('\n')}
` : ''}`);

versionAssets();

const drafts = [...categories, ...allEntries].filter((i) => !isLive(i)).length;
console.log(`Built ${categories.length + allEntries.length + 1} pages (${liveItems.length} live, ${drafts} draft) into /${hb.slug}/`);
if (SITE_URL.includes('example.com')) warnings.unshift('content/site.json: "url" is still the placeholder');
warnings.forEach((w) => console.warn(`warning: ${w}`));
