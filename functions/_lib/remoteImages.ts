// Remote mirroring is restricted to known image providers. Never accept arbitrary
// hosts or follow a redirect outside this list (including DNS rebinding hosts).
const PROVIDERS = new Set(['images.unsplash.com', 'cdn.jsdelivr.net', 'raw.githubusercontent.com', 'upload.wikimedia.org', 'civictech.ph']);
const MAX_BYTES = 5 * 1024 * 1024;

export function imageUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !PROVIDERS.has(url.hostname)) {
    throw new Error('Use an HTTPS image from Unsplash, jsDelivr, GitHub raw, Wikimedia, or civictech.ph; otherwise upload the image file.');
  }
  return url;
}

export async function fetchRemoteImage(value: string): Promise<{ bytes: Uint8Array; mimeType: string }> {
  let url = imageUrl(value);
  const signal = AbortSignal.timeout(10_000);
  for (let redirects = 0; redirects <= 3; redirects++) {
    const response = await fetch(url.toString(), { redirect: 'manual', signal });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get('Location');
      if (!location) throw new Error('Image redirect has no destination.');
      url = imageUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok || !response.body) { await response.body?.cancel(); throw new Error('Image could not be downloaded.'); }
    if (Number(response.headers.get('Content-Length') || 0) > MAX_BYTES) {
      await response.body.cancel(); throw new Error('Image exceeds 5 MB.');
    }
    const mimeType = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) {
      await response.body.cancel(); throw new Error('Image must be PNG, JPEG, or WebP.');
    }
    const reader = response.body.getReader();
    let total = 0;
    const chunks: Uint8Array[] = [];
    try {
      for (;;) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        total += chunk.byteLength;
        if (total > MAX_BYTES) throw new Error('Image exceeds 5 MB.');
        chunks.push(chunk);
      }
    } catch (error) { await reader.cancel(); throw error; }
    finally { reader.releaseLock(); }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return { bytes, mimeType };
  }
  throw new Error('Too many image redirects.');
}
