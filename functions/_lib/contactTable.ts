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
 * SQLite has no ADD COLUMN IF NOT EXISTS. Right after a deploy, two requests can both see the
 * column missing; the second ALTER then fails with "duplicate column name", which is fine.
 */
async function addColumnIfMissing(db: ContactD1Database, statement: string): Promise<void> {
  try {
    await db.prepare(statement).run();
  } catch (error) {
    if (!/duplicate column name/i.test(String((error as Error)?.message ?? error))) throw error;
  }
}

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
    await addColumnIfMissing(
      db,
      "ALTER TABLE contact_messages ADD COLUMN status TEXT NOT NULL DEFAULT 'new'"
    );
  }

  if (!columns.has('updated_at')) {
    await addColumnIfMissing(
      db,
      "ALTER TABLE contact_messages ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''"
    );
  }

  ensuredDbs.add(db);
}
