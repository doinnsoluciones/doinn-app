// Pruebas de Compras: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { totales, filtra, agrupa, claveDup, refClave, valida, ordena, leeNum, resumen } from "../compras-lib.js";

test("totales suman base, IVA y total y respetan los abonos", () => {
  const t = totales([{ base: 100, iva: 21, total: 121 }, { base: 50.1, iva: 10.52, total: 60.62 }, { base: -20, iva: -4.2, total: -24.2 }]);
  assert.deepEqual(t, { n: 3, base: 130.1, iva: 27.32, total: 157.42 });
});

test("totales de una lista vacía", () => assert.deepEqual(totales([]), { n: 0, base: 0, iva: 0, total: 0 }));

test("la referencia se compara sin puntos, guiones ni prefijo FRA", () => {
  assert.equal(refClave("FRA 2.026_IN_26.003.899"), refClave("2026-IN-26003899"));
  assert.equal(refClave("F260441"), "F260441");
});

test("misma factura en carpeta del mes y en COSTES del proyecto: se fusiona en una", () => {
  const g = agrupa([
    { proveedor_id: 1, referencia: "F260441", total: 121, ruta: "mes/F260441.pdf", carpeta_tipo: "Mes", mes_contable: "2026-10-01", familia_id: 2, hash: "a" },
    { proveedor_id: 1, referencia: "F 260441", total: 121, ruta: "proy/COSTES/F260441.pdf", carpeta_tipo: "Proyecto", proyecto_id: 77, hash: "b" },
  ]);
  assert.equal(g.length, 1);
  assert.equal(g[0].proyecto_id, 77);
  assert.equal(g[0].familia_id, 2);
  assert.equal(g[0].mes_contable, "2026-10-01");
  assert.equal(g[0].archivos.length, 2);
});

test("copia idéntica del archivo sin referencia legible: se fusiona por huella", () => {
  const g = agrupa([{ ruta: "a.pdf", hash: "zz", total: 10 }, { ruta: "b.pdf", hash: "zz", total: 10 }]);
  assert.equal(g.length, 1);
  assert.equal(g[0].archivos.length, 2);
});

test("misma referencia con distinto importe: no se fusiona y queda como posible duplicado", () => {
  const g = agrupa([{ proveedor_id: 1, referencia: "A1", total: 100, ruta: "x" }, { proveedor_id: 1, referencia: "A1", total: -100, ruta: "y" }]);
  assert.equal(g.length, 2);
  assert.ok(g.every(x => x.estado === "Posible duplicado"));
});

test("misma referencia de proveedores distintos: son facturas distintas", () => {
  const g = agrupa([{ proveedor_id: 1, referencia: "100", total: 5, ruta: "x" }, { proveedor_id: 2, referencia: "100", total: 5, ruta: "y" }]);
  assert.equal(g.length, 2);
  assert.ok(g.every(x => x.estado !== "Posible duplicado"));
});

test("claveDup usa la huella cuando no hay referencia", () => assert.equal(claveDup({ hash: "h1" }), "H|h1"));

test("filtros combinables", () => {
  const L = [
    { id: 1, fecha: "2026-10-05", proyecto_id: 5, proveedor_id: 1, familia_id: 2, estado: "Validada", total: 100, referencia: "A", descripcion: "TABLERO DM" },
    { id: 2, fecha: "2026-11-05", proyecto_id: null, proveedor_id: 2, familia_id: 3, estado: "Pendiente", total: 900, referencia: "B", descripcion: "PINTURA" },
    { id: 3, fecha: "2025-10-20", proyecto_id: 5, proveedor_id: 1, familia_id: 2, estado: "Pendiente", total: 50, referencia: "C" },
  ];
  assert.deepEqual(filtra(L, { anio: 2026 }).map(x => x.id), [1, 2]);
  assert.deepEqual(filtra(L, { mes: 10 }).map(x => x.id), [1, 3]);
  assert.deepEqual(filtra(L, { sinProyecto: true }).map(x => x.id), [2]);
  assert.deepEqual(filtra(L, { proyecto: 5, estado: "Pendiente" }).map(x => x.id), [3]);
  assert.deepEqual(filtra(L, { min: 60, max: 500 }).map(x => x.id), [1]);
  assert.deepEqual(filtra(L, { q: "tablero" }).map(x => x.id), [1]);
  assert.deepEqual(filtra(L, { desde: "2026-01-01", hasta: "2026-10-31" }).map(x => x.id), [1]);
  assert.deepEqual(totales(filtra(L, { proveedor: 1 })), { n: 2, base: 0, iva: 0, total: 150 });
});

