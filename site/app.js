// BCN Nights: picks for tonight and the week, ranked to Ashley & Bobby's taste.
// Everything personal (taste, home location, likes) is stored only on this phone (localStorage).

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = 'Europe/Madrid';

/* ------------------------------------------------------------------ profile */

const MUSIC = [
  ['deep house', 'Deep house'], ['techno', 'Techno'], ['melodic', 'Melodic techno'], ['house', 'House'],
  ['dubstep', 'Dubstep'], ['drum', 'Drum & bass'], ['electronic', 'Electronic'], ['disco', 'Disco & funk'],
  ['80s', '80s / 90s'], ['jazz', 'Jazz & soul'], ['rock', 'Rock'], ['indie', 'Indie & pop'],
  ['hip hop', 'Hip-hop & R&B'], ['latin', 'Latin & salsa'], ['flamenco', 'Flamenco & rumba'], ['classical', 'Classical'],
  ['commercial', 'Commercial / hits'],
];
const KINDS = [
  ['club', '🪩', 'Clubs & late nights', 'Dance until sunrise'],
  ['Music', '🎷', 'Live music & concerts', 'Gigs, jazz bars, orchestras'],
  ['Festival & street party', '🎉', 'Festivals & street parties', 'Festes, open-air, beer gardens'],
  ['Fair & market', '🛍️', 'Markets & fairs', 'Design markets, food, Christmas fairs'],
  ['Exhibition', '🖼️', 'Exhibitions & expos', 'Museums, galleries, expos'],
  ['Theatre, circus & dance', '🎭', 'Theatre, circus & dance', 'Shows and performances'],
  ['Cinema', '🎬', 'Cinema', 'Screenings and film cycles'],
  ['Tour & visit', '🚶', 'Tours & visits', 'Walks, routes, open buildings'],
];
const DISTANCES = [[2, '🚶', 'Walking distance', 'Within about 2 km'], [5, '🚇', 'Short metro ride', 'Within about 5 km'], [12, '🚕', 'Anywhere in the city', 'Up to 12 km'], [40, '🗺️', 'Barcelona area', "We'll travel for something great"]];

const DEFAULT_PROFILE = {
  music: ['deep house', 'techno', 'dubstep', 'melodic', 'house'],
  kinds: ['club', 'Music', 'Festival & street party', 'Fair & market', 'Exhibition'],
  minCrowdAge: 25,
  maxKm: 5,
  budget: 40,
  home: null, // { lat, lon, label } set in setup; falls back to DEFAULT_HOME
};
// Default home: Sant Antoni (rounded to ~100 m). Change it any time in setup.
const DEFAULT_HOME = { lat: 41.377, lon: 2.153, label: 'Home, Sant Antoni (08015)' };
const home = () => profile?.home || DEFAULT_HOME;

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('bcn:' + k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem('bcn:' + k, JSON.stringify(v)); },
};
let profile = store.get('profile', null);
let likes = store.get('likes', {}); // id -> 1 (love) | -1 (not for us)
let venueVotes = store.get('venueVotes', {}); // venue -> +n / -n
let saved = store.get('saved', {}); // id -> event snapshot

/* ------------------------------------------------------------------ data */

let DATA = null;
const state = { view: 'tonight', filter: 'all', day: null, showAll: false, mapDay: null, mapClubs: false };
let mapObj = null;

async function load() {
  try {
    const res = await fetch('data/events.json', { cache: 'no-cache' });
    DATA = await res.json();
  } catch {
    DATA = { events: [], generatedAt: null, sources: {} };
  }
  DATA.events.forEach(enrich);
}

function enrich(e) {
  if (e.kind === 'club') {
    e.startDate = e.start ? ymd(new Date(e.start)) : null;
    e.time = e.start ? hm(new Date(e.start)) : null;
    e.endTime = e.end ? hm(new Date(e.end)) : null;
    // A party that starts after midnight belongs to the previous night.
    if (e.start && Number(e.time.slice(0, 2)) < 6) e.startDate = ymd(new Date(new Date(e.start).getTime() - 7 * 36e5));
    e.endDate = e.startDate;
  } else {
    const m = (e.schedule || []).map((r) => r.hours).join(' ').match(/a (\d{1,2})[.:](\d{2})/);
    e.endTime = m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
  }
  e.span = e.startDate && e.endDate ? Math.round((Date.parse(e.endDate) - Date.parse(e.startDate)) / 864e5) : 0;
  e.hay = [e.title, e.description, ...(e.genres || []), ...(e.tags || [])].join(' ').toLowerCase();
  e.glyph = glyphFor(e);
}

const ymd = (d) => d.toLocaleDateString('en-CA', { timeZone: TZ });
const hm = (d) => d.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const todayStr = () => ymd(new Date());
const addDays = (s, n) => ymd(new Date(Date.parse(s + 'T12:00:00Z') + n * 864e5));
const onDay = (e, d) => e.startDate && e.startDate <= d && (e.endDate || e.startDate) >= d;

