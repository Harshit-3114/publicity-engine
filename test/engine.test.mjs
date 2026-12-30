import test from 'node:test';
import assert from 'node:assert/strict';

import { auditRepo, auditRepos, grade } from '../src/audit.mjs';
import {
  humanName,
  hashtag,
  hashtagsFor,
  trim,
  stackLine,
  linkedinPost,
  xThread,
  devtoArticle,
  blurb,
  isoWeekLabel,
  weeklyDigest,
} from '../src/copy.mjs';

const NOW = new Date('2026-12-30T00:00:00Z');

const GOOD = {
  name: 'heatwave-predictor',
  url: 'https://github.com/Harshit-3114/heatwave-predictor',
  description: 'A forecasting app for 22 Indian cities with IMD-style zone thresholds and severity classes',
  homepage: 'https://example.com/demo',
  language: 'Python',
  topics: ['flask', 'python', 'forecasting', 'data-visualization', 'india'],
  workflows: 2,
  license: 'MIT',
  stars: 0,
  forks: 0,
  fork: false,
  archived: false,
  pushedAt: '2026-12-29T00:00:00Z',
  hasReadme: true,
};

const BARE = {
  name: 'bare-repo',
  url: 'https://github.com/Harshit-3114/bare-repo',
  description: '',
  homepage: '',
  language: null,
  topics: [],
  workflows: 0,
  license: null,
  stars: 0,
  forks: 0,
  fork: false,
  archived: false,
  pushedAt: '2025-01-01T00:00:00Z',
  hasReadme: false,
};

test('auditRepo scores a well-kept repo at 100 with no gaps', () => {
  const r = auditRepo(GOOD, NOW);
  assert.equal(r.score, 100);
  assert.equal(r.grade, 'A');
  assert.deepEqual(r.gaps, []);
});

test('auditRepo gives a bare repo a low score and one gap per missing signal', () => {
  const r = auditRepo(BARE, NOW);
  assert.equal(r.score, 0);
  assert.equal(r.grade, 'D');
  assert.equal(r.gaps.length, 7);
  assert.ok(r.gaps.some((g) => g.includes('No description')));
  assert.ok(r.gaps.some((g) => g.includes('topic')));
  assert.ok(r.gaps.some((g) => g.includes('homepage')));
  assert.ok(r.gaps.some((g) => g.includes('GitHub Actions')));
  assert.ok(r.gaps.some((g) => g.includes('license')));
  assert.ok(r.gaps.some((g) => g.includes('90 days')));
  assert.ok(r.gaps.some((g) => g.includes('README')));
});

test('auditRepo scales topics linearly up to five', () => {
  const two = auditRepo({ ...GOOD, topics: ['flask', 'python'] }, NOW);
  // 2 of 5 topics -> 8 of 20 points; everything else full marks.
  assert.equal(two.score, 88);
  assert.ok(two.gaps.some((g) => g.includes('Only 2 topic')));
});

test('auditRepo does not award the README points when README was not checked', () => {
  const r = auditRepo({ ...GOOD, hasReadme: null }, NOW);
  assert.equal(r.score, 90);
  assert.ok(!r.gaps.some((g) => g.includes('README')));
});

test('grade thresholds', () => {
  assert.equal(grade(85), 'A');
  assert.equal(grade(84), 'B');
  assert.equal(grade(70), 'B');
  assert.equal(grade(69), 'C');
  assert.equal(grade(50), 'C');
  assert.equal(grade(49), 'D');
});

test('auditRepos sorts worst-first', () => {
  const results = auditRepos([GOOD, BARE], NOW);
  assert.equal(results[0].name, 'bare-repo');
  assert.equal(results[1].name, 'heatwave-predictor');
});

test('humanName and hashtag formatting', () => {
  assert.equal(humanName('heatwave-predictor'), 'Heatwave Predictor');
  assert.equal(humanName('ARGUS'), 'ARGUS');
  assert.equal(hashtag('sentence-transformers'), '#SentenceTransformers');
  assert.equal(hashtag('ci-cd'), '#CiCd');
});

