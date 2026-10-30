/* ===== Configuration ===== */
/* DEMO_MODE reads borrowings saved by the Library Catalog page (librarydb.js).
   Set DEMO_MODE = false and point API_URL at your backend. */
const DEMO_MODE = false;
const API_URL = "/api";
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "user_dashboard.html";
const POLICIES_PAGE = "return_policies.html"; // optional: page opened by "View Library Policies". Leave empty to show a short message instead.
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
function showAlert(type, title, text, icon) {
    return new Promise((resolve) => {
        $("alertIcon").textContent = icon !== undefined ? icon : ICONS[type];
        $("alertTitle").textContent = title;
        $("alertText").textContent = text;
        $("alertOverlay").hidden = false;
        $("alertOk").focus();
        $("alertOk").onclick = () => { $("alertOverlay").hidden = true; resolve(); };
    });
}
const messagebox = {
    showinfo: (t, m, i) => showAlert("info", t, m, i),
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
$("brandLink").addEventListener("click", (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
    e.preventDefault();
    fadeOutThen(() => { window.location.href = DASHBOARD_PAGE; });
});
window.addEventListener("pageshow", (e) => { if (e.persisted) $("app").classList.remove("hidden"); });

$("policiesBtn").addEventListener("click", () => {
    if (POLICIES_PAGE) { fadeOutThen(() => { window.location.href = POLICIES_PAGE; }); return; }
    messagebox.showinfo("Library Policies", "Please contact the library service desk for the full borrowing and fine policies.");
});

/* ===== Header (same as the dashboard): navigation, account menu, About ===== */
const HEADER_NAV = [
    { text: "Library Catalog", nav: "Library Catalog", page: "library_catalog.html" },
    { text: "My Borrowings", nav: "My Borrowing", page: "library_barrowings.html" },
    { text: "Fines & Payments", nav: "Fines & Payment", page: "library_payment.html" },
];
const ACCOUNT_SETTINGS_PAGE = "account_setting.html";
const BORROWING_GUIDELINES_PAGE = "borrowing_guidelines.html";
const CONTACT_PAGE = "contact_support.html";
const VISION_MISSION_PAGE = "vision_mission.html";
const SERVICE_HOURS_PAGE = "service_hours.html";
const CONTACT_US_PAGE = "contact_us.html";
const RETURN_POLICIES_PAGE = "return_policies.html";
let isLaunching = false;

function goTo(page) {
    if (isLaunching) return;
    isLaunching = true;
    fadeOutThen(() => { window.location.href = page; });
}
window.addEventListener("pageshow", (e) => { if (e.persisted) isLaunching = false; });

// Dropdown groups in the header (same items as the footer). `info` = "group:tab" for the About / Services popup.
const NAV_MENUS = [
    {
        label: "Library Services",
        items: [
            { label: "Borrowing Guidelines", page: BORROWING_GUIDELINES_PAGE },
            { label: "Return Policies", page: RETURN_POLICIES_PAGE },
            { label: "Contact Support", page: CONTACT_PAGE },
        ],
    },
    {
        label: "About",
        items: [
            { label: "Vision & Mission", page: VISION_MISSION_PAGE },
            { label: "Service Hours", page: SERVICE_HOURS_PAGE },
            { label: "Contact Us", page: CONTACT_US_PAGE },
            { label: "Meet the Developers", info: "about:developers" },
        ],
    },
];

function buildNavMenu(group) {
    const wrap = el("div", "nav-dd");
    const btn = el("button", "nav-link nav-dd-btn", group.label);
    btn.type = "button";
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");
    btn.insertAdjacentHTML("beforeend", '<svg class="chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg>');

    const panel = el("div", "nav-dd-menu");
    panel.setAttribute("role", "menu");
    group.items.forEach((item) => {
        let node;
        if (item.href) {
            node = el("a", "nd-item", item.label);
            node.href = item.href;
        } else if (item.page) {
            node = el("a", "nd-item", item.label);
            node.href = item.page;
            node.addEventListener("click", (e) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
                e.preventDefault();
                closeHeaderMenus();
                goTo(item.page);
            });
        } else {
            node = el("button", "nd-item", item.label);
            node.type = "button";
            node.addEventListener("click", () => {
                const [g, k] = item.info.split(":");
                openInfo(g, k);
            });
        }
        node.setAttribute("role", "menuitem");
        panel.appendChild(node);
    });

    wrap.append(btn, panel);
    registerNavMenu(btn, panel);
    return wrap;
}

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

    NAV_MENUS.forEach((group) => host.appendChild(buildNavMenu(group)));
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
const navMenus = []; // dropdown groups inside the nav (Library Services, About), added by buildHeaderNav()
const isCompactHeader = () => window.matchMedia("(max-width: 1100px)").matches;

