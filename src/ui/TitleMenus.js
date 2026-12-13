import { CHARACTERS, VIEW_EXTRA, VIEW_EXTRA_W, VIEW_H, VIEW_W } from "../gameConfig.js";

const HOME_ITEMS = [
  ["JOUER", "stage"],
  ["OPTIONS · JOUEURS", "character"],
  ["CRÉDITS", "credits"],
];

const PLAYER_FIELDS = ["character", "character2", "character3"];
const CARD_ART = [
  { id: "sonic", x: 32, y: 249, w: 487, h: 738 },
  { id: "tails", x: 528, y: 249, w: 483, h: 738 },
  { id: "knuckles", x: 1018, y: 249, w: 485, h: 738 },
];
const CARD_WIDTH = 121;
const CARD_HEIGHT = 184;

function text(scene, x, y, label, style = {}, origin = 0.5) {
  const node = scene.add.text(x, y, label, {
    fontFamily: "Arial, sans-serif", fontStyle: "bold", fontSize: "11px",
    color: "#f4f8ff", ...style,
  }).setOrigin(origin, 0.5);
  scene.root.add(node);
  return node;
}

function control(scene, x, y, width, height, label, select, { gold = false, focus = false, navigation = false } = {}) {
  const background = scene.add.rectangle(x, y + 1, width, height, 0x020b24, 0.6);
  const surface = scene.add.rectangle(x, y, width, height, gold ? 0xffcf53 : 0x0b2548, gold ? 1 : 0.88);
  scene.root.add([background, surface]);
  const paint = (over) => surface
    .setFillStyle(gold ? (over ? 0xffe591 : 0xffcf53) : (over ? 0x214f7c : 0x0b2548), gold ? 1 : 0.88)
    .setStrokeStyle(1, focus || over || gold ? 0xffe4a0 : 0x80abc7, focus || over || gold ? 1 : 0.7);
  paint(false);
  const ink = gold ? "#081731" : "#f4f8ff";
  const labelX = navigation ? x - width / 2 + 11 : x;
  text(scene, labelX, y, label, { color: ink }, navigation ? 0 : 0.5);
  if (navigation) {
    const chevron = scene.add.graphics();
    chevron.lineStyle(1.5, gold ? 0x081731 : 0xb6d9f4);
    const end = x + width / 2 - 12;
    chevron.beginPath().moveTo(end - 4, y - 4).lineTo(end, y).lineTo(end - 4, y + 4).strokePath();
    scene.root.add(chevron);
  }
  surface.setInteractive({ useHandCursor: true });
  surface.on("pointerover", () => paint(true));
  surface.on("pointerout", () => paint(false));
  surface.on("pointerdown", () => {
    scene.audio.click();
    select();
  });
}

export function drawHome(scene) {
  const shade = scene.add.graphics();
  shade.fillGradientStyle(0x05162d, 0x05162d, 0x05162d, 0x05162d, 0.78, 0, 0.6, 0);
  shade.fillRect(-VIEW_EXTRA_W / 2, -VIEW_EXTRA / 2, 286 + VIEW_EXTRA_W / 2, VIEW_H);
  scene.root.add(shade);

  text(scene, 30, 66, "SONIC", {
    fontFamily: "Arial Black, Arial, sans-serif", fontStyle: "bold italic", fontSize: "55px",
    color: "#ffda65", stroke: "#081a42", strokeThickness: 5,
    shadow: { offsetX: 2, offsetY: 3, color: "#06172f", fill: true },
  }, 0);
  text(scene, 35, 101, "R E T R O  A D V E N T U R E", {
    fontSize: "10px", stroke: "#081a42", strokeThickness: 3,
  }, 0);

  HOME_ITEMS.forEach(([label, page], index) => {
    control(scene, 114, 150 + index * 28, 158, 23, label, () => scene.goto(page), {
      gold: index === 0, focus: index === scene.homeFocus, navigation: true,
    });
  });
}

function setPlayerCount(scene, count) {
  scene.save.data.settings.players = count;
  scene.save.save();
  if (scene.characterPlayer >= count) focusPlayer(scene, count - 1);
  else scene.draw();
}

function focusPlayer(scene, player) {
  scene.characterPlayer = player;
  const assigned = scene.save.data.settings[PLAYER_FIELDS[player]];
  scene.characterFocus = Math.max(0, CARD_ART.findIndex(({ id }) => id === assigned));
  scene.draw();
}

function selectCharacter(scene, index) {
  scene.characterFocus = index;
  scene.save.data.settings[PLAYER_FIELDS[scene.characterPlayer]] = CARD_ART[index].id;
  scene.save.save();
  scene.draw();
}

