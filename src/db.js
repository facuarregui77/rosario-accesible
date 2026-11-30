// Capa de datos: usa Supabase (nube, colaborativo) si hay claves configuradas;
// si no, cae automáticamente a localStorage (datos solo en este navegador).
//
// Variables de entorno necesarias para el modo nube (ver .env.example):
//   VITE_SUPABASE_URL
//   VITE_SUPABASE_ANON_KEY
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

// ¿Está configurada la nube?
export const cloud = Boolean(url && key);

// Cliente de Supabase cargado de forma diferida (lazy): la librería NO entra al bundle
// inicial, así la app (mapa + header) aparece más rápido. Se importa al primer uso.
let clientPromise = null;
function getClient() {
  if (!clientPromise) {
    clientPromise = import("@supabase/supabase-js").then(({ createClient }) => createClient(url, key));
  }
  return clientPromise;
}

const ACCESS_KEYS = ["bano", "rampa", "ascensor", "braille", "senas"];

// ---- Modo local (localStorage, vía window.storage) ----
const local = {
  async loadAll() {
    const out = { overrides: {}, reviews: {} };
    try {
      const ov = await window.storage.get("access_overrides");
      if (ov && ov.value) out.overrides = JSON.parse(ov.value);
    } catch (e) { /* sin datos */ }
    try {
      const rv = await window.storage.get("reviews_all");
      if (rv && rv.value) out.reviews = JSON.parse(rv.value);
    } catch (e) { /* sin datos */ }
    try {
      const pl = await window.storage.get("places_custom");
      out.places = pl && pl.value ? JSON.parse(pl.value) : [];
    } catch (e) { out.places = []; }
    return out;
  },
  async savePlaces(arr) {
    try { await window.storage.set("places_custom", JSON.stringify(arr || [])); } catch (e) {}
  },
  async saveAccess(overrides) {
    try { await window.storage.set("access_overrides", JSON.stringify(overrides)); } catch (e) {}
  },
  async saveReviews(reviews) {
    try { await window.storage.set("reviews_all", JSON.stringify(reviews)); } catch (e) {}
  },
  async clearMyAccess() {
    try { await window.storage.delete("access_overrides"); } catch (e) {}
  },
  async loadSuggestions() {
    try { const r = await window.storage.get("suggestions_pending"); return r && r.value ? JSON.parse(r.value) : []; } catch (e) { return []; }
  },
  async saveSuggestions(arr) {
    try { await window.storage.set("suggestions_pending", JSON.stringify(arr || [])); } catch (e) {}
  },
};

// ---- Modo nube (Supabase) ----
async function cloudLoadAll() {
  const overrides = {}, reviews = {};
  const sb = await getClient();
  const [acc, rev, pl] = await Promise.all([
    sb.from("place_access").select("*"),
    sb.from("reviews").select("*").order("created_at", { ascending: true }),
    sb.from("places").select("*").order("created_at", { ascending: true }), // lugares sumados desde la app (si la tabla no existe, viene error y se ignora)
  ]);
  (acc.data || []).forEach((r) => {
    overrides[r.place_id] = {
      ...Object.fromEntries(ACCESS_KEYS.map((k) => [k, r[k] ?? null])),
      wheelchair: r.wheelchair ?? null, // estado general (semáforo); null = sin dato → se mantiene el de OSM
      _updatedAt: r.updated_at ?? null, // cuándo se cargó/actualizó (para mostrar "última actualización")
    };
  });
  (rev.data || []).forEach((r) => {
    (reviews[r.place_id] ||= []).push({ id: r.id, stars: r.stars, kind: r.kind || "experiencia", name: r.name, text: r.text, date: r.date });
  });
  const places = (pl.data || []).map((r) => ({ id: r.id, name: r.name, type: r.type, lat: Number(r.lat), lng: Number(r.lng), a: { bano: null, rampa: null, ascensor: null, braille: null, senas: null }, custom: true }));
  return { overrides, reviews, places };
}

// ---- API pública (la app usa esto, sin saber qué modo está activo) ----
export async function loadAll() {
  return cloud ? cloudLoadAll() : local.loadAll();
}

// Guardar/actualizar el detalle de accesibilidad de un lugar.
// `data` incluye los 5 criterios y (opcional) `wheelchair` (estado general).
// `nextOverrides` es el objeto completo (para el modo local); `placeId`/`data` para la nube.
export async function saveAccess(placeId, data, nextOverrides) {
  if (cloud) {
    const row = {
      place_id: placeId,
      ...Object.fromEntries(ACCESS_KEYS.map((k) => [k, data[k] ?? null])),
      wheelchair: data.wheelchair ?? null,
      updated_at: new Date().toISOString(),
    };
    const sb = await getClient();
    const { error } = await sb.from("place_access").upsert(row, { onConflict: "place_id" });
    if (error) console.error("Supabase saveAccess:", error.message);
  } else {
    await local.saveAccess(nextOverrides);
  }
}

