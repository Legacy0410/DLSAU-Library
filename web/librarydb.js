/* Shared data layer for the website (replaces the book + borrowing parts of student_db).
   Books come from books-data.js (generated from booksdatabase.xlsx).
   Borrowings are saved in this browser (localStorage) until you have a real backend. */
const LibraryDB = (() => {
    const KEY = "aliw_borrowings_v1";
    const LOAN_DAYS = 7; // assumption: loan period. Change to match your library's rule.
    let memory = []; // fallback when localStorage is unavailable

    function read() {
        try { return JSON.parse(localStorage.getItem(KEY)) || []; }
        catch (_) { return memory; }
    }
    function write(list) {
        memory = list;
        try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (_) { }
    }
    function isoDate(offsetDays) {
        const d = new Date();
        d.setDate(d.getDate() + offsetDays);
        const p = (n) => String(n).padStart(2, "0");
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    }
    const active = (r) => r.status === "borrowed" || r.status === "return_requested";

    /* ----- Fines & payments ----- */
    const FINE_PER_DAY = 5; // assumption: peso fine per overdue day. Change to match your library's rule.
    const FKEY = "aliw_fines_v1";
    let fmemory = [];
    function readFines() {
        try { return JSON.parse(localStorage.getItem(FKEY)) || []; }
        catch (_) { return fmemory; }
    }
    function writeFines(list) {
        fmemory = list;
        try { localStorage.setItem(FKEY, JSON.stringify(list)); } catch (_) { }
    }
    function parseDate(s) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
        return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
    }
    function daysLate(due) {
        const d = parseDate(due);
        if (!d) return 0;
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return Math.max(0, Math.round((today - d) / 86400000));
    }
    const withBook = (r) => r.status === "borrowed" || r.status === "return_requested";
    const newId = () => `F-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

    return {
        LOAN_DAYS,
        FINE_PER_DAY,

        // Fine records for a student: [{ id, book_code, book_title, kind, reason, amount, created_on, status, paid_on?, payment_ref?, method? }]
        getFines(email) {
            const e = String(email).toLowerCase();
            return readFines().filter((f) => f.email === e);
        },

        // Overdue books the student still has (their fine keeps growing until the book is returned)
        getAccruing(email) {
            const e = String(email).toLowerCase();
            return read()
                .filter((r) => r.email === e && withBook(r) && daysLate(r.due_date) > 0)
                .map((r) => {
                    const late = daysLate(r.due_date);
                    return {
                        book_code: r.book_code, book_title: r.book_title, borrowed_on: r.borrowed_on,
                        due_date: r.due_date, days_late: late, amount: late * FINE_PER_DAY,
                    };
                });
        },

        // Paid fines grouped into payments, newest first
        getPayments(email) {
            const paid = this.getFines(email).filter((f) => f.status === "paid");
            const byRef = {};
            paid.forEach((f) => {
                const p = byRef[f.payment_ref] || (byRef[f.payment_ref] = {
                    ref: f.payment_ref, method: f.method, paid_on: f.paid_on, paid_at: f.paid_at, total: 0, items: [],
                });
                p.total += f.amount;
                p.items.push({ book_title: f.book_title, reason: f.reason, amount: f.amount });
            });
            return Object.values(byRef).sort((a, b) => (b.paid_at || b.paid_on).localeCompare(a.paid_at || a.paid_on));
        },

        // Unpaid fines + fines still growing on overdue books (used by the dashboard)
        getFinesTotal(email) {
            const unpaid = this.getFines(email).filter((f) => f.status === "unpaid").reduce((t, f) => t + f.amount, 0);
            const growing = this.getAccruing(email).reduce((t, a) => t + a.amount, 0);
            return unpaid + growing;
        },

        // Returns an overdue book and turns its fine into an unpaid fine -> { success, fine } or { success: false, msg }
        returnOverdue(email, bookCode) {
            const e = String(email).toLowerCase();
            const list = read();
            const rec = list.find((r) => r.email === e && r.book_code === bookCode && withBook(r));
            if (!rec) return { success: false, msg: "This borrowing was not found." };
            const late = daysLate(rec.due_date);
            if (late < 1) return { success: false, msg: "This book is not overdue." };
            rec.status = "returned";
            rec.returned_on = isoDate(0);
            write(list);
            const fine = {
                id: newId(), email: e, book_code: rec.book_code, book_title: rec.book_title, kind: "overdue",
                reason: `Overdue by ${late} day${late === 1 ? "" : "s"} (₱${FINE_PER_DAY}/day)`,
                amount: late * FINE_PER_DAY, created_on: isoDate(0), status: "unpaid",
            };
            const fines = readFines();
            fines.push(fine);
            writeFines(fines);
            return { success: true, fine };
        },

        // Pays unpaid fines -> { success, payment } or { success: false, msg }
        payFines(email, fineIds, method) {
            const e = String(email).toLowerCase();
            const fines = readFines();
            const picked = fines.filter((f) => f.email === e && fineIds.includes(f.id));
            if (!picked.length || picked.length !== fineIds.length) return { success: false, msg: "One of the fines was not found." };
            if (picked.some((f) => f.status !== "unpaid")) return { success: false, msg: "One of the fines is already paid." };
            const now = new Date();
            const ref = `PAY-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${Math.floor(100000 + Math.random() * 900000)}`;
            picked.forEach((f) => {
                f.status = "paid"; f.paid_on = isoDate(0); f.paid_at = now.toISOString(); f.payment_ref = ref; f.method = method;
            });
            writeFines(fines);
            return {
                success: true,
                payment: {
                    ref, method, paid_on: isoDate(0), paid_at: now.toISOString(),
                    total: picked.reduce((t, f) => t + f.amount, 0),
                    items: picked.map((f) => ({ book_title: f.book_title, reason: f.reason, amount: f.amount })),
                },
            };
        },

        // DEMO ONLY: adds one overdue book and one damaged-book fine so the Fines page can be tried out
        addSampleData(email) {
            const e = String(email).toLowerCase();
            const list = read();
            if (list.some((r) => r.email === e && r.sample)) return false;
            const books = window.BOOKS_DATA || [];
            const t1 = (books.find((b) => b.book_code === "BK-MAT-1003") || {}).book_title || "Sample Book";
            const t2 = (books.find((b) => b.book_code === "BK-MAT-1004") || {}).book_title || "Sample Book 2";
            list.push({ email: e, book_code: "BK-MAT-1003", book_title: t1, borrowed_on: isoDate(-13), due_date: isoDate(-6), status: "borrowed", sample: true });
            write(list);
            const fines = readFines();
            fines.push({
                id: newId(), email: e, book_code: "BK-MAT-1004", book_title: t2, kind: "damaged",
                reason: "Damaged book (torn pages)", amount: 100, created_on: isoDate(0), status: "unpaid", sample: true,
            });
            writeFines(fines);
            return true;
        },

        // All books, with available_copies reduced by loans made on this site
        getBooks() {
            const loans = read().filter(active);
            return (window.BOOKS_DATA || []).map((b) => {
                const taken = loans.filter((l) => l.book_code === b.book_code).length;
                const available = Math.max(0, b.available_copies - taken);
                return { ...b, available_copies: available };
            });
        },

        // Borrowing records for one student: [{ book_code, due_date, status, ... }]
        getBorrowings(email) {
            return read().filter((r) => r.email === String(email).toLowerCase());
        },

        // Returns a borrowed book -> { success } or { success: false, msg }
        // Overdue books cannot be returned here; they are returned from Fines & Payments.
        returnBook(email, bookCode) {
            const e = String(email).toLowerCase();
            const list = read();
            const rec = list.find((r) => r.email === e && r.book_code === bookCode && r.status === "borrowed");
            if (!rec) return { success: false, msg: "This borrowing was not found." };
            if (rec.due_date < isoDate(0)) {
                return { success: false, msg: "This book is overdue. Please return it from Fines & Payments." };
            }
            rec.status = "returned";
            rec.returned_on = isoDate(0);
            write(list);
            return { success: true };
        },

        // Sends return requests for several books at once (the librarian confirms the return)
        // -> { success, records } or { success: false, msg }
        requestReturn(email, bookCodes) {
            const e = String(email).toLowerCase();
            const list = read();
            const picked = [];
            for (const code of bookCodes) {
                const rec = list.find((r) => r.email === e && r.book_code === code && r.status === "borrowed");
                if (!rec) return { success: false, msg: "One of the books was not found in your current borrowings." };
                if (rec.due_date < isoDate(0)) {
                    return { success: false, msg: `"${rec.book_title}" is overdue. Please return it from Fines & Payments.` };
                }
                picked.push(rec);
            }
            const today = isoDate(0);
            picked.forEach((r) => { r.status = "return_requested"; r.requested_on = today; });
            write(list);
            return { success: true, records: picked.map((r) => ({ ...r })) };
        },

        // -> { success, due_date } or { success: false, msg }
        borrow(email, bookCode) {
            const e = String(email).toLowerCase();
            const book = this.getBooks().find((b) => b.book_code === bookCode);
            if (!book) return { success: false, msg: "Book not found." };
            const list = read();
            if (list.some((r) => r.email === e && r.book_code === bookCode && active(r))) {
                return { success: false, msg: "You have already borrowed this book." };
            }
            if (book.available_copies < 1) return { success: false, msg: "No copies of this book are available right now." };
            const rec = {
                email: e,
                book_code: bookCode,
                book_title: book.book_title,
                borrowed_on: isoDate(0),
                due_date: isoDate(LOAN_DAYS),
                status: "borrowed",
            };
            list.push(rec);
            write(list);
            return { success: true, due_date: rec.due_date };
        },
    };
})();