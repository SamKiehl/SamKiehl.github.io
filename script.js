let noSleepOn = false;
let wakeLock = null;
let nextId = 1;
const startingLife = 40;
let playerObjects = [];
let activeCmdrTargetId = null;
let activeEditPlayerId = null;
let toastTimer = null;
let highlightTimer = null;
let layoutMode = "heads"; // Shared between 5 and 6 players: "heads" or "sides"

// Hold-to-change-10 state
let holdTimeout = null;
let holdInterval = null;
let didHold = false;

const presetColors = [
    "#daa520", // Gold
    "#f8f6e8", // White
    "#3b82f6", // Blue
    "#a855f7", // Black / Purple
    "#ef4444", // Red
    "#22c55e", // Green
    "#14b8a6", // Teal
    "#f97316"  // Orange
];

const controlsEl = document.getElementById("Controls");
const toggleToolbarBtn = document.getElementById("ToggleToolbar");
const playerDiv = document.getElementById("Players");
const keepScreenAwake = document.getElementById("NoSleep");
const fullscreenBtn = document.getElementById("FullscreenBtn");
const addPlayerBtn = document.getElementById("AddPlayer");
const resetBtn = document.getElementById("ResetGame");
const clearPlayersBtn = document.getElementById("ClearPlayers");
const toggleLayoutBtn = document.getElementById("ToggleLayout");
const randomPlayerBtn = document.getElementById("RandomPlayer");
const rollD6Btn = document.getElementById("RollD6");
const rollD20Btn = document.getElementById("RollD20");
const toastEl = document.getElementById("Toast");

const cmdrModal = document.getElementById("CmdrModal");
const cmdrTitle = document.getElementById("CmdrTitle");
const cmdrList = document.getElementById("CmdrList");
const closeCmdrBtn = document.getElementById("CloseCmdr");

const editModal = document.getElementById("EditModal");
const closeEditBtn = document.getElementById("CloseEdit");
const editNameInput = document.getElementById("EditNameInput");
const editColorInput = document.getElementById("EditColorInput");
const colorPresetsDiv = document.getElementById("ColorPresets");
const saveEditBtn = document.getElementById("SaveEditBtn");
const removePlayerBtn = document.getElementById("RemovePlayerBtn");

// Toolbar Hide / Unhide
toggleToolbarBtn.addEventListener("click", () => {
    const isHidden = controlsEl.classList.toggle("hidden");
    toggleToolbarBtn.classList.toggle("floating-center", isHidden);
    toggleToolbarBtn.textContent = isHidden ? "☰" : "✕";
});

// Populate color swatches
colorPresetsDiv.innerHTML = presetColors
    .map(
        (c) =>
            `<button type="button" class="color-swatch" style="background-color: ${c};" onclick="selectPresetColor('${c}')"></button>`
    )
    .join("");

const selectPresetColor = (color) => {
    editColorInput.value = color;
};

const showToast = (msg) => {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2500);
};

// Wake lock toggle button
keepScreenAwake.addEventListener("click", () => {
    noSleepOn = !noSleepOn;
    keepScreenAwake.classList.toggle("active", noSleepOn);
    keepScreenAwake.textContent = noSleepOn ? "Awake: On" : "Awake: Off";

    if (noSleepOn) {
        requestWakeLock();
    } else {
        releaseWakeLock();
    }
});

// Fullscreen toggle button
fullscreenBtn.addEventListener("click", () => {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch((err) => {
            console.error(`Fullscreen error: ${err.message}`);
        });
    } else {
        document.exitFullscreen();
    }
});

document.addEventListener("fullscreenchange", () => {
    const isFull = !!document.fullscreenElement;
    fullscreenBtn.classList.toggle("active", isFull);
    fullscreenBtn.textContent = isFull ? "Exit Full" : "Fullscreen";
});

// 5- and 6-Player Layout Toggle (shared orientation)
toggleLayoutBtn.addEventListener("click", () => {
    layoutMode = layoutMode === "heads" ? "sides" : "heads";
    refreshPlayerObjects();
});

// Add / Remove / Clear / Reset
addPlayerBtn.addEventListener("click", () => {
    if (playerObjects.length >= 6) {
        showToast("Max 6 players");
        return;
    }
    const id = nextId++;
    playerObjects.push({
        id,
        name: `Player ${id}`,
        color: "#daa520",
        life: startingLife,
        commanderDamage: {}
    });
    refreshPlayerObjects();
});

const removePlayer = (id) => {
    playerObjects = playerObjects.filter((p) => p.id !== id);
    playerObjects.forEach((p) => delete p.commanderDamage[id]);
    refreshPlayerObjects();
};

clearPlayersBtn.addEventListener("click", () => {
    if (playerObjects.length === 0) return;
    if (!confirm("Remove all players?")) return;
    playerObjects = [];
    nextId = 1;
    refreshPlayerObjects();
    showToast("All Players Removed");
});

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

// Dice & Random Player
rollD6Btn.addEventListener("click", () => {
    showToast(`D6 Roll: ${Math.floor(Math.random() * 6) + 1}`);
});

