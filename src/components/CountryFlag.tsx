const COUNTRY_CODES: Record<string, string> = {
  // country names
  czechia: 'cz',
  'czech republic': 'cz',
  czech: 'cz',
  'česká republika': 'cz',
  'česko': 'cz',
  poland: 'pl',
  polska: 'pl',
  germany: 'de',
  deutschland: 'de',
  'united kingdom': 'gb',
  uk: 'gb',
  'great britain': 'gb',
  england: 'gb',
  britain: 'gb',
  'united states': 'us',
  'united states of america': 'us',
  usa: 'us',
  france: 'fr',
  italy: 'it',
  netherlands: 'nl',
  holland: 'nl',
  slovakia: 'sk',
  canada: 'ca',
  australia: 'au',
  austria: 'at',
  spain: 'es',
  switzerland: 'ch',
  sweden: 'se',
  // ISO alpha-2 codes
  cz: 'cz',
  pl: 'pl',
  de: 'de',
  gb: 'gb',
  us: 'us',
  fr: 'fr',
  it: 'it',
  nl: 'nl',
  sk: 'sk',
  ca: 'ca',
  au: 'au',
  at: 'at',
  es: 'es',
  ch: 'ch',
  se: 'se',
};

export function CountryFlag({ country }: { country: string }) {
  const normalized = country.trim().toLowerCase();
  if (!normalized) return null;
  const code = COUNTRY_CODES[normalized];
  if (!code) {
    return <span className="flag-unknown" role="img" aria-label={country} title={country} />;
  }
  return (
    <img className="flag" src={`/img/flags/${code}.svg`} alt="" title={country} width={16} height={12} loading="lazy" />
  );
}
