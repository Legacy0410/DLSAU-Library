// ===================== CONFIG =====================
// Route in server.py (POST + JSON)
const API = { list: "/api/admin/fines", approve: "/api/admin/returns/approve", markPaid: "/api/admin/fines/mark-paid" };
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "admin_dashboard.html";
const FADE_MS = 350;

// Sidebar (same as the admin dashboard)
const IMG_DIR = "images/";
const FG_COLOR = [16, 49, 43, 255]; // PRIMARY #10312B
const ICON_SIZE = 128;
const CURRENT_PAGE = "fine_management.html";

const BACKGROUND_IMAGES = [
    IMG_DIR + "outside.png",
    IMG_DIR + "outside3.png",
    IMG_DIR + "outside2.png",
    IMG_DIR + "forest.png",
];

const MODULES = [
    { text: "Books Inventory", image_file: "healtheworld.png", page: "book_inventory.html" },
    { text: "Student Borrowing", image_file: "bookborrow1.png", page: "student_barrowing.html" },
    { text: "User Management", image_file: "usermanagement.png", page: "user_management.html" },
    { text: "Fine Management", image_file: "fine.png", page: "fine_management.html" },
];

const MODULE_ICON_COLOR = [11, 107, 63, 255];

const KIND_LABELS = { overdue: "Overdue", damaged: "Damaged", return: "Return" };
const STATUS_LABELS = { unpaid: "Unpaid", pending: "Pending Verification", paid: "Paid" };

// ===================== STATE =====================
let fines = [];
let finePerDay = 5;

// ===================== ELEMENTS =====================
const $ = id => document.getElementById(id);
const body = $("finesBody");
const searchInput = $("searchInput");

// ===================== HELPERS =====================
function normalize(f) {
    return {
        id: f.id,
        borrowing_id: f.borrowing_id,
        student_id: "STU-" + String(f.user_id).padStart(4, "0"),
        name: f.full_name || f.email,
        email: f.email,
        title: f.book_title,
        due_date: f.due_date || "—",
        days: f.days_overdue,
        amount: Number(f.amount).toFixed(2),
        status: f.status, // unpaid | pending | paid
        status_text: STATUS_LABELS[f.status] || f.status,
        kind_text: KIND_LABELS[f.kind] || f.kind,
        status_label: `${STATUS_LABELS[f.status] || f.status} | ${KIND_LABELS[f.kind] || f.kind}`,
    };
}

// POSTs JSON to server.py. Throws an Error with the server's message on failure.
async function api(url, data = {}) {
    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(data),
    });
    if (res.status === 401) { window.location.href = LOGIN_PAGE; throw new Error("Please sign in."); }
    let json = null;
    try { json = await res.json(); } catch (_) { }
    if (!res.ok || (json && json.success === false)) {
        throw new Error((json && (json.msg || json.error)) || `Request failed (${res.status})`);
    }
    return json;
}

