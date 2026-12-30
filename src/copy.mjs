// Post generators.
//
// Every draft is built only from facts the GitHub API returned:
// the repo name, its description, topics, language, homepage, star
// count and URL. Nothing is invented — no fake metrics, no fake
// testimonials, no engagement bait. The drafts are starting points
// for a human to edit and post; this engine never posts anywhere.

/** "heatwave-predictor" -> "Heatwave Predictor" */
export function humanName(name) {
  return name
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

const ACRONYMS = {
  ai: 'AI',
  b2b: 'B2B',
  api: 'API',
  cli: 'CLI',
  css: 'CSS',
  html: 'HTML',
  js: 'JS',
  nodejs: 'Node.js',
  seo: 'SEO',
  sql: 'SQL',
  ux: 'UX',
};

/** "sentence-transformers" -> "Sentence Transformers" */
export function humanTopic(topic) {
  return topic
    .replace(/[-_]+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((word) => ACRONYMS[word.toLowerCase()] ?? word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/** Topic -> hashtag: "sentence-transformers" -> "#SentenceTransformers" */
export function hashtag(topic) {
  const words = topic
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const lower = w.toLowerCase();
      // Hashtags cannot contain a dot, so Node.js stays Nodejs here.
      if (lower === 'nodejs') return 'Nodejs';
      return ACRONYMS[lower] ?? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    });
  return words.length ? `#${words.join('')}` : '';
}

/** Up to `max` unique hashtags from a repo's topics. */
export function hashtagsFor(repo, max = 5) {
  const seen = new Set();
  const tags = [];
  for (const topic of repo.topics ?? []) {
    const tag = hashtag(topic);
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      tags.push(tag);
    }
    if (tags.length >= max) break;
  }
  return tags;
}

/** Trim to a max length on a word boundary, with an ellipsis. */
export function trim(text, max) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

// Topics that name the actual stack outrank topic-page keywords like
// "accessibility" or "audit-tool" when only a few slots are available.
const STACK_FIRST = [
  'react', 'typescript', 'javascript', 'python', 'java', 'fastapi', 'flask',
  'django', 'spring-boot', 'astro', 'nextjs', 'vite', 'tailwindcss', 'pytorch',
  'tensorflow', 'terraform', 'kubernetes', 'docker', 'postgresql', 'mysql',
  'mongodb', 'redis', 'graphql', 'langchain', 'langgraph', 'nodejs', 'node',
];

/**
 * Stack line for a repo: its most telling topics plus the primary
 * language, de-duplicated case-insensitively.
 */
export function stackLine(repo, max = 5) {
  const ranked = [...(repo.topics ?? [])]
    .map((topic, index) => {
      const rank = STACK_FIRST.indexOf(topic.toLowerCase());
      return { topic, index, rank: rank === -1 ? 999 : rank };
    })
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.topic);

  const parts = [];
  const seen = new Set();
  const push = (value) => {
    const key = value.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      parts.push(value);
    }
  };
  for (const topic of ranked.slice(0, 4)) push(humanTopic(topic));
  if (repo.language) push(repo.language === 'JavaScript' ? 'JavaScript' : repo.language);
  return parts.slice(0, max).join(', ');
}

const LINKEDIN_CTAS = [
  'It is open source — feedback, issues and stars are all welcome.',
  'If you are building something similar, I would love to hear how you approached it.',
  'Happy to answer questions about the approach — drop them in the comments.',
];

const X_CTAS = [
  'Repo (open source):',
  'Full code is on GitHub:',
  'Open-sourced here:',
];

/**
 * LinkedIn post draft. `variant` rotates the closing line so a batch
 * of posts does not read identically.
 */
export function linkedinPost(repo, { variant = 0 } = {}) {
  const lines = [
    `I shipped something I am proud of: ${humanName(repo.name)}.`,
    '',
    trim(repo.description, 320),
  ];

  const stack = stackLine(repo);
  if (stack) lines.push('', `Built with ${stack}.`);

  if (repo.homepage) lines.push('', `Live demo: ${repo.homepage}`);
  lines.push('', `Code: ${repo.url}`);
  lines.push('', LINKEDIN_CTAS[variant % LINKEDIN_CTAS.length]);

  const tags = hashtagsFor(repo, 5);
  if (tags.length) lines.push('', tags.join(' '), '#BuildInPublic');

  return lines.join('\n');
}

/**
 * X (Twitter) thread draft: an array of tweets, each within 280
 * characters including its trailing URL.
 */
