const dayMs = 86_400_000;

export function summarize(repos, days, now) {
  const languages = new Map();
  for (const repo of repos) {
    const name = repo.language ?? 'Unclassified';
    languages.set(name, (languages.get(name) ?? 0) + 1);
  }

  // Compare GitHub's date labels directly, independent of the runner's local time zone.
  const today = Math.floor(now.getTime() / dayMs);
  let contributions = 0, previous, current = null, longest = null;
  for (const { date, contributionCount } of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const day = Date.parse(date) / dayMs;
    if (!Number.isInteger(day) || new Date(day * dayMs).toISOString().slice(0, 10) !== date ||
        day === previous || !Number.isSafeInteger(contributionCount) || contributionCount < 0) {
      throw new Error('Invalid or duplicate contribution day');
    }
    previous = day;
    if (!contributionCount || day > today) continue;
    contributions += contributionCount;
    const start = current?.end === day - 1 ? current.start : day;
    current = { start, end: day, length: day - start + 1 };
    if (!longest || current.length > longest.length) longest = current;
  }
  // Today's square can still fill up. Only a completed empty day breaks a streak.
  if (current && current.end < today - 1) current = null;
  return { contributions, current, longest, total: repos.length, languages };
}

const ink = '#192a3b';
const muted = '#44586a';
const rose = '#b63256';
const colors = ['#126998', '#81d7f8', rose, '#344d63', '#138abb', '#a9b8c6'];
const round = v => +v.toFixed(2);
export const escapeXml = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function text(x, y, value, size, color = ink, weight = 400, anchor = 'start') {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}">${escapeXml(value)}</text>`;
}

function panel(title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="404" height="200" viewBox="0 0 404 200" role="img" aria-label="${escapeXml(title)}" font-family="Arial, Helvetica, sans-serif">
<title>${escapeXml(title)}</title>
<rect x="4.75" y="4.75" width="394.5" height="190.5" rx="14" fill="#fcfcfd" stroke="#cdd5df" stroke-width="1.5"/>
${body.join('\n')}
</svg>\n`;
}

const daysLabel = streak => (streak?.length ?? 0) + (streak?.length === 1 ? ' day' : ' days');
const dates = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

function range(streak) {
  return streak ? dates.formatRange(streak.start * dayMs, streak.end * dayMs).replace(/\s+/g, ' ') : '—';
}

export function activityAlt(s) {
  return `Total contributions (all time): ${s.contributions.toLocaleString('en-US')}. ` +
    `Current streak: ${daysLabel(s.current)}. Longest streak: ${daysLabel(s.longest)}.`;
}

export function activitySvg(s) {
  const body = [
    text(25, 37, 'Total contributions', 18, ink, 700),
    text(25, 58, 'All time', 13, muted),
    text(378, 49, s.contributions.toLocaleString('en-US'), 32, rose, 700, 'end'),
    '<path d="M25 74H379 M202 90V173" stroke="#dbe3eb"/>',
    `<path transform="translate(40 89) scale(.84)" fill="${rose}" d="M12 1C14 8 4 9 4 16a8 8 0 0 0 16 0c0-4-2-7-4-9 0 3-1 4-2 5C16 7 14 3 12 1Z"/>`,
    '<path transform="translate(40 89) scale(.84)" fill="#fcfcfd" d="M12 13c0 3-3 4-3 6a3 3 0 0 0 6 0c0-2-1-4-3-6Z"/>',
    `<path transform="translate(226 90) scale(.82)" stroke="${colors[0]}" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round" d="M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2v2a5 5 0 0 0 5 5M18 5h4v2a5 5 0 0 1-5 5M12 15v6M8 21h8"/>`,
  ];
  for (const [x, label, streak] of [[108, 'Current streak', s.current], [296, 'Longest streak', s.longest]]) {
    body.push(text(x + 12, 104, label, 14.5, ink, 700, 'middle'),
      text(x, 142, daysLabel(streak), 27, colors[0], 700, 'middle'),
      text(x, 168, range(streak), 13, muted, 400, 'middle'));
  }
  return panel(activityAlt(s), body);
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
