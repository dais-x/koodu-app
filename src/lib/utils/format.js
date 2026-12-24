export const displayDefaults = { locale: 'en-IN', currency: 'INR', weightUnit: 'kg' };

const moneyFormatters = new Map();
const weightFormatters = new Map();
const dateFormatters = new Map();

const defaultMoneyFormatter = new Intl.NumberFormat(displayDefaults.locale, {
  style: 'currency',
  currency: displayDefaults.currency,
  maximumFractionDigits: 2
});
const defaultWeightFormatter = new Intl.NumberFormat(displayDefaults.locale, {
  maximumFractionDigits: 2
});
const defaultDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric'
});

moneyFormatters.set(`${displayDefaults.locale}:${displayDefaults.currency}`, defaultMoneyFormatter);
weightFormatters.set(displayDefaults.locale, defaultWeightFormatter);
dateFormatters.set('en-GB', defaultDateFormatter);

function getMoneyFormatter(locale, currency) {
  const key = `${locale}:${currency}`;
  let formatter = moneyFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2
    });
    moneyFormatters.set(key, formatter);
  }
  return formatter;
}

function getWeightFormatter(locale) {
  let formatter = weightFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    weightFormatters.set(locale, formatter);
  }
  return formatter;
}

function getDateFormatter(locale) {
  let formatter = dateFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
    dateFormatters.set(locale, formatter);
  }
  return formatter;
}

export function formatMoney(value, options) {
  if (!options) return defaultMoneyFormatter.format(value);
  const locale = options.locale ?? displayDefaults.locale;
  const currency = options.currency ?? displayDefaults.currency;
  return getMoneyFormatter(locale, currency).format(value);
}

export function formatPaise(value, options) {
  return options ? formatMoney(value / 100, options) : defaultMoneyFormatter.format(value / 100);
}

export function formatDate(value, locale = 'en-GB') {
  if (!value) return '—';
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return '—';
  return locale === 'en-GB' ? defaultDateFormatter.format(date) : getDateFormatter(locale).format(date);
}

export function formatWeight(value, options) {
  if (!options) return `${defaultWeightFormatter.format(value)} ${displayDefaults.weightUnit}`;
  const locale = options.locale ?? displayDefaults.locale;
  const unit = options.weightUnit ?? displayDefaults.weightUnit;
  return `${getWeightFormatter(locale).format(value)} ${unit}`;
}
