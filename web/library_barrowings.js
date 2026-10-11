/* ===== Configuration ===== */
/* DEMO_MODE reads borrowings saved by the Library Catalog page (librarydb.js).
   Set DEMO_MODE = false and point API_URL at your backend. */
const DEMO_MODE = false;
const API_URL = "/api";
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "user_dashboard.html";
const FINE_PER_DAY = 5; // assumption: peso fine per overdue day. Change to match your library's rule.

/* ===== Helpers ===== */
const $ = (id) => document.getElementById(id);

async function post(path, body) {
    const res = await fetch(API_URL + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (res.status === 401) { window.location.replace(LOGIN_PAGE); throw new Error("Please sign in again."); }
    return res.json();
}

/* ===== Backend calls ===== */
const api = {
    // -> { borrowings: [{ book_code, book_title, borrowed_on, due_date, returned_on?, status }] }
    async getBorrowings(email) {
        if (!DEMO_MODE) return post("/student/borrowings", { email });
        return { borrowings: LibraryDB.getBorrowings(email) };
    },
    // -> { success, records } or { success: false, msg }
    async requestReturn(email, bookCodes) {
        if (!DEMO_MODE) return post("/student/request-return", { email, book_codes: bookCodes });
        return LibraryDB.requestReturn(email, bookCodes);
    },
    // -> [{ book_code, author_name, category, ... }]
    async getBooks() {
        if (!DEMO_MODE) return post("/books", {});
        return LibraryDB.getBooks();
    },
};

/* ===== Dialogs ===== */
const ICONS = { info: "ℹ️", warning: "⚠️", error: "❌" };
function showAlert(type, title, text) {
    return new Promise((resolve) => {
        $("alertIcon").textContent = ICONS[type];
        $("alertTitle").textContent = title;
        $("alertText").textContent = text;
        $("alertOverlay").hidden = false;
        $("alertOk").focus();
        $("alertOk").onclick = () => { $("alertOverlay").hidden = true; resolve(); };
    });
}
const messagebox = {
    showinfo: (t, m) => showAlert("info", t, m),
    showwarning: (t, m) => showAlert("warning", t, m),
    showerror: (t, m) => showAlert("error", t, m),
};

function askConfirm(title, text) {
    return new Promise((resolve) => {
        $("confirmTitle").textContent = title;
        $("confirmText").textContent = text;
        $("confirmOverlay").hidden = false;
        $("confirmYes").focus();
        const done = (v) => { $("confirmOverlay").hidden = true; resolve(v); };
        $("confirmYes").onclick = () => done(true);
        $("confirmNo").onclick = () => done(false);
    });
}
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("confirmOverlay").hidden) $("confirmNo").click();
});

/* ===== Session ===== */
let loggedInEmail = "";
try { loggedInEmail = sessionStorage.getItem("session_user") || ""; } catch (_) { }
if (!loggedInEmail) {
    if (DEMO_MODE) loggedInEmail = "student@example.com";
    else window.location.replace(LOGIN_PAGE);
}

/* ===== Fade, header buttons ===== */
function fadeOutThen(cb) {
    $("app").classList.add("hidden");
    setTimeout(cb, 400);
}
$("backBtn").addEventListener("click", () => fadeOutThen(() => { window.location.href = DASHBOARD_PAGE; }));
$("exitBtn").addEventListener("click", () => window.close()); // Only works if the tab was opened by a script
window.addEventListener("pageshow", (e) => { if (e.persisted) $("app").classList.remove("hidden"); });

/* ===== State ===== */
let records = [];
let bookInfo = {};
let tab = "current";
let selected = null;   // record selected in the table
let queue = [];        // records waiting to be returned
let queueSel = null;   // record selected inside the queue

const keyOf = (r) => `${r.book_code}|${r.borrowed_on}`;
const isActive = (r) => r.status === "borrowed" || r.status === "return_requested";

function parseLocalDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}
function daysUntil(iso) {
    const due = parseLocalDate(iso);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return due ? Math.round((due - today) / 86400000) : 0;
}
function fineFor(r) {
    if (r.accrued_fine !== undefined) return r.accrued_fine; // calculated by the server
    if (r.status !== "borrowed" && r.status !== "return_requested") return 0;
    const late = -daysUntil(r.due_date);
    return late > 0 ? late * FINE_PER_DAY : 0;
}
function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

/* ===== Table ===== */
function renderTable() {
    $("tabCurrent").classList.toggle("active", tab === "current");
    $("tabHistory").classList.toggle("active", tab === "history");

    const head = $("tableHead");
    head.textContent = "";
    (tab === "current"
        ? ["Book Title", "Borrow Date", "Due Date", "Accumulated Fine"]
        : ["Book Title", "Borrow Date", "Return Date", "Status"]
    ).forEach((t) => head.appendChild(el("div", "", t)));

    const rows = tab === "current"
        ? records.filter(isActive).sort((a, b) => a.due_date.localeCompare(b.due_date))
        : records.filter((r) => r.status === "returned").sort((a, b) => (b.returned_on || "").localeCompare(a.returned_on || ""));

    const host = $("rows");
    host.textContent = "";
    if (!rows.length) {
        host.appendChild(el("div", "empty", tab === "current"
            ? "You have no borrowed books. Visit the Library Catalog to borrow one."
            : "You have no returned books yet."));
        return;
    }

    rows.forEach((r) => {
        const row = el("div", "row item" + (selected && keyOf(selected) === keyOf(r) ? " sel" : ""));
        const title = el("div", "", r.book_title || r.book_code);
        title.title = r.book_title || r.book_code;
        row.appendChild(title);
        row.appendChild(el("div", "", r.borrowed_on));
        if (tab === "current") {
            row.appendChild(el("div", "", r.due_date));
            const fine = fineFor(r);
            row.appendChild(el("div", fine > 0 ? "red" : "", `₱${fine}`));
        } else {
            row.appendChild(el("div", "", r.returned_on || "—"));
            row.appendChild(el("div", "", "Returned"));
        }
        row.addEventListener("click", () => { selected = r; renderTable(); renderSelected(); });
        host.appendChild(row);
    });
}

/* ===== Selected book panel ===== */
function statusText(r) {
    if (r.status === "returned") return "Returned";
    if (r.status === "return_requested") return "Return requested";
    const d = daysUntil(r.due_date);
    if (d < 0) return `Overdue by ${-d} day${d === -1 ? "" : "s"}`;
    if (d === 0) return "Due today";
    return `Due in ${d} day${d === 1 ? "" : "s"}`;
}

function renderSelected() {
    const r = selected;
    if (!r) {
        $("cover").textContent = "B";
        $("bookName").textContent = "No book selected";
        $("bookDesc").textContent = "Select a book to view details.";
        return;
    }
    const info = bookInfo[r.book_code] || {};
    $("cover").textContent = (r.book_title || "B").trim()[0].toUpperCase();
    $("bookName").textContent = r.book_title || r.book_code;
    const d = $("bookDesc");
    d.textContent = "";
    [info.author_name, `${r.book_code}${info.category ? " · " + info.category : ""}`, statusText(r)]
        .filter(Boolean)
        .forEach((line) => { d.appendChild(el("div", "", line)); });
}

/* ===== Return queue ===== */
function renderQueue() {
    const host = $("queue");
    host.textContent = "";
    queue.forEach((r) => {
        const item = el("div", "qitem" + (queueSel && keyOf(queueSel) === keyOf(r) ? " sel" : ""), r.book_title || r.book_code);
        item.title = r.book_title || r.book_code;
        item.addEventListener("click", () => { queueSel = r; renderQueue(); });
        host.appendChild(item);
    });
}

