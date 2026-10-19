// ===================== CONFIG =====================
const IMG_DIR = "images/";
const FG_COLOR = [16, 49, 43, 255]; // PRIMARY #10312B
const ICON_SIZE = 128; // drawn at 128px so the large card icons stay sharp

const BACKGROUND_IMAGES = [
    IMG_DIR + "outside.png",
    IMG_DIR + "outside3.png",
    IMG_DIR + "outside2.png",
    IMG_DIR + "forest.png",
];

const MODULES = [
    { text: "Books Inventory", image_file: "healtheworld.png", page: "book_inventory.html", desc: "Add, update, or remove books from the library catalog." },
    { text: "Student Borrowing", image_file: "bookborrow1.png", page: "student_barrowing.html", desc: "Manage book checkouts, returns, and track student loans." },
    { text: "User Management", image_file: "usermanagement.png", page: "user_management.html", desc: "Control admin access and manage student accounts." },
    { text: "Fine Management", image_file: "fine.png", page: "fine_management.html", desc: "Track overdue books and process student penalty fees." },
];

// Icon colors (one theme per card, in order)
const THEMES = [
    { name: "teal", icon: [11, 107, 63, 255], glow: "rgba(11, 107, 63, 0.30)", tile: "#D6EBDD", blob: "rgba(150, 200, 170, 0.35)" },
    { name: "amber", icon: [11, 107, 63, 255], glow: "rgba(11, 107, 63, 0.30)", tile: "#D2E8E3", blob: "rgba(120, 190, 170, 0.30)" },
    { name: "rose", icon: [11, 107, 63, 255], glow: "rgba(11, 107, 63, 0.30)", tile: "#F4E6CE", blob: "rgba(235, 215, 170, 0.45)" },
    { name: "blue", icon: [11, 107, 63, 255], glow: "rgba(11, 107, 63, 0.30)", tile: "#D7ECCB", blob: "rgba(170, 215, 150, 0.40)" },
];

const LOGIN_PAGE = "login.html";
const FADE_MS = 350;

// ===================== GREETING =====================
let greetingPrefix = "Good morning,";
(function setGreeting() {
    const hour = new Date().getHours();
    let greeting;
    if (hour < 12) greeting = "Good morning,";
    else if (hour < 17) greeting = "Good afternoon,";
    else greeting = "Good evening,";
    greetingPrefix = greeting;
    document.getElementById("greetingPrefix").textContent = greeting;
})();

// ===================== TOP BAR DATE =====================
document.getElementById("headerDate").textContent = new Date().toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
});

// Shows the admin's name in the sidebar card
function setAdminName(name) {
    const initial = (name.trim() || "A")[0].toUpperCase();
    document.getElementById("sideName").textContent = name;
    document.getElementById("sideAvatar").textContent = initial;
}

// ===================== SERVER CONNECTION =====================
function apiPost(url, data = {}) {
    return fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(data),
    });
}

// Only a signed-in admin may stay on this page
async function checkAdminSession() {
    try {
        const res = await apiPost("/api/admin/returns");
        if (res.status === 401 || res.status === 403) {
            window.location.href = LOGIN_PAGE;
            return;
        }
        const info = await (await apiPost("/api/student/info")).json();
        if (info && info.name) {
            document.getElementById("greetingName").textContent = `${info.name}!`;
            setAdminName(info.name);
        }
    } catch (e) {
        // server unreachable: leave the page as it is
    }
}
checkAdminSession();

// ===================== PAGE TRANSITIONS =====================
function fadeOutThen(callback) {
    document.body.classList.add("fade-out");
    setTimeout(callback, FADE_MS);
}

// Restore the page when coming back via the browser's back button
window.addEventListener("pageshow", (e) => {
    document.body.classList.remove("fade-out");
    isLaunching = false;
    if (e.persisted) { checkAdminSession(); loadDashboardData(); }
});

// ===================== HEADER BUTTONS =====================
document.getElementById("signoutBtn").addEventListener("click", async () => {
    try { await apiPost("/api/logout"); } catch (e) { /* leave anyway */ }
    fadeOutThen(() => { window.location.href = LOGIN_PAGE; });
});

document.getElementById("reminderBtn").addEventListener("click", () => onBoxClick(MODULES[3]));