function setMenuOpen(menu, open) {
    menu.panel.classList.toggle("open", open);
    menu.btn.setAttribute("aria-expanded", String(open));
}
function anyHeaderMenuOpen() { return [...headerMenus, ...navMenus].some((m) => m.panel.classList.contains("open")); }
function closeNavMenus(except) { navMenus.forEach((m) => { if (m !== except) setMenuOpen(m, false); }); }
function closeHeaderMenus() { headerMenus.forEach((m) => setMenuOpen(m, false)); closeNavMenus(); }

headerMenus.forEach((menu) => {
    menu.btn.addEventListener("click", () => {
        const willOpen = !menu.panel.classList.contains("open");
        headerMenus.forEach((m) => setMenuOpen(m, m === menu && willOpen));
        closeNavMenus();
    });
});

function registerNavMenu(btn, panel) {
    const menu = { btn, panel };
    navMenus.push(menu);
    btn.addEventListener("click", () => {
        if (isCompactHeader()) return; // inside the collapsed menu the groups are always open
        const willOpen = !panel.classList.contains("open");
        setMenuOpen(headerMenus[0], false); // close the account dropdown
        closeNavMenus(menu);
        setMenuOpen(menu, willOpen);
    });
}

document.addEventListener("click", (e) => {
    if (e.target.closest(".profile-menu, .nav-dd, #menuBtn")) return;
    if (e.target.closest("#headerNav")) { closeNavMenus(); return; } // keep the collapsed menu open
    closeHeaderMenus();
});
window.matchMedia("(min-width: 1101px)").addEventListener("change", closeHeaderMenus);

/* About / Library Services dialog (opened from the header and the footer) */
const LIBRARY_CONTACT = {
    lines: [
        "De La Salle Araneta University",
        "Location:",
        "3rd Floor, Life Science Building",
        "Salvador Araneta Campus, 303 Victoneta Ave.",
        "Potrero, Malabon City",
        "1475 Metro Manila, Philippines",
    ],
    phone: "(02) 8330-9128 loc. 112",
    email: "library@dlsau.edu.ph",
};
/* Meet the Developers: one entry per person, e.g. { name: "Juan Dela Cruz", role: "Lead Developer", photo: "images/juan.jpg" }.
   `photo` is optional (initials are shown without it). An empty list shows "will be posted soon". */
const DEVELOPERS = [];

const LIBRARY_INFO = {
    vision: { label: "Vision & Mission", paragraphs: [] },
    hours: { label: "Service Hours", paragraphs: [] },
    contact: { label: "Contact Us", contact: true },
    developers: { label: "Meet the Developers", developers: true },
    guidelines: { label: "Borrowing Guidelines", paragraphs: [] },
    returns: { label: "Return Policies", paragraphs: [] },
};
const INFO_GROUPS = {
    about: { title: "University Library", keys: ["vision", "hours", "contact", "developers"] },
    services: { title: "Library Services", keys: ["guidelines", "returns"] },
};

function showInfoTab(key) {
    document.querySelectorAll("#aboutTabs .about-tab").forEach((b) => {
        const on = b.dataset.key === key;
        b.classList.toggle("active", on);
        b.setAttribute("aria-selected", String(on));
    });
    const info = LIBRARY_INFO[key];
    const panel = $("aboutPanel");
    panel.replaceChildren();
    if (info.contact) {
        const c = LIBRARY_CONTACT;
        const addr = el("p");
        addr.append(el("strong", null, c.lines[0]));
        c.lines.slice(1).forEach((line) => addr.append(document.createElement("br"), line));
        const reach = el("p");
        const mail = el("a", null, c.email);
        mail.href = "mailto:" + c.email;
        reach.append("T: " + c.phone, document.createElement("br"), mail);
        panel.append(addr, reach);
    } else if (info.developers) {
        if (!DEVELOPERS.length) {
            panel.appendChild(el("p", "about-empty", "Developer profiles will be posted soon."));
        } else {
            const grid = el("div", "dev-grid");
            DEVELOPERS.forEach((d) => {
                const card = el("div", "dev");
                card.appendChild(buildAvatar({ name: d.name, profile_picture: d.photo }));
                card.appendChild(el("div", "name", d.name));
                if (d.role) card.appendChild(el("div", "role", d.role));
                grid.appendChild(card);
            });
            panel.appendChild(grid);
        }
    } else if (info.paragraphs.length) {
        info.paragraphs.forEach((t) => panel.appendChild(el("p", null, t)));
    } else {
        panel.appendChild(el("p", "about-empty", "This information will be posted soon."));
    }
}

