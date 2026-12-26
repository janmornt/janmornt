// Use the same daily counts as the GitHub contribution graph, including non-commit activity.
export async function contributionDays(login, now, headers, request = fetch) {
  async function query(document, variables = {}) {
    const response = await request('https://api.github.com/graphql', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: document, variables: { login, ...variables } }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`GitHub GraphQL returned ${response.status}`);
    const { data, errors } = await response.json();
    if (errors?.length || !data?.user) {
      throw new Error(errors?.[0]?.message ?? 'GitHub returned no user');
    }
    return data.user.contributionsCollection;
  }

  const { contributionYears } = await query(`
    query Years($login: String!) {
      user(login: $login) { contributionsCollection { contributionYears } }
    }`);
  const currentYear = now.getUTCFullYear();
  const days = [];
  // GitHub limits each collection to a year. Always include today, even in a quiet January.
  for (const year of new Set([...contributionYears, currentYear])) {
    if (year > currentYear) continue;
    const from = `${year}-01-01T00:00:00Z`;
    const to = year === currentYear ? now.toISOString() : `${year}-12-31T23:59:59Z`;
    const { contributionCalendar } = await query(`
      query Calendar($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          contributionsCollection(from: $from, to: $to) {
            contributionCalendar {
              totalContributions
              weeks { contributionDays { date contributionCount } }
            }
          }
        }
      }`, { from, to });
    const { totalContributions, weeks } = contributionCalendar;
    const yearDays = weeks.flatMap(week => week.contributionDays)
      .filter(day => day.date >= from.slice(0, 10) && day.date <= to.slice(0, 10));
    const count = yearDays.reduce((sum, day) => sum + day.contributionCount, 0);
    const expected = 1 + Math.floor((Date.parse(to) - Date.parse(from)) / 86_400_000);
    if (yearDays.length !== expected || count !== totalContributions) {
      throw new Error(`Incomplete contribution calendar for ${year}. Keeping previous stats.`);
    }
    days.push(...yearDays);
  }
  return days;
}
