// City agenda from the Ajuntament's Guia BCN (guia.barcelona.cat).
import * as cheerio from 'cheerio';
import { get, pool } from './http.mjs';

const BASE = 'https://guia.barcelona.cat';

// Agenda categories worth showing to adults going out. Kids, congresses, religious acts etc. are skipped.
export const CATEGORIES = {
  '0061901019': 'Music',
  '0061901023': 'Festival & street party',
  '0061901010': 'Fair & market',
  '0061901009': 'Exhibition',
  '0061901014': 'Theatre, circus & dance',
  '0061901002': 'Cinema',
  '0061901012': 'Tour & visit',
};

const listUrl = (code, window) =>
  `${BASE}/ca/llistat?pg=search&af=code_prop&cerca=*:*&sort=proxdate,asc&nr=1000&c=00619*&tr=619&d=${window}&code0=${code}`;

export async function fetchGuia({ window = 'setmana', maxDetails = 1400 } = {}) {
  const seen = new Map();
  for (const [code, category] of Object.entries(CATEGORIES)) {
    const html = await get(listUrl(code, window));
    const items = parseList(html);
    console.log(`Guia BCN: ${category}: ${items.length}`);
    if (!items.length) console.log(`  (got ${html.length} bytes: ${html.replace(/\s+/g, ' ').slice(0, 300)} … ${(html.match(/S'han trobat[^<]*/) || ['no result count'])[0]})`);
    for (const it of items) if (!seen.has(it.href)) seen.set(it.href, { ...it, category });
  }
  const list = [...seen.values()].slice(0, maxDetails);
  console.log(`Guia BCN: fetching ${list.length} detail pages`);
  const out = await pool(list, 4, async (it) => ({ ...it, ...parseDetail(await get(`${BASE}/ca/${it.href}`)) }));
  return out.filter(Boolean).map(toEvent);
}

export function parseList(html) {
  const $ = cheerio.load(html);
  return $('div.dades').map((_, el) => {
    const a = $(el).find('h3 a').first();
    const fields = {};
    $(el).find('dt').each((_, dt) => { fields[$(dt).text().replace(':', '').trim()] = $(dt).next('dd').text().replace(/\s+/g, ' ').trim(); });
    return { href: (a.attr('href') || '').replace(/^\/?ca\//, ''), listTitle: a.text().trim(), place: fields['On'] || '', when: fields['Quan'] || '', address: fields['Adreça'] || '' };
  }).get().filter((x) => x.href.startsWith('detall/'));
}

export function parseDetail(html) {
  const $ = cheerio.load(html);
  const map = html.match(/loadmapdetall\(\s*([-\d.]+)\s*,\s*([-\d.]+)/);
  const rows = $('#horari tbody tr').map((_, tr) => {
    const td = $(tr).find('td.content-info');
    return { days: txt($, td.eq(0)), hours: txt($, td.eq(1)), price: txt($, td.eq(2)) };
  }).get();
  const facts = {};
  $('#fitxa dt, #div-informacio dt').each((_, dt) => { facts[$(dt).text().replace(':', '').trim()] = $(dt).next('dd').text().replace(/\s+/g, ' ').trim(); });
  const title = $('h1.title, h2.title').map((_, h) => $(h).text().trim()).get().find(Boolean);
  return {
    title,
    summary: txt($, $('#fitxa .entradeta').first()),
    image: $('#fitxa .img-destacada img').attr('src') || null,
    lat: map ? Number(map[1]) : null,
    lon: map ? Number(map[2]) : null,
    schedule: rows,
    district: facts['Districte'] || '',
    fullAddress: facts['Adreça'] || '',
    web: facts['Web'] || '',
  };
}

const txt = ($, el) => el.text().replace(/\s+/g, ' ').trim();

// "12/12/2026" or "Del 12/12/2026 al 20/12/2026" / "Des de 11/12/2026 al 20/12/2026"
export function parseWhen(when) {
  const d = [...(when || '').matchAll(/(\d{2})\/(\d{2})\/(\d{4})/g)].map((m) => `${m[3]}-${m[2]}-${m[1]}`);
  return { startDate: d[0] || null, endDate: d[1] || d[0] || null };
}

export function parsePrice(schedule) {
  const text = schedule.map((r) => r.price).join(' · ');
  if (!text) return { priceText: '', priceFrom: null, free: false };
  const free = /gratu|lliure|free/i.test(text) && !/\d+[.,]?\d*\s*€/.test(text);
  const nums = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*€/g)].map((m) => Number(m[1].replace(',', '.')));
  return { priceText: text, priceFrom: nums.length ? Math.min(...nums) : free ? 0 : null, free };
}

// First "HH.MM h" in the hours column, used as an approximate start time.
export function firstTime(schedule) {
  for (const r of schedule) {
    const m = (r.hours || '').match(/(\d{1,2})[.:](\d{2})/);
    if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  }
  return null;
}

function toEvent(x) {
  const { startDate, endDate } = parseWhen(x.when);
  const price = parsePrice(x.schedule || []);
  return {
    id: 'guia:' + (x.href.match(/_(\d+)\.html/) || [, x.href])[1],
    source: 'Guia BCN',
    kind: 'city',
    title: x.title || x.listTitle,
    description: x.summary || '',
    url: `${BASE}/ca/${x.href}`,
    ticketUrl: x.web || null,
    image: x.image,
    startDate,
    endDate,
    time: firstTime(x.schedule || []),
    schedule: x.schedule || [],
    venue: x.place,
    address: x.fullAddress || x.address,
    district: x.district,
    lat: x.lat,
    lon: x.lon,
    minAge: null,
    dressCode: null,
    ...price,
    genres: [],
    category: x.category,
  };
}
