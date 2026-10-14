// ===================== CONFIG =====================
const IMG_DIR = "images/";
const FG_COLOR = [16, 49, 43, 255]; // PRIMARY #10312B
const ICON_SIZE = 56;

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

// Card colors and decorative shapes (one theme per card, in order)
const THEMES = [
    { name: "teal", icon: [11, 107, 63, 255], glow: "rgba(11, 107, 63, 0.30)", c: ["#BFE3D3", "#8CCBB1", "#DDF0E7"], art: "circles" },
    { name: "amber", icon: [11, 107, 63, 255], glow: "rgba(11, 107, 63, 0.30)", c: ["#CBE6D0", "#9BCFA7", "#E4F2E7"], art: "blocks" },
    { name: "rose", icon: [11, 107, 63, 255], glow: "rgba(11, 107, 63, 0.30)", c: ["#BCDDD8", "#86C0B8", "#DCEEEB"], art: "arches" },
    { name: "blue", icon: [11, 107, 63, 255], glow: "rgba(11, 107, 63, 0.30)", c: ["#D3E8C4", "#A8D08D", "#E8F3DE"], art: "blocks" },
];

function artSVG(theme, uid) {
    const [c1, c2, c3] = theme.c;
    const pat = `<pattern id="p${uid}" width="14" height="14" patternUnits="userSpaceOnUse">
      <path d="M0 14 Q7 -2 14 14" fill="none" stroke="rgba(16,49,43,0.14)" stroke-width="1.4"/></pattern>`;
    const shapes = {
        blocks: `
      <rect x="62" y="0" width="52" height="78" fill="${c1}"/><rect x="62" y="0" width="52" height="78" fill="url(#p${uid})"/>
      <path d="M114 30 L150 56 L150 150 L114 150Z" fill="${c2}"/><path d="M114 30 L150 56 L150 150 L114 150Z" fill="url(#p${uid})"/>
      <rect x="114" y="112" width="36" height="38" fill="${c3}"/><rect x="114" y="112" width="36" height="38" fill="url(#p${uid})"/>
      <circle cx="82" cy="118" r="30" fill="${c2}"/><circle cx="82" cy="118" r="30" fill="url(#p${uid})"/>`,
        arches: `
      <path d="M18 150 L18 104 L74 60 L74 150Z" fill="${c1}"/>
      <path d="M74 150 L74 26 Q74 2 98 2 L128 2 Q150 2 150 26 L150 150Z" fill="${c1}" opacity="0.9"/>
      <path d="M74 150 L74 26 Q74 2 98 2 L128 2 Q150 2 150 26 L150 150Z" fill="url(#p${uid})"/>
      <rect x="112" y="92" width="38" height="58" fill="${c3}" opacity="0.65"/>
      <circle cx="52" cy="124" r="27" fill="${c3}"/><circle cx="52" cy="124" r="27" fill="url(#p${uid})"/>`,
        circles: `
      <circle cx="112" cy="84" r="24" fill="${c2}"/>
      <rect x="62" y="48" width="56" height="64" rx="4" fill="${c2}" transform="rotate(-8 90 80)"/>
      <circle cx="58" cy="124" r="30" fill="${c1}"/><circle cx="58" cy="124" r="30" fill="url(#p${uid})"/>
      <circle cx="108" cy="130" r="26" fill="none" stroke="${c3}" stroke-width="12" opacity="0.8"/>
      <circle cx="136" cy="102" r="14" fill="${c3}" opacity="0.7"/>`,
    };
    return `<svg viewBox="0 0 150 150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>${pat}</defs>${shapes[theme.art]}</svg>`;
}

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
    document.getElementById("greeting").textContent = `${greeting} Administrator.`;
})();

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
            document.getElementById("greeting").textContent = `${greetingPrefix} ${info.name}.`;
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
    if (e.persisted) checkAdminSession();
});

// ===================== HEADER BUTTONS =====================
document.getElementById("signoutBtn").addEventListener("click", async () => {
    try { await apiPost("/api/logout"); } catch (e) { /* leave anyway */ }
    fadeOutThen(() => { window.location.href = LOGIN_PAGE; });
});

document.getElementById("exitBtn").addEventListener("click", () => {
    window.close();
    // If the browser blocks window.close(), fall back to the login page
    setTimeout(() => { window.location.href = LOGIN_PAGE; }, 150);
});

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
    ctx.lineWidth = 3;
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

    for (const [index, config] of MODULES.entries()) {
        const theme = THEMES[index % THEMES.length];
        const card = document.createElement("div");
        card.className = "card" + (theme.featured ? " featured" : "");
        card.style.setProperty("--i", index);
        card.style.setProperty("--glow", theme.glow);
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

        const art = document.createElement("div");
        art.className = "card-art";
        art.innerHTML = artSVG(theme, index);

        card.append(art, icon, title, desc, arrow);

        card.addEventListener("click", () => onBoxClick(config));
        card.addEventListener("keydown", e => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onBoxClick(config); }
        });

        grid.appendChild(card);
    }
}

renderModules();