import assert from "node:assert/strict";
import test from "node:test";
import { carveCollider } from "../src/physics/crater.js";

function ground(shared) {
  // A 100 px wide flat tile at y = 200, earth 40 px deep.
  return { x: 0, y: 200, w: 100, h: 41, top: shared.top, bot: shared.bot };
}

test("le cratère ne creuse que les colonnes dans le cercle", () => {
  const shared = { top: new Array(100).fill(0), bot: new Array(100).fill(40) };
  const c = ground(shared);
  const carved = carveCollider(c, 50, 200, 10);
  assert.ok(carved.length >= 18 && carved.length <= 20);
  assert.equal(c.top[30], 0, "loin du cercle, le sol reste");
  assert.equal(c.top[70], 0);
  assert.equal(c.top[50], 10, "au centre, le sol descend au fond du cratère");
  assert.ok(c.top[42] > 0 && c.top[42] < 10, "les bords sont moins profonds");
});

test("les colonnes partagées entre tuiles ne sont pas modifiées", () => {
  const shared = { top: new Array(100).fill(0), bot: new Array(100).fill(40) };
  const a = ground(shared);
  const b = ground(shared);
  carveCollider(a, 50, 200, 10);
  assert.equal(b.top[50], 0);
  assert.equal(shared.top[50], 0);
});

test("un cratère plus profond que la tuile vide la colonne, sauf avec de la terre dessous", () => {
  const shared = { top: new Array(100).fill(0), bot: new Array(100).fill(40) };
  const bare = ground(shared);
  carveCollider(bare, 50, 200, 60);
  assert.equal(bare.top[50], -1, "sans terre dessous, plus rien");
  const onSoil = ground(shared);
  carveCollider(onSoil, 50, 200, 60, 300);
  assert.equal(onSoil.top[50], 60, "avec la terre peinte dessous, le cratère garde un fond");
  assert.equal(onSoil.bot[50], 300);
  assert.equal(onSoil.h, 301);
});

test("une explosion qui ne touche pas la tuile ne change rien", () => {
  const shared = { top: new Array(100).fill(0), bot: new Array(100).fill(40) };
  const c = ground(shared);
  assert.deepEqual(carveCollider(c, 300, 200, 20), []);
  assert.deepEqual(carveCollider(c, 50, 150, 20), [], "au-dessus du sol, trop haut pour l'atteindre");
  assert.equal(c.top, shared.top);
});
