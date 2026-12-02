/* Panel HemoCloud: todo el acceso a datos pasa por api(ruta, método, cuerpo) definido en api.js */
let sesionActiva = leerSesion();
const hayUsuario = !!(sesionActiva && yo());
if (!hayUsuario) {
  sessionStorage.removeItem(SESSION_KEY);
  window.location.href = "login.html";
}

const rolActual = sesionActiva?.rol || "";
const puedeEliminarStock = rolActual === "Administrador de Red";
const puedeGestionar = rolActual === "Administrador de Red" || rolActual === "Coordinador de Banco de Sangre";

const usuarioActivoLabel = document.getElementById("usuarioActivoLabel");
if (usuarioActivoLabel && sesionActiva) {
  usuarioActivoLabel.textContent = `${sesionActiva.nombre} · ${rolActual}`;
}

document.getElementById("btnCerrarSesion")?.addEventListener("click", async () => {
  try { await api("/logout", "POST"); } catch (_) {}
  sessionStorage.removeItem(SESSION_KEY);
  window.location.href = "login.html";
});

const formStock = document.getElementById("formStock");
const tablaStock = document.getElementById("tablaStock");
const filtroGrupo = document.getElementById("filtroGrupo");
const formDonante = document.getElementById("formDonante");
const btnVerDonantes = document.getElementById("btnVerDonantes");
const btnRefrescarDonantes = document.getElementById("btnRefrescarDonantes");
const contenedorListaDonantes = document.getElementById("contenedorListaDonantes");
const tablaDonantes = document.getElementById("tablaDonantes");
const totalDonantesBadge = document.getElementById("totalDonantesBadge");
const formSolicitudUrgente = document.getElementById("formSolicitudUrgente");
const tablaSolicitudes = document.getElementById("tablaSolicitudes");
const tablaDonacionesHist = document.getElementById("tablaDonacionesHist");
const formCampana = document.getElementById("formCampana");
const tablaCampanas = document.getElementById("tablaCampanas");
const tablaAuditoria = document.getElementById("tablaAuditoria");
const tablaPersonal = document.getElementById("tablaPersonal");

let stockActual = [];
let donantesActuales = [];
let listaDonantesVisible = false;
let conteoDonacionesHist = 0;
let conteoCampanas = 0;

function escaparHtml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const filaVacia = (cols, txt) =>
  `<tr><td colspan="${cols}" style="text-align:center;color:#64748b;padding:1.5rem;">${txt}</td></tr>`;

// ---------- pestañas ----------
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    const targetId = btn.getAttribute("data-tab");
    document.getElementById(targetId).classList.add("active");
    if (targetId === "tab-urgentes") cargarSolicitudes();
    if (targetId === "tab-historial") { cargarDonacionesHistorial(); cargarCampanas(); }
    if (targetId === "tab-auditoria") { cargarAuditoria(); cargarPersonal(); }
  });
});

function mostrarMensaje(contenedorId, texto, tipo = "error") {
  let caja = document.getElementById(contenedorId);
  if (!caja) {
    caja = document.createElement("div");
    caja.id = contenedorId;
    const destino =
      contenedorId === "msgStock" ? formStock :
      contenedorId === "msgUrgente" ? formSolicitudUrgente :
      contenedorId === "msgCampana" ? formCampana : formDonante;
    destino.parentNode.insertBefore(caja, destino);
  }
  caja.className = `alerta-feedback ${tipo === "ok" ? "alerta-ok" : "alerta-error"}`;
  caja.innerHTML = `<i class="bi ${tipo === "ok" ? "bi-check-circle-fill" : "bi-exclamation-triangle-fill"}"></i> <span>${escaparHtml(texto)}</span>`;
  caja.style.display = "flex";
  clearTimeout(caja._timer);
  caja._timer = setTimeout(() => { caja.style.display = "none"; }, 4500);
}