// ===================== BACKGROUND CYCLING =====================
const bgLayers = [document.getElementById("bgA"), document.getElementById("bgB")];
let currentBgIndex = 0;
let activeLayer = 0;

function cycleBackground() {
    if (!document.hidden) {
        const imgPath = BACKGROUND_IMAGES[currentBgIndex];
        const probe = new Image();
        probe.onload = () => {
            const next = 1 - activeLayer;
            bgLayers[next].style.backgroundImage = `url("${imgPath}")`;
            bgLayers[next].classList.add("active");
            bgLayers[activeLayer].classList.remove("active");
            activeLayer = next;
        };
        probe.src = imgPath; // if the file is missing, the current background stays
        currentBgIndex = (currentBgIndex + 1) % BACKGROUND_IMAGES.length;
    }
    if (BACKGROUND_IMAGES.length > 1) {
        setTimeout(cycleBackground, 10000);
    }
}
cycleBackground();

// ===================== MODULE LAUNCHER =====================
let isLaunching = false;

function onBoxClick(module) {
    if (isLaunching) return;
    isLaunching = true;
    fadeOutThen(() => { window.location.href = module.page; });
}

// ===================== ICON PROCESSING =====================
function cornerBackgroundColor(px, w, h) {
    const at = (x, y) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
    const corners = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)];
    return [0, 1, 2].map(k => corners.reduce((s, c) => s + c[k], 0) / 4);
}

// Resolves to a <canvas> with the recolored icon, or null if unusable
function processIcon(path, size, fg = FG_COLOR) {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            try {
                const w = size, h = size;
                const src = document.createElement("canvas");
                src.width = w; src.height = h;
                const sctx = src.getContext("2d", { willReadFrequently: true });
                sctx.drawImage(img, 0, 0, w, h);
                const data = sctx.getImageData(0, 0, w, h).data;

                let minAlpha = 255;
                for (let y = 0; y < h; y += 4) {
                    for (let x = 0; x < w; x += 4) {
                        minAlpha = Math.min(minAlpha, data[(y * w + x) * 4 + 3]);
                    }
                }
                const hasRealAlpha = minAlpha < 250;

                const out = document.createElement("canvas");
                out.width = w; out.height = h;
                const octx = out.getContext("2d");
                const outData = octx.createImageData(w, h);
                const o = outData.data;
                let foregroundCount = 0;
                const total = w * h;

                if (hasRealAlpha) {
                    for (let i = 0; i < total; i++) {
                        const a = data[i * 4 + 3];
                        if (a > 10) foregroundCount++;
                        o[i * 4] = fg[0]; o[i * 4 + 1] = fg[1];
                        o[i * 4 + 2] = fg[2]; o[i * 4 + 3] = a;
                    }
                } else {
                    const [bgR, bgG, bgB] = cornerBackgroundColor(data, w, h);
                    const tolerance = 60;
                    for (let i = 0; i < total; i++) {
                        const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
                        const dist = Math.sqrt((r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2);
                        if (dist <= tolerance) {
                            o[i * 4 + 3] = 0;
                        } else {
                            const edgeAlpha = Math.min(255, Math.floor(((dist - tolerance) / 30) * 255));
                            if (edgeAlpha > 10) foregroundCount++;
                            o[i * 4] = fg[0]; o[i * 4 + 1] = fg[1];
                            o[i * 4 + 2] = fg[2]; o[i * 4 + 3] = edgeAlpha;
                        }
                    }
                }

                if (foregroundCount / total > 0.65) { resolve(null); return; }
                octx.putImageData(outData, 0, 0);
                resolve(out);
            } catch (e) {
                resolve(null);
            }
        };
        img.onerror = () => resolve(null);
        img.src = path;
    });
}

