export const DASHBOARD_LOCALE = "en-US";
export const DASHBOARD_CURRENCY = "USD";

const wholeCurrencyFormatter = new Intl.NumberFormat(DASHBOARD_LOCALE, {
  currency: DASHBOARD_CURRENCY,
  maximumFractionDigits: 0,
  style: "currency",
});

const compactCurrencyFormatter = new Intl.NumberFormat(DASHBOARD_LOCALE, {
  currency: DASHBOARD_CURRENCY,
  maximumFractionDigits: 0,
  notation: "compact",
  style: "currency",
});

const fullCurrencyFormatter = new Intl.NumberFormat(DASHBOARD_LOCALE, {
  currency: DASHBOARD_CURRENCY,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  style: "currency",
});

const compactNumberFormatter = new Intl.NumberFormat(DASHBOARD_LOCALE, {
  maximumFractionDigits: 2,
  notation: "compact",
});

const compactCurrencyFormatters = new Map<number, Intl.NumberFormat>();

const getCompactCurrencyFormatter = (maximumFractionDigits: number) => {
  const cached = compactCurrencyFormatters.get(maximumFractionDigits);

  if (cached) {
    return cached;
  }

  const formatter = new Intl.NumberFormat(DASHBOARD_LOCALE, {
    currency: DASHBOARD_CURRENCY,
    maximumFractionDigits,
    notation: "compact",
    style: "currency",
  });

  compactCurrencyFormatters.set(maximumFractionDigits, formatter);

  return formatter;
};

const integerFormatter = new Intl.NumberFormat(DASHBOARD_LOCALE, {
  maximumFractionDigits: 0,
});

/** Noon anchor avoids off-by-one labels around timezone boundaries for ISO date strings. */
export const parseIsoCalendarDate = (isoDate: string) =>
  new Date(`${isoDate}T12:00:00`);

export type DashboardDateStyle = "month" | "day-month" | "full";

export const formatDate = (isoDate: string, style: DashboardDateStyle) => {
  const date = parseIsoCalendarDate(isoDate);

  if (style === "month") {
    return date.toLocaleDateString(DASHBOARD_LOCALE, { month: "short" });
  }

  if (style === "day-month") {
    return date.toLocaleDateString(DASHBOARD_LOCALE, {
      day: "numeric",
      month: "short",
    });
  }

  return date.toLocaleDateString(DASHBOARD_LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

/** X-axis for range charts: weekday when showing ~a week, otherwise month + day. */
export const formatChartAxisTick = (isoDate: string, periodDays: number) => {
  const date = parseIsoCalendarDate(isoDate);

  if (periodDays <= 7) {
    return date.toLocaleDateString(DASHBOARD_LOCALE, { weekday: "short" });
  }

  return formatDate(isoDate, "day-month");
};

export type ChartTooltipWeekdayStyle = "short" | "long";

/** Tooltip label for a chart point (weekday + month + day). */
export const formatChartTooltipDate = (
  isoDate: string,
  weekdayStyle: ChartTooltipWeekdayStyle = "short",
) => {
  const date = parseIsoCalendarDate(isoDate);

  return date.toLocaleDateString(DASHBOARD_LOCALE, {
    weekday: weekdayStyle,
    day: "numeric",
    month: "short",
  });
};

/** Whole-dollar USD (KPIs, headlines). */
export const formatCurrency = (value: number) =>
  wholeCurrencyFormatter.format(value);

export const formatCompactCurrency = (
  value: number,
  options?: { maximumFractionDigits?: number },
) => {
  const { maximumFractionDigits = 0 } = options ?? {};

  if (maximumFractionDigits === 0) {
    return compactCurrencyFormatter.format(value);
  }

  return getCompactCurrencyFormatter(maximumFractionDigits).format(value);
};

/** Full-precision USD (e.g. average order value). */
export const formatFullCurrency = (value: number) =>
  fullCurrencyFormatter.format(value);

export const formatCompactNumber = (value: number) =>
  compactNumberFormatter.format(value);

/** Whole numbers with grouping (visits, sessions, counts). */
export const formatInteger = (value: number) => integerFormatter.format(value);

/** Percentage with fixed decimal places (e.g. conversion rate). */
export const formatPercent = (value: number, fractionDigits = 2) =>
  `${value.toFixed(fractionDigits)}%`;
