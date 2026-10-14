// ===================== CONFIG =====================
const DASHBOARD_PAGE = "admin_dashboard.html";
const LOGIN_PAGE = "login.html";
const FADE_MS = 350;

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
        tr.addEventListener("dblclick", () => { selectedId = r.id; openEdit(); });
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

// ----- Edit / Remove -----
function openEdit() {
    const r = selectedRecord();
    if (!r) { toast("Select a record first.", true); return; }
    const dl = $("editDetails");
    dl.innerHTML = "";
    const details = [
        ["Student", `${studentName(r)} (${r.email})`],
        ["Book", `${r.book_title} (${r.book_code})`],
        ["Borrowed on", r.borrowed_on],
        ["Status", STATUS_LABELS[displayStatus(r)]],
    ];
    for (const [k, v] of details) {
        const dt = document.createElement("dt");
        dt.textContent = k;
        const dd = document.createElement("dd");
        dd.textContent = v;
        dl.append(dt, dd);
    }
    $("dueInput").value = r.due_date;
    $("dueInput").disabled = r.status === "returned";
    $("saveDueBtn").disabled = r.status === "returned";
    showError("editError", "");
    openModal("editModal");
}
$("editBtn").addEventListener("click", openEdit);
$("editCancel").addEventListener("click", () => closeModal("editModal"));

$("saveDueBtn").addEventListener("click", async () => {
    const r = selectedRecord();
    if (!r) return;
    try {
        const res = await api("/admin/borrowings/update-due", {
            borrowing_id: r.id,
            due_date: $("dueInput").value,
        });
        if (res.success) {
            closeModal("editModal");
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
    if (!r) return;
    $("confirmText").textContent =
        `Remove the borrowing record of "${r.book_title}" for ${studentName(r)}? This cannot be undone.`;
    confirmAction = async () => {
        try {
            const res = await api("/admin/borrowings/remove", { borrowing_id: r.id });
            if (res.success) {
                closeModal("editModal");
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
    ["confirmModal", "editModal", "verifyModal"].some((id) => {
        if (!$(id).hidden) { closeModal(id); return true; }
        return false;
    });
});

// ===================== NAVIGATION =====================
$("closeBtn").addEventListener("click", () => {
    document.body.classList.add("fade-out");
    setTimeout(() => { window.location.href = DASHBOARD_PAGE; }, FADE_MS);
});
window.addEventListener("pageshow", (e) => {
    document.body.classList.remove("fade-out");
    if (e.persisted) loadRecords();
});

// ===================== START =====================
loadRecords();