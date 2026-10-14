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

/* ===== Fade in / out, scaling ===== */
function fadeOutThen(cb) {
    $("app").classList.add("hidden");
    setTimeout(cb, 400);
}

function fitStage() {
    const s = Math.min(1, window.innerWidth / 960, window.innerHeight / 650);
    $("stage").style.transform = `translateX(-50%) scale(${s})`;
}
window.addEventListener("resize", fitStage);
fitStage();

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

/* ===== About dialog ===== */
function openAbout() {
    closeHeaderMenus();
    $("aboutOverlay").hidden = false;
    $("aboutClose").focus();
}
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

    const about = document.createElement("button");
    about.type = "button";
    about.className = "nav-link";
    about.textContent = "About";
    about.addEventListener("click", openAbout);
    host.appendChild(about);
}

function buildModules() {
    const cardModules = MODULES.filter((m) => !m.nav);
    const cols = Math.min(2, cardModules.length), cardW = 440, cardH = 120, spacingX = 40, spacingY = 30;
    const startX = (960 - (cols * cardW + (cols - 1) * spacingX)) / 2, startY = 330; // = 20 for two columns
    const host = $("modules");

    cardModules.forEach((config, i) => {
        const c = i % cols, r = Math.floor(i / cols);
        const left = startX + c * (cardW + spacingX);
        const top = startY + r * (cardH + spacingY);

        const shadow = document.createElement("div");
        shadow.className = "shadow";
        shadow.style.left = left + "px";
        shadow.style.top = top + "px";
        host.appendChild(shadow);

        const card = document.createElement("div");
        card.className = "module";
        card.style.left = left + "px";
        card.style.top = top + "px";
        card.setAttribute("role", "button");
        card.tabIndex = 0;

        const icon = document.createElement("div");
        icon.className = "icon";
        card.appendChild(icon);
        buildIcon(icon, config);

        const title = document.createElement("div");
        title.className = "mtitle";
        title.textContent = config.text;
        card.appendChild(title);

        const desc = document.createElement("div");
        desc.className = "mdesc";
        desc.textContent = config.desc;
        card.appendChild(desc);

        card.addEventListener("click", () => onBoxClick(config.text));
        card.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onBoxClick(config.text); } });
        host.appendChild(card);
    });
}

function parseLocalDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3]);
}

async function renderDashboard() {
    const [info, bor, fines] = await Promise.all([
        api.getUserInfo(loggedInEmail),
        api.getBorrowings(loggedInEmail),
        api.getFines(loggedInEmail),
    ]);

    renderProfileBubble(info);

    // Greeting
    const hour = new Date().getHours();
    const greeting = hour < 12 ? "Good morning," : hour < 17 ? "Good afternoon," : "Good evening,";
    $("greeting").textContent = `${greeting} ${info.name}.`;

    // Stats
    const active = (bor.borrowings || []).filter((b) => b.status === "borrowed" || b.status === "return_requested");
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
}

/* ===== Start ===== */
buildHeaderNav();
buildModules();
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
});