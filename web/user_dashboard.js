/* ===== Configuration ===== */
const BACKGROUND_IMAGES = [
    "images/login1pic.png",
    "images/outside.png",
    "images/outside3.png",
    "images/outside2.png",
    "images/forest.png",
];

/* The browser cannot read SQLite (student_db). Until you have a server, DEMO_MODE uses the
   fake data below. Set DEMO_MODE = false and point API_URL at your backend. */
const DEMO_MODE = false;
const API_URL = "/api";
const LOGIN_PAGE = "login.html";

/* Library Catalog data. The dashboard reuses the same book data the Library Catalog page reads.
   It looks for a book list in LibraryDB (librarydb.js) first, then in the backend. If your catalog page
   uses a different function or endpoint, set one of these two and nothing else needs to change:
     CATALOG_LOADER   - a function returning the books (or a Promise of them), e.g. () => LibraryDB.listBooks()
     CATALOG_ENDPOINT - a backend path that returns the books, e.g. "/books/list"                       */
const CATALOG_LOADER = null;
const CATALOG_ENDPOINT = null;
const CATALOG_ENDPOINT_GUESSES = ["/books", "/catalog", "/catalog/books", "/books/list"];
const LIBRARYDB_BOOK_GETTERS = ["getBooks", "getAllBooks", "listBooks", "getCatalog", "books", "catalog"];

const MODULES = [
    { text: "Library Catalog", image_file: "healtheworld.png", desc: "Browse our collection and borrow new books.", page: "library_catalog.html" },
    { text: "My Borrowings", nav: "My Borrowing", image_file: "bookborrow1.png", desc: "Return normal books, and view your current/past borrowings.", page: "library_barrowings.html" },
    { text: "Fines & Payments", nav: "Fines & Payment", image_file: "fine.png", desc: "Pay penalties for overdue/damaged books. (Return overdue books here!)", page: "library_payment.html" },
    { text: "Account Settings", nav: "Account Settings", navHidden: true, image_file: "usermanagement.png", desc: "Update your profile picture and change your password.", page: "account_setting.html" },
];

const FG_COLOR = [16, 49, 43];

/* ===== Demo data ===== */
function isoDate(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const DEMO_STUDENTS = {
    "student@example.com": {
        name: "Juan Dela Cruz",
        profile_picture: null,
        fines: 50,
        borrowings: [
            { due_date: isoDate(1), status: "borrowed" },
            { due_date: isoDate(9), status: "borrowed" },
            { due_date: isoDate(-20), status: "returned" },
        ],
    },
};

/* ===== Helpers ===== */
const $ = (id) => document.getElementById(id);
let isLaunching = false;

async function post(path, body) {
    const res = await fetch(API_URL + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (res.status === 401) { window.location.replace(LOGIN_PAGE); throw new Error("Please sign in again."); }
    return res.json();
}

/* ===== Backend calls (student_db equivalents) ===== */
const api = {
    // -> { name, profile_picture }
    async getUserInfo(email) {
        if (!DEMO_MODE) return post("/student/info", { email });
        const u = DEMO_STUDENTS[email.toLowerCase()];
        return u ? { name: u.name, profile_picture: u.profile_picture } : { name: "Student", profile_picture: null };
    },
    // -> { borrowings: [{ due_date: "YYYY-MM-DD", status }] }
    async getBorrowings(email) {
        if (!DEMO_MODE) return post("/student/borrowings", { email });
        const u = DEMO_STUDENTS[email.toLowerCase()];
        // Seeded demo loans + books borrowed through the Library Catalog page
        return { borrowings: [...(u ? u.borrowings : []), ...LibraryDB.getBorrowings(email)] };
    },
    // -> { total }
    async getFines(email) {
        if (!DEMO_MODE) return post("/student/fines", { email });
        const u = DEMO_STUDENTS[email.toLowerCase()];
        return { total: LibraryDB.getFinesTotal(email) };
    },
};

/* ===== Alert dialog (sweetalert replacement) ===== */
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

/* ===== Session ===== */
let loggedInEmail = "";
try { loggedInEmail = sessionStorage.getItem("session_user") || ""; } catch (_) { }
if (!loggedInEmail) {
    if (DEMO_MODE) loggedInEmail = "student@example.com";
    else window.location.replace(LOGIN_PAGE);
}

/* ===== Fade in / out ===== */
function fadeOutThen(cb) {
    $("app").classList.add("hidden");
    setTimeout(cb, 400);
}

/* ===== Exit, sign out ===== */
function exitProgram() { window.close(); } // Only works if the tab was opened by a script
document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("aboutOverlay").hidden) { closeAbout(); return; }
    if (anyHeaderMenuOpen()) { closeHeaderMenus(); return; } // Esc closes an open menu first
    exitProgram();
});

