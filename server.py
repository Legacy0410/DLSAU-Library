"""ALIW Library System server: serves the website and the /api used by its pages.

Database: PostgreSQL. Set DATABASE_URL to your connection string before starting.
Run:  python server.py     then open  http://127.0.0.1:5000/login.html
"""
import base64
import hmac
import hashlib
import logging
import os
import re
import secrets
import smtplib
import time
import unicodedata
from contextlib import contextmanager
from datetime import date, datetime, timezone
from email.message import EmailMessage
from functools import wraps

import psycopg
from flask import Flask, g, jsonify, redirect, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
# PostgreSQL connection string (Neon, Supabase, Vercel Postgres, ...)
DATABASE_URL = os.environ.get(
    "DATABASE_URL") or os.environ.get("POSTGRES_URL") or ""
WEB_DIR = os.environ.get("WEB_DIR", os.path.join(BASE_DIR, "web"))
# book cover images (thumb/ and full/ folders, plus placeholder.svg)
COVERS_DIR = os.environ.get("COVERS_DIR", os.path.join(WEB_DIR, "covers"))
COVER_CACHE_SECONDS = int(os.environ.get(
    "COVER_CACHE_SECONDS", str(24 * 3600)))

# how long a book can be borrowed
LOAN_DAYS = int(os.environ.get("LOAN_DAYS", "7"))
FINE_PER_DAY = int(os.environ.get("FINE_PER_DAY", "5")
                   )    # pesos per overdue day
# matches the login page's rule
MIN_PASSWORD = 4
# the Create account page asks for at least this many
REGISTER_MIN_PASSWORD = 6
# profile picture data URL (the whole request is capped at 64 KB)
MAX_PICTURE_CHARS = 50_000
OTP_TTL_SECONDS = 10 * 60
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_SECONDS = 60
LOGIN_MAX_FAILS = 5
LOGIN_LOCK_SECONDS = 60
PAYMENT_METHODS = ("GCash", "Maya", "Credit / Debit Card")

try:
    from zoneinfo import ZoneInfo
    TZ = ZoneInfo(os.environ.get("TIMEZONE", "Asia/Manila"))
# tzdata missing (some Windows installs): use the computer's time
except Exception:
    TZ = None


# ----------------------------------------------------------------------------
# Database
# ----------------------------------------------------------------------------
class Row(tuple):
    """A result row you can read by column name (row["email"]) or by position (row[0])."""

    def __new__(cls, cols, vals):
        self = super().__new__(cls, vals)
        self._cols = cols
        return self

    def __getitem__(self, key):
        if isinstance(key, str):
            try:
                return tuple.__getitem__(self, self._cols.index(key))
            except ValueError:
                raise KeyError(key) from None
        return tuple.__getitem__(self, key)

    def keys(self):
        return list(self._cols)


def _row_factory(cursor):
    cols = [c.name for c in cursor.description] if cursor.description else []
    return lambda vals: Row(cols, vals)


class DB:
    """Small wrapper around a Postgres connection so queries can keep using ? placeholders."""

    def __init__(self, conn):
        self.conn = conn

    def execute(self, sql, params=()):
        return self.conn.execute(sql.replace("%", "%%").replace("?", "%s"), params)

    def close(self):
        self.conn.close()


def connect(url=None):
    url = url or DATABASE_URL
    if not url:
        raise RuntimeError(
            "DATABASE_URL is not set. Set it to your PostgreSQL connection string.")
    # autocommit; we use explicit BEGIN. prepare_threshold=None keeps it working behind a
    # connection pooler (Neon's -pooler host, PgBouncer).
    conn = psycopg.connect(url, autocommit=True, row_factory=_row_factory,
                           prepare_threshold=None, connect_timeout=10)
    return DB(conn)


def init_db(url=None):
    db = connect(url)
    with open(os.path.join(BASE_DIR, "schema.sql"), encoding="utf-8") as f:
        db.conn.execute(f.read())
    db.close()


@contextmanager
def tx(db):
    """One all-or-nothing database transaction (one writer at a time)."""
    db.execute("BEGIN")
    try:
        # same effect as SQLite's BEGIN IMMEDIATE: write transactions run one after another
        db.execute("SELECT pg_advisory_xact_lock(7461)")
        yield
        db.execute("COMMIT")
    except BaseException:
        db.execute("ROLLBACK")
        raise


class Fail(Exception):
    """A business-rule failure shown to the student (returned as success: false)."""


def today():
    return (datetime.now(TZ) if TZ else datetime.now()).date()


def days_late(due_iso, end=None):
    return max(0, ((end or today()) - date.fromisoformat(due_iso)).days)


# ----------------------------------------------------------------------------
# App
# ----------------------------------------------------------------------------
def load_secret_key():
    key = os.environ.get("SECRET_KEY")
    if key:
        return key
    path = os.path.join(BASE_DIR, ".secret_key")
    if not os.path.exists(path):
        with open(path, "w") as f:
            f.write(secrets.token_hex(32))
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass
    with open(path) as f:
        return f.read().strip()


app = Flask(__name__, static_folder=None)
app.secret_key = load_secret_key()
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    # set HTTPS=1 when served over https
    SESSION_COOKIE_SECURE=os.environ.get("HTTPS", "0") == "1",
    MAX_CONTENT_LENGTH=64 * 1024,
)
log = logging.getLogger("library")


def get_db():
    if "db" not in g:
        g.db = connect()
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


@app.before_request
def require_json_for_api_posts():
    if request.path.startswith("/api/") and request.method == "POST" and not request.is_json:
        return jsonify(success=False, msg="Expected a JSON request."), 415


@app.after_request
def security_headers(resp):
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "same-origin"
    if request.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


@app.errorhandler(404)
def not_found(_e):
    if request.path.startswith("/api/"):
        return jsonify(success=False, msg="Not found."), 404
    return "Not found", 404


@app.errorhandler(405)
def bad_method(_e):
    return jsonify(success=False, msg="Method not allowed."), 405


