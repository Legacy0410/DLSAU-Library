// ===================== CONFIG =====================
// Routes in server.py (all of them are POST + JSON)
const API = {
    list: "/api/books",
    add: "/api/admin/books/add",
    remove: "/api/admin/books/remove",
    update: "/api/admin/books/update",
};
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "admin_dashboard.html";
const FADE_MS = 350;

// ===================== STATE =====================
let books = [];            // { book_code, author, title, category, year, total_copies, available_copies, cover }
let selectedCode = null;

// ===================== ELEMENTS =====================
const $ = id => document.getElementById(id);
const booksBody = $("booksBody");
const emptyState = $("emptyState");
const searchInput = $("searchInput");
const columnSelect = $("columnSelect");
const removeBtn = $("removeBtn");
const removeWrap = $("removeWrap");
const saveBtn = $("saveBtn");

// Editor fields the librarian can change (Book Code and Available Copies stay locked)
const EDIT_IDS = ["fAuthor", "fTitle", "fCategory", "fYear", "fTotal"];

// Placeholder shown in the cover box when no book is selected
const EMPTY_COVER_HTML = '<svg class="cover-icon" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></svg><strong>No book selected</strong><br>Choose a book from the list to view or edit its details.';

// ===================== HELPERS =====================
function normalize(b) {
    return {
        book_code: String(b.book_code ?? ""),
        author: b.author_name ?? "",
        title: b.book_title ?? "",
        category: b.category ?? "",
        year: b.publication_year ?? "",
        total_copies: Number(b.total_copies ?? 0),
        available_copies: Number(b.available_copies ?? 0),
        cover: b.cover ?? "",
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
    toastTimer = setTimeout(() => { t.hidden = true; }, 3000);
}

function setNotice(message) {
    const n = $("notice");
    n.textContent = message || "";
    n.hidden = !message;
}

// ===================== LOAD & RENDER =====================
async function loadBooks() {
    try {
        const data = await api(API.list);
        books = (Array.isArray(data) ? data : []).map(normalize);
        setNotice("");
        if (selectedCode && !books.some(b => b.book_code === selectedCode)) clearEditor();
        render();
        return true;
    } catch (err) {
        setNotice(`Could not load the inventory: ${err.message}`);
        render();
        return false;
    }
}

function matches(book, query, column) {
    if (!query) return true;
    const q = query.toLowerCase();
    const fields = column === "all"
        ? [book.book_code, book.author, book.title, book.category, book.year]
        : [book[column]];
    return fields.some(f => String(f ?? "").toLowerCase().includes(q));
}

function render() {
    const query = searchInput.value.trim();
    const column = columnSelect.value;
    const visible = books.filter(b => matches(b, query, column));

    booksBody.textContent = "";
    for (const b of visible) {
        const tr = document.createElement("tr");
        tr.dataset.code = b.book_code;
        if (b.book_code === selectedCode) tr.classList.add("selected");
        if (b.available_copies <= 0) tr.classList.add("no-stock");

        const cells = [b.book_code, b.author, b.title, b.category, b.year, `${b.available_copies}/${b.total_copies}`];
        cells.forEach((value, i) => {
            const td = document.createElement("td");
            td.textContent = value;
            td.title = String(value);
            if (i >= 4) td.classList.add("center");
            tr.appendChild(td);
        });
        tr.addEventListener("click", () => selectBook(b.book_code));
        booksBody.appendChild(tr);
    }
    emptyState.hidden = visible.length > 0;
}

// ===================== EDITOR (RECORD DATA) =====================
function selectBook(code) {
    selectedCode = code;
    const b = books.find(x => x.book_code === code);
    if (!b) return;

    EDIT_IDS.forEach(id => { $(id).disabled = false; });
    $("fCode").value = b.book_code;
    $("fAuthor").value = b.author;
    $("fTitle").value = b.title;
    $("fCategory").value = b.category;
    $("fYear").value = b.year;
    $("fTotal").value = b.total_copies;
    $("fAvail").value = b.available_copies;

    const img = $("coverImg");
    if (b.cover) {
        img.onerror = () => { img.hidden = true; $("coverText").hidden = false; $("coverText").innerHTML = "Book Cover<br>(No image available)"; };
        img.onload = () => { img.hidden = false; $("coverText").hidden = true; };
        img.src = b.cover;
    } else {
        img.hidden = true;
        $("coverText").hidden = false;
        $("coverText").innerHTML = "Book Cover<br>(No image available)";
    }

    removeBtn.disabled = false;
    removeWrap.title = "";
    updateSaveState();
    render();
}

function clearEditor() {
    selectedCode = null;
    ["fCode", "fAuthor", "fTitle", "fCategory", "fYear", "fTotal", "fAvail"].forEach(id => { $(id).value = ""; });
    EDIT_IDS.forEach(id => { $(id).disabled = true; });
    $("coverImg").hidden = true;
    $("coverText").hidden = false;
    $("coverText").innerHTML = EMPTY_COVER_HTML;
    saveBtn.disabled = true;
    removeBtn.disabled = true;
    removeWrap.title = "Select a book first";
}

// ----- editing the selected book -----
// Values currently typed in the editor, in the same shape as the book object
function editorValues() {
    return {
        author: $("fAuthor").value.trim(),
        title: $("fTitle").value.trim(),
        category: $("fCategory").value.trim(),
        year: $("fYear").value.trim(),
        total: $("fTotal").value.trim(),
    };
}

// The Save button is only active when something was actually changed
function updateSaveState() {
    const b = books.find(x => x.book_code === selectedCode);
    if (!b) { saveBtn.disabled = true; return; }
    const v = editorValues();
    saveBtn.disabled = v.author === String(b.author) && v.title === String(b.title) &&
        v.category === String(b.category) && v.year === String(b.year) && v.total === String(b.total_copies);
}

// Copies out on loan stay out, so the available count follows the new total
function previewAvailable() {
    const b = books.find(x => x.book_code === selectedCode);
    const total = parseInt($("fTotal").value, 10);
    if (!b || !Number.isInteger(total)) return;
    $("fAvail").value = total - (b.total_copies - b.available_copies);
}

EDIT_IDS.forEach(id => {
    $(id).addEventListener("input", () => { if (id === "fTotal") previewAvailable(); updateSaveState(); });
    $(id).addEventListener("keydown", e => { if (e.key === "Enter" && !saveBtn.disabled) saveBtn.click(); });
});

saveBtn.addEventListener("click", async () => {
    const b = books.find(x => x.book_code === selectedCode);
    if (!b) return;
    const v = editorValues();
    const total = Number(v.total);
    const year = parseInt(v.year, 10);
    const maxYear = new Date().getFullYear() + 1;
    const out = b.total_copies - b.available_copies;

    let problem = "";
    if (!v.author || !v.title || !v.category) problem = "Please fill in all fields.";
    else if (!/^\d{4}$/.test(v.year) || year < 1000 || year > maxYear) problem = `Enter a valid publication year (1000\u2013${maxYear}).`;
    else if (!Number.isInteger(total) || total < 1 || total > 1000) problem = "Total copies must be a whole number from 1 to 1000.";
    else if (total < out) problem = `Total copies cannot be less than the ${out} cop${out === 1 ? "y" : "ies"} currently borrowed.`;
    if (problem) { toast(problem, true); return; }

    saveBtn.disabled = true;
    try {
        await api(API.update, {
            book_code: b.book_code,
            author_name: v.author,
            book_title: v.title,
            category: v.category,
            publication_year: v.year,
            total_copies: total,
        });
        await loadBooks();
        selectBook(b.book_code);
        toast("Changes saved.");
    } catch (ex) {
        toast(ex.message, true);
        updateSaveState();
    }
});

// ===================== SEARCH / REFRESH =====================
searchInput.addEventListener("input", render);
columnSelect.addEventListener("change", render);
$("refreshBtn").addEventListener("click", async () => {
    const ok = await loadBooks();
    toast(ok ? "Inventory refreshed." : "Could not reach the server.", !ok);
});

// ===================== ADD BOOK =====================
const addModal = $("addModal");
const addForm = $("addForm");

// ----- cover picture (optional) -----
const MAX_COVER_FILE = 5 * 1024 * 1024;   // 5 MB upload limit
const COVER_MAX_W = 600, COVER_MAX_H = 800; // picture is resized to this before sending
let newCover = "";        // data URL of the chosen cover ("" = none)
let coverBusy = false;

function setNewCover(dataUrl) {
    newCover = dataUrl || "";
    const img = $("nCoverImg");
    img.hidden = !newCover;
    if (newCover) img.src = newCover; else img.removeAttribute("src");
    $("nCoverHint").hidden = !!newCover;
    $("nCoverClear").hidden = !newCover;
}

// Reads the picture, shrinks it and returns a JPEG data URL
function fileToCoverDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read that file."));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("That file is not a valid image."));
            img.onload = () => {
                const scale = Math.min(1, COVER_MAX_W / img.width, COVER_MAX_H / img.height);
                const canvas = document.createElement("canvas");
                canvas.width = Math.max(1, Math.round(img.width * scale));
                canvas.height = Math.max(1, Math.round(img.height * scale));
                const ctx = canvas.getContext("2d");
                ctx.fillStyle = "#fff";            // transparent PNGs get a white background
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL("image/jpeg", 0.85));
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}

