/* ===== Configuration ===== */
/* DEMO_MODE reads and saves fines in this browser (librarydb.js) and does NOT charge anything.
   Set DEMO_MODE = false and point API_URL at your backend, which must talk to a real payment provider. */
const DEMO_MODE = false;
const API_URL = "/api";
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "user_dashboard.html";
const BORROWINGS_PAGE = "library_barrowings.html";
const PAYMENTS_PAGE = "library_payment.html";
const CATALOG_PAGE = "library_catalog.html";
const BORROWING_GUIDELINES_PAGE = "borrowing_guidelines.html";
const CONTACT_PAGE = "contact_support.html";
const VISION_MISSION_PAGE = "vision_mission.html";
const SERVICE_HOURS_PAGE = "service_hours.html";
const CONTACT_US_PAGE = "contact_us.html";
const RETURN_POLICIES_PAGE = "return_policies.html";
const ACCOUNT_PAGE = "account_setting.html";

/* Same background images as the dashboard (shown, blurred, in the top banner) */
const BACKGROUND_IMAGES = [
    "images/login1pic.png",
    "images/outside.png",
    "images/outside3.png",
    "images/outside2.png",
    "images/forest.png",
];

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
    // -> { name, profile_picture }
    async getUserInfo(email) {
        if (!DEMO_MODE) return post("/student/info", { email });
        return { name: "Juan Dela Cruz", profile_picture: null };
    },
    // -> { fines: [...], accruing: [...], payments: [...] }
    async getOverview(email) {
        if (!DEMO_MODE) return post("/student/fines/overview", { email });
        return {
            fines: LibraryDB.getFines(email),
            accruing: LibraryDB.getAccruing(email),
            payments: LibraryDB.getPayments(email),
        };
    },
    // -> { borrowings: [{ id, book_code, book_title, borrowed_on, due_date, status, accrued_fine }] }
    async getBorrowings(email) {
        if (!DEMO_MODE) return post("/student/borrowings", { email });
        return { borrowings: [] };
    },
    // -> { success } or { success: false, msg }. The return only becomes final once a librarian confirms it.
    async requestReturn(email, bookCodes) {
        if (!DEMO_MODE) return post("/student/request-return", { email, book_codes: bookCodes });
        return { success: false, msg: "Returning books is not available in demo mode." };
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

function askConfirm(title, text, yesLabel = "Confirm") {
    return new Promise((resolve) => {
        $("confirmTitle").textContent = title;
        $("confirmText").textContent = text;
        $("confirmYes").textContent = yesLabel;
        $("confirmOverlay").hidden = false;
        $("confirmYes").focus();
        const done = (v) => { $("confirmOverlay").hidden = true; resolve(v); };
        $("confirmYes").onclick = () => done(true);
        $("confirmNo").onclick = () => done(false);
    });
}
document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("confirmOverlay").hidden) $("confirmNo").click();
    else if (!$("aboutOverlay").hidden) closeAbout();
    else if (anyHeaderMenuOpen()) closeHeaderMenus();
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
            { label: "Meet the Developers", page: "developers.html" },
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
    [
        ["Library Catalog", CATALOG_PAGE],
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

    NAV_MENUS.forEach((group) => host.appendChild(buildNavMenu(group)));
}
wirePageLink($("brandLink"), DASHBOARD_PAGE);
wirePageLink($("backBtn"), DASHBOARD_PAGE);
document.querySelectorAll("a[data-page]").forEach((a) => wirePageLink(a, a.dataset.page));
wirePageLink($("accountSettingsBtn"), ACCOUNT_PAGE);

