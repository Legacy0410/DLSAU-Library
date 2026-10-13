// ===================== CONFIG =====================
// Routes in server.py (all of them are POST + JSON)
const API = {
    list: "/api/admin/users",
    add: "/api/admin/users/add",
    update: "/api/admin/users/update",
    toggle: "/api/admin/users/toggle-status",
    remove: "/api/admin/users/delete",
    resets: "/api/admin/reset-requests",
    resolveReset: "/api/admin/reset-requests/resolve",
};
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "admin_dashboard.html";
const FADE_MS = 350;
const MIN_PASSWORD = 4;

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
    }
});

// ===================== NAVIGATION =====================
$("closeBtn").addEventListener("click", () => {
    document.body.classList.add("fade-out");
    setTimeout(() => { window.location.href = DASHBOARD_PAGE; }, FADE_MS);
});
window.addEventListener("pageshow", () => document.body.classList.remove("fade-out"));

// ===================== INIT =====================
loadUsers();