// Agregar una reseña. `nextReviews` es el objeto completo (modo local).
export async function addReview(placeId, review, nextReviews) {
  if (cloud) {
    const sb = await getClient();
    const { error } = await sb.from("reviews").insert({
      place_id: placeId, stars: review.stars || null, kind: review.kind || "experiencia", name: review.name, text: review.text, date: review.date,
    });
    if (error) console.error("Supabase addReview:", error.message);
  } else {
    await local.saveReviews(nextReviews);
  }
}

// Borrar los datos cargados (solo tiene sentido en modo local).
export async function clearMyAccess() {
  if (!cloud) await local.clearMyAccess();
}

// ---- Sugerencias de accesibilidad del público (capa 2) ----
// Crear una sugerencia (queda 'pending'). `nextLocal` es la cola completa (modo local).
export async function addSuggestion(placeId, s, nextLocal) {
  if (cloud) {
    const sb = await getClient();
    const { error } = await sb.from("access_suggestions").insert({
      place_id: placeId,
      wheelchair: s.wheelchair ?? null,
      bano: s.bano ?? null, rampa: s.rampa ?? null, ascensor: s.ascensor ?? null, braille: s.braille ?? null, senas: s.senas ?? null,
      comment: s.comment || null, name: s.name || null, status: "pending",
    });
    if (error) console.error("Supabase addSuggestion:", error.message);
    return { error };
  }
  await local.saveSuggestions(nextLocal);
  return { error: null };
}

// Cargar las sugerencias pendientes (solo admin las puede leer en la nube por RLS).
export async function loadPendingSuggestions() {
  if (!cloud) return local.loadSuggestions();
  const sb = await getClient();
  const { data, error } = await sb.from("access_suggestions").select("*").eq("status", "pending").order("created_at", { ascending: true });
  if (error) { console.error("Supabase loadPendingSuggestions:", error.message); return []; }
  return data || [];
}

// Aprobar / rechazar una sugerencia. `nextLocal` es la cola restante (modo local).
export async function setSuggestionStatus(id, status, nextLocal) {
  if (!cloud) { await local.saveSuggestions(nextLocal || []); return; }
  const sb = await getClient();
  const { error } = await sb.from("access_suggestions").update({ status }).eq("id", id);
  if (error) console.error("Supabase setSuggestionStatus:", error.message);
}

// ---- Autenticación (modo nube) ----
// Login del admin. Devuelve { error } si falla.
export async function signIn(email, password) {
  if (!cloud) return { error: { message: "Supabase no está configurado." } };
  const sb = await getClient();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  return { error };
}
// Entrada al panel del equipo SIN contraseña: llega un enlace al mail. Solo para mails de la lista de
// colaboradores (si no está en la lista, ni se manda). Devuelve { error, noHabilitado }.
export async function enviarEnlace(email) {
  if (!cloud) return { error: { message: "Supabase no está configurado." } };
  const sb = await getClient();
  const correo = email.trim().toLowerCase();
  const { data: ok, error: e1 } = await sb.rpc("mail_habilitado", { correo });
  if (e1) return { error: e1 };
  if (!ok) return { noHabilitado: true };
  const { error } = await sb.auth.signInWithOtp({ email: correo, options: { emailRedirectTo: `${window.location.origin}/panel` } });
  return { error };
}
// Rol de quien está logueado: "dueño", "colaborador" o null (logueado pero fuera de la lista, o sin sesión)
export async function miRol(session) {
  if (!cloud || !session) return null;
  const sb = await getClient();
  const { data } = await sb.from("colaboradores").select("rol").eq("email", (session.user.email || "").toLowerCase()).maybeSingle();
  return data ? data.rol : null;
}
// Lista de colaboradores (la ve el equipo; agrega y saca el dueño)
export async function listarColaboradores() {
  const sb = await getClient();
  const { data, error } = await sb.from("colaboradores").select("*").order("agregado", { ascending: true });
  return { data: data || [], error };
}
export async function agregarColaborador(email, nombre) {
  const sb = await getClient();
  return sb.from("colaboradores").insert({ email: email.trim().toLowerCase(), nombre: nombre.trim() || null, rol: "colaborador" });
}
export async function sacarColaborador(email) {
  const sb = await getClient();
  return sb.from("colaboradores").delete().eq("email", email);
}
export async function signOut() {
  if (cloud) { const sb = await getClient(); await sb.auth.signOut(); }
}
// Sesión actual (o null).
export async function getSession() {
  if (!cloud) return null;
  const sb = await getClient();
  const { data } = await sb.auth.getSession();
  return data.session;
}
// Suscribirse a cambios de login/logout. Devuelve una función para desuscribir.
// El cliente se carga de forma diferida; la suscripción se engancha cuando está listo.
export function onAuthChange(cb) {
  if (!cloud) return () => {};
  let cancelled = false;
  let unsub = () => {};
  getClient().then((sb) => {
    if (cancelled) return;
    const { data } = sb.auth.onAuthStateChange((_event, session) => cb(session));
    unsub = () => data.subscription.unsubscribe();
  });
  return () => { cancelled = true; unsub(); };
}

