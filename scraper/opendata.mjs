// City agenda from the Ajuntament's open-data portal (Open Data BCN), the feed behind Guia BCN.
// Uses the public CKAN datastore SQL API; one grouped query returns the whole week.
import * as cheerio from 'cheerio';
import { get } from './http.mjs';
import { parsePrice, firstTime } from './guia.mjs';

const API = 'https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search_sql';
const RESOURCE = 'ffa6d773-7998-4e0f-8e98-c80abce7126f'; // "Agenda ampliada" of dataset agenda-diaria

// Checked in order; the first match names the category. Anything else (courses, talks, kids-only) is skipped.
const CATEGORY_RULES = [
  ['Music', /Agenda >> Música|>> Concerts/],
  ['Festival & street party', /Festes populars|Cultura Popular|Revetll|Cercaviles/],
  ['Fair & market', /Fires|Mercats|mostres/i],
  ['Exhibition', /Exposicions/],
  ['Theatre, circus & dance', /Teatre|Circ|Dansa|Arts escèniques/],
  ['Cinema', /Cinema/],
  ['Tour & visit', /Visites|Rutes|il\.?luminacions/],
];

export async function fetchOpenData({ from, to }) {
  const sql = `SELECT register_id, max(name) AS name, max(addresses_place) AS place, max(addresses_road_name) AS road,
    max(addresses_start_street_number) AS num, max(addresses_district_name) AS district,
    max(geo_epgs_4326_lat) AS lat, max(geo_epgs_4326_lon) AS lon, min(start_date) AS start_date, max(end_date) AS end_date,
    max(timetable) AS timetable, max(image_data_image) AS image,
    string_agg(DISTINCT secondary_filters_fullpath, '|') AS paths,
    string_agg(DISTINCT values_attribute_name || '=' || values_value, '|') AS vals
    FROM "${RESOURCE}" WHERE end_date >= '${from}' AND start_date <= '${to}T23:59:59'
    GROUP BY register_id LIMIT 10000`;
  const json = JSON.parse(await get(`${API}?sql=${encodeURIComponent(sql)}`));
  if (!json.success) throw new Error('Open Data BCN query failed');
  const rows = json.result.records;
  const events = rows.map(toEvent).filter(Boolean);
  console.log(`Open Data BCN: ${rows.length} listings, ${events.length} kept`);
  return events;
}

export function parseTimetable(html) {
  if (!html) return [];
  const $ = cheerio.load(html);
  const rows = [];
  let last = {};
  $('tr').each((_, tr) => {
    const cell = (cls) => $(tr).find(`td.${cls}`).first().text().replace(/\s+/g, ' ').trim();
    if (!$(tr).find('td').length) return;
    const r = {
      days: cell('timetable-day') || last.days || '',
      hours: cell('timetable-hour'),
      price: cell('timetable-price') || last.price || '',
      note: cell('timetable-description'),
    };
    rows.push(r);
    last = r;
  });
  return rows;
}

const inBcn = (lat, lon) => lat > 41.25 && lat < 41.55 && lon > 1.95 && lon < 2.35;

export function toEvent(x) {
  const paths = x.paths || '';
  const category = CATEGORY_RULES.find(([, re]) => re.test(paths))?.[0];
  if (!category) return null;
  const id = String(x.register_id).replace(/^﻿/, '').trim();
  const lat = Number(x.lat), lon = Number(x.lon);
  const ok = inBcn(lat, lon);
  const schedule = parseTimetable(x.timetable);
  const vals = Object.fromEntries((x.vals || '').split('|').map((v) => [v.split('=')[0], v.split('=').slice(1).join('=')]));
  const family = /Nens i nenes|En família|infants/i.test(paths) && !/Agenda >> Música(\||$)/.test(paths);
  return {
    id: 'bcn:' + id,
    source: 'Ajuntament (Guia BCN)',
    kind: 'city',
    title: (x.name || '').trim(),
    description: schedule.map((s) => s.note).filter(Boolean).join(' · ').slice(0, 400),
    url: `https://guia.barcelona.cat/ca/detall/event_${id}.html`,
    ticketUrl: vals["Web venda d'entrades"] || vals['Web'] || null,
    image: x.image || null,
    startDate: (x.start_date || '').slice(0, 10) || null,
    endDate: (x.end_date || '').slice(0, 10) || null,
    time: firstTime(schedule),
    schedule: schedule.map(({ days, hours, price }) => ({ days, hours, price })),
    venue: (x.place || '').trim() || [x.road, x.num].filter(Boolean).join(' '),
    address: [x.road, x.num].filter(Boolean).join(' '),
    district: x.district || '',
    lat: ok ? lat : null,
    lon: ok ? lon : null,
    minAge: null,
    dressCode: null,
    ...parsePrice(schedule),
    genres: subGenres(paths),
    tags: family ? ['family'] : [],
    category,
  };
}

// "Agenda >> Música >> Jazz" -> ["Jazz"]
function subGenres(paths) {
  const g = new Set();
  for (const m of paths.matchAll(/Agenda(?: Barcelona Cultura)? >> Música >> ([^|]+)/g)) g.add(m[1].trim());
  return [...g].slice(0, 3);
}
