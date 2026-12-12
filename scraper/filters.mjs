// Hard filters: things Ashley & Bobby never want to see. Everything else is ranked, not hidden.

const GAY = /\b(gay|gays|lgbt\w*|lgtb\w*|queer|drag ?(show|queen|night|brunch)|bears?\b|pride|orgull|homo|twink|leather fetish)/i;
const GAY_VENUES = [
  'arena madre', 'arena classic', 'arena dandy', 'arena vip', 'arena sala', 'metro disco', 'believe club',
  'punto bcn', 'bacon bear', 'churros con chocolate', 'candy darling', 'la chapelle', 'moeem', 'priscilla',
  'boyberry', 'black diamond bcn', 'muscle', 'el cangrejo',
];
const REGGAETON = /(regg?ae?t[oó]n|regueton|perreo|dembow|urbano latino|latin urban)/i;
const AFRO = /(\bafro|amapiano|african|afrique|gqom|kizomba|afrobeat)/i;

export function hiddenReason(e) {
  const hay = [e.title, e.description, e.venue, ...(e.genres || []), ...(e.tags || [])].join(' · ');
  const venue = (e.venue || '').toLowerCase();
  if (GAY.test(hay) || GAY_VENUES.some((v) => venue.includes(v))) return 'gay venue';
  if (REGGAETON.test(hay)) return 'reggaeton';
  if (AFRO.test(hay)) return 'afro';
  return null;
}
