// One-off probe: grouped query of the open-data "agenda ampliada" for the coming week.
const RID = 'ffa6d773-7998-4e0f-8e98-c80abce7126f';
const today = new Date().toISOString().slice(0, 10);
const to = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
const sql = `SELECT register_id, max(name) AS name, max(addresses_place) AS place, max(addresses_road_name) AS road, max(addresses_start_street_number) AS num,
  max(addresses_district_name) AS district, max(geo_epgs_4326_lat) AS lat, max(geo_epgs_4326_lon) AS lon, min(start_date) AS start_date, max(end_date) AS end_date,
  max(timetable) AS timetable, max(image_data_image) AS image, string_agg(DISTINCT secondary_filters_fullpath, '|') AS paths,
  string_agg(DISTINCT values_category || ':' || values_attribute_name || '=' || values_value, '|') AS vals
  FROM "${RID}" WHERE end_date >= '${today}' AND start_date <= '${to}T23:59:59' GROUP BY register_id LIMIT 5000`;
const r = await fetch(`https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search_sql?sql=${encodeURIComponent(sql)}`);
const t = await r.text();
console.log('status', r.status, 'bytes', t.length, t.slice(0, 400));
const rows = JSON.parse(t).result.records;
console.log('events', rows.length);
const cats = {};
for (const x of rows) for (const v of (x.vals || '').split('|')) { const k = v.split('=')[0]; cats[k] = (cats[k] || 0) + 1; }
console.log('value keys', JSON.stringify(cats));
const music = rows.filter((x) => /Agenda >> Música/.test(x.paths || ''));
for (const x of [music[0], music[3], rows[10]]) console.log('SAMPLE', JSON.stringify(x).slice(0, 2500));
