// One-off probe of the open-data "agenda ampliada" via the CKAN datastore SQL API.
const RID = 'ffa6d773-7998-4e0f-8e98-c80abce7126f';
const today = new Date().toISOString().slice(0, 10);
const to = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
const sql = `SELECT * FROM "${RID}" WHERE end_date >= '${today}' AND start_date <= '${to}T23:59:59' LIMIT 32000`;
const r = await fetch(`https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search_sql?sql=${encodeURIComponent(sql)}`);
const t = await r.text();
console.log('status', r.status, 'bytes', t.length, t.slice(0, 300));
const j = JSON.parse(t);
const rows = j.result.records;
const by = new Map();
for (const x of rows) { if (!by.has(x.register_id)) by.set(x.register_id, []); by.get(x.register_id).push(x); }
console.log('rows', rows.length, 'events', by.size);
const paths = {};
for (const rs of by.values()) for (const x of rs) if (x.secondary_filters_fullpath) paths[x.secondary_filters_fullpath] = (paths[x.secondary_filters_fullpath] || 0) + 1;
console.log('top filter paths', Object.entries(paths).sort((a, b) => b[1] - a[1]).slice(0, 60));
const attrs = {};
for (const x of rows) if (x.values_attribute_name) attrs[x.values_category + ' / ' + x.values_attribute_name] = (attrs[x.values_category + ' / ' + x.values_attribute_name] || 0) + 1;
console.log('attributes', attrs);
const music = [...by.values()].find((rs) => rs.some((x) => /M[uú]sica/i.test(x.secondary_filters_fullpath)));
for (const rs of [music, [...by.values()][5]]) {
  if (!rs) continue;
  const base = { ...rs[0] };
  console.log('SAMPLE', JSON.stringify(base).slice(0, 2500));
  console.log(' values:', JSON.stringify(rs.map((x) => [x.values_category, x.values_attribute_name, x.values_value, x.secondary_filters_name])).slice(0, 1500));
}
