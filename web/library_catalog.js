/* ===== Configuration ===== */
const BACKGROUND_IMAGES = [
    "images/login1pic.png",
    "images/outside.png",
    "images/outside3.png",
    "images/outside2.png",
    "images/forest.png",
];

/* DEMO_MODE reads the book list from books-data.js (generated from booksdatabase.xlsx) and
   saves borrowings in this browser. Set DEMO_MODE = false and point API_URL at your backend. */
const DEMO_MODE = false;
const API_URL = "/api";
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "user_dashboard.html";
const PAGE_SIZE = 24;

/* ===== Helpers ===== */
const $ = (id) => document.getElementById(id);

async function post(path, body) {
    const res = await fetch(API_URL + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    return res.json();
}

/* ===== Backend calls ===== */
const api = {
    // -> [{ book_code, author_name, book_title, category, publication_year, is_borrowed, total_copies, available_copies }]
    async getBooks() {
        if (!DEMO_MODE) return post("/books", {});
        return LibraryDB.getBooks();
    },
    // -> { success, due_date } or { success: false, msg }
    async borrow(email, bookCode) {
        if (!DEMO_MODE) return post("/borrow", { email, book_code: bookCode });
        return LibraryDB.borrow(email, bookCode);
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

/* ===== Background cycling ===== */
let bgIndex = 0;
let activeLayer = "bg";
function setBackground(layer, src) { layer.style.backgroundImage = `url("${src}")`; }
function rotateBackground() {
    const next = activeLayer === "bg" ? "bgNext" : "bg";
    setBackground($(next), BACKGROUND_IMAGES[bgIndex]);
    $(next).style.opacity = 1;
    $(activeLayer).style.opacity = 0;
    activeLayer = next;
    bgIndex = (bgIndex + 1) % BACKGROUND_IMAGES.length;
}
function preloadImage(src) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = img.onerror = () => resolve();
        img.src = src;
    });
}

/* ===== Catalog ===== */
let allBooks = [];
let filtered = [];
let page = 1;

