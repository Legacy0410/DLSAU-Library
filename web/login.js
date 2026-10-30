/* ===== Configuration ===== */
/* The browser cannot read SQLite, hash against the database, or send Gmail SMTP mail.
   Those parts of login.py must run on a server. Until you have one, DEMO_MODE uses
   the fake data below. Set DEMO_MODE = false and point API_URL at your backend. */
const DEMO_MODE = false;
const API_URL = "/api";
const DASHBOARDS = { admin: "admin_dashboard.html", regular: "user_dashboard.html" };

const DEMO_USERS = {
    "admin@example.com": { password: "admin", role: "admin", status: "Active", email: "admin@example.com" },
    "student@example.com": { password: "1234", role: "regular", status: "Active", email: "student@example.com" },
    "banned@example.com": { password: "1234", role: "regular", status: "Suspended", email: "banned@example.com" },
};

/* ===== Helpers ===== */
const $ = (id) => document.getElementById(id);
const entryuser = $("entryuser");
const entrypass = $("entrypass");
const lockout = { count: 0, lockedUntil: null };

/* ===== Inline error helpers (banner + highlighted fields) ===== */
const ERR_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 7v6M12 16.5v.01"/></svg>';

function setBanner(panel, text, general) {
    const banner = panel.querySelector(".banner");
    banner.innerHTML = ERR_ICON + "<span></span>";
    banner.lastChild.textContent = text;
    banner.dataset.general = general ? "1" : "";
    banner.hidden = false;
}

function setFieldError(input, msg) {
    input.classList.add("error");
    const label = document.querySelector(`label[for="${input.id}"]`);
    if (label) label.classList.add("err");
    const err = $(input.id + "Err");
    if (err && msg) {
        err.innerHTML = ERR_ICON + "<span></span>";
        err.lastChild.textContent = msg;
        err.hidden = false;
        (err.dataset.hides || "").split(",").filter(Boolean).forEach((id) => { $(id).hidden = true; });
    }
}

function clearFieldError(input) {
    input.classList.remove("error");
    const label = document.querySelector(`label[for="${input.id}"]`);
    if (label) label.classList.remove("err");
    const err = $(input.id + "Err");
    if (err) {
        err.hidden = true;
        (err.dataset.hides || "").split(",").filter(Boolean).forEach((id) => { $(id).hidden = false; });
    }
}

function clearPanel(panel) {
    panel.querySelectorAll("input").forEach(clearFieldError);
    const banner = panel.querySelector(".banner");
    banner.hidden = true;
    banner.dataset.general = "";
}

function showFieldErrors(panel, problems) {
    // problems: [[input, message], ...]
    problems.forEach(([input, msg]) => setFieldError(input, msg));
    const n = problems.length;
    setBanner(panel, n === 1 ? "Please fix the highlighted field." : `Please fix the ${n} highlighted fields.`);
    problems[0][0].focus();
}

function onFieldInput(el) {
    const panel = el.closest("#panelLogin, #panelRegister");
    const banner = panel.querySelector(".banner");
    if (banner.dataset.general === "1") { clearPanel(panel); return; }
    clearFieldError(el);
    if (!panel.querySelector("input.error")) banner.hidden = true;
}

[entryuser, entrypass].forEach((el) => el.addEventListener("input", () => onFieldInput(el)));

