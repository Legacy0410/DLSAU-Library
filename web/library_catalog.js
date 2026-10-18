/* ===== Configuration ===== */
/* DEMO_MODE reads the book list from books-data.js (generated from booksdatabase.xlsx) and
   saves borrowings in this browser. Set DEMO_MODE = false and point API_URL at your backend. */
const DEMO_MODE = false;
const API_URL = "/api";
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "user_dashboard.html";
const BORROWINGS_PAGE = "library_barrowings.html";
const PAYMENTS_PAGE = "library_payment.html";
const ACCOUNT_PAGE = "account_setting.html";
const PAGE_SIZE = 24;
/* Same background images as the dashboard (shown, blurred, in the top banner) */
const BACKGROUND_IMAGES = [
    "images/login1pic.png",
    "images/outside.png",
    "images/outside3.png",
    "images/outside2.png",
    "images/forest.png",
];

/* Book covers: if a book record has a cover_url (or cover / image) field it is used. To load covers from
   a folder instead, set COVER_FOLDER (e.g. "images/covers/") and add <book_code>.jpg files. Books
   without a cover keep the green placeholder tile. */
const COVER_FOLDER = "";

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
    // -> { name, profile_picture }
    async getUserInfo(email) {
        if (!DEMO_MODE) return post("/student/info", { email });
        return { name: "Juan Dela Cruz", profile_picture: null };
    },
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
    if (e.key !== "Escape") return;
    if (!$("confirmOverlay").hidden) { $("confirmNo").click(); return; }
    if (!$("aboutOverlay").hidden) { closeAbout(); return; }
    if (anyHeaderMenuOpen()) closeHeaderMenus();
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
/* ===== Page navigation (header) ===== */
let isLaunching = false;
function goTo(page) {
    if (isLaunching) return;
    isLaunching = true;
    fadeOutThen(() => { window.location.href = page; });
}
function wirePageLink(node, page) {
    node.addEventListener("click", (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
        e.preventDefault();
        goTo(page);
    });
}
// Coming back with the browser's Back button: reset the fade and the launch guard
window.addEventListener("pageshow", (e) => {
    if (e.persisted) { isLaunching = false; $("app").classList.remove("hidden"); }
});

/* ===== Header: navigation, profile, menus, about, sign out ===== */
function buildHeaderNav() {
    const host = $("headerNav");
    [
        ["My Borrowing", BORROWINGS_PAGE],
        ["Fines & Payment", PAYMENTS_PAGE],
    ].forEach(([label, page]) => {
        const link = document.createElement("a");
        link.className = "nav-link";
        link.href = page;
        link.textContent = label;
        wirePageLink(link, page);
        host.appendChild(link);
    });

    const about = document.createElement("button");
    about.type = "button";
    about.className = "nav-link";
    about.textContent = "About";
    about.addEventListener("click", openAbout);
    host.appendChild(about);
}
wirePageLink($("brandLink"), DASHBOARD_PAGE);
wirePageLink($("crumbBack"), DASHBOARD_PAGE);
wirePageLink($("accountSettingsBtn"), ACCOUNT_PAGE);
buildHeaderNav();

$("signoutBtn").addEventListener("click", async () => {
    if (!DEMO_MODE) { try { await post("/logout", {}); } catch (_) { } } // end the server session
    fadeOutThen(() => {
        try { sessionStorage.removeItem("session_user"); sessionStorage.removeItem("due_banner_dismissed"); } catch (_) { }
        window.location.href = LOGIN_PAGE;
    });
});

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
    const node = document.createElement("div");
    node.className = "avatar initials";
    node.textContent = (name || "User").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "U";
    return node;
}
async function loadProfile() {
    let info = { name: "Student", profile_picture: null };
    try { info = (await api.getUserInfo(loggedInEmail)) || info; } catch (_) { }
    renderProfileBubble(info);
}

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

function openAbout() {
    closeHeaderMenus();
    $("aboutOverlay").hidden = false;
    $("aboutClose").focus();
}
function closeAbout() { $("aboutOverlay").hidden = true; }
$("aboutClose").addEventListener("click", closeAbout);
$("aboutOverlay").addEventListener("click", (e) => { if (e.target === $("aboutOverlay")) closeAbout(); });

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
    renderChips(counts);
}

/* ===== Category chips (kept in sync with the sidebar) ===== */
function renderChips(counts) {
    const host = $("chips");
    host.textContent = "";
    const make = (value, label) => {
        const b = el("button", "chip", label);
        b.type = "button";
        b.dataset.value = value;
        b.title = label;
        b.addEventListener("click", () => chooseCategory(value));
        return b;
    };
    host.appendChild(make("", "All"));
    Object.keys(counts).sort().forEach((c) => host.appendChild(make(c, c)));
}
function chooseCategory(value) {
    const r = [...document.querySelectorAll('input[name="category"]')].find((i) => i.value === value);
    if (r) { r.checked = true; applyFilters(); }
}
function syncChips() {
    const cur = getChecked("category");
    $("chips").querySelectorAll(".chip").forEach((c) => {
        const on = c.dataset.value === cur;
        c.classList.toggle("active", on);
        c.setAttribute("aria-pressed", String(on));
    });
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
    $("browseCount").textContent = `${allBooks.length} titles`;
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
    scrollToResultsTop();

    $("pageInfo").textContent = `Page ${page} of ${pages}`;
    $("prevBtn").disabled = page <= 1;
    $("nextBtn").disabled = page >= pages;
    renderPager(pages);
    syncChips();
}