// ==================== STOCK  (GET / POST / PUT / DELETE /stock) ====================
async function cargarStock() {
  try {
    const q = filtroGrupo.value === "TODOS" ? "" : "?grupo=" + encodeURIComponent(filtroGrupo.value);
    const d = await api("/stock" + q);
    stockActual = d.list;
    document.getElementById("statCentros").textContent = d.totalRegistros;
    document.getElementById("statUnidades").textContent = `${d.totalUnidades} unid.`;

    tablaStock.innerHTML = "";
    if (!stockActual.length) {
      tablaStock.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#64748b; padding:2rem;">No hay registros activos de stock para el filtro seleccionado.</td></tr>`;
      return;
    }
    stockActual.forEach((item, idx) => {
      const msg = encodeURIComponent(`URGENTE - Cadena de donantes: Se necesita sangre grupo ${item.grupo_sanguineo} en ${item.centro_nombre} (${item.ciudad_o_zona}). Unidades actuales: ${item.unidades}. Si no puedes donar, reenvía este mensaje.`);
      const porcentaje = Math.min(100, Math.round((Number(item.unidades) / 25) * 100));
      const claseBarra = Number(item.unidades) >= 5 ? "ok" : "";
      const botonEliminar = puedeEliminarStock
        ? `<button type="button" class="peligro" onclick="eliminarStock(${Number(item.id)})"><i class="bi bi-trash3-fill"></i> Dar de baja</button>`
        : `<button type="button" class="peligro" style="opacity:0.6;" title="Solo Administrador de Red" onclick="avisoSinPermisoEliminar()"><i class="bi bi-lock-fill"></i> Dar de baja</button>`;
      const fila = document.createElement("tr");
      fila.innerHTML = `
        <td><span class="contador-pill">#${idx + 1}</span> <strong>${escaparHtml(item.centro_nombre)}</strong></td>
        <td>${escaparHtml(item.ciudad_o_zona)}${item.campana_activa ? " · <span style='color:#be123c;font-weight:600;'>" + escaparHtml(item.campana_activa) + "</span>" : ""}</td>
        <td><span class="badge">${escaparHtml(item.grupo_sanguineo)}</span></td>
        <td><strong>${Number(item.unidades)}</strong> unid.
          <div class="stock-meter"><div class="stock-meter-fill ${claseBarra}" style="width:${porcentaje}%"></div></div></td>
        <td><div class="acciones-grupo">
          <button type="button" class="secundario" onclick="prepararEdicionPorId(${Number(item.id)})"><i class="bi bi-pencil-square"></i> Editar</button>
          ${botonEliminar}
          <a href="https://wa.me/?text=${msg}" target="_blank" rel="noopener noreferrer" style="text-decoration:none; display:inline-flex;">
            <button type="button" class="whatsapp"><i class="bi bi-whatsapp"></i> Avisar</button></a>
        </div></td>`;
      tablaStock.appendChild(fila);
    });
  } catch (er) {
    mostrarMensaje("msgStock", "Error al leer stock: " + er.message);
  }
}

window.avisoSinPermisoEliminar = () =>
  mostrarMensaje("msgStock", `Tu rol actual (${rolActual}) no puede dar de baja registros de stock. Solo Administrador de Red puede realizar esta acción.`);

filtroGrupo.addEventListener("change", cargarStock);

formStock.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("stockId").value.trim();
  const payload = {
    centro_nombre: document.getElementById("centroNombre").value,
    ciudad_o_zona: document.getElementById("zona").value,
    grupo_sanguineo: document.getElementById("grupoStock").value,
    unidades: document.getElementById("unidades").value,
    campana_activa: document.getElementById("campana").value
  };
  try {
    if (id) await api(`/stock/${id}`, "PUT", payload);   // editar
    else await api("/stock", "POST", payload);           // crear
    mostrarMensaje("msgStock", id ? "Registro actualizado correctamente." : "Stock registrado exitosamente.", "ok");
    resetearFormularioStock();
    cargarStock();
  } catch (er) {
    mostrarMensaje("msgStock", er.message);
  }
});

window.prepararEdicionPorId = function (id) {
  const item = stockActual.find((r) => Number(r.id) === Number(id));
  if (!item) return;
  document.getElementById("stockId").value = item.id;
  document.getElementById("centroNombre").value = item.centro_nombre || "";
  document.getElementById("zona").value = item.ciudad_o_zona || "";
  document.getElementById("grupoStock").value = item.grupo_sanguineo || "";
  document.getElementById("unidades").value = item.unidades ?? 0;
  document.getElementById("campana").value = item.campana_activa || "";
  document.getElementById("tituloFormStock").innerHTML = '<i class="bi bi-pencil-square"></i> Editar Stock por Centro';
  document.getElementById("btnGuardarStock").innerHTML = '<i class="bi bi-cloud-check-fill"></i> Actualizar Stock';
  document.getElementById("btnCancelarEdicion").style.display = "inline-flex";
  window.scrollTo({ top: 0, behavior: "smooth" });
};

document.getElementById("btnCancelarEdicion").addEventListener("click", resetearFormularioStock);