export function drawCharacterSelect(scene) {
  const settings = scene.save.data.settings;
  const nPlayers = settings.players;
  const shade = scene.add.rectangle(240, 135, VIEW_W, VIEW_H, 0x041735, 0.6);
  scene.root.add(shade);
  text(scene, 31, 16, "CHOIX DES PERSONNAGES", { fontSize: "15px", color: "#ffdc75" }, 0);
  text(scene, 31, 36, "Attribuer à", { fontSize: "10px" }, 0);
  if (!scene.session) text(scene, 308, 18, "Joueurs", { fontSize: "10px" }, 0);

  for (let i = 0; i < PLAYER_FIELDS.length; i++) {
    if (!scene.session) control(scene, 364 + 34 * i, 18, 28, 18, String(i + 1), () => setPlayerCount(scene, i + 1), {
      gold: nPlayers === i + 1,
    });
    if (i < nPlayers) {
      control(scene, 103 + 37 * i, 36, 31, 17, `J${i + 1}`, () => focusPlayer(scene, i), {
        gold: scene.characterPlayer === i,
      });
    }
  }

  CARD_ART.forEach((card, index) => drawCharacterCard(scene, card, index, nPlayers));

  if (scene.session) {
    control(scene, 96, 252, 93, 21, "PAUSE", () => scene.goto("pause"));
    control(scene, 384, 252, 93, 21, "REPRENDRE", () => scene.resumeGame(), { gold: true });
    return;
  }
  control(scene, 96, 252, 93, 21, "RETOUR", () => scene.goto("main"));
  control(scene, 240, 252, 100, 21, "PARAMÈTRES", () => scene.goto("options"));
  control(scene, 384, 252, 93, 21, "JOUER", () => scene.goto("stage"), { gold: true });
}

function drawCharacterCard(scene, { id, x, y, w, h }, index, nPlayers) {
  const cx = 96 + 144 * index;
  const cy = 144;
  const isFocused = scene.characterFocus === index;
  const frame = scene.add.rectangle(cx, cy, CARD_WIDTH + 4, CARD_HEIGHT + 4, 0x061631, 0.9);
  scene.root.add(frame);

  if (scene.textures.exists("characterCards")) {
    const atlas = scene.textures.get("characterCards");
    if (!atlas.has(id)) atlas.add(id, 0, x, y, w, h);
    const art = scene.add.image(cx, cy, "characterCards", id).setDisplaySize(CARD_WIDTH, CARD_HEIGHT);
    scene.root.add(art);
  } else {
    const portrait = scene.add.image(cx, cy - 15, "hud", String(index + 3)).setScale(1.6);
    scene.root.add(portrait);
    text(scene, cx, cy + 40, CHARACTERS[id].name, { fontSize: "15px" });
  }

  const assigned = PLAYER_FIELDS.slice(0, nPlayers).flatMap((field, player) =>
    scene.save.data.settings[field] === id ? [player + 1] : [],
  );
  for (const [badgeIndex, number] of assigned.entries()) {
    const badgeX = cx - 44 + badgeIndex * 25;
    const active = scene.characterPlayer + 1 === number;
    scene.root.add(scene.add.rectangle(badgeX, cy - 81, 21, 14, active ? 0xffd568 : 0x061631, 0.95));
    text(scene, badgeX, cy - 81, `J${number}`, { fontSize: "9px", color: active ? "#081731" : "#ffffff" });
  }

  const paint = (over) => frame.setStrokeStyle(isFocused || over ? 2 : 1,
    isFocused || over ? 0xffdc75 : 0x527b9c);
  paint(false);
  const hit = scene.add.zone(cx, cy, CARD_WIDTH, CARD_HEIGHT).setInteractive({ useHandCursor: true });
  hit.on("pointerover", () => paint(true));
  hit.on("pointerout", () => paint(false));
  hit.on("pointerdown", () => {
    scene.audio.click();
    selectCharacter(scene, index);
  });
  scene.root.add(hit);
}

export function handleTitleMenuKey(scene, code) {
  if (scene.page === "main") {
    if (code === "Enter") {
      scene.audio.click();
      scene.goto(HOME_ITEMS[scene.homeFocus][1]);
    } else if (code === "ArrowUp" || code === "ArrowDown") {
      const direction = code === "ArrowUp" ? -1 : 1;
      scene.homeFocus = (scene.homeFocus + direction + HOME_ITEMS.length) % HOME_ITEMS.length;
      scene.draw();
    }
  } else if (scene.page === "character") {
    if (code === "Enter") {
      scene.audio.click();
      selectCharacter(scene, scene.characterFocus);
    } else if (code === "ArrowLeft" || code === "ArrowRight") {
      const direction = code === "ArrowLeft" ? -1 : 1;
      scene.characterFocus = (scene.characterFocus + direction + CARD_ART.length) % CARD_ART.length;
      scene.draw();
    } else if (/^Digit[123]$/.test(code)) {
      const player = Number(code.at(-1)) - 1;
      if (player < scene.save.data.settings.players) focusPlayer(scene, player);
    }
  }
}

export function initCharacterFocus(scene) {
  scene.characterPlayer = 0;
  scene.characterFocus = Math.max(0, CARD_ART.findIndex(({ id }) => id === scene.save.data.settings.character));
}
