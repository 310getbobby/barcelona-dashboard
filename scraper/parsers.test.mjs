import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEventPage } from './wepartynow.mjs';
import { parsePrice, firstTime } from './guia.mjs';
import { parseTimetable, toEvent } from './opendata.mjs';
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

const timetable = '<table class="timetable-table"><tr class="timetable-header"><th>Dies</th></tr><tr><td class="timetable-day" rowspan=2><div>Divendres</div></td><td class="timetable-hour"><div>a les 20.00&nbsp;h</div></td><td class="timetable-price" rowspan=2><div>Entrada general: 12 € · anticipada 9,50 €</div></td><td class="timetable-description"><div><p>Taller</p></div></td></tr><tr><td class="timetable-hour"><div>a les 21.00&nbsp;h</div></td><td class="timetable-description"><div><p>Ball</p></div></td></tr></table>';

test('Open data agenda rows become events', () => {
  const rows = parseTimetable(timetable);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].days, 'Divendres');
  assert.equal(firstTime(rows), '20:00');
  assert.equal(parsePrice(rows).priceFrom, 9.5);
  assert.equal(parsePrice([{ price: 'Entrada Gratuïta' }]).free, true);
  assert.equal(parsePrice([{ price: 'Entrada general de: 25 a 180 €' }]).priceFrom, 25);
  const e = toEvent({ register_id: '\uFEFF99400027663', name: 'Jazz a la plaça', paths: 'Agenda >> Música|Agenda >> Música >> Jazz', lat: '41.38', lon: '2.17', start_date: '2026-12-12T12:00:00', end_date: '2026-12-12T12:00:00', timetable, vals: "Web venda d'entrades=https://x.cat" });
  assert.equal(e.id, 'bcn:99400027663');
  assert.equal(e.category, 'Music');
  assert.deepEqual(e.genres, ['Jazz']);
  assert.equal(e.ticketUrl, 'https://x.cat');
  assert.equal(e.url, 'https://guia.barcelona.cat/ca/detall/event_99400027663.html');
  assert.equal(toEvent({ register_id: '1', name: 'Curs', paths: 'Agenda >> Cursos i tallers' }), null);
  assert.equal(toEvent({ register_id: '2', name: 'X', paths: 'Agenda >> Exposicions', lat: '-0.001', lon: '-1.4' }).lat, null);
});

test('hard filters', () => {
  assert.equal(hiddenReason({ title: 'The Vibe', genres: ['Hits', 'Reggaeton'] }), 'reggaeton');
  assert.equal(hiddenReason({ title: 'Sunday', genres: ['Afro House'] }), 'afro');
  assert.equal(hiddenReason({ title: 'Saturday', venue: 'Arena Madre' }), 'gay venue');
  assert.equal(hiddenReason({ title: 'Techno all night', genres: ['Techno'], venue: 'Input' }), null);
  assert.equal(hiddenReason({ title: 'Exposició art urbà', genres: [] }), null);
});