$("nCover").addEventListener("change", async e => {
    const file = e.target.files[0];
    const err = $("addError");
    err.hidden = true;
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
        err.textContent = "Please choose a JPG, PNG or WEBP image.";
        err.hidden = false; e.target.value = ""; return;
    }
    if (file.size > MAX_COVER_FILE) {
        err.textContent = "The cover picture must be 5 MB or smaller.";
        err.hidden = false; e.target.value = ""; return;
    }
    coverBusy = true;
    try { setNewCover(await fileToCoverDataUrl(file)); }
    catch (ex) { err.textContent = ex.message; err.hidden = false; setNewCover(""); e.target.value = ""; }
    finally { coverBusy = false; }
});
$("nCoverClear").addEventListener("click", () => { setNewCover(""); $("nCover").value = ""; });

function openAddModal() {
    addForm.reset();
    setNewCover("");
    $("nCopies").value = 1;
    $("addError").hidden = true;
    addModal.hidden = false;
    $("nCode").focus();
}
function closeAddModal() { addModal.hidden = true; }

$("addBtn").addEventListener("click", openAddModal);
$("addCancel").addEventListener("click", closeAddModal);
addModal.addEventListener("mousedown", e => { if (e.target === addModal) closeAddModal(); });

addForm.addEventListener("submit", async e => {
    e.preventDefault();
    const err = $("addError");
    err.hidden = true;

    const book = {
        book_code: $("nCode").value.trim().toUpperCase(),
        author_name: $("nAuthor").value.trim(),
        book_title: $("nTitle").value.trim(),
        category: $("nCategory").value.trim(),
        publication_year: $("nYear").value.trim(),
        total_copies: parseInt($("nCopies").value, 10),
    };

    const year = parseInt(book.publication_year, 10);
    const maxYear = new Date().getFullYear() + 1;
    let problem = "";
    if (!book.book_code || !book.author_name || !book.book_title || !book.category) problem = "Please fill in all fields.";
    else if (!/^\d{4}$/.test(book.publication_year) || year < 1000 || year > maxYear) problem = `Enter a valid publication year (1000–${maxYear}).`;
    else if (!Number.isInteger(book.total_copies) || book.total_copies < 1) problem = "Total copies must be at least 1.";
    else if (books.some(b => b.book_code.toUpperCase() === book.book_code)) problem = "That book code already exists.";

    if (!problem && coverBusy) problem = "The cover picture is still loading. Please try again.";
    if (problem) { err.textContent = problem; err.hidden = false; return; }
    if (newCover) book.cover = newCover;

    $("addSubmit").disabled = true;
    try {
        await api(API.add, book);
        closeAddModal();
        await loadBooks();
        selectBook(book.book_code);
        toast("Book added.");
    } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
    } finally {
        $("addSubmit").disabled = false;
    }
});

