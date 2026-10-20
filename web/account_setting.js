/* ===== Configuration (keep in sync with user_dashboard.js) ===== */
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

const PIC_SIZE = 256;            // saved picture is cropped to PIC_SIZE x PIC_SIZE
const MAX_PIC_CHARS = 48000;     // the server rejects pictures larger than 50,000 characters
const MIN_PASSWORD_LENGTH = 4;   // same rule as the server and the login page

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

function setStatus(id, type, text) {
    const el = $(id);
    el.textContent = text || "";
    el.className = "status" + (type ? " " + type : "");
}

function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

/* ===== Session ===== */
let loggedInEmail = "";
try { loggedInEmail = sessionStorage.getItem("session_user") || ""; } catch (_) { }
if (!loggedInEmail) {
    if (DEMO_MODE) loggedInEmail = "student@example.com";
    else window.location.replace(LOGIN_PAGE);
}

/* ===== Backend calls =====
   POST /student/info      {}                                          -> { name, profile_picture }
   POST /student/update    { name }                                    -> { success, msg }
   POST /student/picture   { profile_picture }  (data URL, or null)    -> { success, msg }
   POST /student/password  { current_password, new_password }          -> { success, msg }
   The server knows who is signed in from the session cookie. */
const demoUser = { name: "Juan Dela Cruz", profile_picture: null, password: "password123" };

const api = {
    async getUserInfo(email) {
        if (!DEMO_MODE) return post("/student/info", { email });
        return { name: demoUser.name, profile_picture: demoUser.profile_picture };
    },
    async updateName(email, name) {
        if (!DEMO_MODE) return post("/student/update", { email, name });
        demoUser.name = name;
        return { success: true };
    },
    async updatePicture(email, profile_picture) {
        if (!DEMO_MODE) return post("/student/picture", { email, profile_picture });
        demoUser.profile_picture = profile_picture;
        return { success: true };
    },
    async changePassword(email, current_password, new_password) {
        if (!DEMO_MODE) return post("/student/password", { email, current_password, new_password });
        if (current_password !== demoUser.password) return { success: false, msg: "Your current password is incorrect." };
        demoUser.password = new_password;
        return { success: true };
    },
};

/* ===== Navigation ===== */
function fadeOutThen(cb) {
    $("app").classList.add("hidden");
    setTimeout(cb, 400);
}
let isLaunching = false;
function goTo(page) {
    if (isLaunching) return;
    isLaunching = true;
    fadeOutThen(() => { window.location.href = page; });
}
function goBack() { goTo(DASHBOARD_PAGE); }
function wirePageLink(node, page) {
    node.addEventListener("click", (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
        e.preventDefault();
        goTo(page);
    });
}
document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("aboutOverlay").hidden) closeAbout();
    else if (anyHeaderMenuOpen()) closeHeaderMenus();
    else goBack();
});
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
    "Library Catalog": CATALOG_PAGE,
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

/* ===== Avatar ===== */
let currentInfo = { name: "", profile_picture: null };
let pendingPicture = null; // data URL chosen but not yet saved

function makeInitialsAvatar(name) {
    const el = document.createElement("div");
    el.className = "avatar initials";
    el.textContent = (name || "User").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "U";
    return el;
}

function renderAvatar(src) {
    const host = $("avatarHost");
    host.textContent = "";
    if (src) {
        const img = document.createElement("img");
        img.className = "avatar";
        img.alt = "Profile picture";
        img.src = src;
        img.onerror = () => img.replaceWith(makeInitialsAvatar(currentInfo.name));
        host.appendChild(img);
    } else {
        host.appendChild(makeInitialsAvatar(currentInfo.name));
    }
}

/* Crop to a centred square and downscale so the upload stays small */
function resizeImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const side = Math.min(img.width, img.height);
            const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
            const c = document.createElement("canvas");
            c.width = c.height = PIC_SIZE;
            const ctx = c.getContext("2d");
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, sx, sy, side, side, 0, 0, PIC_SIZE, PIC_SIZE);
            URL.revokeObjectURL(url);
            // lower the quality until the picture fits the server's size limit
            let out = "";
            for (let q = 0.85; q >= 0.3; q -= 0.1) {
                out = c.toDataURL("image/jpeg", q);
                if (out.length <= MAX_PIC_CHARS) return resolve(out);
            }
            reject(new Error("That image is too detailed. Please choose a simpler photo."));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read that image.")); };
        img.src = url;
    });
}

$("picChoose").addEventListener("click", () => $("picInput").click());

$("picInput").addEventListener("change", async () => {
    const file = $("picInput").files[0];
    $("picInput").value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { setStatus("picStatus", "err", "Please choose a JPG, PNG or WEBP image."); return; }
    if (file.size > 10 * 1024 * 1024) { setStatus("picStatus", "err", "That image is too large (max 10 MB)."); return; }
    try {
        pendingPicture = await resizeImage(file);
        renderAvatar(pendingPicture);
        $("picSave").disabled = false;
        setStatus("picStatus", "", "Preview only. Click “Save photo” to keep it.");
    } catch (err) {
        setStatus("picStatus", "err", err.message);
    }
});

