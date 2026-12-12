// One-off probe: can GitHub's runners read the Ajuntament open-data agenda? Prints structure only.
for (const id of ['agenda-diaria', 'agenda-cultural']) {
  try {
    const r = await fetch(`https://opendata-ajuntament.barcelona.cat/data/api/3/action/package_show?id=${id}`);
    const t = await r.text();
    console.log(id, r.status, t.length);
    const j = JSON.parse(t);
    for (const res of j.result.resources) {
      console.log(' -', res.format, res.name, res.last_modified || res.metadata_modified, res.url);
      if (/csv/i.test(res.format)) {
        const c = await fetch(res.url);
        const buf = Buffer.from(await c.arrayBuffer());
        const txt = buf[0] === 0xff || buf[0] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8');
        const lines = txt.split(/\r?\n/);
        console.log('   csv', c.status, buf.length, 'lines', lines.length);
        console.log('   header:', lines[0].slice(0, 1500));
        console.log('   row1:', (lines[1] || '').slice(0, 1500));
      }
    }
  } catch (e) { console.log(id, 'ERR', e.message); }
}
