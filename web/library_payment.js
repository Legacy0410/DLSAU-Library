/* ===== Configuration ===== */
/* DEMO_MODE reads and saves fines in this browser (librarydb.js) and does NOT charge anything.
   Set DEMO_MODE = false and point API_URL at your backend, which must talk to a real payment provider. */
const DEMO_MODE = false;
const API_URL = "/api";
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "user_dashboard.html";

/* ===== Helpers ===== */
const $ = (id) => document.getElementById(id);

async function post(path, body) {
    const res = await fetch(API_URL + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (res.status === 401) { window.location.replace(LOGIN_PAGE); throw new Error("Please sign in again."); }
    return res.json();
}

/* ===== Backend calls ===== */
const api = {
    // -> { fines: [...], accruing: [...], payments: [...] }
    async getOverview(email) {
        if (!DEMO_MODE) return post("/student/fines/overview", { email });
        return {
            fines: LibraryDB.getFines(email),
            accruing: LibraryDB.getAccruing(email),
            payments: LibraryDB.getPayments(email),
        };
    },
    // -> { success, fine } or { success: false, msg }
    async returnOverdue(email, bookCode) {
        if (!DEMO_MODE) return post("/student/fines/return", { email, book_code: bookCode });
        return LibraryDB.returnOverdue(email, bookCode);
    },
    // -> { success, payment: { ref, method, paid_on, total, items } } or { success: false, msg }
    async pay(email, fineIds, method) {
        if (!DEMO_MODE) return post("/student/fines/pay", { email, fine_ids: fineIds, method });
        return LibraryDB.payFines(email, fineIds, method);
    },
};

/* ===== Dialogs ===== */
const ICONS = { info: "ℹ️", warning: "⚠️", error: "❌" };
function showAlert(type, title, text) {
    return new Promise((resolve) => {
        $("alertIcon").textContent = ICONS[type];
        $("alertTitle").textContent = title;
        $("alertText").textContent = text;
        $("alertOverlay").hidden = false;
        $("alertOk").focus();
        $("alertOk").onclick = () => { $("alertOverlay").hidden = true; resolve(); };
    });
}
const messagebox = {
    showinfo: (t, m) => showAlert("info", t, m),
    showwarning: (t, m) => showAlert("warning", t, m),
    showerror: (t, m) => showAlert("error", t, m),
};

function askConfirm(title, text, yesLabel = "Confirm") {
    return new Promise((resolve) => {
        $("confirmTitle").textContent = title;
        $("confirmText").textContent = text;
        $("confirmYes").textContent = yesLabel;
        $("confirmOverlay").hidden = false;
        $("confirmYes").focus();
        const done = (v) => { $("confirmOverlay").hidden = true; resolve(v); };
        $("confirmYes").onclick = () => done(true);
        $("confirmNo").onclick = () => done(false);
    });
}
document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("confirmOverlay").hidden) $("confirmNo").click();
    else if (!$("payOverlay").hidden && !$("payForm").hidden) closePay();
});

/* ===== Session ===== */
let loggedInEmail = "";
try { loggedInEmail = sessionStorage.getItem("session_user") || ""; } catch (_) { }
if (!loggedInEmail) {
    if (DEMO_MODE) loggedInEmail = "student@example.com";
    else window.location.replace(LOGIN_PAGE);
}

/* ===== Fade, header buttons ===== */
function fadeOutThen(cb) {
    $("app").classList.add("hidden");
    setTimeout(cb, 400);
}
$("backBtn").addEventListener("click", () => fadeOutThen(() => { window.location.href = DASHBOARD_PAGE; }));
$("exitBtn").addEventListener("click", () => window.close()); // Only works if the tab was opened by a script
window.addEventListener("pageshow", (e) => { if (e.persisted) $("app").classList.remove("hidden"); });

/* ===== Formatting ===== */
const peso = (n) => `₱${Number(n).toLocaleString("en-US")}`;
function formatDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return "—";
    return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

/* ===== State + rendering ===== */
let data = { fines: [], accruing: [], payments: [] };
let finePerDay = 5;
let tab = "outstanding";

const unpaid = () => data.fines.filter((f) => f.status === "unpaid");