// Green/teal cover palettes that stay inside the app's theme
const COVER_COLORS = [
    ["#0B6B3A", "#10312B"],
    ["#15803D", "#0B3B2A"],
    ["#1B5349", "#0B2A25"],
    ["#2F7D5B", "#14423A"],
    ["#0F5C4D", "#07261F"],
];
function coverColors(category) {
    let h = 0;
    for (const ch of String(category || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return COVER_COLORS[h % COVER_COLORS.length];
}

function getChecked(name) {
    const r = document.querySelector(`input[name="${name}"]:checked`);
    return r ? r.value : "";
}

function filterOption(name, value, label, count, checked) {
    const l = el("label", "opt");
    const i = document.createElement("input");
    i.type = "radio";
    i.name = name;
    i.value = value;
    i.checked = checked;
    l.appendChild(i);
    l.appendChild(el("span", "lbl", label));
    l.appendChild(el("span", "count", String(count)));
    l.title = label;
    return l;
}

function populateCategories() {
    const cur = getChecked("category");
    const counts = {};
    allBooks.forEach((b) => { counts[b.category] = (counts[b.category] || 0) + 1; });
    const host = $("categoryList");
    host.textContent = "";
    host.appendChild(filterOption("category", "", "All categories", allBooks.length, cur === ""));
    Object.keys(counts).sort().forEach((c) => {
        host.appendChild(filterOption("category", c, c, counts[c], cur === c));
    });
    // If the previously selected category no longer exists, fall back to "All"
    if (!getChecked("category")) host.querySelector("input").checked = true;
}

function applyFilters() {
    const q = $("search").value.trim().toLowerCase();
    const cat = getChecked("category");
    const av = getChecked("availability") || "all";
    const sort = $("sort").value;

    filtered = allBooks.filter((b) => {
        if (cat && b.category !== cat) return false;
        if (av === "available" && b.available_copies < 1) return false;
        if (av === "unavailable" && b.available_copies > 0) return false;
        if (q) {
            const hay = `${b.book_title} ${b.author_name} ${b.book_code} ${b.category}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const cmp = {
        "title": (a, b) => a.book_title.localeCompare(b.book_title),
        "title-desc": (a, b) => b.book_title.localeCompare(a.book_title),
        "author": (a, b) => a.author_name.localeCompare(b.author_name) || a.book_title.localeCompare(b.book_title),
        "year-desc": (a, b) => (+b.publication_year || 0) - (+a.publication_year || 0),
        "year-asc": (a, b) => (+a.publication_year || 0) - (+b.publication_year || 0),
    }[sort];
    filtered.sort(cmp);
    page = 1;
    render();
}

// Page numbers like: 1 … 4 5 6 … 20
function pageItems(cur, total) {
    const nums = [...new Set([1, total, cur - 1, cur, cur + 1])]
        .filter((n) => n >= 1 && n <= total)
        .sort((a, b) => a - b);
    const out = [];
    nums.forEach((n, i) => {
        if (i) {
            const diff = n - nums[i - 1];
            if (diff === 2) out.push(nums[i - 1] + 1);
            else if (diff > 2) out.push("…");
        }
        out.push(n);
    });
    return out;
}

function renderPager(pages) {
    const host = $("pageNums");
    host.textContent = "";
    pageItems(page, pages).forEach((item) => {
        if (item === "…") {
            host.appendChild(el("span", "gap", "…"));
            return;
        }
        const b = el("button", item === page ? "active" : "", String(item));
        b.type = "button";
        if (item === page) b.setAttribute("aria-current", "page");
        else b.addEventListener("click", () => { page = item; render(); });
        host.appendChild(b);
    });
}

function render() {
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (page > pages) page = pages;
    const slice = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const availNow = allBooks.filter((b) => b.available_copies > 0).length;
    $("summary").textContent = `${allBooks.length} titles · ${availNow} available now · showing ${filtered.length}`;
    $("countBadge").textContent = filtered.length;
    $("cntAll").textContent = allBooks.length;
    $("cntAvail").textContent = availNow;
    $("cntUnavail").textContent = allBooks.length - availNow;

    const host = $("results");
    host.textContent = "";
    if (!slice.length) {
        const d = document.createElement("div");
        d.className = "empty";
        d.textContent = "No books match your search.";
        host.appendChild(d);
    }
    slice.forEach((b) => host.appendChild(bookCard(b)));
    host.scrollTop = 0;

    $("pageInfo").textContent = `Page ${page} of ${pages}`;
    $("prevBtn").disabled = page <= 1;
    $("nextBtn").disabled = page >= pages;
    renderPager(pages);
}

function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

function bookCard(b) {
    const card = el("div", "book");
    card.appendChild(el("span", "pill", b.category));

    const cover = el("div", "cover", "📖");
    const [c1, c2] = coverColors(b.category);
    cover.style.setProperty("--c1", c1);
    cover.style.setProperty("--c2", c2);
    cover.setAttribute("aria-hidden", "true");
    card.appendChild(cover);

    const title = el("div", "title", b.book_title);
    title.title = b.book_title;
    card.appendChild(title);
    card.appendChild(el("div", "author", b.author_name));
    card.appendChild(el("div", "meta", `${b.publication_year} · ${b.book_code}`));

    const foot = el("div", "foot");
    const ok = b.available_copies > 0;
    foot.appendChild(el("span", "avail" + (ok ? "" : " none"),
        ok ? `${b.available_copies} of ${b.total_copies} available` : "Unavailable"));
    const btn = el("button", "borrow", ok ? "Borrow" : "Unavailable");
    btn.type = "button";
    btn.disabled = !ok;
    btn.addEventListener("click", () => onBorrow(b));
    foot.appendChild(btn);
    card.appendChild(foot);
    return card;
}

function formatDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

let borrowing = false;
async function onBorrow(book) {
    if (borrowing) return;
    const yes = await askConfirm("Borrow this book?", `"${book.book_title}" by ${book.author_name}`);
    if (!yes) return;
    borrowing = true;
    try {
        const r = await api.borrow(loggedInEmail, book.book_code);
        if (r.success) {
            allBooks = await api.getBooks();
            populateCategoriesKeepSelection();
            applyFiltersKeepPage();
            await messagebox.showinfo("Borrowed!", `Please return it by ${formatDate(r.due_date)}. You can see it in My Borrowings.`);
        } else {
            await messagebox.showwarning("Cannot Borrow", r.msg || "This book could not be borrowed.");
        }
    } catch (e) {
        await messagebox.showerror("Error", `An error occurred: ${e}`);
    } finally {
        borrowing = false;
    }
}

function populateCategoriesKeepSelection() {
    populateCategories(); // already preserves the selected category
}
function applyFiltersKeepPage() {
    const keep = page;
    applyFilters();
    page = keep;
    render();
}

/* ===== View toggle (grid / list) ===== */
function setView(mode) {
    const list = mode === "list";
    $("results").classList.toggle("list", list);
    $("listBtn").classList.toggle("active", list);
    $("gridBtn").classList.toggle("active", !list);
}
$("gridBtn").addEventListener("click", () => setView("grid"));
$("listBtn").addEventListener("click", () => setView("list"));

/* ===== Filters panel (mobile) and clear ===== */
$("filterToggle").addEventListener("click", () => {
    const open = $("sidebar").classList.toggle("open");
    $("filterToggle").setAttribute("aria-expanded", String(open));
});
$("clearFilters").addEventListener("click", () => {
    $("search").value = "";
    document.querySelector('input[name="category"][value=""]').checked = true;
    document.querySelector('input[name="availability"][value="all"]').checked = true;
    applyFilters();
});

$("search").addEventListener("input", applyFilters);
$("searchBtn").addEventListener("click", applyFilters);
$("sidebar").addEventListener("change", (e) => {
    if (e.target.matches('input[type="radio"]')) applyFilters();
});
$("sort").addEventListener("change", applyFilters);
$("prevBtn").addEventListener("click", () => { page--; render(); });
$("nextBtn").addEventListener("click", () => { page++; render(); });

/* ===== Start ===== */
async function init() {
    try {
        allBooks = await api.getBooks();
        populateCategories();
        applyFilters();
    } catch (e) {
        $("summary").textContent = "Could not load the books.";
        await messagebox.showerror("Error", `An error occurred: ${e}`);
    }
}

Promise.all([
    init(),
    Promise.race([preloadImage(BACKGROUND_IMAGES[0]), new Promise((r) => setTimeout(r, 3000))]),
]).then(() => {
    setBackground($("bg"), BACKGROUND_IMAGES[0]);
    $("bg").style.opacity = 1;
    bgIndex = 1 % BACKGROUND_IMAGES.length;
    $("app").classList.remove("hidden");
    BACKGROUND_IMAGES.slice(1).forEach(preloadImage);
    if (BACKGROUND_IMAGES.length > 1) setInterval(rotateBackground, 10000);
});