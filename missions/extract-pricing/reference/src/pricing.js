import { CATALOG } from './catalog.js';

// 10% off a line of 10 or more units, 15% from 50 units.
const lineDiscountRate = (quantity) => (quantity >= 50 ? 0.15 : quantity >= 10 ? 0.1 : 0);
const TAX_RATES = { standard: 0.21, reduced: 0.1 };
// Free shipping from 100.00 after discounts; otherwise a flat 7.50.
const FREE_SHIPPING_FROM_CENTS = 10000;
const SHIPPING_CENTS = 750;

// Prices validated quote lines ({ sku, quantity }) and returns the quote body.
export function priceQuote(lines) {
  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;
  const priced = lines.map((line) => {
    const product = CATALOG[line.sku];
    const gross = product.priceCents * line.quantity;
    const discount = Math.round(gross * lineDiscountRate(line.quantity));
    const net = gross - discount;
    const tax = Math.round(net * TAX_RATES[product.taxClass]);
    subtotalCents += gross;
    discountCents += discount;
    taxCents += tax;
    return { sku: line.sku, quantity: line.quantity, unitPriceCents: product.priceCents, discountCents: discount, taxCents: tax, totalCents: net + tax };
  });
  const shippingCents = subtotalCents - discountCents >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_CENTS;
  const totalCents = subtotalCents - discountCents + taxCents + shippingCents;
  return { lines: priced, subtotalCents, discountCents, taxCents, shippingCents, totalCents };
}