function glyphFor(e) {
  if (e.kind === 'club') return /disco|80|90|funk/.test(e.hay) ? '🪩' : /house|techno|electr/.test(e.hay) ? '🎧' : '🪩';
  return ({ Music: '🎷', 'Festival & street party': '🎉', 'Fair & market': '🛍️', Exhibition: '🖼️', 'Theatre, circus & dance': '🎭', Cinema: '🎬', 'Tour & visit': '🚶' })[e.category] || '✨';
}

/* ------------------------------------------------------------------ ranking */

function km(e) {
  if (e.lat == null || e.lon == null) return null;
  const h = home();
  const R = 6371, rad = Math.PI / 180;
  const dLat = (e.lat - h.lat) * rad, dLon = (e.lon - h.lon) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(h.lat * rad) * Math.cos(e.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
const travel = (d) => (d == null ? null : d < 1.4 ? `${Math.max(3, Math.round(d * 13))} min walk` : `~${Math.round(d * 3.2 + 9)} min by metro/taxi`);

function score(e) {
  const why = [];
  let s = 48;
  const music = MUSIC.filter(([k]) => profile.music.includes(k) && e.hay.includes(k.split(' ')[0] === 'deep' ? 'deep' : k));
  if (music.length) { s += Math.min(34, 18 + music.length * 8); why.push(`plays ${music.map((m) => m[1].toLowerCase()).slice(0, 2).join(' & ')}`); }
  const kindKey = e.kind === 'club' ? 'club' : e.category;
  if (profile.kinds.includes(kindKey)) { s += 12; } else { s -= 14; }

  if (e.kind === 'club') {
    if (e.minAge >= 30) { s += 16; why.push(`grown-up crowd (${e.minAge}+)`); }
    else if (e.minAge >= profile.minCrowdAge) { s += 9; why.push(`${e.minAge}+ crowd`); }
    else if (e.minAge != null && e.minAge <= 18) { s -= 14; }
    else if (e.minAge != null && e.minAge < profile.minCrowdAge) { s -= 6; }
    if (/student|erasmus|universit|fin de clases|uni party/.test(e.hay)) s -= 22;
  }
  if (/infant|nens i nenes|familiar|families|children|kids|niños/.test(e.hay)) s -= 30;

  const d = km(e);
  if (d != null) {
    // Distance matters a lot: inside your range is a boost, outside it drops fast.
    if (d <= Math.min(1.5, profile.maxKm)) { s += 14; why.push('right around the corner'); }
    else if (d <= profile.maxKm) { s += 9; why.push(`within ${profile.maxKm} km`); }
    else s -= Math.min(45, 12 + (d - profile.maxKm) * 9);
  }
  if (e.priceFrom != null && e.priceFrom > profile.budget) s -= 12;
  if (e.free) { s += 3; why.push('free entry'); }
  if (e.tickets?.some((t) => drinkIncluded(t))) { s += 4; why.push('drink included option'); }
  if (e.soldOut) s -= 25;

  const v = venueVotes[e.venue] || 0;
  if (v > 0) { s += 15; why.push(`you liked ${e.venue}`); }
  if (likes[e.id] === 1) s += 20;
  return { score: Math.max(3, Math.min(99, Math.round(s))), why, km: d };
}

const drinkIncluded = (t) => /(\+|con|amb|with|incl)[^,]*(copa|cerveza|cava|drink|consumici|bebida|refresco|beer|cocktail|cóctel|chupito|shot|beguda)|(copa|drink|consumici|bebida)[^,]*incl/i.test(`${t.name} ${t.description}`);

function visible(e) {
  if (likes[e.id] === -1) return false;
  if ((venueVotes[e.venue] || 0) <= -2) return false;
  return true;
}

function ranked(list) {
  return list.filter(visible).map((e) => ({ e, ...score(e) })).sort((a, b) => b.score - a.score);
}

/* ------------------------------------------------------------------ formatting */

const DRESS = {
  arreglado: ['Dress up', 'Smart: shirt or nice top, no sportswear or flip-flops'],
  elegante: ['Elegant', 'Proper smart: think dinner-out outfit'],
  casual: ['Casual', 'Relaxed, wear what you like'],
  'smart casual': ['Smart casual', 'Nice jeans and a good shirt or top'],
  informal: ['Casual', 'Relaxed, wear what you like'],
};
function dress(e) {
  if (e.dressCode) {
    const k = e.dressCode.toLowerCase().trim();
    const hit = DRESS[k] || Object.entries(DRESS).find(([kk]) => k.includes(kk))?.[1];
    return hit ? { label: hit[0], note: hit[1], sure: true } : { label: cap(e.dressCode), note: 'As stated by the venue', sure: true };
  }
  if (e.kind === 'club') return { label: 'Smart casual', note: 'Usual in Barcelona clubs: no sportswear, no flip-flops', sure: false };
  if (/gala|òpera|opera|liceu|palau de la música/i.test(e.hay + e.venue)) return { label: 'Smart', note: 'Usually people dress up a bit', sure: false };
  return { label: 'Casual', note: 'Come as you are', sure: false };
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const euro = (n) => (n == null ? '' : n === 0 ? 'Free' : `€${Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',')}`);
function priceLabel(e) {
  if (e.free) return 'Free';
  if (e.priceFrom != null) return `from ${euro(e.priceFrom)}`;
  return null;
}
function whenLabel(e, day) {
  const t = e.time ? (e.endTime ? `${e.time}–${e.endTime}` : e.time) : null;
  if (e.span > 1 && !t) return `Until ${fmtDate(e.endDate, { day: 'numeric', month: 'short' })}`;
  if (day && e.startDate !== day && e.kind !== 'club') return t ? `${t} · until ${fmtDate(e.endDate, { day: 'numeric', month: 'short' })}` : 'All week';
  return t || 'See times';
}
const fmtDate = (s, o) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
const ringColor = (p) => (p >= 80 ? 'var(--mint)' : p >= 60 ? 'var(--amber)' : 'var(--pink)');
const ring = (p) => `<div class="ring" style="--p:${p};--c:${ringColor(p)}"><span>${p}</span></div>`;
const PALETTES = [['#ff3d8b', '#8b5cff', '#ffb547'], ['#3ee6b0', '#2b6bff', '#8b5cff'], ['#ffb547', '#ff3d8b', '#5b2bff'], ['#00d4ff', '#8b5cff', '#ff3d8b']];
function artStyle(e) {
  if (e.image) return `background-image:url('${esc(e.image)}')`;
  const p = PALETTES[[...e.id].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTES.length];
  return `--a1:${p[0]};--a2:${p[1]};--a3:${p[2]}`;
}

function chipsFor(e, r, compact) {
  const c = [];
  if (r.km != null) c.push(`<span class="chip">${r.km < 1 ? Math.round(r.km * 1000) + ' m' : r.km.toFixed(1) + ' km'}</span>`);
  const p = priceLabel(e);
  if (p) c.push(`<span class="chip ${e.free ? 'ok' : ''}">${p}</span>`);
  if (e.minAge) c.push(`<span class="chip ${e.minAge >= profile.minCrowdAge ? 'ok' : e.minAge <= 18 ? 'warn' : ''}">${e.minAge}+</span>`);
  if (e.tickets?.some(drinkIncluded)) c.push('<span class="chip ok">🍸 drink incl.</span>');
  const g = (e.genres || []).slice(0, compact ? 1 : 2);
  g.forEach((x) => c.push(`<span class="chip hot">${esc(x)}</span>`));
  if (!g.length && e.kind !== 'club') c.push(`<span class="chip ghost">${esc(e.category)}</span>`);
  if (e.soldOut) c.push('<span class="chip warn">Sold out</span>');
  return c.join('');
}

/* ------------------------------------------------------------------ views */

const app = $('#app');

function render() {
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.view === state.view));
  const h = new Date().toLocaleString('en-GB', { timeZone: TZ, hour: 'numeric', hour12: false });
  $('#greeting').textContent = h < 6 ? 'Still up?' : h < 13 ? 'Good morning' : h < 20 ? 'Good afternoon' : 'Good evening';
  if (mapObj) { mapObj.remove(); mapObj = null; }
  document.body.classList.toggle('on-map', state.view === 'map');
  if (state.view === 'tonight') renderTonight();
  else if (state.view === 'week') renderWeek();
  else if (state.view === 'map') renderMap();
  else renderSaved();
  window.scrollTo({ top: 0 });
}

function filterPills(list) {
  const groups = [['all', 'All'], ['club', 'Clubs'], ['Music', 'Live music'], ['culture', 'Culture'], ['out', 'Festivals & markets']];
  const count = (k) => list.filter((x) => match(x.e, k)).length;
  return `<div class="pills">${groups.map(([k, l]) => `<button class="pill ${state.filter === k ? 'on' : ''}" data-filter="${k}">${l}<span class="n">${count(k)}</span></button>`).join('')}</div>`;
}
function match(e, k) {
  if (k === 'all') return true;
  if (k === 'club') return e.kind === 'club';
  if (k === 'Music') return e.category === 'Music';
  if (k === 'culture') return ['Exhibition', 'Theatre, circus & dance', 'Cinema', 'Tour & visit'].includes(e.category);
  if (k === 'out') return ['Festival & street party', 'Fair & market'].includes(e.category);
  return true;
}

// Best few, one per venue so the picks are genuinely different nights out.
function picks(list, n = 3) {
  const out = [], venues = new Set();
  for (const x of list) {
    const v = (x.e.venue || x.e.title).toLowerCase();
    if (venues.has(v) || x.score < 45) continue;
    venues.add(v); out.push(x);
    if (out.length === n) break;
  }
  return out;
}

function browseSection(all, day, label) {
  if (!state.showAll) {
    return all.length > 3 ? `<button class="more" data-more>Browse all ${all.length} ${label}</button>` : '';
  }
  const list = all.filter((x) => match(x.e, state.filter));
  return `<section class="section"><div class="section-head"><h2>Everything ${label}</h2><span class="sub">best match first</span></div>
    ${filterPills(all)}
    ${list.length ? `<div class="list" style="margin-top:10px">${list.slice(0, 300).map((x) => listCard(x, day)).join('')}</div>` : emptyState()}
    <button class="more" data-less>Hide the full list</button></section>`;
}

// Tonight = club nights for today + city events today that start in the evening (or are still on).
function tonightPool() {
  const day = todayStr();
  const nowHM = hm(new Date());
  return DATA.events.filter((e) => {
    if (!onDay(e, day)) return false;
    if (e.kind === 'club') return !e.end || Date.parse(e.end) > Date.now();
    if (e.span > 3) return false; // long-running expos go in "this week"
    return !e.time || e.time >= '17:00' || (e.endTime && e.endTime > nowHM);
  });
}
const dayPool = (d) => (d === todayStr() ? tonightPool() : DATA.events.filter((e) => onDay(e, d) && (e.kind === 'club' || e.span <= 3)));

function renderMap() {
  const t = todayStr();
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i));
  if (!state.mapDay || !days.includes(state.mapDay)) state.mapDay = t;
  const all = ranked(dayPool(state.mapDay)).filter((x) => x.e.lat != null && (!state.mapClubs || x.e.kind === 'club'));
  const shown = all.slice(0, 80);
  const topIds = new Set(picks(all).map((x) => x.e.id));
  app.innerHTML = `
    <div class="days">${days.map((d, i) => `<button class="day ${d === state.mapDay ? 'on' : ''}" data-mapday="${d}"><div class="dw">${i === 0 ? 'Tonight' : fmtDate(d, { weekday: 'short' })}</div><div class="dn">${fmtDate(d, { day: 'numeric' })}</div><div class="dc">${fmtDate(d, { month: 'short' })}</div></button>`).join('')}</div>
    <div class="pills">
      <button class="pill ${state.mapClubs ? '' : 'on'}" data-mapclubs="0">Everything</button>
      <button class="pill ${state.mapClubs ? 'on' : ''}" data-mapclubs="1">Clubs only</button>
      <span class="map-legend"><i style="background:var(--mint)"></i>great <i style="background:var(--amber)"></i>good <i style="background:var(--pink)"></i>meh</span>
    </div>
    <div id="map" class="bigmap"></div>
    <p class="footer-note">${shown.length} on the map · numbers are your top picks · 🏠 is home</p>`;
  if (!window.L) { $('#map').innerHTML = '<div class="empty">Map could not load. Check your connection.</div>'; return; }
  const h = home();
  mapObj = L.map('map', { zoomControl: false, attributionControl: true }).setView([h.lat, h.lon], 14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(mapObj);
  L.marker([h.lat, h.lon], { icon: L.divIcon({ className: 'pin-home', html: '🏠', iconSize: [34, 34] }), zIndexOffset: 1000 }).addTo(mapObj);
  let rank = 0;
  const bounds = [[h.lat, h.lon]];
  for (const x of [...shown].reverse()) {
    const { e } = x;
    const top = topIds.has(e.id);
    const label = top ? [...topIds].indexOf(e.id) + 1 : '';
    const icon = L.divIcon({
      className: 'pin-wrap',
      html: `<div class="pin ${top ? 'pin-top' : ''} ${e.kind === 'club' ? 'club' : ''}" style="--c:${ringColor(x.score)}">${label || (e.kind === 'club' ? '♪' : '')}</div>`,
      iconSize: top ? [34, 34] : [22, 22],
    });
    const m = L.marker([e.lat, e.lon], { icon, zIndexOffset: top ? 900 : x.score }).addTo(mapObj);
    m.bindPopup(`<div class="pop"><div class="pop-when">${esc(whenLabel(e, state.mapDay))}</div><b>${esc(e.title)}</b><div class="pop-venue">${esc(e.venue || '')}${x.km != null ? ` · ${x.km.toFixed(1)} km` : ''}</div><div class="pop-meta">${ring(x.score)}<span>${esc(priceLabel(e) || '')}${e.minAge ? ` · ${e.minAge}+` : ''}</span></div><button class="btn primary pop-btn" data-open="${esc(e.id)}">Details &amp; directions</button></div>`, { closeButton: false, maxWidth: 260 });
    if (x.km == null || x.km < 4) bounds.push([e.lat, e.lon]);
    rank++;
  }
  mapObj.on('popupopen', (ev) => {
    const b = ev.popup.getElement().querySelector('[data-open]');
    if (b) b.onclick = () => openEvent(b.dataset.open);
  });
  if (bounds.length > 1) mapObj.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
  setTimeout(() => mapObj && mapObj.invalidateSize(), 60);
}