$("signoutBtn").addEventListener("click", async () => {
    if (!DEMO_MODE) { try { await post("/logout", {}); } catch (_) { } } // end the server session
    fadeOutThen(() => {
        try { sessionStorage.removeItem("session_user"); } catch (_) { }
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

/* Header slims down once the page is scrolled; footer links */
const FOOTER_PAGES = {
    "Library Catalog": "library_catalog.html",
    "My Borrowings": BORROWINGS_PAGE,
    "Fines & Payments": PAYMENTS_PAGE,
    "Account Settings": ACCOUNT_PAGE,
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
    document.querySelectorAll("[data-icon]").forEach((e) => { e.innerHTML = iconSvg(e.dataset.icon); });
    document.querySelectorAll("[data-go]").forEach((e) => {
        e.addEventListener("click", () => goTo(FOOTER_PAGES[e.dataset.go]));
    });

    const syncHeader = () => $("app").classList.toggle("scrolled", window.scrollY > 10);
    window.addEventListener("scroll", syncHeader, { passive: true });
    syncHeader();

    $("footerYear").textContent = new Date().getFullYear();
    document.querySelectorAll("[data-info]").forEach((e) => {
        e.addEventListener("click", () => {
            const [group, key] = e.dataset.info.split(":");
            openInfo(group, key);
        });
    });
    $("backToTop").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
}

/* ===== Formatting ===== */
const peso = (n) => `₱${Number(n).toLocaleString("en-US")}`;
function formatDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return "—";
    return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

/* ===== State + rendering ===== */
let data = { fines: [], accruing: [], payments: [] };
let borrowings = [];
let finePerDay = 5;
let tab = "outstanding";
let selectedCode = ""; // the book picked in the "Return a Book" tab

const unpaid = () => data.fines.filter((f) => f.status === "unpaid");
const heldBooks = () => borrowings.filter((b) => b.status === "borrowed" || b.status === "return_requested");

function renderSummary() {
    const payable = unpaid().reduce((t, f) => t + f.amount, 0);
    const growing = data.accruing.reduce((t, a) => t + a.amount, 0);
    const total = payable + growing;
    const paid = data.payments.reduce((t, p) => t + p.total, 0);

    $("balAmount").textContent = peso(total);
    $("balanceCard").classList.toggle("owing", total > 0);

    let note;
    if (total === 0) note = "You're all caught up. Nothing to pay right now.";
    else if (growing > 0) note = (payable > 0 ? `${peso(payable)} is ready to be paid at the library. ` : "") +
        `${peso(growing)} is not final yet: it is still growing, or waiting for the librarian to verify your return.`;
    else note = `${unpaid().length} unpaid fine${unpaid().length === 1 ? "" : "s"}. Please pay in person at the University Library.`;
    $("balNote").textContent = note;

    $("statOverdue").textContent = data.accruing.length;
    $("statOverdueNote").textContent = data.accruing.length > 0 ? "Return them to stop the fine." : "You're all caught up!";
    $("statPaid").textContent = peso(paid);
}

function emptyState(big, small) {
    const d = el("div", "empty");
    d.appendChild(el("div", "big", big));
    d.appendChild(el("div", "small", small));
    return d;
}

function renderList() {
    $("tabOut").classList.toggle("active", tab === "outstanding");
    $("tabRet").classList.toggle("active", tab === "return");
    $("tabHist").classList.toggle("active", tab === "history");
    const host = $("list");
    host.textContent = "";

    if (tab === "outstanding") {
        const growing = data.accruing;
        const fines = unpaid().sort((a, b) => b.created_on.localeCompare(a.created_on));
        if (!growing.length && !fines.length) {
            host.appendChild(emptyState("No outstanding fines!", "You're all clear. Keep reading and make the most out of your library journey!"));
            return;
        }
        growing.forEach((a) => host.appendChild(accruingCard(a)));
        fines.forEach((f) => host.appendChild(fineCard(f)));
    } else if (tab === "return") {
        renderReturnTab(host);
    } else {
        if (!data.payments.length) {
            host.appendChild(emptyState("No payments yet", "Your payment history will show up here."));
            return;
        }
        data.payments.forEach((p) => host.appendChild(paymentCard(p)));
    }
}

function baseCard(iconText, iconCls, title, reason, meta) {
    const card = el("div", "item");
    card.appendChild(el("div", "ico " + iconCls, iconText));
    const info = el("div", "info");
    info.appendChild(el("div", "title", title));
    info.appendChild(el("div", "reason", reason));
    if (meta) info.appendChild(el("div", "meta", meta));
    card.appendChild(info);
    return card;
}

function button(text, cls, onClick) {
    const b = el("button", "btn " + cls, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
}

// A book the student still has that carries a fine. Its amount is not final until the librarian verifies the return.
function accruingCard(a) {
    const waiting = a.status === "return_requested";
    const card = baseCard(waiting ? "⏳" : "⏰", waiting ? "blue" : "red", a.book_title,
        waiting
            ? `Return requested · overdue by ${a.days_late} day${a.days_late === 1 ? "" : "s"} · the final fine is confirmed once the librarian verifies the return`
            : `Overdue by ${a.days_late} day${a.days_late === 1 ? "" : "s"} · ${peso(finePerDay)} per day, still growing`,
        `Due ${formatDate(a.due_date)} · ${a.book_code}`);
    const right = el("div", "right");
    right.appendChild(el("span", waiting ? "badge pending" : "badge unpaid", waiting ? "Pending Verification" : "Unpaid"));
    right.appendChild(el("div", waiting ? "amount" : "amount red", peso(a.amount)));
    if (!waiting) right.appendChild(button("Return Book", "dark", () => { tab = "return"; selectedCode = a.book_code; renderList(); $("panel").scrollIntoView({ behavior: "smooth", block: "start" }); }));
    card.appendChild(right);
    return card;
}

// A confirmed fine: it is paid in person at the library, so there is no pay button
function fineCard(f) {
    const damaged = f.kind === "damaged";
    const card = baseCard(damaged ? "🛠️" : "📚", "amber", f.book_title, f.reason, `Issued ${formatDate(f.created_on)} · ${f.book_code}`);
    const right = el("div", "right");
    right.appendChild(el("span", "badge unpaid", "Unpaid"));
    right.appendChild(el("div", "amount", peso(f.amount)));
    right.appendChild(el("div", "pay-hint", "Pay in person at the library"));
    card.appendChild(right);
    return card;
}

function paymentCard(p) {
    const n = p.items.length;
    const first = p.items[0].book_title;
    const card = baseCard("🧾", "", n === 1 ? first : `${first} + ${n - 1} more`,
        `${p.method} · ${formatDate(p.paid_on)}`, `Reference ${p.ref}`);
    const right = el("div", "right");
    right.appendChild(el("span", "badge paid", "Paid"));
    right.appendChild(el("div", "amount", peso(p.total)));
    right.appendChild(button("Receipt", "ghost", () => downloadReceipt(p)));
    card.appendChild(right);
    return card;
}

/* ===== Return a Book ===== */
function bookStatus(b) {
    if (b.status === "return_requested") return { text: "Pending Verification", cls: "pending" };
    const late = b.accrued_fine > 0;
    return late ? { text: "Overdue", cls: "over" } : { text: "Borrowed", cls: "ok" };
}

function renderReturnTab(host) {
    const books = heldBooks();
    if (!books.length) {
        host.appendChild(emptyState("No borrowed books", "Books you borrow will be listed here so you can return them."));
        return;
    }
    if (!books.some((b) => b.book_code === selectedCode && b.status === "borrowed")) selectedCode = "";

    const wrap = el("div", "ret-wrap");
    const table = el("table", "ret-table");
    const head = el("thead");
    const hr = el("tr");
    ["", "Book title", "Borrowed on", "Due date", "Current fine", "Status"].forEach((t) => hr.appendChild(el("th", "", t)));
    head.appendChild(hr);
    table.appendChild(head);

    const bodyEl = el("tbody");
    books.forEach((b) => {
        const locked = b.status !== "borrowed";
        const tr = el("tr", (locked ? "locked " : "") + (b.book_code === selectedCode ? "sel" : ""));
        const pick = el("td");
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "retBook";
        radio.value = b.book_code;
        radio.checked = b.book_code === selectedCode;
        radio.disabled = locked;
        radio.setAttribute("aria-label", `Select ${b.book_title}`);
        pick.appendChild(radio);
        tr.appendChild(pick);
        tr.appendChild(el("td", "t", b.book_title));
        tr.appendChild(el("td", "", formatDate(b.borrowed_on)));
        tr.appendChild(el("td", "", formatDate(b.due_date)));
        tr.appendChild(el("td", "", peso(b.accrued_fine)));
        const st = bookStatus(b);
        const sc = el("td");
        sc.appendChild(el("span", "badge " + st.cls, st.text));
        tr.appendChild(sc);
        if (!locked) tr.addEventListener("click", () => { selectedCode = b.book_code; renderList(); });
        bodyEl.appendChild(tr);
    });
    table.appendChild(bodyEl);
    wrap.appendChild(table);
    host.appendChild(wrap);

    const picked = books.find((b) => b.book_code === selectedCode);
    const bar = el("div", "ret-bar");
    bar.appendChild(el("div", "ret-sel", picked
        ? `Selected: "${picked.book_title}" · current fine ${peso(picked.accrued_fine)}`
        : "Select the book you want to return."));
    const submit = button("Submit Return Request", "dark", submitReturn);
    submit.disabled = !picked;
    bar.appendChild(submit);
    host.appendChild(bar);

    host.appendChild(el("p", "ret-help",
        `A librarian must verify the returned book at the library before the return is final. Once it is confirmed, your final fine is calculated from the library's overdue policy (${peso(finePerDay)} per day late) and you pay it in person at the library.`));
}

let busy = false;
async function submitReturn() {
    if (busy) return;
    const b = borrowings.find((x) => x.book_code === selectedCode && x.status === "borrowed");
    if (!b) return;
    const fineText = b.accrued_fine > 0 ? ` Its current fine is ${peso(b.accrued_fine)}; the final fine is confirmed by the librarian.` : "";
    const yes = await askConfirm("Submit return request?",
        `Request to return "${b.book_title}".${fineText} The return is final only after a librarian verifies it at the library.`, "Submit Request");
    if (!yes) return;
    busy = true;
    try {
        const r = await api.requestReturn(loggedInEmail, [b.book_code]);
        if (r.success) {
            selectedCode = "";
            await load();
            await messagebox.showinfo("Return Request Sent", `"${b.book_title}" is now Pending Verification. Please bring the book to the library so the librarian can confirm your return.`);
        } else {
            await messagebox.showwarning("Cannot Return", r.msg || "This book could not be returned.");
        }
    } catch (e) {
        await messagebox.showerror("Error", `An error occurred: ${e}`);
    } finally {
        busy = false;
    }
}

/* ===== Receipt ===== */
function downloadReceipt(p) {
    const lines = [
        "ALIW LIBRARY SYSTEM",
        "Payment Receipt",
        "=".repeat(48),
        `Reference : ${p.ref}`,
        `Student   : ${loggedInEmail}`,
        `Date      : ${formatDate(p.paid_on)}`,
        `Method    : ${p.method}`,
        "-".repeat(48),
    ];
    p.items.forEach((it, i) => {
        lines.push(`${i + 1}. ${it.book_title}`);
        lines.push(`   ${it.reason}   ${peso(it.amount)}`);
    });
    lines.push("-".repeat(48), `TOTAL PAID: ${peso(p.total)}`, "", "Thank you!");
    const blob = new Blob([lines.join("\r\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payment-receipt-${p.ref}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/* ===== Tabs, demo bar, loading ===== */
$("tabOut").addEventListener("click", () => { tab = "outstanding"; renderList(); });
$("tabRet").addEventListener("click", () => { tab = "return"; renderList(); });
$("tabHist").addEventListener("click", () => { tab = "history"; renderList(); });
$("cardOverdue").addEventListener("click", () => { tab = "outstanding"; renderList(); $("panel").scrollIntoView({ behavior: "smooth", block: "start" }); });
$("cardPaid").addEventListener("click", () => { tab = "history"; renderList(); $("panel").scrollIntoView({ behavior: "smooth", block: "start" }); });

if (DEMO_MODE) {
    $("demoBar").hidden = false;
    $("sampleBtn").addEventListener("click", async () => {
        if (!LibraryDB.addSampleData(loggedInEmail)) {
            await messagebox.showinfo("Demo", "The sample data has already been added.");
            return;
        }
        tab = "outstanding";
        await load();
    });
}

async function load() {
    const [overview, mine] = await Promise.all([api.getOverview(loggedInEmail), api.getBorrowings(loggedInEmail)]);
    data = overview;
    borrowings = (mine && mine.borrowings) || [];
    finePerDay = data.fine_per_day || LibraryDB.FINE_PER_DAY;
    renderSummary();
    renderList();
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

/* ===== Start ===== */
buildHeaderNav();
hydrateChrome();
loadProfile();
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