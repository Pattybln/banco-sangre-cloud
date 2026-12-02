/* API local de HemoCloud: misma idea que un servidor REST (GET / POST / PUT / DELETE)
   pero trabaja sobre una base de datos en localStorage. Sin red = instantáneo.
   Todas las validaciones y permisos por rol viven aquí; el front solo muestra e.message. */

const KEY_DB = 'hemocloud_db_v1';
const SESSION_KEY = 'hemocloud_sesion_activa';
const GRUPOS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];
const ROLES = ['Administrador de Red', 'Coordinador de Banco de Sangre', 'Médico Hemoterapeuta', 'Técnico de Laboratorio'];
const RX_PERSONA = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'.-]+$/;
const RX_LUGAR = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü0-9\s.,#°()\/-]+$/;
const RX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RX_TEL = /^\+?\d{7,15}$/;

// ---------- utilidades ----------
const err = (m, s = 400) => { const e = new Error(m); e.status = s; return e };
const hoyISO = () => new Date().toLocaleDateString('en-CA');
const iso = () => new Date().toISOString();
const hash53 = (str, seed = 0) => { // cyrb53: hash simple SOLO para demo (no es seguridad real)
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677) }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};
const hp = pw => hash53('hemocloud:' + pw);

// ---------- base de datos (localStorage) ----------
let DB;
function semilla() {
  const t = iso();
  return {
    seq: { usuarios: 1, stock: 3, donantes: 0, donaciones: 0, solicitudes: 0, campanas: 0, auditoria: 0 },
    usuarios: [{ id: 1, nombre_completo: 'Administrador Demo', correo: 'admin@hemocloud.bo', rol: 'Administrador de Red', hash: hp('Admin#2026'), activo: true, ultimo_acceso: null, creado_en: t }],
    stock: [
      { id: 1, centro_nombre: 'Hospital de Clínicas', ciudad_o_zona: 'Miraflores', grupo_sanguineo: 'O+', unidades: 12, campana_activa: null, activo: true },
      { id: 2, centro_nombre: 'Hospital del Niño', ciudad_o_zona: 'Miraflores', grupo_sanguineo: 'A-', unidades: 4, campana_activa: null, activo: true },
      { id: 3, centro_nombre: 'Banco Central de Sangre', ciudad_o_zona: 'Zona Central', grupo_sanguineo: 'B+', unidades: 8, campana_activa: 'Donación Directa', activo: true }
    ],
    donantes: [], donaciones: [], solicitudes: [], campanas: [], auditoria: []
  };
}
function dbLoad() {
  try { const raw = localStorage.getItem(KEY_DB); if (raw) { DB = JSON.parse(raw); return } } catch (_) { }
  DB = semilla(); dbSave();
}
function dbSave() { try { localStorage.setItem(KEY_DB, JSON.stringify(DB)) } catch (_) { } }
const nid = t => (DB.seq[t] = (DB.seq[t] || 0) + 1);
dbLoad();

// ---------- sesión y permisos ----------
const leerSesion = () => { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)) } catch (_) { return null } };
const cerrarLocal = () => { sessionStorage.removeItem(SESSION_KEY); if (!/login|registro/.test(location.pathname)) location.href = 'login.html' };
const pub = u => ({ id: u.id, nombre: u.nombre_completo, correo: u.correo, rol: u.rol });
const sesionDe = u => ({ token: 'u' + u.id, ...pub(u) });
const yo = () => { const s = leerSesion(), t = String((s && s.token) || ''); const u = t[0] === 'u' ? DB.usuarios.find(x => x.id === +t.slice(1)) : null; return u && u.activo ? u : null };
const auth = roles => {
  const u = yo(); if (!u) throw err('Inicia sesión para continuar', 401);
  if (roles && !roles.includes(u.rol)) throw err(`Tu rol actual (${u.rol}) no puede realizar esta acción. Roles permitidos: ${roles.join(' o ')}.`, 403);
  return u;
};
const ADMIN = 'Administrador de Red', COORD = 'Coordinador de Banco de Sangre';

