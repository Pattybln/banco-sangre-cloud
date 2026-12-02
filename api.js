const SUPABASE_URL = 'https://dousxjmfxyrlepsjnmpd.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_yFgwE7iPDgZbtAI-NY7gVA_YoxE1Bf7';
const REST_URL = `${SUPABASE_URL}/rest/v1`;
const SESSION_KEY = 'hemocloud_sesion_activa';

const GRUPOS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];
const ROLES = [
  'Administrador de Red',
  'Coordinador de Banco de Sangre',
  'Médico Hemoterapeuta',
  'Técnico de Laboratorio'
];
const RX_PERSONA = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'.-]+$/;
const RX_LUGAR = /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü0-9\s.,#°()\/-]+$/;
const RX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RX_TEL = /^\+?\d{7,15}$/;

const sbClient = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

// ---------- utilidades ----------
const err = (m, s = 400) => {
  const e = new Error(m);
  e.status = s;
  return e;
};
const hoyISO = () => new Date().toISOString().split('T')[0];
const iso = () => new Date().toISOString();

// ---------- sesión y permisos ----------
const leerSesion = () => {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch (_) {
    return null;
  }
};
const guardarSesion = s => {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
};
const cerrarLocal = () => {
  sessionStorage.removeItem(SESSION_KEY);
  if (!/login|registro/.test(location.pathname)) {
    location.href = 'login.html';
  }
};

const yo = () => leerSesion();
const auth = roles => {
  const u = yo();
  if (!u || !u.correo) throw err('Inicia sesión para continuar', 401);
  if (roles && !roles.includes(u.rol)) {
    throw err(
      `Tu rol actual (${u.rol}) no puede realizar esta acción. Roles permitidos: ${roles.join(' o ')}.`,
      403
    );
  }
  return u;
};
const ADMIN = 'Administrador de Red';
const COORD = 'Coordinador de Banco de Sangre';

// ---------- capa HTTP REST hacia Supabase (/rest/v1) ----------
async function tokenBearer() {
  if (!sbClient) return SUPABASE_ANON_KEY;
  try {
    const { data } = await sbClient.auth.getSession();
    return data?.session?.access_token || SUPABASE_ANON_KEY;
  } catch (_) {
    return SUPABASE_ANON_KEY;
  }
}

async function httpRest(method, tabla, params = {}, body = null) {
  const url = new URL(`${REST_URL}/${tabla}`);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  });

  const bearer = await tokenBearer();
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${bearer}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation'
  };

  const opts = { method, headers };
  if (body !== null) {
    opts.body = JSON.stringify(body);
  }

  const res = await fetch(url.toString(), opts);
  const raw = await res.text();
  let parsed = null;

  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      parsed = raw;
    }
  }

  if (!res.ok) {
    const msg =
      (parsed && (parsed.message || parsed.error || parsed.details)) ||
      `Error HTTP ${res.status} en ${method} /${tabla}`;
    throw err(msg, res.status);
  }

  return parsed;
}

const sbGet = (tabla, params = {}) => httpRest('GET', tabla, params);
const sbPost = (tabla, payload) =>
  httpRest('POST', tabla, {}, Array.isArray(payload) ? payload : [payload]);
const sbPatch = (tabla, id, payload) =>
  httpRest('PATCH', tabla, { id: `eq.${id}` }, payload);
const sbDelete = (tabla, id) =>
  httpRest('DELETE', tabla, { id: `eq.${id}` });

