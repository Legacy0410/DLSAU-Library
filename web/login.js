/* ===== Configuration ===== */
const BACKGROUND_IMAGES = [
    "images/login1pic.png",
    "images/outside.png",
    "images/outside3.png",
    "images/outside2.png",
    "images/forest.png",
];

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
let bgIndex = 0;
let activeLayer = "bg";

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
    // -> { email }
    async getEmail(identifier) {
        if (!DEMO_MODE) return post("/forgot/email", { identifier });
        const u = DEMO_USERS[identifier.toLowerCase()];
        return { email: u ? u.email : null };
    },
    // The server generates the OTP and emails it
    async sendOtp(identifier) {
        if (!DEMO_MODE) return post("/forgot/send-otp", { identifier });
        window._demoOtp = String(Math.floor(100000 + Math.random() * 900000));
        console.log(`[DEBUG] Generated OTP: ${window._demoOtp}`);
        return { success: true };
    },
    async verifyOtp(identifier, otp) {
        if (!DEMO_MODE) return post("/forgot/verify-otp", { identifier, otp });
        return { valid: otp === window._demoOtp };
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

/* ===== Splash, fade in, background rotation ===== */
$("splashLogo").onerror = () => { $("splashLogo").hidden = true; $("splashFallback").hidden = false; };

function setBackground(layer, src) {
    layer.style.backgroundImage = `url("${src}")`;
}

function rotateBackground() {
    const next = activeLayer === "bg" ? "bgNext" : "bg";
    setBackground($(next), BACKGROUND_IMAGES[bgIndex]);
    $(next).style.opacity = 1;
    $(activeLayer).style.opacity = 0;
    activeLayer = next;
    bgIndex = (bgIndex + 1) % BACKGROUND_IMAGES.length;
}

function finishLoading() {
    $("splash").remove();
    setBackground($("bg"), BACKGROUND_IMAGES[0]);
    $("bg").style.opacity = 1;
    bgIndex = 1 % BACKGROUND_IMAGES.length;
    $("app").classList.remove("hidden");
    entryuser.focus();
    if (BACKGROUND_IMAGES.length > 1) setInterval(rotateBackground, 10000);
}
function preloadImage(src) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = img.onerror = () => resolve();
        img.src = src;
    });
}

// Wait for the splash minimum time AND the first background image before showing the app
Promise.all([
    new Promise((resolve) => setTimeout(resolve, 1500)),
    preloadImage(BACKGROUND_IMAGES[0]),
]).then(() => {
    finishLoading();
    BACKGROUND_IMAGES.slice(1).forEach(preloadImage); // warm the cache for the rotation
});

/* ===== Exit, help ===== */
$("exitBtn").addEventListener("click", () => {
    window.close(); // Only works if the tab was opened by a script
});
$("helpLink").addEventListener("click", (e) => {
    e.preventDefault();
    messagebox.showinfo(
        "Account Registration",
        "Please proceed to the librarian's desk and submit your Student ID to register for a new account."
    );
});

/* ===== Password toggle, caps lock, shake ===== */
$("toggleBtn").addEventListener("click", () => {
    const hidden = entrypass.type === "password";
    entrypass.type = hidden ? "text" : "password";
    $("toggleBtn").textContent = hidden ? "🙈" : "👁";
});

function checkCapsLock(e) {
    entryuser.classList.remove("error");
    entrypass.classList.remove("error");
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

    if (!username || !password) {
        await messagebox.showwarning("Error", "Please fill out all fields.");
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
            entryuser.classList.add("error");
            entrypass.classList.add("error");
            shake(entryuser);
            shake(entrypass.parentElement);
        }
    } catch (e) {
        await messagebox.showerror("Error", `An error occurred: ${e}`);
    }
}
$("loginBtn").addEventListener("click", onLogin);

/* ===== Forgot password ===== */
const DEFAULT_DESC = "Enter your Username or Email. A verification code will be sent to your registered email address.";
let resetStep = 1;
let resetIdentifier = null;
let resetOtp = null;

function openForgotPassword() {
    resetStep = 1;
    resetIdentifier = null;
    resetOtp = null;
    $("resetDesc").textContent = DEFAULT_DESC;
    $("resetInput").value = "";
    $("resetInput").type = "text";
    $("resetInput").placeholder = "Username or Email";
    $("resetAction").textContent = "Send Code";
    $("resetAction").disabled = false;
    $("resetOverlay").hidden = false;
    $("resetInput").focus();
}
function closeForgotPassword() { $("resetOverlay").hidden = true; }

async function handleNext() {
    const input = $("resetInput");
    const action = $("resetAction");

    if (resetStep === 1) {
        const ident = input.value.trim();
        if (!ident) { await messagebox.showwarning("Error", "Please enter your username or email."); return; }

        const { email } = await api.getEmail(ident);
        if (!email) { await messagebox.showerror("Error", "Account not found."); return; }

        resetIdentifier = ident;
        action.disabled = true;
        action.textContent = "Sending...";

        const sent = await api.sendOtp(ident);
        if (sent.success) {
            $("resetDesc").textContent = `A 6-digit code has been sent to ${email.slice(0, 3)}***@${email.split("@").pop()}. `;
            input.value = "";
            input.placeholder = "Enter 6-digit OTP";
            action.textContent = "Verify Code";
            action.disabled = false;
            resetStep = 2;
        } else {
            await messagebox.showerror("Error", "Failed to send OTP email. Please check internet connection or server settings.");
            action.disabled = false;
            action.textContent = "Send Code";
        }
    } else if (resetStep === 2) {
        const entered = input.value.trim();
        const r = await api.verifyOtp(resetIdentifier, entered);
        if (!r.valid) { await messagebox.showerror("Error", "Invalid verification code."); return; }

        resetOtp = entered;
        $("resetDesc").textContent = "Code verified! Please enter your new password below.";
        input.value = "";
        input.type = "password";
        input.placeholder = "New Password";
        action.textContent = "Update Password";
        resetStep = 3;
    } else if (resetStep === 3) {
        const newPass = input.value.trim();
        if (newPass.length < 4) { await messagebox.showwarning("Error", "Password must be at least 4 characters."); return; }

        const r = await api.updatePassword(resetIdentifier, newPass, resetOtp);
        if (r.success) {
            closeForgotPassword();
            await messagebox.showinfo("Success", "Your password has been successfully reset!");
        } else {
            await messagebox.showerror("Error", r.msg);
        }
    }
}

$("forgotLink").addEventListener("click", (e) => { e.preventDefault(); openForgotPassword(); });
$("resetAction").addEventListener("click", handleNext);
$("resetCancel").addEventListener("click", closeForgotPassword);
$("resetInput").addEventListener("keydown", (e) => { if (e.key === "Enter") handleNext(); });