// ===================== CONFIG =====================
const DASHBOARD_PAGE = "admin_dashboard.html";
const LOGIN_PAGE = "login.html";
const FADE_MS = 350;

// Sidebar (same as the admin dashboard)
const IMG_DIR = "images/";
const FG_COLOR = [16, 49, 43, 255]; // PRIMARY #10312B
const ICON_SIZE = 128;
const CURRENT_PAGE = "student_barrowing.html";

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

const STATUS_LABELS = {
    borrowed: "Borrowed",
    return_requested: "Return Requested",
    overdue: "Overdue",
    returned: "Returned",
};

// ===================== STATE =====================
let records = [];          // every borrowing from the database
let selectedId = null;     // id of the highlighted row
let codeFilter = "";       // set by VERIFY CODE
let confirmAction = null;  // what the confirm modal will do on OK
let editorLoadedId;        // which record the editor panel is currently showing

// ===================== HELPERS =====================
const $ = (id) => document.getElementById(id);

async function api(path, data = {}) {
    const res = await fetch("/api" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(data),
    });
    if (res.status === 401 || res.status === 403) {
        window.location.href = LOGIN_PAGE;
        throw new Error("Not signed in as an administrator.");
    }
    return res.json();
}

// What the table shows for a record
function displayStatus(r) {
    if (r.status === "returned") return "returned";
    if (r.status === "return_requested") return "return_requested";
    return r.overdue ? "overdue" : "borrowed";
}

function studentName(r) {
    return r.full_name || r.email.split("@")[0];
}

let toastTimer;
function toast(msg, isError = false) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.toggle("error", isError);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

function showError(id, msg) {
    const el = $(id);
    el.textContent = msg;
    el.hidden = !msg;
}

function openModal(id) { $(id).hidden = false; }
function closeModal(id) { $(id).hidden = true; }

function selectedRecord() {
    return records.find((r) => r.id === selectedId) || null;
}

// ===================== LOAD & RENDER =====================
async function loadRecords() {
    try {
        const data = await api("/admin/borrowings");
        records = data.borrowings || [];
        if (!records.some((r) => r.id === selectedId)) selectedId = null;
        editorLoadedId = undefined; // reload the editor with fresh data
        render();
    } catch (e) {
        toast("Could not load borrowing records.", true);
    }
}

function visibleRecords() {
    const q = $("searchInput").value.trim().toLowerCase();
    const status = $("statusSelect").value;
    return records.filter((r) => {
        if (codeFilter) {
            if (r.book_code.toLowerCase() !== codeFilter.toLowerCase()) return false;
            if (r.status === "returned") return false;
        }
        if (status !== "all" && displayStatus(r) !== status) return false;
        if (!q) return true;
        const hay = [r.email, studentName(r), r.book_title, r.book_code,
        r.borrowed_on, r.due_date, STATUS_LABELS[displayStatus(r)]].join(" ").toLowerCase();
        return hay.includes(q);
    });
}

function render() {
    const body = $("recordsBody");
    body.innerHTML = "";
    const rows = visibleRecords();

    for (const r of rows) {
        const st = displayStatus(r);
        const tr = document.createElement("tr");
        tr.className = st === "borrowed" ? "" : st;
        if (r.id === selectedId) tr.classList.add("selected");
        const cells = [r.email, studentName(r), "—", r.book_title, r.borrowed_on, r.due_date, STATUS_LABELS[st]];
        cells.forEach((text, i) => {
            const td = document.createElement("td");
            td.textContent = text;
            if (i === 3) td.title = `${r.book_code} · ${r.book_title}`;
            tr.appendChild(td);
        });
        tr.addEventListener("click", () => {
            selectedId = selectedId === r.id ? null : r.id;
            render();
        });
        body.appendChild(tr);
    }
    $("emptyState").hidden = rows.length > 0;

    const notice = $("notice");
    if (codeFilter) {
        notice.textContent = `Showing active loans for book code ${codeFilter}. Press REFRESH to show all records.`;
        notice.hidden = false;
    } else {
        notice.hidden = true;
    }
    renderEditor();
}