function renderTonight() {
  const all = ranked(tonightPool());
  const top = picks(all);
  const dayName = new Date().toLocaleDateString('en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });

  app.innerHTML = `
    <p class="lede"><b>${dayName}.</b> ${top.length ? `Your ${top.length === 1 ? 'pick' : `top ${top.length}`} for tonight, out of ${all.length} things on.` : ''}</p>
    ${top.length ? `<div class="rail">${top.map((x, i) => heroCard(x, i + 1)).join('')}</div>` : emptyState()}
    ${browseSection(all, null, 'tonight')}
    ${footer()}`;
}

function renderWeek() {
  const t = todayStr();
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i + 1));
  if (!state.day || !days.includes(state.day)) state.day = days[0];
  const all = ranked(DATA.events.filter((e) => onDay(e, state.day) && (e.kind === 'club' || e.span <= 3)));
  const top = picks(all);
  const ongoing = picks(ranked(DATA.events.filter((e) => e.kind !== 'club' && e.span > 3 && e.endDate >= t)), 3);
  const label = fmtDate(state.day, { weekday: 'long', day: 'numeric', month: 'long' });
  const weekday = fmtDate(state.day, { weekday: 'long' });

  app.innerHTML = `
    <div class="days">${days.map((d) => `<button class="day ${d === state.day ? 'on' : ''}" data-day="${d}"><div class="dw">${fmtDate(d, { weekday: 'short' })}</div><div class="dn">${fmtDate(d, { day: 'numeric' })}</div><div class="dc">${fmtDate(d, { month: 'short' })}</div></button>`).join('')}</div>
    <section class="section"><div class="section-head"><h2>${label}</h2><span class="sub">${top.length ? `your top ${top.length}` : ""}</span></div>
      ${top.length ? `<div class="list">${top.map((x) => listCard(x, state.day)).join('')}</div>` : emptyState()}
    </section>
    ${browseSection(all, state.day, 'on ' + weekday)}
    ${ongoing.length ? `<section class="section"><div class="section-head"><h2>Worth a visit this week</h2><span class="sub">exhibitions &amp; markets</span></div>
      <div class="list">${ongoing.map((x) => listCard(x, t)).join('')}</div></section>` : ''}
    ${footer()}`;
}

