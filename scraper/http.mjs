// Small polite HTTP helper: identifies itself, retries, and limits concurrency.
const UA = 'Mozilla/5.0 (compatible; BarcelonaNightsDashboard/1.0; personal, non-commercial)';

export async function get(url, { tries = 3 } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'accept-language': 'ca,es;q=0.8,en;q=0.6' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const body = await res.text();
      if (!body.length) throw new Error(`empty body (HTTP ${res.status}, ${res.headers.get('content-type')}) for ${url}`);
      return body;
    } catch (e) {
      lastErr = e;
      await sleep(800 * (i + 1));
    }
  }
  throw lastErr;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Run fn over items with at most `limit` in flight, pausing `gap` ms between starts.
export async function pool(items, limit, fn, gap = 150) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      try { out[i] = await fn(items[i], i); } catch (e) { out[i] = null; console.warn('  skip:', e.message); }
      await sleep(gap);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