// ---------- validadores ----------
const texto = (v, min, max, rx, msg) => {
  const s = String(v || '').trim().replace(/\s+/g, ' ');
  if (s.length < min || s.length > max || (rx && !rx.test(s))) throw err(msg);
  return s;
};
const entero = (v, min, max, msg) => {
  const s = String(v ?? '').trim();
  if (!/^\d+$/.test(s)) throw err(msg);
  const n = Number(s);
  if (n < min || n > max) throw err(msg);
  return n;
};
const grupo = v => {
  if (!GRUPOS.includes(v)) throw err('Selecciona un grupo sanguíneo válido.');
  return v;
};
const correoOk = v => {
  const s = String(v || '').trim().toLowerCase();
  if (!s) throw err('Ingresa un correo electrónico.');
  if (!RX_CORREO.test(s) || s.length > 120) {
    throw err('Ingresa un correo electrónico válido (ejemplo: usuario@hospital.com).');
  }
  return s;
};
const claveFuerte = c => {
  if (!c) throw err('Ingresa una contraseña.');
  if (/\s/.test(c)) throw err('La contraseña no debe contener espacios en blanco.');
  if (c.length < 8) throw err('La contraseña debe tener al menos 8 caracteres.');
  if (!/[A-Z]/.test(c)) throw err('La contraseña debe incluir al menos una letra mayúscula (A-Z).');
  if (!/[a-z]/.test(c)) throw err('La contraseña debe incluir al menos una letra minúscula (a-z).');
  if (!/\d/.test(c)) throw err('La contraseña debe incluir al menos un número (0-9).');
  if (!/[@$!%*?&.#_\-]/.test(c)) {
    throw err('La contraseña debe incluir al menos un carácter especial (@$!%*?&.#_-).');
  }
  if (c.length > 64 || !/^[A-Za-z\d@$!%*?&.#_\-]+$/.test(c)) {
    throw err('La contraseña contiene caracteres no permitidos o excede los 64 caracteres.');
  }
  return c;
};
const insignia = n =>
  n >= 5 ? 'Nivel 5+ Donaciones (Héroe)' : n === 1 ? 'Primera Donación' : 'Donante Activo';

// ---------- auditoría ----------
async function audit(u, tipo, gr, cambio, detalle) {
  try {
    await sbPost('auditoria_movimientos', {
      tipo_movimiento: tipo,
      grupo_sanguineo: gr,
      cambio_unidades: cambio,
      detalle: `${detalle} · Por: ${u.nombre} (${u.rol})`,
      activo: true
    });
  } catch (_) {}
}

// ---------- helpers de dominio ----------
async function sumarUnidad(gr) {
  const filas = await sbGet('stock_sangre', {
    select: '*',
    grupo_sanguineo: `eq.${gr}`,
    activo: 'eq.true',
    order: 'id.desc',
    limit: '1'
  });

  if (Array.isArray(filas) && filas.length > 0) {
    const actual = filas[0];
    const upd = await sbPatch('stock_sangre', actual.id, {
      unidades: Number(actual.unidades || 0) + 1
    });
    return Array.isArray(upd) ? upd[0] : upd;
  }

  const creado = await sbPost('stock_sangre', {
    centro_nombre: 'Banco Central de Sangre',
    ciudad_o_zona: 'Zona Central',
    grupo_sanguineo: gr,
    unidades: 1,
    campana_activa: 'Donación Directa',
    activo: true
  });
  return Array.isArray(creado) ? creado[0] : creado;
}

// ---------- tabla de rutas (GET / POST / PUT / DELETE) ----------
const RT = [];
const R = (m, re, fn) => RT.push([m, new RegExp('^' + re + '$'), fn]);

async function api(u, m = 'GET', b) {
  const [path, qs] = u.split('?');
  const q = Object.fromEntries(new URLSearchParams(qs || ''));

  for (const [mm, re, fn] of RT) {
    if (mm !== m) continue;
    const x = re.exec(path);
    if (!x) continue;
    try {
      return await fn({ p: x.slice(1), q, b: b || {} });
    } catch (e) {
      if (e.status === 401 && leerSesion()) cerrarLocal();
      throw e;
    }
  }
  throw err('Ruta no encontrada', 404);
}

// ================= CUENTAS =================
R('POST', '/registro', async ({ b }) => {
  const nombre = texto(
    b.nombre,
    3,
    80,
    RX_PERSONA,
    'El nombre solo puede contener letras, espacios y guiones (3 a 80 caracteres, sin números ni símbolos).'
  );
  if (!ROLES.includes(b.rol)) throw err('Selecciona un rol clínico válido.');
  const correo = correoOk(b.correo);
  claveFuerte(String(b.clave || ''));

  const existentes = await sbGet('personal_acceso', {
    select: 'id,correo',
    correo: `eq.${correo}`
  });
  if (Array.isArray(existentes) && existentes.length > 0) {
    throw err('Este correo ya está registrado. Inicia sesión o usa otro correo.', 409);
  }

  await sbPost('personal_acceso', {
    nombre_completo: nombre,
    correo,
    rol: b.rol,
    ultimo_acceso: iso()
  });

  return { ok: true };
});

R('POST', '/login', async ({ b }) => {
  const correo = correoOk(b.correo);
  const clave = String(b.clave || '');
  if (clave.length < 6) throw err('Ingresa tu contraseña (mínimo 6 caracteres).');

  const rows = await sbGet('personal_acceso', {
    select: '*',
    correo: `eq.${correo}`,
    limit: '1'
  });
  const u = Array.isArray(rows) ? rows[0] : null;
  if (!u) {
    throw err('Correo o contraseña incorrectos. Verifica tus datos o crea una cuenta nueva.', 401);
  }
  if (u.activo === false) throw err('Tu cuenta está suspendida.', 403);

  try {
    await sbPatch('personal_acceso', u.id, { ultimo_acceso: iso() });
  } catch (_) {}

  const sesion = {
    id: u.id,
    nombre: u.nombre_completo,
    correo: u.correo,
    rol: u.rol,
    token: 'sb_' + u.id
  };
  guardarSesion(sesion);
  return sesion;
});

R('POST', '/logout', async () => {
  if (sbClient) {
    try {
      await sbClient.auth.signOut();
    } catch (_) {}
  }
  sessionStorage.removeItem(SESSION_KEY);
  return { ok: true };
});

R('GET', '/yo', async () => auth());

// ================= STOCK =================
R('GET', '/stock', async ({ q }) => {
  auth();
  const todo = await sbGet('stock_sangre', {
    select: '*',
    activo: 'eq.true',
    order: 'id.asc'
  });
  const listaBase = Array.isArray(todo) ? todo : [];
  const list =
    q.grupo && q.grupo !== 'TODOS'
      ? listaBase.filter(s => s.grupo_sanguineo === q.grupo)
      : listaBase;

  return {
    list,
    totalRegistros: listaBase.length,
    totalUnidades: listaBase.reduce((s, x) => s + Number(x.unidades || 0), 0)
  };
});

function datosStock(b) {
  return {
    centro_nombre: texto(
      b.centro_nombre,
      3,
      100,
      RX_LUGAR,
      'El nombre del hospital o centro debe tener entre 3 y 100 caracteres válidos.'
    ),
    ciudad_o_zona: texto(
      b.ciudad_o_zona,
      3,
      80,
      RX_LUGAR,
      'La ciudad o zona debe tener entre 3 y 80 caracteres válidos.'
    ),
    grupo_sanguineo: grupo(b.grupo_sanguineo),
    unidades: entero(
      b.unidades,
      0,
      10000,
      'Las unidades deben ser un número entero entre 0 y 10,000.'
    ),
    campana_activa: b.campana_activa
      ? texto(
          b.campana_activa,
          3,
          100,
          null,
          'El nombre de la campaña debe tener entre 3 y 100 caracteres.'
        )
      : null
  };
}

R('POST', '/stock', async ({ b }) => {
  const u = auth();
  const d = datosStock(b);
  const creado = await sbPost('stock_sangre', { ...d, activo: true });
  const s = Array.isArray(creado) ? creado[0] : creado;
  await audit(
    u,
    'ALTA_STOCK',
    s.grupo_sanguineo,
    s.unidades,
    `Registró ${s.unidades} unid. (${s.grupo_sanguineo}) en ${s.centro_nombre}`
  );
  return s;
});

R('PUT', '/stock/(\\d+)', async ({ p, b }) => {
  const u = auth();
  const d = datosStock(b);
  const upd = await sbPatch('stock_sangre', p[0], d);
  const s = Array.isArray(upd) ? upd[0] : upd;
  if (!s) throw err('El registro de stock no existe', 404);
  await audit(
    u,
    'EDICION_STOCK',
    s.grupo_sanguineo,
    s.unidades,
    `Actualizó ${s.unidades} unid. (${s.grupo_sanguineo}) en ${s.centro_nombre}`
  );
  return s;
});

R('DELETE', '/stock/(\\d+)', async ({ p }) => {
  const u = auth([ADMIN]);
  await sbDelete('stock_sangre', p[0]);
  await audit(u, 'ELIMINACION_STOCK', 'N/A', 0, `Eliminó registro de stock ID #${p[0]}`);
  return { ok: true };
});

// ================= DONANTES (+ historial de donaciones) =================
R('GET', '/donantes', async () => {
  auth();
  const rows = await sbGet('donantes', {
    select: '*',
    activo: 'eq.true',
    order: 'id.asc'
  });
  return Array.isArray(rows) ? rows : [];
});

R('POST', '/donantes', async ({ b }) => {
  const u = auth();
  const nombre = texto(
    b.nombre,
    3,
    80,
    RX_PERSONA,
    'El nombre del donante debe tener entre 3 y 80 caracteres y contener solo letras y espacios.'
  );
  const gr = grupo(b.grupo);
  const tel = String(b.telefono || '').replace(/[\s()-]/g, '');
  if (!RX_TEL.test(tel)) {
    throw err('Ingresa un número de WhatsApp válido (7 a 15 dígitos, opcionalmente con + al inicio).');
  }
  const total = entero(
    b.totalDonaciones,
    0,
    200,
    'El total de donaciones previas debe ser un número entero entre 0 y 200.'
  );

  const hoy = new Date();
  const prox = new Date(hoy);
  prox.setDate(prox.getDate() + 90);
  const fechaHoy = hoy.toISOString().split('T')[0];

  const creado = await sbPost('donantes', {
    nombre_completo: nombre,
    grupo_sanguineo: gr,
    telefono_whatsapp: tel,
    total_donaciones: total,
    ultima_donacion: fechaHoy,
    proxima_fecha_disponible: prox.toISOString().split('T')[0],
    insignia: insignia(total),
    activo: true
  });
  const dn = Array.isArray(creado) ? creado[0] : creado;

  const st = await sumarUnidad(gr);
  await sbPost('donaciones', {
    donante_id: dn.id,
    stock_id: st.id,
    nombre_donante: dn.nombre_completo,
    grupo_sanguineo: gr,
    unidades_aportadas: 1,
    centro_destino: st.centro_nombre,
    fecha_donacion: fechaHoy,
    activo: true
  });

  await audit(
    u,
    'DONACION_PLUS_1',
    gr,
    1,
    `Donación de ${dn.nombre_completo} (+1 unid. en ${st.centro_nombre})`
  );
  return { donante: dn, stock: st };
});

R('DELETE', '/donantes/(\\d+)', async ({ p }) => {
  auth([ADMIN, COORD]);
  await sbDelete('donantes', p[0]);
  return { ok: true };
});

R('GET', '/donaciones', async () => {
  auth();
  const rows = await sbGet('donaciones', {
    select: '*',
    activo: 'eq.true',
    order: 'id.desc'
  });
  return Array.isArray(rows) ? rows : [];
});

// ================= SOLICITUDES URGENTES =================
R('GET', '/solicitudes', async () => {
  auth();
  const rows = await sbGet('solicitudes_urgentes', {
    select: '*',
    activo: 'eq.true',
    order: 'id.desc'
  });
  return Array.isArray(rows) ? rows : [];
});

R('POST', '/solicitudes', async ({ b }) => {
  const u = auth();
  const payload = {
    hospital_solicitante: texto(
      b.hospital,
      3,
      100,
      RX_LUGAR,
      'El hospital solicitante debe tener entre 3 y 100 caracteres válidos.'
    ),
    zona: texto(
      b.zona,
      3,
      80,
      RX_LUGAR,
      'La zona debe tener entre 3 y 80 caracteres válidos.'
    ),
    grupo_sanguineo: grupo(b.grupo),
    unidades_requeridas: entero(
      b.unidades,
      1,
      500,
      'Las unidades requeridas deben ser un número entero entre 1 y 500.'
    ),
    estado: 'Abierta',
    activo: true
  };
  const creado = await sbPost('solicitudes_urgentes', payload);
  const s = Array.isArray(creado) ? creado[0] : creado;
  await audit(
    u,
    'SOLICITUD_URGENTE',
    s.grupo_sanguineo,
    0,
    `Solicitud de ${s.unidades_requeridas} unid. (${s.grupo_sanguineo}) de ${s.hospital_solicitante}`
  );
  return s;
});

R('PUT', '/solicitudes/(\\d+)', async ({ p, b }) => {
  const u = auth();
  if (!['Abierta', 'Atendida'].includes(b.estado)) {
    throw err('Estado inválido (Abierta o Atendida).');
  }
  const upd = await sbPatch('solicitudes_urgentes', p[0], { estado: b.estado });
  const s = Array.isArray(upd) ? upd[0] : upd;
  if (!s) throw err('La solicitud no existe', 404);
  await audit(
    u,
    'SOLICITUD_' + b.estado.toUpperCase(),
    s.grupo_sanguineo,
    0,
    `Solicitud #${s.id} marcada como ${b.estado}`
  );
  return s;
});

R('DELETE', '/solicitudes/(\\d+)', async ({ p }) => {
  auth([ADMIN, COORD]);
  await sbDelete('solicitudes_urgentes', p[0]);
  return { ok: true };
});

// ================= CAMPAÑAS =================
R('GET', '/campanas', async () => {
  auth();
  const rows = await sbGet('campanas_donacion', {
    select: '*',
    activo: 'eq.true',
    order: 'id.desc'
  });
  return Array.isArray(rows) ? rows : [];
});

R('POST', '/campanas', async ({ b }) => {
  const u = auth([ADMIN, COORD]);
  const payload = {
    titulo: texto(
      b.titulo,
      4,
      120,
      null,
      'El título de la campaña debe tener entre 4 y 120 caracteres.'
    ),
    zona_sede: texto(
      b.zona,
      3,
      80,
      RX_LUGAR,
      'La zona o sede debe tener entre 3 y 80 caracteres válidos.'
    ),
    meta_unidades: entero(
      b.meta,
      1,
      10000,
      'La meta de unidades debe ser un número entero entre 1 y 10,000.'
    ),
    estado: 'Activa',
    activo: true
  };
  const creado = await sbPost('campanas_donacion', payload);
  const c = Array.isArray(creado) ? creado[0] : creado;
  await audit(
    u,
    'ALTA_CAMPANA',
    'N/A',
    0,
    `Creó la campaña "${c.titulo}" (meta ${c.meta_unidades} unid.)`
  );
  return c;
});

R('PUT', '/campanas/(\\d+)', async ({ p, b }) => {
  const u = auth([ADMIN, COORD]);
  const patch = {};
  if (b.titulo !== undefined) {
    patch.titulo = texto(
      b.titulo,
      4,
      120,
      null,
      'El título de la campaña debe tener entre 4 y 120 caracteres.'
    );
  }
  if (b.zona !== undefined) {
    patch.zona_sede = texto(
      b.zona,
      3,
      80,
      RX_LUGAR,
      'La zona o sede debe tener entre 3 y 80 caracteres válidos.'
    );
  }
  if (b.meta !== undefined) {
    patch.meta_unidades = entero(
      b.meta,
      1,
      10000,
      'La meta de unidades debe ser un número entero entre 1 y 10,000.'
    );
  }
  if (b.estado !== undefined) {
    if (!['Activa', 'Cerrada'].includes(b.estado)) {
      throw err('Estado inválido (Activa o Cerrada).');
    }
    patch.estado = b.estado;
  }
  const upd = await sbPatch('campanas_donacion', p[0], patch);
  const c = Array.isArray(upd) ? upd[0] : upd;
  if (!c) throw err('La campaña no existe', 404);
  await audit(u, 'EDICION_CAMPANA', 'N/A', 0, `Actualizó la campaña "${c.titulo}"`);
  return c;
});

R('DELETE', '/campanas/(\\d+)', async ({ p }) => {
  auth([ADMIN, COORD]);
  await sbDelete('campanas_donacion', p[0]);
  return { ok: true };
});

// ================= AUDITORÍA Y PERSONAL =================
R('GET', '/auditoria', async ({ q }) => {
  auth();
  const limit = String(Math.min(200, +q.limite || 25));
  const rows = await sbGet('auditoria_movimientos', {
    select: '*',
    activo: 'eq.true',
    order: 'id.desc',
    limit
  });
  return Array.isArray(rows) ? rows : [];
});

R('GET', '/personal', async () => {
  auth();
  const rows = await sbGet('personal_acceso', {
    select: 'id,nombre_completo,correo,rol,ultimo_acceso',
    order: 'id.asc',
    limit: '20'
  });
  return Array.isArray(rows) ? rows : [];
});