function resetearFormularioStock() {
  formStock.reset();
  document.getElementById("stockId").value = "";
  document.getElementById("tituloFormStock").innerHTML = '<i class="bi bi-hospital-fill"></i> Inventario por Centro';
  document.getElementById("btnGuardarStock").innerHTML = '<i class="bi bi-cloud-upload-fill"></i> Guardar Stock';
  document.getElementById("btnCancelarEdicion").style.display = "none";
}

window.eliminarStock = async function (id) {
  if (!confirm("¿Dar de baja lógicamente este registro de stock?")) return;
  try {
    await api(`/stock/${id}`, "DELETE");
    mostrarMensaje("msgStock", "Registro dado de baja lógicamente.", "ok");
    cargarStock();
  } catch (er) {
    mostrarMensaje("msgStock", "Error al dar de baja: " + er.message);
  }
};

// ==================== DONANTES (GET / POST / DELETE /donantes) ====================
window.cargarDonantes = async function (forzarRender = false) {
  try {
    donantesActuales = await api("/donantes");
  } catch (er) {
    mostrarMensaje("msgDonante", "Error al cargar donantes: " + er.message);
    return;
  }
  if (totalDonantesBadge) totalDonantesBadge.textContent = donantesActuales.length;
  if (!listaDonantesVisible && !forzarRender) return;

  tablaDonantes.innerHTML = "";
  if (!donantesActuales.length) {
    tablaDonantes.innerHTML = filaVacia(6, "Todavía no hay donantes activos registrados.");
    return;
  }
  donantesActuales.forEach((d, idx) => {
    const baja = puedeGestionar
      ? `<button type="button" class="peligro" onclick="eliminarDonante(${Number(d.id)})"><i class="bi bi-trash3-fill"></i> Dar de baja</button>`
      : `<button type="button" class="peligro" style="opacity:0.6;" title="Solo Administrador o Coordinador" disabled><i class="bi bi-lock-fill"></i></button>`;
    const fila = document.createElement("tr");
    fila.innerHTML = `
      <td><strong>#${idx + 1}</strong> · ${escaparHtml(d.nombre_completo)}</td>
      <td><span class="badge">${escaparHtml(d.grupo_sanguineo)}</span></td>
      <td>${escaparHtml(d.telefono_whatsapp)}</td>
      <td><strong>${Number(d.total_donaciones)}</strong> don.
        <div><span class="insignia-tag">${escaparHtml(d.insignia)}</span></div></td>
      <td class="nowrap-col">${escaparHtml(d.proxima_fecha_disponible || "-")}</td>
      <td>${baja}</td>`;
    tablaDonantes.appendChild(fila);
  });
};

window.eliminarDonante = async function (id) {
  if (!confirm("¿Dar de baja lógicamente a este donante?")) return;
  try {
    await api(`/donantes/${id}`, "DELETE");
    mostrarMensaje("msgDonante", "Donante dado de baja lógicamente.", "ok");
    await cargarDonantes(true);
  } catch (er) {
    mostrarMensaje("msgDonante", "Error al dar de baja: " + er.message);
  }
};

btnVerDonantes.addEventListener("click", async () => {
  listaDonantesVisible = !listaDonantesVisible;
  contenedorListaDonantes.style.display = listaDonantesVisible ? "block" : "none";
  btnRefrescarDonantes.style.display = listaDonantesVisible ? "inline-flex" : "none";
  btnVerDonantes.innerHTML = listaDonantesVisible
    ? '<i class="bi bi-eye-slash-fill"></i> Ocultar donantes'
    : '<i class="bi bi-eye-fill"></i> Mostrar donantes';
  if (listaDonantesVisible) await cargarDonantes(true);
});

formDonante.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const { donante: data, stock: st } = await api("/donantes", "POST", {
      nombre: document.getElementById("nombreDonante").value,
      grupo: document.getElementById("grupoDonante").value,
      telefono: document.getElementById("telDonante").value,
      totalDonaciones: document.getElementById("donacionesPrevias").value
    });
    await Promise.all([cargarStock(), cargarDonantes(listaDonantesVisible), cargarDonacionesHistorial()]);
    formDonante.reset();
    mostrarMensaje("msgDonante", `Donante guardado y stock ${data.grupo_sanguineo} actualizado (+1 unid. en ${st.centro_nombre}: ${st.unidades} unid.).`, "ok");

    document.getElementById("carnetResultado").innerHTML = `
      <strong>Carnet Digital #${Number(data.id)}</strong> — ${escaparHtml(data.nombre_completo)}<br/>
      Grupo: <span class="badge">${escaparHtml(data.grupo_sanguineo)}</span> · Total: <strong>${Number(data.total_donaciones)}</strong><br/>
      Insignia: <strong>${escaparHtml(data.insignia)}</strong><br/>
      Próxima fecha disponible: <strong>${escaparHtml(data.proxima_fecha_disponible)}</strong>`;
    const qrBox = document.getElementById("qrBox");
    qrBox.innerHTML = "";
    if (window.QRCode) {
      new QRCode(qrBox, {
        text: `HEMOCLOUD|DONANTE:${data.id}|NOMBRE:${data.nombre_completo}|GRUPO:${data.grupo_sanguineo}|PROXIMA:${data.proxima_fecha_disponible}`,
        width: 105, height: 105
      });
    }
  } catch (er) {
    mostrarMensaje("msgDonante", er.message);
  }
});

