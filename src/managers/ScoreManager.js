/** Score, fresh-ring life bonus, and the end-of-act tally. */

export class ScoreManager {
  constructor(run) {
    this.run = run;
  }

  add(points) {
    this.run.score += points;
    return this.run.score;
  }

  /** Counts only rings that were placed in the level, never scattered ones. */
  collectFresh() {
    this.run.rings += 1;
    this.run.freshRings += 1;
    const life = this.run.freshRings > 0 && this.run.freshRings % 100 === 0;
    if (life) this.run.lives += 1;
    return life;
  }

  tally({ time, secrets, noDamage, timeBonus, secretBonus, noDamageBonus, ringValue }) {
    const ringBonus = this.run.rings * ringValue;
    const parts = [
      { label: "ANNEAUX", value: ringBonus },
      { label: "TEMPS", value: timeBonus(time) },
      { label: "EXPLORATION", value: secrets * secretBonus },
    ];
    if (noDamage) parts.push({ label: "SANS DÉGÂT", value: noDamageBonus });
    const extra = parts.reduce((s, p) => s + p.value, 0);
    this.run.score += extra;
    return { parts, total: this.run.score, extra };
  }
}