function renderSummary() {
    const payable = unpaid().reduce((t, f) => t + f.amount, 0);
    const growing = data.accruing.reduce((t, a) => t + a.amount, 0);
    const total = payable + growing;
    const paid = data.payments.reduce((t, p) => t + p.total, 0);

    $("balAmount").textContent = peso(total);
    $("balanceCard").classList.toggle("owing", total > 0);

    let note;
    if (total === 0) note = "You're all caught up. Nothing to pay right now.";
    else if (growing > 0) note = `${peso(payable)} payable now. ${peso(growing)} is still growing on overdue books. Return them to stop the fine.`;
    else note = `${unpaid().length} unpaid fine${unpaid().length === 1 ? "" : "s"} waiting for payment.`;
    $("balNote").textContent = note;

    $("payAllBtn").disabled = payable === 0;
    $("payAllBtn").textContent = payable > 0 ? `Pay ${peso(payable)}` : "Pay All";
    $("statOverdue").textContent = data.accruing.length;
    $("statPaid").textContent = peso(paid);
}

function emptyState(big, small) {
    const d = el("div", "empty");
    d.appendChild(el("div", "big", big));
    d.appendChild(el("div", "small", small));
    return d;
}

function renderList() {
    $("tabOut").classList.toggle("active", tab === "outstanding");
    $("tabHist").classList.toggle("active", tab === "history");
    const host = $("list");
    host.textContent = "";

    if (tab === "outstanding") {
        const growing = data.accruing;
        const fines = unpaid().sort((a, b) => b.created_on.localeCompare(a.created_on));
        if (!growing.length && !fines.length) {
            host.appendChild(emptyState("🎉 No outstanding fines!", "Borrow responsibly and return on time to keep it that way."));
            return;
        }
        growing.forEach((a) => host.appendChild(accruingCard(a)));
        fines.forEach((f) => host.appendChild(fineCard(f)));
    } else {
        if (!data.payments.length) {
            host.appendChild(emptyState("No payments yet", "Your payment history will show up here."));
            return;
        }
        data.payments.forEach((p) => host.appendChild(paymentCard(p)));
    }
}

function baseCard(iconText, iconCls, title, reason, meta) {
    const card = el("div", "item");
    card.appendChild(el("div", "ico " + iconCls, iconText));
    const info = el("div", "info");
    info.appendChild(el("div", "title", title));
    info.appendChild(el("div", "reason", reason));
    if (meta) info.appendChild(el("div", "meta", meta));
    card.appendChild(info);
    return card;
}

