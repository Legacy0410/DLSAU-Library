// ===================== CONFIG =====================
// Routes in server.py (all of them are POST + JSON)
const API = {
    list: "/api/admin/users",
    add: "/api/admin/users/add",
    update: "/api/admin/users/update",
    changePassword: "/api/admin/users/change-password",
    toggle: "/api/admin/users/toggle-status",
    remove: "/api/admin/users/delete",
    resets: "/api/admin/reset-requests",
    resolveReset: "/api/admin/reset-requests/resolve",
};
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "admin_dashboard.html";
const FADE_MS = 350;
const MIN_PASSWORD = 4;

// Sidebar (same as the admin dashboard)
const IMG_DIR = "images/";
const FG_COLOR = [16, 49, 43, 255]; // PRIMARY #10312B
const ICON_SIZE = 128;
const CURRENT_PAGE = "user_management.html";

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

// ===================== STATE =====================
let users = [];
let selectedId = null;
let modalMode = "add";       // "add" | "edit"
let resets = [];
let selectedResetEmail = null;

// ===================== ELEMENTS =====================
const $ = id => document.getElementById(id);
const body = $("usersBody");
const searchInput = $("searchInput");
const roleSelect = $("roleSelect");
const statusSelect = $("statusSelect");

// ===================== HELPERS =====================
function normalize(u) {
    const local = u.email.split("@")[0];
    return {
        id: u.id,
        name: u.full_name || local,
        full_name: u.full_name || "",
        username: local,
        student_id: "STU-" + String(u.id).padStart(4, "0"),
        email: u.email,
        program: "—",
        role: u.role,
        role_label: u.role === "admin" ? "Admin" : "Student",
        status: u.status,
    };
}

