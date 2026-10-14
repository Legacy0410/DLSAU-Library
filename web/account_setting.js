/* ===== Configuration (keep in sync with user_dashboard.js) ===== */
const BACKGROUND_IMAGE = "images/login1pic.png";
const DEMO_MODE = false;
const API_URL = "/api";
const LOGIN_PAGE = "login.html";
const DASHBOARD_PAGE = "user_dashboard.html";

const PIC_SIZE = 256;            // saved picture is cropped to PIC_SIZE x PIC_SIZE
const MAX_PIC_CHARS = 48000;     // the server rejects pictures larger than 50,000 characters
const MIN_PASSWORD_LENGTH = 4;   // same rule as the server and the login page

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

function setStatus(id, type, text) {
    const el = $(id);
    el.textContent = text || "";
    el.className = "status" + (type ? " " + type : "");
}

/* ===== Session ===== */
let loggedInEmail = "";
try { loggedInEmail = sessionStorage.getItem("session_user") || ""; } catch (_) { }
if (!loggedInEmail) {
    if (DEMO_MODE) loggedInEmail = "student@example.com";
    else window.location.replace(LOGIN_PAGE);
}

/* ===== Backend calls =====
   POST /student/info      {}                                          -> { name, profile_picture }
   POST /student/update    { name }                                    -> { success, msg }
   POST /student/picture   { profile_picture }  (data URL, or null)    -> { success, msg }
   POST /student/password  { current_password, new_password }          -> { success, msg }
   The server knows who is signed in from the session cookie. */
const demoUser = { name: "Juan Dela Cruz", profile_picture: null, password: "password123" };

const api = {
    async getUserInfo(email) {
        if (!DEMO_MODE) return post("/student/info", { email });
        return { name: demoUser.name, profile_picture: demoUser.profile_picture };
    },
    async updateName(email, name) {
        if (!DEMO_MODE) return post("/student/update", { email, name });
        demoUser.name = name;
        return { success: true };
    },
    async updatePicture(email, profile_picture) {
        if (!DEMO_MODE) return post("/student/picture", { email, profile_picture });
        demoUser.profile_picture = profile_picture;
        return { success: true };
    },
    async changePassword(email, current_password, new_password) {
        if (!DEMO_MODE) return post("/student/password", { email, current_password, new_password });
        if (current_password !== demoUser.password) return { success: false, msg: "Your current password is incorrect." };
        demoUser.password = new_password;
        return { success: true };
    },
};

/* ===== Navigation ===== */
function fadeOutThen(cb) {
    $("app").classList.add("hidden");
    setTimeout(cb, 400);
}
function goBack() { fadeOutThen(() => { window.location.href = DASHBOARD_PAGE; }); }
$("backBtn").addEventListener("click", goBack);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") goBack(); });
window.addEventListener("pageshow", (e) => { if (e.persisted) $("app").classList.remove("hidden"); });

/* ===== Avatar ===== */
let currentInfo = { name: "", profile_picture: null };
let pendingPicture = null; // data URL chosen but not yet saved

function makeInitialsAvatar(name) {
    const el = document.createElement("div");
    el.className = "avatar initials";
    el.textContent = (name || "User").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "U";
    return el;
}

function renderAvatar(src) {
    const host = $("avatarHost");
    host.textContent = "";
    if (src) {
        const img = document.createElement("img");
        img.className = "avatar";
        img.alt = "Profile picture";
        img.src = src;
        img.onerror = () => img.replaceWith(makeInitialsAvatar(currentInfo.name));
        host.appendChild(img);
    } else {
        host.appendChild(makeInitialsAvatar(currentInfo.name));
    }
}

/* Crop to a centred square and downscale so the upload stays small */
function resizeImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const side = Math.min(img.width, img.height);
            const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
            const c = document.createElement("canvas");
            c.width = c.height = PIC_SIZE;
            const ctx = c.getContext("2d");
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, sx, sy, side, side, 0, 0, PIC_SIZE, PIC_SIZE);
            URL.revokeObjectURL(url);
            // lower the quality until the picture fits the server's size limit
            let out = "";
            for (let q = 0.85; q >= 0.3; q -= 0.1) {
                out = c.toDataURL("image/jpeg", q);
                if (out.length <= MAX_PIC_CHARS) return resolve(out);
            }
            reject(new Error("That image is too detailed. Please choose a simpler photo."));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read that image.")); };
        img.src = url;
    });
}

$("picChoose").addEventListener("click", () => $("picInput").click());

$("picInput").addEventListener("change", async () => {
    const file = $("picInput").files[0];
    $("picInput").value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { setStatus("picStatus", "err", "Please choose a JPG, PNG or WEBP image."); return; }
    if (file.size > 10 * 1024 * 1024) { setStatus("picStatus", "err", "That image is too large (max 10 MB)."); return; }
    try {
        pendingPicture = await resizeImage(file);
        renderAvatar(pendingPicture);
        $("picSave").disabled = false;
        setStatus("picStatus", "", "Preview only. Click “Save photo” to keep it.");
    } catch (err) {
        setStatus("picStatus", "err", err.message);
    }
});

