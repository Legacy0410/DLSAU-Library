# DLSAU Library System

A web-based library system for De La Salle Araneta University. Students can search the catalog, borrow and return books, and check their fines. Librarians can manage the books, loans, fines and user accounts.

Developed by BSCS2A Group 11 as a student project.

---

## Features

### Students

- Create an account with a DLSAU email (`@dlsau.edu.ph`) and School ID number
- Reset a forgotten password with a one-time code sent by email
- Search, filter and sort a catalog of 500 books with cover images
- Borrow books and see due dates, current loans and borrowing history
- Request the return of several books at once and get a PDF receipt
- View overdue fines and download a fine receipt with a QR code
- Update their name, profile picture and password

### Librarians

- Dashboard with total books, active loans, overdue loans and students
- Add, update and remove books
- View borrowing records, change due dates and approve returns
- Track overdue and unpaid fines
- Add, edit, suspend and delete user accounts
- Handle password reset requests

### Library rules

- Loan period: 7 days
- Overdue fine: PHP 5 per day
- Fines are paid in person at the library. There is no online payment.

---

## Tech Stack

- **Frontend:** HTML, CSS, JavaScript (no framework)
- **Backend:** Python, Flask
- **Database:** PostgreSQL (with psycopg)
- **Other tools:** openpyxl for importing books from Excel, Pillow for preparing book covers

The PDF receipts and the QR code generator and reader are written in plain JavaScript, without external libraries.

---

## Configuration

Settings are read from environment variables. Only `DATABASE_URL` is required.

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | none | PostgreSQL connection string |
| `SECRET_KEY` | created automatically | Key that signs login sessions |
| `LOAN_DAYS` | `7` | Number of days a book can be borrowed |
| `FINE_PER_DAY` | `5` | Overdue fine per day, in pesos |
| `TIMEZONE` | `Asia/Manila` | Time zone used for due dates |
| `HOST` | `127.0.0.1` | Address the server listens on |
| `PORT` | `5000` | Port the server listens on |
| `HTTPS` | `0` | Set to `1` when the site is served over HTTPS |
| `SMTP_HOST` | none | Mail server for password reset codes |
| `SMTP_PORT` | `587` | Mail server port |
| `SMTP_USER` | none | Mail server username |
| `SMTP_PASSWORD` | none | Mail server password |
| `SMTP_FROM` | same as `SMTP_USER` | Sender address |

If `SMTP_HOST` is not set, the password reset code is printed in the server console. Use this for development only.

---

## Project Structure

```text
DLSAU-Library/
├── server.py               Flask server and API
├── manage.py               Command-line tools
├── schema.sql              PostgreSQL tables
├── migrate_to_postgres.py  Copies an old SQLite database to PostgreSQL
├── build_covers.py         Prepares the book cover images
├── requirements.txt        Python packages
├── data/
│   └── booksdatabase.xlsx  Book list
└── web/                    Pages, styles, scripts, images and book covers
```

---

## Work in Progress

- Confirming a fine payment by scanning the receipt's QR code: the page is built, but the server part is not finished
- Changing a user's password from the User Management page: the server part is not finished
- Adding fines for damaged books: the server supports it, but there is no page for it yet
