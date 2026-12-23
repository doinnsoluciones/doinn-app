// Pruebas de las secciones y la barra configurable: node --test tests/secciones.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { P, areas, paraBarra, leeBarra, deSiempre, aGuardar, activo } from "../secciones.js";

const todo = paraBarra(() => true, true), claves = todo.map(x => x.k);

test("cada sección tiene icono y el perfil solo ve las suyas", () => {
  for (const [, it] of areas(() => true, true)) for (const [k] of it) assert.ok(P[k], k);
  const op = paraBarra(k => k === "escaner", false).map(x => x.k);
  assert.ok(op.includes("escanear") && !op.includes("cartera") && !op.includes("indicadores"));
  assert.ok(!claves.includes("perfil"));
});

test("lee la preferencia, la opción anterior de arriba y descarta lo que no existe", () => {
  assert.deepEqual(leeBarra(undefined), { lado: "abajo", botones: null });
  assert.deepEqual(leeBarra({ menu_arriba: true }), { lado: "arriba", botones: null });
  assert.deepEqual(leeBarra({ menu_arriba: true, barra: { lado: "abajo", botones: null } }), { lado: "abajo", botones: null });
  assert.deepEqual(leeBarra({ barra: { lado: "centro", botones: ["cartera", "nada", "cartera", "toString", "perfil"] } }), { lado: "abajo", botones: ["cartera"] });
});

test("los de siempre, con Escanear en el centro", () => {
  assert.deepEqual(deSiempre(claves), ["proyectos", "plan", "escanear", "muelle", "indicadores"]);
  assert.deepEqual(deSiempre(["proyectos", "plan", "escanear"]), ["proyectos", "escanear", "plan"]);
  assert.deepEqual(deSiempre(["proyectos", "plan"]), ["proyectos", "plan"]);
});

test("al guardar no se pierden los botones que el perfil no ve ahora", () => {
  assert.equal(aGuardar(deSiempre(claves), claves, null), null);
  assert.deepEqual(aGuardar(["plan"], ["plan", "proyectos"], ["cartera", "plan"]), ["plan", "cartera"]);
  assert.deepEqual(aGuardar([], claves, null), []);
});

test("marca el botón de la ruta más concreta", () => {
  assert.equal(activo("#/panel/reunion/2026-12-23", todo), "pulso");
  assert.equal(activo("#/panel/reunion", todo.filter(x => x.k !== "pulso")), "indicadores");
  assert.equal(activo("#/plan/horas", todo), "horas");
  assert.equal(activo("#/plan/recursos", todo), "plan");
  assert.equal(activo("", todo), "proyectos");
  assert.equal(activo("#/p/12", todo), "proyectos");
  assert.equal(activo("#/menu", todo), null);
});