@app.errorhandler(Exception)
def server_error(e):
    from werkzeug.exceptions import HTTPException
    if isinstance(e, HTTPException):
        return jsonify(success=False, msg=e.description), e.code
    log.exception("Unhandled error")
    return jsonify(success=False, msg="Server error. Please try again."), 500


# ----------------------------------------------------------------------------
# Auth helpers
# ----------------------------------------------------------------------------
def body():
    return request.get_json(silent=True) or {}


def current_user():
    uid = session.get("uid")
    if not uid:
        return None
    u = get_db().execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
    if u is None or u["status"] != "Active":
        session.clear()
        return None
    return u


def login_required(fn):
    @wraps(fn)
    def wrapper(*a, **kw):
        u = current_user()
        if u is None:
            return jsonify(success=False, msg="Please sign in."), 401
        g.user = u
        return fn(*a, **kw)
    return wrapper


def admin_required(fn):
    @wraps(fn)
    @login_required
    def wrapper(*a, **kw):
        if g.user["role"] != "admin":
            return jsonify(success=False, msg="Not allowed."), 403
        return fn(*a, **kw)
    return wrapper


_fails = {}  # (ip, username) -> [count, locked_until]


def locked_out(key):
    rec = _fails.get(key)
    return bool(rec and rec[1] > time.time())


def record_fail(key):
    rec = _fails.setdefault(key, [0, 0.0])
    if rec[1] and rec[1] <= time.time():
        rec[0], rec[1] = 0, 0.0
    rec[0] += 1
    if rec[0] >= LOGIN_MAX_FAILS:
        rec[0], rec[1] = 0, time.time() + LOGIN_LOCK_SECONDS


_DUMMY_HASH = generate_password_hash("not-a-real-password")


@app.post("/api/login")
def api_login():
    d = body()
    username = str(d.get("username", "")).strip().lower()
    password = str(d.get("password", ""))
    key = (request.remote_addr, username)
    if locked_out(key):
        return jsonify(found=True, suspended=False, valid=False, locked=True), 429

    u = get_db().execute("SELECT * FROM users WHERE email = ?", (username,)).fetchone()
    # same work either way
    ok = check_password_hash(
        u["password_hash"] if u else _DUMMY_HASH, password)
    if u is None or not ok:
        record_fail(key)
        return jsonify(found=u is not None, suspended=False, valid=False)
    if u["status"] != "Active":
        return jsonify(found=True, suspended=True)

    _fails.pop(key, None)
    session.clear()
    session["uid"] = u["id"]
    return jsonify(found=True, suspended=False, valid=True, role=u["role"])


@app.post("/api/logout")
def api_logout():
    session.clear()
    return jsonify(success=True)


# ----------------------------------------------------------------------------
# Create account (the sign-up form on the login page)
# ----------------------------------------------------------------------------
def clean_full_name(v):
    """3-50 letters, spaces, dots, hyphens or apostrophes (same rule as the login page)."""
    name = " ".join(str(v or "").split())
    def is_letter(c): return c.isalpha(
    ) or unicodedata.category(c).startswith("M")
    if 3 <= len(name) <= 50 and is_letter(name[0]) and all(is_letter(c) or c in " .'\u2019-" for c in name):
        return name
    return None


def valid_school_id(v):
    """Format 2024-00-123456 (same rule as the login page)."""
    return bool(re.fullmatch(r"\d{4}-\d{2}-\d{6}", v)) and 1946 <= int(v[:4]) <= 2026 and v[5:7] == "00"


@app.post("/api/register")
def api_register():
    d = body()
    name = clean_full_name(d.get("full_name"))
    email = clean_email(d.get("email"))
    school_id = str(d.get("idNumber", "")).strip()
    pw = str(d.get("password", ""))
    if not name:
        return jsonify(success=False, msg="Enter your full name (3-50 letters, spaces, dots, hyphens or apostrophes).")
    if not email:
        return jsonify(success=False, msg="Enter a valid email address.")
    if not email.endswith("@dlsau.edu.ph") or len(email) == len("@dlsau.edu.ph"):
        return jsonify(success=False, msg="Use your DLSAU email (must end with @dlsau.edu.ph).")
    if not valid_school_id(school_id):
        return jsonify(success=False, msg="Enter a valid School ID number.")
    if not (REGISTER_MIN_PASSWORD <= len(pw) <= 128):
        return jsonify(success=False, msg=f"Use at least {REGISTER_MIN_PASSWORD} characters for your password.")
    db = get_db()
    try:
        with tx(db):
            if db.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
                raise Fail("That email is already registered.")
            if db.execute("SELECT 1 FROM users WHERE id_number = ?", (school_id,)).fetchone():
                raise Fail("That School ID number is already registered.")
            db.execute("INSERT INTO users (email, password_hash, full_name, role, id_number) VALUES (?,?,?, 'regular', ?)",
                       (email, generate_password_hash(pw), name, school_id))
        return jsonify(success=True)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


# ----------------------------------------------------------------------------
# Forgot password (OTP by email)
# ----------------------------------------------------------------------------
def otp_hash(identifier, otp):
    return hmac.new(app.secret_key.encode(), f"{identifier}|{otp}".encode(), hashlib.sha256).hexdigest()


def send_otp_email(to, otp):
    host = os.environ.get("SMTP_HOST")
    if not host:  # development: no mail server configured, print the code in the server console
        print(f"[DEV] Verification code for {to}: {otp}")
        return True
    try:
        msg = EmailMessage()
        msg["Subject"] = "ALIW Library System - Password reset code"
        msg["From"] = os.environ.get(
            "SMTP_FROM", os.environ.get("SMTP_USER", "no-reply@localhost"))
        msg["To"] = to
        msg.set_content(f"Your verification code is {otp}. It expires in {OTP_TTL_SECONDS // 60} minutes.\n"
                        "If you did not request this, you can ignore this email.")
        port = int(os.environ.get("SMTP_PORT", "587"))
        if port == 465:
            server = smtplib.SMTP_SSL(host, port, timeout=15)
        else:
            server = smtplib.SMTP(host, port, timeout=15)
            server.starttls()
        with server:
            if os.environ.get("SMTP_USER"):
                server.login(os.environ["SMTP_USER"],
                             os.environ.get("SMTP_PASSWORD", ""))
            server.send_message(msg)
        return True
    except Exception:
        log.exception("Could not send OTP email")
        return False


