import { test } from "node:test";
import assert from "node:assert/strict";
import { ELEMENTOS, GRUPOS, estadoColor } from "../nave3d.js";

test("cada elemento de la nave tiene código único, grupo conocido y alguna forma", () => {
  const cods = ELEMENTOS.map(e => e.c);
  assert.equal(new Set(cods).size, cods.length);
  for (const e of ELEMENTOS) {
    assert.ok(GRUPOS[e.g], e.c + ": grupo " + e.g);
    assert.ok(["p", "c", "a"].includes(e.f), e.c);
    assert.ok(e.p || e.zona || e.sala || e.cil || e.mod, e.c + " sin forma");
  }
});

test("las 18 máquinas de Mantenimiento están en la nave", () => {
  for (let i = 1; i <= 18; i++) assert.ok(ELEMENTOS.some(e => e.c === "MAQ-" + String(i).padStart(2, "0")), "falta MAQ-" + i);
});

test("estadoColor: avería > toca > en servicio", () => {
  assert.equal(estadoColor({ abiertas: [1], prevT: ["Preventivo vencido", "bad"] }), "bad");
  assert.equal(estadoColor({ abiertas: [], prevT: ["Preventivo vencido", "bad"] }), "warn");
  assert.equal(estadoColor({ abiertas: [], limT: ["Limpieza: toca", "warn"] }), "warn");
  assert.equal(estadoColor({ abiertas: [], limT: ["Limpieza hace 2 d", "ok"] }), "ok");
  assert.equal(estadoColor(null), "ok");
});

test("flujos y zonas de estocaje bien formados", async () => {
  const { FLUJOS, ZONAS } = await import("../nave3d.js");
  assert.equal(new Set(ZONAS.map(z => z.c)).size, ZONAS.length);
  ZONAS.forEach(z => z.r.forEach(r => { assert.equal(r.length, 4); assert.ok(r[0] < r[1] && r[2] < r[3], z.c); }));
  FLUJOS.forEach(f => { assert.ok(f.n && Number.isInteger(f.col)); f.t.forEach(t => { assert.ok(t.length >= 2, f.n); t.forEach(p => assert.ok(p.every(Number.isFinite), f.n)); }); });
});
