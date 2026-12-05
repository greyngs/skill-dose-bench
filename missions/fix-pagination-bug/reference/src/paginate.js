// Pages are numbered from 1. Returns the items of `page` plus navigation info.
export function paginate(items, { page = 1, perPage = 20 } = {}) {
  if (!Number.isInteger(page) || page < 1) throw new RangeError('page must be an integer >= 1');
  if (!Number.isInteger(perPage) || perPage < 1) throw new RangeError('perPage must be an integer >= 1');
  const totalPages = Math.ceil(items.length / perPage);
  const start = (page - 1) * perPage;
  return {
    items: items.slice(start, start + perPage),
    page,
    perPage,
    totalPages,
    hasNext: page < totalPages,
  };
}