/* ===== Backend calls (replace the demo branch with real fetch calls) ===== */
async function post(path, body) {
    const res = await fetch(API_URL + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    return res.json();
}

const api = {
    // -> { found, suspended, valid, role }
    async login(username, password) {
        if (!DEMO_MODE) return post("/login", { username, password });
        const u = DEMO_USERS[username.toLowerCase()];
        if (!u) return { found: false };
        if (u.status === "Suspended") return { found: true, suspended: true };
        return { found: true, suspended: false, valid: u.password === password, role: u.role };
    },
    // -> { success, msg }
    async register(username, email, idNumber, password) {
        if (!DEMO_MODE) return post("/register", { full_name: username, email, idNumber, password });
        if (DEMO_USERS[username.toLowerCase()] || DEMO_USERS[email.toLowerCase()]) {
            return { success: false, msg: "Username or email is already registered." };
        }
        const u = { password, role: "regular", status: "Active", email, idNumber };
        DEMO_USERS[username.toLowerCase()] = u;
        DEMO_USERS[email.toLowerCase()] = u;
        return { success: true };
    },
    async updatePassword(identifier, newPassword, otp) {
        if (!DEMO_MODE) return post("/forgot/update-password", { identifier, newPassword, otp });
        const u = DEMO_USERS[identifier.toLowerCase()];
        if (!u) return { success: false, msg: "Account not found." };
        u.password = newPassword;
        return { success: true };
    },
};

/* ===== Alert dialog (sweetalert replacement) ===== */
const INFO_ICON = '<svg viewBox="0 0 100 100" width="56" height="56" aria-hidden="true" style="display:block;margin:0 auto"><circle cx="50" cy="50" r="42" fill="#005BAC"/><path d="M42 36a8 8 0 0 1 16 0l-2.2 24a5.8 5.8 0 0 1-11.6 0z" fill="#fff"/><circle cx="50" cy="73" r="6" fill="#fff"/></svg>';
const ICONS = { info: INFO_ICON, warning: "⚠️", error: "❌" };
function showAlert(type, title, text) {
    return new Promise((resolve) => {
        $("alertIcon").innerHTML = ICONS[type];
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

/* ===== Splash and fade in ===== */
$("splashLogo").onerror = () => { $("splashLogo").hidden = true; $("splashFallback").hidden = false; };

function finishLoading() {
    $("splash").remove();
    $("app").classList.remove("hidden");
    entryuser.focus();
}

// Show the splash for a minimum time, then reveal the login screen
setTimeout(finishLoading, 1500);

/* ===== Password toggle, caps lock, shake ===== */
$("toggleBtn").addEventListener("click", () => {
    const hidden = entrypass.type === "password";
    entrypass.type = hidden ? "text" : "password";
    $("eyeOpen").hidden = hidden;
    $("eyeClosed").hidden = !hidden;
});

function checkCapsLock(e) {
    const on = e.getModifierState && e.getModifierState("CapsLock");
    $("capsWarning").hidden = !on;
}

function shake(el) {
    el.classList.remove("shake");
    void el.offsetWidth;
    el.classList.add("shake");
}

[entryuser, entrypass].forEach((el) => {
    el.addEventListener("keyup", checkCapsLock);
    el.addEventListener("keydown", (e) => { if (e.key === "Enter") onLogin(); });
});

/* ===== Login ===== */
async function onLogin() {
    const username = entryuser.value.trim();
    const password = entrypass.value.trim();

    clearPanel($("panelLogin"));
    if (!username || !password) {
        const problems = [];
        if (!username) problems.push([entryuser, "Enter your email."]);
        if (!password) problems.push([entrypass, "Enter your password."]);
        showFieldErrors($("panelLogin"), problems);
        return;
    }

    if (lockout.lockedUntil) {
        const remaining = Math.floor((lockout.lockedUntil - Date.now()) / 1000);
        if (remaining > 0) {
            await messagebox.showerror("Locked Out", `Too many failed attempts. Try again in ${remaining} seconds.`);
            return;
        }
        lockout.lockedUntil = null;
        lockout.count = 0;
    }

    try {
        const r = await api.login(username, password);

        if (r.suspended) {
            await messagebox.showwarning("Account Suspended", "Your account has been suspended.");
            return;
        }

        if (r.found && r.valid) {
            lockout.count = 0;
            lockout.lockedUntil = null;

            try { sessionStorage.setItem("session_user", username); } catch (_) { }

            // Fade out, then open the dashboard for the user's role
            const app = $("app");
            app.classList.add("hidden");
            setTimeout(() => { window.location.href = DASHBOARDS[r.role] || DASHBOARDS.regular; }, 400);
        } else {
            lockout.count += 1;
            if (lockout.count >= 5) {
                lockout.lockedUntil = Date.now() + 30000;
                lockout.count = 0;
            }
            setFieldError(entryuser);
            setFieldError(entrypass);
            setBanner($("panelLogin"), "Incorrect email or password.", true);
            shake(entryuser);
            shake(entrypass.parentElement);
        }
    } catch (e) {
        await messagebox.showerror("Error", `An error occurred: ${e}`);
    }
}
$("loginBtn").addEventListener("click", onLogin);

/* ===== Forgot password ===== */
$("forgotLink").addEventListener("click", (e) => {
    e.preventDefault();
    messagebox.showinfo(
        "Forgot Password",
        "Please go to the librarian to change your password. Bring your School ID as the requirement."
    );
});

/* ===== Tabs: Sign In / Create Account ===== */
const regUser = $("regUser");
const regEmail = $("regEmail");
const regId = $("regId");
const regPass = $("regPass");
const tabBtns = { login: $("tabLogin"), register: $("tabRegister") };
const tabPanels = { login: $("panelLogin"), register: $("panelRegister") };

let currentTab = "login";
let tabSwitchId = 0;

function setTab(name) {
    if (name === currentTab) return;
    const id = ++tabSwitchId;
    const card = $("card");
    const from = tabPanels[currentTab];
    const to = tabPanels[name];
    const dir = name === "register" ? 1 : -1;
    currentTab = name;

    // The tab bar reacts straight away (the indicator slides)
    for (const key of Object.keys(tabBtns)) {
        const on = key === name;
        tabBtns[key].classList.toggle("active", on);
        tabBtns[key].setAttribute("aria-selected", String(on));
    }
    $("tabIndicator").classList.toggle("right", name === "register");
    $("capsWarning").hidden = true;
    clearPanel(tabPanels.login);
    clearPanel(tabPanels.register);

    // Lock the card at its current height, then fade the old form out
    const startH = card.offsetHeight;
    card.style.height = startH + "px";
    card.style.overflow = "hidden";
    from.style.setProperty("--shift", `${-dir * 14}px`);
    from.classList.add("out");

    setTimeout(() => {
        if (id !== tabSwitchId) return;

        // Swap the forms, with the new one starting faded and nudged
        from.hidden = true;
        from.classList.remove("out");
        to.style.setProperty("--shift", `${dir * 14}px`);
        to.classList.add("out");
        to.hidden = false;

        // Measure the new height, then animate the card to it
        card.style.transition = "none";
        card.style.height = "auto";
        const endH = card.offsetHeight;
        card.style.height = startH + "px";
        void card.offsetHeight;
        card.style.transition = "";
        card.style.height = endH + "px";

        // Fade the new form in
        void to.offsetWidth;
        to.classList.remove("out");
        (name === "login" ? entryuser : regUser).focus({ preventScroll: true });

        setTimeout(() => {
            if (id !== tabSwitchId) return;
            card.style.height = "";
            card.style.overflow = "";
        }, 420);
    }, 150);
}
tabBtns.login.addEventListener("click", () => setTab("login"));
tabBtns.register.addEventListener("click", () => setTab("register"));

/* ===== Create account ===== */
$("regToggleBtn").addEventListener("click", () => {
    const hidden = regPass.type === "password";
    regPass.type = hidden ? "text" : "password";
    $("regEyeOpen").hidden = hidden;
    $("regEyeClosed").hidden = !hidden;
});

regPass.addEventListener("input", () => {
    const p = regPass.value;
    let level = 0;
    if (p.length >= 6) level = 1;
    if (p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p)) level = 2;
    if (p.length >= 10 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p)) level = 3;
    $("strength").className = "strength" + (level ? " l" + level : "");
    $("strengthText").textContent = ["Use at least 6 characters.", "Weak password.", "Good password.", "Strong password."][level];
});

// School ID: only accepts Year-00-000000 with a year from 1946 to 2026 and 00 in the middle
function isValidIdPrefix(d) {
    const year = d.slice(0, 4);
    let yearOk = false;
    for (let n = 1946; n <= 2026; n++) {
        if (String(n).startsWith(year)) { yearOk = true; break; }
    }
    if (!yearOk) return false;
    if (d.length >= 5 && d[4] !== "0") return false;
    if (d.length >= 6 && d[5] !== "0") return false;
    return true;
}

regId.addEventListener("input", () => {
    const typed = regId.value.replace(/\D/g, "").slice(0, 12);
    let d = "";
    for (const ch of typed) {
        if (!isValidIdPrefix(d + ch)) break;
        d += ch;
    }
    let out = d.slice(0, 4);
    if (d.length > 4) out += "-" + d.slice(4, 6);
    if (d.length > 6) out += "-" + d.slice(6);
    regId.value = out;
});

[regUser, regEmail, regId, regPass].forEach((el) => {
    el.addEventListener("input", () => onFieldInput(el));
    el.addEventListener("keydown", (e) => { if (e.key === "Enter") onRegister(); });
});

async function onRegister() {
    const username = regUser.value.trim();
    const email = regEmail.value.trim();
    const idNumber = regId.value.trim();
    const password = regPass.value;
    const panel = tabPanels.register;

    clearPanel(panel);
    const problems = [];

    if (!username) problems.push([regUser, "Enter your full name."]);
    else if (!/^[\p{L}\p{M}][\p{L}\p{M} .'’-]{2,49}$/u.test(username)) problems.push([regUser, "Use 3-50 letters, spaces, dots, hyphens or apostrophes."]);

    if (!email) problems.push([regEmail, "Enter your email."]);
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push([regEmail, "Enter a valid email address."]);
    else if (!/^[^\s@]+@dlsau\.edu\.ph$/i.test(email)) problems.push([regEmail, "Use your DLSAU email (must end with @dlsau.edu.ph)."]);

    if (!idNumber) problems.push([regId, "Enter your School ID number."]);
    else if (!/^\d{4}-\d{2}-\d{6}$/.test(idNumber)) problems.push([regId, "Enter your complete School ID number."]);
    else if (Number(idNumber.slice(0, 4)) < 1946 || Number(idNumber.slice(0, 4)) > 2026) problems.push([regId, "Enter a valid School ID number."]);
    else if (idNumber.slice(5, 7) !== "00") problems.push([regId, "Enter a valid School ID number."]);

    if (!password) problems.push([regPass, "Enter a password."]);
    else if (password.length < 6) problems.push([regPass, "Use at least 6 characters."]);

    if (problems.length) {
        showFieldErrors(panel, problems);
        return;
    }

    const btn = $("registerBtn");
    btn.disabled = true;
    try {
        const r = await api.register(username, email, idNumber, password);
        if (r.success) {
            regUser.value = regEmail.value = regId.value = regPass.value = "";
            regPass.dispatchEvent(new Event("input"));
            await messagebox.showinfo("Account Created", "Your account is ready. You can now sign in.");
            setTab("login");
            entryuser.value = email;
            setTimeout(() => entrypass.focus({ preventScroll: true }), 220);
        } else {
            setBanner(tabPanels.register, r.msg || "Could not create your account.", true);
        }
    } catch (e) {
        await messagebox.showerror("Error", `An error occurred: ${e}`);
    } finally {
        btn.disabled = false;
    }
}
$("registerBtn").addEventListener("click", onRegister);

/* ===== Terms of Service / Privacy Policy dialog ===== */
let legalTabId = 0;
function setLegalTab(name) {
    const terms = name === "terms";
    const body = $("legalBody");
    const showing = !$("legalOverlay").hidden;
    const id = ++legalTabId;
    $("legalTabTerms").classList.toggle("active", terms);
    $("legalTabPrivacy").classList.toggle("active", !terms);
    $("legalTabTerms").setAttribute("aria-selected", String(terms));
    $("legalTabPrivacy").setAttribute("aria-selected", String(!terms));
    $("legalIndicator").classList.toggle("right", !terms);
    const swap = () => {
        if (id !== legalTabId) return;
        $("legalTerms").hidden = !terms;
        $("legalPrivacy").hidden = terms;
        $("legalTitle").textContent = terms ? "Terms of Service" : "Privacy Policy";
        body.scrollTop = 0;
        body.classList.remove("swap");
    };
    if (showing) {
        body.classList.add("swap");
        setTimeout(swap, 150);
    } else {
        swap();
    }
}
function openLegal(name) {
    setLegalTab(name);
    $("legalOverlay").hidden = false;
    $("legalClose").focus();
}
function closeLegal() { $("legalOverlay").hidden = true; }

$("termsLink").addEventListener("click", (e) => { e.preventDefault(); openLegal("terms"); });
$("privacyLink").addEventListener("click", (e) => { e.preventDefault(); openLegal("privacy"); });
$("legalTabTerms").addEventListener("click", () => setLegalTab("terms"));
$("legalTabPrivacy").addEventListener("click", () => setLegalTab("privacy"));
$("legalClose").addEventListener("click", closeLegal);
$("legalOverlay").addEventListener("click", (e) => { if (e.target === $("legalOverlay")) closeLegal(); });
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("legalOverlay").hidden) closeLegal();
});

/* ===== Interactive floating books background ===== */
(function initBackground() {
    const canvas = $("bgCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const INK = "#1f5a3d";
    const COVERS = ["#2f7a4f", "#4f9a6b", "#6fae85", "#d9c98a", "#8cc09d"];
    const PAPER = ["#fbf6e3", "#f3ecd0", "#f5efd6"];
    const KINDS = ["book", "book", "open", "page", "bookmark", "leaf"];
    const REPEL_DIST = 150;

    const mouse = { x: -9999, y: -9999 };
    const parallax = { x: 0, y: 0, tx: 0, ty: 0 };
    let w = 0, h = 0, dpr = 1, items = [], running = true;

    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

    function makeItem(spawnBelow) {
        const depth = 0.6 + Math.random() * 0.9;
        return {
            kind: pick(KINDS),
            x: Math.random() * w,
            y: spawnBelow ? h + 60 : Math.random() * h,
            vx: (Math.random() - 0.5) * 0.15,
            vy: -(0.08 + Math.random() * 0.22) * depth,
            ox: 0,
            oy: 0,
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.006,
            size: (26 + Math.random() * 26) * depth,
            depth,
            cover: pick(COVERS),
            paper: pick(PAPER),
            phase: Math.random() * Math.PI * 2,
        };
    }

    function resize() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        w = window.innerWidth;
        h = window.innerHeight;
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const count = Math.max(12, Math.min(34, Math.round((w * h) / 28000)));
        items = Array.from({ length: count }, () => makeItem(false));
        if (reduceMotion) draw(0);
    }

    /* ----- shape drawing (local coordinates, centered on 0,0) ----- */
    function stroke() {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.lineJoin = "round";
        ctx.stroke();
    }

    function drawBook(s, it) {
        const bw = s * 1.2, bh = s * 0.8;
        ctx.beginPath();
        ctx.rect(-bw / 2, -bh / 2, bw, bh);
        ctx.fillStyle = it.cover;
        ctx.fill();
        stroke();
        // page block
        ctx.beginPath();
        ctx.rect(-bw / 2 + bw * 0.1, -bh / 2 + bh * 0.14, bw * 0.86, bh * 0.72);
        ctx.fillStyle = it.paper;
        ctx.fill();
        stroke();
        // page lines
        ctx.beginPath();
        ctx.moveTo(-bw / 2 + bw * 0.18, -bh * 0.1);
        ctx.lineTo(bw / 2 - bw * 0.06, -bh * 0.1);
        ctx.moveTo(-bw / 2 + bw * 0.18, bh * 0.1);
        ctx.lineTo(bw / 2 - bw * 0.06, bh * 0.1);
        ctx.strokeStyle = "#d9cf9f";
        ctx.lineWidth = 1;
        ctx.stroke();
        // spine line
        ctx.beginPath();
        ctx.moveTo(-bw / 2 + bw * 0.06, -bh / 2);
        ctx.lineTo(-bw / 2 + bw * 0.06, bh / 2);
        stroke();
    }

    function drawOpen(s, it) {
        const hw = s * 0.7, hh = s * 0.4;
        ctx.beginPath();
        ctx.moveTo(-hw, -hh * 0.6);
        ctx.quadraticCurveTo(-hw / 2, -hh, 0, -hh * 0.6);
        ctx.quadraticCurveTo(hw / 2, -hh, hw, -hh * 0.6);
        ctx.lineTo(hw, hh * 0.7);
        ctx.quadraticCurveTo(hw / 2, hh * 0.3, 0, hh * 0.7);
        ctx.quadraticCurveTo(-hw / 2, hh * 0.3, -hw, hh * 0.7);
        ctx.closePath();
        ctx.fillStyle = it.paper;
        ctx.fill();
        stroke();
        // center fold
        ctx.beginPath();
        ctx.moveTo(0, -hh * 0.6);
        ctx.lineTo(0, hh * 0.7);
        stroke();
        // text lines
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
            const y = -hh * 0.3 + i * hh * 0.3;
            ctx.moveTo(-hw * 0.85, y); ctx.lineTo(-hw * 0.15, y);
            ctx.moveTo(hw * 0.15, y); ctx.lineTo(hw * 0.85, y);
        }
        ctx.strokeStyle = "#4f9a6b";
        ctx.lineWidth = 1.2;
        ctx.stroke();
    }

    function drawPage(s, it) {
        const pw = s * 0.7, ph = s * 0.9;
        ctx.beginPath();
        ctx.rect(-pw / 2, -ph / 2, pw, ph);
        ctx.fillStyle = it.paper;
        ctx.fill();
        stroke();
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
            const y = -ph * 0.3 + i * ph * 0.2;
            ctx.moveTo(-pw * 0.32, y);
            ctx.lineTo(i === 3 ? 0 : pw * 0.32, y);
        }
        ctx.strokeStyle = "#4f9a6b";
        ctx.lineWidth = 1.2;
        ctx.stroke();
    }

    function drawBookmark(s, it) {
        const bw = s * 0.22, bh = s * 0.9;
        ctx.beginPath();
        ctx.moveTo(-bw, -bh / 2);
        ctx.lineTo(bw, -bh / 2);
        ctx.lineTo(bw, bh / 2);
        ctx.lineTo(0, bh / 2 - bw * 1.2);
        ctx.lineTo(-bw, bh / 2);
        ctx.closePath();
        ctx.fillStyle = it.cover;
        ctx.fill();
        stroke();
    }

    function drawLeaf(s, it) {
        const l = s * 0.6;
        ctx.beginPath();
        ctx.moveTo(0, -l);
        ctx.quadraticCurveTo(l * 0.7, -l * 0.2, 0, l);
        ctx.quadraticCurveTo(-l * 0.7, -l * 0.2, 0, -l);
        ctx.fillStyle = it.cover === "#d9c98a" ? "#6fae85" : it.cover;
        ctx.fill();
        stroke();
        ctx.beginPath();
        ctx.moveTo(0, -l * 0.8);
        ctx.lineTo(0, l * 0.8);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    const DRAW = { book: drawBook, open: drawOpen, page: drawPage, bookmark: drawBookmark, leaf: drawLeaf };

    function draw(t) {
        ctx.clearRect(0, 0, w, h);
        for (const it of items) {
            const sway = Math.sin(t / 1800 + it.phase) * 6 * it.depth;
            const px = it.x + it.ox + parallax.x * 22 * it.depth + sway;
            const py = it.y + it.oy + parallax.y * 22 * it.depth;

            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(it.rot);
            ctx.globalAlpha = 0.16 + 0.2 * (it.depth - 0.6);
            DRAW[it.kind](it.size, it);
            ctx.restore();
        }
        ctx.globalAlpha = 1;
    }

    function update() {
        parallax.x += (parallax.tx - parallax.x) * 0.05;
        parallax.y += (parallax.ty - parallax.y) * 0.05;

        items.forEach((it, i) => {
            // push away from the cursor, then ease back to the original path
            const dx = it.x + it.ox - mouse.x;
            const dy = it.y + it.oy - mouse.y;
            const d = Math.hypot(dx, dy);
            if (d < REPEL_DIST && d > 0) {
                const force = (REPEL_DIST - d) / REPEL_DIST;
                it.ox += (dx / d) * force * 3;
                it.oy += (dy / d) * force * 3;
                it.rot += force * 0.03 * (dx > 0 ? 1 : -1);
            }
            it.ox *= 0.97;
            it.oy *= 0.97;

            it.x += it.vx;
            it.y += it.vy;
            it.rot += it.vr;

            // leave the top, come back in from the bottom
            if (it.y < -70) items[i] = makeItem(true);
            if (it.x < -70) it.x = w + 70;
            if (it.x > w + 70) it.x = -70;
        });
    }

    function loop(t) {
        if (running) {
            update();
            draw(t);
        }
        requestAnimationFrame(loop);
    }

    function track(x, y) {
        mouse.x = x;
        mouse.y = y;
        parallax.tx = (x / w - 0.5) * -2;
        parallax.ty = (y / h - 0.5) * -2;
    }
    function untrack() {
        mouse.x = mouse.y = -9999;
        parallax.tx = parallax.ty = 0;
    }

    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", (e) => track(e.clientX, e.clientY));
    window.addEventListener("mouseleave", untrack);
    window.addEventListener("touchmove", (e) => track(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    window.addEventListener("touchend", untrack);
    document.addEventListener("visibilitychange", () => { running = !document.hidden; });

    resize();
    if (!reduceMotion) requestAnimationFrame(loop);
})();