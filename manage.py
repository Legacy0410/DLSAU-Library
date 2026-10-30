"""Command-line tools for the library database (PostgreSQL: set DATABASE_URL first).

  python manage.py init                              create the empty database
  python manage.py import-books data/booksdatabase.xlsx
  python manage.py link-covers                       link web/covers/ images to the books
  python manage.py add-user student@school.edu --name "Juan Dela Cruz"
  python manage.py add-user student@school.edu --name "Juan" --password 1234   (no hidden prompt)
  python manage.py add-user librarian@school.edu --role admin
  python manage.py set-password student@school.edu
  python manage.py suspend student@school.edu        (use "activate" to undo)
  python manage.py seed-demo                         demo accounts for testing ONLY
"""
import argparse
import getpass
import sys

import openpyxl
from werkzeug.security import generate_password_hash

import os

from server import COVERS_DIR, MIN_PASSWORD, connect, init_db

HEADERS = ("book_code", "author_name", "book_title", "category",
           "publication_year", "total_copies", "available_copies")


def ask_password(label="Password"):
    while True:
        pw = getpass.getpass(f"{label}: ")
        if len(pw) < MIN_PASSWORD:
            print(f"Use at least {MIN_PASSWORD} characters.")
        elif pw != getpass.getpass("Repeat password: "):
            print("The passwords do not match.")
        else:
            return pw


def check_pw(pw):
    if pw is not None and len(pw) < MIN_PASSWORD:
        sys.exit(f"Use at least {MIN_PASSWORD} characters.")
    return pw


def import_books(path):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb["Verified Inventory"] if "Verified Inventory" in wb.sheetnames else wb.worksheets[0]
    rows = ws.iter_rows(values_only=True)
    header = [str(h).strip() if h is not None else "" for h in next(rows)]
    missing = [h for h in HEADERS if h not in header]
    if missing:
        sys.exit(
            f"The spreadsheet is missing these columns: {', '.join(missing)}")
    idx = {h: header.index(h) for h in HEADERS}

    db = connect()
    seen, added, updated, notes = set(), 0, 0, []
    db.execute("BEGIN")
    for n, row in enumerate(rows, start=2):
        def get(h): return row[idx[h]] if idx[h] < len(row) else None
        code, title = str(get("book_code") or "").strip(), str(
            get("book_title") or "").strip()
        if not code or not title:
            notes.append(f"row {n}: skipped (missing book_code or book_title)")
            continue
        if code in seen:
            notes.append(f"row {n}: skipped duplicate book_code {code}")
            continue
        seen.add(code)
        try:
            total = max(0, int(get("total_copies") if get(
                "total_copies") not in (None, "") else 1))
            avail = int(get("available_copies") if get(
                "available_copies") not in (None, "") else total)
        except (TypeError, ValueError):
            notes.append(
                f"row {n}: {code} has non-numeric copy counts, skipped")
            continue
        if not 0 <= avail <= total:
            notes.append(
                f"row {n}: {code} available_copies {avail} was outside 0..{total}, corrected")
            avail = min(max(avail, 0), total)
        year = str(get("publication_year") or "").strip()
        existing = db.execute(
            "SELECT total_copies FROM books WHERE book_code = ?", (code,)).fetchone()
        db.execute(
            "INSERT INTO books (book_code, author_name, book_title, category, publication_year, total_copies, available_copies) "
            "VALUES (?,?,?,?,?,?,?) ON CONFLICT(book_code) DO UPDATE SET author_name = excluded.author_name, "
            "book_title = excluded.book_title, category = excluded.category, publication_year = excluded.publication_year, "
            "total_copies = excluded.total_copies, "
            "available_copies = LEAST(GREATEST(books.available_copies + (excluded.total_copies - books.total_copies), 0), excluded.total_copies)",
            (code, str(get("author_name") or "").strip(), title, str(get("category") or "").strip(), year, total, avail))
        if existing:
            updated += 1
        else:
            added += 1
    db.execute("COMMIT")
    print(f"Books added: {added}, updated: {updated}")
    for note in notes:
        print("  note:", note)


def link_covers():
    """Sets books.cover_image for every book that has <book_code>.webp in web/covers/thumb and full."""
    db = connect()
    linked = cleared = 0
    db.execute("BEGIN")
    for code, current in db.execute("SELECT book_code, cover_image FROM books").fetchall():
        name = code + ".webp"
        has = all(os.path.isfile(os.path.join(COVERS_DIR, size, name))
                  for size in ("thumb", "full"))
        wanted = name if has else None
        if wanted != current:
            db.execute(
                "UPDATE books SET cover_image = ? WHERE book_code = ?", (wanted, code))
            linked, cleared = linked + \
                (1 if wanted else 0), cleared + (0 if wanted else 1)
    db.execute("COMMIT")
    total, with_cover = db.execute(
        "SELECT COUNT(*), COUNT(NULLIF(cover_image, '')) FROM books").fetchone()
    print(f"Covers linked: {linked}, unlinked (file missing): {cleared}. "
          f"{with_cover} of {total} books now have a cover.")


def add_user(email, name, role, password=None, quiet=False):
    db = connect()
    email = email.strip().lower()
    if db.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
        sys.exit(f"{email} already exists.")
    pw = password or ask_password()
    db.execute("INSERT INTO users (email, password_hash, full_name, role) VALUES (?,?,?,?)",
               (email, generate_password_hash(pw), name or "", role))
    if not quiet:
        print(f"Created {role} account {email}")


def main():
    p = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init")
    s = sub.add_parser("import-books")
    s.add_argument("file")
    sub.add_parser("link-covers")
    s = sub.add_parser("add-user")
    s.add_argument("email")
    s.add_argument("--name", default="")
    s.add_argument("--role", choices=("regular", "admin"), default="regular")
    s.add_argument("--password", help="optional: skip the hidden prompt")
    s = sub.add_parser("set-password")
    s.add_argument("email")
    s.add_argument("--password", help="optional: skip the hidden prompt")
    s = sub.add_parser("suspend")
    s.add_argument("email")
    s = sub.add_parser("activate")
    s.add_argument("email")
    sub.add_parser("seed-demo")
    a = p.parse_args()

    init_db()  # safe to run every time
    if a.cmd == "init":
        print("Database ready.")
    elif a.cmd == "import-books":
        import_books(a.file)
    elif a.cmd == "link-covers":
        link_covers()
    elif a.cmd == "add-user":
        add_user(a.email, a.name, a.role, password=check_pw(a.password))
    elif a.cmd == "set-password":
        db = connect()
        if not db.execute("SELECT 1 FROM users WHERE email = ?", (a.email.lower(),)).fetchone():
            sys.exit("No such user.")
        db.execute("UPDATE users SET password_hash = ? WHERE email = ?", (generate_password_hash(
            check_pw(a.password) or ask_password("New password")), a.email.lower()))
        print("Password updated.")
    elif a.cmd in ("suspend", "activate"):
        status = "Suspended" if a.cmd == "suspend" else "Active"
        n = connect().execute("UPDATE users SET status = ? WHERE email = ?",
                              (status, a.email.lower())).rowcount
        print("Done." if n else "No such user.")
    elif a.cmd == "seed-demo":
        print("Creating DEMO accounts with weak, well-known passwords. Do not use them on a real system.")
        for email, name, role, pw in (("admin@example.com", "Librarian", "admin", "admin"),
                                      ("student@example.com", "Juan Dela Cruz", "regular", "1234")):
            try:
                add_user(email, name, role, password=pw)
            except SystemExit as e:
                print(e)


if __name__ == "__main__":
    main()
