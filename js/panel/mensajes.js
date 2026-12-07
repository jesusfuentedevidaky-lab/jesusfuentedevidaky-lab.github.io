// Mensajes directos: conversaciones privadas entre dos personas (#mensajes o #mensajes/<canal>).
// Solo las dos personas pueden leerlas (lo garantiza la base de datos: ve_canal, migración 032).
import { html, useState, useConsulta, datosDe, Cargando, ErrorCarga, fmt, confirmar, toast } from './ui.js';
import { sb } from '../conexion.js';
import { Conversacion } from './chat.js';
import { Retrato, PersonaFila, enviarMensajeA } from './retrato.js';
import { nombreDe } from './datos.js';

const VISTO = 'mensajes-visto:';
const visto = (id) => { try { return Number(localStorage.getItem(VISTO + id) || 0); } catch { return 0; } };
const marcarVisto = (id) => { try { localStorage.setItem(VISTO + id, String(Date.now())); } catch { /* sin almacenamiento */ } };

export function Mensajes({ d, p, canalId }) {
  const c = useConsulta(async () => {
    const canales = datosDe(await sb.from('canales').select('id,creado_en').eq('tipo', 'directo'));
    const ids = canales.map((k) => k.id);
    if (!ids.length) return [];
    const [miembros, ultimos] = await Promise.all([
      sb.from('canal_miembros').select('canal_id,persona_id,borrado_hasta').in('canal_id', ids),
      sb.from('mensajes').select('canal_id,persona_id,texto,adjunto_tipo,creado_en').in('canal_id', ids).order('creado_en', { ascending: false }).limit(400),
    ]);
    const ms = datosDe(miembros); const us = datosDe(ultimos);
    return canales.filter((k) => ms.some((x) => x.canal_id === k.id && x.persona_id === d.yo.id)).map((k) => ({
      id: k.id,
      otra: ms.find((x) => x.canal_id === k.id && x.persona_id !== d.yo.id)?.persona_id,
      ultimo: us.find((x) => x.canal_id === k.id) || null,
      creado_en: k.creado_en,
      borrado: ms.find((x) => x.canal_id === k.id && x.persona_id === d.yo.id)?.borrado_hasta || null,
    })).filter((k) => k.otra).sort((a, b) => new Date(b.ultimo?.creado_en || b.creado_en) - new Date(a.ultimo?.creado_en || a.creado_en));
  }, [canalId]);
  const [nueva, setNueva] = useState('');

  if (c.error) return html`<section class="vista contenedor"><${ErrorCarga} error=${c.error} reintentar=${c.recargar} /></section>`;
  if (!c.datos) return html`<section class="vista contenedor"><${Cargando} /></section>`;
  const todos = c.datos;
  const lista = todos.filter((k) => !(k.borrado && (!k.ultimo || new Date(k.ultimo.creado_en) <= new Date(k.borrado))));
  const actual = todos.find((k) => k.id === canalId);
  if (actual) marcarVisto(actual.id);
  const viejo = (k) => k.borrado && new Date(k.ultimo.creado_en) <= new Date(k.borrado);
  const nuevo = (k) => k.ultimo && !viejo(k) && k.ultimo.persona_id !== d.yo.id && new Date(k.ultimo.creado_en).getTime() > visto(k.id) && k.id !== canalId;
  const vista = (k) => !k.ultimo || viejo(k) ? 'Sin mensajes todavía' : `${k.ultimo.persona_id === d.yo.id ? 'Tú: ' : ''}${k.ultimo.texto || (k.ultimo.adjunto_tipo === 'imagen' ? 'Foto' : 'Nota de voz')}`;
  const otras = d.personas.filter((x) => x.id !== d.yo.id && (x.estado ? x.estado === 'aprobado' : true))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  return html`<section class="vista contenedor">
    <h1>Mensajes</h1>
    <p class="vista__sub">Conversaciones privadas: solo tú y la otra persona pueden leerlas.</p>
    <div class="chat mensajes">
      <aside class="chat__canales" aria-label="Mis conversaciones">
        <form class="mensajes__nueva" onSubmit=${(e) => { e.preventDefault(); if (nueva) enviarMensajeA(nueva).then(() => setNueva('')); }}>
          <label for="msj-nueva">Escribirle a…</label>
          <select id="msj-nueva" value=${nueva} onChange=${(e) => setNueva(e.target.value)}>
            <option value="">Elegir persona…</option>
            ${otras.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}
          </select>
          <button class="boton boton--principal mini" type="submit" disabled=${!nueva}>Abrir</button>
        </form>
        ${lista.length === 0 ? html`<p class="vacio">Todavía no tienes conversaciones. Elige a alguien arriba o toca «Enviar mensaje» en su perfil.</p>`
        : html`<ul>${lista.map((k) => html`<li key=${k.id}>
            <a class="mensajes__fila" href=${`#mensajes/${k.id}`} aria-current=${k.id === canalId ? 'true' : null}>
              <${Retrato} d=${d} id=${k.otra} tam="p" />
              <span class="mensajes__texto"><b>${nombreDe(d, k.otra)}</b>${nuevo(k) && html` <span class="chip chip--lider">Nuevo</span>`}
                <span class="fila__detalle">${vista(k)}${k.ultimo && !viejo(k) ? ` · ${fmt.fechaHora.format(new Date(k.ultimo.creado_en))}` : ''}</span></span>
            </a></li>`)}</ul>`}
      </aside>
      ${actual
        ? html`<div class="mensajes__conversacion">
            <p class="mensajes__con"><${PersonaFila} d=${d} id=${actual.otra} />
              <button class="boton boton--borde-oscuro mini mensajes__borrar" type="button" onClick=${async () => {
                if (!await confirmar('¿Eliminar este chat?\nSe borra solo para ti: la otra persona conserva su copia. Si te vuelve a escribir, verás solo los mensajes nuevos.')) return;
                const r = await sb.rpc('borrar_directo', { c: actual.id });
                if (r.error) { toast(r.error.message || 'No se pudo eliminar el chat.', false); return; }
                toast('Chat eliminado.'); location.hash = 'mensajes'; c.recargar();
              }}>Eliminar chat</button></p>
            <${Conversacion} key=${actual.id} d=${d} p=${p} canal=${{ id: actual.id, tipo: 'directo' }} titulo=${nombreDe(d, actual.otra)} desde=${actual.borrado} />
          </div>`
        : html`<p class="vacio">${lista.length ? 'Elige una conversación.' : ''}</p>`}
    </div>
  </section>`;
}