/* ===== Page scroll + hero parallax ===== */
const panelEl = document.querySelector(".panel");
// After changing page/filters, bring the top of the results into view (only if the student has scrolled past it)
function scrollToResultsTop() {
    const delta = $("content").getBoundingClientRect().top - panelEl.getBoundingClientRect().top;
    if (delta < 0) panelEl.scrollTop += delta;
}
// The hero's photo, tint and text react to how far the page is scrolled (CSS reads --p)
panelEl.addEventListener("scroll", () => {
    $("hero").style.setProperty("--p", Math.min(panelEl.scrollTop, 480));
}, { passive: true });

function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

/* ===== Covers ===== */
function coverUrl(b) {
    const u = b.cover_url || b.cover || b.image;
    if (u) return u;
    return COVER_FOLDER ? `${COVER_FOLDER}${encodeURIComponent(b.book_code)}.jpg` : "";
}
function makeCover(b) {
    const cover = el("div", "cover");
    const [c1, c2] = coverColors(b.category);
    cover.style.setProperty("--c1", c1);
    cover.style.setProperty("--c2", c2);
    const ph = el("span", "ph", "📖");
    ph.setAttribute("aria-hidden", "true");
    cover.appendChild(ph);
    const url = coverUrl(b);
    if (url) {
        const img = document.createElement("img");
        img.alt = "";
        img.loading = "lazy";
        img.addEventListener("load", () => cover.classList.add("has-img"));
        img.addEventListener("error", () => img.remove());
        img.src = url;
        cover.appendChild(img);
    }
    return cover;
}

/* ===== Bookmarks (saved per user in this browser) ===== */
let bookmarks = new Set();
const bookmarkKey = () => `bookmarks:${loggedInEmail}`;
function loadBookmarks() {
    try { bookmarks = new Set(JSON.parse(localStorage.getItem(bookmarkKey()) || "[]")); }
    catch (_) { bookmarks = new Set(); }
}
function saveBookmarks() {
    try { localStorage.setItem(bookmarkKey(), JSON.stringify([...bookmarks])); } catch (_) { }
}
function bookmarkButton(b) {
    const btn = el("button", "bookmark");
    btn.type = "button";
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
        'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"></path></svg>';
    const paint = () => {
        const on = bookmarks.has(b.book_code);
        btn.classList.toggle("on", on);
        btn.setAttribute("aria-pressed", String(on));
        btn.setAttribute("aria-label", `${on ? "Remove bookmark" : "Bookmark"}: ${b.book_title}`);
        btn.title = on ? "Remove bookmark" : "Bookmark this book";
    };
    btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (bookmarks.has(b.book_code)) bookmarks.delete(b.book_code);
        else bookmarks.add(b.book_code);
        saveBookmarks();
        paint();
    });
    paint();
    return btn;
}

function bookCard(b) {
    const card = el("div", "book");
    card.dataset.code = b.book_code;
    card.appendChild(el("span", "pill", b.category));

    const cover = makeCover(b);
    cover.appendChild(bookmarkButton(b));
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

/* ===== Featured read ===== */
let featuredBook = null;
function setupFeatured() {
    const pool = allBooks.filter((b) => b.available_copies > 0);
    const list = pool.length ? pool : allBooks;
    if (!list.length) { $("featured").hidden = true; return; }
    // One featured title per day
    featuredBook = list[Math.floor(Date.now() / 86400000) % list.length];
    const holder = $("featuredCover");
    holder.textContent = "";
    holder.appendChild(makeCover(featuredBook));
    $("featuredBtn").setAttribute("aria-label", `View featured book: ${featuredBook.book_title}`);
    $("featured").hidden = false;
}
function showFeatured() {
    if (featuredBook) showBook(featuredBook);
}

// Shows one book: narrows the list to its title, jumps to its page, scrolls to its card and flashes it.
// Used by "View featured book" and by the User Dashboard (library_catalog.html?book=<book_code>).
function showBook(book) {
    $("search").value = book.book_title;
    document.querySelector('input[name="category"][value=""]').checked = true;
    document.querySelector('input[name="availability"][value="all"]').checked = true;
    applyFilters();
    const idx = filtered.findIndex((b) => b.book_code === book.book_code);
    if (idx < 0) return;
    page = Math.floor(idx / PAGE_SIZE) + 1;
    render();
    const card = [...$("results").children].find((c) => c.dataset && c.dataset.code === book.book_code);
    if (!card) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    card.classList.add("flash");
    setTimeout(() => card.classList.remove("flash"), 2200);
}

// Opened from the User Dashboard with ?book=<book_code>&q=<title>
function focusBookFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("book");
    if (!code) return;
    const book = allBooks.find((b) => String(b.book_code) === code);
    if (book) {
        showBook(book);
    } else if (params.get("q")) { // book no longer in the list: at least search for its title
        $("search").value = params.get("q");
        applyFilters();
    }
    history.replaceState(null, "", window.location.pathname); // a refresh shouldn't repeat this
}
$("featuredBtn").addEventListener("click", showFeatured);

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
        loadBookmarks();
        populateCategories();
        applyFilters();
        setupFeatured();
    } catch (e) {
        $("summary").textContent = "Could not load the books.";
        await messagebox.showerror("Error", `An error occurred: ${e}`);
    }
}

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

Promise.all([
    init(),
    loadProfile(),
    Promise.race([preloadImage(BACKGROUND_IMAGES[0]), new Promise((r) => setTimeout(r, 3000))]),
]).then(() => {
    setBackground($("bg"), BACKGROUND_IMAGES[0]);
    $("bg").style.opacity = 1;
    bgIndex = 1 % BACKGROUND_IMAGES.length;
    BACKGROUND_IMAGES.slice(1).forEach(preloadImage);
    if (BACKGROUND_IMAGES.length > 1) setInterval(rotateBackground, 10000);
    $("app").classList.remove("hidden");
    setTimeout(focusBookFromUrl, 450); // after the page has faded in
});