$("addBtn").addEventListener("click", async () => {
    if (!selected) { await messagebox.showwarning("No Book Selected", "Please select a book from the table first."); return; }
    if (selected.status === "returned") { await messagebox.showinfo("Already Returned", "This book has already been returned."); return; }
    if (selected.status === "return_requested") { await messagebox.showinfo("Return Requested", "A return has already been requested for this book."); return; }
    if (daysUntil(selected.due_date) < 0) {
        await messagebox.showwarning("Overdue Book", "This book is overdue. Please return it from Fines & Payments.");
        return;
    }
    if (queue.some((q) => keyOf(q) === keyOf(selected))) { await messagebox.showinfo("Already Added", "This book is already in your return queue."); return; }
    queue.push(selected);
    renderQueue();
});

$("removeBtn").addEventListener("click", async () => {
    if (!queueSel) { await messagebox.showwarning("Nothing Selected", "Please select a book in the Return Queue to remove."); return; }
    queue = queue.filter((q) => keyOf(q) !== keyOf(queueSel));
    queueSel = null;
    renderQueue();
});

/* ===== Receipt ===== */
function pad(n) { return String(n).padStart(2, "0"); }

function buildReceipt(recs) {
    const now = new Date();
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const lines = [
        "ALIW LIBRARY SYSTEM",
        "Return Request Receipt",
        "=".repeat(48),
        `Reference : RR-${stamp}`,
        `Student   : ${loggedInEmail}`,
        `Date      : ${now.toLocaleString("en-US")}`,
        "-".repeat(48),
        "Books to return:",
        "",
    ];
    recs.forEach((r, i) => {
        lines.push(`${i + 1}. ${r.book_title}`);
        lines.push(`   Code: ${r.book_code}   Borrowed: ${r.borrowed_on}   Due: ${r.due_date}`);
    });
    lines.push("", "-".repeat(48),
        "Please present this receipt and the book(s) at the",
        "librarian's desk to complete your return.");
    return { stamp, text: lines.join("\r\n") };
}

function downloadText(filename, text) {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let submitting = false;
$("receiptBtn").addEventListener("click", async () => {
    if (submitting) return;
    if (!queue.length) { await messagebox.showwarning("Empty Queue", "Your return queue is empty. Add a book first."); return; }

    const n = queue.length;
    const yes = await askConfirm("Request return?",
        `${n} book${n === 1 ? "" : "s"} will be marked as return requested and a receipt will be downloaded. Bring the receipt and book${n === 1 ? "" : "s"} to the librarian's desk.`);
    if (!yes) return;

    submitting = true;
    try {
        const r = await api.requestReturn(loggedInEmail, queue.map((q) => q.book_code));
        if (!r.success) { await messagebox.showwarning("Cannot Request Return", r.msg || "The return could not be requested."); return; }
        const receipt = buildReceipt(r.records || queue);
        downloadText(`return-receipt-${receipt.stamp}.txt`, receipt.text);
        queue = [];
        queueSel = null;
        selected = null;
        await load();
        renderQueue();
        renderSelected();
        await messagebox.showinfo("Return Requested", "Your receipt has been downloaded. Please bring it with your book(s) to the librarian's desk.");
    } catch (e) {
        await messagebox.showerror("Error", `An error occurred: ${e}`);
    } finally {
        submitting = false;
    }
});

/* ===== Tabs, loading ===== */
$("tabCurrent").addEventListener("click", () => { tab = "current"; selected = null; renderTable(); renderSelected(); });
$("tabHistory").addEventListener("click", () => { tab = "history"; selected = null; renderTable(); renderSelected(); });

async function load() {
    const [bor, books] = await Promise.all([api.getBorrowings(loggedInEmail), api.getBooks()]);
    records = bor.borrowings || [];
    bookInfo = {};
    (books || []).forEach((b) => { bookInfo[b.book_code] = b; });
    renderTable();
}

/* ===== Start ===== */
load()
    .catch((e) => messagebox.showerror("Error", `An error occurred: ${e}`))
    .then(() => { $("app").classList.remove("hidden"); });