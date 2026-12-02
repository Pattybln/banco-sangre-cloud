/* Registro e inicio de sesión: ahora solo llaman a la API local (api.js). */
function mostrarAlerta(id, texto, tipo = "error") {
  const el = document.getElementById(id);
  if (!el) return;
  el.className = `alerta-feedback ${tipo === "ok" ? "alerta-ok" : "alerta-error"}`;
  el.innerHTML = `<i class="bi ${tipo === "ok" ? "bi-check-circle-fill" : "bi-exclamation-triangle-fill"}"></i> <span></span>`;
  el.querySelector("span").textContent = texto; // textContent: evita inyectar HTML
  el.style.display = "flex";
}

// ==================== REGISTRO (registro.html) ====================
const formRegistro = document.getElementById("formRegistro");
if (formRegistro) {
  formRegistro.addEventListener("submit", async (e) => {
    e.preventDefault();
    const confirmar = document.getElementById("regClaveConfirmar");
    const clave = document.getElementById("regClave").value;
    if (confirmar && confirmar.value !== clave) {
      mostrarAlerta("msgRegistro", "Las contraseñas no coinciden.");
      return;
    }
    try {
      await api("/registro", "POST", {
        nombre: document.getElementById("regNombre").value,
        rol: document.getElementById("regRol").value,
        correo: document.getElementById("regCorreo").value,
        clave
      });
      mostrarAlerta("msgRegistro", "Cuenta registrada correctamente. Redirigiendo a Iniciar Sesión...", "ok");
      setTimeout(() => { window.location.href = "login.html"; }, 1100);
    } catch (er) {
      mostrarAlerta("msgRegistro", er.message);
    }
  });
}

// ==================== INICIO DE SESIÓN (login.html) ====================
const formLogin = document.getElementById("formLogin");
if (formLogin) {
  formLogin.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const sesion = await api("/login", "POST", {
        correo: document.getElementById("loginCorreo").value,
        clave: document.getElementById("loginClave").value
      });
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(sesion));
      window.location.href = "index.html";
    } catch (er) {
      mostrarAlerta("msgLogin", er.message);
    }
  });
}
