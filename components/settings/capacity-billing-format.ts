export function formatCurrency(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function formatUsd(cents: number): string {
  return formatCurrency(cents, "USD");
}

export function formatDate(value: string | null): string {
  if (!value) return "Not scheduled";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

/** "Visa" from Stripe's lowercase brand; "Card" when Stripe sends none. */
export function formatCardBrand(brand: string): string {
  return brand.length === 0 ? "Card" : brand[0]!.toUpperCase() + brand.slice(1);
}