function renderSaved() {
  const t = todayStr();
  const ids = Object.keys(saved);
  const list = ids.map((id) => DATA.events.find((e) => e.id === id) || saved[id]).filter((e) => e && (e.endDate || e.startDate) >= t);
  const r = list.map((e) => ({ e, ...score(e) })).sort((a, b) => (a.e.startDate || '').localeCompare(b.e.startDate || ''));
  app.innerHTML = `<section class="section"><div class="section-head"><h2>Saved</h2><span class="sub">${r.length}</span></div>
    ${r.length ? `<div class="list">${r.map((x) => listCard(x)).join('')}</div>` : '<div class="empty"><div class="big">♥</div>Tap ♥ on anything you like the look of and it lands here.</div>'}</section>${footer()}`;
}

function heroCard(x, rank) {
  const { e } = x;
  return `<button class="hero" data-id="${esc(e.id)}">
    <div class="img ${e.image ? '' : 'art'}" style="${artStyle(e)}">${e.image ? '' : `<div class="glyph">${e.glyph}</div>`}</div>
    <div class="rank">#${rank} tonight</div>
    <div class="match">${ring(x.score)}</div>
    <div class="body">
      <div class="when" style="color:var(--amber);font-weight:600;font-size:13px;text-transform:uppercase;letter-spacing:.03em">${esc(whenLabel(e, todayStr()))}</div>
      <h3>${esc(e.title)}</h3>
      <div class="venue">${esc(e.venue || '')}${x.km != null ? ` · ${esc(travel(x.km))}` : ''}</div>
      <div class="meta">${chipsFor(e, x)}</div>
    </div></button>`;
}