test("validación: referencia obligatoria y base + IVA = total con tolerancia de céntimos", () => {
  assert.deepEqual(valida({ referencia: "X", proveedor: "P", base: 100, iva: 21, total: 121.03 }), []);
  assert.equal(valida({ referencia: "", proveedor: "P" }).length, 1);
  assert.equal(valida({ referencia: "X", proveedor: "P", base: 100, iva: 21, total: 130 }).length, 1);
  assert.equal(valida({ referencia: "X", proveedor: "P", fecha: "2026-13-40" }).length >= 1, true);
  assert.equal(valida({ referencia: "X", proveedor: "P", tipo: "Abono", total: 50 }).length, 1);
});

test("ordenar deja los vacíos al final", () => {
  const o = ordena([{ t: 5 }, { t: null }, { t: 1 }], "t", true);
  assert.deepEqual(o.map(x => x.t), [1, 5, null]);
  assert.deepEqual(ordena([{ t: 5 }, { t: null }, { t: 1 }], "t", false).map(x => x.t), [5, 1, null]);
});

test("importes en formato español", () => {
  assert.equal(leeNum("1.234,56"), 1234.56);
  assert.equal(leeNum("1234.56"), 1234.56);
  assert.equal(leeNum("-24,20 €"), -24.2);
});

test("resumen por familia ordenado por gasto", () => {
  const r = resumen([{ familia_id: 1, total: 10 }, { familia_id: 2, total: 50 }, { familia_id: 1, total: 15 }], f => f.familia_id);
  assert.deepEqual(r, [{ k: 2, n: 1, total: 50 }, { k: 1, n: 2, total: 25 }]);
});

test("formato de euros en español con miles", async () => {
  const { eur } = await import("../compras-lib.js");
  assert.equal(eur(1653.9), "1.653,90 €");
  assert.equal(eur(-24.2), "-24,20 €");
  assert.equal(eur(1234567.891), "1.234.567,89 €");
  assert.equal(eur(0), "0,00 €");
});

test("las líneas heredan los datos de su factura y se filtran por artículo", async () => {
  const { lineasPlanas, filtra } = await import("../compras-lib.js");
  const fac = [{ id: 1, fecha: "2026-10-05", proveedor_id: 7, proyecto_id: 5, familia_id: 1, estado: "Validada", referencia: "A", descripcion: "MATERIAL" }];
  const lin = [{ id: 10, factura_id: 1, descripcion: "TABLERO DM 19 MM 2440X1220", unidad: "ud", unidades: 20, precio: 21.5, importe: 430 },
    { id: 11, factura_id: 1, descripcion: "BISAGRA CAZOLETA", unidad: "ud", unidades: 50, precio: 0.8, importe: 40, familia_id: 2 },
    { id: 12, factura_id: 99, descripcion: "HUÉRFANA", importe: 1 }];
  const P = lineasPlanas(lin, fac);
  assert.equal(P.length, 2);
  assert.equal(P[0].proyecto_id, 5); assert.equal(P[0].familia_id, 1); assert.equal(P[1].familia_id, 2);
  assert.deepEqual(filtra(P, { q: "dm 19" }).map(x => x.id), [10]);
  assert.deepEqual(filtra(P, { familia: 2 }).map(x => x.id), [11]);
});

test("precio medio ponderado, mínimo y máximo solo si la unidad es la misma", async () => {
  const { statsLineas } = await import("../compras-lib.js");
  const s = statsLineas([{ unidad: "ud", unidades: 10, precio: 20, total: 200 }, { unidad: "UD", unidades: 30, precio: 24, total: 720 }]);
  assert.deepEqual([s.importe, s.unidades, s.pMedio, s.pMin, s.pMax], [920, 40, 23, 20, 24]);
  const m = statsLineas([{ unidad: "ud", unidades: 1, precio: 5, total: 5 }, { unidad: "m2", unidades: 2, precio: 3, total: 6 }]);
  assert.equal(m.pMedio, null); assert.equal(m.importe, 11);
});
