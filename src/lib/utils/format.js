export const displayDefaults = { locale: 'en-IN', currency: 'INR', weightUnit: 'kg' };

const moneyFormatters = new Map();
const weightFormatters = new Map();
const dateFormatters = new Map();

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

export function formatMoney(value, options = {}) {
  const config = { ...displayDefaults, ...options };
  return getMoneyFormatter(config.locale, config.currency).format(value);
}

export function formatPaise(value, options = {}) {
  return formatMoney(value / 100, options);
}

export function formatDate(value, locale = 'en-GB') {
  if (!value) return '—';
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? '—' : getDateFormatter(locale).format(date);
}

export function formatWeight(value, options = {}) {
  const config = { ...displayDefaults, ...options };
  return `${getWeightFormatter(config.locale).format(value)} ${config.weightUnit}`;
}