test('hashtagsFor caps at five and de-duplicates', () => {
  const tags = hashtagsFor({ topics: ['flask', 'python', 'flask', 'a', 'b', 'c', 'd', 'e'] });
  assert.equal(tags.length, 5);
  assert.equal(new Set(tags).size, 5);
});

test('trim honours the limit and prefers a word boundary', () => {
  const out = trim('one two three four five six seven', 16);
  assert.ok(out.length <= 16);
  assert.ok(!out.endsWith(' '));
});

test('stackLine lists topics then language without duplicates', () => {
  const line = stackLine(GOOD);
  assert.ok(line.includes('Flask'));
  // The language (Python) duplicates the 'python' topic, so it appears once.
  assert.equal(line.toLowerCase().split('python').length - 1, 1);
});

test('linkedinPost contains the repo URL, at most five hashtags and no invented metrics', () => {
  const post = linkedinPost(GOOD);
  assert.ok(post.includes(GOOD.url));
  assert.ok(post.includes(GOOD.homepage));
  assert.ok(post.includes('Heatwave Predictor'));
  const tags = post.match(/#\w+/g) ?? [];
  // Five topic hashtags plus #BuildInPublic.
  assert.ok(tags.length <= 6, `too many hashtags: ${tags}`);
  // 0 stars must never become a claim about the repo (asking for a
  // star in the CTA is fine; inventing a count is not).
  assert.ok(!/has \d+ stars/i.test(post));
  assert.ok(!/\d+\s*★/.test(post));
  assert.ok(!/\d+\s*(users|downloads|customers)/i.test(post));
});

test('linkedinPost variants rotate the closing line', () => {
  const a = linkedinPost(GOOD, { variant: 0 });
  const b = linkedinPost(GOOD, { variant: 1 });
  assert.notEqual(a, b);
});

test('xThread tweets are each within 280 characters', () => {
  for (const t of xThread(GOOD)) {
    assert.ok(t.length <= 280, `tweet too long (${t.length}): ${t}`);
  }
  assert.ok(xThread(GOOD)[0].includes(GOOD.url));
});

test('xThread handles a repo with no description, homepage or topics', () => {
  const tweets = xThread(BARE);
  assert.ok(tweets.length >= 1);
  for (const t of tweets) assert.ok(t.length <= 280);
});

test('devtoArticle is an unpublished draft with valid tags', () => {
  const md = devtoArticle(GOOD);
  assert.ok(md.startsWith('---'));
  assert.ok(md.includes('published: false'));
  const tagsLine = md.split('\n').find((l) => l.startsWith('tags:'));
  const tags = tagsLine.slice(5).trim().split(', ').filter(Boolean);
  assert.ok(tags.length >= 1 && tags.length <= 4);
  for (const tag of tags) assert.match(tag, /^[a-z0-9]+$/);
  assert.ok(md.includes(GOOD.url));
  assert.ok(md.includes('EDIT:'));
});

test('blurb is a single line', () => {
  assert.ok(!blurb(GOOD).includes('\n'));
  assert.ok(blurb(GOOD).includes(GOOD.homepage));
});

test('isoWeekLabel matches known ISO weeks', () => {
  assert.equal(isoWeekLabel(new Date(2020, 11, 28)), '2020-W53');
  assert.equal(isoWeekLabel(new Date(2026, 0, 1)), '2026-W01');
  assert.equal(isoWeekLabel(new Date(2026, 11, 30)), '2026-W53');
});

test('weeklyDigest picks the most recently pushed repos and excludes the profile repo', () => {
  const older = { ...GOOD, name: 'older-repo', pushedAt: '2026-12-01T00:00:00Z' };
  const profile = { ...GOOD, name: 'Harshit-3114', pushedAt: '2026-12-30T00:00:00Z' };
  const { picks, markdown } = weeklyDigest([older, profile, GOOD], {
    exclude: new Set(['Harshit-3114']),
    limit: 2,
    now: NOW,
  });
  assert.deepEqual(picks.map((p) => p.name), ['heatwave-predictor', 'older-repo']);
  assert.ok(markdown.includes('Weekly publicity pack'));
  assert.ok(markdown.includes(GOOD.url));
});
