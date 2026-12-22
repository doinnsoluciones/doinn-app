// Pruebas de deshacer e historial de la Cartera: node --test tests/cartera.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { reparte, actuales, iguales, lineas, delicado } from "../cartera-lib.js";

test("solo se confirma lo delicado", () => {
  assert.equal(delicado({ estado_com: "Pendiente" }, { estado_com: "Confirmado" }), "");
  assert.equal(delicado({ estado_com: "Pendiente" }, { estado_com: "Cancelado" }), "cancelar");
  assert.equal(delicado({ estado_com: "Cancelado" }, { estado_com: "Cancelado" }), "");
  assert.equal(delicado({ venta: 10000 }, { venta: 11900 }), "");
  assert.equal(delicado({ venta: 10000 }, { venta: 12500 }), "importe");
  assert.equal(delicado({ venta: 10000 }, { venta: 1000 }), "importe"); // un cero de menos
  assert.equal(delicado({ coste_est: 500 }, { coste_est: 900 }), ""); // menos de 1.000 €
  assert.equal(delicado({ venta: 10000 }, { venta: null }), "importe");
  assert.equal(delicado({ venta: null }, { venta: 50000 }), ""); // rellenar un hueco no molesta
  assert.equal(delicado({ nombre: "A" }, { nombre: "B" }), "");
});

test("cada campo vuelve a su tabla y se compara con lo que hay ahora", () => {
  assert.deepEqual(reparte({ venta: 5, cliente: "X", front_id: undefined }), { proyecto: { cliente: "X", front_id: null }, comercial: { venta: 5 } });
  assert.deepEqual(actuales({ venta: 1, nombre: 1 }, { nombre: "N" }, undefined), { venta: null, nombre: "N" });
  assert.equal(iguales({ venta: "10.5", cliente: null }, { venta: 10.5, cliente: undefined }), true);
  assert.equal(iguales({ venta: 0 }, { venta: null }), false);
});

test("las líneas del historial se leen bien", () => {
  const f = (i, e) => ({ evento_inicio: i, evento_fin: e });
  assert.deepEqual(lineas(f("2026-12-01", "2026-12-01"), f("2026-12-05", "2026-12-05")).map(l => l.etiqueta), ["Fecha del evento"]);
  assert.equal(lineas(f("2026-12-01", "2026-12-03"), f("2026-12-05", "2026-12-05")).length, 2);
  assert.deepEqual(lineas({ front_id: 1, front_nombre: "A" }, { front_id: 2, front_nombre: "B" }), [{ campo: "front_nombre", etiqueta: "Front", antes: "A", despues: "B" }]);
});
