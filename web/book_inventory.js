// ===================== CONFIG =====================
// Routes in server.py (all of them are POST + JSON)
const API = {
    list: "/api/books",
    add: "/api/admin/books/add",
    remove: "/api/admin/books/remove",
};
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "admin_dashboard.html";
const FADE_MS = 350;

// ===================== STATE =====================
let books = [];            // { book_code, author, title, category, year, total_copies, available_copies, cover }
let selectedCode = null;

// ===================== ELEMENTS =====================
const $ = id => document.getElementById(id);
const booksBody = $("booksBody");
const emptyState = $("emptyState");
const searchInput = $("searchInput");
const columnSelect = $("columnSelect");
const removeBtn = $("removeBtn");

// ===================== HELPERS =====================
function normalize(b) {
    return {
        book_code: String(b.book_code ?? ""),
        author: b.author_name ?? "",
        title: b.book_title ?? "",
        category: b.category ?? "",
        year: b.publication_year ?? "",
        total_copies: Number(b.total_copies ?? 0),
        available_copies: Number(b.available_copies ?? 0),
        cover: b.cover ?? "",
    };
}

// POSTs JSON to server.py. Throws an Error with the server's message on failure.
async function api(url, data = {}) {
    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(data),
    });
    if (res.status === 401) { window.location.href = LOGIN_PAGE; throw new Error("Please sign in."); }
    let json = null;
    try { json = await res.json(); } catch (_) { }
    if (!res.ok || (json && json.success === false)) {
        throw new Error((json && (json.msg || json.error)) || `Request failed (${res.status})`);
    }
    return json;
}

let toastTimer;
function toast(message, isError = false) {
    const t = $("toast");
    t.textContent = message;
    t.classList.toggle("error", isError);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3000);
}

function setNotice(message) {
    const n = $("notice");
    n.textContent = message || "";
    n.hidden = !message;
}

// ===================== LOAD & RENDER =====================
async function loadBooks() {
    try {
        const data = await api(API.list);
        books = (Array.isArray(data) ? data : []).map(normalize);
        setNotice("");
        if (selectedCode && !books.some(b => b.book_code === selectedCode)) clearEditor();
        render();
        return true;
    } catch (err) {
        setNotice(`Could not load the inventory: ${err.message}`);
        render();
        return false;
    }
}

function matches(book, query, column) {
    if (!query) return true;
    const q = query.toLowerCase();
    const fields = column === "all"
        ? [book.book_code, book.author, book.title, book.category, book.year]
        : [book[column]];
    return fields.some(f => String(f ?? "").toLowerCase().includes(q));
}

function render() {
    const query = searchInput.value.trim();
    const column = columnSelect.value;
    const visible = books.filter(b => matches(b, query, column));

    booksBody.textContent = "";
    for (const b of visible) {
        const tr = document.createElement("tr");
        tr.dataset.code = b.book_code;
        if (b.book_code === selectedCode) tr.classList.add("selected");
        if (b.available_copies <= 0) tr.classList.add("no-stock");

        const cells = [b.book_code, b.author, b.title, b.category, b.year, `${b.available_copies}/${b.total_copies}`];
        cells.forEach((value, i) => {
            const td = document.createElement("td");
            td.textContent = value;
            td.title = String(value);
            if (i >= 4) td.classList.add("center");
            tr.appendChild(td);
        });
        tr.addEventListener("click", () => selectBook(b.book_code));
        booksBody.appendChild(tr);
    }
    emptyState.hidden = visible.length > 0;
}

// ===================== EDITOR (RECORD DATA) =====================
function selectBook(code) {
    selectedCode = code;
    const b = books.find(x => x.book_code === code);
    if (!b) return;

    $("fCode").value = b.book_code;
    $("fAuthor").value = b.author;
    $("fTitle").value = b.title;
    $("fCategory").value = b.category;
    $("fYear").value = b.year;
    $("fTotal").value = b.total_copies;
    $("fAvail").value = b.available_copies;

    const img = $("coverImg");
    if (b.cover) {
        img.onerror = () => { img.hidden = true; $("coverText").hidden = false; $("coverText").innerHTML = "Book Cover<br>(No image available)"; };
        img.onload = () => { img.hidden = false; $("coverText").hidden = true; };
        img.src = b.cover;
    } else {
        img.hidden = true;
        $("coverText").hidden = false;
        $("coverText").innerHTML = "Book Cover<br>(No image available)";
    }

    removeBtn.disabled = false;
    render();
}

