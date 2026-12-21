// Pruebas de Contactos: node --test tests/contactos.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { norm, clienteDe, proyectosDe, sinFicha, busca, aliasLee, correoOk, mayus, webUrl } from "../contactos-lib.js";

test("los proyectos se enlazan con la ficha por nombre o alias, sin tildes ni mayúsculas", () => {
  const cli = [{ id: 1, nombre: "DANONE", alias: ["DANONE S.A."] }, { id: 2, nombre: "CAIXABANK", alias: [] }];
  const pr = [{ id: 10, cliente: "Danone" }, { id: 11, cliente: "DANONE S.A." }, { id: 12, cliente: "Iberdrola" }, { id: 13, cliente: "iberdrola " }, { id: 14, cliente: "" }];
  assert.equal(norm("Danone S.A."), "DANONE S A");
  assert.equal(clienteDe("danone", cli).id, 1);
  assert.equal(clienteDe("Danone, S.A.", cli).id, 1);
  assert.equal(clienteDe("X", cli), null);
  assert.deepEqual(proyectosDe(cli[0], pr).map(p => p.id), [10, 11]);
  assert.deepEqual(sinFicha(pr, cli), [{ nombre: "IBERDROLA", n: 2 }]);
});

test("búsqueda y limpieza de datos", () => {
  const c = { nombre: "MADERAS GARCÍA", nif: "B12345678", poblacion: "VALENCIA", alias: [] };
  assert.equal(busca(c, "garcia"), true);
  assert.equal(busca(c, "b1234"), true);
  assert.equal(busca(c, "ana", [{ nombre: "ANA PÉREZ" }]), true);
  assert.equal(busca(c, "zzz"), false);
  assert.deepEqual(aliasLee(" Maderas García SL, , maderas garcía sl"), ["MADERAS GARCÍA SL"]);
  assert.equal(mayus("  calle  mayor 3 "), "CALLE MAYOR 3");
  assert.equal(correoOk("a@b.es"), true); assert.equal(correoOk("a@b"), false); assert.equal(correoOk(null), true);
  assert.equal(webUrl("doinn.es"), "https://doinn.es");
});
