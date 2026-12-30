# publicity-engine

[![CI](https://github.com/Harshit-3114/publicity-engine/actions/workflows/publicity.yml/badge.svg)](https://github.com/Harshit-3114/publicity-engine/actions/workflows/publicity.yml/badge.svg)

A weekly automation that turns real GitHub repo data into publicity: it audits every repo for the signals that get discovered (description, topics, demo link, CI, license, recent activity), and drafts ready-to-post content — LinkedIn, X thread, Dev.to article, one-line blurb — for the most recently active projects.

Nothing is invented. Every draft is built only from what the GitHub API returned (name, description, topics, language, homepage, URL). Nothing is posted automatically, and there are no engagement bots, follow trains or fake stars — automation does the paperwork, a human does the talking.

## How the weekly flow works

1. **Mondays 03:00 UTC** the `Publicity` workflow runs.
2. Gate 1 (also on every push): the test suite, then an audit of all repos → `AUDIT.md` is committed back with fresh scores. Worst first — that is the fix list.
3. Gate 2 (scheduled / manual only): a content pack is generated for the 3 most recently pushed repos under `content/<ISO week>/<repo>/` and committed. One comment lands on the open "Weekly publicity pack" issue so the inbox stays quiet.
4. You spend ~10 minutes: open the pack, personalise the `<!-- EDIT: ... -->` notes in the Dev.to draft, add a screenshot, post the LinkedIn/X drafts wherever you like.

Run it any time by hand from the Actions tab (**Publicity → Run workflow**) or locally:

```bash
npm test                      # 18 unit tests, no network
npm run audit                 # scores + gaps for every repo (prints + writes AUDIT.md with --md)
node src/cli.mjs generate --top 3        # this week's pack into content/<week>/
node src/cli.mjs generate --project ARGUS  # one repo, on demand
node src/cli.mjs digest                  # markdown digest of the top picks
```

## Setup

- **No secrets needed.** GitHub Actions injects `GITHUB_TOKEN`, which is enough to read public repos and commit drafts back to this repo.
- Locally, export `GH_TOKEN` or `GITHUB_TOKEN` to raise the API limit (unauthenticated works too, at 60 requests/hour). On this machine: `$env:GH_TOKEN = (gh auth token)`.
- Node 20+. Zero dependencies — nothing to `npm install`.

The engine is owner-parameterised (`--owner NAME`), so it can be pointed at any account.

## The audit

Each repo scores /100:

| Signal | Points | Full marks at |
|---|---:|---|
| Description | 20 | present and ≥ 50 characters |
| Topics | 20 | 5+ topics (scaled linearly) |
| Homepage / live demo | 15 | set |
| CI workflow | 15 | ≥ 1 workflow |
| License | 10 | detected |
| Recent activity | 10 | pushed within 90 days |
| README | 10 | present |

Grades: A ≥ 85, B ≥ 70, C ≥ 50, D below. Every missing point becomes one actionable line in the report — e.g. "Only 2 topic(s) — GitHub search and topic pages surface repos at 5+".

## What it deliberately does not do

- **No auto-posting to social networks.** LinkedIn/X posting needs your own OAuth apps and tokens, and unscheduled automated posts read as spam. Drafts + a human click keep it honest and effective.
- **No fabricated metrics.** If a repo has 0 stars, the drafts never mention stars.
- **No mass topic stuffing.** The audit recommends 5+ accurate topics; it never invents irrelevant ones.

## Manual checklist (the parts APIs cannot do)

These take minutes in the GitHub web UI and move discovery more than any post:

1. **Social preview image** on your top 5 repos (repo → Settings → Social preview). This is the image shown when the link is pasted anywhere.
2. **Homepage URL** on repos with a live demo (repo → About gear icon).
3. **Pinned repos** on the profile: pin the 6 you most want found.

## Files

```
src/github.mjs   GitHub API client (repos, topics, workflows, README check)
src/audit.mjs    Publicity scoring + AUDIT.md rendering
src/copy.mjs     LinkedIn / X / Dev.to / blurb generators + ISO week + digest
src/cli.mjs      audit | generate | digest commands
test/            Unit tests over fixtures (no network)
content/         Generated weekly packs (bot-committed drafts)
AUDIT.md         Latest publicity scores (bot-refreshed)
.github/workflows/publicity.yml   Weekly audit + content pack automation
```

## License

MIT — see [LICENSE](LICENSE).
