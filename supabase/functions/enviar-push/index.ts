// Función edge «enviar-push» · avisos de Roubo en el móvil (push web). 21-12-2026.
// La llama la base de datos (trigger notif_push, sql/050) con { id } cada vez que se crea o se suma un aviso.
// También responde { accion: "clave" } con la clave PÚBLICA VAPID, que la app necesita para suscribir el dispositivo.
//
// Secretos (los mete Rafa en Supabase › Edge Functions › Secrets; aquí no hay ninguna clave):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase automáticamente.
//
// Se publica SIN verificación de JWT. Es seguro porque solo envía un aviso real, al dispositivo de su destinatario,
// si es reciente (5 min), está sin leer y aún no se ha enviado esa versión. Llamarla de más no hace nada.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import webpush from "npm:web-push@3.6.7";

const APP = "https://doinnsoluciones.github.io/doinn-app/";
const PUB = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const PRIV = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Hora actual en Madrid como minutos desde medianoche
const minutosMadrid = () => {
  const p = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const h = +(p.find(x => x.type === "hour")?.value ?? 0) % 24, m = +(p.find(x => x.type === "minute")?.value ?? 0);
  return h * 60 + m;
};
const aMin = (t: string) => { const [h, m] = String(t || "0:0").split(":").map(Number); return h * 60 + (m || 0); };
const enSilencio = (desde: string, hasta: string) => {
  const a = aMin(desde), b = aMin(hasta), n = minutosMadrid();
  return a === b ? false : a < b ? n >= a && n < b : n >= a || n < b;   // p. ej. 20:00–07:00 cruza medianoche
};

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const body = await req.json().catch(() => ({}));
  if (body.accion === "clave") return json({ clave: PUB || null });
  if (!PUB || !PRIV) return json({ enviado: 0, motivo: "faltan las claves VAPID" });
  const id = Number(body.id);
  if (!id) return json({ enviado: 0, motivo: "sin id" }, 400);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: n } = await sb.from("notificaciones").select("*").eq("id", id).maybeSingle();
  if (!n || n.leida_en) return json({ enviado: 0, motivo: "no existe o ya leído" });
  if (Date.now() - new Date(n.actualizada).getTime() > 5 * 60e3) return json({ enviado: 0, motivo: "antiguo" });
  if (n.push_enviada && new Date(n.push_enviada) >= new Date(n.actualizada)) return json({ enviado: 0, motivo: "ya enviado" });

  const { data: pref } = await sb.from("notif_preferencias").select("*").eq("user_id", n.destinatario).maybeSingle();
  const p = pref || { tipos_off: [], silencio: true, silencio_desde: "20:00", silencio_hasta: "07:00" };
  if ((p.tipos_off || []).includes(n.tipo)) return json({ enviado: 0, motivo: "tipo desactivado" });
  if (p.silencio && enSilencio(p.silencio_desde, p.silencio_hasta)) return json({ enviado: 0, motivo: "horario silencioso" });

  const { data: subs } = await sb.from("push_suscripciones").select("*").eq("user_id", n.destinatario);
  if (!subs || !subs.length) return json({ enviado: 0, motivo: "sin dispositivos" });

  webpush.setVapidDetails(APP, PUB, PRIV);
  const carga = JSON.stringify({ title: n.titulo, body: n.texto || "", url: APP + (n.enlace || "#/"), tag: n.clave || "n" + n.id });
  let enviado = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, { TTL: 3600, urgency: "normal" });
      enviado++;
      await sb.from("push_suscripciones").update({ ultima_ok: new Date().toISOString() }).eq("id", s.id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      // Dispositivo dado de baja o caducado: se quita
      if (code === 404 || code === 410) await sb.from("push_suscripciones").delete().eq("id", s.id);
      else console.error("push", code, String((e as Error).message || e).slice(0, 200));
    }
  }
  await sb.from("notificaciones").update({ push_enviada: new Date().toISOString() }).eq("id", n.id);
  return json({ enviado });
});
