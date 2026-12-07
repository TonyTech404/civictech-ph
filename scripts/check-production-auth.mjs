import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { loadEnv } from 'vite';

// Validate the same production build settings Vite will use, without logging keys.
const build = loadEnv('production', process.cwd(), 'VITE_');
const runtime = { ...(existsSync('.dev.vars') ? parseEnv(readFileSync('.dev.vars', 'utf8')) : {}), ...process.env };
const publishable = build.VITE_CLERK_PUBLISHABLE_KEY || '';
const secret = runtime.CLERK_SECRET_KEY || '';
if (!publishable.startsWith('pk_live_') || !secret.startsWith('sk_live_')) {
  throw new Error('Production deployment requires matching live Clerk keys. Configure them in ignored local build/runtime files.');
}
const host = Buffer.from(publishable.slice('pk_live_'.length), 'base64').toString('utf8').replace(/\$$/, '');
if (!/^[a-z0-9.-]+$/i.test(host) || runtime.CLERK_ISSUER?.replace(/\/+$/, '') !== `https://${host}`) {
  throw new Error('The production Clerk issuer does not match the publishable key.');
}
const get = async path => {
  const response = await fetch(`https://api.clerk.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${secret}`, 'User-Agent': 'civictech-ph' }, signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('Could not verify the production Clerk instance.');
  return response.json();
};
const [instance, domains] = await Promise.all([get('instance'), get('domains')]);
if (instance.environment_type !== 'production' || !domains.data?.some(domain => domain.frontend_api_url === `https://${host}` && domain.name === 'civictech.ph')) {
  throw new Error('Clerk keys must belong to the same production instance for civictech.ph.');
}
console.log('Production Clerk keys and civictech.ph instance verified. No credentials were printed.');
