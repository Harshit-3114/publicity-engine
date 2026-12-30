#!/usr/bin/env node
// publicity-engine CLI
//
//   node src/cli.mjs audit     [--owner NAME] [--md FILE] [--json FILE] [--no-readme]
//   node src/cli.mjs generate  [--owner NAME] [--project NAME | --top N] [--out DIR]
//   node src/cli.mjs digest    [--owner NAME] [--top N] [--md FILE]
//
// `generate` writes one folder per picked repo under the output
// directory (default: content/<ISO week>/), each holding linkedin.md,
// x-thread.md, devto.md and blurb.md, plus an index.md digest.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { fetchRepos } from './github.mjs';
import { auditRepos, auditMarkdown } from './audit.mjs';
import { linkedinPost, xThread, devtoArticle, blurb, isoWeekLabel, weeklyDigest } from './copy.mjs';

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    } else {
      args._.push(a);
    }
  }
  return args;
}

const PROFILE_REPO = 'Harshit-3114'; // owner name -> profile repo of the same name

async function loadRepos(args) {
  const owner = args.owner || 'Harshit-3114';
  const repos = await fetchRepos(owner, { checkReadme: !args['no-readme'] });
  return { owner, repos };
}

async function cmdAudit(args) {
  const { repos } = await loadRepos(args);
  const results = auditRepos(repos);

  if (args.json) {
    await writeFile(String(args.json), JSON.stringify(results.map(({ repo, ...r }) => ({ ...r, url: repo.url })), null, 2), 'utf8');
    console.log(`wrote ${args.json}`);
  }

  const md = auditMarkdown(results);
  if (args.md) {
    await writeFile(String(args.md), md, 'utf8');
    console.log(`wrote ${args.md}`);
  } else {
    console.log(md);
  }

  for (const r of results) {
    console.log(`${r.name.padEnd(40)} ${String(r.score).padStart(3)}/100 ${r.grade}  gaps=${r.gaps.length}`);
  }
}

async function cmdGenerate(args) {
  const { owner, repos } = await loadRepos(args);

  let picks;
  if (args.project) {
    const p = repos.find((r) => r.name.toLowerCase() === String(args.project).toLowerCase());
    if (!p) throw new Error(`repo not found for owner ${owner}: ${args.project}`);
    picks = [p];
  } else if (args.top) {
    const { picks: top } = weeklyDigest(repos, {
      exclude: new Set([PROFILE_REPO, 'publicity-engine']),
      limit: Number(args.top) || 3,
    });
    picks = top;
  } else {
    picks = [repos[0]];
  }

  const outDir = String(args.out || join('content', isoWeekLabel()));
  await mkdir(outDir, { recursive: true });

  const index = [
    `# Publicity pack — ${isoWeekLabel()}`,
    '',
    'Review, personalise and post. Nothing has been posted anywhere automatically.',
    '',
    ...picks.flatMap((repo, i) => {
      const slug = repo.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return [
        `## ${i + 1}. ${repo.name} — [${slug}/](./${slug}/)`,
        '',
        `- Repo: ${repo.url}`,
        ...(repo.homepage ? [`- Demo: ${repo.homepage}`] : []),
        '',
        '### LinkedIn draft',
        '',
        '```text',
        linkedinPost(repo, { variant: i }),
        '```',
        '',
        '### X thread draft',
        '',
        ...xThread(repo, { variant: i }).map((t, j) => `${j + 1}/${xThread(repo, { variant: i }).length} ${t.replace(/\n/g, ' ')}`),
        '',
      ];
    }),
    'Full drafts (including the Dev.to article) are in each project folder.',
    '',
  ].join('\n');

  await writeFile(join(outDir, 'index.md'), index, 'utf8');

  for (const [i, repo] of picks.entries()) {
    const slug = repo.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const dir = join(outDir, slug);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'linkedin.md'), `${linkedinPost(repo, { variant: i })}\n`, 'utf8');
    await writeFile(
      join(dir, 'x-thread.md'),
      xThread(repo, { variant: i }).map((t, j) => `Tweet ${j + 1}:\n\n${t}\n`).join('\n'),
      'utf8',
    );
    await writeFile(join(dir, 'devto.md'), devtoArticle(repo), 'utf8');
    await writeFile(join(dir, 'blurb.md'), `${blurb(repo)}\n`, 'utf8');
    console.log(`drafted ${repo.name} -> ${dir}`);
  }

  console.log(`pack written to ${outDir}`);
}

async function cmdDigest(args) {
  const { repos } = await loadRepos(args);
  const { markdown, picks } = weeklyDigest(repos, {
    exclude: new Set([PROFILE_REPO, 'publicity-engine']),
    limit: Number(args.top) || 3,
  });
  if (args.md) {
    await writeFile(String(args.md), markdown, 'utf8');
    console.log(`wrote ${args.md}`);
  } else {
    console.log(markdown);
  }
  console.log(`picks: ${picks.map((p) => p.name).join(', ')}`);
}

const COMMANDS = { audit: cmdAudit, generate: cmdGenerate, digest: cmdDigest };

const command = process.argv[2];
if (!COMMANDS[command]) {
  console.error('usage: node src/cli.mjs <audit|generate|digest> [options]');
  process.exit(command ? 1 : 0);
}

COMMANDS[command](parseArgs(process.argv.slice(3))).catch((err) => {
  console.error(`publicity-engine: ${err.message}`);
  process.exit(1);
});
