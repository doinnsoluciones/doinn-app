// Contactos: funciones puras (sin DOM ni base de datos). Se usan en contactos.js y en tests/contactos.test.mjs.
// Los proyectos guardan el cliente como texto (llega del Excel de planificación): se enlazan con la ficha por nombre o alias.

export const norm = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();
const claves = c => [c.nombre, ...(c.alias || [])].map(norm).filter(Boolean);

export const clienteDe = (texto, clientes) => { const k = norm(texto); return k ? clientes.find(c => claves(c).includes(k)) || null : null; };
export const proyectosDe = (c, proyectos) => { const ks = new Set(claves(c)); return proyectos.filter(p => ks.has(norm(p.cliente))); };

// Nombres de cliente que aparecen en proyectos y aún no tienen ficha (los más usados primero)
export function sinFicha(proyectos, clientes) {
  const ks = new Set(clientes.flatMap(claves)), m = new Map();
  proyectos.forEach(p => { const k = norm(p.cliente); if (!k || ks.has(k)) return; const x = m.get(k) || { nombre: (p.cliente || "").trim().toUpperCase(), n: 0 }; x.n++; m.set(k, x); });
  return [...m.values()].sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, "es"));
}

// Búsqueda: nombre, alias, NIF, población o una persona de contacto
export const busca = (c, q, personas = []) => {
  const k = norm(q); if (!k) return true;
  return [...claves(c), norm(c.nif), norm(c.poblacion), ...personas.map(p => norm(p.nombre))].some(v => v && v.includes(k));
};

// Limpieza al guardar: datos en MAYÚSCULAS (salvo correo y web), alias separados por comas
export const mayus = s => { const t = String(s ?? "").trim().replace(/\s+/g, " "); return t ? t.toUpperCase() : null; };
export const limpio = s => { const t = String(s ?? "").trim(); return t || null; };
export const correo = s => { const t = String(s ?? "").trim().toLowerCase(); return t || null; };
export const correoOk = s => !s || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export const aliasLee = s => [...new Set(String(s ?? "").split(",").map(mayus).filter(Boolean))];
export const webUrl = s => { const t = String(s ?? "").trim(); return !t ? null : /^https?:\/\//i.test(t) ? t : "https://" + t; };