function fallbackIcon(labelText, size, fg = FG_COLOR) {
    const c = document.createElement("canvas");
    c.width = size; c.height = size;
    const ctx = c.getContext("2d");
    const color = `rgba(${fg[0]}, ${fg[1]}, ${fg[2]}, 1)`;
    const pad = Math.floor(size * 0.12);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(3, size * 0.054);
    ctx.beginPath();
    ctx.ellipse(size / 2, size / 2, size / 2 - pad, size / 2 - pad, 0, 0, Math.PI * 2);
    ctx.stroke();
    const letter = (labelText.trim() || "?")[0].toUpperCase();
    ctx.fillStyle = color;
    ctx.font = `bold ${Math.floor(size * 0.4)}px "Segoe UI", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(letter, size / 2, size / 2 + 1);
    return c;
}

// ===================== UI RENDERING =====================
async function renderModules() {
    const grid = document.getElementById("moduleGrid");
    const sideModules = document.getElementById("sideModules");

    for (const [index, config] of MODULES.entries()) {
        const theme = THEMES[index % THEMES.length];
        const card = document.createElement("div");
        card.className = "card" + (theme.featured ? " featured" : "");
        card.style.setProperty("--i", index);
        card.style.setProperty("--glow", theme.glow);
        card.style.setProperty("--tile", theme.tile);
        card.style.setProperty("--blob", theme.blob);
        card.tabIndex = 0;
        card.setAttribute("role", "button");

        let icon = await processIcon(IMG_DIR + config.image_file, ICON_SIZE, theme.icon);
        if (!icon) icon = fallbackIcon(config.text, ICON_SIZE, theme.icon);
        icon.classList.add("card-icon");

        const title = document.createElement("div");
        title.className = "card-title";
        title.textContent = config.text;

        const desc = document.createElement("div");
        desc.className = "card-desc";
        desc.textContent = config.desc;

        const arrow = document.createElement("div");
        arrow.className = "card-arrow";
        arrow.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>';

        card.append(icon, title, desc, arrow);

        card.addEventListener("click", () => onBoxClick(config));
        card.addEventListener("keydown", e => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onBoxClick(config); }
        });

        grid.appendChild(card);

        // Matching sidebar link
        const navItem = document.createElement("button");
        navItem.type = "button";
        navItem.className = "nav-item";
        const navIcon = icon.cloneNode(true);
        navIcon.getContext("2d").drawImage(icon, 0, 0);
        navIcon.classList.remove("card-icon");
        const navText = document.createElement("span");
        navText.textContent = config.text;
        navItem.append(navIcon, navText);
        navItem.addEventListener("click", () => onBoxClick(config));
        sideModules.appendChild(navItem);
    }
}

renderModules();

// ===================== DASHBOARD DATA & CHARTS =====================
const fmt = n => Number(n).toLocaleString("en-US");
const peso = n => "\u20B1" + fmt(n);
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

async function fetchJson(url) {
    const res = await apiPost(url);
    if (!res.ok) throw new Error(url);
    return res.json();
}

async function loadDashboardData() {
    try {
        const [books, bor, usr, fin] = await Promise.all([
            fetchJson("/api/books"),
            fetchJson("/api/admin/borrowings"),
            fetchJson("/api/admin/users"),
            fetchJson("/api/admin/fines"),
        ]);
        const loans = bor.borrowings || [];
        const students = (usr.users || []).filter(u => u.role === "regular");
        const fines = fin.fines || [];
        renderStats(books, loans, students);
        renderCategoryChart(books);
        renderLoanChart(books);
        renderMonthlyChart(loans);
        renderSummary(books, loans, students, fines);
    } catch (e) {
        ["chartCategory", "chartLoans", "chartMonthly", "summaryList"].forEach(id => {
            document.getElementById(id).innerHTML = '<div class="chart-empty">Could not load the data.</div>';
        });
    }
}

function renderStats(books, loans, students) {
    const active = loans.filter(l => l.status === "borrowed" || l.status === "return_requested").length;
    document.getElementById("statBooks").textContent = fmt(books.length);
    document.getElementById("statLoans").textContent = fmt(active);
    document.getElementById("statOverdue").textContent = fmt(loans.filter(l => l.overdue).length);
    document.getElementById("statStudents").textContent = fmt(students.length);
}

// Horizontal bars: titles per category (top 4)
function renderCategoryChart(books) {
    const box = document.getElementById("chartCategory");
    const counts = {};
    books.forEach(b => { const k = b.category || "Uncategorized"; counts[k] = (counts[k] || 0) + 1; });
    const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 4);
    if (!rows.length) { box.innerHTML = '<div class="chart-empty">No books yet.</div>'; return; }
    const max = rows[0][1];
    box.innerHTML = rows.map(([name, n]) => `
        <div class="hbar">
            <span class="hbar-label" title="${esc(name)}">${esc(name)}</span>
            <div class="hbar-track"><div class="hbar-fill" style="width:${(n / max) * 100}%"></div></div>
            <span class="hbar-val">${fmt(n)}</span>
        </div>`).join("");
}

// Doughnut: copies on loan vs available
function renderLoanChart(books) {
    const box = document.getElementById("chartLoans");
    const totalCopies = books.reduce((s, b) => s + b.total_copies, 0);
    const availCopies = books.reduce((s, b) => s + b.available_copies, 0);
    const segs = [
        { name: "On loan", color: "#0E5A3E", n: Math.max(0, totalCopies - availCopies) },
        { name: "Available", color: "#9CCDB5", n: availCopies },
    ];
    const total = segs.reduce((s, x) => s + x.n, 0);
    if (!total) { box.innerHTML = '<div class="chart-empty">No books yet.</div>'; return; }
    let offset = 0;
    const rings = segs.filter(s => s.n > 0).map(s => {
        const pct = (s.n / total) * 100;
        const ring = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${s.color}" stroke-width="5.5" stroke-dasharray="${pct} ${100 - pct}" stroke-dashoffset="${-offset}"/>`;
        offset += pct;
        return ring;
    }).join("");
    box.innerHTML = `
        <div class="donut-wrap">
            <div class="donut">
                <svg viewBox="0 0 42 42" aria-hidden="true">
                    <circle cx="21" cy="21" r="15.9155" fill="none" stroke="#EAF4EF" stroke-width="5.5"/>${rings}
                </svg>
                <div class="donut-center"><strong>${fmt(total)}</strong><span>Total Copies</span></div>
            </div>
            <div class="legend">${segs.map(s => `<div><i style="background:${s.color}"></i>${s.name}<b>${fmt(s.n)}</b></div>`).join("")}</div>
        </div>`;
}