let toastTimer;
function toast(message, isError = false) {
    const t = $("toast");
    t.textContent = message;
    t.classList.toggle("error", isError);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

function setNotice(message) {
    const n = $("notice");
    n.textContent = message || "";
    n.hidden = !message;
}

// ===================== LOAD & RENDER =====================
async function loadFines() {
    try {
        const data = await api(API.list);
        fines = ((data && data.fines) || []).map(normalize);
        if (data && data.fine_per_day) {
            finePerDay = data.fine_per_day;
            $("policyText").textContent = `Verify book returns and record fines paid in person. Policy: ₱${data.fine_per_day}/day overdue.`;
        }
        setNotice("");
        render();
        return true;
    } catch (err) {
        setNotice(`Could not load the fines: ${err.message}`);
        render();
        return false;
    }
}

function matches(f, query) {
    if (!query) return true;
    const q = query.toLowerCase();
    return [f.student_id, f.name, f.email, f.title, f.due_date, f.days, f.amount, f.status_label]
        .some(v => String(v).toLowerCase().includes(q));
}

function actionButton(text, cls, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "row-btn " + cls;
    b.textContent = text;
    b.addEventListener("click", e => { e.stopPropagation(); onClick(b); });
    return b;
}

function render() {
    const visible = fines.filter(f => matches(f, searchInput.value.trim()));
    body.textContent = "";
    for (const f of visible) {
        const tr = document.createElement("tr");
        tr.className = f.status;
        [f.student_id, f.name, f.title, f.due_date, f.days, f.amount].forEach(value => {
            const td = document.createElement("td");
            td.textContent = value;
            td.title = String(value);
            tr.appendChild(td);
        });

        // Status: Unpaid / Pending Verification / Paid
        const st = document.createElement("td");
        st.title = f.status_label;
        const badge = document.createElement("span");
        badge.className = "status-badge " + f.status;
        badge.textContent = f.status_text;
        const kind = document.createElement("span");
        kind.className = "kind";
        kind.textContent = f.kind_text;
        st.append(badge, kind);
        tr.appendChild(st);

        // Action
        const act = document.createElement("td");
        if (f.status === "pending") {
            act.appendChild(actionButton("Confirm Return", "", () => confirmReturn(f)));
        } else if (f.status === "unpaid" && f.id) {
            act.appendChild(actionButton("Mark as Paid", "", () => markPaid(f)));
        } else {
            act.textContent = f.status === "paid" ? "—" : "Not returned yet";
        }
        tr.appendChild(act);
        body.appendChild(tr);
    }
    $("emptyState").hidden = visible.length > 0;
}

// The librarian has checked the book: finalise the return and work out the final fine.
async function confirmReturn(f) {
    const fineLine = Number(f.amount) > 0
        ? `Final fine: ₱${f.amount} (${f.days} day${f.days === 1 ? "" : "s"} late × ₱${finePerDay}/day). It is recorded as Unpaid until the student pays at the library.`
        : "No fine: the book was not overdue.";
    if (!window.confirm(`Confirm that "${f.title}" was returned by ${f.name}?\n\n${fineLine}`)) return;
    try {
        const r = await api(API.approve, { borrowing_id: f.borrowing_id });
        toast(r.fine_amount > 0 ? `Return confirmed. Fine of ₱${r.fine_amount} recorded (Unpaid).` : "Return confirmed. No fine.");
        await loadFines();
    } catch (err) {
        toast(err.message || "Could not confirm the return.", true);
    }
}

// The student paid at the library counter: record it.
async function markPaid(f) {
    if (!window.confirm(`Confirm that ₱${f.amount} was received in person from ${f.name} for "${f.title}"?`)) return;
    try {
        const r = await api(API.markPaid, { fine_id: f.id });
        toast(`Payment recorded (${r.ref}).`);
        await loadFines();
    } catch (err) {
        toast(err.message || "Could not record the payment.", true);
    }
}

searchInput.addEventListener("input", render);

$("refreshBtn").addEventListener("click", async () => {
    const ok = await loadFines();
    toast(ok ? "Fines refreshed." : "Could not reach the server.", !ok);
});

// ===================== NAVIGATION =====================
$("closeBtn").addEventListener("click", e => {
    e.preventDefault();
    fadeOutThen(() => { window.location.href = DASHBOARD_PAGE; });
});
window.addEventListener("pageshow", () => {
    document.body.classList.remove("fade-out");
    isLaunching = false;
});

// ===================== SIDEBAR =====================
function fadeOutThen(callback) {
    document.body.classList.add("fade-out");
    setTimeout(callback, FADE_MS);
}

$("headerDate").textContent = new Date().toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
});

function setAdminName(name) {
    const initial = (name.trim() || "A")[0].toUpperCase();
    $("sideName").textContent = name;
    $("sideAvatar").textContent = initial;
}

async function loadAdminName() {
    try {
        const res = await fetch("/api/student/info", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: "{}",
        });
        const info = await res.json();
        if (info && info.name) setAdminName(info.name);
    } catch (e) {
        // server unreachable: keep the default name
    }
}

$("signoutBtn").addEventListener("click", async () => {
    try {
        await fetch("/api/logout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: "{}",
        });
    } catch (e) { /* leave anyway */ }
    fadeOutThen(() => { window.location.href = LOGIN_PAGE; });
});

// ----- Background cycling -----
const bgLayers = [$("bgA"), $("bgB")];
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

// ----- Sidebar module icons -----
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

let isLaunching = false;
function onModuleClick(module) {
    if (module.page === CURRENT_PAGE || isLaunching) return;
    isLaunching = true;
    fadeOutThen(() => { window.location.href = module.page; });
}

async function renderSidebarModules() {
    const sideModules = $("sideModules");
    for (const config of MODULES) {
        const isCurrent = config.page === CURRENT_PAGE;
        // the active item is drawn in white to match the green highlight
        const color = isCurrent ? [255, 255, 255, 255] : MODULE_ICON_COLOR;
        let icon = await processIcon(IMG_DIR + config.image_file, ICON_SIZE, color);
        if (!icon) icon = fallbackIcon(config.text, ICON_SIZE, color);

        const navItem = document.createElement("button");
        navItem.type = "button";
        navItem.className = "nav-item" + (isCurrent ? " active" : "");
        const navText = document.createElement("span");
        navText.textContent = config.text;
        navItem.append(icon, navText);
        navItem.addEventListener("click", () => onModuleClick(config));
        sideModules.appendChild(navItem);
    }
}

loadAdminName();
cycleBackground();
renderSidebarModules();

// ===================== INIT =====================
loadFines();