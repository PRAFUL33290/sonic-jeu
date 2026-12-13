/**
 * On-screen controls panel (the #controls-bar element in index.html), drawn over the game at 70 % opacity.
 * It is rebuilt from the real key bindings, so a rebind in the menu shows up here too.
 * Key H shows or hides it during a game.
 */
import { formatKeyLabel } from "../managers/InputManager.js";

/**
 * Every special move of each character, with the player's own keys.
 * k holds the key labels (k.power, k.up, ...); each line is [keys shown, name, how].
 * A key list joined with "+" means "together", "/" means "either".
 */
const RIDER = (k) => [k.power, "Porté par Tails", `fait monter · ${k.up} lâcher · ${k.down} tomber`];
const FORMS = {
  tails: (k) => [
    [k.super, "Dark Tails", "↔ normal"],
    [`${k.transform}+${k.super}`, "Super Dark Tails", "en Dark"],
  ],
  knuckles: (k) => [
    [k.super, "Super Knuckles", "↔ normal"],
    [`${k.power}+${k.super}`, "Knuckles électrique", "en Super"],
    [`${k.transform}+${k.super}`, "Hyper Knuckles", "en Super"],
  ],
};
const POWERS = {
  sonic: (k) => [
    [k.super, "Transformations", "chaque appui change : 1 = Super Sonic jaune, 2 = Sonic rouge, 3 = Sonic normal"],
    [`${k.fly} maintenu`, "Vol", "vole vite avec les touches de direction (flammes bleues, ou dorées en Super), tapoter = monter, relâcher = retomber"],
    [`${k.aura} maintenu`, "Aura Super Saiyan", "l'aura grandit (rouge en Sonic rouge, et Sonic normal passe en Super) ; chargée = +30 % de vitesse, la terre tremble de plus en plus"],
    [`${k.super}+${k.teleport}`, "Attaque Super Sonic", "4 s de téléportations sur tout l'écran, éclairs partout"],
    [`${k.teleport}+${k.power}`, "Attaque ultime", "l'écran s'assombrit, 8 téléportations de feu, puis une énorme boule de feu lancée d'en haut : cratère, tous les robots à l'écran détruits, 3 coups sur Eggman (4 en Sonic rouge)"],
    [k.transform, "Tourbillon", "maintenir au sol"],
    [`${k.transform}+${k.left}/${k.right}`, "Turbo", "fonce à fond"],
    [`${k.teleport}+${k.left}/${k.right}/${k.up}/${k.down}`, "Téléportation", "maintenir, saute dans la direction"],
    [k.power, "Coup de poing éclair", "un éclair part du poing à chaque appui"],
    [`${k.power} maintenu`, "Kamehameha", "la boule grossit (éclairs bleus, dorés en Super, rouges en Sonic rouge : charge 3 fois plus vite) ; relâcher = tir, troue le sol"],
    [`${k.up} puis ${k.power}`, "Vol duo", "près de Tails"],
    RIDER(k),
  ],
  tails: (k) => [
    [`${k.teleport}+${k.left}/${k.right}/${k.up}/${k.down}`, "Warp sombre", "en forme Dark"],
    [`${k.transform} maintenu`, "Tornade / attaque sombre", "attire les anneaux, détruit les robots proches"],
    [k.power, "Décoller", "au sol ou en l'air"],
    [`${k.power} maintenu`, "Monter", "8 s, recharge au sol"],
    [`${k.left}/${k.right}`, "Diriger", "relâcher Pouvoir = descendre"],
    [k.power, "Porter", "décoller près des alliés (2 max)"],
    [k.throw, "Lancer", "en vol : lance tout ce qu'il porte, devant (ou ${k.left}/${k.right}), ${k.down} = vers le bas"],
    [`${k.power} maintenu`, "Nager", "dans l'eau"],
  ],
  knuckles: (k) => [
    [`${k.down}+${k.transform}`, "Spin dash", "en forme Super, relâcher pour foncer"],
    [k.transform, "Séisme", "au sol, ou en l'air : plongeon puis séisme à l'atterrissage"],
    [k.power, "Coup de poing", "casse les rochers, lance les alliés"],
    [`${k.up} puis ${k.power}`, "Planer", "maintenir en l'air"],
    [`${k.up}/${k.down}`, "Escalade", "sur un mur violet"],
    [`${k.left}/${k.right}+${k.up}`, "Sauter du mur", "dos au mur"],
    [k.power, "S'accrocher", "à Tails qui vole"],
    RIDER(k),
  ],
};