// ===================== REMOVE BOOK =====================
const confirmModal = $("confirmModal");

removeBtn.addEventListener("click", () => {
    const b = books.find(x => x.book_code === selectedCode);
    if (!b) return;

    if (b.available_copies < b.total_copies) {
        const out = b.total_copies - b.available_copies;
        toast(`Cannot remove: ${out} cop${out === 1 ? "y is" : "ies are"} currently borrowed.`, true);
        return;
    }
    $("confirmText").textContent = `Remove "${b.title}" (${b.book_code}) from the inventory? This cannot be undone.`;
    confirmModal.hidden = false;
});

$("confirmCancel").addEventListener("click", () => { confirmModal.hidden = true; });
confirmModal.addEventListener("mousedown", e => { if (e.target === confirmModal) confirmModal.hidden = true; });

$("confirmOk").addEventListener("click", async () => {
    const code = selectedCode;
    if (!code) { confirmModal.hidden = true; return; }
    $("confirmOk").disabled = true;
    try {
        await api(API.remove, { book_code: code });
        clearEditor();
        await loadBooks();
        toast("Book removed.");
    } catch (ex) {
        toast(ex.message, true);
    } finally {
        $("confirmOk").disabled = false;
        confirmModal.hidden = true;
    }
});

// Escape closes any open modal
document.addEventListener("keydown", e => {
    if (e.key === "Escape") { closeAddModal(); confirmModal.hidden = true; }
});

