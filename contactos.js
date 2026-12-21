// Contactos: fichas de clientes y proveedores con sus personas de contacto.
// Los proveedores son los mismos que usan Compras; los clientes se enlazan con los proyectos por nombre (o alias).
const V = new URL(import.meta.url).search;
const C = await import("./contactos-lib.js" + V);
const falta = e => !!e && /does not exist|schema cache|42P01|42703|PGRST20[45]|Could not find/i.test((e.message || "") + (e.code || ""));

const todas = async (sb, t, cols, f = q => q) => { const out = []; for (let i = 0; ; i += 1000) { const { data, error } = await f(sb.from(t).select(cols)).range(i, i + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break; } return out; };

// Campos de empresa: [columna, etiqueta, tipo]
const CAMPOS = [["nif", "NIF / CIF"], ["direccion", "Dirección", "ancho"], ["cp", "C. P."], ["poblacion", "Población"], ["provincia", "Provincia"], ["pais", "País"],
  ["telefono", "Teléfono", "tel"], ["email", "Correo general", "email"], ["web", "Web", "web"], ["forma_pago", "Forma de pago"], ["notas", "Notas", "largo"]];

export async function vContactos(ctx, a = "", b = "") {
  const { $app, S, sb, esc, toast, can } = ctx;
  const esSuper = !!(S.perfilReal && S.perfilReal.rol === "superadmin" && !S.verComo);
  const editaCli = can("contactos"), editaProv = can("comprasEditar"), editaPers = can("contactos");
  const autor = (S.perfilReal && S.perfilReal.nombre) || (S.user && S.user.email.split("@")[0]) || "";
  $app.innerHTML = `<div class="loading">Cargando contactos…</div>`;
  let D;
  try {
    const [cli, prov, pers] = await Promise.all([todas(sb, "clientes", "*", q => q.order("nombre")), todas(sb, "proveedores", "*", q => q.order("nombre")), todas(sb, "contactos", "*", q => q.order("nombre"))]);
    D = { cli, prov, pers };
  } catch (e) {
    $app.innerHTML = falta(e) ? `<h1>Contactos</h1><div class="card tk-aviso"><b>Falta un paso en la base de datos.</b> Hay que ejecutar <span class="code">sql/048_contactos.sql</span> para activar esta sección.</div>` : `<div class="empty">No se pudieron cargar los contactos: ${esc(e.message)}</div>`;
    return;
  }
  const persDe = (tipo, id) => D.pers.filter(p => (tipo === "cliente" ? p.cliente_id : p.proveedor_id) === id).sort((x, y) => (y.principal - x.principal) || x.nombre.localeCompare(y.nombre, "es"));
  let nFact = null; // facturas por proveedor (solo se piden al abrir Proveedores)
  const cargaFacturas = async () => {
    if (nFact) return;
    try { const f = await todas(sb, "compras_facturas", "proveedor_id,fecha"); nFact = new Map(); f.forEach(x => { const m = nFact.get(x.proveedor_id) || { n: 0, ult: null }; m.n++; if (x.fecha && (!m.ult || x.fecha > m.ult)) m.ult = x.fecha; nFact.set(x.proveedor_id, m); }); }
    catch { nFact = new Map(); }
  };

  // ---------- Ficha de un cliente o proveedor ----------
  if ((a === "cliente" || a === "proveedor") && b) {
    const tipo = a, L = tipo === "cliente" ? D.cli : D.prov, x = L.find(c => c.id === +b);
    if (!x) { $app.innerHTML = `<a class="back" href="#/contactos/${tipo}s">‹ Contactos</a><div class="empty">No se encuentra esta ficha.</div>`; return; }
    if (tipo === "proveedor") await cargaFacturas();
    return ficha(tipo, x);
  }

  // ---------- Listado ----------
  let tab = a === "proveedores" ? "proveedores" : "clientes", q = a === "buscar" ? decodeURIComponent(b || "") : "";
  if (a === "buscar") { const c = C.clienteDe(q, D.cli); if (c) { location.replace("#/contactos/cliente/" + c.id); return; } }
  const lista = () => {
    const cli = tab === "clientes", L = cli ? D.cli : D.prov;
    const vis = L.filter(c => C.busca(c, q, persDe(cli ? "cliente" : "proveedor", c.id)));
    const sin = cli ? C.sinFicha(S.proyectos, D.cli).filter(s => !q || C.norm(s.nombre).includes(C.norm(q))) : [];
    const meta = c => {
      const ps = persDe(cli ? "cliente" : "proveedor", c.id), extra = cli ? C.proyectosDe(c, S.proyectos).length : (nFact && nFact.get(c.id) || { n: 0 }).n;
      return [c.nif, c.poblacion, ps.length ? `${ps.length} persona${ps.length > 1 ? "s" : ""} de contacto` : "sin personas de contacto", cli ? `${extra} proyecto${extra === 1 ? "" : "s"}` : nFact ? `${extra} factura${extra === 1 ? "" : "s"}` : ""].filter(Boolean).map(esc).join(" · ");
    };
    $app.innerHTML = `<div class="ct-page">
      <div class="pj-top"><h1>Contactos</h1>${(cli ? editaCli : editaProv) ? `<button class="btn" type="button" id="ct_n">${cli ? "Nuevo cliente" : "Nuevo proveedor"}</button>` : ""}</div>
      <p class="hint">Fichas de clientes y proveedores, con sus personas de contacto. Los proveedores son los mismos de Compras.</p>
      <div class="ct-bar"><div class="seg2" role="tablist"><a href="#/contactos/clientes" role="tab" ${cli ? 'class="on" aria-selected="true"' : ""}>Clientes · ${D.cli.length}</a><a href="#/contactos/proveedores" role="tab" ${cli ? "" : 'class="on" aria-selected="true"'}>Proveedores · ${D.prov.length}</a></div>
        <div class="search" style="margin:0;flex:1;min-width:220px"><input id="ct_q" type="search" placeholder="Buscar por nombre, NIF, población o persona" value="${esc(q)}" aria-label="Buscar"></div></div>
      <div class="card">${vis.length ? vis.map(c => `<a class="ct-row" href="#/contactos/${cli ? "cliente" : "proveedor"}/${c.id}"><span><b>${esc(c.nombre)}</b>${c.activo === false ? ' <span class="pill">inactivo</span>' : ""}<span class="code">${meta(c)}</span></span><span class="ct-fl" aria-hidden="true">›</span></a>`).join("")
        : `<p class="hint" style="margin:0">${q ? "Ninguna ficha coincide con la búsqueda." : cli ? "Todavía no hay fichas de clientes. Puedes crearlas desde la lista de abajo." : "No hay proveedores."}</p>`}</div>
      ${cli && sin.length ? `<details class="card ct-sin" ${D.cli.length < 5 || q ? "open" : ""}><summary><b>Clientes de proyectos sin ficha</b> <span class="code">${sin.length} ${sin.length > 1 ? "nombres" : "nombre"} en proyectos</span></summary>
        <p class="hint" style="margin-top:8px">Crea la ficha con un clic y después completa sus datos. Si dos nombres son la misma empresa, crea una ficha y añade el otro como alias.</p>
        ${sin.slice(0, 200).map(s => `<div class="lrow"><span><b>${esc(s.nombre)}</b> <span class="code">${s.n} proyecto${s.n > 1 ? "s" : ""}</span></span>${editaCli ? `<button class="btn ghost sm" type="button" data-cr="${esc(s.nombre)}">Crear ficha</button>` : ""}</div>`).join("")}</details>` : ""}
    </div>`;
    const qi = $app.querySelector("#ct_q");
    qi.oninput = () => { q = qi.value; const pos = qi.selectionStart; lista(); const n = $app.querySelector("#ct_q"); n.focus(); n.setSelectionRange(pos, pos); };
    const nb = $app.querySelector("#ct_n"); if (nb) nb.onclick = () => formEmpresa(cli ? "cliente" : "proveedor", null);
    $app.querySelectorAll("[data-cr]").forEach(bt => bt.onclick = async () => {
      const { data, error } = await sb.from("clientes").insert({ nombre: bt.dataset.cr, autor }).select().single();
      if (error) return toast("No se pudo crear la ficha: " + error.message);
      D.cli.push(data); location.hash = "#/contactos/cliente/" + data.id;
    });
  };
  if (tab === "proveedores") { await cargaFacturas(); }
  lista();

  // ---------- Ficha ----------
  function ficha(tipo, x) {
    const cli = tipo === "cliente", ed = cli ? editaCli : editaProv, ps = persDe(tipo, x.id);
    const val = ([k, , t]) => { const v = x[k]; if (!v) return "—"; if (t === "email") return `<a class="ct-a" href="mailto:${esc(v)}">${esc(v)}</a>`; if (t === "tel") return `<a class="ct-a" href="tel:${esc(v.replace(/\s/g, ""))}">${esc(v)}</a>`; if (t === "web") return `<a class="ct-a" href="${esc(C.webUrl(v))}" target="_blank" rel="noopener">${esc(v)}</a>`; return `<span class="tk-largo">${esc(v)}</span>`; };
    const pry = cli ? C.proyectosDe(x, S.proyectos).sort((p, q) => (q.fecha_carga || "").localeCompare(p.fecha_carga || "")) : [];
    const fa = !cli && nFact ? nFact.get(x.id) : null;
    $app.innerHTML = `<a class="back" href="#/contactos/${tipo}s">‹ Contactos</a>
      <div class="pj-top"><h1>${esc(x.nombre)}</h1>${ed ? `<button class="btn ghost" type="button" id="ct_e">Editar datos</button>` : ""}</div>
      <p class="hint">${cli ? "Cliente" : "Proveedor"}${(x.alias || []).length ? ` · también aparece como ${esc(x.alias.join(", "))}` : ""}${x.activo === false ? " · inactivo" : ""}</p>
      <div class="fgrid">
        <div class="card"><h2>Datos de la empresa</h2><dl class="kv">${CAMPOS.map(c => `<dt>${c[1]}</dt><dd>${val(c)}</dd>`).join("")}</dl></div>
        <div class="card"><div class="pj-top"><h2>Personas de contacto</h2>${editaPers ? `<button class="btn sm" type="button" id="ct_pn">Añadir persona</button>` : ""}</div>
          ${ps.length ? ps.map(p => `<div class="ct-per"><div><b>${esc(p.nombre)}</b>${p.principal ? ' <span class="pill ok">principal</span>' : ""}${p.cargo ? `<div class="code">${esc(p.cargo)}</div>` : ""}
            <div class="ct-lk">${p.telefono ? `<a class="ct-a" href="tel:${esc(p.telefono.replace(/\s/g, ""))}">${esc(p.telefono)}</a>` : ""}${p.email ? `<a class="ct-a" href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ""}</div>${p.notas ? `<div class="code tk-largo">${esc(p.notas)}</div>` : ""}</div>
            ${editaPers ? `<div class="ct-pa"><button class="btn ghost sm" type="button" data-pe="${p.id}">Editar</button><button class="link" type="button" data-px="${p.id}">Quitar</button></div>` : ""}</div>`).join("") : `<p class="hint" style="margin:0">Todavía no hay personas de contacto.</p>`}
        </div>
        ${cli ? `<div class="card"><h2>Proyectos <small class="code">${pry.length}</small></h2>${pry.length ? pry.slice(0, 60).map(p => `<a class="lrow" href="#/p/${p.id}"><span><b>${esc(p.nombre)}</b> <span class="code">${esc(p.codigo || "")}${p.fecha_carga ? " · carga " + new Date(p.fecha_carga + "T12:00:00").toLocaleDateString("es-ES") : ""}</span></span><span class="ct-fl" aria-hidden="true">›</span></a>`).join("") : `<p class="hint" style="margin:0">Ningún proyecto con este nombre de cliente. Si en el Excel aparece escrito de otra forma, añádelo como alias en «Editar datos».</p>`}</div>`
        : `<div class="card"><h2>Compras</h2><p style="margin:0">${fa && fa.n ? `${fa.n} factura${fa.n > 1 ? "s" : ""} registrada${fa.n > 1 ? "s" : ""} · la última del ${new Date(fa.ult + "T12:00:00").toLocaleDateString("es-ES")}` : "Sin facturas registradas."}</p>${can("compras") ? `<p class="hint" style="margin:8px 0 0">El detalle está en <a class="ct-a" href="#/compras">Compras</a>, filtrando por este proveedor.</p>` : ""}</div>`}
      </div>
      ${esSuper && cli ? `<p style="margin-top:6px"><button class="link" type="button" id="ct_x">Eliminar esta ficha de cliente</button></p>` : ""}`;
    const e = $app.querySelector("#ct_e"); if (e) e.onclick = () => formEmpresa(tipo, x);
    const pn = $app.querySelector("#ct_pn"); if (pn) pn.onclick = () => formPersona(tipo, x, null);
    $app.querySelectorAll("[data-pe]").forEach(bt => bt.onclick = () => formPersona(tipo, x, D.pers.find(p => p.id === +bt.dataset.pe)));
    $app.querySelectorAll("[data-px]").forEach(bt => bt.onclick = async () => {
      if (!confirm("¿Quitar esta persona de contacto?")) return;
      const id = +bt.dataset.px, { error } = await sb.from("contactos").delete().eq("id", id);
      if (error) return toast("No se pudo quitar: " + error.message);
      D.pers = D.pers.filter(p => p.id !== id); ficha(tipo, x);
    });
    const xx = $app.querySelector("#ct_x"); if (xx) xx.onclick = async () => {
      if (!confirm(`¿Eliminar la ficha de ${x.nombre} y sus personas de contacto? Los proyectos no se tocan. No se puede deshacer.`)) return;
      const { error } = await sb.from("clientes").delete().eq("id", x.id);
      if (error) return toast("No se pudo eliminar: " + error.message);
      location.hash = "#/contactos/clientes";
    };
  }

  // ---------- Formularios ----------
  function modal(html, onSubmit) {
    const box = document.createElement("div");
    box.innerHTML = `<div class="modal" id="ct_m"><form class="card mbox frm ct-form">${html}<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px"><button type="button" class="btn ghost" data-cx>Cancelar</button><button class="btn" type="submit">Guardar</button></div></form></div>`;
    document.body.appendChild(box);
    const f = box.querySelector("form"), cierra = () => { box.remove(); document.removeEventListener("keydown", k); };
    const k = ev => { if (ev.key === "Escape") cierra(); };
    document.addEventListener("keydown", k);
    box.querySelector("[data-cx]").onclick = cierra;
    box.querySelector(".modal").onclick = ev => { if (ev.target.id === "ct_m") cierra(); };
    f.querySelector("input,textarea").focus();
    f.onsubmit = async ev => { ev.preventDefault(); if (await onSubmit(f)) cierra(); };
  }
  function formEmpresa(tipo, x) {
    const cli = tipo === "cliente", v = x || {};
    const inp = ([k, l, t]) => t === "largo" ? `<label style="grid-column:1/-1">${l}<textarea data-k="${k}" rows="3" maxlength="2000">${esc(v[k] || "")}</textarea></label>`
      : `<label ${t === "ancho" ? 'style="grid-column:1/-1"' : ""}>${l}<input data-k="${k}" ${t === "email" ? 'type="email"' : t === "tel" ? 'type="tel"' : ""} maxlength="200" value="${esc(v[k] || "")}"></label>`;
    modal(`<h2 style="margin:0 0 10px">${x ? "Editar datos" : cli ? "Nuevo cliente" : "Nuevo proveedor"}</h2>
      <label>Nombre de la empresa *<input id="ce_n" required maxlength="200" value="${esc(v.nombre || "")}"></label>
      <label>También aparece como (alias, separados por comas)<input id="ce_al" maxlength="500" value="${esc((v.alias || []).join(", "))}"><small>${cli ? "Otras formas en que se escribe en el Excel de proyectos" : "Otras formas en que aparece en las facturas"}</small></label>
      <div class="two ct-g">${CAMPOS.map(inp).join("")}</div>
      ${x ? `<label class="ct-chk"><input type="checkbox" id="ce_act" ${v.activo === false ? "" : "checked"}> Activo</label>` : ""}`, async f => {
      const nombre = C.mayus(f.querySelector("#ce_n").value); if (!nombre) { toast("Escribe el nombre de la empresa."); return false; }
      const c = { nombre, alias: C.aliasLee(f.querySelector("#ce_al").value).filter(a => a !== nombre) };
      f.querySelectorAll("[data-k]").forEach(i => { const k = i.dataset.k; c[k] = k === "email" ? C.correo(i.value) : k === "web" ? C.limpio(i.value) : k === "notas" ? C.limpio(i.value) : C.mayus(i.value); });
      if (!C.correoOk(c.email)) { toast("El correo no parece correcto."); return false; }
      const otra = (cli ? D.cli : D.prov).find(o => o.id !== (x && x.id) && C.norm(o.nombre) === C.norm(nombre));
      if (otra) { toast(`Ya existe una ficha con ese nombre: ${otra.nombre}.`); return false; }
      const act = f.querySelector("#ce_act"); if (act) c.activo = act.checked;
      const t = cli ? "clientes" : "proveedores";
      if (x) {
        const { error } = await sb.from(t).update({ ...c, actualizado: new Date().toISOString() }).eq("id", x.id);
        if (error) { toast("No se pudo guardar: " + error.message); return false; }
        Object.assign(x, c); toast("Datos guardados"); ficha(tipo, x); return true;
      }
      const { data, error } = await sb.from(t).insert(cli ? { ...c, autor } : c).select().single();
      if (error) { toast("No se pudo crear: " + error.message); return false; }
      (cli ? D.cli : D.prov).push(data); location.hash = `#/contactos/${tipo}/${data.id}`; return true;
    });
  }
  function formPersona(tipo, x, p) {
    const v = p || {};
    modal(`<h2 style="margin:0 0 10px">${p ? "Editar persona de contacto" : "Nueva persona de contacto"}</h2><p class="hint">${esc(x.nombre)}</p>
      <label>Nombre y primer apellido *<input id="cp_n" required maxlength="120" value="${esc(v.nombre || "")}"></label>
      <label>Cargo o función<input id="cp_c" maxlength="120" value="${esc(v.cargo || "")}" placeholder="Producción, compras, administración…"></label>
      <div class="two"><label>Teléfono<input id="cp_t" type="tel" maxlength="40" value="${esc(v.telefono || "")}"></label><label>Correo<input id="cp_e" type="email" maxlength="160" value="${esc(v.email || "")}"></label></div>
      <label>Notas<textarea id="cp_o" rows="2" maxlength="1000">${esc(v.notas || "")}</textarea></label>
      <label class="ct-chk"><input type="checkbox" id="cp_p" ${v.principal ? "checked" : ""}> Contacto principal</label>`, async f => {
      const c = { nombre: C.mayus(f.querySelector("#cp_n").value), cargo: C.mayus(f.querySelector("#cp_c").value), telefono: C.limpio(f.querySelector("#cp_t").value), email: C.correo(f.querySelector("#cp_e").value), notas: C.limpio(f.querySelector("#cp_o").value), principal: f.querySelector("#cp_p").checked };
      if (!c.nombre) { toast("Escribe el nombre."); return false; }
      if (!C.correoOk(c.email)) { toast("El correo no parece correcto."); return false; }
      if (p) {
        const { error } = await sb.from("contactos").update(c).eq("id", p.id);
        if (error) { toast("No se pudo guardar: " + error.message); return false; }
        Object.assign(p, c);
      } else {
        const { data, error } = await sb.from("contactos").insert({ ...c, [tipo === "cliente" ? "cliente_id" : "proveedor_id"]: x.id }).select().single();
        if (error) { toast("No se pudo guardar: " + error.message); return false; }
        D.pers.push(data);
      }
      ficha(tipo, x); return true;
    });
  }
}