// ---------- validadores ----------
const texto = (v, min, max, rx, msg) => { const s = String(v || '').trim().replace(/\s+/g, ' '); if (s.length < min || s.length > max || (rx && !rx.test(s))) throw err(msg); return s };
const entero = (v, min, max, msg) => { const s = String(v ?? '').trim(); if (!/^\d+$/.test(s)) throw err(msg); const n = Number(s); if (n < min || n > max) throw err(msg); return n };
const grupo = v => { if (!GRUPOS.includes(v)) throw err('Selecciona un grupo sanguíneo válido.'); return v };
const correoOk = v => { const s = String(v || '').trim().toLowerCase(); if (!s) throw err('Ingresa un correo electrónico.'); if (!RX_CORREO.test(s) || s.length > 120) throw err('Ingresa un correo electrónico válido (ejemplo: usuario@hospital.com).'); return s };
const claveFuerte = c => {
  if (!c) throw err('Ingresa una contraseña.');
  if (/\s/.test(c)) throw err('La contraseña no debe contener espacios en blanco.');
  if (c.length < 8) throw err('La contraseña debe tener al menos 8 caracteres.');
  if (!/[A-Z]/.test(c)) throw err('La contraseña debe incluir al menos una letra mayúscula (A-Z).');
  if (!/[a-z]/.test(c)) throw err('La contraseña debe incluir al menos una letra minúscula (a-z).');
  if (!/\d/.test(c)) throw err('La contraseña debe incluir al menos un número (0-9).');
  if (!/[@$!%*?&.#_\-]/.test(c)) throw err('La contraseña debe incluir al menos un carácter especial (@$!%*?&.#_-).');
  if (c.length > 64 || !/^[A-Za-z\d@$!%*?&.#_\-]+$/.test(c)) throw err('La contraseña contiene caracteres no permitidos o excede los 64 caracteres.');
  return c;
};
const insignia = n => n >= 5 ? 'Nivel 5+ Donaciones (Héroe)' : n === 1 ? 'Primera Donación' : 'Donante Activo';

// ---------- auditoría ----------
const audit = (u, tipo, gr, cambio, detalle) => DB.auditoria.push({ id: nid('auditoria'), tipo_movimiento: tipo, grupo_sanguineo: gr, cambio_unidades: cambio, detalle: `${detalle} · Por: ${u.nombre_completo} (${u.rol})`, fecha: iso(), activo: true });

// ---------- helpers de dominio ----------
const buscar = (tabla, id, msg) => { const x = DB[tabla].find(r => r.id === +id && r.activo !== false); if (!x) throw err(msg, 404); return x };
const stockDuplicado = (centro, gr, exceptoId) => DB.stock.some(s => s.activo && s.id !== exceptoId && s.centro_nombre.toLowerCase() === centro.toLowerCase() && s.grupo_sanguineo === gr);
function sumarUnidad(gr) { // +1 unidad al stock más reciente del grupo; si no hay, crea el registro central
  const act = DB.stock.filter(s => s.activo && s.grupo_sanguineo === gr).sort((a, b) => b.id - a.id)[0];
  if (act) { act.unidades++; return act }
  const nuevo = { id: nid('stock'), centro_nombre: 'Banco Central de Sangre', ciudad_o_zona: 'Zona Central', grupo_sanguineo: gr, unidades: 1, campana_activa: 'Donación Directa', activo: true };
  DB.stock.push(nuevo); return nuevo;
}

// ---------- tabla de rutas ----------
const RT = []; const R = (m, re, fn) => RT.push([m, new RegExp('^' + re + '$'), fn]);
async function api(u, m = 'GET', b) {
  const [path, qs] = u.split('?'), q = Object.fromEntries(new URLSearchParams(qs || ''));
  for (const [mm, re, fn] of RT) {
    if (mm !== m) continue; const x = re.exec(path); if (!x) continue;
    try { const r = await fn({ p: x.slice(1), q, b: b || {} }); if (m !== 'GET') dbSave(); return r }
    catch (e) { if (e.status === 401 && leerSesion()) cerrarLocal(); throw e }
  }
  throw err('Ruta no encontrada', 404);
}

// ================= CUENTAS =================
R('POST', '/registro', ({ b }) => {
  const nombre = texto(b.nombre, 3, 80, RX_PERSONA, 'El nombre solo puede contener letras, espacios y guiones (3 a 80 caracteres, sin números ni símbolos).');
  if (!ROLES.includes(b.rol)) throw err('Selecciona un rol clínico válido.');
  const correo = correoOk(b.correo), clave = claveFuerte(String(b.clave || ''));
  if (DB.usuarios.some(u => u.correo === correo)) throw err('Este correo ya está registrado. Inicia sesión o usa otro correo.', 409);
  DB.usuarios.push({ id: nid('usuarios'), nombre_completo: nombre, correo, rol: b.rol, hash: hp(clave), activo: true, ultimo_acceso: null, creado_en: iso() });
  return { ok: true };
});
R('POST', '/login', ({ b }) => {
  const correo = correoOk(b.correo), clave = String(b.clave || '');
  if (clave.length < 6) throw err('Ingresa tu contraseña (mínimo 6 caracteres).');
  const u = DB.usuarios.find(x => x.correo === correo);
  if (!u || u.hash !== hp(clave)) throw err('Correo o contraseña incorrectos. Verifica tus datos o crea una cuenta nueva.', 401);
  if (!u.activo) throw err('Tu cuenta está suspendida.', 403);
  u.ultimo_acceso = iso(); return sesionDe(u);
});
R('POST', '/logout', () => ({ ok: true }));
R('GET', '/yo', () => pub(auth()));

// ================= STOCK =================
R('GET', '/stock', ({ q }) => {
  auth(); const todo = DB.stock.filter(s => s.activo).sort((a, b) => a.id - b.id);
  return { list: q.grupo ? todo.filter(s => s.grupo_sanguineo === q.grupo) : todo, totalRegistros: todo.length, totalUnidades: todo.reduce((s, x) => s + x.unidades, 0) };
});
function datosStock(b) {
  return {
    centro_nombre: texto(b.centro_nombre, 3, 100, RX_LUGAR, 'El nombre del hospital o centro debe tener entre 3 y 100 caracteres válidos.'),
    ciudad_o_zona: texto(b.ciudad_o_zona, 3, 80, RX_LUGAR, 'La ciudad o zona debe tener entre 3 y 80 caracteres válidos.'),
    grupo_sanguineo: grupo(b.grupo_sanguineo),
    unidades: entero(b.unidades, 0, 10000, 'Las unidades deben ser un número entero entre 0 y 10,000.'),
    campana_activa: b.campana_activa ? texto(b.campana_activa, 3, 100, null, 'El nombre de la campaña debe tener entre 3 y 100 caracteres.') : null
  };
}
R('POST', '/stock', ({ b }) => {
  const u = auth(), d = datosStock(b);
  if (stockDuplicado(d.centro_nombre, d.grupo_sanguineo)) throw err(`Ya existe un registro activo para ${d.centro_nombre} con grupo ${d.grupo_sanguineo}. Usa "Editar" para actualizar sus unidades.`, 409);
  const s = { id: nid('stock'), ...d, activo: true }; DB.stock.push(s);
  audit(u, 'ALTA_STOCK', s.grupo_sanguineo, s.unidades, `Registró ${s.unidades} unid. (${s.grupo_sanguineo}) en ${s.centro_nombre}`);
  return s;
});
R('PUT', '/stock/(\\d+)', ({ p, b }) => {
  const u = auth(), s = buscar('stock', p[0], 'El registro de stock no existe'), d = datosStock(b);
  if (stockDuplicado(d.centro_nombre, d.grupo_sanguineo, s.id)) throw err(`Ya existe otro registro activo para ${d.centro_nombre} con grupo ${d.grupo_sanguineo}.`, 409);
  Object.assign(s, d);
  audit(u, 'EDICION_STOCK', s.grupo_sanguineo, s.unidades, `Actualizó ${s.unidades} unid. (${s.grupo_sanguineo}) en ${s.centro_nombre}`);
  return s;
});
R('DELETE', '/stock/(\\d+)', ({ p }) => {
  const u = auth([ADMIN]), s = buscar('stock', p[0], 'El registro de stock no existe');
  s.activo = false; audit(u, 'BAJA_LOGICA_STOCK', s.grupo_sanguineo, 0, `Baja lógica de registro ID #${s.id} (${s.centro_nombre})`);
  return { ok: true };
});

// ================= DONANTES (+ historial de donaciones) =================
R('GET', '/donantes', () => { auth(); return DB.donantes.filter(d => d.activo).sort((a, b) => a.id - b.id) });
R('POST', '/donantes', ({ b }) => {
  const u = auth();
  const nombre = texto(b.nombre, 3, 80, RX_PERSONA, 'El nombre del donante debe tener entre 3 y 80 caracteres y contener solo letras y espacios.');
  const gr = grupo(b.grupo), tel = String(b.telefono || '').replace(/[\s()-]/g, '');
  if (!RX_TEL.test(tel)) throw err('Ingresa un número de WhatsApp válido (7 a 15 dígitos, opcionalmente con + al inicio).');
  const total = entero(b.totalDonaciones, 0, 200, 'El total de donaciones previas debe ser un número entero entre 0 y 200.');
  if (DB.donantes.some(d => d.activo && d.nombre_completo.toLowerCase() === nombre.toLowerCase() && d.telefono_whatsapp === tel)) throw err('Este donante ya está registrado con el mismo nombre y teléfono.', 409);
  const hoy = new Date(), prox = new Date(hoy); prox.setDate(prox.getDate() + 90);
  const dn = { id: nid('donantes'), nombre_completo: nombre, grupo_sanguineo: gr, telefono_whatsapp: tel, total_donaciones: total, ultima_donacion: hoy.toISOString().split('T')[0], proxima_fecha_disponible: prox.toISOString().split('T')[0], insignia: insignia(total), activo: true };
  DB.donantes.push(dn);
  const st = sumarUnidad(gr); // +1 unidad automática
  DB.donaciones.push({ id: nid('donaciones'), donante_id: dn.id, stock_id: st.id, nombre_donante: dn.nombre_completo, grupo_sanguineo: gr, unidades_aportadas: 1, centro_destino: st.centro_nombre, fecha_donacion: dn.ultima_donacion, activo: true });
  audit(u, 'DONACION_PLUS_1', gr, 1, `Donación de ${dn.nombre_completo} (+1 unid. en ${st.centro_nombre})`);
  return { donante: dn, stock: st };
});
R('DELETE', '/donantes/(\\d+)', ({ p }) => {
  const u = auth([ADMIN, COORD]), d = buscar('donantes', p[0], 'El donante no existe');
  d.activo = false; audit(u, 'BAJA_LOGICA_DONANTE', d.grupo_sanguineo, 0, `Baja lógica del donante #${d.id} (${d.nombre_completo})`);
  return { ok: true };
});
R('GET', '/donaciones', () => { auth(); return DB.donaciones.filter(d => d.activo).sort((a, b) => b.id - a.id) });

// ================= SOLICITUDES URGENTES =================
R('GET', '/solicitudes', () => { auth(); return DB.solicitudes.filter(s => s.activo).sort((a, b) => b.id - a.id) });
R('POST', '/solicitudes', ({ b }) => {
  const u = auth();
  const s = {
    id: nid('solicitudes'),
    hospital_solicitante: texto(b.hospital, 3, 100, RX_LUGAR, 'El hospital solicitante debe tener entre 3 y 100 caracteres válidos.'),
    zona: texto(b.zona, 3, 80, RX_LUGAR, 'La zona debe tener entre 3 y 80 caracteres válidos.'),
    grupo_sanguineo: grupo(b.grupo),
    unidades_requeridas: entero(b.unidades, 1, 500, 'Las unidades requeridas deben ser un número entero entre 1 y 500.'),
    estado: 'Abierta', creada_en: iso(), activo: true
  };
  DB.solicitudes.push(s);
  audit(u, 'SOLICITUD_URGENTE', s.grupo_sanguineo, 0, `Solicitud de ${s.unidades_requeridas} unid. (${s.grupo_sanguineo}) de ${s.hospital_solicitante}`);
  return s;
});
R('PUT', '/solicitudes/(\\d+)', ({ p, b }) => {
  const u = auth(), s = buscar('solicitudes', p[0], 'La solicitud no existe');
  if (!['Abierta', 'Atendida'].includes(b.estado)) throw err('Estado inválido (Abierta o Atendida).');
  s.estado = b.estado; audit(u, 'SOLICITUD_' + b.estado.toUpperCase(), s.grupo_sanguineo, 0, `Solicitud #${s.id} de ${s.hospital_solicitante} marcada como ${b.estado}`);
  return s;
});
R('DELETE', '/solicitudes/(\\d+)', ({ p }) => {
  const u = auth([ADMIN, COORD]), s = buscar('solicitudes', p[0], 'La solicitud no existe');
  s.activo = false; audit(u, 'BAJA_LOGICA_SOLICITUD', s.grupo_sanguineo, 0, `Baja lógica de la solicitud #${s.id} (${s.hospital_solicitante})`);
  return { ok: true };
});

// ================= CAMPAÑAS =================
R('GET', '/campanas', () => { auth(); return DB.campanas.filter(c => c.activo).sort((a, b) => b.id - a.id) });
R('POST', '/campanas', ({ b }) => {
  const u = auth([ADMIN, COORD]);
  const c = {
    id: nid('campanas'),
    titulo: texto(b.titulo, 4, 120, null, 'El título de la campaña debe tener entre 4 y 120 caracteres.'),
    zona_sede: texto(b.zona, 3, 80, RX_LUGAR, 'La zona o sede debe tener entre 3 y 80 caracteres válidos.'),
    meta_unidades: entero(b.meta, 1, 10000, 'La meta de unidades debe ser un número entero entre 1 y 10,000.'),
    estado: 'Activa', creada_en: iso(), activo: true
  };
  DB.campanas.push(c); audit(u, 'ALTA_CAMPANA', 'N/A', 0, `Creó la campaña "${c.titulo}" (meta ${c.meta_unidades} unid.)`);
  return c;
});
R('PUT', '/campanas/(\\d+)', ({ p, b }) => {
  const u = auth([ADMIN, COORD]), c = buscar('campanas', p[0], 'La campaña no existe');
  if (b.titulo !== undefined) c.titulo = texto(b.titulo, 4, 120, null, 'El título de la campaña debe tener entre 4 y 120 caracteres.');
  if (b.zona !== undefined) c.zona_sede = texto(b.zona, 3, 80, RX_LUGAR, 'La zona o sede debe tener entre 3 y 80 caracteres válidos.');
  if (b.meta !== undefined) c.meta_unidades = entero(b.meta, 1, 10000, 'La meta de unidades debe ser un número entero entre 1 y 10,000.');
  if (b.estado !== undefined) { if (!['Activa', 'Cerrada'].includes(b.estado)) throw err('Estado inválido (Activa o Cerrada).'); c.estado = b.estado }
  audit(u, 'EDICION_CAMPANA', 'N/A', 0, `Actualizó la campaña "${c.titulo}" (${c.estado})`);
  return c;
});
R('DELETE', '/campanas/(\\d+)', ({ p }) => {
  const u = auth([ADMIN, COORD]), c = buscar('campanas', p[0], 'La campaña no existe');
  c.activo = false; audit(u, 'BAJA_LOGICA_CAMPANA', 'N/A', 0, `Baja lógica de la campaña "${c.titulo}"`);
  return { ok: true };
});

// ================= AUDITORÍA Y PERSONAL =================
R('GET', '/auditoria', ({ q }) => { auth(); return DB.auditoria.filter(a => a.activo).sort((a, b) => b.id - a.id).slice(0, Math.min(200, +q.limite || 25)) });
R('GET', '/personal', () => { auth(); return DB.usuarios.filter(u => u.activo).sort((a, b) => a.id - b.id).slice(0, 20).map(u => ({ id: u.id, nombre_completo: u.nombre_completo, correo: u.correo, rol: u.rol, ultimo_acceso: u.ultimo_acceso })) });