function clearEditor() {
    selectedCode = null;
    ["fCode", "fAuthor", "fTitle", "fCategory", "fYear", "fTotal", "fAvail"].forEach(id => { $(id).value = ""; });
    $("coverImg").hidden = true;
    $("coverText").hidden = false;
    $("coverText").innerHTML = "Book Cover<br>(Click a book to load)";
    removeBtn.disabled = true;
}

// ===================== SEARCH / REFRESH =====================
searchInput.addEventListener("input", render);
columnSelect.addEventListener("change", render);
$("refreshBtn").addEventListener("click", async () => {
    const ok = await loadBooks();
    toast(ok ? "Inventory refreshed." : "Could not reach the server.", !ok);
});

// ===================== ADD BOOK =====================
const addModal = $("addModal");
const addForm = $("addForm");

function openAddModal() {
    addForm.reset();
    $("nCopies").value = 1;
    $("addError").hidden = true;
    addModal.hidden = false;
    $("nCode").focus();
}
function closeAddModal() { addModal.hidden = true; }

$("addBtn").addEventListener("click", openAddModal);
$("addCancel").addEventListener("click", closeAddModal);
addModal.addEventListener("mousedown", e => { if (e.target === addModal) closeAddModal(); });

addForm.addEventListener("submit", async e => {
    e.preventDefault();
    const err = $("addError");
    err.hidden = true;

    const book = {
        book_code: $("nCode").value.trim().toUpperCase(),
        author_name: $("nAuthor").value.trim(),
        book_title: $("nTitle").value.trim(),
        category: $("nCategory").value.trim(),
        publication_year: $("nYear").value.trim(),
        total_copies: parseInt($("nCopies").value, 10),
    };

    const year = parseInt(book.publication_year, 10);
    const maxYear = new Date().getFullYear() + 1;
    let problem = "";
    if (!book.book_code || !book.author_name || !book.book_title || !book.category) problem = "Please fill in all fields.";
    else if (!/^\d{4}$/.test(book.publication_year) || year < 1000 || year > maxYear) problem = `Enter a valid publication year (1000–${maxYear}).`;
    else if (!Number.isInteger(book.total_copies) || book.total_copies < 1) problem = "Total copies must be at least 1.";
    else if (books.some(b => b.book_code.toUpperCase() === book.book_code)) problem = "That book code already exists.";

    if (problem) { err.textContent = problem; err.hidden = false; return; }

    $("addSubmit").disabled = true;
    try {
        await api(API.add, book);
        closeAddModal();
        await loadBooks();
        selectBook(book.book_code);
        toast("Book added.");
    } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
    } finally {
        $("addSubmit").disabled = false;
    }
});

// ===================== REMOVE BOOK =====================
const confirmModal = $("confirmModal");

removeBtn.addEventListener("click", () => {
    const b = books.find(x => x.book_code === selectedCode);
    if (!b) return;

    if (b.available_copies < b.total_copies) {
        const out = b.total_copies - b.available_copies;
        toast(`Cannot remove: ${out} cop${out === 1 ? "y is" : "ies are"} currently borrowed.`, true);
        return;
    }
    $("confirmText").textContent = `Remove "${b.title}" (${b.book_code}) from the inventory? This cannot be undone.`;
    confirmModal.hidden = false;
});

$("confirmCancel").addEventListener("click", () => { confirmModal.hidden = true; });
confirmModal.addEventListener("mousedown", e => { if (e.target === confirmModal) confirmModal.hidden = true; });

$("confirmOk").addEventListener("click", async () => {
    const code = selectedCode;
    if (!code) { confirmModal.hidden = true; return; }
    $("confirmOk").disabled = true;
    try {
        await api(API.remove, { book_code: code });
        clearEditor();
        await loadBooks();
        toast("Book removed.");
    } catch (ex) {
        toast(ex.message, true);
    } finally {
        $("confirmOk").disabled = false;
        confirmModal.hidden = true;
    }
});

// Escape closes any open modal
document.addEventListener("keydown", e => {
    if (e.key === "Escape") { closeAddModal(); confirmModal.hidden = true; }
});

// ===================== NAVIGATION =====================
$("closeBtn").addEventListener("click", () => {
    document.body.classList.add("fade-out");
    setTimeout(() => { window.location.href = DASHBOARD_PAGE; }, FADE_MS);
});
window.addEventListener("pageshow", () => document.body.classList.remove("fade-out"));

// ===================== INIT =====================
loadBooks();