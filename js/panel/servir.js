// «Quiero servir»: el miembro pide entrar a un ministerio o a un área desde Inicio,
// y el líder del ministerio (o de esa área) la acepta o la rechaza con un mensaje.
import { html, useState, useConsulta, datosDe, ejecutar, confirmar, avisar, Modal, Campo, fmt } from './ui.js';
import { sb } from '../conexion.js';
import { PersonaFila } from './retrato.js';

const ESTADOS = { pendiente: 'Esperando respuesta', aceptada: 'Aceptada', rechazada: 'Rechazada' };
const CHIP = { pendiente: 'chip--pendiente', aceptada: 'chip--lider', rechazada: '' };

const lugar = (d, s) => {
  const m = d.ministerios.find((x) => x.id === s.ministerio_id)?.nombre || 'Ministerio';
  const a = s.area_id && d.areas.find((x) => x.id === s.area_id)?.nombre;
  return a ? `${m} · ${a}` : m;
};

// ---------- Para el miembro (en Inicio, bajo «Dónde sirvo») ----------
export function QuieroServir({ d, ir }) {
  const [abierto, setAbierto] = useState(false);
  const c = useConsulta(async () => datosDe(await sb.from('solicitudes_servir')
    .select('id,persona_id,ministerio_id,area_id,mensaje,estado,respuesta,respondida_por,respondida_en,creado_en')
    .order('creado_en', { ascending: false }).limit(100)), []);
  const todas = c.datos || [];
  const mias = todas.filter((s) => s.persona_id === d.yo.id).slice(0, 8);
  // Las que me toca responder (la base solo me deja ver las de mis ministerios y áreas).
  const porResponder = todas.filter((s) => s.persona_id !== d.yo.id && s.estado === 'pendiente');
  const porMinisterio = [...new Set(porResponder.map((s) => s.ministerio_id))]
    .map((id) => ({ m: d.ministerios.find((x) => x.id === id), n: porResponder.filter((s) => s.ministerio_id === id).length })).filter((x) => x.m);
  const retirar = async (s) => await confirmar('¿Retirar esta solicitud?') && ejecutar(() => sb.from('solicitudes_servir').delete().eq('id', s.id), 'Solicitud retirada.', c.recargar);

  return html`<div class="quiero-servir">
    ${porMinisterio.length > 0 && html`<div class="aviso-suave"><h3>Quieren servir contigo <span class="contador">${porResponder.length}</span></h3>
      <ul class="filas">${porMinisterio.map(({ m, n }) => html`<li class="fila" key=${m.id}>
        <span class="fila__datos fila__nombre">${m.nombre}: ${n} ${n === 1 ? 'solicitud' : 'solicitudes'}</span>
        <button class="boton boton--principal mini" type="button" onClick=${() => ir(`m/${m.clave}/equipo`)}>Responder</button></li>`)}</ul></div>`}
    <button class="boton boton--principal mini" type="button" onClick=${() => setAbierto(true)}>Quiero servir en…</button>
    ${mias.length > 0 && html`<h3 class="quiero-servir__titulo">Mis solicitudes</h3>
      <ul class="filas">${mias.map((s) => html`<li class="fila fila--columna" key=${s.id}>
        <span class="fila__datos"><span class="fila__nombre">${lugar(d, s)}</span>
          <span class="fila__detalle">Enviada el ${fmt.fechaHora.format(new Date(s.creado_en))}</span></span>
        <span class=${`chip ${CHIP[s.estado]}`}>${ESTADOS[s.estado]}</span>
        ${s.respuesta && html`<blockquote class="respuesta-servir"><b>Respuesta:</b> ${s.respuesta}</blockquote>`}
        ${s.estado === 'pendiente' && html`<button class="enlace" type="button" onClick=${() => retirar(s)}>Retirar</button>`}
      </li>`)}</ul>`}
    ${abierto && html`<${FormServir} d=${d} pendientes=${mias.filter((s) => s.estado === 'pendiente')} cerrar=${() => setAbierto(false)}
      enviado=${async () => { setAbierto(false); await c.recargar(); }} />`}
  </div>`;
}