// Sort by last name, then first name (e.g. "Carlos Alcantara" before "Xeidale Almonina")
function nameKey(u) {
    const parts = u.name.trim().toLowerCase().split(/\s+/);
    return [parts[parts.length - 1], parts.slice(0, -1).join(" ")];
}
function byName(a, b) {
    const [al, af] = nameKey(a), [bl, bf] = nameKey(b);
    return al.localeCompare(bl) || af.localeCompare(bf);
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

function showError(el, message) { el.textContent = message; el.hidden = false; }
function selected() { return users.find(u => u.id === selectedId) || null; }

// ===================== LOAD & RENDER =====================
async function loadUsers() {
    try {
        const data = await api(API.list);
        users = ((data && data.users) || []).map(normalize).sort(byName);
        setNotice("");
        if (selectedId && !users.some(u => u.id === selectedId)) selectedId = null;
        render();
        return true;
    } catch (err) {
        setNotice(`Could not load the users: ${err.message}`);
        render();
        return false;
    }
}

function matches(u, query) {
    if (roleSelect.value !== "all" && u.role !== roleSelect.value) return false;
    if (statusSelect.value !== "all" && u.status !== statusSelect.value) return false;
    if (!query) return true;
    const q = query.toLowerCase();
    return [u.name, u.username, u.student_id, u.email, u.program, u.role_label, u.status]
        .some(f => String(f).toLowerCase().includes(q));
}

function render() {
    const visible = users.filter(u => matches(u, searchInput.value.trim()));
    body.textContent = "";
    for (const u of visible) {
        const tr = document.createElement("tr");
        tr.className = (u.id === selectedId ? "selected " : "") + (u.status === "Suspended" ? "suspended" : "");
        [u.name, u.username, u.student_id, u.email, u.program, u.role_label, u.status].forEach(value => {
            const td = document.createElement("td");
            td.textContent = value;
            td.title = String(value);
            tr.appendChild(td);
        });
        tr.addEventListener("click", () => { selectedId = u.id; render(); });
        tr.addEventListener("dblclick", () => { selectedId = u.id; openUserModal("edit"); });
        body.appendChild(tr);
    }
    $("emptyState").hidden = visible.length > 0;
}

searchInput.addEventListener("input", render);
roleSelect.addEventListener("change", render);
statusSelect.addEventListener("change", render);

$("refreshBtn").addEventListener("click", async () => {
    const ok = await loadUsers();
    toast(ok ? "User list refreshed." : "Could not reach the server.", !ok);
});

// ===================== ADD / EDIT USER =====================
const userModal = $("userModal");

function openUserModal(mode) {
    modalMode = mode;
    $("userError").hidden = true;
    $("userForm").reset();

    if (mode === "edit") {
        const u = selected();
        if (!u) return toast("Select a user first.", true);
        $("userModalTitle").textContent = "Edit User";
        $("uName").value = u.full_name;
        $("uEmail").value = u.email;
        $("uEmail").disabled = true;
        $("uRole").value = u.role;
        $("uPasswordLabel").textContent = "New Password (leave blank to keep the current one)";
    } else {
        $("userModalTitle").textContent = "Add User";
        $("uEmail").disabled = false;
        $("uRole").value = "regular";
        $("uPasswordLabel").textContent = "Password";
    }
    userModal.hidden = false;
    $("uName").focus();
}

$("addBtn").addEventListener("click", () => openUserModal("add"));
$("editBtn").addEventListener("click", () => openUserModal("edit"));
$("userCancel").addEventListener("click", () => { userModal.hidden = true; });
userModal.addEventListener("mousedown", e => { if (e.target === userModal) userModal.hidden = true; });

$("userForm").addEventListener("submit", async e => {
    e.preventDefault();
    const err = $("userError");
    err.hidden = true;

    const name = $("uName").value.trim();
    const email = $("uEmail").value.trim().toLowerCase();
    const role = $("uRole").value;
    const password = $("uPassword").value;

    if (!name) return showError(err, "Please enter the user's full name.");
    if (modalMode === "add") {
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return showError(err, "Please enter a valid email address.");
        if (password.length < MIN_PASSWORD) return showError(err, `Password must be at least ${MIN_PASSWORD} characters.`);
    } else if (password && password.length < MIN_PASSWORD) {
        return showError(err, `Password must be at least ${MIN_PASSWORD} characters.`);
    }

    $("userSubmit").disabled = true;
    try {
        if (modalMode === "add") {
            await api(API.add, { full_name: name, email, role, password });
        } else {
            await api(API.update, { user_id: selectedId, full_name: name, role, password });
        }
        userModal.hidden = true;
        await loadUsers();
        if (modalMode === "add") {
            const created = users.find(u => u.email === email);
            if (created) selectedId = created.id;
            render();
        }
        toast(modalMode === "add" ? "User added." : "User updated.");
    } catch (ex) {
        showError(err, ex.message);
    } finally {
        $("userSubmit").disabled = false;
    }
});

// ===================== CHANGE PASSWORD =====================
const passwordModal = $("passwordModal");

$("passwordBtn").addEventListener("click", () => {
    const u = selected();
    if (!u) return toast("Select a user first.", true);
    $("passwordUser").textContent = `Set a new password for ${u.name} (${u.email}).`;
    $("passwordForm").reset();
    $("passwordError").hidden = true;
    passwordModal.hidden = false;
    $("newPassword").focus();
});
$("passwordCancel").addEventListener("click", () => { passwordModal.hidden = true; });
passwordModal.addEventListener("mousedown", e => { if (e.target === passwordModal) passwordModal.hidden = true; });

$("passwordForm").addEventListener("submit", async e => {
    e.preventDefault();
    const err = $("passwordError");
    err.hidden = true;
    const u = selected();
    if (!u) { passwordModal.hidden = true; return; }

    const pw = $("newPassword").value;
    if (pw.length < MIN_PASSWORD) return showError(err, `Password must be at least ${MIN_PASSWORD} characters.`);
    if (pw !== $("confirmPassword").value) return showError(err, "The passwords do not match.");

    $("passwordSubmit").disabled = true;
    try {
        await api(API.changePassword, { user_id: u.id, password: pw });
        passwordModal.hidden = true;
        toast(`Password updated for ${u.name}.`);
    } catch (ex) {
        showError(err, ex.message);
    } finally {
        $("passwordSubmit").disabled = false;
    }
});

// ===================== TOGGLE STATUS =====================
$("toggleBtn").addEventListener("click", async () => {
    const u = selected();
    if (!u) return toast("Select a user first.", true);
    $("toggleBtn").disabled = true;
    try {
        const res = await api(API.toggle, { user_id: u.id });
        await loadUsers();
        toast(`${u.name} is now ${res.status}.`);
    } catch (ex) {
        toast(ex.message, true);
    } finally {
        $("toggleBtn").disabled = false;
    }
});

// ===================== DELETE =====================
const confirmModal = $("confirmModal");

$("deleteBtn").addEventListener("click", () => {
    const u = selected();
    if (!u) return toast("Select a user first.", true);
    $("confirmText").textContent = `Delete the account of ${u.name} (${u.email})? This cannot be undone.`;
    confirmModal.hidden = false;
});
$("confirmCancel").addEventListener("click", () => { confirmModal.hidden = true; });
confirmModal.addEventListener("mousedown", e => { if (e.target === confirmModal) confirmModal.hidden = true; });

$("confirmOk").addEventListener("click", async () => {
    const u = selected();
    if (!u) { confirmModal.hidden = true; return; }
    $("confirmOk").disabled = true;
    try {
        await api(API.remove, { user_id: u.id });
        selectedId = null;
        confirmModal.hidden = true;
        await loadUsers();
        toast("User deleted.");
    } catch (ex) {
        confirmModal.hidden = true;
        toast(ex.message, true);
    } finally {
        $("confirmOk").disabled = false;
    }
});

// ===================== RESET REQUESTS =====================
const resetsModal = $("resetsModal");

function fmtTime(epochSeconds) {
    return new Date(epochSeconds * 1000).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function renderResets() {
    const tbody = $("resetsBody");
    tbody.textContent = "";
    for (const r of resets) {
        const tr = document.createElement("tr");
        if (r.email === selectedResetEmail) tr.classList.add("selected");
        [r.full_name || "—", r.email, fmtTime(r.requested_at), r.expired ? "Expired" : "Pending"].forEach((value, i) => {
            const td = document.createElement("td");
            td.textContent = value;
            if (r.expired && i === 3) td.classList.add("expired");
            tr.appendChild(td);
        });
        tr.addEventListener("click", () => { selectedResetEmail = r.email; renderResets(); });
        tbody.appendChild(tr);
    }
    $("resetsEmpty").hidden = resets.length > 0;
}

async function loadResets() {
    try {
        const data = await api(API.resets);
        resets = (data && data.requests) || [];
        if (!resets.some(r => r.email === selectedResetEmail)) selectedResetEmail = null;
        renderResets();
    } catch (ex) {
        showError($("resetsError"), ex.message);
    }
}

$("resetsBtn").addEventListener("click", async () => {
    $("resetsError").hidden = true;
    $("resetPassword").value = "";
    selectedResetEmail = null;
    resetsModal.hidden = false;
    await loadResets();
});
$("resetsClose").addEventListener("click", () => { resetsModal.hidden = true; });
resetsModal.addEventListener("mousedown", e => { if (e.target === resetsModal) resetsModal.hidden = true; });

$("resetsApply").addEventListener("click", async () => {
    const err = $("resetsError");
    err.hidden = true;
    if (!selectedResetEmail) return showError(err, "Select a request first.");
    const pw = $("resetPassword").value;
    if (pw && pw.length < MIN_PASSWORD) return showError(err, `Password must be at least ${MIN_PASSWORD} characters.`);

    $("resetsApply").disabled = true;
    try {
        await api(API.resolveReset, { email: selectedResetEmail, new_password: pw });
        $("resetPassword").value = "";
        toast(pw ? "Password updated and request cleared." : "Request cleared.");
        await loadResets();
    } catch (ex) {
        showError(err, ex.message);
    } finally {
        $("resetsApply").disabled = false;
    }
});

// Escape closes any open modal
document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
        userModal.hidden = true;
        confirmModal.hidden = true;
        resetsModal.hidden = true;
        passwordModal.hidden = true;
    }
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
loadUsers();