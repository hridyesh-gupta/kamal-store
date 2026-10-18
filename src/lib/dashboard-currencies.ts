// The full currency list offered on Dashboard 2's editor, mirroring the set
// shown on the reference storefront's currency selector. `code` is an ISO 4217
// code used for Intl formatting; `symbol`/`label` drive the dropdown UI.
export type DashCurrency = { code: string; symbol: string; label: string };

export const DASH_CURRENCIES: DashCurrency[] = [
  { code: "USD", symbol: "$", label: "US Dollars" },
  { code: "GBP", symbol: "£", label: "British Pounds" },
  { code: "EUR", symbol: "€", label: "Euro" },
  { code: "JPY", symbol: "¥", label: "Yen" },
  { code: "INR", symbol: "₹", label: "Rupees" },
  { code: "AUD", symbol: "A$", label: "Australian Dollars" },
  { code: "CAD", symbol: "CA$", label: "Canadian Dollars" },
  { code: "HKD", symbol: "HK$", label: "Hong Kong Dollars" },
  { code: "SGD", symbol: "SG$", label: "Singapore Dollars" },
  { code: "TWD", symbol: "NT$", label: "Taiwanese Dollars" },
  { code: "NZD", symbol: "NZ$", label: "New Zealand Dollars" },
  { code: "BRL", symbol: "R$", label: "Brazilian Real" },
  { code: "ZAR", symbol: "ZAR", label: "South African Rand" },
  { code: "CHF", symbol: "CHF", label: "Swiss Franc" },
  { code: "ILS", symbol: "₪", label: "Israeli Shekel" },
  { code: "PHP", symbol: "₱", label: "Philippine Peso" },
  { code: "KRW", symbol: "₩", label: "Korean Won" },
  { code: "PLN", symbol: "zł", label: "Polish zloty" },
  { code: "CZK", symbol: "Kč", label: "Czech koruna" },
];

const BY_CODE = new Map(DASH_CURRENCIES.map((c) => [c.code, c]));

export function dashCurrency(code: string): DashCurrency {
  return BY_CODE.get(code) ?? DASH_CURRENCIES[0];
}

// Zero-decimal currencies where fractional units aren't shown.
const ZERO_DECIMAL = new Set(["JPY", "KRW"]);

/**
 * Format a MAJOR-unit amount (e.g. 2700 → "$2,700") in the given currency.
 * Falls back to a symbol + grouped number if the runtime lacks the currency.
 */
export function formatDashMoney(amount: number, code: string): string {
  const c = dashCurrency(code);
  const fractionDigits = ZERO_DECIMAL.has(code) ? 0 : amount % 1 === 0 ? 0 : 2;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: fractionDigits,
      minimumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${c.symbol}${amount.toLocaleString("en-US")}`;
  }
}
