The quote route handler in `src/routes/quotes.js` computes prices inline. Move the pricing logic into
`src/pricing.js`, exported as `priceQuote(lines)` returning the quote body the route sends, without changing any
response.