// Vertical bars: borrowings per month for the last 6 months
function renderMonthlyChart(loans) {
    const box = document.getElementById("chartMonthly");
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
        months.push({ key, label: d.toLocaleDateString("en-US", { month: "short" }), n: 0 });
    }
    loans.forEach(l => {
        const m = months.find(x => x.key === String(l.borrowed_on).slice(0, 7));
        if (m) m.n++;
    });
    const max = Math.max(...months.map(m => m.n));
    if (!max) { box.innerHTML = '<div class="chart-empty">No borrowings in the last 6 months.</div>'; return; }
    box.innerHTML = '<div class="vbars">' + months.map(m => `
        <div class="vbar">
            <span class="vbar-val">${fmt(m.n)}</span>
            <div class="vbar-col" style="height:${(m.n / max) * 130}px"></div>
            <span class="vbar-label">${m.label}</span>
        </div>`).join("") + "</div>";
}

// Summary rows: copies, pending returns, fines, students
function renderSummary(books, loans, students, fines) {
    const box = document.getElementById("summaryList");
    const totalCopies = books.reduce((s, b) => s + b.total_copies, 0);
    const availCopies = books.reduce((s, b) => s + b.available_copies, 0);
    const pending = loans.filter(l => l.status === "return_requested").length;
    const unpaid = fines.filter(f => f.status === "unpaid");
    const unpaidSum = unpaid.reduce((s, f) => s + f.amount, 0);
    const paidSum = fines.filter(f => f.status === "paid").reduce((s, f) => s + f.amount, 0);
    const activeStudents = students.filter(u => u.status === "Active").length;
    const pct = totalCopies ? (availCopies / totalCopies) * 100 : 0;
    box.innerHTML = `
        <div class="sum-row"><span>Copies available</span><b>${fmt(availCopies)} / ${fmt(totalCopies)}</b></div>
        <div class="progress"><div style="width:${pct}%"></div></div>
        <div class="sum-row"><span>Copies on loan</span><b>${fmt(totalCopies - availCopies)}</b></div>
        <div class="sum-row${pending ? " warn" : ""}"><span>Pending return requests</span><b>${fmt(pending)}</b></div>
        <div class="sum-row${unpaidSum ? " warn" : ""}"><span>Unpaid fines (${fmt(unpaid.length)})</span><b>${peso(unpaidSum)}</b></div>
        <div class="sum-row"><span>Fines paid</span><b>${peso(paidSum)}</b></div>
        <div class="sum-row"><span>Active students</span><b>${fmt(activeStudents)} / ${fmt(students.length)}</b></div>`;
}

loadDashboardData(); gi