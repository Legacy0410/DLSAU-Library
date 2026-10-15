/* ===== Configuration ===== */
/* DEMO_MODE reads borrowings saved by the Library Catalog page (librarydb.js).
   Set DEMO_MODE = false and point API_URL at your backend. */
const DEMO_MODE = false;
const API_URL = "/api";
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "user_dashboard.html";
const POLICIES_PAGE = ""; // optional: page opened by "View Library Policies". Leave empty to show a short message instead.
const FINE_PER_DAY = 5; // assumption: peso fine per overdue day. Change to match your library's rule.
const DUE_SOON_DAYS = 3; // books due within this many days get a "Due soon" tag

/* Same background images as the dashboard (shown, blurred, in the top banner) */
const BACKGROUND_IMAGES = [
    "images/login1pic.png",
    "images/outside.png",
    "images/outside3.png",
    "images/outside2.png",
    "images/forest.png",
];

/* Book covers: if a book record has a cover_url (or cover / image) field it is used.
   Books without a cover keep the green placeholder tile. */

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
    // -> { name, profile_picture }
    async getUserInfo(email) {
        if (!DEMO_MODE) return post("/student/info", { email });
        return { name: "Student", profile_picture: null };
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

/* ===== Fade, banner buttons ===== */
function fadeOutThen(cb) {
    $("app").classList.add("hidden");
    setTimeout(cb, 400);
}
$("backBtn").addEventListener("click", (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
    e.preventDefault();
    fadeOutThen(() => { window.location.href = DASHBOARD_PAGE; });
});
$("exitBtn").addEventListener("click", () => window.close()); // Only works if the tab was opened by a script
window.addEventListener("pageshow", (e) => { if (e.persisted) $("app").classList.remove("hidden"); });

$("policiesBtn").addEventListener("click", () => {
    if (POLICIES_PAGE) { fadeOutThen(() => { window.location.href = POLICIES_PAGE; }); return; }
    messagebox.showinfo("Library Policies", "Please contact the library service desk for the full borrowing and fine policies.");
});

/* ===== Header (same as the dashboard): navigation, account menu, About ===== */
const HEADER_NAV = [
    { text: "My Borrowings", nav: "My Borrowing", page: "library_barrowings.html" },
    { text: "Fines & Payments", nav: "Fines & Payment", page: "library_payment.html" },
];
const ACCOUNT_SETTINGS_PAGE = "account_setting.html";
let isLaunching = false;

function goTo(page) {
    if (isLaunching) return;
    isLaunching = true;
    fadeOutThen(() => { window.location.href = page; });
}
window.addEventListener("pageshow", (e) => { if (e.persisted) isLaunching = false; });

function buildHeaderNav() {
    const host = $("headerNav");
    HEADER_NAV.forEach((config) => {
        const link = document.createElement("a");
        link.className = "nav-link";
        link.href = config.page;
        link.textContent = config.nav;
        link.addEventListener("click", (e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
            e.preventDefault();
            goTo(config.page);
        });
        host.appendChild(link);
    });

    const about = document.createElement("button");
    about.type = "button";
    about.className = "nav-link";
    about.textContent = "About";
    about.addEventListener("click", openAbout);
    host.appendChild(about);
}

/* Profile control */
function renderProfileBubble(info) {
    $("profileAvatar").replaceChildren(buildAvatar(info));
    $("pdAvatar").replaceChildren(buildAvatar(info));
    $("pdName").textContent = info.name || "Student";
}
function buildAvatar(info) {
    if (info.profile_picture) {
        const avatar = document.createElement("img");
        avatar.className = "avatar";
        avatar.alt = "";
        avatar.src = info.profile_picture;
        avatar.onerror = () => avatar.replaceWith(makeInitialsAvatar(info.name));
        return avatar;
    }
    return makeInitialsAvatar(info.name);
}
function makeInitialsAvatar(name) {
    const e = document.createElement("div");
    e.className = "avatar initials";
    e.textContent = (name || "User").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "U";
    return e;
}
async function loadProfile() {
    try { renderProfileBubble(await api.getUserInfo(loggedInEmail)); }
    catch (_) { renderProfileBubble({ name: "Student", profile_picture: null }); }
}
$("accountSettingsBtn").addEventListener("click", () => goTo(ACCOUNT_SETTINGS_PAGE));

$("signoutBtn").addEventListener("click", async () => {
    if (!DEMO_MODE) { try { await post("/logout", {}); } catch (_) { } } // end the server session
    fadeOutThen(() => {
        try { sessionStorage.removeItem("session_user"); } catch (_) { }
        window.location.href = LOGIN_PAGE;
    });
});

/* Header menus (account dropdown + mobile nav panel) */
const headerMenus = [
    { btn: $("profileBtn"), panel: $("profileDropdown") },
    { btn: $("menuBtn"), panel: $("headerNav") },
];
function setMenuOpen(menu, open) {
    menu.panel.classList.toggle("open", open);
    menu.btn.setAttribute("aria-expanded", String(open));
}
function anyHeaderMenuOpen() { return headerMenus.some((m) => m.panel.classList.contains("open")); }
function closeHeaderMenus() { headerMenus.forEach((m) => setMenuOpen(m, false)); }
headerMenus.forEach((menu) => {
    menu.btn.addEventListener("click", () => {
        const willOpen = !menu.panel.classList.contains("open");
        headerMenus.forEach((m) => setMenuOpen(m, m === menu && willOpen));
    });
});
document.addEventListener("click", (e) => {
    if (!e.target.closest(".profile-menu, #headerNav, #menuBtn")) closeHeaderMenus();
});
window.matchMedia("(min-width: 861px)").addEventListener("change", closeHeaderMenus);

/* About dialog */
function openAbout() {
    closeHeaderMenus();
    $("aboutOverlay").hidden = false;
    $("aboutClose").focus();
}
function closeAbout() { $("aboutOverlay").hidden = true; }
$("aboutClose").addEventListener("click", closeAbout);
$("aboutOverlay").addEventListener("click", (e) => { if (e.target === $("aboutOverlay")) closeAbout(); });
document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("aboutOverlay").hidden) { closeAbout(); return; }
    if (anyHeaderMenuOpen()) closeHeaderMenus(); // Esc closes an open menu
});

