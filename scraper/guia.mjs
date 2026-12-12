// Helpers for the Ajuntament agenda (the same data Guia BCN shows).
// Text formats: "Entrada general: 12 €", "de 10.00 h a 20.00 h", "a les 21.00 h".

export function parsePrice(schedule) {
  const text = schedule.map((r) => r.price).filter(Boolean).join(' · ');
  if (!text) return { priceText: '', priceFrom: null, free: false };
  const free = /gratu|lliure|free/i.test(text) && !/\d+(?:[.,]\d+)?\s*€/.test(text);
  const nums = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*€/g)].map((m) => Number(m[1].replace(',', '.')));
  const from = [...text.matchAll(/de:?\s*(\d+(?:[.,]\d+)?)\s*a\s*\d/g)].map((m) => Number(m[1].replace(',', '.')));
  const all = [...nums, ...from];
  return { priceText: text, priceFrom: all.length ? Math.min(...all) : free ? 0 : null, free };
}

// First "HH.MM h" in the hours column, used as an approximate start time.
export function firstTime(schedule) {
  for (const r of schedule) {
    const m = (r.hours || '').match(/(\d{1,2})[.:](\d{2})/);
    if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  }
  return null;
}
