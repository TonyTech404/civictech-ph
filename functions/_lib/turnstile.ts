export interface TurnstileConfig { TURNSTILE_SECRET_KEY?: string; SITE_URL?: string }
export async function verifyTurnstile(request: Request, token: unknown, env: TurnstileConfig, action: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY || typeof token !== 'string' || !token || token.length > 2048) return false;
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: request.headers.get('CF-Connecting-IP') || undefined }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = await response.json() as { success?: boolean; hostname?: string; action?: string };
    return response.ok && data.success === true && data.hostname === new URL(env.SITE_URL || request.url).hostname && data.action === action;
  } catch { return false; }
}