// ==================== SOLICITUDES URGENTES (GET / POST / PUT / DELETE /solicitudes) ====================
async function cargarSolicitudes() {
  let rows;
  try { rows = await api("/solicitudes"); } catch (_) { return; }
  const kpi = document.getElementById("statSolicitudes");
  if (kpi) kpi.textContent = rows.filter((r) => r.estado === "Abierta").length;

  tablaSolicitudes.innerHTML = "";
  if (!rows.length) {
    tablaSolicitudes.innerHTML = filaVacia(5, "Sin solicitudes activas registradas.");
    return;
  }
  rows.forEach((s) => {
    const msg = encodeURIComponent(`URGENTE (${s.hospital_solicitante} - ${s.zona}): Se requieren ${s.unidades_requeridas} unid. de sangre grupo ${s.grupo_sanguineo}.`);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escaparHtml(s.hospital_solicitante)}</strong> · ${escaparHtml(s.zona)}</td>
      <td><span class="badge">${escaparHtml(s.grupo_sanguineo)}</span></td>
      <td><strong>${Number(s.unidades_requeridas)}</strong></td>
      <td><span class="${s.estado === "Abierta" ? "estado-abierta" : "estado-atendida"}">${escaparHtml(s.estado)}</span></td>
      <td><div class="acciones-grupo">
        ${s.estado === "Abierta" ? `<button type="button" class="secundario" onclick="marcarSolicitudAtendida(${Number(s.id)})"><i class="bi bi-check2"></i> Atender</button>` : ""}
        <a href="https://wa.me/?text=${msg}" target="_blank" rel="noopener noreferrer" style="text-decoration:none; display:inline-flex;">
          <button type="button" class="whatsapp"><i class="bi bi-whatsapp"></i> Avisar</button></a>
        <button type="button" class="peligro" onclick="eliminarSolicitud(${Number(s.id)})"><i class="bi bi-trash3-fill"></i></button>
      </div></td>`;
    tablaSolicitudes.appendChild(tr);
  });
}

formSolicitudUrgente.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await api("/solicitudes", "POST", {
      hospital: document.getElementById("urgHospital").value,
      zona: document.getElementById("urgZona").value,
      grupo: document.getElementById("urgGrupo").value,
      unidades: document.getElementById("urgUnidades").value
    });
    formSolicitudUrgente.reset();
    mostrarMensaje("msgUrgente", "Solicitud urgente registrada.", "ok");
    cargarSolicitudes();
  } catch (er) {
    mostrarMensaje("msgUrgente", er.message);
  }
});

window.marcarSolicitudAtendida = async function (id) {
  try { await api(`/solicitudes/${id}`, "PUT", { estado: "Atendida" }); cargarSolicitudes(); }
  catch (er) { mostrarMensaje("msgUrgente", er.message); }
};

window.eliminarSolicitud = async function (id) {
  if (!confirm("¿Dar de baja esta solicitud?")) return;
  try { await api(`/solicitudes/${id}`, "DELETE"); cargarSolicitudes(); }
  catch (er) { mostrarMensaje("msgUrgente", er.message); }
};

// ==================== HISTORIAL Y CAMPAÑAS ====================
const actualizarKpiDonacionesCampanas = () => {
  const el = document.getElementById("statDonacionesCount");
  if (el) el.textContent = `${conteoDonacionesHist} / ${conteoCampanas}`;
};

async function cargarDonacionesHistorial() {
  let rows;
  try { rows = await api("/donaciones"); } catch (_) { return; }
  conteoDonacionesHist = rows.length;
  actualizarKpiDonacionesCampanas();
  tablaDonacionesHist.innerHTML = "";
  if (!rows.length) {
    tablaDonacionesHist.innerHTML = filaVacia(5, "Sin donaciones activas en historial.");
    return;
  }
  rows.forEach((d) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escaparHtml(d.nombre_donante)}</strong></td>
      <td><span class="badge">${escaparHtml(d.grupo_sanguineo)}</span></td>
      <td><strong>+${Number(d.unidades_aportadas)}</strong> unid.</td>
      <td>${escaparHtml(d.centro_destino)}</td>
      <td class="nowrap-col">${escaparHtml(d.fecha_donacion)}</td>`;
    tablaDonacionesHist.appendChild(tr);
  });
}