function openInfo(group, key) {
    closeHeaderMenus();
    const g = INFO_GROUPS[group];
    $("aboutTitle").textContent = g.title;
    const tabs = $("aboutTabs");
    tabs.replaceChildren();
    g.keys.forEach((k) => {
        const b = el("button", "about-tab", LIBRARY_INFO[k].label);
        b.type = "button";
        b.dataset.key = k;
        b.setAttribute("role", "tab");
        b.addEventListener("click", () => showInfoTab(k));
        tabs.appendChild(b);
    });
    showInfoTab(key || g.keys[0]);
    $("aboutOverlay").hidden = false;
    $("aboutClose").focus();
}

function openAbout() { openInfo("about"); }
function closeAbout() { $("aboutOverlay").hidden = true; }
$("aboutClose").addEventListener("click", closeAbout);
$("aboutOverlay").addEventListener("click", (e) => { if (e.target === $("aboutOverlay")) closeAbout(); });
document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("aboutOverlay").hidden) { closeAbout(); return; }
    if (anyHeaderMenuOpen()) closeHeaderMenus(); // Esc closes an open menu
});

/* Header slims down once the page is scrolled; footer links */
const FOOTER_PAGES = {
    "Library Catalog": "library_catalog.html",
    "My Borrowings": "library_barrowings.html",
    "Fines & Payments": "library_payment.html",
    "Account Settings": ACCOUNT_SETTINGS_PAGE,
};
const ICON_PATHS = {
    pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>',
    arrowUp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
};
function iconSvg(name) {
    return `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ""}</svg>`;
}
function hydrateChrome() {
    document.querySelectorAll("a[data-page]").forEach((a) => {
        a.addEventListener("click", (e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
            e.preventDefault();
            goTo(a.dataset.page);
        });
    });
    document.querySelectorAll("[data-icon]").forEach((e) => { e.innerHTML = iconSvg(e.dataset.icon); });
    document.querySelectorAll("[data-go]").forEach((e) => {
        e.addEventListener("click", () => goTo(FOOTER_PAGES[e.dataset.go]));
    });

    const syncHeader = () => $("app").classList.toggle("scrolled", $("stage").scrollTop > 10);
    $("stage").addEventListener("scroll", syncHeader, { passive: true });
    syncHeader();

    $("footerYear").textContent = new Date().getFullYear();
    document.querySelectorAll("[data-info]").forEach((e) => {
        e.addEventListener("click", () => {
            const [group, key] = e.dataset.info.split(":");
            openInfo(group, key);
        });
    });
    $("backToTop").addEventListener("click", () => $("stage").scrollTo({ top: 0, behavior: "smooth" }));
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
    return { stamp, text: lines.join("\r\n"), now, recs };
}

/* PDF version of the receipt (letter size). The layout and wording live in receipt_pdf.js (RECEIPT_TEMPLATE). */
async function buildReceiptPdf(receipt) {
    return ReceiptPDF.build({
        ref: `RR-${receipt.stamp}`,
        student: { name: ($("pdName").textContent || "").trim(), email: loggedInEmail },
        issued: receipt.now,
        books: receipt.recs.map((r) => ({
            title: titleOf(r),
            code: r.book_code,
            borrowed: fmtDate(r.borrowed_on),
            due: fmtDate(r.due_date),
        })),
    });
}

function downloadText(filename, text) {
    downloadBlob(filename, new Blob([text], { type: "text/plain;charset=utf-8" }));
}
function downloadBlob(filename, blob) {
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
        try {
            downloadBlob(`return-receipt-${receipt.stamp}.pdf`, await buildReceiptPdf(receipt));
        } catch (_) {
            downloadText(`return-receipt-${receipt.stamp}.txt`, receipt.text); // fall back to the plain-text receipt
        }
        queue = [];
        await load();
        renderQueue();
        await messagebox.showinfo("Return Requested", "Your receipt has been downloaded. Please bring it with your book(s) to the librarian's desk.", "");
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
hydrateChrome();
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