// Pruebas de Mis tareas: node --test tests/tareas.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { clave, misClaves, esMia, estado, enVista, ordena, cuenta } from "../tareas-lib.js";

test("los nombres se comparan sin tildes ni mayúsculas, con nombre + primer apellido", () => {
  assert.equal(clave("  ÓSCAR  Lobato Pérez "), "oscar lobato");
  const mias = misClaves({ nombre: "Óscar", operario_id: 10 }, [{ id: 10, nombre: "OSCAR LOBATO" }]);
  assert.deepEqual(mias, ["oscar", "oscar lobato"]);
  assert.equal(esMia({ responsable: "Oscar Lobato" }, mias), true);
  assert.equal(esMia({ responsable: "Said Harbi", implicados: ["Óscar Lobato"] }, mias), true);
  assert.equal(esMia({ responsable: "Said Harbi" }, mias), false);
  assert.equal(esMia({ responsable: "Oscar" }, ["oscar lobato"]), true); // solo nombre de pila
  assert.equal(esMia({ responsable: "Juan Pedro Belmonte" }, ["juan"]), false);
  assert.equal(esMia({ responsable: "Otra", origen: "personal", creado_por: "u1" }, [], "u1"), true);
  assert.equal(esMia({ responsable: "Otra", origen: "pulso", creado_por: "u1" }, [], "u1"), false);
});

test("estado y vistas según las fechas (lunes 21-12-2026)", () => {
  const hoy = "2026-12-21";
  const t = (o) => ({ estado: "abierto", ...o });
  assert.equal(estado(t({ fecha_limite: "2026-12-20" }), hoy), "vencida");
  assert.equal(estado(t({ fecha_limite: hoy }), hoy), "vence hoy");
  assert.equal(estado(t({ fecha_inicio: "2026-12-23" }), hoy), "programada");
  assert.equal(estado({ estado: "hecho", fecha_limite: "2026-12-20", cerrado_en: hoy }, hoy), "hecha tarde");
  assert.equal(enVista(t({ fecha_limite: "2026-12-18" }), "hoy", hoy), true);
  assert.equal(enVista(t({ fecha_inicio: hoy }), "hoy", hoy), false); // sin fecha límite: solo en «Todas»
  assert.equal(enVista(t({ fecha_limite: "2026-12-10" }), "semana", hoy), true); // lo vencido también cuenta esta semana
  assert.equal(enVista(t({ fecha_limite: "2026-12-27" }), "semana", hoy), true);
  assert.equal(enVista(t({ fecha_limite: "2026-12-28" }), "semana", hoy), false);
  assert.equal(enVista(t({ fecha_limite: "2026-12-18" }), "vencidas", hoy), true);
  assert.equal(enVista({ estado: "hecho" }, "todas", hoy), false);
  assert.equal(enVista({ estado: "descartado" }, "cerradas", hoy), true);
  assert.equal(enVista({ estado: "reserva" }, "todas", hoy), false);
  const l = [t({ id: 1, fecha_limite: "2026-12-30" }), t({ id: 2, prioridad: "alta", fecha_limite: "2026-12-31" }), t({ id: 3, fecha_limite: "2026-12-01", prioridad: "baja" })];
  assert.deepEqual(ordena(l, hoy).map(x => x.id), [3, 2, 1]);
  assert.equal(cuenta(l, hoy).vencidas, 1);
});