$("picSave").addEventListener("click", async () => {
    if (!pendingPicture) return;
    $("picSave").disabled = true;
    setStatus("picStatus", "", "Saving…");
    try {
        const res = await api.updatePicture(loggedInEmail, pendingPicture);
        if (!res.success) throw new Error(res.msg || "Something went wrong.");
        currentInfo.profile_picture = pendingPicture;
        pendingPicture = null;
        renderProfileBubble(currentInfo);
        setStatus("picStatus", "ok", "Profile picture updated.");
    } catch (err) {
        $("picSave").disabled = false;
        setStatus("picStatus", "err", err.message || "Could not save your photo.");
    }
});

$("picRemove").addEventListener("click", async () => {
    if (!currentInfo.profile_picture && !pendingPicture) { setStatus("picStatus", "", "You don't have a photo to remove."); return; }
    // Only a not-yet-saved preview: just discard it
    if (pendingPicture) {
        pendingPicture = null;
        $("picSave").disabled = true;
        renderAvatar(currentInfo.profile_picture);
        setStatus("picStatus", "", "Preview discarded.");
        return;
    }
    setStatus("picStatus", "", "Removing…");
    try {
        const res = await api.updatePicture(loggedInEmail, null);
        if (!res.success) throw new Error(res.msg || "Something went wrong.");
        currentInfo.profile_picture = null;
        renderAvatar(null);
        renderProfileBubble(currentInfo);
        setStatus("picStatus", "ok", "Profile picture removed.");
    } catch (err) {
        setStatus("picStatus", "err", err.message || "Could not remove your photo.");
    }
});

/* ===== Personal info ===== */
$("infoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("fName").value.trim().replace(/\s+/g, " ");
    if (name.length < 2) { setStatus("infoStatus", "err", "Please enter your full name."); return; }
    if (name === currentInfo.name) { setStatus("infoStatus", "", "No changes to save."); return; }
    $("infoSave").disabled = true;
    setStatus("infoStatus", "", "Saving…");
    try {
        const res = await api.updateName(loggedInEmail, name);
        if (!res.success) throw new Error(res.msg || "Something went wrong.");
        currentInfo.name = name;
        $("fName").value = name;
        if (!currentInfo.profile_picture && !pendingPicture) renderAvatar(null); // refresh initials
        renderProfileBubble(currentInfo);
        setStatus("infoStatus", "ok", "Your details have been updated.");
    } catch (err) {
        setStatus("infoStatus", "err", err.message || "Could not save your changes.");
    } finally {
        $("infoSave").disabled = false;
    }
});

/* ===== Password ===== */
$("pwShow").addEventListener("change", () => {
    const type = $("pwShow").checked ? "text" : "password";
    ["pwCurrent", "pwNew", "pwConfirm"].forEach((id) => { $(id).type = type; });
});

$("pwForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const cur = $("pwCurrent").value, next = $("pwNew").value, conf = $("pwConfirm").value;
    if (!cur || !next || !conf) { setStatus("pwStatus", "err", "Please fill in all password fields."); return; }
    if (next.length < MIN_PASSWORD_LENGTH) { setStatus("pwStatus", "err", `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`); return; }
    if (next !== conf) { setStatus("pwStatus", "err", "New passwords do not match."); return; }
    if (next === cur) { setStatus("pwStatus", "err", "New password must be different from the current one."); return; }
    $("pwSave").disabled = true;
    setStatus("pwStatus", "", "Updating…");
    try {
        const res = await api.changePassword(loggedInEmail, cur, next);
        if (!res.success) throw new Error(res.msg || "Something went wrong.");
        $("pwForm").reset();
        $("pwShow").dispatchEvent(new Event("change"));
        setStatus("pwStatus", "ok", "Password updated.");
    } catch (err) {
        setStatus("pwStatus", "err", err.message || "Could not update your password.");
    } finally {
        $("pwSave").disabled = false;
    }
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

/* ===== Start ===== */
function preloadImage(src) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = img.onerror = () => resolve();
        img.src = src;
    });
}

async function init() {
    try {
        currentInfo = await api.getUserInfo(loggedInEmail);
        $("fName").value = currentInfo.name || "";
        $("fEmail").value = loggedInEmail;
        renderAvatar(currentInfo.profile_picture);
    } catch (err) {
        setStatus("infoStatus", "err", "Could not load your account details.");
        $("fEmail").value = loggedInEmail;
        renderAvatar(null);
    }
    renderProfileBubble(currentInfo);
}

buildHeaderNav();
hydrateChrome();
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