// ===================== RECORD EDITOR PANEL =====================
function renderEditor() {
    if (selectedId === editorLoadedId) return;   // keep what the user is typing
    editorLoadedId = selectedId;
    const r = selectedRecord();
    const box = $("statusBox");
    box.className = "status-box";
    showError("editError", "");

    if (!r) {
        $("statusBoxText").innerHTML = "Borrowing Status<br>(Click a record to load)";
        ["fStudentId", "fStudentName", "fBookTitle", "fBookCode", "fBorrowedOn", "dueInput"]
            .forEach((id) => { $(id).value = ""; });
        $("dueInput").disabled = true;
        $("saveDueBtn").disabled = true;
        return;
    }
    const st = displayStatus(r);
    box.classList.add("s-" + st);
    $("statusBoxText").textContent = STATUS_LABELS[st];
    $("fStudentId").value = r.email;
    $("fStudentName").value = studentName(r);
    $("fBookTitle").value = r.book_title;
    $("fBookCode").value = r.book_code;
    $("fBorrowedOn").value = r.borrowed_on;
    $("dueInput").value = r.due_date;
    $("dueInput").disabled = r.status === "returned";
    $("saveDueBtn").disabled = r.status === "returned";
}

// ===================== TOOLBAR =====================
$("searchInput").addEventListener("input", render);
$("statusSelect").addEventListener("change", render);

$("refreshBtn").addEventListener("click", async () => {
    codeFilter = "";
    $("searchInput").value = "";
    $("statusSelect").value = "all";
    await loadRecords();
    toast("Records refreshed.");
});

// ----- Verify code -----
$("verifyBtn").addEventListener("click", () => {
    $("verifyInput").value = "";
    showError("verifyError", "");
    openModal("verifyModal");
    $("verifyInput").focus();
});
$("verifyCancel").addEventListener("click", () => closeModal("verifyModal"));
$("verifyForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const code = $("verifyInput").value.trim();
    if (!code) { showError("verifyError", "Please enter a book code."); return; }
    const active = records.filter((r) =>
        r.book_code.toLowerCase() === code.toLowerCase() && r.status !== "returned");
    if (!active.length) {
        showError("verifyError", `No active loans found for book code ${code}.`);
        return;
    }
    codeFilter = active[0].book_code;
    $("statusSelect").value = "all";
    $("searchInput").value = "";
    selectedId = null;
    closeModal("verifyModal");
    render();
    toast(`${active.length} active loan${active.length === 1 ? "" : "s"} found.`);
});

// ----- Approve return -----
$("approveBtn").addEventListener("click", async () => {
    const r = selectedRecord();
    if (!r) { toast("Select a record first.", true); return; }
    if (r.status !== "return_requested") {
        toast("Only records with a requested return can be approved.", true);
        return;
    }
    try {
        const res = await api("/admin/returns/approve", { borrowing_id: r.id });
        if (res.success) {
            toast("Return approved.");
            await loadRecords();
        } else {
            toast(res.msg || "Could not approve the return.", true);
        }
    } catch (e) {
        toast("Could not reach the server.", true);
    }
});

// ----- Edit / Remove (editor panel) -----
$("saveDueBtn").addEventListener("click", async () => {
    const r = selectedRecord();
    if (!r) return;
    try {
        const res = await api("/admin/borrowings/update-due", {
            borrowing_id: r.id,
            due_date: $("dueInput").value,
        });
        if (res.success) {
            toast("Due date updated.");
            await loadRecords();
        } else {
            showError("editError", res.msg || "Could not update the due date.");
        }
    } catch (e) {
        showError("editError", "Could not reach the server.");
    }
});

$("removeRecordBtn").addEventListener("click", () => {
    const r = selectedRecord();
    if (!r) { toast("Select a record first.", true); return; }
    $("confirmText").textContent =
        `Remove the borrowing record of "${r.book_title}" for ${studentName(r)}? This cannot be undone.`;
    confirmAction = async () => {
        try {
            const res = await api("/admin/borrowings/remove", { borrowing_id: r.id });
            if (res.success) {
                selectedId = null;
                toast("Record removed.");
                await loadRecords();
            } else {
                showError("editError", res.msg || "Could not remove the record.");
            }
        } catch (e) {
            showError("editError", "Could not reach the server.");
        }
    };
    openModal("confirmModal");
});
$("confirmCancel").addEventListener("click", () => { confirmAction = null; closeModal("confirmModal"); });
$("confirmOk").addEventListener("click", async () => {
    const run = confirmAction;
    confirmAction = null;
    closeModal("confirmModal");
    if (run) await run();
});

// Close modals with Escape
document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    ["confirmModal", "verifyModal"].some((id) => {
        if (!$(id).hidden) { closeModal(id); return true; }
        return false;
    });
});

// ===================== NAVIGATION =====================
$("closeBtn").addEventListener("click", (e) => {
    e.preventDefault();
    fadeOutThen(() => { window.location.href = DASHBOARD_PAGE; });
});
window.addEventListener("pageshow", (e) => {
    document.body.classList.remove("fade-out");
    isLaunching = false;
    if (e.persisted) loadRecords();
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

// ===================== START =====================
loadRecords();