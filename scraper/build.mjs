// Builds site/data/events.json from all sources. Run daily by GitHub Actions.
import { mkdir, writeFile } from 'node:fs/promises';
import { fetchWePartyNow } from './wepartynow.mjs';
import { fetchOpenData } from './opendata.mjs';
import { hiddenReason } from './filters.mjs';

const DAYS_AHEAD = 7;
const ymd = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' });
const today = new Date();
const from = ymd(today);
const to = ymd(new Date(today.getTime() + DAYS_AHEAD * 864e5));

const results = await Promise.allSettled([
  fetchWePartyNow({ from, to }),
  fetchOpenData({ from, to }),
]);

const sources = {};
let events = [];
for (const [name, r] of [['WePartyNow', results[0]], ['Ajuntament', results[1]]]) {
  if (r.status === 'fulfilled') {
    sources[name] = { ok: true, count: r.value.length };
    events.push(...r.value);
  } else {
    sources[name] = { ok: false, error: String(r.reason?.message || r.reason) };
    console.error(`${name} failed:`, r.reason);
  }
}

const hidden = {};
events = events.filter((e) => {
  if (!e || !e.title) return false;
  const why = hiddenReason(e);
  if (why) { hidden[why] = (hidden[why] || 0) + 1; return false; }
  return true;
});

if (!events.length) {
  console.error('No events from any source. Keeping the previous data.');
  process.exit(1);
}

const payload = { generatedAt: new Date().toISOString(), from, to, sources, hidden, events };
await mkdir(new URL('../site/data/', import.meta.url), { recursive: true });
await writeFile(new URL('../site/data/events.json', import.meta.url), JSON.stringify(payload));
console.log(`Wrote ${events.length} events. Hidden:`, hidden, 'Sources:', sources);
