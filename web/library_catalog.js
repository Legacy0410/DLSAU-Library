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
const BORROWING_GUIDELINES_PAGE = "borrowing_guidelines.html";
const RETURN_POLICIES_PAGE = "return_policies.html";
const CONTACT_PAGE = "contact_support.html";
const VISION_MISSION_PAGE = "vision_mission.html";
const SERVICE_HOURS_PAGE = "service_hours.html";
const CONTACT_US_PAGE = "contact_us.html";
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

/* Pages the header and footer link to (same list as the dashboard) */
const MODULES = [
    { text: "Library Catalog", nav: "Library Catalog", page: "library_catalog.html" },
    { text: "My Borrowings", nav: "My Borrowing", page: BORROWINGS_PAGE },
    { text: "Fines & Payments", nav: "Fines & Payment", page: PAYMENTS_PAGE },
    { text: "Account Settings", nav: "Account Settings", navHidden: true, page: ACCOUNT_PAGE },
];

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

// Header navigation: modules flagged with `nav` live here instead of in the card grid
function buildHeaderNav() {
    const host = $("headerNav");
    // navHidden: moved out of the card grid but not shown in the header bar (Account Settings lives in the profile dropdown)
    MODULES.filter((m) => m.nav && !m.navHidden).forEach((config) => {
        const link = document.createElement("a");
        link.className = "nav-link";
        link.href = config.page;
        link.textContent = config.nav;
        link.addEventListener("click", (e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
            e.preventDefault();
            onBoxClick(config.text);
        });
        host.appendChild(link);
    });

    NAV_MENUS.forEach((group) => host.appendChild(buildNavMenu(group)));
}

function onBoxClick(moduleName) {
    const mod = MODULES.find((m) => m.text === moduleName);
    if (mod) goTo(mod.page);
}

wirePageLink($("brandLink"), DASHBOARD_PAGE);
wirePageLink($("crumbBack"), DASHBOARD_PAGE);
wirePageLink($("accountSettingsBtn"), ACCOUNT_PAGE);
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

/* ===== About dialog ===== */
/* Text shown in the dialog. Add the vision/mission, service hours, guidelines and policies by filling in
   the `paragraphs` lists below (one string per paragraph). Empty lists show "will be posted soon". */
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
    services: { title: "Library Services", keys: ["returns"] },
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

buildHeaderNav();

const ICON_PATHS = {
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    wallet: '<path d="M20 12V8H6a2 2 0 0 1 0-4h12v4"/><path d="M4 6v12a2 2 0 0 0 2 2h14v-4"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>',
    bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    chevL: '<path d="M15 18l-6-6 6-6"/>',
    chevR: '<path d="M9 18l6-6-6-6"/>',
    sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M9 14l2 2 4-4"/>',
    bolt: '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>',
    arrowUp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    bookOpen: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
};
function iconSvg(name) {
    return `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ""}</svg>`;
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
    // the header sits over the top of the page, so stop just below it
    const delta = $("content").getBoundingClientRect().top - panelEl.getBoundingClientRect().top - document.querySelector("header").offsetHeight;
    if (delta < 0) panelEl.scrollTop += delta;
}
// The hero's photo, tint and text react to how far the page is scrolled (CSS reads --p)
panelEl.addEventListener("scroll", () => {
    $("hero").style.setProperty("--p", Math.min(panelEl.scrollTop, 480));
    // Header slims down once the page is scrolled (same as the dashboard)
    $("app").classList.toggle("scrolled", panelEl.scrollTop > 10);
}, { passive: true });

/* ===== Footer (same as the dashboard) ===== */
document.querySelectorAll("[data-icon]").forEach((e) => { e.innerHTML = iconSvg(e.dataset.icon); });
document.querySelectorAll("[data-go]").forEach((e) => e.addEventListener("click", () => onBoxClick(e.dataset.go)));
$("footerYear").textContent = new Date().getFullYear();
document.querySelectorAll("[data-page]").forEach((e) => {
    e.addEventListener("click", (ev) => {
        if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button !== 0) return; // let "open in new tab" work
        ev.preventDefault();
        goTo(e.dataset.page);
    });
});
document.querySelectorAll("[data-info]").forEach((e) => {
    e.addEventListener("click", () => {
        const [group, key] = e.dataset.info.split(":");
        openInfo(group, key);
    });
});
$("backToTop").addEventListener("click", () => panelEl.scrollTo({ top: 0, behavior: "smooth" }));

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