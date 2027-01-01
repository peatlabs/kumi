// Preflight: a checklist of what to settle before the site goes live. It only reports. It never blocks Publish.
export async function fetchPreflight(api) {
  return api('/api/preflight');
}

export function summaryText(c) {
  if (!c.bad && !c.warn) return 'All clear.';
  return [c.bad && `${c.bad} to fix`, c.warn && `${c.warn} worth a look`].filter(Boolean).join(', ');
}