def find_user(identifier):
    return get_db().execute("SELECT * FROM users WHERE email = ?", (str(identifier).strip().lower(),)).fetchone()


@app.post("/api/forgot/email")
def forgot_email():
    u = find_user(body().get("identifier", ""))
    return jsonify(email=u["email"] if u else None)


@app.post("/api/forgot/send-otp")
def forgot_send_otp():
    u = find_user(body().get("identifier", ""))
    if u is None or u["status"] != "Active":
        return jsonify(success=False)
    db = get_db()
    ident = u["email"].lower()
    prev = db.execute(
        "SELECT created_at FROM otps WHERE identifier = ?", (ident,)).fetchone()
    if prev and time.time() - prev["created_at"] < OTP_RESEND_SECONDS:
        return jsonify(success=False, msg="Please wait a minute before requesting another code.")
    otp = f"{secrets.randbelow(1_000_000):06d}"
    if not send_otp_email(u["email"], otp):
        return jsonify(success=False)
    now = time.time()
    db.execute("INSERT INTO otps (identifier, otp_hash, expires_at, created_at, attempts) VALUES (?,?,?,?,0) "
               "ON CONFLICT (identifier) DO UPDATE SET otp_hash = EXCLUDED.otp_hash, "
               "expires_at = EXCLUDED.expires_at, created_at = EXCLUDED.created_at, attempts = 0",
               (ident, otp_hash(ident, otp), now + OTP_TTL_SECONDS, now))
    return jsonify(success=True)


def check_otp(ident, otp, consume=False):
    """True if the code is right. Wrong guesses are counted; too many burn the code."""
    db = get_db()
    row = db.execute("SELECT * FROM otps WHERE identifier = ?",
                     (ident,)).fetchone()
    if row is None or row["expires_at"] < time.time() or row["attempts"] >= OTP_MAX_ATTEMPTS:
        return False
    if not hmac.compare_digest(row["otp_hash"], otp_hash(ident, str(otp).strip())):
        db.execute(
            "UPDATE otps SET attempts = attempts + 1 WHERE identifier = ?", (ident,))
        return False
    if consume:
        db.execute("DELETE FROM otps WHERE identifier = ?", (ident,))
    return True


@app.post("/api/forgot/verify-otp")
def forgot_verify_otp():
    d = body()
    u = find_user(d.get("identifier", ""))
    return jsonify(valid=bool(u) and check_otp(u["email"].lower(), d.get("otp", "")))


@app.post("/api/forgot/update-password")
def forgot_update_password():
    d = body()
    u = find_user(d.get("identifier", ""))
    new_pw = str(d.get("newPassword", ""))
    if u is None or not check_otp(u["email"].lower(), d.get("otp", ""), consume=True):
        return jsonify(success=False, msg="The verification code is invalid or has expired.")
    if not (MIN_PASSWORD <= len(new_pw) <= 128):
        return jsonify(success=False, msg=f"Password must be at least {MIN_PASSWORD} characters.")
    get_db().execute("UPDATE users SET password_hash = ? WHERE id = ?",
                     (generate_password_hash(new_pw), u["id"]))
    return jsonify(success=True)


# ----------------------------------------------------------------------------
# Catalog + borrowing
# ----------------------------------------------------------------------------
def cover_url(r, size):
    name = r["cover_image"] if "cover_image" in r.keys() else None
    return f"/covers/{size}/{name}" if name else None


def book_json(r):
    return {
        "book_code": r["book_code"], "author_name": r["author_name"], "book_title": r["book_title"],
        "category": r["category"], "publication_year": r["publication_year"],
        "is_borrowed": 1 if r["available_copies"] == 0 else 0,
        "total_copies": r["total_copies"], "available_copies": r["available_copies"],
        # None when the book has no cover: the page then shows the placeholder
        "cover_url": cover_url(r, "full"), "thumb_url": cover_url(r, "thumb"),
    }


@app.post("/api/books")
@login_required
def api_books():
    rows = get_db().execute(
        "SELECT * FROM books ORDER BY lower(book_title)").fetchall()
    return jsonify([book_json(r) for r in rows])


@app.post("/api/borrow")
@login_required
def api_borrow():
    code = str(body().get("book_code", "")).strip()
    db = get_db()
    try:
        with tx(db):
            book = db.execute(
                "SELECT book_code FROM books WHERE book_code = ?", (code,)).fetchone()
            if book is None:
                raise Fail("Book not found.")
            if db.execute("SELECT 1 FROM borrowings WHERE user_id = ? AND book_code = ? "
                          "AND status IN ('borrowed','return_requested')", (g.user["id"], code)).fetchone():
                raise Fail("You have already borrowed this book.")
            took = db.execute("UPDATE books SET available_copies = available_copies - 1 "
                              "WHERE book_code = ? AND available_copies > 0", (code,)).rowcount
            if not took:
                raise Fail("No copies of this book are available right now.")
            start = today()
            due = start.fromordinal(start.toordinal() + LOAN_DAYS)
            db.execute("INSERT INTO borrowings (user_id, book_code, borrowed_on, due_date, status) "
                       "VALUES (?,?,?,?, 'borrowed')", (g.user["id"], code, start.isoformat(), due.isoformat()))
        return jsonify(success=True, due_date=due.isoformat())
    except Fail as e:
        return jsonify(success=False, msg=str(e))


