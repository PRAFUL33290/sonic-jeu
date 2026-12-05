/** Builds Phaser animations from the measured manifest. Missing keys are skipped. */

export function sliceSheets(scene, manifest) {
  for (const [name, sheet] of Object.entries(manifest.sheets)) {
    if (name === "title" || !scene.textures.exists(name)) continue;
    const tex = scene.textures.get(name);
    sheet.frames.forEach((f, i) => {
      if (!tex.has(String(i))) tex.add(String(i), 0, f.x, f.y, f.w, f.h);
    });
  }
  sliceDigits(scene, manifest);
  buildSuperAura(scene);
}

/**
 * "Aura Super Saiyan" sheet (assets/effects/aura_super_saiyan.png, 4x4 frames on black).
 * Frames 1-8 rise, 9-12 are full power, 13-16 fade. Each frame is cut from its measured box,
 * set on a shared ground line, and the black turned into transparency so it glows over the level.
 */
export const SUPER_AURA_BOXES = [
  [62, 99, 107, 18], [282, 63, 108, 54], [502, 56, 111, 61], [718, 60, 118, 57],
  [59, 152, 116, 59], [277, 144, 121, 67], [495, 133, 125, 78], [711, 126, 133, 85],
  [49, 221, 137, 103], [268, 219, 139, 105], [488, 220, 139, 104], [709, 221, 139, 103],
  [50, 338, 136, 89], [274, 343, 128, 84], [495, 361, 127, 66], [717, 380, 122, 47],
];
const SUPER_AURA_CELL = { w: 144, h: 108 };

function buildSuperAura(scene) {
  if (!scene.textures.exists("auraSSsrc") || scene.textures.exists("auraSS")) return;
  const src = scene.textures.get("auraSSsrc").getSourceImage();
  const { w: cw, h: ch } = SUPER_AURA_CELL;
  const canvas = scene.textures.createCanvas("auraSS", cw * SUPER_AURA_BOXES.length, ch);
  const ctx = canvas.getContext();
  SUPER_AURA_BOXES.forEach(([x, y, w, h], i) => {
    const row = Math.floor(i / 4);
    const ground = Math.max(...SUPER_AURA_BOXES.slice(row * 4, row * 4 + 4).map((b) => b[1] + b[3]));
    const dx = i * cw + Math.round((cw - w) / 2);
    const dy = ch - (ground - y);
    ctx.drawImage(src, x, y, w, h, dx, dy, w, h);
  });
  const img = ctx.getImageData(0, 0, canvas.width, ch);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = Math.max(d[i], d[i + 1], d[i + 2]);
    if (a < 12) { d[i + 3] = 0; continue; }
    d[i] = Math.min(255, (d[i] * 255) / a);
    d[i + 1] = Math.min(255, (d[i + 1] * 255) / a);
    d[i + 2] = Math.min(255, (d[i + 2] * 255) / a);
    d[i + 3] = a;
  }
  ctx.putImageData(img, 0, 0);
  SUPER_AURA_BOXES.forEach((_, i) => canvas.add(String(i), 0, i * cw, 0, cw, ch));
  canvas.refresh();
  // Blue version (plain Sonic flying): red and blue swapped, so gold becomes cyan-blue and white stays white.
  const blue = scene.textures.createCanvas("auraSSblue", canvas.width, ch);
  const bd = new ImageData(new Uint8ClampedArray(d), canvas.width, ch);
  const p = bd.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i];
    p[i] = p[i + 2] * 0.55;
    p[i + 1] = p[i + 1] * 0.8;
    p[i + 2] = r;
  }
  blue.getContext().putImageData(bd, 0, 0);
  SUPER_AURA_BOXES.forEach((_, i) => blue.add(String(i), 0, i * cw, 0, cw, ch));
  blue.refresh();
}

function sliceDigits(scene, manifest) {
  const frames = manifest.sheets.hud?.frames;
  if (!frames || !frames[1]) return;
  const tex = scene.textures.get("hud");
  const f = frames[1];
  const dw = f.w / 10;
  for (let d = 0; d < 10; d++) {
    const name = `digit-${d}`;
    if (!tex.has(name)) tex.add(name, 0, f.x + Math.round(d * dw), f.y, Math.round(dw), f.h);
  }
}

