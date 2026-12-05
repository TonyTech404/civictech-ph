import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchRemoteImage, imageUrl } from '../functions/_lib/remoteImages';
import { csvCell } from '../functions/_lib/csv';
import { renderNewsletterIssue } from '../src/lib/newsletterIssue';

test('CSV exports neutralize formulas and quote embedded delimiters in every field', () => {
  for (const prefix of ['=', '+', '-', '@', '\t=', '\r@', '  =', '＝']) {
    assert.match(csvCell(prefix + 'HYPERLINK("https://example.org","x")'), /^"'/);
  }
  assert.equal(csvCell('reader@example.org'), '"reader@example.org"');
  assert.equal(csvCell('a,"b"\n=1'), '"a,""b"" =1"');
});

test('newsletter composition renders article and editor text as text, with safe links', () => {
  const attack = '<img src=x onerror="alert(1)"><a href="https://evil.invalid">click</a>';
  const result = renderNewsletterIssue('https://civictech.ph', attack, attack, [
    { slug: 'x" onclick="alert(1)', kicker: { en: attack }, title: { en: attack }, deck: { en: attack } },
  ]);
  assert.equal(result.html.includes('<img'), false);
  assert.equal(result.html.includes('<a href="https://evil.invalid'), false);
  assert.match(result.html, /&lt;img/);
  assert.match(result.html, /article\/x%22%20onclick%3D%22alert/);
  assert.equal(result.text.includes(attack), true);
});

test('remote image mirroring rejects unsafe targets and redirects before fetching them', async t => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    calls++;
    assert.equal(init?.redirect, 'manual');
    return new Response(null, { status: 302, headers: { Location: 'http://127.0.0.1/admin' } });
  });
  for (const target of ['http://images.unsplash.com/a', 'https://127.0.0.1/a', 'https://[::1]/a',
    'https://169.254.169.254/a', 'file:///etc/passwd', 'https://images.unsplash.com.evil.invalid/a',
    'https://images.unsplash.com@evil.invalid/a', 'https://images.unsplash.com:8443/a', 'https://rebind.invalid/a']) {
    assert.throws(() => imageUrl(target));
    await assert.rejects(fetchRemoteImage(target));
  }
  assert.equal(calls, 0);
  await assert.rejects(fetchRemoteImage('https://images.unsplash.com/a'));
  assert.equal(calls, 1);
});

test('remote image streams are canceled at 5 MB even without Content-Length', async t => {
  let reads = 0;
  let canceled = false;
  t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
    pull(controller) { reads++; controller.enqueue(new Uint8Array(1024 * 1024)); },
    cancel() { canceled = true; },
  }), { headers: { 'Content-Type': 'image/png' } }));
  await assert.rejects(fetchRemoteImage('https://images.unsplash.com/a'), /exceeds/);
  assert.equal(canceled, true);
  assert.ok(reads <= 7);
});
