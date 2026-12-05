const TYPES = {
  rings10: { frame: 0, label: "10 ANNEAUX" },
  life: { frame: 1, label: "VIE" },
  invincible: { frame: 2, label: "INVINCIBLE" },
  electric: { frame: 3, label: "BOUCLIER ÉLEC." },
  fire: { frame: 4, label: "BOUCLIER FEU" },
  aqua: { frame: 5, label: "BOUCLIER AQUA" },
  shield: { frame: 6, label: "BOUCLIER" },
  speed: { frame: 7, label: "VITESSE" },
  coin: { frame: 8, label: "10 ANNEAUX" },
};

export class PowerUpManager {
  constructor(scene, defs) {
    this.scene = scene;
    this.items = defs.map((d) => {
      const info = TYPES[d.type] || TYPES.rings10;
      const s = scene.add.sprite(d.x, d.y, "powerups", String(info.frame)).setOrigin(0.5, 1).setScale(0.62).setDepth(4);
      return { ...d, sprite: s, info, broken: false };
    });
    this.floaters = [];
  }

  update(dt) {
    for (const f of this.floaters) {
      f.age += dt;
      f.sprite.y -= 18 * dt;
      f.sprite.alpha = Math.max(0, 1 - f.age);
      if (f.age > 1) f.sprite.destroy();
    }
    this.floaters = this.floaters.filter((f) => f.age <= 1);
  }

  tryBreak(players) {
    const list = (Array.isArray(players) ? players : [players]).filter((p) => p && !p.dead);
    for (const player of list) {
      if (!player.attacking && player.body.mode !== "glide") continue;
      const b = player.body;
      for (const item of this.items) {
        if (item.broken) continue;
        if (Math.abs(item.x - b.x) < 18 && Math.abs(item.y - b.y) < 28) {
          this.break(item);
          return { item, player };
        }
      }
    }
    return null;
  }

  break(item) {
    item.broken = true;
    const pop = this.scene.add.sprite(item.x, item.y - 16, "powerups", "9").setScale(0.62).setDepth(6);
    this.floaters.push({ sprite: pop, age: 0 });
    item.sprite.setFrame("10");
  }

  apply(item, player, ctx) {
    const run = ctx.run;
    switch (item.type) {
      case "rings10":
      case "coin":
        run.rings += 10;
        run.freshRings += 10;
        ctx.save?.addFreshRings(run.character, 10);
        if (Math.floor(run.freshRings / 100) > Math.floor((run.freshRings - 10) / 100)) {
          run.lives += 1;
          ctx.audio.life();
          return "VIE";
        }
        return "10 ANNEAUX";
      case "life":
        run.lives += 1;
        ctx.audio.life();
        return "VIE";
      case "invincible":
        player.grantInvuln();
        return "INVINCIBLE";
      case "electric":
        player.grantShield("electric");
        return "BOUCLIER ÉLEC.";
      case "fire":
        player.grantShield("fire");
        return "BOUCLIER FEU";
      case "aqua":
        player.grantShield("aqua");
        return "BOUCLIER AQUA";
      case "shield":
        player.grantShield("classic");
        return "BOUCLIER";
      case "speed":
        player.grantSpeed();
        return "VITESSE";
      default:
        return "";
    }
  }
}
