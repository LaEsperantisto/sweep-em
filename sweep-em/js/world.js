// Deterministic world generation. A coordinate always produces the same result
// for a given world seed and mine density, so the map can be explored forever.
export class World {
  constructor(seed, density) {
    this.seed = seed >>> 0;
    this.density = density;
  }

  hash(x, y) {
    let h = this.seed ^ Math.imul(x | 0, 0x45d9f3b) ^ Math.imul(y | 0, 0x119de1f3);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  isMine(x, y) { return this.hash(x, y) < this.density; }

  countAround(x, y) {
    let count = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx || dy) && this.isMine(x + dx, y + dy)) count++;
      }
    }
    return count;
  }

  // A 6x6 square including the mine: offsets -2..+3 on each axis.
  lockArea(x, y, isLocked) {
    for (let dy = -2; dy <= 3; dy++)
      for (let dx = -2; dx <= 3; dx++)
        isLocked.add(`${x + dx},${y + dy}`);
  }
}