rollD20Btn.addEventListener("click", () => {
    showToast(`D20 Roll: ${Math.floor(Math.random() * 20) + 1}`);
});

randomPlayerBtn.addEventListener("click", () => {
    if (playerObjects.length === 0) return;
    const cards = Array.from(document.querySelectorAll(".player"));
    cards.forEach((c) => c.classList.remove("winner"));

    const chosenIdx = Math.floor(Math.random() * playerObjects.length);
    cards[chosenIdx].classList.add("winner");
    showToast(`Random player: ${playerObjects[chosenIdx].name}`);

    clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => {
        cards.forEach((c) => c.classList.remove("winner"));
    }, 3000);
});

// Life adjustments
const addLife = (id, amount) => {
    const p = playerObjects.find((x) => x.id === id);
    if (!p) return;
    p.life += amount;
    // Update the life number in place so active press-and-hold isn't interrupted
    const lifeEl = document.getElementById(`life-${id}`);
    if (lifeEl) {
        lifeEl.textContent = p.life;
    } else {
        refreshPlayerObjects();
    }
};

// Tap / Hold-for-10 handlers (Life)
const clearHoldTimers = () => {
    clearTimeout(holdTimeout);
    clearInterval(holdInterval);
    holdTimeout = null;
    holdInterval = null;
};

const startLifeHold = (event, id, direction) => {
    if (event.type === "mousedown" && event.button !== 0) return;
    clearHoldTimers();
    didHold = false;

    holdTimeout = setTimeout(() => {
        didHold = true;
        addLife(id, direction * 10);
        holdInterval = setInterval(() => {
            addLife(id, direction * 10);
        }, 450);
    }, 450);
};

const endLifeHold = (event, id, direction) => {
    if (event.currentTarget && typeof event.currentTarget.blur === "function") {
        event.currentTarget.blur();
    }
    if (!holdTimeout && !holdInterval && !didHold) return;
    const wasHold = didHold;
    clearHoldTimers();
    didHold = false;

    if (!wasHold && event.type !== "pointerleave" && event.type !== "pointercancel" && event.type !== "mouseleave" && event.type !== "touchcancel") {
        addLife(id, direction);
    }
};

// Tap / Hold-for-10 handlers (Commander Damage)
const startCmdrHold = (event, targetId, attackerId, direction) => {
    if (event.type === "mousedown" && event.button !== 0) return;
    clearHoldTimers();
    didHold = false;

    holdTimeout = setTimeout(() => {
        didHold = true;
        changeCmdrDmg(targetId, attackerId, direction * 10);
        holdInterval = setInterval(() => {
            changeCmdrDmg(targetId, attackerId, direction * 10);
        }, 450);
    }, 450);
};

const endCmdrHold = (event, targetId, attackerId, direction) => {
    if (event.currentTarget && typeof event.currentTarget.blur === "function") {
        event.currentTarget.blur();
    }
    if (!holdTimeout && !holdInterval && !didHold) return;
    const wasHold = didHold;
    clearHoldTimers();
    didHold = false;

    if (!wasHold && event.type !== "pointerleave" && event.type !== "pointercancel" && event.type !== "mouseleave" && event.type !== "touchcancel") {
        changeCmdrDmg(targetId, attackerId, direction);
    }
};

// Edit Player Name, Color & Remove Modal
const openEditModal = (playerId) => {
    const p = playerObjects.find((x) => x.id === playerId);
    if (!p) return;
    activeEditPlayerId = playerId;
    editNameInput.value = p.name;
    editColorInput.value = p.color;
    editModal.classList.remove("hidden");
    editNameInput.focus();
};

saveEditBtn.addEventListener("click", () => {
    const p = playerObjects.find((x) => x.id === activeEditPlayerId);
    if (!p) return;
    const trimmed = editNameInput.value.trim();
    if (trimmed) p.name = trimmed;
    p.color = editColorInput.value;
    editModal.classList.add("hidden");
    activeEditPlayerId = null;
    refreshPlayerObjects();
});

removePlayerBtn.addEventListener("click", () => {
    if (activeEditPlayerId === null) return;
    removePlayer(activeEditPlayerId);
    editModal.classList.add("hidden");
    activeEditPlayerId = null;
});

