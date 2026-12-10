// Entrar, crear cuenta, recuperar y cambiar contraseña.
import { sb, mensajeError } from './conexion.js';
import { ENTRAR_CON_GOOGLE } from './config.js';

const formularios = [...document.querySelectorAll('form[data-modo]')];
const urlPanel = new URL('panel.html', location.href).href;

function mostrarModo(modo) {
  formularios.forEach((f) => (f.hidden = f.dataset.modo !== modo));
  const activo = formularios.find((f) => !f.hidden);
  activo?.querySelector('input')?.focus();
}

function aviso(form, texto, ok = false) {
  const p = form.querySelector('.mensaje');
  p.textContent = texto;
  p.className = `mensaje ${ok ? 'mensaje--ok' : 'mensaje--error'}`;
  p.hidden = false;
}

async function enviar(form, accion) {
  const boton = form.querySelector('button[type=submit]');
  boton.disabled = true;
  try { await accion(Object.fromEntries(new FormData(form))); }
  catch (e) { aviso(form, mensajeError(e)); }
  finally { boton.disabled = false; }
}

// Si ya hay sesión, ir directo al panel (salvo que venga a cambiar la contraseña).
sb.auth.onAuthStateChange((evento) => {
  if (evento === 'PASSWORD_RECOVERY') mostrarModo('nueva');
});
const modoUrl = new URLSearchParams(location.search).get('modo');
const { data: { session } } = await sb.auth.getSession();
if (session && modoUrl !== 'nueva' && !location.hash.includes('type=recovery')) {
  location.replace(urlPanel);
} else {
  mostrarModo(['registro', 'recuperar', 'nueva'].includes(modoUrl) ? modoUrl : 'entrar');
}

document.getElementById('f-entrar').addEventListener('submit', (e) => {
  e.preventDefault();
  enviar(e.target, async ({ correo, clave }) => {
    const { error } = await sb.auth.signInWithPassword({ email: correo.trim(), password: clave });
    if (error) throw error;
    location.replace(urlPanel);
  });
});

document.getElementById('f-registro').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  enviar(form, async ({ nombre, correo, telefono, clave, clave2 }) => {
    if ((telefono || '').replace(/\D/g, '').length < 7) return aviso(form, 'Escribe tu número de teléfono.');
    if (clave.length < 12) return aviso(form, 'La contraseña necesita al menos 12 caracteres.');
    if (clave !== clave2) return aviso(form, 'Las contraseñas no coinciden.');
    const { data, error } = await sb.auth.signUp({
      email: correo.trim(),
      password: clave,
      options: { data: { nombre: nombre.trim(), telefono: telefono.trim() }, emailRedirectTo: urlPanel },
    });
    if (error) throw error;
    form.reset();
    if (data.session) location.replace(urlPanel);
    else aviso(form, 'Cuenta creada. Revisa tu correo y abre el enlace para confirmarla.', true);
  });
});

document.getElementById('f-recuperar').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  enviar(form, async ({ correo }) => {
    const { error } = await sb.auth.resetPasswordForEmail(correo.trim(), {
      redirectTo: new URL('entrar.html?modo=nueva', location.href).href,
    });
    if (error) throw error;
    aviso(form, 'Si ese correo tiene cuenta, te llegará un enlace en unos minutos.', true);
  });
});

document.getElementById('f-nueva').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  enviar(form, async ({ clave }) => {
    if (clave.length < 12) return aviso(form, 'La contraseña necesita al menos 12 caracteres.');
    const { error } = await sb.auth.updateUser({ password: clave });
    if (error) throw error;
    aviso(form, 'Contraseña guardada. Te llevamos a tu panel…', true);
    setTimeout(() => location.replace(urlPanel), 1200);
  });
});

// Entrar o registrarse con Google: solo se pide el perfil básico (nombre) y el correo.
// La cuenta nueva queda pendiente de aprobación igual que las demás.
if (ENTRAR_CON_GOOGLE) {
  document.querySelectorAll('[data-google]').forEach((x) => { x.hidden = false; });
  document.querySelectorAll('button[data-google]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: urlPanel, scopes: 'openid email profile', queryParams: { prompt: 'select_account' } },
    });
    if (error) { aviso(b.closest('form'), mensajeError(error)); b.disabled = false; }
  }));
}
