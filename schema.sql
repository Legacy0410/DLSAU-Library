-- ALIW Library System database schema (SQLite)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    email           TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash   TEXT NOT NULL,
    full_name       TEXT NOT NULL DEFAULT '',
    role            TEXT NOT NULL DEFAULT 'regular' CHECK (role IN ('admin', 'regular')),
    status          TEXT NOT NULL DEFAULT 'Active'  CHECK (status IN ('Active', 'Suspended')),
    profile_picture TEXT,
    id_number       TEXT,  -- School ID number given at sign-up (unique when present)
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS books (
    book_code        TEXT PRIMARY KEY,
    author_name      TEXT NOT NULL DEFAULT '',
    book_title       TEXT NOT NULL,
    category         TEXT NOT NULL DEFAULT '',
    publication_year TEXT NOT NULL DEFAULT '',
    total_copies     INTEGER NOT NULL DEFAULT 1 CHECK (total_copies >= 0),
    available_copies INTEGER NOT NULL DEFAULT 1 CHECK (available_copies >= 0),
    cover_image      TEXT,  -- file name in web/covers/ (empty = show the placeholder)
    CHECK (available_copies <= total_copies)
);
CREATE INDEX IF NOT EXISTS idx_books_category ON books (category);
CREATE INDEX IF NOT EXISTS idx_books_title    ON books (book_title);

CREATE TABLE IF NOT EXISTS borrowings (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id             INTEGER NOT NULL REFERENCES users (id),
    book_code           TEXT NOT NULL REFERENCES books (book_code),
    borrowed_on         TEXT NOT NULL,
    due_date            TEXT NOT NULL,
    return_requested_on TEXT,
    returned_on         TEXT,
    status              TEXT NOT NULL CHECK (status IN ('borrowed', 'return_requested', 'returned'))
);
-- A student can hold only one active loan per book
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_loan
    ON borrowings (user_id, book_code) WHERE status IN ('borrowed', 'return_requested');
CREATE INDEX IF NOT EXISTS idx_borrowings_user   ON borrowings (user_id, status);
CREATE INDEX IF NOT EXISTS idx_borrowings_status ON borrowings (status);

CREATE TABLE IF NOT EXISTS payments (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    ref     TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users (id),
    method  TEXT NOT NULL,
    total   INTEGER NOT NULL CHECK (total > 0),
    paid_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fines (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL REFERENCES users (id),
    borrowing_id INTEGER REFERENCES borrowings (id),
    book_code    TEXT NOT NULL,
    book_title   TEXT NOT NULL,
    kind         TEXT NOT NULL CHECK (kind IN ('overdue', 'damaged')),
    reason       TEXT NOT NULL,
    amount       INTEGER NOT NULL CHECK (amount > 0),
    created_on   TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid')),
    payment_id   INTEGER REFERENCES payments (id)
);
CREATE INDEX IF NOT EXISTS idx_fines_user ON fines (user_id, status);

-- One-time passwords for "Forgot password" (stored hashed, expire, limited attempts)
CREATE TABLE IF NOT EXISTS otps (
    identifier TEXT PRIMARY KEY,
    otp_hash   TEXT NOT NULL,
    expires_at REAL NOT NULL,
    created_at REAL NOT NULL,
    attempts   INTEGER NOT NULL DEFAULT 0
);