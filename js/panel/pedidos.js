// Pedidos a la administración: los líderes piden agregar, quitar o cambiar algo en las herramientas
// de su ministerio; la cuenta de administración los recibe como aviso interno y los responde.
import { html, useState, useConsulta, datosDe, ejecutar, confirmar, avisar, Campo, fmt, Cargando, ErrorCarga } from './ui.js';
import { sb } from '../conexion.js';
import { PersonaFila } from './retrato.js';

export const TIPOS_PEDIDO = { agregar: 'Agregar algo', quitar: 'Quitar algo', modificar: 'Cambiar algo', otro: 'Otro' };
const ESTADOS = { nuevo: 'Recibido', en_proceso: 'En proceso', hecho: 'Hecho', descartado: 'Descartado' };
const CHIP = { nuevo: 'chip--pendiente', en_proceso: 'chip--pendiente', hecho: 'chip--lider', descartado: '' };
const CAMPOS = 'id,persona_id,ministerio_id,tipo,titulo,detalle,estado,respuesta,respondido_en,creado_en';
const nombreMin = (d, id) => d.ministerios.find((m) => m.id === id)?.nombre || 'Ministerio';

// ---------- Para el líder: pestaña «Pedir cambios» del ministerio ----------
export function PedirCambios({ d, m }) {
  const c = useConsulta(async () => datosDe(await sb.from('pedidos_admin').select(CAMPOS)
    .eq('ministerio_id', m.id).eq('persona_id', d.yo.id).order('creado_en', { ascending: false }).limit(50)), [m.id]);
  const [f, setF] = useState({ tipo: 'agregar', titulo: '', detalle: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const enviar = async (e) => {
    e.preventDefault();
    if (f.titulo.trim().length < 3) return avisar('Escribe un título corto (al menos 3 letras).');
    if (f.detalle.trim().length < 5) return avisar('Explica un poco más lo que necesitas.');
    const ok = await ejecutar(() => sb.from('pedidos_admin').insert({ ministerio_id: m.id, tipo: f.tipo, titulo: f.titulo.trim(), detalle: f.detalle.trim() }),
      'Pedido enviado a la administración.', c.recargar);
    if (ok) setF({ tipo: 'agregar', titulo: '', detalle: '' });
  };
  const retirar = async (x) => await confirmar('¿Retirar este pedido?') && ejecutar(() => sb.from('pedidos_admin').delete().eq('id', x.id), 'Pedido retirado.', c.recargar);

  return html`<div class="rejilla rejilla--dos">
    <div class="bloque">
      <h2>Pedir un cambio</h2>
      <p class="ayuda">¿Le falta algo a las herramientas de ${m.nombre}, sobra algo o quieres que funcione distinto? Cuéntaselo a la administración y te responderá por aquí.</p>
      <form class="formulario formulario--plano" onSubmit=${enviar}>
        <${Campo} id="pc-tipo" etiqueta="¿Qué necesitas?">
          <select id="pc-tipo" value=${f.tipo} onChange=${set('tipo')}>${Object.entries(TIPOS_PEDIDO).map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select><//>
        <${Campo} id="pc-titulo" etiqueta="En pocas palabras"><input id="pc-titulo" required maxlength="120" placeholder="Ej.: Una lista de cumpleaños del equipo" value=${f.titulo} onInput=${set('titulo')} /><//>
        <${Campo} id="pc-detalle" etiqueta="Explícalo" ayuda="Qué pestaña o herramienta, qué debería hacer y para qué les sirve.">
          <textarea id="pc-detalle" required rows="5" maxlength="3000" value=${f.detalle} onInput=${set('detalle')}></textarea><//>
        <div class="acciones-form"><button class="boton boton--principal" type="submit">Enviar a la administración</button></div>
      </form>
    </div>
    <div class="bloque">
      <h2>Mis pedidos</h2>
      ${c.error ? html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />` : !c.datos ? html`<${Cargando} />`
        : c.datos.length === 0 ? html`<p class="vacio">Todavía no has enviado pedidos.</p>`
        : html`<ul class="filas">${c.datos.map((x) => html`<li class="fila fila--columna" key=${x.id}>
            <span class="fila__datos"><span class="fila__nombre">${x.titulo}</span>
              <span class="fila__detalle">${TIPOS_PEDIDO[x.tipo]} · ${fmt.fechaHora.format(new Date(x.creado_en))}</span></span>
            <span class=${`chip ${CHIP[x.estado]}`}>${ESTADOS[x.estado]}</span>
            ${x.respuesta && html`<blockquote class="respuesta-servir"><b>Administración:</b> ${x.respuesta}</blockquote>`}
            ${x.estado === 'nuevo' && html`<button class="enlace" type="button" onClick=${() => retirar(x)}>Retirar</button>`}
          </li>`)}</ul>`}
    </div>
  </div>`;
}

// ---------- Para la administración ----------
export function usePedidosNuevos(activo) {
  const c = useConsulta(async () => {
    if (!activo) return 0;
    const r = await sb.from('pedidos_admin').select('id', { count: 'exact', head: true }).eq('estado', 'nuevo');
    if (r.error) throw r.error;
    return r.count || 0;
  }, [activo]);
  return c.datos || 0;
}

export function AvisoPedidos({ ir }) {
  const n = usePedidosNuevos(true);
  if (!n) return null;
  return html`<div class="aviso-suave aviso-pedidos"><p><b>${n} ${n === 1 ? 'pedido nuevo' : 'pedidos nuevos'}</b> de los líderes de ministerio.</p>
    <button class="boton boton--principal mini" type="button" onClick=${() => ir('admin/pedidos')}>Ver pedidos</button></div>`;
}

export function BandejaPedidos({ d }) {
  const [filtro, setFiltro] = useState('abiertos');
  const c = useConsulta(async () => datosDe(await sb.from('pedidos_admin').select(CAMPOS).order('creado_en', { ascending: false }).limit(200)), []);
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const filas = c.datos.filter((x) => filtro === 'todos' || (filtro === 'abiertos' ? ['nuevo', 'en_proceso'].includes(x.estado) : x.estado === filtro));
  return html`<div class="bloque">
    <h2>Pedidos de los ministerios</h2>
    <p class="ayuda">Lo que los líderes piden agregar, quitar o cambiar en sus herramientas. Tu respuesta les llega en su pestaña «Pedir cambios».</p>
    <div class="opciones-fila">${[['abiertos', 'Por atender'], ['hecho', 'Hechos'], ['descartado', 'Descartados'], ['todos', 'Todos']].map(([v, t]) => html`
      <button type="button" class=${`boton mini ${filtro === v ? 'boton--principal' : 'boton--borde-oscuro'}`} onClick=${() => setFiltro(v)}>${t}</button>`)}</div>
    ${filas.length === 0 ? html`<p class="vacio">No hay pedidos aquí.</p>`
      : html`<ul class="filas">${filas.map((x) => html`<${Pedido} key=${x.id} d=${d} x=${x} listo=${c.recargar} />`)}</ul>`}
  </div>`;
}

function Pedido({ d, x, listo }) {
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const responder = async (estado) => {
    if ((estado === 'hecho' || estado === 'descartado') && texto.trim().length < 2 && !x.respuesta) return avisar('Escribe una respuesta para el líder.');
    setEnviando(true);
    await ejecutar(() => sb.rpc('responder_pedido_admin', { pedido: x.id, nuevo_estado: estado, texto: texto.trim() }), 'Pedido actualizado.', listo);
    setEnviando(false); setTexto('');
  };
  const abierto = ['nuevo', 'en_proceso'].includes(x.estado);
  return html`<li class="fila fila--columna solicitud-servir">
    <span class="persona-y-lugar"><span class="fila__nombre">${x.titulo}</span>
      <span class="fila__detalle">${nombreMin(d, x.ministerio_id)} · ${TIPOS_PEDIDO[x.tipo]} · ${fmt.fechaHora.format(new Date(x.creado_en))}</span>
      <${PersonaFila} d=${d} id=${x.persona_id} lider /></span>
    <span class=${`chip ${CHIP[x.estado]}`}>${ESTADOS[x.estado]}</span>
    <blockquote class="testimonio">${x.detalle}</blockquote>
    ${x.respuesta && html`<blockquote class="respuesta-servir"><b>Tu respuesta:</b> ${x.respuesta}</blockquote>`}
    <label class="solicitud-servir__campo" for=${`pa-${x.id}`}>${x.respuesta ? 'Cambiar la respuesta' : 'Respuesta para el líder'}</label>
    <textarea id=${`pa-${x.id}`} rows="2" maxlength="2000" value=${texto} onInput=${(e) => setTexto(e.target.value)}
      placeholder="Ej.: Listo, ya tienen la pestaña nueva. / Lo vemos la próxima semana."></textarea>
    <span class="fila__acciones">
      ${x.estado === 'nuevo' && html`<button class="boton boton--borde-oscuro mini" type="button" disabled=${enviando} onClick=${() => responder('en_proceso')}>En proceso</button>`}
      ${abierto && html`<button class="boton boton--principal mini" type="button" disabled=${enviando} onClick=${() => responder('hecho')}>Marcar hecho</button>`}
      ${abierto && html`<button class="boton boton--peligro mini" type="button" disabled=${enviando} onClick=${() => responder('descartado')}>Descartar</button>`}
      ${!abierto && html`<button class="boton boton--borde-oscuro mini" type="button" disabled=${enviando} onClick=${() => responder(x.estado)}>Guardar respuesta</button>
        <button class="enlace" type="button" disabled=${enviando} onClick=${() => responder('en_proceso')}>Reabrir</button>`}
    </span>
  </li>`;
}
