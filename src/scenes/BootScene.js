import { VIEW_H, VIEW_W } from "../gameConfig.js";
import { registerAnims, sliceSheets } from "../managers/AnimationManager.js";
import { getAudio } from "../managers/AudioManager.js";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload() {
    // Start loading the title music now, while the pictures load, so it is ready on the title screen.
    getAudio().warmUp();
    this.load.json("manifest", "src/data/manifest.json");
    this.load.json("ghz1", "src/data/greenHillAct1.json");
    this.load.json("ghz2", "src/data/greenHillAct2.json");
    this.load.json("ghz3", "src/data/greenHillAct3.json");
    this.load.json("ghz4", "src/data/greenHillAct4.json");
    this.load.json("ghz5", "src/data/greenHillAct5.json");
    this.load.json("ghz6", "src/data/greenHillAct6.json");
    this.load.json("special", "src/data/specialStage.json");
  }

  create() {
    const manifest = this.cache.json.get("manifest");
    this.registry.set("manifest", manifest);
    const files = [
      ["ghz1", "ghz-1"],
      ["ghz2", "ghz-2"],
      ["ghz3", "ghz-3"],
      ["ghz4", "ghz-4"],
      ["ghz5", "ghz-5"],
      ["ghz6", "ghz-6"],
      ["special", "special"],
    ];
    for (const [cacheKey, id] of files) this.registry.set(`level:${id}`, this.cache.json.get(cacheKey));

    for (const [key, sheet] of Object.entries(manifest.sheets)) {
      if (key === "title") {
        this.load.image("title", "assets/title-lagoon.webp");
      } else {
        this.load.image(key, `reference/sonic-pack-ia/${sheet.file}`);
      }
    }
    this.load.image("characterCards", "Fiche de personnages Sonic rétro.png");
    this.load.image("auraSSsrc", "assets/effects/aura_super_saiyan.png");
    this.add.text(VIEW_W / 2, VIEW_H / 2 - 5, "CHARGEMENT", { fontFamily: "monospace", fontSize: "16px", color: "#ffe14a" }).setOrigin(0.5);
    this.load.once("complete", () => {
      sliceSheets(this, manifest);
      registerAnims(this, manifest);
      this.scene.start("menu");
    });
    this.load.start();
  }
}
