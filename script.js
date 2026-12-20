let noSleepOn = false;
let wakeLock = null;
let nextId = 1;
const startingLife = 40;
let playerObjects = [];
let activeCmdrTargetId = null;
let toastTimer = null;
let fivePlayerLayout = "heads"; // "heads" or "sides" (3x2)
let sixPlayerLayout = "heads";  // "heads" or "sides" (3x3)

const playerDiv = document.getElementById("Players");
const keepScreenAwake = document.getElementById("NoSleep");
const addPlayerBtn = document.getElementById("AddPlayer");
const resetBtn = document.getElementById("ResetGame");
const toggleLayoutBtn = document.getElementById("ToggleLayout");
const firstPlayerBtn = document.getElementById("FirstPlayer");
const rollD6Btn = document.getElementById("RollD6");
const rollD20Btn = document.getElementById("RollD20");
const toastEl = document.getElementById("Toast");

const cmdrModal = document.getElementById("CmdrModal");
const cmdrTitle = document.getElementById("CmdrTitle");
const cmdrList = document.getElementById("CmdrList");
const closeCmdrBtn = document.getElementById("CloseCmdr");

const showToast = (msg) => {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2500);
};

// Wake lock
keepScreenAwake.addEventListener("change", () => {
    if (noSleepOn) {
        releaseWakeLock();
        noSleepOn = false;
    } else {
        requestWakeLock();
        noSleepOn = true;
    }
});

// 5- and 6-Player Layout Toggle
toggleLayoutBtn.addEventListener("click", () => {
    const total = playerObjects.length;
    if (total === 5) {
        fivePlayerLayout = fivePlayerLayout === "heads" ? "sides" : "heads";
    } else if (total === 6) {
        sixPlayerLayout = sixPlayerLayout === "heads" ? "sides" : "heads";
    }
    refreshPlayerObjects();
});

// Add / Remove / Reset
addPlayerBtn.addEventListener("click", () => {
    if (playerObjects.length >= 6) {
        showToast("Max 6 players");
        return;
    }
    const id = nextId++;
    playerObjects.push({
        id,
        name: `Player ${id}`,
        life: startingLife,
        commanderDamage: {} // { [attackerId]: amount }
    });
    refreshPlayerObjects();
});

const removePlayer = (id) => {
    playerObjects = playerObjects.filter((p) => p.id !== id);
    playerObjects.forEach((p) => delete p.commanderDamage[id]);
    refreshPlayerObjects();
};

resetBtn.addEventListener("click", () => {
    if (playerObjects.length === 0) return;
    if (!confirm("Reset all life totals to 40 and clear commander damage?")) return;
    playerObjects.forEach((p) => {
        p.life = startingLife;
        p.commanderDamage = {};
    });
    refreshPlayerObjects();
    showToast("Game Reset");
});

// Dice & First Player
rollD6Btn.addEventListener("click", () => {
    showToast(`D6 Roll: ${Math.floor(Math.random() * 6) + 1}`);
});

rollD20Btn.addEventListener("click", () => {
    showToast(`D20 Roll: ${Math.floor(Math.random() * 20) + 1}`);
});

firstPlayerBtn.addEventListener("click", () => {
    if (playerObjects.length === 0) return;
    const cards = Array.from(document.querySelectorAll(".player"));
    cards.forEach((c) => c.classList.remove("winner"));

    const winnerIdx = Math.floor(Math.random() * playerObjects.length);
    cards[winnerIdx].classList.add("winner");
    showToast(`${playerObjects[winnerIdx].name} goes first!`);
});

// Life adjustments
const addLife = (id, amount) => {
    const p = playerObjects.find((x) => x.id === id);
    if (!p) return;
    p.life += amount;
    refreshPlayerObjects();
};

// Commander Damage Modal
const openCmdrModal = (targetId) => {
    activeCmdrTargetId = targetId;
    const target = playerObjects.find((p) => p.id === targetId);
    if (!target) return;
    cmdrTitle.textContent = `Cmdr Damage to ${target.name}`;
    renderCmdrList(target);
    cmdrModal.classList.remove("hidden");
};

