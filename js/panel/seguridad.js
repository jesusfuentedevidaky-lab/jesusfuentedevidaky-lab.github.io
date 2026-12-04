// Seguridad del panel: verificación en dos pasos para la cuenta de administración
// y papelera para devolver lo que se borró.
import { html, useState, useEffect, toast, avisar, confirmar, useConsulta, datosDe, Cargando, ErrorCarga } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { NombrePersona } from './retrato.js';

// ¿La sesión ya pasó el segundo paso?
export async function nivelSesion() {
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.currentLevel || 'aal1';
}

// Un solo código QR por inscripción: si la pantalla se vuelve a dibujar o se recarga la página,
// se reutiliza el mismo (guardado en esta pestaña) en vez de crear otro y dejar inválido el que ya se escaneó.
const GUARDADO = 'dos-pasos-pendiente';
let preparando = null;

async function prepararFactor() {
  const { data, error } = await sb.auth.mfa.listFactors();
  if (error) throw error;
  const verificado = data.totp.find((f) => f.status === 'verified');
  if (verificado) return { factor: verificado.id };
  const pendientes = data.all.filter((x) => x.status !== 'verified');
  let previo = null;
  try { previo = JSON.parse(sessionStorage.getItem(GUARDADO) || 'null'); } catch { /* nada guardado */ }
  if (previo && pendientes.some((f) => f.id === previo.factor)) return { ...previo, nuevo: true };
  // Quitar intentos a medias y empezar uno nuevo.
  for (const f of pendientes) await sb.auth.mfa.unenroll({ factorId: f.id });
  const r = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Administración Fuente de Vida', issuer: 'Jesús Fuente de Vida' });
  if (r.error) throw r.error;
  const nuevo = { factor: r.data.id, qr: r.data.totp.qr_code, secreto: r.data.totp.secret };
  sessionStorage.setItem(GUARDADO, JSON.stringify(nuevo));
  return { ...nuevo, nuevo: true };
}

// Pantalla obligatoria para el administrador hasta que confirme el código de su app.
export function DosPasos({ yo, listo, salir }) {
  const [estado, setEstado] = useState({ cargando: true });   // { factor, qr, secreto }
  const [codigo, setCodigo] = useState('');
  const [enviando, setEnviando] = useState(false);

  const cargar = () => {
    preparando ??= prepararFactor().finally(() => { preparando = null; });
    preparando.then(setEstado, (error) => setEstado({ error: mensajeError(error) }));
  };
  useEffect(cargar, []);

  const verificar = async (e) => {
    e.preventDefault();
    setEnviando(true);
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: estado.factor, code: codigo.trim() });
    setEnviando(false);
    if (error?.code === 'mfa_factor_not_found') {
      sessionStorage.removeItem(GUARDADO);
      setCodigo('');
      avisar('Ese código QR ya no es válido. Borra «Jesús Fuente de Vida» de tu app autenticadora y escanea el código nuevo que aparece ahora.');
      setEstado({ cargando: true });
      cargar();
      return;
    }
    if (error) { avisar('El código no es correcto o ya cambió. Escribe el que muestra ahora tu app.'); setCodigo(''); return; }
    sessionStorage.removeItem(GUARDADO);
    toast('Verificación correcta.');
    listo();
  };

  return html`<main class="espera contenedor dos-pasos">
    <img src="img/logo.webp" alt="" width="72" height="72" />
    <h1>Verificación en dos pasos</h1>
    <p>Hola ${yo.nombre.split(' ')[0]}. La cuenta de administración controla toda la página, así que además de la contraseña pide un código de tu celular. Así nadie puede entrar aunque descubra la contraseña.</p>
    ${estado.cargando && !estado.factor && !estado.error ? html`<${Cargando} />`
      : estado.error ? html`<p class="mensaje mensaje--error">${estado.error}</p>`
      : html`<form class="formulario dos-pasos__form" onSubmit=${verificar}>
          ${estado.nuevo && html`<ol class="pasos-config">
            <li>Instala en tu celular <b>Google Authenticator</b> o <b>Microsoft Authenticator</b> (gratis).</li>
            <li>En la app, toca <b>+</b> y escanea este código:</li>
          </ol>
          <img class="dos-pasos__qr" src=${estado.qr} alt="Código QR para la app autenticadora" width="200" height="200" />
          <details><summary>¿No puedes escanear? Escribe esta clave en la app</summary><code class="dos-pasos__clave">${estado.secreto}</code></details>
          <p>3. Escribe abajo el número de 6 dígitos que aparece en la app.</p>`}
          ${!estado.nuevo && html`<p>Abre tu app autenticadora y escribe el número de 6 dígitos de «Jesús Fuente de Vida».</p>`}
          <label for="codigo-2p">Código de 6 dígitos</label>
          <input id="codigo-2p" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required
            value=${codigo} onInput=${(e) => setCodigo(e.target.value.replace(/\D/g, ''))} />
          <button class="boton boton--principal" disabled=${enviando || codigo.length !== 6}>${enviando ? 'Verificando…' : 'Verificar'}</button>
        </form>`}
    <button class="boton boton--borde-oscuro" onClick=${salir}>Salir</button>
  </main>`;
}

