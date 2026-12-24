import { CONFIG } from "./config.js";
import { World } from "./world.js";
import { SaveManager } from "./save.js";

const key = (x, y) => `${x},${y}`;
const parseKey = value => value.split(",").map(Number);

export class Game {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.callbacks = callbacks;
    this.saveManager = new SaveManager();
    this.settings = this.saveManager.loadSettings();
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.pointer = null;
    this.flagMode = false;
    this.toastTimer = null;
    this.loadOrCreate();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.bindInput();
    this.resize();
  }

  loadOrCreate() {
    const saved = this.saveManager.load();
    if (saved) {
      this.seed = saved.seed >>> 0;
      this.density = saved.density || CONFIG.defaultDensity;
      this.revealed = new Set(saved.revealed);
      this.flags = new Set(saved.flags || []);
      this.locked = new Set(saved.locked || []);
      this.minesHit = saved.minesHit || 0;
    } else this.createWorld();
    this.world = new World(this.seed, this.density);
  }

  createWorld() {
    this.seed = (crypto.getRandomValues(new Uint32Array(1))[0] || Date.now()) >>> 0;
    this.density = this.settings.density || CONFIG.defaultDensity;
    this.revealed = new Set();
    this.flags = new Set();
    this.locked = new Set();
    this.minesHit = 0;
  }

  newWorld() {
    this.createWorld();
    this.world = new World(this.seed, this.density);
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.persist();
    this.draw();
    this.updateStats();
  }

  persist() {
    const ok = this.saveManager.save(this);
    if (this.callbacks.onSaved) this.callbacks.onSaved(ok);
  }

  
  resize() {
      const rect = this.canvas.getBoundingClientRect();

      const dpr = Math.max(
          1,
          Math.min(window.devicePixelRatio || 1, 2)
      );

      this.width = Math.max(1, rect.width);
      this.height = Math.max(1, rect.height);
      this.dpr = dpr;

      // Explicitly set the canvas dimensions.
      this.canvas.style.display = "block";
      this.canvas.style.width = "100%";
      this.canvas.style.height = "100%";

      this.canvas.width = Math.round(this.width * dpr);
      this.canvas.height = Math.round(this.height * dpr);

      // Reacquire the context after resizing.
      this.ctx = this.canvas.getContext("2d", {
          alpha: false
      });

      if (!this.ctx) {
          console.error("Could not initialise canvas.");
          return;
      }

      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      this.draw();
  }


  cellSize() { return CONFIG.cellSize * this.camera.zoom; }
  screenToWorld(px, py) {
    const size = this.cellSize();
    return {
      x: Math.floor((px - this.width / 2) / size + this.camera.x),
      y: Math.floor((py - this.height / 2) / size + this.camera.y)
    };
  }
  worldToScreen(x, y) {
    const size = this.cellSize();
    return { x: (x - this.camera.x) * size + this.width / 2, y: (y - this.camera.y) * size + this.height / 2 };
  }

  bindInput() {
    this.canvas.addEventListener("contextmenu", e => e.preventDefault());
    this.canvas.addEventListener("pointerdown", e => {
      this.canvas.setPointerCapture(e.pointerId);
      this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, moved: false, button: e.button };
    });
    this.canvas.addEventListener("pointermove", e => {
      if (!this.pointer || this.pointer.id !== e.pointerId) return;
      const dx = e.clientX - this.pointer.lastX, dy = e.clientY - this.pointer.lastY;
      if (Math.abs(e.clientX - this.pointer.x) + Math.abs(e.clientY - this.pointer.y) > 5) this.pointer.moved = true;
      if (this.pointer.moved) {
        this.camera.x -= dx / this.cellSize();
        this.camera.y -= dy / this.cellSize();
        this.draw();
      }
      this.pointer.lastX = e.clientX; this.pointer.lastY = e.clientY;
      this.updatePosition();
    });
    this.canvas.addEventListener("pointerup", e => {
      if (!this.pointer || this.pointer.id !== e.pointerId) return;
      const p = this.pointer; this.pointer = null;
      if (!p.moved) {
        const rect = this.canvas.getBoundingClientRect();
        const cell = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        const wantsFlag = this.flagMode || e.button === 2;
        if (wantsFlag) this.toggleFlag(cell.x, cell.y); else this.dig(cell.x, cell.y);
      }
    });
    this.canvas.addEventListener("wheel", e => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const before = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      this.camera.zoom = Math.max(.55, Math.min(1.65, this.camera.zoom * (e.deltaY < 0 ? 1.1 : .9)));
      const after = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      this.camera.x += before.x - after.x; this.camera.y += before.y - after.y;
      this.draw();
    }, { passive: false });
    window.addEventListener("keydown", e => {
      if (e.key.toLowerCase() === "f" && !e.repeat) this.setFlagMode(!this.flagMode);
      if (e.key === "+" || e.key === "=") this.setZoom(1.1);
      if (e.key === "-") this.setZoom(.9);
    });
  }

  setZoom(factor) { this.camera.zoom = Math.max(.55, Math.min(1.65, this.camera.zoom * factor)); this.draw(); }

  setFlagMode(value) {
    this.flagMode = value;
    this.callbacks.onFlagMode?.(value);
  }

  toggleFlag(x, y) {
    const k = key(x, y);
    if (this.revealed.has(k) || this.locked.has(k)) return;
    if (this.flags.has(k)) this.flags.delete(k); else this.flags.add(k);
    this.persist(); this.draw(); this.updateStats();
  }

  dig(x, y) {
    const k = key(x, y);
    if (this.revealed.has(k) || this.flags.has(k) || this.locked.has(k)) return;
    if (this.world.isMine(x, y)) {
      this.minesHit++;
      this.world.lockArea(x, y, this.locked);
      this.flags.delete(k);
      this.callbacks.onToast?.("Mine found — a 6 × 6 zone is now locked.");
      if (this.settings.haptics && navigator.vibrate) navigator.vibrate([45, 35, 75]);
    } else {
      this.revealed.add(k);
      if (this.settings.haptics && navigator.vibrate) navigator.vibrate(12);
      // Flood-fill empty cells; bounded per action to keep the interface responsive.
      if (this.world.countAround(x, y) === 0) this.revealEmpty(x, y);
    }
    this.persist(); this.draw(); this.updateStats();
  }

  revealEmpty(startX, startY) {
    const queue = [[startX, startY]], seen = new Set([key(startX, startY)]);
    let cursor = 0;
    while (cursor < queue.length && cursor < 4500) {
      const [x, y] = queue[cursor++];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy, k = key(nx, ny);
        if (seen.has(k) || this.revealed.has(k) || this.flags.has(k) || this.locked.has(k) || this.world.isMine(nx, ny)) continue;
        seen.add(k); this.revealed.add(k);
        if (this.world.countAround(nx, ny) === 0) queue.push([nx, ny]);
      }
    }
  }

  updateStats() {
    this.callbacks.onStats?.({ cleared: this.revealed.size, minesHit: this.minesHit });
    this.updatePosition();
  }
  updatePosition() {
    this.callbacks.onPosition?.({ x: Math.round(this.camera.x), y: Math.round(this.camera.y) });
  }

  
  draw() {
      if (!this.ctx || !this.width || !this.height) {
          return;
      }

      const ctx = this.ctx;

      const w = this.width;
      const h = this.height;
      const size = this.cellSize();

      // Reset rendering state.
      ctx.setTransform(
          this.dpr || 1,
          0,
          0,
          this.dpr || 1,
          0,
          0
      );

      ctx.globalAlpha = 1;

      // Draw the background.
      ctx.fillStyle = "#121d26";
      ctx.fillRect(0, 0, w, h);

      // Determine which cells are visible.
      const minX = Math.floor(
          this.camera.x - w / (2 * size)
      ) - CONFIG.renderPadding;

      const maxX = Math.ceil(
          this.camera.x + w / (2 * size)
      ) + CONFIG.renderPadding;

      const minY = Math.floor(
          this.camera.y - h / (2 * size)
      ) - CONFIG.renderPadding;

      const maxY = Math.ceil(
          this.camera.y + h / (2 * size)
      ) + CONFIG.renderPadding;

      // Render visible cells.
      for (let y = minY; y <= maxY; y++) {
          for (let x = minX; x <= maxX; x++) {

              const p = this.worldToScreen(x, y);
              const k = key(x, y);

              const inset = Math.max(1, size * 0.045);

              const left = Math.round(
                  p.x - size / 2 + inset
              );

              const top = Math.round(
                  p.y - size / 2 + inset
              );

              const cellWidth = Math.max(
                  1,
                  Math.ceil(size - inset * 2)
              );

              const cellHeight = Math.max(
                  1,
                  Math.ceil(size - inset * 2)
              );

              // Determine cell appearance.
              let fill = "#263640";
              let stroke = "#40535e";

              if (this.locked.has(k)) {
                  fill = "#222d36";
                  stroke = "#394650";
              }
              else if (this.revealed.has(k)) {
                  fill = "#34473e";
                  stroke = "#536b54";
              }
              else if (this.flags.has(k)) {
                  fill = "#35434a";
                  stroke = "#b5d77e";
              }

              // Draw the cell.
              ctx.fillStyle = fill;

              ctx.fillRect(
                  left,
                  top,
                  cellWidth,
                  cellHeight
              );

              ctx.strokeStyle = stroke;
              ctx.lineWidth = 1;

              ctx.strokeRect(
                  left + 0.5,
                  top + 0.5,
                  cellWidth - 1,
                  cellHeight - 1
              );

              // Locked cells.
              if (this.locked.has(k)) {

                  ctx.fillStyle = "#9aa8ae";
                  ctx.font = `${Math.max(9, size * 0.38)}px sans-serif`;

                  ctx.textAlign = "center";
                  ctx.textBaseline = "middle";

                  ctx.fillText("×", p.x, p.y);
              }

              // Flagged cells.
              else if (this.flags.has(k)) {

                  ctx.fillStyle = "#c6ef82";
                  ctx.font = `${size * 0.48}px sans-serif`;

                  ctx.textAlign = "center";
                  ctx.textBaseline = "middle";

                  ctx.fillText("⚑", p.x, p.y + 1);
              }

              // Revealed cells.
              else if (this.revealed.has(k)) {

                  const count = this.world.countAround(x, y);

                  if (count > 0) {

                      const palette = [
                          "",
                          "#8ec9e8",
                          "#9edb9c",
                          "#e7a477",
                          "#c5a5ed",
                          "#e27f78",
                          "#83d3cb",
                          "#e7c77f",
                          "#c5d0d0"
                      ];

                      ctx.fillStyle = palette[count];

                      ctx.font = `700 ${Math.max(11, size * 0.43)}px monospace`;

                      ctx.textAlign = "center";
                      ctx.textBaseline = "middle";

                      ctx.fillText(
                          String(count),
                          p.x,
                          p.y + 0.5
                      );
                  }
                  else {

                      ctx.fillStyle = "#7c9a7b";

                      ctx.beginPath();

                      ctx.arc(
                          p.x,
                          p.y,
                          Math.max(1.5, size * 0.045),
                          0,
                          Math.PI * 2
                      );

                      ctx.fill();
                  }
              }
          }
      }
  }


  destroy() { this.resizeObserver?.disconnect(); this.persist(); }
}
