import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEventPage } from './wepartynow.mjs';
import { parseList, parseDetail, parseWhen, parsePrice, firstTime } from './guia.mjs';
import { hiddenReason } from './filters.mjs';

const edition = {
  id: 'x', slug: 'tardeo-xxl-2026-12-12', name: 'Tardeo XXL 80s 90s', description: null, dress_code: 'arreglado',
  start_at: '2026-12-12T17:00:00Z', end_at: '2026-12-13T02:30:00Z', age: 40, price: 1200,
  club: { name: 'La Fira Provença', address: { street: 'Carrer de Provença', number: 173, latitude: 41.39, longitude: 2.155 } },
  image: { url: 'https://cdn.example/img' }, genres: [{ id: 'disco', name: 'Disco' }], tags: [],
  ticket_url: 'https://wepartynow.com/x?tickets=true',
  tickets: [{ name: 'ENTRADA + CERVEZA', description: '1 Cerveza', price: 600, hidden: false }, { name: 'secret', price: 1, hidden: true }],
};
const flight = JSON.stringify('5:["$","div",null,{"edition":' + JSON.stringify(edition) + '}]').slice(1, -1);
const wpnHtml = `<html><script>self.__next_f.push([1,"${flight}"])</script></html>`;

test('WePartyNow page parses edition data', () => {
  const e = parseEventPage(wpnHtml, 'https://wepartynow.com/en/es/barcelona/events/tardeo-xxl-2026-12-12');
  assert.equal(e.title, 'Tardeo XXL 80s 90s');
  assert.equal(e.minAge, 40);
  assert.equal(e.priceFrom, 12);
  assert.equal(e.dressCode, 'arreglado');
  assert.deepEqual(e.genres, ['Disco']);
  assert.equal(e.tickets.length, 1);
  assert.equal(e.tickets[0].price, 6);
  assert.equal(e.lat, 41.39);
});

const listHtml = `<div class="dades"><h3><a href="detall/matinals_99400781691.html">Matinals</a></h3><dl><dt>On:</dt><dd><a>Ca l'Alier</a></dd><dt>Quan:</dt><dd>Del 12/12/2026 al 20/12/2026</dd><dt>Adreça:</dt><dd>Carrer de Pere IV 362 (Sant Martí)</dd></dl></div>`;
const detailHtml = `<script>loadmapdetall(41.4026,2.1880,'','x');</script><h1 class="title">Disseny Market</h1>
<div id="fitxa"><div class="img-destacada"><img src="https://img/x.jpg"></div><div class="entradeta"><p><strong>Artesania.</strong> La fira.</p></div>
<dl><dt>Districte:</dt><dd>Sant Martí</dd></dl></div>
<div id="horari"><table><tbody><tr><td></td><td class="content-info"><div>divendres</div></td><td class="content-info"><div>de 22.00 h a 05.00 h</div></td><td class="content-info"><div>Entrada general: 1,5 € · anticipada 12 €</div></td></tr></tbody></table></div>`;

test('Guia list and detail parse', () => {
  const [it] = parseList(listHtml);
  assert.equal(it.href, 'detall/matinals_99400781691.html');
  assert.equal(it.place, "Ca l'Alier");
  assert.deepEqual(parseWhen(it.when), { startDate: '2026-12-12', endDate: '2026-12-20' });
  const d = parseDetail(detailHtml);
  assert.equal(d.title, 'Disseny Market');
  assert.equal(d.lat, 41.4026);
  assert.equal(d.district, 'Sant Martí');
  assert.equal(d.summary, 'Artesania. La fira.');
  assert.equal(firstTime(d.schedule), '22:00');
  assert.equal(parsePrice(d.schedule).priceFrom, 1.5);
  assert.equal(parsePrice([{ price: 'Entrada Gratuïta' }]).free, true);
});

test('hard filters', () => {
  assert.equal(hiddenReason({ title: 'The Vibe', genres: ['Hits', 'Reggaeton'] }), 'reggaeton');
  assert.equal(hiddenReason({ title: 'Sunday', genres: ['Afro House'] }), 'afro');
  assert.equal(hiddenReason({ title: 'Saturday', venue: 'Arena Madre' }), 'gay venue');
  assert.equal(hiddenReason({ title: 'Techno all night', genres: ['Techno'], venue: 'Input' }), null);
  assert.equal(hiddenReason({ title: 'Exposició art urbà', genres: [] }), null);
});