def accrued_fine(row):
    """Fine so far on a book the student still has. Stops growing once a return was requested."""
    if row["status"] == "borrowed":
        return days_late(row["due_date"]) * FINE_PER_DAY
    if row["status"] == "return_requested":
        end = date.fromisoformat(
            row["return_requested_on"]) if row["return_requested_on"] else today()
        return days_late(row["due_date"], end) * FINE_PER_DAY
    return 0


BORROW_SQL = ("SELECT b.*, k.book_title FROM borrowings b JOIN books k ON k.book_code = b.book_code "
              "WHERE b.user_id = ? ")


@app.post("/api/student/info")
@login_required
def student_info():
    u = g.user
    return jsonify(name=u["full_name"] or u["email"].split("@")[0], profile_picture=u["profile_picture"])


# ----------------------------------------------------------------------------
# Account settings (the signed-in student edits their own account)
# ----------------------------------------------------------------------------
_PIC_RE = re.compile(
    r"^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$")


def valid_picture(data_url):
    """True only for a small, genuine JPEG / PNG / WEBP data URL."""
    if not isinstance(data_url, str) or len(data_url) > MAX_PICTURE_CHARS:
        return False
    m = _PIC_RE.match(data_url)
    if not m:
        return False
    try:
        raw = base64.b64decode(m.group(2), validate=True)
    except ValueError:
        return False
    kind = m.group(1)
    if kind == "jpeg":
        return raw[:3] == b"\xff\xd8\xff"
    if kind == "png":
        return raw[:8] == b"\x89PNG\r\n\x1a\n"
    return raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"


@app.post("/api/student/update")
@login_required
def student_update_profile():
    name = " ".join(str(body().get("name", "")).split())
    if not (2 <= len(name) <= 100):
        return jsonify(success=False, msg="Please enter your full name (2 to 100 characters).")
    get_db().execute(
        "UPDATE users SET full_name = ? WHERE id = ?", (name, g.user["id"]))
    return jsonify(success=True, name=name)


@app.post("/api/student/picture")
@login_required
def student_update_picture():
    pic = body().get("profile_picture")
    if pic is not None and not valid_picture(pic):
        return jsonify(success=False, msg="That image could not be used. Please choose a smaller JPG, PNG or WEBP photo.")
    get_db().execute(
        "UPDATE users SET profile_picture = ? WHERE id = ?", (pic, g.user["id"]))
    return jsonify(success=True)


@app.post("/api/student/password")
@login_required
def student_change_password():
    d = body()
    current, new_pw = str(d.get("current_password", "")
                          ), str(d.get("new_password", ""))
    key = (request.remote_addr, "pw:" + g.user["email"])
    if locked_out(key):
        return jsonify(success=False, msg="Too many attempts. Please wait a minute and try again."), 429
    if not check_password_hash(g.user["password_hash"], current):
        record_fail(key)
        return jsonify(success=False, msg="Your current password is incorrect.")
    _fails.pop(key, None)
    if not (MIN_PASSWORD <= len(new_pw) <= 128):
        return jsonify(success=False, msg=f"New password must be at least {MIN_PASSWORD} characters.")
    if new_pw == current:
        return jsonify(success=False, msg="New password must be different from the current one.")
    get_db().execute("UPDATE users SET password_hash = ? WHERE id = ?",
                     (generate_password_hash(new_pw), g.user["id"]))
    return jsonify(success=True)


@app.post("/api/student/borrowings")
@login_required
def student_borrowings():
    rows = get_db().execute(BORROW_SQL + "ORDER BY b.id DESC",
                            (g.user["id"],)).fetchall()
    return jsonify(borrowings=[{
        "id": r["id"], "book_code": r["book_code"], "book_title": r["book_title"],
        "borrowed_on": r["borrowed_on"], "due_date": r["due_date"], "returned_on": r["returned_on"],
        "status": r["status"], "accrued_fine": accrued_fine(r),
    } for r in rows])


@app.post("/api/student/request-return")
@login_required
def student_request_return():
    codes = body().get("book_codes")
    if not isinstance(codes, list) or not codes or len(codes) > 50 or not all(isinstance(c, str) for c in codes):
        return jsonify(success=False, msg="Please add at least one book to your return queue.")
    db = get_db()
    try:
        with tx(db):
            picked = []
            for code in dict.fromkeys(codes):  # unique, keeps order
                r = db.execute(BORROW_SQL + "AND b.book_code = ? AND b.status = 'borrowed'",
                               (g.user["id"], code)).fetchone()
                if r is None:
                    raise Fail(
                        "One of the books was not found in your current borrowings.")
                if days_late(r["due_date"]) > 0:
                    raise Fail(
                        f'"{r["book_title"]}" is overdue. Please return it from Fines & Payments.')
                picked.append(r)
            for r in picked:
                db.execute("UPDATE borrowings SET status = 'return_requested', return_requested_on = ? WHERE id = ?",
                           (today().isoformat(), r["id"]))
        return jsonify(success=True, records=[{
            "book_code": r["book_code"], "book_title": r["book_title"],
            "borrowed_on": r["borrowed_on"], "due_date": r["due_date"]} for r in picked])
    except Fail as e:
        return jsonify(success=False, msg=str(e))


# ----------------------------------------------------------------------------
# Fines + payments
# ----------------------------------------------------------------------------
def fine_json(r):
    return {"id": r["id"], "book_code": r["book_code"], "book_title": r["book_title"], "kind": r["kind"],
            "reason": r["reason"], "amount": r["amount"], "created_on": r["created_on"], "status": r["status"]}