$("signoutBtn").addEventListener("click", async () => {
    if (!DEMO_MODE) { try { await post("/logout", {}); } catch (_) { } } // end the server session
    fadeOutThen(() => {
        try { sessionStorage.removeItem("session_user"); } catch (_) { }
        window.location.href = LOGIN_PAGE;
    });
});

/* ===== Profile control ===== */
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
    const el = document.createElement("div");
    el.className = "avatar initials";
    el.textContent = (name || "User").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "U";
    return el;
}
$("accountSettingsBtn").addEventListener("click", () => onBoxClick("Account Settings"));

/* ===== Header menus (account dropdown + mobile nav panel) ===== */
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

/* ===== Module launcher ===== */
function onBoxClick(moduleName) {
    if (isLaunching) return;
    const mod = MODULES.find((m) => m.text === moduleName);
    if (!mod) return;
    isLaunching = true;
    fadeOutThen(() => { window.location.href = mod.page; });
}
// Coming back with the browser's Back button: reset the fade and the launch guard
window.addEventListener("pageshow", (e) => {
    if (e.persisted) { isLaunching = false; $("app").classList.remove("hidden"); }
});

/* ===== Icon processing (same algorithm as process_icon / fallback_icon) ===== */
const ICON_SIZE = 52;

function processIcon(img, fg = FG_COLOR) {
    const scale = Math.max(2, Math.ceil(window.devicePixelRatio || 1));
    const W = ICON_SIZE * scale;
    const src = document.createElement("canvas");
    src.width = src.height = W;
    const sctx = src.getContext("2d", { willReadFrequently: true });
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(img, 0, 0, W, W);

    let data;
    try { data = sctx.getImageData(0, 0, W, W).data; }
    catch (_) { return "raw"; } // file:// pages can't read pixels; show the icon untinted

    const px = (x, y) => (y * W + x) * 4;
    let minAlpha = 255;
    for (let y = 0; y < W; y += 4) for (let x = 0; x < W; x += 4) minAlpha = Math.min(minAlpha, data[px(x, y) + 3]);
    const hasRealAlpha = minAlpha < 250;

    const out = sctx.createImageData(W, W);
    const o = out.data;
    let fgCount = 0;

    if (hasRealAlpha) {
        for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
            const i = px(x, y), a = data[i + 3];
            if (a > 10) fgCount++;
            o[i] = fg[0]; o[i + 1] = fg[1]; o[i + 2] = fg[2]; o[i + 3] = a;
        }
    } else {
        const corners = [px(0, 0), px(W - 1, 0), px(0, W - 1), px(W - 1, W - 1)];
        const bgR = corners.reduce((s, i) => s + data[i], 0) / 4;
        const bgG = corners.reduce((s, i) => s + data[i + 1], 0) / 4;
        const bgB = corners.reduce((s, i) => s + data[i + 2], 0) / 4;
        const tolerance = 60;
        for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
            const i = px(x, y);
            const dist = Math.sqrt((data[i] - bgR) ** 2 + (data[i + 1] - bgG) ** 2 + (data[i + 2] - bgB) ** 2);
            if (dist <= tolerance) {
                o[i + 3] = 0;
            } else {
                const edgeAlpha = Math.min(255, Math.floor(((dist - tolerance) / 30) * 255));
                if (edgeAlpha > 10) fgCount++;
                o[i] = fg[0]; o[i + 1] = fg[1]; o[i + 2] = fg[2]; o[i + 3] = edgeAlpha;
            }
        }
    }
    if (fgCount / (W * W) > 0.65) return null;

    const dst = document.createElement("canvas");
    dst.width = dst.height = W;
    dst.getContext("2d").putImageData(out, 0, 0);
    return dst;
}

