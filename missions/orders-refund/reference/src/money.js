// Amounts are stored as integer cents.
export function money(amountCents, currency) {
  if (!Number.isInteger(amountCents)) throw new TypeError('amountCents must be an integer');
  return { amount_cents: amountCents, currency };
}
