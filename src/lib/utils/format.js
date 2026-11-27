export const displayDefaults = { locale: 'en-IN', currency: 'INR', weightUnit: 'kg' };

export function formatMoney(value, options = {}) {
  const config = { ...displayDefaults, ...options };
  return new Intl.NumberFormat(config.locale, {
    style: 'currency', currency: config.currency, maximumFractionDigits: 2
  }).format(value);
}

export function formatPaise(value, options = {}) {
  return formatMoney(value / 100, options);
}

export function formatDate(value, locale = 'en-GB') {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(locale, {
    day: '2-digit', month: '2-digit', year: 'numeric'
  }).format(date);
}

export function formatWeight(value, options = {}) {
  const config = { ...displayDefaults, ...options };
  return `${new Intl.NumberFormat(config.locale, { maximumFractionDigits: 2 }).format(value)} ${config.weightUnit}`;
}
