// One-off probe: can GitHub's runners read the Ajuntament open-data agenda via the CKAN datastore API?
const ids = ['877ccf66-9106-4ae2-be51-95a9f6469e4c', 'ffa6d773-7998-4e0f-8e98-c80abce7126f', '3abb2414-1ee0-446e-9c25-380e938adb73'];
for (const id of ids) {
  try {
    const r = await fetch(`https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search?resource_id=${id}&limit=2&sort=_id desc`);
    const t = await r.text();
    console.log(id, r.status, t.length, t.slice(0, 2500));
  } catch (e) { console.log(id, 'ERR', e.message); }
}
const r = await fetch('https://opendata-ajuntament.barcelona.cat/data/api/3/action/package_show?id=agenda-diaria');
const j = await r.json();
console.log(JSON.stringify(j.result.resources.map((x) => ({ id: x.id, ds: x.datastore_active, name: x.name, mod: x.last_modified, created: x.created }))));