function listCard(x, day) {
  const { e } = x;
  const dayLbl = !day && e.startDate ? fmtDate(e.startDate, { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' : '';
  return `<button class="card" data-id="${esc(e.id)}">
    <div class="thumb ${e.image ? '' : 'art'}" style="${artStyle(e)}">${e.image ? '' : `<div class="glyph">${e.glyph}</div>`}</div>
    <div style="min-width:0">
      <div class="when">${dayLbl}${esc(whenLabel(e, day || todayStr()))}</div>
      <h4>${esc(e.title)}</h4>
      <div class="venue">${esc(e.venue || e.district || '')}</div>
      <div class="meta">${chipsFor(e, x, true)}</div>
    </div>
    ${ring(x.score)}
  </button>`;
}

function emptyState() {
  return `<div class="empty"><div class="big">🌙</div>Nothing here right now.<br>Try another filter or day.</div>`;
}

function footer() {
  const g = DATA.generatedAt ? new Date(DATA.generatedAt).toLocaleString('en-GB', { timeZone: TZ, weekday: 'short', hour: '2-digit', minute: '2-digit' }) : 'never';
  const hidden = Object.values(DATA.hidden || {}).reduce((a, b) => a + b, 0);
  return `<p class="footer-note">Updated ${g} · from the <a href="https://guia.barcelona.cat" target="_blank" rel="noopener">Ajuntament agenda</a> &amp; <a href="https://wepartynow.com/en/es/barcelona" target="_blank" rel="noopener">WePartyNow</a>${hidden ? `<br>${hidden} listings hidden (gay venues, reggaeton, afro)` : ''}</p>`;
}

/* ------------------------------------------------------------------ detail sheet */

function openEvent(id) {
  const e = DATA.events.find((x) => x.id === id) || saved[id];
  if (!e) return;
  const r = score(e);
  const d = dress(e);
  const dateLbl = e.startDate ? fmtDate(e.startDate, { weekday: 'long', day: 'numeric', month: 'long' }) + (e.span > 0 ? ` – ${fmtDate(e.endDate, { day: 'numeric', month: 'long' })}` : '') : '';
  const maps = e.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${e.lat},${e.lon}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((e.venue || '') + ' ' + (e.address || '') + ' Barcelona')}`;
  const tiers = (e.tickets || []).filter((t) => t.price != null);
  const isSaved = !!saved[e.id];

  openSheet(`
    <div class="grab"></div>
    <button class="close" data-close aria-label="Close">✕</button>
    <div class="cover ${e.image ? '' : 'art'}" style="${artStyle(e)}">${e.image ? '' : `<div class="glyph" style="font-size:96px">${e.glyph}</div>`}</div>
    <div class="inner">
      <div style="display:flex;gap:14px;align-items:flex-start;justify-content:space-between">
        <div><div class="when" style="color:var(--amber);font-weight:600;font-size:13px;text-transform:uppercase">${esc(dateLbl)}</div>
        <h2>${esc(e.title)}</h2>
        <div class="src">${esc(e.category)} · via ${esc(e.source)}</div></div>
        ${ring(r.score)}
      </div>
      ${r.why.length ? `<div class="why">✨ <b>Why it's a match:</b> ${esc(r.why.join(', '))}.</div>` : ''}
      <div class="facts">
        <div class="fact"><div class="k">When</div><div class="v">${esc(e.time ? (e.endTime ? `${e.time} – ${e.endTime}` : e.time) : 'See schedule')}</div>${e.endTime && e.endTime < (e.time || '') ? '<div class="s">Ends next morning</div>' : ''}</div>
        <div class="fact"><div class="k">Entry</div><div class="v">${esc(priceLabel(e) || 'Not listed')}</div>${e.minAge ? `<div class="s">Age ${e.minAge}+</div>` : ''}</div>
        <div class="fact"><div class="k">What to wear</div><div class="v">${esc(d.label)}</div><div class="s">${esc(d.note)}${d.sure ? '' : ' (our guess)'}</div></div>
        <div class="fact"><div class="k">Getting there</div><div class="v">${r.km != null ? `${r.km.toFixed(1)} km` : '—'}</div><div class="s">${esc(travel(r.km) || 'No map location listed')}</div></div>
        <div class="fact wide"><div class="k">Where</div><div class="v">${esc(e.venue || '')}</div><div class="s">${esc([e.address, e.district].filter(Boolean).join(' · '))}</div></div>
      </div>
      ${(e.genres || []).length ? `<div class="meta">${e.genres.map((g) => `<span class="chip hot">${esc(g)}</span>`).join('')}</div>` : ''}
      ${tiers.length ? `<h3>Ticket options</h3><div class="tiers">${tiers.map((t) => `
        <div class="tier ${drinkIncluded(t) ? 'drink' : ''}"><div><div class="tn">${drinkIncluded(t) ? '🍸 ' : ''}${esc(t.name)}</div>${t.description && t.description !== t.name ? `<div class="td">${esc(t.description)}</div>` : ''}${t.until ? `<div class="td">On sale until ${esc(new Date(t.until).toLocaleString('en-GB', { timeZone: TZ, weekday: 'short', hour: '2-digit', minute: '2-digit' }))}</div>` : ''}</div><div class="tp">${euro(t.price)}</div></div>`).join('')}</div>` : ''}
      ${(e.schedule || []).length ? `<h3>Schedule &amp; prices</h3><div class="tiers">${e.schedule.map((s) => `<div class="tier"><div><div class="tn">${esc(s.days || '')}</div><div class="td">${esc(s.hours || '')}</div></div><div class="td" style="text-align:right;max-width:50%">${esc(s.price || '')}</div></div>`).join('')}</div>` : ''}
      ${e.description ? `<h3>About</h3><p class="desc">${esc(e.description)}</p>` : ''}
      <h3>Is this your kind of thing?</h3>
      <div class="feedback">
        <button class="btn ${likes[e.id] === 1 ? 'on' : ''}" data-vote="1" data-id="${esc(e.id)}">👍 Love it</button>
        <button class="btn" data-vote="-1" data-id="${esc(e.id)}">👎 Not for us</button>
      </div>
      <div class="actions">
        <button class="btn small" data-save="${esc(e.id)}" aria-label="Save">${isSaved ? '♥' : '♡'}</button>
        <a class="btn" href="${maps}" target="_blank" rel="noopener">Directions</a>
        <a class="btn primary" href="${esc(e.ticketUrl || e.url)}" target="_blank" rel="noopener">${e.kind === 'club' ? 'Tickets' : 'More info'}</a>
      </div>
    </div>`);
}

function openSheet(html) {
  const sh = $('#sheet');
  sh.innerHTML = html;
  sh.hidden = false;
  $('#backdrop').hidden = false;
  sh.scrollTop = 0;
  document.body.style.overflow = 'hidden';
}
function closeSheet() {
  $('#sheet').hidden = true;
  $('#backdrop').hidden = true;
  document.body.style.overflow = '';
}

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

/* ------------------------------------------------------------------ setup wizard */

let draft = null;
let wizardFirst = false;
let step = 0;
const STEPS = 5;

function openWizard(first = false) {
  wizardFirst = first;
  draft = structuredClone(profile || DEFAULT_PROFILE);
  step = 0;
  renderWizard(first);
}

function renderWizard(first) {
  const dots = `<div class="step-dots">${Array.from({ length: STEPS }, (_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>`;
  const views = [
    () => `<h2>${first ? 'Hola! What music gets you moving?' : 'What music gets you moving?'}</h2>
      <p class="q">These get ranked higher. Nothing else is hidden, so you'll still see everything else.</p>
      <div class="opts">${MUSIC.map(([k, l]) => `<button class="opt ${draft.music.includes(k) ? 'on' : ''}" data-music="${k}">${l}</button>`).join('')}</div>
      <div class="locked">🔒 <b>Always hidden:</b> gay bars &amp; clubs, reggaeton, afro &amp; African techno.</div>`,
    () => `<h2>What kind of nights out?</h2><p class="q">Pick as many as you like.</p>
      <div class="opt-list">${KINDS.map(([k, em, t, s]) => `<button class="opt-row ${draft.kinds.includes(k) ? 'on' : ''}" data-kind="${esc(k)}"><span class="e">${em}</span><span><div class="t">${t}</div><div class="s">${s}</div></span></button>`).join('')}</div>`,
    () => `<h2>The crowd</h2><p class="q">Clubs list a minimum age. Higher means fewer student nights. We'll favour parties at or above this.</p>
      <div class="range-val" id="ageVal">${draft.minCrowdAge}+ <small>crowd</small></div>
      <input class="range" type="range" min="18" max="40" step="1" value="${draft.minCrowdAge}" data-age />
      <p class="q" style="margin-top:14px">Budget per person</p>
      <div class="range-val" id="budVal">€${draft.budget} <small>max entry</small></div>
      <input class="range" type="range" min="0" max="100" step="5" value="${draft.budget}" data-budget />`,
    () => `<h2>How far will you go?</h2><p class="q">Closer things get a boost. Further ones still show up.</p>
      <div class="opt-list">${DISTANCES.map(([v, em, t, s]) => `<button class="opt-row ${draft.maxKm === v ? 'on' : ''}" data-km="${v}"><span class="e">${em}</span><span><div class="t">${t}</div><div class="s">${s}</div></span></button>`).join('')}</div>`,
    () => `<h2>Where's home?</h2><p class="q">Used only to work out distances. It stays on this phone.</p>
      <input class="field" id="addr" placeholder="Street and number, Barcelona" autocomplete="street-address" />
      <div class="suggest" id="sugg"></div>
      <button class="btn" style="width:100%;margin-top:10px" data-geo>📍 Use my current location</button>
      <div class="home-ok">✓ ${esc((draft.home || DEFAULT_HOME).label)}${draft.home ? '' : ' (default)'}</div>`,
  ];
  openSheet(`<div class="grab"></div><div class="wizard">${dots}${views[step]()}
    <div class="wizard-nav">
      ${step > 0 ? '<button class="btn small" data-wiz="back">Back</button>' : first ? '' : '<button class="btn small" data-close>Cancel</button>'}
      <button class="btn primary" data-wiz="next">${step === STEPS - 1 ? "Let's go" : 'Next'}</button>
    </div></div>`);
}

let geoTimer;
async function searchAddress(q) {
  if (q.length < 4) return;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=4&countrycodes=es&viewbox=2.05,41.47,2.25,41.32&bounded=1&q=${encodeURIComponent(q + ', Barcelona')}`;
  try {
    const res = await fetch(url, { headers: { 'accept-language': 'en' } });
    const hits = await res.json();
    $('#sugg').innerHTML = hits.map((h) => `<button data-pick='${esc(JSON.stringify({ lat: +h.lat, lon: +h.lon, label: h.display_name.split(',').slice(0, 3).join(',') }))}'>${esc(h.display_name.split(',').slice(0, 4).join(','))}</button>`).join('') || '<div class="q" style="color:var(--muted);font-size:13px">No match yet, keep typing…</div>';
  } catch { /* offline */ }
}

/* ------------------------------------------------------------------ events */

document.addEventListener('click', (ev) => {
  const t = ev.target.closest('button, a');
  if (!t) { if (ev.target.id === 'backdrop') closeSheet(); return; }
  const d = t.dataset;
  if (d.view) { state.view = d.view; state.filter = 'all'; state.showAll = false; render(); }
  else if (d.filter) { const y = window.scrollY; state.filter = d.filter; render(); window.scrollTo({ top: y }); }
  else if (d.day) { state.day = d.day; state.showAll = false; render(); }
  else if (d.mapday) { state.mapDay = d.mapday; render(); }
  else if (d.mapclubs) { state.mapClubs = d.mapclubs === '1'; render(); }
  else if (d.more !== undefined) { state.showAll = true; render(); setTimeout(() => document.querySelector('.pills')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); }
  else if (d.less !== undefined) { state.showAll = false; state.filter = 'all'; render(); }
  else if (d.id && (t.classList.contains('hero') || t.classList.contains('card'))) openEvent(d.id);
  else if (d.close !== undefined) closeSheet();
  else if (d.save) {
    const e = DATA.events.find((x) => x.id === d.save);
    if (saved[d.save]) delete saved[d.save]; else if (e) saved[d.save] = e;
    store.set('saved', saved);
    t.textContent = saved[d.save] ? '♥' : '♡';
    toast(saved[d.save] ? 'Saved' : 'Removed');
  } else if (d.vote) {
    const e = DATA.events.find((x) => x.id === d.id) || saved[d.id];
    const v = Number(d.vote);
    likes[d.id] = v;
    if (e?.venue) venueVotes[e.venue] = (venueVotes[e.venue] || 0) + v;
    store.set('likes', likes); store.set('venueVotes', venueVotes);
    if (v < 0) { closeSheet(); toast(`Got it. Fewer like this${venueVotes[e?.venue] <= -2 ? `, and ${e.venue} is hidden` : ''}.`); render(); }
    else { t.classList.add('on'); toast(`Noted. More from ${e?.venue || 'places like this'}.`); }
  }
  // wizard
  else if (d.music) { const i = draft.music.indexOf(d.music); i >= 0 ? draft.music.splice(i, 1) : draft.music.push(d.music); t.classList.toggle('on'); }
  else if (d.kind) { const i = draft.kinds.indexOf(d.kind); i >= 0 ? draft.kinds.splice(i, 1) : draft.kinds.push(d.kind); t.classList.toggle('on'); }
  else if (d.km) { draft.maxKm = Number(d.km); document.querySelectorAll('[data-km]').forEach((b) => b.classList.toggle('on', b === t)); }
  else if (d.pick) { draft.home = JSON.parse(d.pick); renderWizard(wizardFirst); }
  else if (d.geo !== undefined) {
    t.textContent = 'Finding you…';
    navigator.geolocation.getCurrentPosition(
      (p) => { draft.home = { lat: p.coords.latitude, lon: p.coords.longitude, label: 'Current location' }; renderWizard(wizardFirst); },
      () => { t.textContent = "Couldn't get location. Type your address instead"; },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  } else if (d.wiz === 'back') { step--; renderWizard(wizardFirst); }
  else if (d.wiz === 'next') {
    if (step < STEPS - 1) { step++; renderWizard(wizardFirst); }
    else { profile = draft; store.set('profile', profile); closeSheet(); render(); toast('All set. Your picks are updated.'); }
  }
});

document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.dataset.age !== undefined) { draft.minCrowdAge = Number(t.value); $('#ageVal').innerHTML = `${t.value}+ <small>crowd</small>`; }
  if (t.dataset.budget !== undefined) { draft.budget = Number(t.value); $('#budVal').innerHTML = `€${t.value} <small>max entry</small>`; }
  if (t.id === 'addr') { clearTimeout(geoTimer); geoTimer = setTimeout(() => searchAddress(t.value.trim()), 450); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
$('#backdrop').addEventListener('click', closeSheet);
$('#settingsBtn').addEventListener('click', () => openWizard(false));

/* ------------------------------------------------------------------ boot */

(async function boot() {
  await load();
  $('#tabbar').hidden = false;
  const firstRun = !profile;
  if (firstRun) profile = structuredClone(DEFAULT_PROFILE); // render behind the wizard with sensible defaults
  render();
  if (firstRun) openWizard(true);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
