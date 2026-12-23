// Pruebas del aviso de versión nueva: node --test tests/version.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { hayNueva } from "../version-lib.js";

const A = "Wed, 23 Dec 2026 10:00:00 GMT", B = "Wed, 23 Dec 2026 12:30:00 GMT";

test("avisa solo si lo publicado es posterior a lo abierto", () => {
  assert.equal(hayNueva(A, B), true);
  assert.equal(hayNueva(A, A), false);
  assert.equal(hayNueva(B, A), false); // servidor con la copia anterior
});

test("sin conexión o sin fecha no avisa", () => {
  for (const x of [null, undefined, "", "no es una fecha"]) {
    assert.equal(hayNueva(A, x), false);
    assert.equal(hayNueva(x, B), false);
  }
});
