import { readFile, writeFile } from 'node:fs/promises';
import { activityAlt, activitySvg, escapeXml, languagesAlt, languagesSvg, summarize } from './stats.mjs';

const owner = process.env.GITHUB_REPOSITORY_OWNER || 'janmornt';
const now = new Date();
const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'profile-stats' };
if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;

async function list(path, query) {
  const items = [];
  for (let page = 1; ; page++) {
    const url = new URL('https://api.github.com' + path);
    url.search = new URLSearchParams({ ...query, per_page: 100, page });
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
    if (response.status === 409 && path.endsWith('/commits') && page === 1) {
      const error = await response.json();
      if (/repository is empty/i.test(error.message)) return [];
    }
    if (!response.ok) throw new Error(`GitHub returned ${response.status} for ${path} page ${page}`);
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error('Expected an array from ' + path);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

const user = encodeURIComponent(owner);
const repos = (await list('/users/' + user + '/repos', { type: 'owner' }))
  .filter(r => r.visibility === 'public' && !r.fork);
if (!repos.length) throw new Error('No public repositories returned. Keeping the last good snapshot.');

const commits = [];
for (const repo of repos) {
  // Filter by author time locally. A commit can be merged long after it was written.
  const path = '/repos/' + user + '/' + encodeURIComponent(repo.name) + '/commits';
  // The username filter can miss old commits after a rename. Account IDs stay stable.
  const history = await list(path, { sha: repo.default_branch });
  for (const entry of history) {
    if (entry.author?.id === repo.owner.id) commits.push(entry);
  }
}
const stats = summarize(repos, commits, now);
const date = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const readme = await readFile('README.md', 'utf8');
const region = /<!-- stats:start -->[\s\S]*?<!-- stats:end -->/g;
if (readme.match(region)?.length !== 1) throw new Error('Expected one marked stats section in README.md');
const generated = `<!-- stats:start -->
<p align="center">
  <a href="https://github.com/${user}?tab=overview"><img src="./profile/activity.svg" width="392" alt="${escapeXml(activityAlt(stats))}"></a>
  <a href="https://github.com/${user}?tab=repositories"><img src="./profile/languages.svg" width="392" alt="${escapeXml(languagesAlt(stats))}"></a>
</p>

<p align="center"><sub><a href="https://github.com/${user}/${user}/actions/workflows/profile-stats.yml">Updated ${date}</a> &nbsp; · &nbsp; Public, non-fork repositories &nbsp; · &nbsp; Commits on default branches (UTC)</sub></p>
<!-- stats:end -->`;

await writeFile('profile/activity.svg', activitySvg(stats));
await writeFile('profile/languages.svg', languagesSvg(stats));
await writeFile('README.md', readme.replace(region, () => generated));
console.log(activityAlt(stats));
console.log(languagesAlt(stats));