def accruing_for(db, uid):
    rows = db.execute(
        BORROW_SQL + "AND b.status IN ('borrowed','return_requested') ORDER BY b.due_date", (uid,)).fetchall()
    out = []
    for r in rows:
        fine = accrued_fine(r)
        if fine > 0:
            out.append({"book_code": r["book_code"], "book_title": r["book_title"], "borrowed_on": r["borrowed_on"],
                        "due_date": r["due_date"], "days_late": fine // FINE_PER_DAY, "amount": fine})
    return out


@app.post("/api/student/fines")
@login_required
def student_fines_total():
    db = get_db()
    unpaid = db.execute("SELECT COALESCE(SUM(amount),0) FROM fines WHERE user_id = ? AND status = 'unpaid'",
                        (g.user["id"],)).fetchone()[0]
    growing = sum(a["amount"] for a in accruing_for(db, g.user["id"]))
    return jsonify(total=unpaid + growing)


@app.post("/api/student/fines/overview")
@login_required
def student_fines_overview():
    db, uid = get_db(), g.user["id"]
    fines = db.execute(
        "SELECT * FROM fines WHERE user_id = ? AND status = 'unpaid' ORDER BY id DESC", (uid,)).fetchall()
    payments = []
    for p in db.execute("SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC LIMIT 100", (uid,)).fetchall():
        items = db.execute(
            "SELECT book_title, reason, amount FROM fines WHERE payment_id = ? ORDER BY id", (p["id"],)).fetchall()
        payments.append({"ref": p["ref"], "method": p["method"], "paid_on": p["paid_at"][:10], "paid_at": p["paid_at"],
                         "total": p["total"], "items": [dict(i) for i in items]})
    return jsonify(fines=[fine_json(f) for f in fines], accruing=accruing_for(db, uid), payments=payments,
                   fine_per_day=FINE_PER_DAY)


@app.post("/api/student/fines/return")
@login_required
def student_return_overdue():
    code = str(body().get("book_code", "")).strip()
    db = get_db()
    try:
        with tx(db):
            r = db.execute(BORROW_SQL + "AND b.book_code = ? AND b.status IN ('borrowed','return_requested')",
                           (g.user["id"], code)).fetchone()
            if r is None:
                raise Fail("This borrowing was not found.")
            late = days_late(r["due_date"])
            if late < 1:
                raise Fail("This book is not overdue.")
            amount = late * FINE_PER_DAY
            now = today().isoformat()
            db.execute(
                "UPDATE borrowings SET status = 'returned', returned_on = ? WHERE id = ?", (now, r["id"]))
            db.execute(
                "UPDATE books SET available_copies = LEAST(available_copies + 1, total_copies) WHERE book_code = ?", (code,))
            reason = f"Overdue by {late} day{'' if late == 1 else 's'} (\u20b1{FINE_PER_DAY}/day)"
            cur = db.execute("INSERT INTO fines (user_id, borrowing_id, book_code, book_title, kind, reason, amount, created_on) "
                             "VALUES (?,?,?,?, 'overdue', ?,?,?) RETURNING id",
                             (g.user["id"], r["id"], code, r["book_title"], reason, amount, now))
            fine = db.execute("SELECT * FROM fines WHERE id = ?",
                              (cur.fetchone()[0],)).fetchone()
        return jsonify(success=True, fine=fine_json(fine))
    except Fail as e:
        return jsonify(success=False, msg=str(e))


@app.post("/api/student/fines/pay")
@login_required
def student_pay():
    """Marks fines as paid and records the payment.
    NOTE: this does NOT charge money. For real GCash / Maya / card payments, call your payment
    provider here and only continue once it confirms the charge."""
    d = body()
    ids, method = d.get("fine_ids"), d.get("method")
    if method not in PAYMENT_METHODS:
        return jsonify(success=False, msg="Please choose a payment method.")
    if not isinstance(ids, list) or not ids or len(ids) > 100 or not all(isinstance(i, int) and not isinstance(i, bool) for i in ids):
        return jsonify(success=False, msg="Please choose the fines to pay.")
    ids = list(dict.fromkeys(ids))
    db = get_db()
    try:
        with tx(db):
            marks = ",".join("?" * len(ids))
            rows = db.execute(
                f"SELECT * FROM fines WHERE user_id = ? AND id IN ({marks})", [g.user["id"], *ids]).fetchall()
            if len(rows) != len(ids):
                raise Fail("One of the fines was not found.")
            if any(r["status"] != "unpaid" for r in rows):
                raise Fail("One of the fines is already paid.")
            total = sum(r["amount"] for r in rows)
            now = (datetime.now(TZ) if TZ else datetime.now()
                   ).replace(microsecond=0)
            while True:
                ref = f"PAY-{now:%Y%m%d}-{secrets.randbelow(900000) + 100000}"
                if not db.execute("SELECT 1 FROM payments WHERE ref = ?", (ref,)).fetchone():
                    break
            cur = db.execute("INSERT INTO payments (ref, user_id, method, total, paid_at) VALUES (?,?,?,?,?) RETURNING id",
                             (ref, g.user["id"], method, total, now.isoformat()))
            db.execute(f"UPDATE fines SET status = 'paid', payment_id = ? WHERE id IN ({marks})", [
                       cur.fetchone()[0], *ids])
        return jsonify(success=True, payment={
            "ref": ref, "method": method, "paid_on": now.date().isoformat(), "paid_at": now.isoformat(), "total": total,
            "items": [{"book_title": r["book_title"], "reason": r["reason"], "amount": r["amount"]} for r in rows]})
    except Fail as e:
        return jsonify(success=False, msg=str(e))


# ----------------------------------------------------------------------------
# Librarian (admin) actions. API only for now: there is no admin web page yet.
# ----------------------------------------------------------------------------
@app.post("/api/admin/returns")
@admin_required
def admin_pending_returns():
    rows = get_db().execute(
        "SELECT b.id, u.email, u.full_name, b.book_code, k.book_title, b.borrowed_on, b.due_date, b.return_requested_on "
        "FROM borrowings b JOIN users u ON u.id = b.user_id JOIN books k ON k.book_code = b.book_code "
        "WHERE b.status = 'return_requested' ORDER BY b.return_requested_on, b.id").fetchall()
    return jsonify(returns=[dict(r) for r in rows])


@app.post("/api/admin/returns/approve")
@admin_required
def admin_approve_return():
    bid = body().get("borrowing_id")
    if not isinstance(bid, int) or isinstance(bid, bool):
        return jsonify(success=False, msg="borrowing_id is required.")
    db = get_db()
    try:
        with tx(db):
            r = db.execute(
                "SELECT * FROM borrowings WHERE id = ? AND status = 'return_requested'", (bid,)).fetchone()
            if r is None:
                raise Fail("No pending return with that id.")
            db.execute("UPDATE borrowings SET status = 'returned', returned_on = ? WHERE id = ?",
                       (today().isoformat(), bid))
            db.execute(
                "UPDATE books SET available_copies = LEAST(available_copies + 1, total_copies) WHERE book_code = ?", (r["book_code"],))
        return jsonify(success=True)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


@app.post("/api/admin/fines/damage")
@admin_required
def admin_damage_fine():
    d = body()
    amount, reason = d.get("amount"), str(
        d.get("reason", "")).strip()[:200] or "Damaged book"
    if not isinstance(amount, int) or isinstance(amount, bool) or not (1 <= amount <= 100000):
        return jsonify(success=False, msg="amount must be a whole number of pesos.")
    db = get_db()
    u = db.execute("SELECT id FROM users WHERE email = ?",
                   (str(d.get("user_email", "")).strip().lower(),)).fetchone()
    k = db.execute("SELECT book_code, book_title FROM books WHERE book_code = ?", (str(
        d.get("book_code", "")).strip(),)).fetchone()
    if u is None or k is None:
        return jsonify(success=False, msg="Student or book not found.")
    db.execute("INSERT INTO fines (user_id, book_code, book_title, kind, reason, amount, created_on) VALUES (?,?,?, 'damaged', ?,?,?)",
               (u["id"], k["book_code"], k["book_title"], reason, amount, today().isoformat()))
    return jsonify(success=True)


@app.post("/api/admin/books/add")
@admin_required
def admin_add_book():
    d = body()
    code = str(d.get("book_code", "")).strip()[:40]
    author = str(d.get("author_name", "")).strip()[:200]
    title = str(d.get("book_title", "")).strip()[:300]
    category = str(d.get("category", "")).strip()[:100]
    year = str(d.get("publication_year", "")).strip()
    copies = d.get("total_copies")
    if not code or not title or not author or not category:
        return jsonify(success=False, msg="Please fill in all fields.")
    if not (year.isdigit() and len(year) == 4):
        return jsonify(success=False, msg="Publication year must be a 4-digit year.")
    if not isinstance(copies, int) or isinstance(copies, bool) or not (1 <= copies <= 1000):
        return jsonify(success=False, msg="Total copies must be a whole number from 1 to 1000.")
    db = get_db()
    try:
        with tx(db):
            if db.execute("SELECT 1 FROM books WHERE book_code = ?", (code,)).fetchone():
                raise Fail("That book code already exists.")
            db.execute("INSERT INTO books (book_code, author_name, book_title, category, publication_year, "
                       "total_copies, available_copies) VALUES (?,?,?,?,?,?,?)",
                       (code, author, title, category, year, copies, copies))
        return jsonify(success=True)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


@app.post("/api/admin/books/update")
@admin_required
def admin_update_book():
    d = body()
    code = str(d.get("book_code", "")).strip()
    author = str(d.get("author_name", "")).strip()[:200]
    title = str(d.get("book_title", "")).strip()[:300]
    category = str(d.get("category", "")).strip()[:100]
    year = str(d.get("publication_year", "")).strip()
    copies = d.get("total_copies")
    if not title or not author or not category:
        return jsonify(success=False, msg="Please fill in all fields.")
    if not (year.isdigit() and len(year) == 4):
        return jsonify(success=False, msg="Publication year must be a 4-digit year.")
    if not isinstance(copies, int) or isinstance(copies, bool) or not (1 <= copies <= 1000):
        return jsonify(success=False, msg="Total copies must be a whole number from 1 to 1000.")
    db = get_db()
    try:
        with tx(db):
            book = db.execute(
                "SELECT total_copies, available_copies FROM books WHERE book_code = ?", (code,)).fetchone()
            if book is None:
                raise Fail("Book not found.")
            # copies that are out on loan right now stay out: only the shelf stock changes
            out = book["total_copies"] - book["available_copies"]
            if copies < out:
                raise Fail(
                    f"Total copies cannot be less than the {out} cop{'y' if out == 1 else 'ies'} currently borrowed.")
            db.execute("UPDATE books SET author_name = ?, book_title = ?, category = ?, publication_year = ?, "
                       "total_copies = ?, available_copies = ? WHERE book_code = ?",
                       (author, title, category, year, copies, copies - out, code))
        return jsonify(success=True)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


@app.post("/api/admin/books/remove")
@admin_required
def admin_remove_book():
    code = str(body().get("book_code", "")).strip()
    db = get_db()
    try:
        with tx(db):
            if db.execute("SELECT 1 FROM books WHERE book_code = ?", (code,)).fetchone() is None:
                raise Fail("Book not found.")
            out = db.execute("SELECT COUNT(*) FROM borrowings WHERE book_code = ? "
                             "AND status IN ('borrowed','return_requested')", (code,)).fetchone()[0]
            if out:
                raise Fail(
                    f"Cannot remove: {out} cop{'y is' if out == 1 else 'ies are'} currently borrowed.")
            if db.execute("SELECT 1 FROM borrowings WHERE book_code = ?", (code,)).fetchone():
                raise Fail(
                    "Cannot remove: this book has borrowing history. Records of past loans must be kept.")
            db.execute("DELETE FROM books WHERE book_code = ?", (code,))
        return jsonify(success=True)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


@app.post("/api/admin/borrowings")
@admin_required
def admin_borrowings():
    rows = get_db().execute(
        "SELECT b.id, b.user_id, u.email, u.full_name, b.book_code, k.book_title, b.borrowed_on, b.due_date, "
        "b.return_requested_on, b.returned_on, b.status "
        "FROM borrowings b JOIN users u ON u.id = b.user_id JOIN books k ON k.book_code = b.book_code "
        "ORDER BY b.borrowed_on DESC, b.id DESC").fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["overdue"] = r["status"] in (
            "borrowed", "return_requested") and days_late(r["due_date"]) > 0
        out.append(d)
    return jsonify(borrowings=out)


@app.post("/api/admin/borrowings/update-due")
@admin_required
def admin_update_due():
    d = body()
    bid, due = d.get("borrowing_id"), str(d.get("due_date", "")).strip()
    if not isinstance(bid, int) or isinstance(bid, bool):
        return jsonify(success=False, msg="borrowing_id is required.")
    try:
        due_d = date.fromisoformat(due)
    except ValueError:
        return jsonify(success=False, msg="Please enter a valid due date.")
    db = get_db()
    try:
        with tx(db):
            r = db.execute(
                "SELECT * FROM borrowings WHERE id = ?", (bid,)).fetchone()
            if r is None:
                raise Fail("Borrowing record not found.")
            if r["status"] == "returned":
                raise Fail(
                    "This book was already returned. Its due date can no longer be changed.")
            if due_d < date.fromisoformat(r["borrowed_on"]):
                raise Fail(
                    "The due date cannot be earlier than the borrowed date.")
            db.execute("UPDATE borrowings SET due_date = ? WHERE id = ?",
                       (due_d.isoformat(), bid))
        return jsonify(success=True)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


@app.post("/api/admin/borrowings/remove")
@admin_required
def admin_remove_borrowing():
    bid = body().get("borrowing_id")
    if not isinstance(bid, int) or isinstance(bid, bool):
        return jsonify(success=False, msg="borrowing_id is required.")
    db = get_db()
    try:
        with tx(db):
            r = db.execute(
                "SELECT * FROM borrowings WHERE id = ?", (bid,)).fetchone()
            if r is None:
                raise Fail("Borrowing record not found.")
            if db.execute("SELECT 1 FROM fines WHERE borrowing_id = ?", (bid,)).fetchone():
                raise Fail(
                    "Cannot remove: this record has fines attached to it.")
            if r["status"] in ("borrowed", "return_requested"):
                # the copy was never given back, so put it back on the shelf
                db.execute("UPDATE books SET available_copies = LEAST(available_copies + 1, total_copies) "
                           "WHERE book_code = ?", (r["book_code"],))
            db.execute("DELETE FROM borrowings WHERE id = ?", (bid,))
        return jsonify(success=True)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


def user_json(r):
    return {"id": r["id"], "email": r["email"], "full_name": r["full_name"], "role": r["role"],
            "status": r["status"], "created_at": r["created_at"],
            "id_number": r["id_number"] if "id_number" in r.keys() else None}


def clean_email(v):
    e = str(v or "").strip().lower()
    ok = 3 <= len(e) <= 254 and e.count("@") == 1 and " " not in e and "." in e.split("@")[1] \
        and not e.startswith("@") and not e.endswith(".")
    return e if ok else None


@app.post("/api/admin/users")
@admin_required
def admin_users():
    rows = get_db().execute("SELECT id, email, full_name, role, status, created_at, id_number FROM users "
                            "ORDER BY lower(full_name), email").fetchall()
    return jsonify(users=[user_json(r) for r in rows], me=g.user["id"])


@app.post("/api/admin/users/add")
@admin_required
def admin_add_user():
    d = body()
    email = clean_email(d.get("email"))
    name = str(d.get("full_name", "")).strip()[:200]
    role = d.get("role", "regular")
    pw = str(d.get("password", ""))
    if not email:
        return jsonify(success=False, msg="Please enter a valid email address.")
    if not name:
        return jsonify(success=False, msg="Please enter the user's full name.")
    if role not in ("regular", "admin"):
        return jsonify(success=False, msg="Invalid role.")
    if not (MIN_PASSWORD <= len(pw) <= 128):
        return jsonify(success=False, msg=f"Password must be at least {MIN_PASSWORD} characters.")
    db = get_db()
    try:
        with tx(db):
            if db.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
                raise Fail("That email is already registered.")
            db.execute("INSERT INTO users (email, password_hash, full_name, role) VALUES (?,?,?,?)",
                       (email, generate_password_hash(pw), name, role))
        return jsonify(success=True)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


@app.post("/api/admin/users/update")
@admin_required
def admin_update_user():
    d = body()
    uid = d.get("user_id")
    name = str(d.get("full_name", "")).strip()[:200]
    role = d.get("role")
    pw = str(d.get("password", "") or "")
    if not isinstance(uid, int) or isinstance(uid, bool):
        return jsonify(success=False, msg="user_id is required.")
    if not name:
        return jsonify(success=False, msg="Please enter the user's full name.")
    if role not in ("regular", "admin"):
        return jsonify(success=False, msg="Invalid role.")
    if pw and not (MIN_PASSWORD <= len(pw) <= 128):
        return jsonify(success=False, msg=f"Password must be at least {MIN_PASSWORD} characters.")
    db = get_db()
    try:
        with tx(db):
            u = db.execute("SELECT * FROM users WHERE id = ?",
                           (uid,)).fetchone()
            if u is None:
                raise Fail("User not found.")
            if uid == g.user["id"] and role != u["role"]:
                raise Fail("You cannot change your own role.")
            db.execute(
                "UPDATE users SET full_name = ?, role = ? WHERE id = ?", (name, role, uid))
            if pw:
                db.execute("UPDATE users SET password_hash = ? WHERE id = ?",
                           (generate_password_hash(pw), uid))
        return jsonify(success=True)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


@app.post("/api/admin/users/toggle-status")
@admin_required
def admin_toggle_user():
    uid = body().get("user_id")
    if not isinstance(uid, int) or isinstance(uid, bool):
        return jsonify(success=False, msg="user_id is required.")
    db = get_db()
    try:
        with tx(db):
            u = db.execute("SELECT * FROM users WHERE id = ?",
                           (uid,)).fetchone()
            if u is None:
                raise Fail("User not found.")
            if uid == g.user["id"]:
                raise Fail("You cannot suspend your own account.")
            new = "Suspended" if u["status"] == "Active" else "Active"
            db.execute("UPDATE users SET status = ? WHERE id = ?", (new, uid))
        return jsonify(success=True, status=new)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


@app.post("/api/admin/users/delete")
@admin_required
def admin_delete_user():
    uid = body().get("user_id")
    if not isinstance(uid, int) or isinstance(uid, bool):
        return jsonify(success=False, msg="user_id is required.")
    db = get_db()
    try:
        with tx(db):
            u = db.execute("SELECT * FROM users WHERE id = ?",
                           (uid,)).fetchone()
            if u is None:
                raise Fail("User not found.")
            if uid == g.user["id"]:
                raise Fail("You cannot delete your own account.")
            if (db.execute("SELECT 1 FROM borrowings WHERE user_id = ?", (uid,)).fetchone()
                    or db.execute("SELECT 1 FROM fines WHERE user_id = ?", (uid,)).fetchone()
                    or db.execute("SELECT 1 FROM payments WHERE user_id = ?", (uid,)).fetchone()):
                raise Fail(
                    "Cannot delete: this user has borrowing, fine or payment history. Suspend the account instead.")
            db.execute("DELETE FROM otps WHERE identifier = ?",
                       (u["email"].lower(),))
            db.execute("DELETE FROM users WHERE id = ?", (uid,))
        return jsonify(success=True)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


@app.post("/api/admin/reset-requests")
@admin_required
def admin_reset_requests():
    rows = get_db().execute(
        "SELECT o.identifier, o.created_at, o.expires_at, o.attempts, u.full_name "
        "FROM otps o LEFT JOIN users u ON u.email = o.identifier ORDER BY o.created_at DESC").fetchall()
    now = time.time()
    return jsonify(requests=[{"email": r["identifier"], "full_name": r["full_name"] or "",
                              "requested_at": r["created_at"], "expires_at": r["expires_at"],
                              "attempts": r["attempts"], "expired": r["expires_at"] < now} for r in rows])


@app.post("/api/admin/reset-requests/resolve")
@admin_required
def admin_resolve_reset():
    d = body()
    email = str(d.get("email", "")).strip().lower()
    pw = str(d.get("new_password", "") or "")
    db = get_db()
    try:
        with tx(db):
            if pw:
                if not (MIN_PASSWORD <= len(pw) <= 128):
                    raise Fail(
                        f"Password must be at least {MIN_PASSWORD} characters.")
                if db.execute("UPDATE users SET password_hash = ? WHERE email = ?",
                              (generate_password_hash(pw), email)).rowcount == 0:
                    raise Fail("User not found.")
            db.execute("DELETE FROM otps WHERE identifier = ?", (email,))
        return jsonify(success=True)
    except Fail as e:
        return jsonify(success=False, msg=str(e))


@app.post("/api/admin/fines")
@admin_required
def admin_fines():
    """Every fine: books still out and already overdue (still growing), plus fines on record."""
    db = get_db()
    out = []
    # 1) overdue books the student still holds (the fine is not on record yet, so it is "unpaid")
    for r in db.execute(
            "SELECT b.*, u.email, u.full_name, k.book_title FROM borrowings b "
            "JOIN users u ON u.id = b.user_id JOIN books k ON k.book_code = b.book_code "
            "WHERE b.status IN ('borrowed','return_requested')").fetchall():
        fine = accrued_fine(r)
        if fine > 0:
            out.append({"id": None, "user_id": r["user_id"], "email": r["email"], "full_name": r["full_name"],
                        "book_code": r["book_code"], "book_title": r["book_title"], "kind": "overdue",
                        "due_date": r["due_date"], "days_overdue": fine // FINE_PER_DAY, "amount": fine,
                        "status": "unpaid", "accruing": True})
    out.sort(key=lambda f: (-f["days_overdue"], f["book_title"]))
    # 2) fines on record
    for r in db.execute(
            "SELECT f.*, u.email, u.full_name, b.due_date AS due_date FROM fines f "
            "JOIN users u ON u.id = f.user_id LEFT JOIN borrowings b ON b.id = f.borrowing_id "
            "ORDER BY f.id DESC").fetchall():
        late = days_late(r["due_date"], date.fromisoformat(
            r["created_on"])) if r["kind"] == "overdue" and r["due_date"] else 0
        out.append({"id": r["id"], "user_id": r["user_id"], "email": r["email"], "full_name": r["full_name"],
                    "book_code": r["book_code"], "book_title": r["book_title"], "kind": r["kind"],
                    "due_date": r["due_date"] or "", "days_overdue": late, "amount": r["amount"],
                    "status": r["status"], "accruing": False})
    return jsonify(fines=out, fine_per_day=FINE_PER_DAY)


# ----------------------------------------------------------------------------
# The website itself (only the web/ folder is public; the database never is)
# ----------------------------------------------------------------------------
@app.get("/")
def index():
    return redirect("/login.html")


@app.get("/covers/<size>/<name>")
def book_cover(size, name):
    """A book cover. A missing cover answers with the placeholder, never a broken image."""
    if size in ("thumb", "full") and re.fullmatch(r"[A-Za-z0-9._-]+\.webp", name):
        folder = os.path.join(COVERS_DIR, size)
        if os.path.isfile(os.path.join(folder, name)):
            return send_from_directory(folder, name, max_age=COVER_CACHE_SECONDS)
    return send_from_directory(COVERS_DIR, "placeholder.svg", max_age=300)


@app.get("/<path:filename>")
def website(filename):
    return send_from_directory(WEB_DIR, filename)


if __name__ == "__main__":
    init_db()  # safe to run every time (also adds the cover column to an older database)
    app.run(host=os.environ.get("HOST", "127.0.0.1"),
            port=int(os.environ.get("PORT", "5000")))