$("picSave").addEventListener("click", async () => {
    if (!pendingPicture) return;
    $("picSave").disabled = true;
    setStatus("picStatus", "", "Saving…");
    try {
        const res = await api.updatePicture(loggedInEmail, pendingPicture);
        if (!res.success) throw new Error(res.msg || "Something went wrong.");
        currentInfo.profile_picture = pendingPicture;
        pendingPicture = null;
        setStatus("picStatus", "ok", "Profile picture updated.");
    } catch (err) {
        $("picSave").disabled = false;
        setStatus("picStatus", "err", err.message || "Could not save your photo.");
    }
});

$("picRemove").addEventListener("click", async () => {
    if (!currentInfo.profile_picture && !pendingPicture) { setStatus("picStatus", "", "You don't have a photo to remove."); return; }
    // Only a not-yet-saved preview: just discard it
    if (pendingPicture) {
        pendingPicture = null;
        $("picSave").disabled = true;
        renderAvatar(currentInfo.profile_picture);
        setStatus("picStatus", "", "Preview discarded.");
        return;
    }
    setStatus("picStatus", "", "Removing…");
    try {
        const res = await api.updatePicture(loggedInEmail, null);
        if (!res.success) throw new Error(res.msg || "Something went wrong.");
        currentInfo.profile_picture = null;
        renderAvatar(null);
        setStatus("picStatus", "ok", "Profile picture removed.");
    } catch (err) {
        setStatus("picStatus", "err", err.message || "Could not remove your photo.");
    }
});

/* ===== Personal info ===== */
$("infoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("fName").value.trim().replace(/\s+/g, " ");
    if (name.length < 2) { setStatus("infoStatus", "err", "Please enter your full name."); return; }
    if (name === currentInfo.name) { setStatus("infoStatus", "", "No changes to save."); return; }
    $("infoSave").disabled = true;
    setStatus("infoStatus", "", "Saving…");
    try {
        const res = await api.updateName(loggedInEmail, name);
        if (!res.success) throw new Error(res.msg || "Something went wrong.");
        currentInfo.name = name;
        $("fName").value = name;
        if (!currentInfo.profile_picture && !pendingPicture) renderAvatar(null); // refresh initials
        setStatus("infoStatus", "ok", "Your details have been updated.");
    } catch (err) {
        setStatus("infoStatus", "err", err.message || "Could not save your changes.");
    } finally {
        $("infoSave").disabled = false;
    }
});

/* ===== Password ===== */
$("pwShow").addEventListener("change", () => {
    const type = $("pwShow").checked ? "text" : "password";
    ["pwCurrent", "pwNew", "pwConfirm"].forEach((id) => { $(id).type = type; });
});

$("pwForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const cur = $("pwCurrent").value, next = $("pwNew").value, conf = $("pwConfirm").value;
    if (!cur || !next || !conf) { setStatus("pwStatus", "err", "Please fill in all password fields."); return; }
    if (next.length < MIN_PASSWORD_LENGTH) { setStatus("pwStatus", "err", `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`); return; }
    if (next !== conf) { setStatus("pwStatus", "err", "New passwords do not match."); return; }
    if (next === cur) { setStatus("pwStatus", "err", "New password must be different from the current one."); return; }
    $("pwSave").disabled = true;
    setStatus("pwStatus", "", "Updating…");
    try {
        const res = await api.changePassword(loggedInEmail, cur, next);
        if (!res.success) throw new Error(res.msg || "Something went wrong.");
        $("pwForm").reset();
        $("pwShow").dispatchEvent(new Event("change"));
        setStatus("pwStatus", "ok", "Password updated.");
    } catch (err) {
        setStatus("pwStatus", "err", err.message || "Could not update your password.");
    } finally {
        $("pwSave").disabled = false;
    }
});

/* ===== Start ===== */
function preloadImage(src) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = img.onerror = () => resolve();
        img.src = src;
    });
}

async function init() {
    try {
        currentInfo = await api.getUserInfo(loggedInEmail);
        $("fName").value = currentInfo.name || "";
        $("fEmail").value = loggedInEmail;
        renderAvatar(currentInfo.profile_picture);
    } catch (err) {
        setStatus("infoStatus", "err", "Could not load your account details.");
        $("fEmail").value = loggedInEmail;
        renderAvatar(null);
    }
}

Promise.all([
    init(),
    Promise.race([preloadImage(BACKGROUND_IMAGE), new Promise((r) => setTimeout(r, 3000))]),
]).then(() => {
    $("bg").style.backgroundImage = `url("${BACKGROUND_IMAGE}")`;
    $("app").classList.remove("hidden");
});