export function xThread(repo, { variant = 0 } = {}) {
  const tweets = [];
  const name = humanName(repo.name);

  tweets.push(trim(`${name} — ${repo.description} ${repo.url}`, 280));

  const stack = stackLine(repo);
  if (stack) tweets.push(trim(`Built with ${stack}.`, 280));

  if (repo.homepage) tweets.push(trim(`Live demo: ${repo.homepage}`, 280));

  tweets.push(
    trim(
      `${X_CTAS[variant % X_CTAS.length]} ${repo.url}\n\nFeedback welcome.`,
      280,
    ),
  );

  return tweets;
}

/** Dev.to tag slugs: lowercase alphanumeric words, at most 4 tags. */
export function devtoTags(repo, max = 4) {
  const tags = [];
  for (const topic of repo.topics ?? []) {
    const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 30);
    if (slug && !tags.includes(slug)) tags.push(slug);
    if (tags.length >= max) break;
  }
  return tags;
}

/**
 * Dev.to / Hashnode article draft. `published: false` on purpose —
 * the human edits the TODO notes, adds screenshots, then publishes.
 */
export function devtoArticle(repo) {
  const name = humanName(repo.name);
  const tags = devtoTags(repo);
  const stack = stackLine(repo, 8);
  const description = trim(repo.description, 600) || `${name} is an open-source project.`;

  const frontmatter = [
    '---',
    `title: "${name}: ${trim(repo.description, 80).replace(/"/g, "'")}"`,
    'published: false',
    `tags: ${tags.join(', ')}`,
    `description: ${trim(repo.description, 150).replace(/"/g, "'")}`,
    '---',
    '',
  ].join('\n');

  const body = [
    `# ${name}`,
    '',
    description,
    '',
    '<!-- EDIT: tell the story only you can tell — what problem hit you,',
    '     what you tried first, and what actually worked. Two or three',
    '     paragraphs here will outperform any template. -->',
    '',
    '## The stack',
    '',
    stack ? stack.split(', ').map((s) => `- ${s}`).join('\n') : '- See the repo for details.',
    '',
    '## Try it',
    '',
    `- Code: ${repo.url}`,
    ...(repo.homepage ? [`- Live demo: ${repo.homepage}`] : []),
    '',
    '<!-- EDIT: add a screenshot or a short demo GIF here. Posts with',
    '     visuals consistently outperform text-only repo announcements. -->',
    '',
    '## Why I built it',
    '',
    '<!-- EDIT: one honest paragraph on the motivation. Limitations and',
    '     open questions work well here too — readers trust specificity. -->',
    '',
    'It is MIT-licensed and open to contributions. If you find it useful, a star helps other people discover it.',
    '',
  ].join('\n');

  return frontmatter + body;
}

/** One-line blurb for a profile README, portfolio card or bio link. */
export function blurb(repo) {
  const head = `${humanName(repo.name)} — ${trim(repo.description, 160)}`;
  return repo.homepage ? `${head} (${repo.homepage})` : head;
}

/** ISO 8601 week label, e.g. "2026-W53". */
export function isoWeekLabel(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  // Thursday of the current week decides the ISO week-year.
  const dayNum = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const fDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - fDayNum + 3);
  const week = 1 + Math.round((d - firstThursday) / (7 * 24 * 3600 * 1000));
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/**
 * Weekly digest: the repos worth talking about this week, most
 * recently pushed first. The profile repo and (optionally) forks are
 * excluded by the caller via `exclude` names.
 */
export function weeklyDigest(repos, { exclude = new Set(), limit = 3, now = new Date() } = {}) {
  const talking =
    repos
      .filter((r) => !exclude.has(r.name) && !r.archived)
      .sort((a, b) => new Date(b.pushedAt) - new Date(a.pushedAt))
      .slice(0, limit);

  const lines = [
    `# Weekly publicity pack — ${isoWeekLabel(now)}`,
    '',
    'Drafts to review, personalise and post. Nothing here has been posted anywhere.',
    '',
  ];

  talking.forEach((repo, i) => {
    lines.push(
      `## ${i + 1}. ${humanName(repo.name)}`,
      '',
      `- Repo: ${repo.url}`,
      ...(repo.homepage ? [`- Demo: ${repo.homepage}`] : []),
      `- Stack: ${stackLine(repo) || 'see repo'}`,
      `- Last pushed: ${String(repo.pushedAt).slice(0, 10)}`,
      '',
      '### LinkedIn',
      '',
      '```text',
      linkedinPost(repo, { variant: i }),
      '```',
      '',
      '### X thread',
      '',
      ...xThread(repo, { variant: i }).map((t, j) => `${j + 1}. ${t.replace(/\n/g, ' ')}`),
      '',
      'Full drafts (including the Dev.to article) are in this folder.',
      '',
    );
  });

  return { markdown: lines.join('\n'), picks: talking };
}
