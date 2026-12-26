import { readFile, writeFile } from 'node:fs/promises';
import { contributionDays } from './calendar.mjs';
import { activityAlt, activitySvg, escapeXml, languagesAlt, languagesSvg, summarize } from './stats.mjs';

const owner = process.env.GITHUB_REPOSITORY_OWNER || 'janmornt';
const now = new Date();
const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'profile-stats' };
if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;

async function repositories(user) {
  const path = '/users/' + user + '/repos';
  const items = [];
  for (let page = 1; ; page++) {
    const url = new URL('https://api.github.com' + path);
    url.search = new URLSearchParams({ type: 'owner', per_page: 100, page });
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`GitHub returned ${response.status} for ${path} page ${page}`);
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error('Expected an array from ' + path);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

const user = encodeURIComponent(owner);
const repos = (await repositories(user))
  .filter(r => r.visibility === 'public' && !r.fork);
if (!repos.length) throw new Error('No public repositories returned. Keeping the last good snapshot.');

const days = await contributionDays(owner, now, headers);
const stats = summarize(repos, days, now);
const date = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const readme = await readFile('README.md', 'utf8');
const region = /<!-- stats:start -->[\s\S]*?<!-- stats:end -->/g;
if (readme.match(region)?.length !== 1) throw new Error('Expected one marked stats section in README.md');
const generated = `<!-- stats:start -->
<p align="center">
  <a href="https://github.com/${user}?tab=repositories"><img src="./profile/languages.svg" width="392" alt="${escapeXml(languagesAlt(stats))}"></a>
  <a href="https://github.com/${user}?tab=overview"><img src="./profile/activity.svg" width="392" alt="${escapeXml(activityAlt(stats))}"></a>
</p>

<p align="center"><sub><a href="https://github.com/${user}/${user}/actions/workflows/profile-stats.yml">Updated ${date}</a> &nbsp; · &nbsp; Public, non-fork repositories &nbsp; · &nbsp; GitHub contribution calendar (UTC)</sub></p>
<!-- stats:end -->`;

await writeFile('profile/activity.svg', activitySvg(stats));
await writeFile('profile/languages.svg', languagesSvg(stats));
await writeFile('README.md', readme.replace(region, () => generated));
console.log(activityAlt(stats));
console.log(languagesAlt(stats));