// ===================== NAVIGATION =====================
$("closeBtn").addEventListener("click", () => {
    document.body.classList.add("fade-out");
    setTimeout(() => { window.location.href = DASHBOARD_PAGE; }, FADE_MS);
});
window.addEventListener("pageshow", () => document.body.classList.remove("fade-out"));

// ===================== SIDEBAR =====================
const IMG_DIR = "images/";
const FG_COLOR = [16, 49, 43, 255];       // icon colour on the sidebar
const ACTIVE_FG_COLOR = [255, 255, 255, 255]; // icon colour on the green "active" item
const ICON_SIZE = 96;
const THIS_PAGE = "book_inventory.html";

const MODULES = [
    { text: "Books Inventory", image_file: "healtheworld.png", page: "book_inventory.html" },
    { text: "Student Borrowing", image_file: "bookborrow1.png", page: "student_barrowing.html" },
    { text: "User Management", image_file: "usermanagement.png", page: "user_management.html" },
    { text: "Fine Management", image_file: "fine.png", page: "fine_management.html" },
];

function goTo(url) {
    document.body.classList.add("fade-out");
    setTimeout(() => { window.location.href = url; }, FADE_MS);
}

// Date shown in the sidebar
$("headerDate").textContent = new Date().toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
});

// Admin name in the sidebar card
function setAdminName(name) {
    $("sideName").textContent = name;
    $("sideAvatar").textContent = (name.trim() || "A")[0].toUpperCase();
}
(async function loadAdminName() {
    try {
        const res = await fetch("/api/student/info", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: "{}",
        });
        const info = await res.json();
        if (info && info.name) setAdminName(info.name);
    } catch (e) { /* keep the default name */ }
})();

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

async function renderSidebarModules() {
    const sideModules = $("sideModules");
    for (const config of MODULES) {
        const isActive = config.page === THIS_PAGE;
        const fg = isActive ? ACTIVE_FG_COLOR : FG_COLOR;
        let icon = await processIcon(IMG_DIR + config.image_file, ICON_SIZE, fg);
        if (!icon) icon = fallbackIcon(config.text, ICON_SIZE, fg);

        const navItem = document.createElement("button");
        navItem.type = "button";
        navItem.className = "nav-item" + (isActive ? " active" : "");
        const navText = document.createElement("span");
        navText.textContent = config.text;
        navItem.append(icon, navText);
        if (isActive) navItem.setAttribute("aria-current", "page");
        else navItem.addEventListener("click", () => goTo(config.page));
        sideModules.appendChild(navItem);
    }
}
renderSidebarModules();

$("signoutBtn").addEventListener("click", async () => {
    try {
        await fetch("/api/logout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: "{}",
        });
    } catch (e) { /* leave anyway */ }
    goTo(LOGIN_PAGE);
});

// ===================== INIT =====================
loadBooks();