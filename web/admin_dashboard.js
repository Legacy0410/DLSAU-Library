// ===================== CONFIG =====================
const IMG_DIR = "images/";
const FG_COLOR = [16, 49, 43, 255]; // PRIMARY #10312B
const ICON_SIZE = 52;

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
    { text: "Fine Management", image_file: "fine.png", page: "finemanagement.html", desc: "Track overdue books and process student penalty fees." },
    { text: "About", image_file: "systemsetting.png", page: "aboutsection.html", desc: "System information, version details, and developer credits." },
    { text: "Analytics Reports", image_file: "anal.png", page: "analytics.html", desc: "View library statistics, trends, and generate reports." },
];

const LOGIN_PAGE = "login.html";
const FADE_MS = 350;

// ===================== GREETING =====================
(function setGreeting() {
    const hour = new Date().getHours();
    let greeting;
    if (hour < 12) greeting = "Good morning,";
    else if (hour < 17) greeting = "Good afternoon,";
    else greeting = "Good evening,";
    document.getElementById("greeting").textContent = `${greeting} Administrator.`;
})();

// ===================== PAGE TRANSITIONS =====================
function fadeOutThen(callback) {
    document.body.classList.add("fade-out");
    setTimeout(callback, FADE_MS);
}

// Restore the page when coming back via the browser's back button
window.addEventListener("pageshow", () => {
    document.body.classList.remove("fade-out");
    isLaunching = false;
});

// ===================== HEADER BUTTONS =====================
document.getElementById("signoutBtn").addEventListener("click", () => {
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
function processIcon(path, size) {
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
                        o[i * 4] = FG_COLOR[0]; o[i * 4 + 1] = FG_COLOR[1];
                        o[i * 4 + 2] = FG_COLOR[2]; o[i * 4 + 3] = a;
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
                            o[i * 4] = FG_COLOR[0]; o[i * 4 + 1] = FG_COLOR[1];
                            o[i * 4 + 2] = FG_COLOR[2]; o[i * 4 + 3] = edgeAlpha;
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

function fallbackIcon(labelText, size) {
    const c = document.createElement("canvas");
    c.width = size; c.height = size;
    const ctx = c.getContext("2d");
    const color = `rgba(${FG_COLOR[0]}, ${FG_COLOR[1]}, ${FG_COLOR[2]}, 1)`;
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

    for (const config of MODULES) {
        const card = document.createElement("div");
        card.className = "card";
        card.tabIndex = 0;
        card.setAttribute("role", "button");

        let icon = await processIcon(IMG_DIR + config.image_file, ICON_SIZE);
        if (!icon) icon = fallbackIcon(config.text, ICON_SIZE);
        icon.classList.add("card-icon");

        const text = document.createElement("div");
        text.className = "card-text";

        const title = document.createElement("div");
        title.className = "card-title";
        title.textContent = config.text;

        const desc = document.createElement("div");
        desc.className = "card-desc";
        desc.textContent = config.desc;

        text.append(title, desc);
        card.append(icon, text);

        card.addEventListener("click", () => onBoxClick(config));
        card.addEventListener("keydown", e => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onBoxClick(config); }
        });

        grid.appendChild(card);
    }
}

renderModules();