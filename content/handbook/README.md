# Handbook content

One folder per category, one JSON file per topic. The file and folder names become the URLs:
`content/handbook/cycle-phases/build-phase.json` → `/cycle-handbook/cycle-phases/build-phase/`.

After editing, run `node tools/build-handbook.mjs` and commit the content and the generated files together.

## Fields (entries and `_category.json`)

| Field | Notes |
| --- | --- |
| `status` | `draft` or `published`. Drafts get `noindex` and stay out of the hub, JSON-LD, sitemap and llms.txt. An entry is only live if its category is published too. |
| `order` | Sort order (optional). |
| `title` | Page title and H1. |
| `definition` | 40–60 words, answer first. Also the meta description and DefinedTerm description. The build warns outside 40–60. |
| `author` | Optional. Without it the publisher (CYCLE OF NOW) is the author. |
| `reviewed` | `YYYY-MM-DD`, shown as "Last reviewed". Required for published entries. |
| `takeaways` | List of short sentences. |
| `sections` | `[{ "heading": "Question-style heading?", "body": ["paragraph", "<ul><li>HTML</li></ul>"] }]` |
| `faq` | `[{ "question": "…?", "answer": "…" }]`. Becomes FAQPage JSON-LD. |
| `related` | `["category/topic", …]`. Without it, sibling entries are shown. |
| `cta` | Optional `{ "label", "url" }`. Defaults to the waiting list. |

Site-wide settings (domain, hub title and description) are in `content/site.json`.