export function registerAnims(scene, manifest) {
  for (const [sheet, anims] of Object.entries(manifest.anims)) {
    if (!scene.textures.exists(sheet)) continue;
    for (const [name, def] of Object.entries(anims)) {
      // "as" makes this sheet's frames replace another character's animation of the same name
      // ("name" when the animation's name differs from its key in the manifest).
      const key = `${def.as || sheet}:${def.name || name}`;
      if (def.as && scene.anims.exists(key) && !scene.anims.get(key).frames.every((f) => f.textureKey === sheet)) {
        scene.anims.remove(key);
      }
      if (scene.anims.exists(key)) continue;
      const frames = def.frames
        .map((ref) => {
          const [texture, index] = Array.isArray(ref) ? ref : [sheet, ref];
          return { key: texture, frame: String(index) };
        })
        .filter(({ key, frame }) => scene.textures.exists(key) && scene.textures.get(key).has(frame));
      if (!frames.length) continue;
      scene.anims.create({
        key,
        frames,
        frameRate: def.fps,
        repeat: def.loop ? -1 : 0,
      });
    }
  }
  if (scene.textures.exists("auraSS") && !scene.anims.exists("auraSS:rise")) {
    for (const [tex, name] of [["auraSS", "auraSS"], ["auraSSblue", "auraSSb"]]) {
      const f = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => ({ key: tex, frame: String(a + k) }));
      scene.anims.create({ key: `${name}:rise`, frames: f(0, 8), frameRate: 14, repeat: 0 });
      scene.anims.create({ key: `${name}:max`, frames: f(8, 11), frameRate: 14, repeat: -1 });
      scene.anims.create({ key: `${name}:fall`, frames: f(12, 15), frameRate: 16, repeat: 0 });
    }
  }
  buildBlueSuper(scene);
  const aura = manifest.sheets.aura;
  if (aura && scene.textures.exists("aura") && !scene.anims.exists("aura:loop")) {
    scene.anims.create({
      key: "aura:loop",
      frames: aura.frames.map((_, i) => ({ key: "aura", frame: String(i) })),
      frameRate: 16,
      repeat: -1,
    });
  }
}

/**
 * Blue copy of the Super Sonic sheet (superV2): every yellow pixel is turned Sonic blue, the rest
 * (skin, shoes, eyes) is left alone. Used when plain Sonic flies (R), so he takes Super Sonic's
 * flying poses without turning yellow. Each "super:x" animation drawn from superV2 gets a "superBlue:x" twin.
 */
function buildBlueSuper(scene) {
  if (!scene.textures.exists("superV2") || scene.textures.exists("superV2Blue")) return;
  const tex = scene.textures.get("superV2");
  const src = tex.getSourceImage();
  const canvas = scene.textures.createCanvas("superV2Blue", src.width, src.height);
  const ctx = canvas.getContext();
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, src.width, src.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min;
    if (max < 0.2 || c / max < 0.3) continue;
    let h = max === r ? ((g - b) / c) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
    h *= 60;
    if (h < 0) h += 360;
    if (h < 34 || h > 75) continue; // only the yellows / golds
    // Same shading, Sonic's blue hue (about 222 degrees), a bit darker.
    const v = max * 0.9, sat = Math.min(1, (c / max) * 1.05);
    const hh = 222 / 60, x = 1 - Math.abs((hh % 2) - 1);
    const [rr, gg, bb] = hh < 4 ? [0, x, 1] : [x, 0, 1]; // 222 deg sits between cyan and blue
    const m = v * (1 - sat);
    d[i] = Math.round((rr * sat * v + m) * 255);
    d[i + 1] = Math.round((gg * sat * v + m) * 255);
    d[i + 2] = Math.round((bb * sat * v + m) * 255);
  }
  ctx.putImageData(img, 0, 0);
  for (const name of tex.getFrameNames()) {
    const f = tex.get(name);
    canvas.add(name, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight);
  }
  canvas.refresh();
  for (const anim of scene.anims.anims.getArray()) {
    if (!anim.key.startsWith("super:")) continue;
    if (!anim.frames.every((f) => f.textureKey === "superV2")) continue;
    const key = anim.key.replace("super:", "superBlue:");
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frames: anim.frames.map((f) => ({ key: "superV2Blue", frame: f.textureFrame })),
      frameRate: anim.frameRate,
      repeat: anim.repeat,
    });
  }
}

export function playAnim(sprite, key) {
  if (!sprite?.scene?.anims.exists(key)) return false;
  if (sprite.anims.currentAnim?.key === key && sprite.anims.isPlaying) return true;
  sprite.play(key, true);
  return true;
}
