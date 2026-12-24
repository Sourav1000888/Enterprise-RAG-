import os
import sys
from pathlib import Path

import psycopg
# from dotenv import load_dotenv
from app.config import settings

ROOT = Path(__file__).resolve().parents[1]
# load_dotenv(ROOT / '.env')
SCHEMA = ROOT / 'infra' / 'schema.sql'

REQUIRED = (
    'users', 'groups', 'user_groups', 'documents',
    'chat_sessions', 'chat_messages',
    'feedback', 'audit_events', 'approvals',
)


def main():
    reset = '--reset' in sys.argv

    url = settings().database_url
    if not url or 'YOUR_' in url or 'USERNAME:' in url:
        print('ERROR: Set a real DATABASE_URL in the project .env file.')
        return 1
    if not SCHEMA.is_file():
        print(f'ERROR: Schema not found: {SCHEMA}')
        return 1

    print('Connecting to Supabase PostgreSQL (credentials hidden)...')
    try:
        with psycopg.connect(conninfo=url, connect_timeout=15) as conn:
            with conn.transaction():
                if reset:
                    print('WARNING: --reset, dropping all tables...')
                    for t in REQUIRED[::-1]:
                        conn.execute(f'DROP TABLE IF EXISTS {t} CASCADE')
                conn.execute(SCHEMA.read_text(encoding='utf-8'))

            with conn.cursor() as cur:
                cur.execute('SELECT current_database()')
                dbname = cur.fetchone()[0]
                for table in REQUIRED:
                    cur.execute('SELECT to_regclass(%s)', (f'public.{table}',))
                    if cur.fetchone()[0] is None:
                        raise RuntimeError(f'Missing table: {table}')

        print(f'SUCCESS: Database {dbname!r} initialized; verified {len(REQUIRED)} tables.')
        if not reset:
            print('Safe to rerun. Existing rows are preserved.')
        return 0
    except Exception as exc:
        print(f'ERROR: Database initialization failed: {type(exc).__name__}: {exc}')
        return 1


if __name__ == '__main__':
    sys.exit(main())