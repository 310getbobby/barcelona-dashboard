// Club & party listings from WePartyNow (public event pages listed in its sitemap).
import { get, pool } from './http.mjs';

const BASE = 'https://wepartynow.com';
const EVENT_RE = /\/en\/es\/barcelona\/events\/[^<\s]*-(\d{4}-\d{2}-\d{2})$/;

export async function fetchWePartyNow({ from, to }) {
  const sitemap = await get(`${BASE}/sitemap.xml`);
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1].trim())
    .filter((u) => {
      const m = u.match(EVENT_RE);
      return m && m[1] >= from && m[1] <= to;
    });
  console.log(`WePartyNow: ${urls.length} event pages between ${from} and ${to}`);
  const events = await pool([...new Set(urls)], 4, async (url) => parseEventPage(await get(url), url));
  return events.filter(Boolean);
}

// The page embeds its data in Next.js "flight" chunks: self.__next_f.push([1,"..."])
export function flightText(html) {
  return [...html.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)<\/script>/g)]
    .map((m) => { try { return JSON.parse('"' + m[1] + '"'); } catch { return ''; } })
    .join('');
}

// Find the smallest balanced JSON object around `"ticket_url"` that parses and has it at top level.
export function extractEdition(flat) {
  let from = 0;
  while (true) {
    const i = flat.indexOf('"ticket_url"', from);
    if (i < 0) return null;
    let depth = 0;
    for (let j = i; j >= 0; j--) {
      const c = flat[j];
      if (c === '}') depth++;
      else if (c === '{') {
        if (depth > 0) { depth--; continue; }
        const end = matchBrace(flat, j);
        if (end > 0) {
          try {
            const o = JSON.parse(flat.slice(j, end + 1));
            if (o && o.ticket_url && o.slug) return o;
          } catch { /* keep walking out */ }
        }
      }
    }
    from = i + 12;
  }
}

function matchBrace(s, start) {
  let d = 0, inStr = false, esc = false;
  for (let k = start; k < s.length; k++) {
    const c = s[k];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') d++;
    else if (c === '}') { d--; if (d === 0) return k; }
  }
  return -1;
}

function jsonLdEvent(html) {
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const o = JSON.parse(m[1]);
      if (o && /Event/.test(o['@type'])) return o;
    } catch { /* ignore */ }
  }
  return null;
}

const euro = (cents) => (cents == null ? null : Math.round(cents) / 100);

export function parseEventPage(html, url) {
  const ed = extractEdition(flightText(html));
  const ld = jsonLdEvent(html);
  if (!ed && !ld) return null;

  const club = ed?.club || {};
  const addr = club.address || {};
  const geo = ld?.location?.geo || {};
  const tickets = (ed?.tickets || [])
    .filter((t) => !t.hidden)
    .map((t) => ({
      name: clean(t.name),
      description: clean(t.description),
      price: euro(t.price),
      until: t.available_until || null,
    }));

  const genres = (ed?.genres?.length ? ed.genres.map((g) => g.name) : (ld?.performer || []).map((p) => p.name)).filter(Boolean);

  return {
    id: 'wpn:' + (ed?.slug || url.split('/').pop()),
    source: 'WePartyNow',
    kind: 'club',
    title: clean(ed?.name || ld?.name),
    description: clean(ed?.description || ed?.event?.description) || '',
    url,
    ticketUrl: ed?.ticket_url || url,
    image: ed?.image?.url || (ld?.image || [])[0] || null,
    start: ed?.start_at || ld?.startDate || null,
    end: ed?.end_at || ld?.endDate || null,
    venue: clean(club.name || ld?.location?.name),
    address: [addr.street, addr.number].filter(Boolean).join(' ') || ld?.location?.address?.streetAddress || '',
    lat: num(addr.latitude ?? geo.latitude),
    lon: num(addr.longitude ?? geo.longitude),
    minAge: num(ed?.age ?? ed?.event?.age ?? club.age),
    dressCode: clean(ed?.dress_code || ed?.event?.dress_code) || null,
    priceFrom: euro(ed?.price) ?? (ld?.offers?.price ?? null),
    free: ed?.price === 0,
    soldOut: /SoldOut/.test(ld?.offers?.availability || ''),
    tickets,
    genres,
    tags: (ed?.tags || []).map((t) => t.name || t).filter(Boolean),
    category: 'Club night',
  };
}

const num = (v) => (v == null || v === '' || isNaN(Number(v)) ? null : Number(v));
const clean = (s) => (s == null || s === 'null' ? '' : String(s).replace(/\s+/g, ' ').trim());
