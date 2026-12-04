const moneyFormatterCache = new Map<string, Intl.NumberFormat>();

function moneyFormatter(currency: string) {
  const cacheKey = `${currency}:full`;
  const cached = moneyFormatterCache.get(cacheKey);

  if (cached) {
    return cached;
  }

  const formatter = new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  });
  moneyFormatterCache.set(cacheKey, formatter);

  return formatter;
}

export function formatMoney(value: string | number, currency = "COP"): string {
  const amount = Number(value);

  return moneyFormatter(currency).format(Number.isFinite(amount) ? amount : 0);
}

export function formatCompactMoney(value: string | number, currency = "COP"): string {
  const amount = Number(value);

  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("es-CO").format(value);
}

export function formatDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;

  if (Number.isNaN(date.getTime())) {
    return "Sin fecha";
  }

  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatLongDate(value: Date = new Date()): string {
  const formatted = new Intl.DateTimeFormat("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(value);

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function getGreeting(value: Date = new Date()): string {
  const hour = value.getHours();

  if (hour < 12) {
    return "Buenos días";
  }

  if (hour < 19) {
    return "Buenas tardes";
  }

  return "Buenas noches";
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
