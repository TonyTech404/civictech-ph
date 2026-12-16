export interface ContactD1PreparedStatement {
  bind(...values: unknown[]): ContactD1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success: boolean }>;
}

export interface ContactD1Database {
  prepare(query: string): ContactD1PreparedStatement;
}

const ensuredDbs = new WeakSet<ContactD1Database>();

/**
 * Ensures the `contact_messages` table exists and has the `status` and `updated_at`
 * columns used by the admin inquiries tracker.
 */
export async function ensureContactTable(db: ContactD1Database): Promise<void> {
  if (ensuredDbs.has(db)) return;

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS contact_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        topic TEXT NOT NULL,
        message TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'new',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT ''
      )`
    )
    .run();

  const pragma = await db.prepare('PRAGMA table_info(contact_messages)').all<{ name?: string }>();
  const columns = new Set((pragma.results ?? []).map((col) => col.name).filter(Boolean));

  if (!columns.has('status')) {
    await db
      .prepare("ALTER TABLE contact_messages ADD COLUMN status TEXT NOT NULL DEFAULT 'new'")
      .run();
  }

  if (!columns.has('updated_at')) {
    await db
      .prepare("ALTER TABLE contact_messages ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''")
      .run();
  }

  ensuredDbs.add(db);
}
