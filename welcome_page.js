// ===== Constants =====
const BACKGROUND_IMAGES = [
    "images/Pic1.png",
    "images/Pic2.png",
    "images/outside3.png",
    "images/outside.png",
    "images/outside2.png",
];
const LOGIN_PAGE = "welcome_page.html";

// ===== Core functions =====
function enterMain() {
    window.location.href = LOGIN_PAGE;
}

function exitProgram() {
    window.close();
    // Fallback if the browser blocks window.close()
    document.body.innerHTML = "";
    document.body.style.background = "#000";
}

// ===== Background cycler (every 10 seconds) =====
let currentBgIndex = 0;
function cycleBackground() {
    document.getElementById("bg").style.backgroundImage =
        `url("${BACKGROUND_IMAGES[currentBgIndex]}")`;
    currentBgIndex = (currentBgIndex + 1) % BACKGROUND_IMAGES.length;
    setTimeout(cycleBackground, 10000);
}

// ===== Loading animation (40 steps x 50ms, starts after 100ms) =====
function startLoadingAnimation() {
    const fill = document.getElementById("progress-fill");
    let step = 0;
    function update() {
        step++;
        fill.style.width = (step / 40) * 100 + "%";
        if (step < 40) {
            setTimeout(update, 50);
        } else {
            showEnterButton();
        }
    }
    setTimeout(update, 100);
}

function showEnterButton() {
    document.getElementById("progress").hidden = true;
    const btn = document.getElementById("enter-btn");
    btn.hidden = false;
    btn.addEventListener("click", enterMain);
}

// ===== Events =====
document.getElementById("exit-btn").addEventListener("click", exitProgram);
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") exitProgram();
    if (e.key === "Enter") enterMain();
});

// ===== Init =====
cycleBackground();
startLoadingAnimation();