function FormServir({ d, pendientes, cerrar, enviado }) {
  const [m, setM] = useState('');
  const [a, setA] = useState('');
  const [texto, setTexto] = useState('');
  const areas = d.areas.filter((x) => x.ministerio_id === m);
  const estoy = (mid, aid) => d.integrantes.some((i) => i.persona_id === d.yo.id && i.ministerio_id === mid && (i.area_id || null) === (aid || null));
  const yaPedida = (mid, aid) => pendientes.some((s) => s.ministerio_id === mid && (s.area_id || null) === (aid || null));
  const enviar = async (e) => {
    e.preventDefault();
    if (!m) return avisar('Elige el ministerio.');
    if (estoy(m, a)) return avisar('Ya sirves ahí.');
    if (yaPedida(m, a)) return avisar('Ya enviaste una solicitud para ese lugar; espera la respuesta.');
    const ok = await ejecutar(() => sb.from('solicitudes_servir').insert({ ministerio_id: m, area_id: a || null, mensaje: texto.trim() || null }),
      'Solicitud enviada. Tu líder te responderá pronto.');
    if (ok) enviado();
  };
  return html`<${Modal} titulo="Quiero servir" cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${enviar}>
      <p class="ayuda">«Cada uno según el don que ha recibido, minístrelo a los otros» (1 Pedro 4:10). Elige dónde te gustaría servir; el líder recibirá tu solicitud.</p>
      <${Campo} id="qs-m" etiqueta="Ministerio">
        <select id="qs-m" required value=${m} onChange=${(e) => { setM(e.target.value); setA(''); }}>
          <option value="">Elegir…</option>${d.ministerios.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select><//>
      ${m && areas.length > 0 && html`<${Campo} id="qs-a" etiqueta="Área" ayuda="Si no sabes, déjalo en «Donde me necesiten» y el líder del ministerio te ubicará.">
        <select id="qs-a" value=${a} onChange=${(e) => setA(e.target.value)}>
          <option value="">Donde me necesiten</option>${areas.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select><//>`}
      <${Campo} id="qs-t" etiqueta="Cuéntale al líder (opcional)" ayuda="Por qué te gustaría servir ahí, qué sabes hacer o cuándo tienes tiempo.">
        <textarea id="qs-t" rows="3" maxlength="600" value=${texto} onInput=${(e) => setTexto(e.target.value)}></textarea><//>
      <div class="acciones-form">
        <button class="boton boton--principal" type="submit">Enviar solicitud</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cancelar</button>
      </div>
    </form>
  <//>`;
}

// ---------- Para el líder (en la pestaña Equipo del ministerio) ----------
export function BandejaServir({ d, p, m, recargar }) {
  const c = useConsulta(async () => datosDe(await sb.from('solicitudes_servir')
    .select('id,persona_id,ministerio_id,area_id,mensaje,estado,respuesta,respondida_por,respondida_en,creado_en')
    .eq('ministerio_id', m.id).neq('persona_id', d.yo.id).order('creado_en', { ascending: false }).limit(60)), [m.id]);
  const respondo = (s) => p.admin || p.lideraMinisterio(m.id) || (s.area_id && p.lideraArea(s.area_id));
  const filas = (c.datos || []).filter(respondo);
  const pendientes = filas.filter((s) => s.estado === 'pendiente');
  const respondidas = filas.filter((s) => s.estado !== 'pendiente').slice(0, 10);
  const [verRespondidas, setVerRespondidas] = useState(false);
  if (filas.length === 0) return null;
  const listo = async () => { await c.recargar(); await recargar(); };

  return html`<div class="bloque">
    <h2>Quieren servir ${pendientes.length > 0 && html`<span class="contador">${pendientes.length}</span>`}</h2>
    ${pendientes.length === 0 ? html`<p class="vacio">No hay solicitudes esperando respuesta.</p>`
      : html`<ul class="filas">${pendientes.map((s) => html`<${Pendiente} key=${s.id} d=${d} s=${s} listo=${listo} />`)}</ul>`}
    ${respondidas.length > 0 && html`<button class="enlace" type="button" onClick=${() => setVerRespondidas(!verRespondidas)}>
      ${verRespondidas ? 'Ocultar las respondidas' : `Ver las respondidas (${respondidas.length})`}</button>`}
    ${verRespondidas && html`<ul class="filas">${respondidas.map((s) => html`<li class="fila fila--columna" key=${s.id}>
      <span class="persona-y-lugar"><${PersonaFila} d=${d} id=${s.persona_id} lider /><span class="fila__detalle">${lugar(d, s)}</span></span>
      <span class=${`chip ${CHIP[s.estado]}`}>${ESTADOS[s.estado]}</span>
      <blockquote class="respuesta-servir"><b>Respuesta:</b> ${s.respuesta}</blockquote></li>`)}</ul>`}
  </div>`;
}

function Pendiente({ d, s, listo }) {
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const responder = async (aceptar) => {
    if (texto.trim().length < 2) return avisar(aceptar ? 'Escribe un mensaje de bienvenida para la persona.' : 'Escribe un mensaje explicándole a la persona.');
    setEnviando(true);
    const ok = await ejecutar(() => sb.rpc('responder_solicitud_servir', { solicitud: s.id, aceptar, texto: texto.trim() }),
      aceptar ? 'Solicitud aceptada: ya forma parte del equipo.' : 'Solicitud respondida.');
    setEnviando(false);
    if (ok) await listo();
  };
  return html`<li class="fila fila--columna solicitud-servir">
    <span class="persona-y-lugar"><${PersonaFila} d=${d} id=${s.persona_id} lider />
      <span class="fila__detalle">Quiere servir en ${lugar(d, s)} · ${fmt.fechaHora.format(new Date(s.creado_en))}</span></span>
    ${s.mensaje && html`<blockquote class="testimonio">${s.mensaje}</blockquote>`}
    <label class="solicitud-servir__campo" for=${`rs-${s.id}`}>Tu mensaje para la persona (obligatorio)</label>
    <textarea id=${`rs-${s.id}`} rows="2" maxlength="600" value=${texto} onInput=${(e) => setTexto(e.target.value)}
      placeholder="Ej.: ¡Bienvenido! Te esperamos el jueves a las 7 para el ensayo."></textarea>
    <span class="fila__acciones">
      <button class="boton boton--principal mini" type="button" disabled=${enviando} onClick=${() => responder(true)}>Aceptar</button>
      <button class="boton boton--peligro mini" type="button" disabled=${enviando} onClick=${() => responder(false)}>Rechazar</button>
    </span>
  </li>`;
}