async function cargarCampanas() {
  let rows;
  try { rows = await api("/campanas"); } catch (_) { return; }
  conteoCampanas = rows.length;
  actualizarKpiDonacionesCampanas();
  tablaCampanas.innerHTML = "";
  if (!rows.length) {
    tablaCampanas.innerHTML = filaVacia(5, "Sin campañas activas creadas.");
    return;
  }
  rows.forEach((c) => {
    const abierta = c.estado === "Activa";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escaparHtml(c.titulo)}</strong></td>
      <td>${escaparHtml(c.zona_sede)}</td>
      <td><strong>${Number(c.meta_unidades)}</strong> unid.</td>
      <td><span class="insignia-tag">${escaparHtml(c.estado)}</span></td>
      <td><div class="acciones-grupo">
        <button type="button" class="secundario" onclick="cambiarEstadoCampana(${Number(c.id)}, '${abierta ? "Cerrada" : "Activa"}')">
          <i class="bi ${abierta ? "bi-lock-fill" : "bi-unlock-fill"}"></i> ${abierta ? "Cerrar" : "Reabrir"}</button>
        <button type="button" class="peligro" onclick="eliminarCampana(${Number(c.id)})"><i class="bi bi-trash3-fill"></i></button>
      </div></td>`;
    tablaCampanas.appendChild(tr);
  });
}

formCampana.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await api("/campanas", "POST", {
      titulo: document.getElementById("campTitulo").value,
      zona: document.getElementById("campZona").value,
      meta: document.getElementById("campMeta").value
    });
    formCampana.reset();
    mostrarMensaje("msgCampana", "Campaña creada correctamente.", "ok");
    cargarCampanas();
  } catch (er) {
    mostrarMensaje("msgCampana", er.message);
  }
});

window.cambiarEstadoCampana = async function (id, estado) {
  try { await api(`/campanas/${id}`, "PUT", { estado }); cargarCampanas(); }
  catch (er) { mostrarMensaje("msgCampana", er.message); }
};

window.eliminarCampana = async function (id) {
  if (!confirm("¿Dar de baja esta campaña?")) return;
  try { await api(`/campanas/${id}`, "DELETE"); cargarCampanas(); }
  catch (er) { mostrarMensaje("msgCampana", er.message); }
};

// ==================== AUDITORÍA Y PERSONAL (GET) ====================
async function cargarAuditoria() {
  let rows;
  try { rows = await api("/auditoria?limite=25"); } catch (_) { return; }
  tablaAuditoria.innerHTML = "";
  if (!rows.length) {
    tablaAuditoria.innerHTML = filaVacia(4, "Sin movimientos activos registrados aún.");
    return;
  }
  rows.forEach((a) => {
    const cambio = Number(a.cambio_unidades || 0);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${escaparHtml(a.tipo_movimiento)}</strong></td>
      <td><span class="badge">${escaparHtml(a.grupo_sanguineo)}</span></td>
      <td><strong>${cambio > 0 ? "+" + cambio : cambio}</strong></td>
      <td>${escaparHtml(a.detalle)}</td>`;
    tablaAuditoria.appendChild(tr);
  });
}

async function cargarPersonal() {
  let rows;
  try { rows = await api("/personal"); } catch (_) { return; }
  tablaPersonal.innerHTML = "";
  if (!rows.length) {
    tablaPersonal.innerHTML = filaVacia(4, "Sin personal activo registrado.");
    return;
  }
  rows.forEach((p, idx) => {
    const fecha = p.ultimo_acceso ? new Date(p.ultimo_acceso).toLocaleString() : "-";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>#${idx + 1}</strong> · ${escaparHtml(p.nombre_completo)}</td>
      <td>${escaparHtml(p.correo)}</td>
      <td><span class="insignia-tag">${escaparHtml(p.rol)}</span></td>
      <td class="nowrap-col">${escaparHtml(fecha)}</td>`;
    tablaPersonal.appendChild(tr);
  });
}

if (hayUsuario) {
  cargarStock();
  cargarDonantes(false);
  cargarSolicitudes();
  cargarDonacionesHistorial();
  cargarCampanas();
}