const renderCmdrList = (target) => {
    const opponents = playerObjects.filter((p) => p.id !== target.id);
    if (opponents.length === 0) {
        cmdrList.innerHTML = `<div class="cmdr-row">No opponents yet.</div>`;
        return;
    }
    cmdrList.innerHTML = opponents
        .map((opp) => {
            const dmg = target.commanderDamage[opp.id] || 0;
            const lethalClass = dmg >= 21 ? "lethal" : "";
            return `
                <div class="cmdr-row ${lethalClass}">
                    <span>From ${opp.name}</span>
                    <div class="cmdr-controls">
                        <button class="cmdr-minus" onclick="changeCmdrDmg(${target.id}, ${opp.id}, -1)">-</button>
                        <span>${dmg}</span>
                        <button class="cmdr-plus" onclick="changeCmdrDmg(${target.id}, ${opp.id}, 1)">+</button>
                    </div>
                </div>
            `;
        })
        .join("");
};

const changeCmdrDmg = (targetId, attackerId, delta) => {
    const target = playerObjects.find((p) => p.id === targetId);
    if (!target) return;
    const current = target.commanderDamage[attackerId] || 0;
    const next = Math.max(0, current + delta);
    target.commanderDamage[attackerId] = next;
    if (next !== current) {
        target.life -= (next - current);
    }
    renderCmdrList(target);
    refreshPlayerObjects();
};

closeCmdrBtn.addEventListener("click", () => {
    cmdrModal.classList.add("hidden");
    activeCmdrTargetId = null;
});

// Tabletop rotation mapping
const getRotationClass = (index, total) => {
    if (total === 2 && index === 0) return "rotate-180";
    if ((total === 3 || total === 4) && index < 2) return "rotate-180";
    if (total === 5) {
        if (fivePlayerLayout === "sides") {
            return index < 3 ? "rotate-180" : ""; // 3 on top, 2 on bottom
        }
        if (index < 2) return "rotate-180";
        if (index === 4) return "rotate-neg-90";
        return "";
    }
    if (total === 6) {
        if (sixPlayerLayout === "sides") {
            return index < 3 ? "rotate-180" : ""; // 3 on top, 3 on bottom
        }
        if (index === 0) return "rotate-90";      // Left end of table
        if (index === 1 || index === 2) return "rotate-180"; // Top row
        if (index === 5) return "rotate-neg-90";  // Right end of table
        return "";                                // Bottom row
    }
    return "";
};

const refreshPlayerObjects = () => {
    const total = playerObjects.length;

    // Show layout toggle for 5 or 6 players
    toggleLayoutBtn.classList.toggle("hidden", total !== 5 && total !== 6);

    if (total === 5) {
        playerDiv.className = fivePlayerLayout === "heads" ? "grid-5-heads" : "grid-5-sides";
        toggleLayoutBtn.textContent = fivePlayerLayout === "heads" ? "Layout: Head" : "Layout: 3×2";
    } else if (total === 6) {
        playerDiv.className = sixPlayerLayout === "heads" ? "grid-6-heads" : "grid-6-sides";
        toggleLayoutBtn.textContent = sixPlayerLayout === "heads" ? "Layout: Heads" : "Layout: 3×3";
    } else {
        playerDiv.className = `grid-${total}`;
    }

    playerDiv.innerHTML = playerObjects
        .map((p, i) => {
            const rotateClass = getRotationClass(i, total);
            const totalCmdr = Object.values(p.commanderDamage).reduce((a, b) => a + b, 0);
            const cmdrLabel = totalCmdr > 0 ? `Cmdr (${totalCmdr})` : "Cmdr";

            return `
                <div class="player ${rotateClass}">
                    <div class="player-content">
                        <div class="player-header">
                            <span class="player-name">${p.name}</span>
                            <div class="card-actions">
                                <button class="mini-btn" onclick="openCmdrModal(${p.id})">${cmdrLabel}</button>
                                <button class="mini-btn remove-btn" onclick="removePlayer(${p.id})">×</button>
                            </div>
                        </div>
                        <div class="life">${p.life}</div>
                        <div class="btn-row">
                            <button class="minus-big" onclick="addLife(${p.id}, -10)">-10</button>
                            <button class="minus" onclick="addLife(${p.id}, -1)">-1</button>
                            <button class="plus" onclick="addLife(${p.id}, 1)">+1</button>
                            <button class="plus-big" onclick="addLife(${p.id}, 10)">+10</button>
                        </div>
                    </div>
                </div>
            `;
        })
        .join("");
};

const requestWakeLock = async () => {
    try {
        wakeLock = await navigator.wakeLock.request("screen");
    } catch (error) {
        console.error(`${error.name}, ${error.message}`);
    }
};

const releaseWakeLock = () => {
    if (wakeLock !== null) {
        wakeLock.release();
        wakeLock = null;
    }
};