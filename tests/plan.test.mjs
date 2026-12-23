// Pruebas de la ventana de la planificación: node --test tests/plan.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { ventana, desplaza, sigueVisible, suma, cambioSemana, lunesDe, tocaRecargar } from "../plan-lib.js";

const HOY = "2026-12-22";

test("al abrir, el primer día es el lunes de la semana actual, sea el día que sea", () => {
  for (let i = 0; i < 7; i++) {
    const hoy = suma("2026-12-21", i); // de lunes a domingo
    assert.equal(lunesDe(hoy), "2026-12-21");
    assert.deepEqual(ventana(lunesDe(hoy), hoy, 28), { limite: "2026-12-21", izq: 0, primero: "2026-12-21", tope: true });
  }
  assert.equal(lunesDe("2027-01-01"), "2026-12-28");
});

test("avanzando, el scroll a la izquierda se para en el límite", () => {
  assert.equal(ventana("2027-01-04", HOY, 28).primero, "2026-12-21");
  const lejos = ventana("2027-03-01", HOY, 28);
  assert.equal(lejos.izq, 28);
  assert.equal(lejos.tope, false);
});

test("con la flecha atrás se consulta el pasado sin límite", () => {
  const v = ventana("2026-12-08", HOY, 28);
  assert.equal(v.limite, null);
  assert.equal(v.primero, "2026-11-10");
});

test("al desplazar la ventana, un mismo día queda en la misma posición", () => {
  for (const [d0, n] of [[HOY, 28], ["2027-01-19", 28], ["2027-03-01", -28], ["2027-01-25", -28], ["2026-10-01", -28], ["2026-10-01", 28]]) {
    const r = desplaza(d0, HOY, 28, n);
    assert.equal(suma(ventana(r.d0, HOY, 28).primero, r.cols), ventana(d0, HOY, 28).primero);
  }
});

test("el scroll a la izquierda desde el futuro nunca pasa del límite", () => {
  const r = desplaza("2027-01-25", HOY, 28, -28);
  assert.equal(r.d0, "2026-12-28");
  assert.equal(ventana(r.d0, HOY, 28).primero, "2026-12-21");
  assert.equal(desplaza("2027-01-04", HOY, 28, -28).d0, "2026-12-21");
});

test("un proyecto desaparece cuando su última fase sale de los días visibles", () => {
  const f = fin => [["Carga", "2026-12-01", "2026-12-01"], ["Descarga", fin, fin]];
  assert.equal(sigueVisible(f("2026-12-18"), "2026-12-19"), false);
  assert.equal(sigueVisible(f("2026-12-19"), "2026-12-19"), true);
  assert.equal(sigueVisible(f("2027-01-10"), "2026-12-19"), true);
  assert.equal(sigueVisible([], "2026-12-19"), true);
});

test("la línea de cambio de semana va en los lunes, salvo en la primera columna", () => {
  const dias = Array.from({ length: 28 }, (_, i) => suma("2026-12-21", i)); // empieza en lunes
  assert.deepEqual(dias.filter(cambioSemana), ["2026-12-28", "2027-01-04", "2027-01-11"]);
  assert.equal(cambioSemana("2026-12-27", 5), false);
});

test("la pantalla de taller se recarga sola una vez cada madrugada", () => {
  const a = new Date(2026, 11, 22, 8).getTime();
  assert.equal(tocaRecargar(a, new Date(2026, 11, 22, 18)), false);
  assert.equal(tocaRecargar(a, new Date(2026, 11, 23, 4, 0, 10)), true);
  assert.equal(tocaRecargar(new Date(2026, 11, 23, 4, 0, 10).getTime(), new Date(2026, 11, 23, 4, 59)), false); // recién recargada
});
