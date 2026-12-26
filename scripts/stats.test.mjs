import test from 'node:test';
import assert from 'node:assert/strict';
import { contributionDays } from './calendar.mjs';
import { summarize, activitySvg, activityAlt, languagesSvg } from './stats.mjs';

const day = (date, contributionCount = 1) => ({ date, contributionCount });
const now = new Date('2026-01-02T00:17:00Z');

test('all years count, multiple contributions on a day only advance a streak once', () => {
  const stats = summarize([], [
    day('2026-01-02', 4), day('2025-12-31', 2), day('2026-01-01'),
    day('2024-02-28'), day('2024-02-29'), day('2024-03-01'), day('2024-03-02'),
    day('2026-01-03', 5), // future day
  ], now);
  assert.equal(stats.contributions, 11);
  assert.equal(stats.current.length, 3);
  assert.equal(stats.longest.length, 4);
  assert.match(activityAlt(stats), /Current streak: 3 days. Longest streak: 4 days/);
  assert.match(activitySvg(stats), /31 Dec 2025.*2 Jan 2026/);
});

test('today may be empty, but a completed day without contributions ends a streak', () => {
  const days = [day('2025-12-31'), day('2026-01-01'), day('2026-01-02', 0)];
  assert.equal(summarize([], days, now).current.length, 2);
  const later = summarize([], days, new Date('2026-01-03T00:00:00Z'));
  assert.equal(later.current, null);
  assert.equal(later.longest.length, 2);
  assert.equal(summarize([], [...days, day('2026-01-03')], new Date('2026-01-03T00:00:00Z')).current.length, 1);
});

test('invalid or duplicate days cannot inflate totals', () => {
  for (const days of [[day('2025-02-29')], [day('2026-01-01', -1)], [day('2025-12-31'), day('2025-12-31')]]) {
    assert.throws(() => summarize([], days, now), /Invalid or duplicate/);
  }
});

const response = collection => Response.json({ data: { user: { contributionsCollection: collection } } });
test('calendar requests cover distinct years and include a quiet current year', async () => {
  const ranges = [];
  const request = async (_, options) => {
    const { login, from, to } = JSON.parse(options.body).variables;
    assert.equal(login, 'janmornt');
    if (!from) return response({ contributionYears: [2024] });
    ranges.push([from, to]);
    const days = Array.from({ length: from.startsWith('2024') ? 366 : 2 }, (_, i) =>
      day(new Date(Date.parse(from) + i * 86400000).toISOString().slice(0, 10), i === 1 ? 0 : 1));
    return response({ contributionCalendar: {
      totalContributions: days.length - 1, weeks: [{ contributionDays: days }],
    } });
  };
  const days = await contributionDays('janmornt', now, {}, request);
  assert.deepEqual(ranges, [
    ['2024-01-01T00:00:00Z', '2024-12-31T23:59:59Z'],
    ['2026-01-01T00:00:00Z', now.toISOString()],
  ]);
  assert.equal(days.length, 368);
});

test('GraphQL errors, missing days or totals that disagree abort the refresh', async () => {
  for (const calendar of [
    { totalContributions: 1, weeks: [{ contributionDays: [day('2026-01-01')] }] },
    { totalContributions: 9, weeks: [{ contributionDays: [day('2026-01-01'), day('2026-01-02')] }] },
  ]) {
    const request = async () => response({ contributionYears: [2026], contributionCalendar: calendar });
    await assert.rejects(contributionDays('janmornt', now, {}, request), /Incomplete/);
  }
  const failed = async () => Response.json({ errors: [{ message: 'Partial result' }], data: { user: {} } });
  await assert.rejects(contributionDays('janmornt', now, {}, failed), /Partial result/);
});

test('counts repositories by primary language even without recent activity', () => {
  const repos = ['C#', null, 'C#', 'Python'].map(language => ({ language }));
  const stats = summarize(repos, [], now);
  assert.equal(stats.total, 4);
  assert.deepEqual(stats.languages, new Map([['C#', 2], ['Unclassified', 1], ['Python', 1]]));
  assert.equal(stats.contributions, 0);
  assert.equal(stats.current, null);
  assert.equal(stats.longest, null);
});

for (const languages of [[], ['Python'], ['C#', 'Python', 'JavaScript', 'Go', 'HTML', 'Rust', 'C++', null]]) {
  test('renders charts with no activity and ' + languages.length + ' repositories', () => {
    const stats = summarize(languages.map(language => ({ language })), [], now);
    for (const svg of [activitySvg(stats), languagesSvg(stats)]) {
      assert.match(svg, /<svg\b[^>]*\brole=["']img["']/);
      assert.match(svg, /<\/svg>\s*$/);
      assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
    }
  });
}
