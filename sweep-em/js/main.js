import { Game } from "./game.js";
import { SaveManager } from "./save.js";

const $ = id => document.getElementById(id);
const saveManager = new SaveManager();
let game = null;
let returnToGame = false;
let toastTimeout = null;

const menuScreen = $("menu-screen"), gameScreen = $("game-screen");
const settingsModal = $("settings-modal"), confirmModal = $("confirm-modal");

function showMenu() {
  gameScreen.classList.add("hidden");
  menuScreen.classList.remove("hidden");
  const saved = saveManager.load();
  $("start-button").textContent = saved ? "Resume exploring" : "Start exploring";
  $("save-status").textContent = saved
    ? `Last explored ${new Date(saved.updatedAt || Date.now()).toLocaleString()} · saved on this device`
    : "Your progress is saved on this device.";
}

function showGame() {
  menuScreen.classList.add("hidden");
  gameScreen.classList.remove("hidden");
  if (!game) {
    try {
      game = new Game($("board"), {
    onStats: ({ cleared, minesHit }) => {
      $("cleared-count").textContent = cleared.toLocaleString();
      $("mine-count").textContent = minesHit.toLocaleString();
    },
    onPosition: ({ x, y }) => {
      $("position-readout").textContent = `${x} : ${y}`;
    },
    onToast: showToast,
    onFlagMode: updateFlagButton,
    onSaved: ok => {
      $("autosave-label").textContent = ok ? "Saved locally" : "Save unavailable";
    }
      });
    } catch (error) {
      console.error("Sweep 'em could not initialise:", error);
      showToast("The game could not start. Check the browser console for details.");
      return;
    }
  }
  game.resize();
  game.updateStats();
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("visible"), 2300);
}

function updateFlagButton(active) {
  $("flag-mode-button").setAttribute("aria-pressed", String(active));
}

function openSettings(fromGame) {
  returnToGame = fromGame;
  const settings = saveManager.loadSettings();
  $("density-setting").value = String(settings.density);
  $("haptics-setting").checked = !!settings.haptics;
  $("coordinates-setting").checked = settings.coordinates !== false;
  settingsModal.classList.remove("hidden");
}

function closeSettings() {
  const settings = {
    density: Number($("density-setting").value),
    haptics: $("haptics-setting").checked,
    coordinates: $("coordinates-setting").checked
  };
  saveManager.saveSettings(settings);
  if (game) game.settings = settings;
  $("position-readout").parentElement.style.visibility = settings.coordinates ? "visible" : "hidden";
  settingsModal.classList.add("hidden");
}

$("start-button").addEventListener("click", showGame);
$("menu-settings-button").addEventListener("click", () => openSettings(false));
$("game-settings-button").addEventListener("click", () => openSettings(true));
$("close-settings").addEventListener("click", closeSettings);
$("done-settings").addEventListener("click", closeSettings);
$("home-button").addEventListener("click", () => { game?.persist(); showMenu(); });
$("flag-mode-button").addEventListener("click", () => game?.setFlagMode(!game.flagMode));

$("new-world-button").addEventListener("click", () => confirmModal.classList.remove("hidden"));
$("cancel-new-world").addEventListener("click", () => confirmModal.classList.add("hidden"));
$("confirm-new-world").addEventListener("click", () => {
  // Initialise through showGame so the game receives all UI callbacks even
  // when the player creates their first world from the main menu.
  showGame();
  game.settings = saveManager.loadSettings();
  game.newWorld();
  confirmModal.classList.add("hidden");
});

settingsModal.addEventListener("click", e => { if (e.target === settingsModal) closeSettings(); });
confirmModal.addEventListener("click", e => { if (e.target === confirmModal) confirmModal.classList.add("hidden"); });
window.addEventListener("beforeunload", () => game?.persist());

showMenu();
