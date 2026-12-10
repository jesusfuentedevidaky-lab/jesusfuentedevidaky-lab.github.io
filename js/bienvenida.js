// Tarjeta de bienvenida (se abre con el QR de Bienvenida). Sin cuenta: guarda con la función
// tarjeta_bienvenida (migración 052) y la persona aparece en «Visitantes» de Bienvenida.
import { sb, mensajeError } from './conexion.js';

const form = document.getElementById('tarjeta');
const aviso = document.getElementById('tb-aviso');
const quienCampo = document.getElementById('tb-quien-campo');
const hoy = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
form.fecha.value = hoy;

form.addEventListener('change', (e) => {
  if (e.target.name === 'como_supo') quienCampo.hidden = form.como_supo.value !== 'amigo';
});

const avisar = (texto, ok) => { aviso.textContent = texto; aviso.className = `mensaje ${ok ? 'mensaje--ok' : 'mensaje--error'}`; aviso.hidden = false; };

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nombre = form.nombre.value.trim();
  if (nombre.length < 2) { form.nombre.setAttribute('aria-invalid', 'true'); form.nombre.focus(); avisar('Escribe tu nombre, por favor.', false); return; }
  form.nombre.removeAttribute('aria-invalid');
  const correo = form.correo.value.trim();
  if (correo && !form.correo.checkValidity()) { form.correo.setAttribute('aria-invalid', 'true'); form.correo.focus(); avisar('Revisa el correo electrónico.', false); return; }
  form.correo.removeAttribute('aria-invalid');
  const edad = form.edad.value === '' ? null : Math.max(0, Math.min(120, parseInt(form.edad.value, 10) || 0));
  const boton = form.querySelector('button[type="submit"]');
  boton.disabled = true; boton.textContent = 'Enviando…';
  const { error } = await sb.rpc('tarjeta_bienvenida', {
    nombre,
    telefono: form.telefono.value.trim() || null,
    fecha: form.fecha.value || hoy,
    edad,
    como_supo: form.como_supo.value || null,
    invitado_por: form.como_supo.value === 'amigo' ? form.invitado_por.value.trim() || null : null,
    situacion: form.situacion.value || null,
    sexo: form.sexo.value || null,
    correo: correo || null,
  });
  boton.disabled = false; boton.textContent = 'Enviar';
  if (error) { avisar(mensajeError(error) || 'No se pudo enviar. Inténtalo otra vez.', false); return; }
  form.hidden = true;
  const gracias = document.getElementById('tb-gracias');
  gracias.hidden = false; gracias.focus();
});