// ---- Fotos por lugar (Supabase Storage, bucket "place-photos") ----
const PHOTO_BUCKET = "place-photos";

// Listar las fotos de un lugar (URLs públicas). Devuelve [] si no hay nube o no hay fotos.
export async function loadPhotos(placeId) {
  if (!cloud) return [];
  try {
    const sb = await getClient();
    const { data, error } = await sb.storage.from(PHOTO_BUCKET).list(placeId, { sortBy: { column: "created_at", order: "asc" } });
    if (error || !data) return [];
    return data.filter((f) => f.name && f.id).map((f) => ({
      name: f.name,
      path: `${placeId}/${f.name}`,
      url: sb.storage.from(PHOTO_BUCKET).getPublicUrl(`${placeId}/${f.name}`).data.publicUrl,
    }));
  } catch (e) { return []; }
}

// Subir una foto para un lugar (solo admin logueado). Devuelve { error }.
export async function uploadPhoto(placeId, file) {
  if (!cloud) return { error: { message: "Supabase no está configurado." } };
  const sb = await getClient();
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${placeId}/${Date.now()}.${ext}`;
  const { error } = await sb.storage.from(PHOTO_BUCKET).upload(path, file, { cacheControl: "3600", upsert: false });
  if (error) console.error("Supabase uploadPhoto:", error.message);
  return { error };
}

// Borrar una foto (solo admin).
export async function deletePhoto(path) {
  if (!cloud) return;
  const sb = await getClient();
  const { error } = await sb.storage.from(PHOTO_BUCKET).remove([path]);
  if (error) console.error("Supabase deletePhoto:", error.message);
}

// ---- Lugares agregados desde la app (tabla "places"; solo admin puede escribir) ----
// `nextLocal` es la lista completa de lugares propios (modo local).
export async function addPlace(place, nextLocal) {
  if (!cloud) { await local.savePlaces(nextLocal); return { error: null }; }
  const sb = await getClient();
  const { error } = await sb.from("places").insert({ id: place.id, name: place.name, type: place.type, lat: place.lat, lng: place.lng });
  if (error) console.error("Supabase addPlace:", error.message);
  return { error };
}
export async function deletePlace(id, nextLocal) {
  if (!cloud) { await local.savePlaces(nextLocal); return { error: null }; }
  const sb = await getClient();
  const { error } = await sb.from("places").delete().eq("id", id);
  if (error) console.error("Supabase deletePlace:", error.message);
  return { error };
}

// Borrar una opinión (solo admin). `nextReviews` es el objeto completo (modo local).
export async function deleteReview(id, nextReviews) {
  if (!cloud) { await local.saveReviews(nextReviews); return { error: null }; }
  const sb = await getClient();
  const { error } = await sb.from("reviews").delete().eq("id", id);
  if (error) console.error("Supabase deleteReview:", error.message);
  return { error };
}

// ---- Registro de errores (para enterarse si algo se rompe en el celular de alguien) ----
// Guarda como mucho 3 errores por sesión en la tabla "app_errors". Nunca rompe la app si falla.
let errorsSent = 0;
export async function logError(message, extra) {
  if (!cloud || errorsSent >= 3) return;
  errorsSent++;
  try {
    const sb = await getClient();
    await sb.from("app_errors").insert({
      message: String(message || "").slice(0, 500),
      detail: String(extra || "").slice(0, 2000),
      url: location.href.slice(0, 300),
      agent: navigator.userAgent.slice(0, 300),
    });
  } catch (e) { /* silencioso */ }
}
// Últimos errores registrados (solo admin, para el panel de Análisis).
export async function loadErrors(limit = 20) {
  if (!cloud) return [];
  try {
    const sb = await getClient();
    const { data } = await sb.from("app_errors").select("*").order("created_at", { ascending: false }).limit(limit);
    return data || [];
  } catch (e) { return []; }
}
