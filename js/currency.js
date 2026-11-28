// Monedas (ISO 4217) y formato de montos configurable.

const CODES = ('AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD ' +
  'CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD ' +
  'HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD ' +
  'MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG ' +
  'QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD ' +
  'TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL').split(' ');

let names = null;
function displayNames() {
  if (names !== null) return names;
  try { names = new Intl.DisplayNames(['es'], { type: 'currency' }); } catch (e) { names = false; }
  return names;
}

export function currencyName(code) {
  const dn = displayNames();
  if (!dn) return code;
  try {
    const n = dn.of(code);
    return n ? n.charAt(0).toUpperCase() + n.slice(1) : code;
  } catch (e) { return code; }
}

export function currencySymbol(code) {
  for (const display of ['narrowSymbol', 'symbol']) {
    try {
      const parts = new Intl.NumberFormat('es', { style: 'currency', currency: code, currencyDisplay: display }).formatToParts(1);
      const p = parts.find(x => x.type === 'currency');
      if (p) return p.value;
    } catch (e) { /* probar siguiente */ }
  }
  return code;
}

export function currencyDecimals(code) {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
  } catch (e) { return 2; }
}

export function allCurrencies() {
  let codes = CODES;
  try {
    if (Intl.supportedValuesOf) {
      const extra = Intl.supportedValuesOf('currency');
      codes = [...new Set([...CODES, ...extra.filter(c => /^[A-Z]{3}$/.test(c))])];
    }
  } catch (e) { /* lista fija */ }
  return codes
    .map(code => ({ code, name: currencyName(code), symbol: currencySymbol(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

const REGION_CURRENCY = {
  MX: 'MXN', EC: 'USD', US: 'USD', SV: 'USD', PA: 'USD', PR: 'USD', ES: 'EUR', AR: 'ARS', CO: 'COP', CL: 'CLP',
  PE: 'PEN', BO: 'BOB', PY: 'PYG', UY: 'UYU', VE: 'VES', GT: 'GTQ', HN: 'HNL', NI: 'NIO', CR: 'CRC', DO: 'DOP',
  CU: 'CUP', BR: 'BRL', CA: 'CAD', GB: 'GBP', DE: 'EUR', FR: 'EUR', IT: 'EUR', PT: 'EUR'
};

export function guessCurrency() {
  const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'es-MX'];
  for (const l of langs) {
    const m = /-([A-Z]{2})$/i.exec(l);
    if (m && REGION_CURRENCY[m[1].toUpperCase()]) return REGION_CURRENCY[m[1].toUpperCase()];
  }
  return 'USD';
}

// Ajustes de formato por defecto para una moneda.
export function defaultFormat(code) {
  const usesComma = ['EUR', 'ARS', 'COP', 'CLP', 'BRL', 'UYU', 'PYG', 'VES', 'BOB', 'IDR', 'TRY', 'DKK', 'NOK', 'SEK', 'RUB', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'UAH'].includes(code);
  return {
    currency: code,
    symbol: currencySymbol(code),
    symbolPos: ['EUR', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'RUB', 'UAH'].includes(code) ? 'after' : 'before',
    space: false,
    decimalSep: usesComma ? ',' : '.',
    groupSep: usesComma ? '.' : ',',
    decimals: currencyDecimals(code)
  };
}

let fmt = defaultFormat('USD');
export function setFormat(f) { fmt = { ...defaultFormat(f.currency || 'USD'), ...f }; }
export function getFormat() { return fmt; }

function groupDigits(intStr, sep) {
  if (!sep) return intStr;
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

// Número sin símbolo, con los separadores elegidos.
export function formatNumber(n, decimals = fmt.decimals) {
  const neg = n < 0;
  const fixed = Math.abs(Number(n) || 0).toFixed(decimals);
  const [i, d] = fixed.split('.');
  return (neg ? '−' : '') + groupDigits(i, fmt.groupSep) + (d ? fmt.decimalSep + d : '');
}

// Monto con símbolo. opts.sign: 'auto' | 'always' | 'never'; opts.compact para gráficas.
export function money(n, opts = {}) {
  const { sign = 'auto', compact = false } = opts;
  let value = Number(n) || 0;
  let body;
  if (compact && Math.abs(value) >= 1000) {
    const units = [[1e9, 'B'], [1e6, 'M'], [1e3, 'k']];
    const [div, suf] = units.find(([d]) => Math.abs(value) >= d);
    const v = Math.abs(value) / div;
    body = formatNumber(v, v < 10 ? 1 : 0).replace(/^−/, '') + suf;
  } else {
    body = formatNumber(Math.abs(value));
  }
  const sp = fmt.space ? ' ' : '';
  const withSym = fmt.symbolPos === 'after' ? body + sp + fmt.symbol : fmt.symbol + sp + body;
  let prefix = '';
  if (sign === 'always') prefix = value < 0 ? '−' : '+';
  else if (sign === 'auto' && value < 0) prefix = '−';
  return prefix + withSym;
}

export function round(n, decimals = fmt.decimals) {
  const f = 10 ** decimals;
  return Math.round((Number(n) || 0) * f) / f;
}
