# CYCLE OF NOW

A new Static site, started from scratch in atelier on 2026-11-26.
The folder is empty on purpose: set the project up from the brief.

## Brief

Purpose: a coming-soon landing page for CYCLE OF NOW, an app and a store that help people understand their cycle and plan life around how they actually feel. Main goal: collect sign-ups for the waiting list.

Source: the Claude artifact draft in ~/Downloads/CYCLE OF NOW — Coming soon (landing page draft) (Copy)/. It is a built React/Vite bundle (index.html, assets/, fonts/). Rebuild it as plain HTML, CSS and a little vanilla JS that looks and behaves the same. No React.

Page: a single screen with the CYCLE OF NOW wordmark, a short intro line, a waiting-list email form (states: idle, joining, error, success) and an Instagram link (instagram.com/thecycleofnow).

Language: English.

Look and feel: as in the draft: deep aubergine (#33152D) with off-white text, fonts Marguerite (regular, medium) and HAL Timezone, a soft rise-in animation.

Open points: choose the email service for the waiting list (e.g. Brevo, Mailchimp, Netlify Forms). Check the webfont licence for Marguerite and HAL Timezone before going public.

Later: keep the markup simple so the page can move to Kirby when the full site starts. No CMS for now.

## How to work here

- Before creating files, propose the setup (framework version, folder layout, styling, content
  source) and a short plan, and wait for a go.
- Use the stack's current stable version and its official starter where there is one.
- Commit in small steps with Conventional Commits (`feat:`, `fix:`, `chore:` …).
- No secrets in the repo: they go in `.env` (git-ignored); keep a `.env.example`.
- Hosting and deploys aren't set up yet. Ask before adding any.

## Pull requests

Three people work on this repo, each with their own Claude: Marco (`@marcotiberio`), Max (`@mxmlnmrchr`) and Louis (`@louisnewstandards`). Marco reviews and approves every PR.

- Never commit or push to `main`. Start every change on a new branch from an up-to-date `main` (`feat/…`, `fix/…`, `chore/…`).
- Open a pull request, fill in `.github/pull_request_template.md` and request a review from `@marcotiberio` (`gh pr create --reviewer marcotiberio`).
- Never merge a pull request, never approve one, and never enable auto-merge. Marco merges.
- Never change the repository's rulesets, branch settings, collaborators or `.github/CODEOWNERS`.
- After review comments, push new commits to the same branch; don't force-push over a branch someone else has reviewed.
- This repo is public: nothing private goes in commits, PRs or comments (secrets, client data, sign-up emails).
