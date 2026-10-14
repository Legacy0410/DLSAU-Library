// ===================== CONFIG =====================
// Route in server.py (POST + JSON)
const API = { list: "/api/admin/fines" };
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "admin_dashboard.html";
const FADE_MS = 350;

const KIND_LABELS = { overdue: "Overdue", damaged: "Damaged" };

// ===================== STATE =====================
let fines = [];

// ===================== ELEMENTS =====================
const $ = id => document.getElementById(id);
const body = $("finesBody");
const searchInput = $("searchInput");

// ===================== HELPERS =====================
function normalize(f) {
    return {
        student_id: "STU-" + String(f.user_id).padStart(4, "0"),
        name: f.full_name || f.email,
        email: f.email,
        title: f.book_title,
        due_date: f.due_date || "—",
        days: f.days_overdue,
        amount: Number(f.amount).toFixed(2),
        paid: f.status === "paid",
        status_label: `${f.status === "paid" ? "Paid" : "Unpaid"} | ${KIND_LABELS[f.kind] || f.kind}`,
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
            $("policyText").textContent = `Track outstanding & paid fines. Policy: ₱${data.fine_per_day}/day overdue.`;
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

function render() {
    const visible = fines.filter(f => matches(f, searchInput.value.trim()));
    body.textContent = "";
    for (const f of visible) {
        const tr = document.createElement("tr");
        tr.className = f.paid ? "paid" : "unpaid";
        [f.student_id, f.name, f.title, f.due_date, f.days, f.amount, f.status_label].forEach(value => {
            const td = document.createElement("td");
            td.textContent = value;
            td.title = String(value);
            tr.appendChild(td);
        });
        body.appendChild(tr);
    }
    $("emptyState").hidden = visible.length > 0;
}

searchInput.addEventListener("input", render);

$("refreshBtn").addEventListener("click", async () => {
    const ok = await loadFines();
    toast(ok ? "Fines refreshed." : "Could not reach the server.", !ok);
});

// ===================== NAVIGATION =====================
$("closeBtn").addEventListener("click", () => {
    document.body.classList.add("fade-out");
    setTimeout(() => { window.location.href = DASHBOARD_PAGE; }, FADE_MS);
});
window.addEventListener("pageshow", () => document.body.classList.remove("fade-out"));

// ===================== INIT =====================
loadFines();