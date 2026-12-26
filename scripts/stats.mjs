// Snapshot authored commits on public, non-fork default branches in UTC.
export function summarize(repos, commits, now) {
  const year = now.getUTCFullYear();
  const languages = new Map();
  for (const repo of repos) {
    const name = repo.language ?? 'Unclassified';
    languages.set(name, (languages.get(name) ?? 0) + 1);
  }

  const seen = new Set();
  const days = new Set();
  const series = Array(12).fill(0);
  for (const { sha, commit } of commits) {
    const time = new Date(commit.author.date);
    if (!sha || !Number.isFinite(time.getTime())) throw new Error('Invalid commit metadata');
    if (seen.has(sha) || time.getUTCFullYear() !== year || time > now) continue;
    seen.add(sha);
    days.add(Math.floor(time.getTime() / 86_400_000));
    series[time.getUTCMonth()]++;
  }

  let previous, streak = 0, best = 0;
  for (const day of [...days].sort((a, b) => a - b)) {
    streak = day === previous + 1 ? streak + 1 : 1;
    best = Math.max(best, streak);
    previous = day;
  }
  return { year, commits: seen.size, days: days.size, best, series, total: repos.length, languages };
}

const ink = '#192a3b';
const muted = '#44586a';
const rose = '#b63256';
const colors = ['#126998', '#81d7f8', rose, '#344d63', '#138abb', '#a9b8c6'];
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const round = v => +v.toFixed(2);
export const escapeXml = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function text(x, y, value, size, color = ink, weight = 400, anchor = 'start') {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}">${escapeXml(value)}</text>`;
}

function panel(title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="404" height="200" viewBox="0 0 404 200" role="img" aria-label="${escapeXml(title)}" font-family="Arial, Helvetica, sans-serif">
<title>${escapeXml(title)}</title>
<defs>
  <linearGradient id="sapphire" x1="0" y1="1" x2=".12" y2="0">
    <stop stop-color="#126998"/><stop offset=".53" stop-color="#138abb"/><stop offset="1" stop-color="#81d7f8"/>
  </linearGradient>
</defs>
<rect x="4.75" y="4.75" width="394.5" height="190.5" rx="14" fill="#fcfcfd" stroke="#cdd5df" stroke-width="1.5"/>
${body.join('\n')}
</svg>\n`;
}

const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
export function activityAlt(s) {
  return `${s.year} — ${plural(s.commits, 'commit')}, ${plural(s.days, 'active day')}, longest streak of ${plural(s.best, 'day')}.`;
}

export function activitySvg(s) {
  const body = [
    text(25, 37, 'Commits in ' + s.year, 18, ink, 700),
    text(378, 38, s.commits, 25, rose, 700, 'end'),
  ];
  const max = Math.max(1, ...s.series);
  s.series.forEach((count, i) => {
    const x = 39.5 + 29.5 * i;
    const height = Math.max(2, round(67 * count / max));
    body.push(`<rect x="${x - 8.5}" y="55" width="17" height="67" rx="3.5" fill="#e7eff5"/>`);
    if (count) body.push(`<rect x="${x - 8.5}" y="${round(122 - height)}" width="17" height="${height}" rx="3.5" fill="url(#sapphire)"/>`);
    body.push(text(x, 140, months[i], 11.2, muted, 500, 'middle'));
  });
  body.push('<path d="M25 153H379" stroke="#dbe3eb"/>',
    text(25, 178, plural(s.days, 'active day'), 13.5, muted),
    text(379, 178, 'Longest streak of ' + plural(s.best, 'day'), 13.5, muted, 400, 'end'));
  return panel(activityAlt(s) + ' ' + s.series.map((n, i) => months[i] + ' ' + n).join(', '), body);
}

function ranked(s) {
  return [...s.languages].sort(([a, x], [b, y]) =>
    Number(a === 'Unclassified') - Number(b === 'Unclassified') || y - x || a.localeCompare(b, 'en'));
}

export function languagesAlt(s) {
  const list = ranked(s).map(([name, count]) => count + ' ' + name).join(', ');
  return `${s.total} public ${s.total === 1 ? 'repository' : 'repositories'} by primary language — ${list || 'none'}.`;
}

export function languagesSvg(s) {
  const body = [text(25, 37, 'Primary languages', 18, ink, 700)];
  const rows = ranked(s);
  if (rows.length > 6) {
    const rest = rows.splice(5);
    rows.push(['Other', rest.reduce((total, [, count]) => total + count, 0)]);
  }
  const point = a => round(92 + 54 * Math.cos(a)) + ' ' + round(115 + 54 * Math.sin(a));
  let angle = -Math.PI / 2;
  if (rows.length <= 1) {
    body.push(`<circle cx="92" cy="115" r="54" fill="none" stroke="${s.total ? colors[0] : '#e7eff5'}" stroke-width="13"/>`);
  }
  rows.forEach(([name, count], i) => {
    const arc = 2 * Math.PI * count / s.total;
    const gap = Math.min(0.029, arc / 6);
    const y = round(119 - (rows.length - 1) * 11.45 + i * 22.9);
    if (rows.length > 1) {
      const d = `M${point(angle + gap)} A54 54 0 ${arc - 2 * gap > Math.PI ? 1 : 0} 1 ${point(angle + arc - gap)}`;
      body.push(`<path d="${d}" stroke="${colors[i]}" stroke-width="13" fill="none"/>`);
    }
    angle += arc;
    const label = name.length > 18 ? name.slice(0, 17) + '…' : name;
    body.push(`<circle cx="192" cy="${round(y - 4.5)}" r="4.6" fill="${colors[i]}"/>`,
      text(205, y, label, 13.8, muted), text(375, y, count, 14, ink, 700, 'end'));
  });
  body.push(text(92, 117, s.total, 27, ink, 700, 'middle'),
    text(92, 133, s.total === 1 ? 'public repo' : 'public repos', 11.5, muted, 400, 'middle'));
  return panel(languagesAlt(s), body);
}
