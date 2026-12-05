export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

// Reads the whole request body as a Buffer.
export async function readRaw(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

export async function readJson(req) {
  const raw = await readRaw(req);
  return raw.length === 0 ? {} : JSON.parse(raw.toString('utf8'));
}
