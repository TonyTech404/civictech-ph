import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve } from 'node:path';

// Exercise the real Clerk UI against controlled API responses. Only public
// configuration and anonymous-client initialization reach Clerk; every sign-in
// write is intercepted. No user account, email, password, or session is changed.
const origin = 'https://civictech.ph';
const dist = resolve('dist');
const browser = await chromium.launch();
const verification = (status = null, strategy = null) => ({ status, strategy, attempts: 0, expire_at: Date.now() + 600_000 });

async function check(scenario) {
  const context = await browser.newContext({ viewport: scenario === 'filipino' ? { width: 390, height: 844 } : { width: 1440, height: 1000 } });
  try {
    if (scenario === 'filipino') await context.addInitScript(() => localStorage.setItem('civictech-lang', 'fil'));
    await context.route(`${origin}/**`, async route => {
      const path = new URL(route.request().url()).pathname;
      if (path.startsWith('/api/')) {
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify(path === '/api/banners' ? { ok: true, banners: [] } : { ok: true, articles: [] }) });
        return;
      }
      let file = resolve(dist, `.${path}`);
      assert.ok(file === dist || file.startsWith(`${dist}/`));
      try { if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html'); await stat(file); }
      catch { file = resolve(dist, 'index.html'); }
      const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
      await route.fulfill({ body: await readFile(file), contentType: types[extname(file)] || 'application/octet-stream' });
    });
    let client;
    let resume = false;
    const calls = [];
    let attempt = {
      object: 'sign_in_attempt', id: 'sia_browser_regression', status: 'needs_first_factor',
      supported_identifiers: ['email_address'],
      supported_first_factors: [{ strategy: 'password' }, { strategy: 'reset_password_email_code', email_address_id: 'idn_browser', safe_identifier: 'b***@example.invalid' }],
      supported_second_factors: scenario === 'totp' ? [{ strategy: 'totp' }] : [{ strategy: 'email_code', email_address_id: 'idn_browser', safe_identifier: 'b***@example.invalid' }],
      first_factor_verification: verification(), second_factor_verification: verification(),
      identifier: 'browser-test@example.invalid', created_session_id: null,
      user_data: { first_name: 'Browser', last_name: 'Test', image_url: '', has_image: false },
      client_trust_state: 'new', created_at: Date.now(), updated_at: Date.now(),
    };
    await context.route('https://clerk.civictech.ph/v1/**', async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (resume && request.method() === 'GET' && path === '/v1/client') {
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ response: { ...client, sign_in: attempt } }) });
        return;
      }
      if (request.method() === 'GET' || path === '/v1/client') { await route.continue(); return; }
      const params = new URLSearchParams(request.postData());
      // Record only control flow; never log passwords, codes, cookies or proof tokens.
      calls.push({ path, strategy: params.get('strategy') });
      if (path.endsWith('/attempt_second_factor')) {
        await route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ errors: [{ code: 'form_code_incorrect', message: 'Incorrect code', long_message: 'Incorrect code. Please try again.' }] }) });
        return;
      }
      if (path.endsWith('/prepare_first_factor')) attempt = { ...attempt, first_factor_verification: verification('unverified', 'reset_password_email_code') };
      if (path.endsWith('/attempt_first_factor')) attempt = scenario === 'reset'
        ? { ...attempt, status: 'needs_new_password', first_factor_verification: verification('verified', 'reset_password_email_code') }
        : { ...attempt, status: scenario === 'totp' ? 'needs_second_factor' : 'needs_client_trust', first_factor_verification: verification('verified', 'password') };
      if (path.endsWith('/prepare_second_factor')) attempt = { ...attempt, second_factor_verification: verification('unverified', 'email_code') };
      if (path.includes('/sign_ins')) {
        assert.ok(client, 'Anonymous client must be initialized before the attempt');
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ response: attempt, client: { ...client, sign_in: attempt, updated_at: Date.now() } }) });
        return;
      }
      throw new Error(`Unexpected authentication write blocked: ${path}`);
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${origin}/login`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.Clerk?.loaded);
    await page.locator('input[name="identifier"]').waitFor();
    client = await page.evaluate(() => window.Clerk.client.__internal_toSnapshot());
    assert.equal(client.sessions.length, 0);
    if (scenario === 'filipino') {
      await page.getByText('Mag-login sa iyong account', { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    } else {
      await page.locator('input[name="identifier"]').fill('browser-test@example.invalid');
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      if (scenario === 'reset') {
        await page.getByText('Forgot password?', { exact: true }).click();
        await page.getByRole('button', { name: /reset your password/i }).click();
      } else {
        await page.locator('input[name="password"]:visible').fill('Browser-test-password-2026!');
        await page.getByRole('button', { name: 'Continue', exact: true }).click();
      }
      const code = page.locator('main input[autocomplete="one-time-code"]');
      await code.waitFor();
      await code.fill('000000');
      if (scenario === 'reset') {
        await page.locator('input[autocomplete="new-password"]').first().waitFor();
        assert.ok(calls.some(call => call.strategy === 'reset_password_email_code'));
      } else {
        await page.getByText('Incorrect code. Please try again.', { exact: true }).waitFor();
        assert.ok(calls.some(call => call.path.endsWith('/attempt_second_factor') && call.strategy === (scenario === 'totp' ? 'totp' : 'email_code')));
        if (scenario === 'device') assert.ok(calls.some(call => call.path.endsWith('/prepare_second_factor') && call.strategy === 'email_code'));
      }
      assert.equal(await page.evaluate(() => !!window.Clerk.session), false, 'An incomplete verification must not activate a session');
      {
        resume = true;
        await page.goto(`${origin}/login`, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.Clerk?.loaded);
        await page.locator(scenario === 'reset' ? 'input[autocomplete="new-password"]' : 'main input[autocomplete="one-time-code"]').first().waitFor();
        assert.equal(await page.evaluate(() => !!window.Clerk.session), false);
      }
    }
    assert.deepEqual(errors, []);
    console.log(`Passed: ${scenario}`);
  } finally { await context.close(); }
}
try { for (const scenario of ['device', 'totp', 'reset', 'filipino']) await check(scenario); }
finally { await browser.close(); }