/* ===== Background cycling (same as the dashboard) ===== */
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

/* ===== State ===== */
let records = [];
let bookInfo = {};
let tab = "current";
let queue = [];        // records waiting to be returned
let searchQuery = "";

const keyOf = (r) => `${r.book_code}|${r.borrowed_on}`;
const isActive = (r) => r.status === "borrowed" || r.status === "return_requested";
const inQueue = (r) => queue.some((q) => keyOf(q) === keyOf(r));
const infoOf = (r) => bookInfo[r.book_code] || {};
const titleOf = (r) => r.book_title || r.book_code;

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
function fmtDate(iso) {
    const d = parseLocalDate(iso);
    return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : (iso || "—");
}
function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

/* ===== Covers ===== */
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
function makeThumb(r) {
    const info = infoOf(r);
    const thumb = el("div", "thumb");
    const [c1, c2] = coverColors(info.category);
    thumb.style.setProperty("--c1", c1);
    thumb.style.setProperty("--c2", c2);
    const ph = el("span", "ph", "📖");
    ph.setAttribute("aria-hidden", "true");
    thumb.appendChild(ph);
    const url = info.cover_url || info.cover || info.image;
    if (url) {
        const img = document.createElement("img");
        img.alt = "";
        img.loading = "lazy";
        img.addEventListener("load", () => thumb.classList.add("has-img"));
        img.addEventListener("error", () => img.remove());
        img.src = url;
        thumb.appendChild(img);
    }
    return thumb;
}

const CAL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';

/* ===== Table ===== */
function matchesSearch(r) {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const info = infoOf(r);
    return `${r.book_title || ""} ${r.book_code} ${info.author_name || ""} ${info.category || ""}`.toLowerCase().includes(q);
}

function titleCell(r) {
    const info = infoOf(r);
    const cell = el("div", "c-title");
    cell.appendChild(makeThumb(r));
    const text = el("div", "t-text");
    const name = el("div", "t-name", titleOf(r));
    name.title = titleOf(r);
    text.appendChild(name);
    if (info.category) {
        const meta = el("div", "t-meta");
        meta.appendChild(el("span", "pill-cat", info.category));
        text.appendChild(meta);
    }
    cell.appendChild(text);
    return cell;
}

function statusCell(r) {
    const cell = el("div", "c-status");
    let cls = "st", label = "On loan";
    if (r.status === "returned") { cls += " ret"; label = "Returned"; }
    else if (r.status === "return_requested") { cls += " req"; label = "Return requested"; }
    else if (daysUntil(r.due_date) < 0) { cls += " over"; label = "Overdue"; }
    cell.appendChild(el("span", cls, label));
    const fine = fineFor(r);
    if (fine > 0) cell.appendChild(el("span", "fine", `₱${fine} fine`));
    return cell;
}