// ---------- Papelera (pestaña de Administración) ----------
const NOMBRES = {
  actividades: 'Actividad', areas: 'Área', asistencia: 'Asistencia', avisos: 'Aviso', canales: 'Canal de chat',
  canal_miembros: 'Miembro de canal', canciones: 'Canción', comentarios: 'Comentario', habilidades: 'Habilidad',
  inventario: 'Inventario', lista_canciones: 'Canción de un culto', ministerios: 'Ministerio', persona_habilidades: 'Habilidad de una persona',
  peticiones: 'Petición', publicaciones: 'Publicación', recursos: 'Recurso', seguimiento_notas: 'Nota de seguimiento',
  integrantes: 'Integrante de ministerio', puestos: 'Turno', seguimientos: 'Seguimiento', cargos_generales: 'Cargo',
};
const resumen = (x) => {
  const f = x.datos || {};
  const t = f.titulo || f.nombre || f.texto || f.mensaje || f.puesto || f.cargo || f.rol || '';
  return String(t).slice(0, 120);
};
const fecha = new Intl.DateTimeFormat('es-US', { dateStyle: 'medium', timeStyle: 'short' });

export function Papelera({ d }) {
  const c = useConsulta(async () => datosDe(await sb.from('registro_cambios').select('*')
    .eq('accion', 'DELETE').order('hecho_en', { ascending: false }).limit(150)), []);
  const [hechos, setHechos] = useState(new Set());
  const restaurar = async (x) => {
    if (!(await confirmar(`¿Restaurar «${resumen(x) || NOMBRES[x.tabla] || x.tabla}»?`, { si: 'Restaurar' }))) return;
    const { error } = await sb.rpc('restaurar_borrado', { registro: x.id });
    if (error) { avisar(mensajeError(error)); return; }
    setHechos((s) => new Set(s).add(x.id));
    toast('Restaurado. Recarga la página para verlo en su lugar.');
  };
  return html`<div class="bloque">
    <h2>Papelera</h2>
    <p class="ayuda">Todo lo que se borra en el panel queda guardado aquí. Si alguien borró algo por error o a propósito, puedes devolverlo. Esta lista no se puede borrar desde la página.</p>
    ${c.error ? html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />` : !c.datos ? html`<${Cargando} />`
      : c.datos.length === 0 ? html`<p class="vacio">La papelera está vacía.</p>`
      : html`<ul class="filas">${c.datos.map((x) => html`<li class="fila" key=${x.id}>
          <span class="fila__datos"><span class="fila__nombre">${NOMBRES[x.tabla] || x.tabla}${resumen(x) ? `: ${resumen(x)}` : ''}</span>
            <span class="fila__detalle">Borrado el ${fecha.format(new Date(x.hecho_en))}${x.hecho_por ? html` por <${NombrePersona} d=${d} id=${x.hecho_por} />` : ''}</span></span>
          ${hechos.has(x.id) ? html`<span class="chip chip--lider">Restaurado</span>`
            : html`<button class="boton boton--borde-oscuro mini" onClick=${() => restaurar(x)}>Restaurar</button>`}
        </li>`)}</ul>`}
  </div>`;
}
