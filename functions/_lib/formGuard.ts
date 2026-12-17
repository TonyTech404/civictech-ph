/**
 * Low-friction spam guard for the public /contact and /volunteer forms.
 *
 * Turnstile was removed from both forms because it blocked real applicants, which left only
 * the per-IP FORM_RATE_LIMITER. This adds checks people never see:
 *  - a hidden honeypot field (`website`) that only bots fill in, and
 *  - the time spent on the form (`elapsedMs`), since nobody fills these forms in under 3 seconds.
 * It also caps notification emails per form per day, so a flood cannot use up the Resend
 * quota that the newsletter shares. Rows are still saved, so admins see everything in the tracker.
 */

export const HONEYPOT_FIELD = 'website';
export const MIN_FILL_MS = 3000;
export const NOTIFY_DAILY_LIMIT = 20;

/** `bot`: drop silently (answer as if saved). `stale`: page loaded before this guard; ask for a reload. */
export type FormGuardResult = 'ok' | 'bot' | 'stale';

export function checkFormGuard(body: Record<string, unknown>): FormGuardResult {
  const honeypot = body[HONEYPOT_FIELD];
  if (honeypot !== undefined && honeypot !== null && String(honeypot).trim() !== '') return 'bot';

  const elapsed = body.elapsedMs;
  if (typeof elapsed !== 'number' || !Number.isFinite(elapsed)) return 'stale';
  if (elapsed < MIN_FILL_MS) return 'bot';
  return 'ok';
}

interface CountStatement {
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

interface CountDatabase {
  prepare(query: string): CountStatement;
}

export type GuardedTable = 'contact_messages' | 'volunteer_applications';

/** True while the table has at most NOTIFY_DAILY_LIMIT rows from the last 24 hours (the new row included). */
export async function withinDailyNotifyLimit(db: CountDatabase, table: GuardedTable): Promise<boolean> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE created_at >= datetime('now', '-1 day')`)
    .first<{ n: number }>();
  return Number(row?.n ?? 0) <= NOTIFY_DAILY_LIMIT;
}
