#!/usr/bin/env python3
"""Convert a SQLite dump into data-only D1 inserts; never write private data to Git."""
import argparse
import os
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parent.parent
TABLES = ('newsletter_subscribers', 'articles', 'site_settings', 'api_keys', 'contact_messages')


def prepare(source, destination):
    # Execute only inside an in-memory SQLite database. Disallow filesystem attachment
    # and extension loading, even if they appear in the supplied SQL.
    db = sqlite3.connect(':memory:')
    def authorize(action, arg1, arg2, _database, _trigger):
        if action in (sqlite3.SQLITE_ATTACH, sqlite3.SQLITE_DETACH):
            return sqlite3.SQLITE_DENY
        if action == sqlite3.SQLITE_FUNCTION and str(arg2).lower() in ('load_extension', 'readfile', 'writefile'):
            return sqlite3.SQLITE_DENY
        return sqlite3.SQLITE_OK
    db.set_authorizer(authorize)
    db.executescript(source.read_text())
    expected = sqlite3.connect(':memory:')
    expected.executescript((ROOT / 'db/schema.sql').read_text())
    tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    if not {'articles', 'newsletter_subscribers', 'site_settings', 'api_keys'}.issubset(tables):
        raise ValueError('Dump is missing required CivicTech Journal tables.')
    lines = ['-- Private CivicTech Journal data export. Do not commit this file.']
    counts = {}
    for table in TABLES:
        if table not in tables:
            continue
        columns = [r[1] for r in db.execute(f'PRAGMA table_info("{table}")')]
        allowed = {r[1] for r in expected.execute(f'PRAGMA table_info("{table}")')}
        if set(columns) - allowed:
            raise ValueError(f'Unexpected columns in {table}; update the schema before importing.')
        names = ', '.join('"' + c.replace('"', '""') + '"' for c in columns)
        rows = db.execute(f'SELECT {names} FROM "{table}"').fetchall()
        counts[table] = len(rows)
        for row in rows:
            values = ', '.join(db.execute('SELECT quote(?)', (value,)).fetchone()[0] for value in row)
            lines.append(f'INSERT INTO "{table}" ({names}) VALUES ({values});')
    if 'sqlite_sequence' in tables:
        for table, seq in db.execute('SELECT name, seq FROM sqlite_sequence'):
            if table in TABLES:
                lines.append(f"UPDATE sqlite_sequence SET seq = MAX(seq, {int(seq)}) WHERE name = '{table}';")
    destination.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(destination, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    os.fchmod(fd, 0o600)
    with os.fdopen(fd, 'w') as output:
        output.write('\n'.join(lines) + '\n')
    print('Prepared row counts:', counts)
    return counts


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dump', type=Path)
    args = parser.parse_args()
    prepare(args.dump, ROOT / '.local/d1-import.sql')