function fallbackIcon(label, fg = FG_COLOR) {
    const scale = Math.max(2, Math.ceil(window.devicePixelRatio || 1));
    const W = ICON_SIZE * scale;
    const c = document.createElement("canvas");
    c.width = c.height = W;
    const ctx = c.getContext("2d");
    const color = `rgb(${fg[0]},${fg[1]},${fg[2]})`;
    const pad = Math.floor(ICON_SIZE * 0.12) * scale;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.ellipse(W / 2, W / 2, W / 2 - pad, W / 2 - pad, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = `bold ${14 * scale}px "Segoe UI", system-ui, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((label.trim() || "?")[0].toUpperCase(), W / 2, W / 2 + scale);
    return c;
}

function buildIcon(container, config) {
    const img = new Image();
    img.onload = () => {
        const result = processIcon(img);
        if (result === "raw") { img.style.width = img.style.height = ICON_SIZE + "px"; container.appendChild(img); }
        else container.appendChild(result || fallbackIcon(config.text));
    };
    img.onerror = () => container.appendChild(fallbackIcon(config.text));
    img.src = "images/" + config.image_file;
}

/* ===== UI rendering ===== */
// Dropdown groups in the header (same items as the footer). `info` = "group:tab" for the About / Services popup.
const NAV_MENUS = [
    {
        label: "Library Services",
        items: [
            { label: "Borrowing Guidelines", info: "services:guidelines" },
            { label: "Return Policies", info: "services:returns" },
            { label: "Contact Support", href: "mailto:library@dlsau.edu.ph" },
        ],
    },
    {
        label: "About",
        items: [
            { label: "Vision & Mission", info: "about:vision" },
            { label: "Service Hours", info: "about:hours" },
            { label: "Contact Us", info: "about:contact" },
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

/* ===== Library Catalog data ===== */
function firstArray(data) {
    if (Array.isArray(data)) return data;
    if (data && typeof data === "object") for (const v of Object.values(data)) if (Array.isArray(v)) return v;
    return null;
}

function normalizeBook(raw, i) {
    const r = raw || {};
    const pick = (...keys) => {
        for (const k of keys) if (r[k] != null && String(r[k]).trim() !== "") return String(r[k]).trim();
        return "";
    };
    return {
        id: pick("id", "book_id", "bookId", "isbn", "ISBN") || String(i),
        title: pick("title", "book_title", "bookTitle", "name"),
        author: pick("author", "authors", "author_name", "writer"),
        category: pick("category", "genre", "subject", "type", "format"),
        isbn: pick("isbn", "ISBN"),
        cover: pick("cover", "cover_url", "cover_image", "coverImage", "image", "image_url", "img", "thumbnail", "photo"),
    };
}

function coverUrl(c) {
    if (!c) return "";
    if (c.includes("/") || /^(https?:|data:|blob:)/i.test(c)) return c;
    return "images/" + c;
}

// Same POST style as the other backend calls, but a wrong guess must never bounce the user to the login page
async function postQuiet(path, body) {
    const res = await fetch(API_URL + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
}

const catalog = {
    // -> [{ id, title, author, category, isbn, cover }]
    async getBooks() {
        const attempts = [];
        if (CATALOG_LOADER) attempts.push(() => CATALOG_LOADER());
        if (typeof LibraryDB !== "undefined") {
            LIBRARYDB_BOOK_GETTERS.forEach((name) => {
                if (name in LibraryDB) attempts.push(() => (typeof LibraryDB[name] === "function" ? LibraryDB[name]() : LibraryDB[name]));
            });
        }
        if (!DEMO_MODE || CATALOG_ENDPOINT) {
            (CATALOG_ENDPOINT ? [CATALOG_ENDPOINT] : CATALOG_ENDPOINT_GUESSES)
                .forEach((path) => attempts.push(() => postQuiet(path, { email: loggedInEmail })));
        }
        for (const attempt of attempts) {
            try {
                const rows = firstArray(await attempt());
                if (rows && rows.length) return rows.map(normalizeBook).filter((b) => b.title);
            } catch (_) { /* try the next source */ }
        }
        console.warn("Library Catalog: no book source found. Set CATALOG_LOADER or CATALOG_ENDPOINT at the top of user_dashboard.js.");
        return [];
    },
};

/* ===== Dashboard UI ===== */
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

function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text != null) e.textContent = text;
    return e;
}

let allBooks = [];
let activeBorrowings = [];
let activeCategory = "";
let searchQuery = "";

/* Bookmarks: remembered in this browser only, per student */
const savedKey = () => `saved_books:${loggedInEmail}`;
let savedBooks = new Set();
try { savedBooks = new Set(JSON.parse(localStorage.getItem(savedKey()) || "[]")); } catch (_) { }
function toggleSaved(id) {
    if (savedBooks.has(id)) savedBooks.delete(id); else savedBooks.add(id);
    try { localStorage.setItem(savedKey(), JSON.stringify([...savedBooks])); } catch (_) { }
    return savedBooks.has(id);
}

const COVER_COLORS = ["#0B6B3A", "#10312B", "#1B5349", "#2F7F68", "#14532D"];
function coverEl(src, title) {
    const wrap = el("div", "cover");
    const fallback = () => {
        wrap.className = "cover fallback";
        wrap.style.setProperty("--cv", COVER_COLORS[[...title].reduce((n, ch) => n + ch.charCodeAt(0), 0) % COVER_COLORS.length]);
        wrap.replaceChildren(document.createTextNode(title));
    };
    const url = coverUrl(src);
    if (!url) { fallback(); return wrap; }
    const img = new Image();
    img.alt = "";
    img.loading = "lazy";
    img.onerror = fallback;
    img.src = url;
    wrap.appendChild(img);
    return wrap;
}

function topCategories(n = 4) {
    const counts = new Map();
    allBooks.forEach((b) => { if (b.category) counts.set(b.category, (counts.get(b.category) || 0) + 1); });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([c]) => c);
}

function renderChips() {
    const host = $("chips");
    host.replaceChildren();
    const cats = topCategories();
    host.hidden = cats.length === 0;
    ["", ...cats].forEach((cat) => {
        const chip = el("button", "chip" + (cat === activeCategory ? " active" : ""), cat || "All");
        chip.type = "button";
        chip.title = cat || "All";
        chip.setAttribute("aria-pressed", String(cat === activeCategory));
        chip.addEventListener("click", () => { activeCategory = cat; renderChips(); renderRecommended(); });
        host.appendChild(chip);
    });
}

function filteredBooks() {
    const q = searchQuery.trim().toLowerCase();
    return allBooks.filter((b) =>
        (!activeCategory || b.category === activeCategory) &&
        (!q || [b.title, b.author, b.isbn, b.category].some((v) => v.toLowerCase().includes(q))));
}

function buildBookCard(book) {
    const card = el("article", "book");

    const main = el("button", "book-main");
    main.type = "button";
    main.addEventListener("click", () => onBoxClick("Library Catalog"));
    main.append(coverEl(book.cover, book.title), el("div", "b-title", book.title));
    if (book.author) main.appendChild(el("div", "b-author", book.author));
    card.appendChild(main);

    const foot = el("div", "book-foot");
    if (book.category) foot.appendChild(el("span", "tag", book.category));
    const bm = el("button", "bm" + (savedBooks.has(book.id) ? " saved" : ""));
    bm.type = "button";
    bm.innerHTML = iconSvg("bookmark");
    bm.setAttribute("aria-label", "Save " + book.title);
    bm.setAttribute("aria-pressed", String(savedBooks.has(book.id)));
    bm.addEventListener("click", () => {
        const on = toggleSaved(book.id);
        bm.classList.toggle("saved", on);
        bm.setAttribute("aria-pressed", String(on));
    });
    foot.appendChild(bm);
    card.appendChild(foot);
    return card;
}

function renderRecommended() {
    const filtering = Boolean(searchQuery.trim() || activeCategory);
    const books = filteredBooks();
    $("recTitle").textContent = filtering ? "Search Results" : "Recommended for You";
    $("recSub").textContent = filtering
        ? `${books.length} book${books.length === 1 ? "" : "s"} found`
        : "Popular titles, new arrivals, and more from our collection.";

    const track = $("recTrack");
    track.replaceChildren();
    track.scrollLeft = 0;
    if (!allBooks.length) {
        track.appendChild(el("div", "empty", "The catalog isn't available right now. Open the Library Catalog to browse books."));
    } else if (!books.length) {
        track.appendChild(el("div", "empty", "No books match your search."));
    } else {
        books.slice(0, filtering ? 40 : 12).forEach((b) => track.appendChild(buildBookCard(b)));
    }
    requestAnimationFrame(updateRecArrows);
}

function updateRecArrows() {
    const t = $("recTrack");
    const overflow = t.scrollWidth > t.clientWidth + 4;
    $("recPrev").hidden = !overflow || t.scrollLeft <= 4;
    $("recNext").hidden = !overflow || t.scrollLeft + t.clientWidth >= t.scrollWidth - 4;
}

function formatDate(d) {
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function renderBorrowedList() {
    const host = $("borrowedList");
    host.replaceChildren();
    const time = (d) => (d ? d.getTime() : Number.MAX_SAFE_INTEGER);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const rows = activeBorrowings
        .map((b) => ({ b, due: parseLocalDate(b.due_date) }))
        .sort((x, y) => time(x.due) - time(y.due))
        .slice(0, 3);

    if (!rows.length) { host.appendChild(el("div", "empty", "You have no borrowed books right now.")); return; }

    rows.forEach(({ b, due }) => {
        const own = normalizeBook(b.book || b);
        const bookId = b.book_id ?? b.bookId;
        const found = bookId != null ? allBooks.find((x) => String(x.id) === String(bookId)) : null;
        const title = own.title || (found && found.title) || "Borrowed book";
        const author = own.author || (found && found.author) || "";
        const cover = own.cover || (found && found.cover) || "";

        const late = due && due < today;
        const pill = el("span", "pill" + (late ? " late" : b.status === "return_requested" ? " warn" : ""),
            late ? "Overdue" : b.status === "return_requested" ? "Return Requested" : "Borrowed");

        const info = el("div", "b-info");
        info.appendChild(el("div", "t", title));
        if (author) info.appendChild(el("div", "a", author));
        if (due) info.appendChild(el("div", "d", "Due: " + formatDate(due)));

        const row = el("button", "b-row");
        row.type = "button";
        row.addEventListener("click", () => onBoxClick("My Borrowings"));
        row.append(coverEl(cover, title), info, pill);
        const chev = el("span", "chev-r");
        chev.innerHTML = iconSvg("chevR");
        row.appendChild(chev);
        host.appendChild(row);
    });
}

/* ===== Rotating library quote ===== */
const QUOTE_INTERVAL_MS = 7000;
const QUOTES = [
    { text: "The more that you read, the more things you will know.", more: "The more that you learn, the more places you'll go.", by: "Dr. Seuss" },
    { text: "A reader lives a thousand lives before he dies.", by: "George R.R. Martin" },
    { text: "Reading is to the mind what exercise is to the body.", by: "Joseph Addison" },
    { text: "Books are a uniquely portable magic.", by: "Stephen King" },
    { text: "Reading gives us someplace to go when we have to stay where we are.", by: "Mason Cooley" },
];
let quoteIndex = 0;
let quoteTimer = null;

function paintQuote() {
    const q = QUOTES[quoteIndex];
    $("qpText").textContent = q.text;
    $("qpMore").textContent = q.more || "";
    $("qpMore").hidden = !q.more;
    $("qpBy").textContent = "— " + q.by;
}

function nextQuote() {
    const box = $("qpBox");
    box.classList.add("fading");
    setTimeout(() => {
        quoteIndex = (quoteIndex + 1) % QUOTES.length;
        paintQuote();
        box.classList.remove("fading");
    }, 350);
}

function startQuotes() {
    paintQuote();
    const panel = document.querySelector(".quote-panel");
    const run = () => { clearInterval(quoteTimer); quoteTimer = setInterval(nextQuote, QUOTE_INTERVAL_MS); };
    panel.addEventListener("mouseenter", () => clearInterval(quoteTimer)); // pause while the mouse is over the quote
    panel.addEventListener("mouseleave", run);
    run();
}

function hydrateStatic() {
    document.querySelectorAll("[data-icon]").forEach((e) => { e.innerHTML = iconSvg(e.dataset.icon); });
    document.querySelectorAll("[data-module-icon]").forEach((e) => {
        const mod = MODULES.find((m) => m.text === e.dataset.moduleIcon);
        if (mod) buildIcon(e, mod);
    });
    document.querySelectorAll("[data-go]").forEach((e) => {
        e.addEventListener("click", () => onBoxClick(e.dataset.go));
        const mod = MODULES.find((m) => m.text === e.dataset.go);
        if (mod && e.classList.contains("qa")) e.title = mod.desc;
    });

    // Header slims down once the page is scrolled
    const syncHeader = () => $("app").classList.toggle("scrolled", $("stage").scrollTop > 10);
    $("stage").addEventListener("scroll", syncHeader, { passive: true });
    syncHeader();

    // Footer
    $("footerYear").textContent = new Date().getFullYear();
    document.querySelectorAll("[data-info]").forEach((e) => {
        e.addEventListener("click", () => {
            const [group, key] = e.dataset.info.split(":");
            openInfo(group, key);
        });
    });
    $("backToTop").addEventListener("click", () => $("stage").scrollTo({ top: 0, behavior: "smooth" }));

    $("searchInput").addEventListener("input", (e) => { searchQuery = e.target.value; renderRecommended(); });
    $("searchForm").addEventListener("submit", (e) => {
        e.preventDefault();
        searchQuery = $("searchInput").value;
        renderRecommended();
        document.querySelector(".recommended").scrollIntoView({ block: "nearest", behavior: "smooth" });
    });

    const track = $("recTrack");
    $("recPrev").addEventListener("click", () => track.scrollBy({ left: -track.clientWidth * 0.8 }));
    $("recNext").addEventListener("click", () => track.scrollBy({ left: track.clientWidth * 0.8 }));
    track.addEventListener("scroll", updateRecArrows, { passive: true });
    window.addEventListener("resize", updateRecArrows);
}

function parseLocalDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3]);
}

async function renderDashboard() {
    const [info, bor, fines, books] = await Promise.all([
        api.getUserInfo(loggedInEmail),
        api.getBorrowings(loggedInEmail),
        api.getFines(loggedInEmail),
        catalog.getBooks().catch(() => []),
    ]);

    renderProfileBubble(info);
    allBooks = books;

    // Greeting
    const hour = new Date().getHours();
    const greeting = hour < 12 ? "Good morning," : hour < 17 ? "Good afternoon," : "Good evening,";
    const nameEl = el("span", "gname", `${info.name}!`);
    $("greeting").replaceChildren(document.createTextNode(greeting), nameEl);

    // Stats
    const active = (bor.borrowings || []).filter((b) => b.status === "borrowed" || b.status === "return_requested");
    activeBorrowings = active;
    let dueSoon = 0, dueTodayOrPast = 0;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    active.forEach((b) => {
        const due = parseLocalDate(b.due_date);
        if (!due) return;
        const diff = Math.round((due - today) / 86400000);
        if (diff <= 2) dueSoon++;
        if (diff <= 0) dueTodayOrPast++;
    });
    const totalFines = fines.total || 0;

    $("statBorrowed").textContent = active.length;
    $("statDue").textContent = dueSoon;
    $("statDue").classList.toggle("red", dueSoon > 0);
    $("statFines").textContent = `₱${totalFines}`;
    $("statFines").classList.toggle("red", totalFines > 0);

    // Due soon banner
    if (dueSoon > 0) {
        const overdue = dueTodayOrPast > 0;
        $("banner").classList.toggle("overdue", overdue);
        $("bannerText").textContent = overdue
            ? `⚠  ${dueTodayOrPast} book(s) overdue — fines may apply!`
            : `⚠  ${dueSoon} book(s) due within 2 days!`;
        $("banner").hidden = false;
        $("bannerClose").onclick = () => { $("banner").hidden = true; };
    }

    // Library Catalog content
    renderChips();
    renderRecommended();
    renderBorrowedList();
}

/* ===== Start ===== */
buildHeaderNav();
hydrateStatic();
startQuotes();
Promise.all([
    renderDashboard().catch((e) => messagebox.showerror("Error", `An error occurred: ${e}`)),
    Promise.race([preloadImage(BACKGROUND_IMAGES[0]), new Promise((r) => setTimeout(r, 3000))]),
]).then(() => {
    setBackground($("bg"), BACKGROUND_IMAGES[0]);
    $("bg").style.opacity = 1;
    bgIndex = 1 % BACKGROUND_IMAGES.length;
    $("app").classList.remove("hidden");
    BACKGROUND_IMAGES.slice(1).forEach(preloadImage);
    if (BACKGROUND_IMAGES.length > 1) setInterval(rotateBackground, 10000);
    updateRecArrows();
});