closeEditBtn.addEventListener("click", () => {
    editModal.classList.add("hidden");
    activeEditPlayerId = null;
});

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
                <div class="cmdr-row ${lethalClass}" id="cmdr-row-${target.id}-${opp.id}">
                    <span>From ${opp.name}</span>
                    <div class="cmdr-controls">
                        <button class="cmdr-minus"
                            onpointerdown="startCmdrHold(event, ${target.id}, ${opp.id}, -1)"
                            onpointerup="endCmdrHold(event, ${target.id}, ${opp.id}, -1)"
                            onpointerleave="endCmdrHold(event, ${target.id}, ${opp.id}, -1)"
                            onpointercancel="endCmdrHold(event, ${target.id}, ${opp.id}, -1)"
                            oncontextmenu="return false;"
                            aria-label="Minus 1 commander damage (hold for minus 10)">-</button>
                        <span id="cmdr-dmg-${target.id}-${opp.id}">${dmg}</span>
                        <button class="cmdr-plus"
                            onpointerdown="startCmdrHold(event, ${target.id}, ${opp.id}, 1)"
                            onpointerup="endCmdrHold(event, ${target.id}, ${opp.id}, 1)"
                            onpointerleave="endCmdrHold(event, ${target.id}, ${opp.id}, 1)"
                            onpointercancel="endCmdrHold(event, ${target.id}, ${opp.id}, 1)"
                            oncontextmenu="return false;"
                            aria-label="Plus 1 commander damage (hold for plus 10)">+</button>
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

    // Update modal & player card in place so active press-and-hold isn't interrupted
    const dmgEl = document.getElementById(`cmdr-dmg-${targetId}-${attackerId}`);
    if (dmgEl) dmgEl.textContent = next;

    const rowEl = document.getElementById(`cmdr-row-${targetId}-${attackerId}`);
    if (rowEl) rowEl.classList.toggle("lethal", next >= 21);

    const lifeEl = document.getElementById(`life-${targetId}`);
    if (lifeEl) lifeEl.textContent = target.life;

    const cmdrBtnEl = document.getElementById(`cmdr-btn-${targetId}`);
    if (cmdrBtnEl) {
        const totalCmdr = Object.values(target.commanderDamage).reduce((a, b) => a + b, 0);
        cmdrBtnEl.textContent = totalCmdr > 0 ? `Cmdr (${totalCmdr})` : "Cmdr";
    }
};

closeCmdrBtn.addEventListener("click", () => {
    clearHoldTimers();
    cmdrModal.classList.add("hidden");
    activeCmdrTargetId = null;
});

// Tabletop rotation mapping
const getRotationClass = (index, total) => {
    if (total === 2 && index === 0) return "rotate-180";
    if ((total === 3 || total === 4) && index < 2) return "rotate-180";
    if (total === 5) {
        if (layoutMode === "sides") {
            return index < 3 ? "rotate-180" : "";
        }
        if (index < 2) return "rotate-180";
        if (index === 4) return "rotate-neg-90";
        return "";
    }
    if (total === 6) {
        if (layoutMode === "sides") {
            return index < 3 ? "rotate-180" : "";
        }
        if (index === 0) return "rotate-90";
        if (index === 1 || index === 2) return "rotate-180";
        if (index === 5) return "rotate-neg-90";
        return "";
    }
    return "";
};

const refreshPlayerObjects = () => {
    clearHoldTimers();
    const total = playerObjects.length;

    toggleLayoutBtn.classList.toggle("hidden", total !== 5 && total !== 6);

    if (total === 5) {
        playerDiv.className = layoutMode === "heads" ? "grid-5-heads" : "grid-5-sides";
        toggleLayoutBtn.textContent = layoutMode === "heads" ? "Layout: Head" : "Layout: 3×2";
    } else if (total === 6) {
        playerDiv.className = layoutMode === "heads" ? "grid-6-heads" : "grid-6-sides";
        toggleLayoutBtn.textContent = layoutMode === "heads" ? "Layout: Heads" : "Layout: 3×3";
    } else {
        playerDiv.className = `grid-${total}`;
    }

    playerDiv.innerHTML = playerObjects
        .map((p, i) => {
            const rotateClass = getRotationClass(i, total);
            const totalCmdr = Object.values(p.commanderDamage).reduce((a, b) => a + b, 0);
            const cmdrLabel = totalCmdr > 0 ? `Cmdr (${totalCmdr})` : "Cmdr";

            return `
                <div class="player ${rotateClass}" style="--player-color: ${p.color};">
                    <div class="player-content">
                        <div class="tap-zones">
                            <button class="tap-zone tap-minus"
                                onpointerdown="startLifeHold(event, ${p.id}, -1)"
                                onpointerup="endLifeHold(event, ${p.id}, -1)"
                                onpointerleave="endLifeHold(event, ${p.id}, -1)"
                                onpointercancel="endLifeHold(event, ${p.id}, -1)"
                                oncontextmenu="return false;"
                                aria-label="Minus 1 (hold for minus 10)">−</button>
                            <button class="tap-zone tap-plus"
                                onpointerdown="startLifeHold(event, ${p.id}, 1)"
                                onpointerup="endLifeHold(event, ${p.id}, 1)"
                                onpointerleave="endLifeHold(event, ${p.id}, 1)"
                                onpointercancel="endLifeHold(event, ${p.id}, 1)"
                                oncontextmenu="return false;"
                                aria-label="Plus 1 (hold for plus 10)">+</button>
                        </div>
                        <div class="player-header">
                            <span class="player-name" onclick="openEditModal(${p.id})" title="Tap to edit or remove">${p.name}</span>
                            <button class="ghost-btn" id="cmdr-btn-${p.id}" onclick="openCmdrModal(${p.id})">${cmdrLabel}</button>
                        </div>
                        <div class="life" id="life-${p.id}">${p.life}</div>
                        <div class="card-footer"></div>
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