function button(text, cls, onClick) {
    const b = el("button", "btn " + cls, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
}

// An overdue book the student still has: fine keeps growing until it is returned
function accruingCard(a) {
    const card = baseCard("⏰", "red", a.book_title,
        `Overdue by ${a.days_late} day${a.days_late === 1 ? "" : "s"} · ${peso(finePerDay)} per day, still growing`,
        `Due ${formatDate(a.due_date)} · ${a.book_code}`);
    const right = el("div", "right");
    right.appendChild(el("span", "badge over", "Still borrowed"));
    right.appendChild(el("div", "amount red", peso(a.amount)));
    right.appendChild(button("Return Book", "dark", () => onReturn(a)));
    card.appendChild(right);
    return card;
}

function fineCard(f) {
    const damaged = f.kind === "damaged";
    const card = baseCard(damaged ? "🛠️" : "📚", "amber", f.book_title, f.reason, `Issued ${formatDate(f.created_on)} · ${f.book_code}`);
    const right = el("div", "right");
    right.appendChild(el("span", "badge unpaid", "Unpaid"));
    right.appendChild(el("div", "amount", peso(f.amount)));
    right.appendChild(button("Pay", "", () => openPay([f])));
    card.appendChild(right);
    return card;
}

function paymentCard(p) {
    const n = p.items.length;
    const first = p.items[0].book_title;
    const card = baseCard("🧾", "", n === 1 ? first : `${first} + ${n - 1} more`,
        `${p.method} · ${formatDate(p.paid_on)}`, `Reference ${p.ref}`);
    const right = el("div", "right");
    right.appendChild(el("span", "badge paid", "Paid"));
    right.appendChild(el("div", "amount", peso(p.total)));
    right.appendChild(button("Receipt", "ghost", () => downloadReceipt(p)));
    card.appendChild(right);
    return card;
}

/* ===== Return an overdue book ===== */
let busy = false;
async function onReturn(a) {
    if (busy) return;
    const yes = await askConfirm("Return this book?",
        `"${a.book_title}" will be marked as returned and its fine of ${peso(a.amount)} will be added to your unpaid fines.`, "Return Book");
    if (!yes) return;
    busy = true;
    try {
        const r = await api.returnOverdue(loggedInEmail, a.book_code);
        if (r.success) {
            await load();
            await messagebox.showinfo("Book Returned", `The fine of ${peso(r.fine.amount)} is now ready for payment.`);
        } else {
            await messagebox.showwarning("Cannot Return", r.msg || "This book could not be returned.");
        }
    } catch (e) {
        await messagebox.showerror("Error", `An error occurred: ${e}`);
    } finally {
        busy = false;
    }
}

/* ===== Payment dialog ===== */
let payItems = [];
let lastPayment = null;

function openPay(items) {
    if (!items.length) return;
    payItems = items;
    const total = items.reduce((t, f) => t + f.amount, 0);

    const sum = $("paySummary");
    sum.textContent = "";
    items.forEach((f) => {
        const line = el("div", "line");
        line.appendChild(el("span", "", `${f.book_title} · ${f.reason}`));
        line.appendChild(el("span", "", peso(f.amount)));
        sum.appendChild(line);
    });
    const t = el("div", "line total");
    t.appendChild(el("span", "", "Total"));
    t.appendChild(el("span", "", peso(total)));
    sum.appendChild(t);

    $("payConfirm").textContent = `Pay ${peso(total)}`;
    $("payConfirm").disabled = false;
    $("payNote").textContent = DEMO_MODE ? "Demo mode: no real payment is made." : "";
    $("payForm").hidden = false;
    $("paySuccess").hidden = true;
    $("payOverlay").hidden = false;
    $("payConfirm").focus();
}
function closePay() { $("payOverlay").hidden = true; }

$("payCancel").addEventListener("click", closePay);
$("successClose").addEventListener("click", closePay);
$("payAllBtn").addEventListener("click", () => openPay(unpaid()));

$("payConfirm").addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    $("payConfirm").disabled = true;
    try {
        const method = document.querySelector('input[name="method"]:checked').value;
        const r = await api.pay(loggedInEmail, payItems.map((f) => f.id), method);
        if (r.success) {
            lastPayment = r.payment;
            $("successText").textContent = `${peso(r.payment.total)} paid via ${r.payment.method}. Reference: ${r.payment.ref}`;
            $("payForm").hidden = true;
            $("paySuccess").hidden = false;
            await load();
        } else {
            closePay();
            await messagebox.showwarning("Payment Failed", r.msg || "The payment could not be completed.");
            await load();
        }
    } catch (e) {
        closePay();
        await messagebox.showerror("Error", `An error occurred: ${e}`);
    } finally {
        busy = false;
        $("payConfirm").disabled = false;
    }
});

/* ===== Receipt ===== */
function downloadReceipt(p) {
    const lines = [
        "ALIW LIBRARY SYSTEM",
        "Payment Receipt",
        "=".repeat(48),
        `Reference : ${p.ref}`,
        `Student   : ${loggedInEmail}`,
        `Date      : ${formatDate(p.paid_on)}`,
        `Method    : ${p.method}`,
        "-".repeat(48),
    ];
    p.items.forEach((it, i) => {
        lines.push(`${i + 1}. ${it.book_title}`);
        lines.push(`   ${it.reason}   ${peso(it.amount)}`);
    });
    lines.push("-".repeat(48), `TOTAL PAID: ${peso(p.total)}`, "", "Thank you!");
    const blob = new Blob([lines.join("\r\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payment-receipt-${p.ref}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$("receiptBtn").addEventListener("click", () => { if (lastPayment) downloadReceipt(lastPayment); });

/* ===== Tabs, demo bar, loading ===== */
$("tabOut").addEventListener("click", () => { tab = "outstanding"; renderList(); });
$("tabHist").addEventListener("click", () => { tab = "history"; renderList(); });

if (DEMO_MODE) {
    $("demoBar").hidden = false;
    $("sampleBtn").addEventListener("click", async () => {
        if (!LibraryDB.addSampleData(loggedInEmail)) {
            await messagebox.showinfo("Demo", "The sample data has already been added.");
            return;
        }
        tab = "outstanding";
        await load();
    });
}

async function load() {
    data = await api.getOverview(loggedInEmail);
    finePerDay = data.fine_per_day || LibraryDB.FINE_PER_DAY;
    renderSummary();
    renderList();
}

/* ===== Start ===== */
load()
    .catch((e) => messagebox.showerror("Error", `An error occurred: ${e}`))
    .then(() => { $("app").classList.remove("hidden"); });