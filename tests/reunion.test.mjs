// Pruebas de la reunión diaria: node --test tests/reunion.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { diaAnterior, diaSiguiente, esLaborable, ubicaPersona, repartoPersonal, estadoAcuerdo, cumplimientoAcuerdos, puntualidad, duraciones, fotoKpi, puedeReunion } from "../reunion-lib.js";

test("días laborables saltan fines de semana y festivos", () => {
  assert.equal(diaAnterior("2026-12-14"), "2026-12-11"); // lunes → viernes
  assert.equal(diaSiguiente("2026-12-11"), "2026-12-14");
  assert.equal(diaAnterior("2026-12-15", new Set(["2026-12-14"])), "2026-12-11");
  assert.equal(esLaborable("2026-12-12"), false);
});

test("ubicación: ausencia > montaje > fábrica", () => {
  const o = { id: 1 };
  assert.equal(ubicaPersona(o, "2026-12-16", []).donde, "fabrica");
  assert.equal(ubicaPersona(o, "2026-12-16", [{ operario_id: 1, fecha: "2026-12-16", codigo: "MO", proyecto_id: 5 }]).donde, "montaje");
  assert.equal(ubicaPersona(o, "2026-12-16", [{ operario_id: 1, fecha: "2026-12-16", codigo: "VA" }]).donde, "ausente");
  assert.equal(ubicaPersona(o, "2026-12-16", [{ operario_id: 1, fecha: "2026-12-16", codigo: "RE" }]).donde, "otros");
  const asg = [{ operario_id: 1, proyecto_id: 7, fase: "Desmontaje", fecha_inicio: "2026-12-15", fecha_fin: "2026-12-17" }];
  assert.equal(ubicaPersona(o, "2026-12-16", [], asg).cod, "DM");
});

const ops = [1, 2, 3].map(id => ({ id, nombre: "T" + id, grupo: "Taller", activo: true })).concat([{ id: 9, nombre: "Sub", grupo: "Subcontratas", activo: true }]);
const jm = (id, pid) => ({ operario_id: id, fecha: "2026-12-16", codigo: "MO", proyecto_id: pid });

test("norma: 1 fijo por montaje, 2 si es grande", () => {
  const r = repartoPersonal({ operarios: ops, jornadas: [jm(1, 5), jm(2, 5)], fecha: "2026-12-16", proyectos: [{ id: 5, nombre: "A" }] });
  assert.equal(r.exceso, 1);
  const g = repartoPersonal({ operarios: ops, jornadas: [jm(1, 5), jm(2, 5)], fecha: "2026-12-16", proyectos: [{ id: 5, nombre: "A", montaje_grande: true }] });
  assert.equal(g.exceso, 0);
});

test("montaje sin proyecto no cuenta como exceso", () => {
  const r = repartoPersonal({ operarios: ops, jornadas: [jm(1, null), jm(2, null), jm(3, null)], fecha: "2026-12-16", proyectos: [] });
  assert.equal(r.exceso, 0);
  assert.equal(r.montajes[0].sinProyecto, true);
});

test("subcontratas no cuentan como fijos", () => {
  const r = repartoPersonal({ operarios: ops, jornadas: [jm(9, 5)], fecha: "2026-12-16", proyectos: [{ id: 5, nombre: "A" }] });
  assert.equal(r.total, 3);
  assert.equal(r.exceso, 0);
  assert.equal(r.montajes[0].externos.length, 1);
});

test("estado de los acuerdos", () => {
  assert.equal(estadoAcuerdo({ estado: "abierto", fecha_limite: "2026-12-15" }, "2026-12-16"), "vencido");
  assert.equal(estadoAcuerdo({ estado: "abierto", fecha_limite: "2026-12-16" }, "2026-12-16"), "hoy");
  assert.equal(estadoAcuerdo({ estado: "abierto" }, "2026-12-16"), "abierto");
  assert.equal(estadoAcuerdo({ estado: "hecho", fecha_limite: "2026-12-10", cerrado_en: "2026-12-12" }, "2026-12-16"), "hecho tarde");
});

test("cumplimiento de acuerdos", () => {
  const c = cumplimientoAcuerdos([
    { estado: "hecho", fecha_limite: "2026-12-10", cerrado_en: "2026-12-09" },
    { estado: "hecho", fecha_limite: "2026-12-10", cerrado_en: "2026-12-12" },
    { estado: "descartado", fecha_limite: "2026-12-10" },
  ], "2026-12-01");
  assert.deepEqual(c, { n: 2, ok: 1, pct: 50 });
});

test("puntualidad y duración", () => {
  const p = puntualidad([{ asistente_id: 1, estado: "presente" }, { asistente_id: 1, estado: "tarde" }, { asistente_id: 1, estado: "justificado" }], [{ id: 1, nombre: "A" }]);
  assert.equal(p[0].pct, 50);
  assert.deepEqual(duraciones([{ cerrada: true, duracion_min: 10 }, { cerrada: true, duracion_min: 20 }, { cerrada: false }], 15), { n: 2, media: 15, enTiempo: 1 });
});

test("foto de KPIs", () => {
  const f = fotoKpi({ fabAyer: 3, cargAyer: 2, acuerdos: [{ estado: "abierto", fecha_limite: "2026-12-01" }], hoy: "2026-12-16" });
  assert.equal(f.fab_ayer, 3);
  assert.equal(f.acuerdos_vencidos, 1);
});

test("quién ve la reunión", () => {
  const S = p => ({ perfil: { aprobado: true, rol: "usuario", perfil: p } });
  assert.equal(puedeReunion(S("encargado")), true);
  assert.equal(puedeReunion(S("operario")), false);
  assert.equal(puedeReunion(S("front")), false);
  assert.equal(puedeReunion({ perfil: { aprobado: true, rol: "superadmin" } }), true);
  assert.equal(puedeReunion({ perfil: { aprobado: false, rol: "superadmin" } }), false);
});
