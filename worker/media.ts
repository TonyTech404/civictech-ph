/** Public read access is limited to uploaded images; the bucket stays private. */
export async function serveMedia(request: Request, bucket?: R2Bucket): Promise<Response> {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  if (!bucket) return new Response('Image storage is not configured', { status: 503 });
  let key: string;
  try { key = decodeURIComponent(new URL(request.url).pathname.slice('/media/'.length)); }
  catch { return new Response('Not found', { status: 404 }); }
  if (!/^images\/[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g)$/.test(key)) return new Response('Not found', { status: 404 });
  let object: R2Object | null;
  let body: ReadableStream | null = null;
  if (request.method === 'HEAD') object = await bucket.head(key);
  else {
    const content = await bucket.get(key);
    object = content;
    body = content?.body ?? null;
  }
  if (!object) return new Response('Not found', { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  const etags = (request.headers.get('If-None-Match') || '').split(',').map((tag) => tag.trim().replace(/^W\//, ''));
  if (etags.includes('*') || etags.includes(object.httpEtag)) return new Response(null, { status: 304, headers });
  headers.set('Content-Length', String(object.size));
  return new Response(body, { headers });
}
