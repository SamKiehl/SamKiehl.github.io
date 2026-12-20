let noSleepOn = false;
let wakeLock = null;

const playerDiv = document.getElementById("Players");
const keepScreenAwake = document.getElementById("NoSleep");
const addPlayer = document.getElementById("AddPlayer");

const startingLife = 40;
let numPlayers = 0;
const playerObjects = [];

keepScreenAwake.addEventListener("change", () => {
    if (noSleepOn) {
        releaseWakeLock();
        noSleepOn = false;
    } else {
        requestWakeLock();
        noSleepOn = true;
    }
});

addPlayer.addEventListener("click", () => {
    if (numPlayers >= 6) return; // Keeps grid legible on mobile
    numPlayers++;
    playerObjects.push(generateNewPlayer(startingLife, numPlayers));
    refreshPlayerObjects();
});

const generateNewPlayer = (startingLife, number) => {
    return {
        name: `Player ${number}`,
        index: number - 1,
        life: startingLife,
        addLife(amount) {
            this.life += amount;
        }
    };
};

const addLife = (playerNumber, amount) => {
    playerObjects[playerNumber].addLife(amount);
    refreshPlayerObjects();
};

const getRotationClass = (index, total) => {
    // Flip players in the top half of the screen so they face the opposite edge
    if (total === 2 && index === 0) return "rotate-180";
    if (total >= 3 && total <= 6 && index < 2) return "rotate-180";
    return "";
};

const refreshPlayerObjects = () => {
    const total = playerObjects.length;
    playerDiv.className = `grid-${total}`;

    playerDiv.innerHTML = playerObjects
        .map((p, i) => {
            const rotateClass = getRotationClass(i, total);
            return `
                <div class="player ${rotateClass}">
                    <div class="player-name">${p.name}</div>
                    <div class="life">${p.life}</div>
                    <div class="btn-row">
                        <button class="minus-big" onclick="addLife(${p.index}, -10)">-10</button>
                        <button class="minus" onclick="addLife(${p.index}, -1)">-1</button>
                        <button class="plus" onclick="addLife(${p.index}, 1)">+1</button>
                        <button class="plus-big" onclick="addLife(${p.index}, 10)">+10</button>
                    </div>
                </div>
            `;
        })
        .join("");
};

const requestWakeLock = async () => {
    try {
        wakeLock = await navigator.wakeLock.request("screen");
        console.log("Screen wake lock engaged!");
    } catch (error) {
        console.error(`${error.name}, ${error.message}`);
    }
};

const releaseWakeLock = () => {
    if (wakeLock !== null) {
        wakeLock.release().then(() => {
            console.log("Screen wake lock released.");
        });
        wakeLock = null;
    }
};