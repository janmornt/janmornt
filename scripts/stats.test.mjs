import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, activitySvg, languagesSvg } from './stats.mjs';

const commit = (sha, date) => ({ sha, commit: { author: { date } } });
const now = new Date('2026-02-05T12:00:00Z');

test('counts each SHA once and computes streaks by UTC day across months', () => {
  const commits = [
    commit('a', '2026-02-01T01:00:00Z'),
    commit('b', '2026-01-30T16:00:00Z'),
    commit('c', '2026-02-01T00:30:00+02:00'), // Jan 31 UTC
    commit('d', '2026-02-01T19:00:00Z'),
    commit('e', now.toISOString()),
    commit('f', '2026-02-05T12:00:01Z'),
  ];
  const stats = summarize([], [...commits, commits[0]], now);
  assert.equal(stats.year, 2026);
  assert.equal(stats.commits, 5);
  assert.equal(stats.days, 4);
  assert.equal(stats.best, 3);
  assert.deepEqual(stats.series, [2, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});

test('the new year resets the streak and includes midnight UTC', () => {
  const midnight = new Date('2027-01-01T00:00:00Z');
  const stats = summarize([], [
    commit('a', '2026-12-31T23:59:59Z'),
    commit('b', midnight.toISOString()),
  ], midnight);
  assert.equal(stats.year, 2027);
  assert.equal(stats.commits, 1);
  assert.equal(stats.series[0], 1);
  assert.equal(stats.best, 1);
});

test('counts repositories by primary language even without recent commits', () => {
  const repos = ['C#', null, 'C#', 'Python'].map(language => ({ language }));
  const stats = summarize(repos, [], now);
  assert.equal(stats.total, 4);
  assert.deepEqual(stats.languages, new Map([['C#', 2], ['Unclassified', 1], ['Python', 1]]));
  assert.deepEqual([stats.commits, stats.days, stats.best], [0, 0, 0]);
  assert.deepEqual(stats.series, Array(12).fill(0));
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