function dueCell(r) {
    const cell = el("div", "c-due");
    const line = el("div", "dateline");
    const ic = document.createElement("span");
    ic.innerHTML = CAL_SVG;
    line.appendChild(ic);
    line.appendChild(el("span", "", fmtDate(r.due_date)));
    cell.appendChild(line);
    if (r.status === "borrowed") {
        const d = daysUntil(r.due_date);
        if (d < 0) cell.appendChild(el("span", "due-chip", `Overdue by ${-d} day${d === -1 ? "" : "s"}`));
        else if (d === 0) cell.appendChild(el("span", "due-chip", "Due today"));
        else if (d <= DUE_SOON_DAYS) cell.appendChild(el("span", "due-chip", "Due soon"));
    }
    return cell;
}

function currentRow(r) {
    const queued = inQueue(r);
    const row = el("div", "row item cols-current" + (queued ? " sel" : ""));

    const check = el("div", "c-check");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = queued;
    cb.setAttribute("aria-label", `Add ${titleOf(r)} to the return queue`);
    cb.addEventListener("change", () => toggleQueue(r));
    check.appendChild(cb);
    row.appendChild(check);

    row.appendChild(titleCell(r));
    row.appendChild(el("div", "c-author", infoOf(r).author_name || "—"));
    row.appendChild(dueCell(r));
    row.appendChild(statusCell(r));

    const action = el("div", "c-action");
    const btn = el("button", "addbtn" + (queued ? " added" : ""), queued ? "✓ In Queue" : "+ Add to Queue");
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(queued));
    if (queued) btn.title = "Remove from the return queue";
    btn.addEventListener("click", () => toggleQueue(r));
    action.appendChild(btn);
    row.appendChild(action);
    return row;
}

function historyRow(r) {
    const row = el("div", "row item cols-history");
    row.appendChild(titleCell(r));
    row.appendChild(el("div", "c-author", infoOf(r).author_name || "—"));
    row.appendChild(el("div", "", fmtDate(r.borrowed_on)));
    row.appendChild(el("div", "", r.returned_on ? fmtDate(r.returned_on) : "—"));
    row.appendChild(statusCell(r));
    return row;
}

function renderTable() {
    $("tabCurrent").classList.toggle("active", tab === "current");
    $("tabHistory").classList.toggle("active", tab === "history");
    $("loansTitle").textContent = tab === "current" ? "Your Current Loans" : "Borrowing History";
    $("loansSub").textContent = tab === "current" ? "Select the books you wish to return." : "Books you have already returned.";

    const head = $("tableHead");
    head.textContent = "";
    head.className = "row head " + (tab === "current" ? "cols-current" : "cols-history");
    const heads = tab === "current"
        ? [["c-check", ""], ["c-title", "Book Title"], ["c-author", "Author"], ["c-due", "Due Date"], ["c-status", "Status"], ["c-action", "Action"]]
        : [["c-title", "Book Title"], ["c-author", "Author"], ["", "Borrow Date"], ["", "Return Date"], ["c-status", "Status"]];
    heads.forEach(([cls, t]) => head.appendChild(el("div", cls, t)));

    const base = tab === "current"
        ? records.filter(isActive).sort((a, b) => a.due_date.localeCompare(b.due_date))
        : records.filter((r) => r.status === "returned").sort((a, b) => (b.returned_on || "").localeCompare(a.returned_on || ""));
    const rows = base.filter(matchesSearch);

    const host = $("rows");
    host.textContent = "";
    if (!rows.length) {
        host.appendChild(el("div", "empty", base.length
            ? "No books match your search."
            : tab === "current"
                ? "You have no borrowed books. Visit the Library Catalog to borrow one."
                : "You have no returned books yet."));
        return;
    }
    rows.forEach((r) => host.appendChild(tab === "current" ? currentRow(r) : historyRow(r)));
}

/* ===== Return queue ===== */
const EMPTY_ART = '<svg viewBox="0 0 120 120" aria-hidden="true">' +
    '<circle cx="60" cy="60" r="50" fill="#E3EEE7"/>' +
    '<path d="M30 78c-8-6-10-16-6-26 8 2 13 8 14 16M90 78c8-6 10-16 6-26-8 2-13 8-14 16" fill="none" stroke="#2F7F68" stroke-width="3" stroke-linecap="round"/>' +
    '<rect x="34" y="72" width="52" height="12" rx="2" fill="#10312B"/>' +
    '<rect x="38" y="60" width="46" height="12" rx="2" fill="#0B6B3A"/>' +
    '<rect x="34" y="48" width="50" height="12" rx="2" fill="#1B5349"/>' +
    '<g stroke="#EFE9D6" stroke-width="1.6" stroke-linecap="round"><path d="M70 78h12M72 66h10M68 54h12"/></g>' +
    '</svg>';

