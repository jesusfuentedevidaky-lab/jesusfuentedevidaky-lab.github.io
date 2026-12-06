// Notificaciones push de este dispositivo (activar/desactivar, probar, preferencias y dispositivos).
import { html, useState, useEffect, avisar, toast } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { VAPID_PUBLICA } from '../config.js';

const PREFS = [
  ['push_asignaciones', 'Cuando me asignen a algo o cambie una actividad'],
  ['push_mensajes', 'Mensajes directos'],
  ['push_chats', 'Chats de mis ministerios, grupos y junta'],
  ['push_avisos', 'Avisos y respuestas a mis pedidos'],
];
const ua = navigator.userAgent;
const esIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const soportado = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function urlBase64ToUint8Array(b64) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
function describirDispositivo() {
  const so = esIos ? (/iPad/.test(ua) ? 'iPad' : 'iPhone') : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Dispositivo';
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return `${so} ${nav}`.trim().slice(0, 200);
}
async function registro() {
  const r = await Promise.race([navigator.serviceWorker.ready, new Promise((ok) => setTimeout(ok, 5000))]);
  return r || navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

export function NotificacionesDispositivo({ d, recargar }) {
  const [sub, setSub] = useState(null);
  const [listo, setListo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [lista, setLista] = useState([]);
  const [permiso, setPermiso] = useState(soportado ? Notification.permission : 'default');
  const bloqueado = esIos && !instalada();
  const puede = soportado && !bloqueado;

  const cargarLista = async () => {
    const { data, error } = await sb.from('push_suscripciones').select('id,dispositivo,creado_en').order('creado_en');
    if (error) throw error;
    setLista(data || []);
  };
  useEffect(() => {
    if (!puede) return;
    (async () => {
      try { setSub(await (await registro()).pushManager.getSubscription()); await cargarLista(); }
      catch (err) { avisar(mensajeError(err)); }
      setListo(true);
    })();
  }, []);

  const activar = async () => {
    setOcupado(true);
    try {
      const p = await Notification.requestPermission();
      setPermiso(p);
      if (p !== 'granted') return;
      const reg = await registro();
      const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLICA) });
      const j = s.toJSON();
      const { error } = await sb.from('push_suscripciones').insert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, dispositivo: describirDispositivo() });
      if (error && error.code !== '23505') throw error;
      const { data } = await sb.from('push_suscripciones').select('id,dispositivo,creado_en').order('creado_en');
      setSub(s); setLista(data || []);
      if (error && !(data || []).length) avisar('Este dispositivo ya está activado con otra cuenta.');
      else toast('Notificaciones activadas.');
    } catch (err) { avisar(mensajeError(err)); } finally { setOcupado(false); }
  };
  const desactivar = async () => {
    setOcupado(true);
    try {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      const { error } = await sb.from('push_suscripciones').delete().eq('endpoint', endpoint);
      if (error) throw error;
      setSub(null); await cargarLista();
      toast('Notificaciones desactivadas en este dispositivo.');
    } catch (err) { avisar(mensajeError(err)); } finally { setOcupado(false); }
  };
  const probar = async () => {
    setOcupado(true);
    try {
      const { data, error } = await sb.rpc('probar_push');
      if (error) throw error;
      if (data === 'enviado') toast('Te enviamos una notificación de prueba.');
      else if (data === 'sin_configurar') avisar('Las notificaciones todavía no están conectadas del todo. Inténtalo más tarde.');
      else if (data === 'sin_dispositivo') avisar('Activa primero las notificaciones en este dispositivo.');
    } catch (err) { avisar(mensajeError(err)); } finally { setOcupado(false); }
  };
  const quitar = async (id) => {
    try {
      const { error } = await sb.from('push_suscripciones').delete().eq('id', id);
      if (error) throw error;
      await cargarLista();
    } catch (err) { avisar(mensajeError(err)); }
  };
  const guardarPref = async (campo, valor) => {
    try {
      const { error } = await sb.from('personas').update({ [campo]: valor }).eq('id', d.yo.id);
      if (error) throw error;
    } catch (err) { avisar(mensajeError(err)); }
    await recargar?.();
  };

  return html`<div class="bloque">
    <h2>Notificaciones en este dispositivo</h2>
    ${bloqueado ? html`<p class="ayuda">En iPhone primero instala la app: en Safari toca Compartir y luego «Añadir a pantalla de inicio». Después abre la app y activa aquí las notificaciones.</p>`
      : !soportado ? html`<p class="ayuda">Este navegador no permite notificaciones.</p>` : html`
      <p><b>${sub ? 'Activadas en este dispositivo' : 'Desactivadas'}</b></p>
      ${permiso === 'denied' && !sub && html`<p class="ayuda">Las bloqueaste en este navegador. Para activarlas, permite las notificaciones de este sitio en los ajustes del navegador (o del teléfono) y vuelve aquí.</p>`}
      <div class="acciones-form">
        ${sub ? html`<button class="boton boton--borde-oscuro mini" type="button" disabled=${ocupado} onClick=${desactivar}>Desactivar</button>
          <button class="boton boton--principal mini" type="button" disabled=${ocupado} onClick=${probar}>Probar notificación</button>`
          : html`<button class="boton boton--principal mini" type="button" disabled=${ocupado || !listo || permiso === 'denied'} onClick=${activar}>Activar notificaciones</button>`}
      </div>
      <h3>Avisarme de</h3>
      ${PREFS.map(([campo, texto]) => html`<p key=${campo}><label class="interruptor"><input type="checkbox" checked=${d.yo[campo] ?? true} onChange=${(e) => guardarPref(campo, e.target.checked)} /> ${texto}</label></p>`)}
      ${lista.length > 0 && html`<h3>Dispositivos activados</h3>
        <ul class="filas">${lista.map((x) => html`<li class="fila" key=${x.id}>
          <span class="fila__datos"><span class="fila__nombre">${x.dispositivo || 'Dispositivo'}</span><span class="fila__detalle">${new Date(x.creado_en).toLocaleDateString('es')}</span></span>
          <span class="fila__acciones"><button class="boton boton--borde-oscuro mini" type="button" onClick=${() => quitar(x.id)}>Quitar</button></span></li>`)}</ul>`}`}
  </div>`;
}
