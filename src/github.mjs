// Minimal GitHub REST client for the publicity engine.
//
// Only the calls the audit and the content generator need:
//   - list an owner's public repos
//   - read a repo's topics and workflow count
//   - optionally check whether a README exists
//
// Reads work unauthenticated (60 requests/hour), but a token raises the
// limit to 5,000/hour and is what GitHub Actions provides automatically
// as GITHUB_TOKEN. Set GITHUB_TOKEN or GH_TOKEN in the environment.

const API = 'https://api.github.com';

function token() {
  return process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
}

async function api(path, { allow404 = false } = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'publicity-engine',
  };
  const t = token();
  if (t) headers.Authorization = `Bearer ${t}`;

  const res = await fetch(`${API}${path}`, { headers });
  if (res.status === 404 && allow404) return null;
  if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') {
    throw new Error('GitHub API rate limit exhausted — set GITHUB_TOKEN/GH_TOKEN');
  }
  if (!res.ok) {
    throw new Error(`GET ${path} -> ${res.status} ${(await res.text()).slice(0, 200)}`);
  }
  return res.json();
}

/**
 * Fetch every repo owned by `owner`, enriched with topics, workflow
 * count and (optionally) README presence. The profile repo itself is
 * included; callers decide what to exclude.
 */
export async function fetchRepos(owner, { checkReadme = true } = {}) {
  const list = await api(`/users/${owner}/repos?per_page=100&type=owner&sort=pushed`);
  const repos = [];

  for (const r of list) {
    const [topicsRes, workflowsRes, readmeRes] = await Promise.all([
      api(`/repos/${owner}/${r.name}/topics`),
      api(`/repos/${owner}/${r.name}/actions/workflows`),
      checkReadme
        ? api(`/repos/${owner}/${r.name}/readme`, { allow404: true })
        : Promise.resolve(null),
    ]);

    repos.push({
      name: r.name,
      url: r.html_url,
      description: r.description ?? '',
      homepage: r.homepage ?? '',
      language: r.language ?? '',
      stars: r.stargazers_count ?? 0,
      forks: r.forks_count ?? 0,
      topics: topicsRes?.names ?? [],
      workflows: workflowsRes?.total_count ?? 0,
      license: r.license?.spdx_id ?? null,
      fork: Boolean(r.fork),
      archived: Boolean(r.archived),
      defaultBranch: r.default_branch,
      pushedAt: r.pushed_at,
      createdAt: r.created_at,
      hasReadme: checkReadme ? readmeRes !== null : null,
    });
  }

  return repos;
}