function renderQueue() {
    const n = queue.length;
    $("queueCount").textContent = `${n} book${n === 1 ? "" : "s"} selected`;
    const btn = $("receiptBtn");
    btn.classList.toggle("is-empty", n === 0);
    btn.setAttribute("aria-disabled", String(n === 0));

    const host = $("queue");
    host.textContent = "";
    if (!n) {
        const empty = el("div", "queue-empty");
        const art = document.createElement("div");
        art.innerHTML = EMPTY_ART;
        empty.appendChild(art);
        empty.appendChild(el("strong", "", "No books in your queue"));
        empty.appendChild(el("span", "", "Add books from your current loans to start your return process."));
        host.appendChild(empty);
        return;
    }
    queue.forEach((r) => {
        const item = el("div", "qitem");
        item.appendChild(makeThumb(r));
        const text = el("div", "q-text");
        const name = el("div", "q-name", titleOf(r));
        name.title = titleOf(r);
        text.appendChild(name);
        text.appendChild(el("div", "q-sub", `${infoOf(r).author_name || r.book_code} · Due ${fmtDate(r.due_date)}`));
        item.appendChild(text);
        const rm = el("button", "q-remove", "✕");
        rm.type = "button";
        rm.setAttribute("aria-label", `Remove ${titleOf(r)} from the queue`);
        rm.addEventListener("click", () => removeFromQueue(r));
        item.appendChild(rm);
        host.appendChild(item);
    });
}

function removeFromQueue(r) {
    queue = queue.filter((q) => keyOf(q) !== keyOf(r));
    renderTable();
    renderQueue();
}

async function addToQueue(r) {
    if (r.status === "returned") { await messagebox.showinfo("Already Returned", "This book has already been returned."); return false; }
    if (r.status === "return_requested") { await messagebox.showinfo("Return Requested", "A return has already been requested for this book."); return false; }
    if (daysUntil(r.due_date) < 0) {
        await messagebox.showwarning("Overdue Book", "This book is overdue. Please return it from Fines & Payments.");
        return false;
    }
    if (inQueue(r)) { await messagebox.showinfo("Already Added", "This book is already in your return queue."); return false; }
    queue.push(r);
    return true;
}

async function toggleQueue(r) {
    if (inQueue(r)) queue = queue.filter((q) => keyOf(q) !== keyOf(r));
    else await addToQueue(r);
    renderTable();   // also re-syncs the checkbox if the book could not be added
    renderQueue();
}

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
        await load();
        renderQueue();
        await messagebox.showinfo("Return Requested", "Your receipt has been downloaded. Please bring it with your book(s) to the librarian's desk.");
    } catch (e) {
        await messagebox.showerror("Error", `An error occurred: ${e}`);
    } finally {
        submitting = false;
    }
});

/* ===== Tabs, search, loading ===== */
$("tabCurrent").addEventListener("click", () => { tab = "current"; renderTable(); });
$("tabHistory").addEventListener("click", () => { tab = "history"; renderTable(); });
$("search").addEventListener("input", (e) => { searchQuery = e.target.value; renderTable(); });

async function load() {
    const [bor, books] = await Promise.all([api.getBorrowings(loggedInEmail), api.getBooks()]);
    records = bor.borrowings || [];
    bookInfo = {};
    (books || []).forEach((b) => { bookInfo[b.book_code] = b; });
    renderTable();
}

/* ===== Start ===== */
buildHeaderNav();
loadProfile();
renderQueue();
Promise.all([
    load().catch((e) => messagebox.showerror("Error", `An error occurred: ${e}`)),
    Promise.race([preloadImage(BACKGROUND_IMAGES[0]), new Promise((r) => setTimeout(r, 3000))]),
]).then(() => {
    setBackground($("bg"), BACKGROUND_IMAGES[0]);
    $("bg").style.opacity = 1;
    bgIndex = 1 % BACKGROUND_IMAGES.length;
    $("app").classList.remove("hidden");
    BACKGROUND_IMAGES.slice(1).forEach(preloadImage);
    if (BACKGROUND_IMAGES.length > 1) setInterval(rotateBackground, 10000);
});