const NAMES = { sonic: "SONIC", tails: "TAILS", knuckles: "KNUCKLES" };

function key(list) {
  const label = formatKeyLabel((list || [])[0]);
  const arrow = label.match(/^([←→↑↓]) /);
  return arrow ? arrow[1] : label;
}

function esc(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

/** "C+←/→" -> each key in its own chip, "+", "/" and words kept as text. */
function comboHtml(combo) {
  return String(combo)
    .split(/(\+| puis |\/| maintenu)/)
    .filter(Boolean)
    .map((part) => (/^(\+| puis |\/| maintenu)$/.test(part) ? `<i> ${esc(part.trim())} </i>` : `<kbd>${esc(part)}</kbd>`))
    .join("");
}

function card(index, charId, keys) {
  const move = `<kbd>${esc(key(keys.left))}</kbd><kbd>${esc(key(keys.right))}</kbd>`;
  const spaceJump = index === 0 && charId === "sonic" ? "<kbd>Espace</kbd>" : "";
  const rows = [
    ["Déplacer", move],
    ["Saut", `<kbd>${esc(key(keys.up))}</kbd>${spaceJump}`],
    ["Accroupi", `<kbd>${esc(key(keys.down))}</kbd>`],
    ["Pouvoir", `<kbd>${esc(key(keys.power))}</kbd>`],
  ];
  if (charId === "sonic") rows[3][0] = "Attaque";
  const special = { sonic: "Vitesse", tails: "Tornade", knuckles: "Séisme" }[charId];
  if (special) {
    rows.push([special, `<kbd>${esc(key(keys.transform))}</kbd>`]);
    if (!FORMS[charId]) rows.push(["Super", `<kbd>${esc(key(keys.super))}</kbd>`]);
  }
  const teleport = (keys.teleport || []).map(formatKeyLabel).join("/") || "?";
  if (charId === "sonic") rows.push(["Vol", `<kbd>${esc(key(keys.fly))}</kbd>`]);
  if (charId === "sonic" || charId === "tails") rows.push(["Téléport", comboHtml(teleport)]);
  if (charId === "sonic" && (keys.aura || []).length) rows.push(["Aura", `<kbd>${esc(key(keys.aura))}</kbd>`]);
  const labels = {};
  for (const action of ["left", "right", "up", "down", "power", "transform", "super", "fly", "aura"]) {
    labels[action] = key(keys[action]);
  }
  labels.teleport = teleport;
  // Throw: J2's $ key; a player without a throw key throws with the jump key while flying.
  labels.throw = (keys.throw || []).length ? key(keys.throw) : key(keys.up);
  const renderMove = ([combo, name, how]) =>
    `<li><span class="combo">${comboHtml(combo)}</span> <b>${esc(name)}</b> ${esc(how)}</li>`;
  const forms = (FORMS[charId]?.(labels) || []).map(renderMove).join("");
  const powers = (POWERS[charId]?.(labels) || []).map(renderMove).join("");
  return `
    <section class="ctrl-card p${index + 1}" data-character="${esc(charId)}">
      <h3>J${index + 1} · ${NAMES[charId] || esc(charId)}</h3>
      ${forms ? `<ul class="form-shortcuts" aria-label="Raccourcis de transformation">${forms}</ul>` : ""}
      <dl>${rows.map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join("")}</dl>
      <ul>${powers}</ul>
    </section>`;
}

/** players: [{ char, keys }] for each active player. */
export function showControlsOverlay(players, { godMode = false } = {}) {
  const el = typeof document !== "undefined" && document.getElementById("controls-bar");
  if (!el) return;
  const general = `
    <section class="ctrl-card general">
      <h3>PARTIE</h3>
      <dl>
        <dt>Pause</dt><dd><kbd>Échap</kbd></dd>
        <dt>Invincible</dt><dd><kbd>V</kbd> ${godMode ? "<span class=\"on\">ACTIF</span>" : "inactif"}</dd>
        <dt>Cette aide</dt><dd><kbd>H</kbd></dd>
      </dl>
    </section>`;
  el.innerHTML = players.map((p, i) => card(i, p.char, p.keys)).join("") + general;
  el.hidden = false;
}

export function setControlsOverlayVisible(on) {
  const el = typeof document !== "undefined" && document.getElementById("controls-bar");
  if (el && el.innerHTML.trim()) el.hidden = !on;
}

export function hideControlsOverlay() {
  const el = typeof document !== "undefined" && document.getElementById("controls-bar");
  if (el) el.hidden = true;
}
