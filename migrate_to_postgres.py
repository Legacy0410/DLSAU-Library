"""Copies everything from the old SQLite file (library.db) into your PostgreSQL database.

Run it once, on your own computer, after setting DATABASE_URL:

  python migrate_to_postgres.py                    uses library.db next to this file
  python migrate_to_postgres.py path/to/library.db
  python migrate_to_postgres.py --wipe             empty the Postgres tables first, then copy

It creates the tables if they do not exist, copies users, books, borrowings, payments and fines
(with their original ids), then fixes the id counters so new records continue after the old ones.
Pending "forgot password" codes are not copied (they expire after 10 minutes anyway).
"""
import os
import sqlite3
import sys

from server import BASE_DIR, DATABASE_URL, connect, init_db, tx

TABLES = ("users", "books", "borrowings", "payments", "fines")  # parents before children
IDENTITY = ("users", "borrowings", "payments", "fines")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    wipe = "--wipe" in sys.argv
    src_path = args[0] if args else os.path.join(BASE_DIR, "library.db")
    if not DATABASE_URL:
        sys.exit("DATABASE_URL is not set. Set it to your PostgreSQL connection string first.")
    if not os.path.isfile(src_path):
        sys.exit(f"Cannot find the SQLite file: {src_path}")

    src = sqlite3.connect(f"file:{src_path}?mode=ro", uri=True)
    src.row_factory = sqlite3.Row
    init_db()
    db = connect()

    already = {t: db.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in TABLES}
    if any(already.values()) and not wipe:
        sys.exit("The Postgres database already has data "
                 f"({', '.join(f'{t}: {n}' for t, n in already.items() if n)}).\n"
                 "Nothing was copied. Run again with --wipe to replace it with the SQLite data.")

    copied = {}
    with tx(db):
        if wipe:
            db.execute("TRUNCATE " + ", ".join(TABLES) + ", otps RESTART IDENTITY CASCADE")
        cur = db.conn.cursor()
        for table in TABLES:
            have = {r[1] for r in src.execute(f"PRAGMA table_info({table})")}
            types = {r[0]: r[1] for r in db.execute(
                "SELECT column_name, data_type FROM information_schema.columns "
                "WHERE table_schema = current_schema() AND table_name = ?", (table,))}
            cols = [c for c in types if c in have]  # older SQLite files may lack newer columns
            rows = []
            for r in src.execute(f"SELECT {', '.join(cols)} FROM {table} ORDER BY rowid"):
                vals = []
                for c in cols:
                    v = r[c]
                    if v is not None and types[c] == "text" and not isinstance(v, str):
                        v = str(v)
                    if table == "users" and c == "email":
                        v = v.strip().lower()
                    vals.append(v)
                rows.append(vals)
            if rows:
                cur.executemany(
                    f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({', '.join(['%s'] * len(cols))})", rows)
            copied[table] = len(rows)
        for table in IDENTITY:  # new records must continue after the copied ids
            db.execute(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), "
                       f"COALESCE((SELECT MAX(id) FROM {table}), 1), "
                       f"(SELECT MAX(id) FROM {table}) IS NOT NULL)")

    print("Copied into Postgres:")
    for table in TABLES:
        now = db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
        flag = "ok" if now == copied[table] else "MISMATCH"
        print(f"  {table:<11} {copied[table]:>5} rows   (now in Postgres: {now})  {flag}")


if __name__ == "__main__":
    main()
