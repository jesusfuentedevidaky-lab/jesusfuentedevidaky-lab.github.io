// Pedidos a la administración: los líderes de ministerio y los pastores piden agregar, quitar o cambiar algo
// (herramientas del ministerio, página web o panel); la cuenta de administración los recibe como aviso interno y los responde.
import { html, useState, useConsulta, datosDe, ejecutar, confirmar, avisar, Campo, toast, fmt, Cargando, ErrorCarga } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { PersonaFila } from './retrato.js';

async function copiarTexto(t) {
  try { await navigator.clipboard.writeText(t || ''); toast('Texto copiado.'); }
  catch { window.prompt('Copia el texto:', t || ''); }
}

export const TIPOS_PEDIDO = { agregar: 'Agregar algo', quitar: 'Quitar algo', modificar: 'Cambiar algo', otro: 'Otro' };
const DONDE = { ministerio: 'Herramientas del ministerio', pagina: 'La página web pública', panel: 'El panel (esta consola)', otro: 'Otro' };
// Qué significa cada tipo, con un ejemplo, para que quede claro lo que se está pidiendo.
const GUIA = {
  agregar: { que: 'Algo que necesitan y todavía no tienen: una pestaña, una lista, un botón, una sección de la página…',
    titulo: 'Ej.: Una lista de cumpleaños del equipo', detalle: 'Ej.: En la pestaña Equipo, una lista con los cumpleaños del mes para felicitarlos en el ensayo.' },
  quitar: { que: 'Algo que tienen y no usan, o que estorba o confunde.',
    titulo: 'Ej.: Quitar la pestaña Recursos', detalle: 'Ej.: En nuestro ministerio no usamos Recursos; los guiones los tenemos en el chat.' },
  modificar: { que: 'Algo que ya existe pero debería funcionar o decir otra cosa.',
    titulo: 'Ej.: Que los turnos se vean por semana', detalle: 'Ej.: En Turnos de servicio, que se vea la semana completa en vez de un día a la vez.' },
  otro: { que: 'Cualquier otra cosa que necesites de la administración.',
    titulo: 'Ej.: Ayuda para usar el inventario', detalle: 'Ej.: Explíquennos cómo registrar un equipo que se prestó a otro ministerio.' },
};
const ESTADOS = { nuevo: 'Recibido', en_proceso: 'En proceso', hecho: 'Hecho', descartado: 'Descartado' };
const CHIP = { nuevo: 'chip--pendiente', en_proceso: 'chip--pendiente', hecho: 'chip--lider', descartado: '' };
const CAMPOS = 'id,persona_id,ministerio_id,tipo,titulo,detalle,estado,respuesta,respondido_en,creado_en,donde,avisado_en';
const nombreMin = (d, id) => (id ? d.ministerios.find((m) => m.id === id)?.nombre || 'Ministerio' : 'General');
const textoDonde = (d, x) => (x.donde === 'ministerio' ? `Herramientas de ${nombreMin(d, x.ministerio_id)}` : DONDE[x.donde] || '');

// ---------- Pestaña «Pedir cambios»: líderes de ministerio (m) y pastores (m = null, desde Supervisión) ----------
export function PedirCambios({ d, m = null }) {
  const c = useConsulta(async () => {
    let q = sb.from('pedidos_admin').select(CAMPOS).eq('persona_id', d.yo.id);
    if (m) q = q.eq('ministerio_id', m.id);
    return datosDe(await q.order('creado_en', { ascending: false }).limit(50));
  }, [m?.id]);
  const vacio = { tipo: 'agregar', donde: m ? 'ministerio' : 'pagina', titulo: '', detalle: '' };
  const [f, setF] = useState(vacio);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const guia = GUIA[f.tipo];
  const lugares = Object.entries(DONDE).filter(([v]) => m || v !== 'ministerio');
  const enviar = async (e) => {
    e.preventDefault();
    if (f.titulo.trim().length < 3) return avisar('Escribe un título corto (al menos 3 letras).');
    if (f.detalle.trim().length < 5) return avisar('Explica un poco más lo que necesitas.');
    const ok = await ejecutar(() => sb.from('pedidos_admin').insert({ ministerio_id: m?.id || null, donde: f.donde, tipo: f.tipo, titulo: f.titulo.trim(), detalle: f.detalle.trim() }),
      'Pedido enviado a la administración.', c.recargar);
    if (ok) setF(vacio);
  };
  const retirar = async (x) => await confirmar('¿Retirar este pedido?') && ejecutar(() => sb.from('pedidos_admin').delete().eq('id', x.id), 'Pedido retirado.', c.recargar);

  return html`<div class="rejilla rejilla--dos">
    <div class="bloque">
      <h2>Pedir un cambio</h2>
      <p class="ayuda">${m ? `¿Le falta algo a ${m.nombre}, sobra algo o algo debería funcionar distinto?` : '¿Algo de la página web o del panel debería agregarse, quitarse o cambiar?'}
        Cuéntaselo a la administración y te responderá aquí mismo.</p>
      <form class="formulario formulario--plano" onSubmit=${enviar}>
        <${Campo} id="pc-tipo" etiqueta="¿Qué quieres pedir?" ayuda=${guia.que}>
          <select id="pc-tipo" value=${f.tipo} onChange=${set('tipo')}>${Object.entries(TIPOS_PEDIDO).map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select><//>
        <${Campo} id="pc-donde" etiqueta="¿Dónde?">
          <select id="pc-donde" value=${f.donde} onChange=${set('donde')}>${lugares.map(([v, t]) => html`<option value=${v}>${v === 'ministerio' ? `Herramientas de ${m.nombre}` : t}</option>`)}</select><//>
        <${Campo} id="pc-titulo" etiqueta="En pocas palabras"><input id="pc-titulo" required maxlength="120" placeholder=${guia.titulo} value=${f.titulo} onInput=${set('titulo')} /><//>
        <${Campo} id="pc-detalle" etiqueta="Explícalo" ayuda="Di dónde está (qué pestaña o sección), qué debería pasar y para qué les sirve.">
          <textarea id="pc-detalle" required rows="5" maxlength="3000" placeholder=${guia.detalle} value=${f.detalle} onInput=${set('detalle')}></textarea><//>
        <div class="acciones-form"><button class="boton boton--principal" type="submit">Enviar a la administración</button></div>
      </form>
    </div>
    <div class="bloque">
      <h2>Mis pedidos</h2>
      ${c.error ? html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />` : !c.datos ? html`<${Cargando} />`
        : c.datos.length === 0 ? html`<p class="vacio">Todavía no has enviado pedidos.</p>`
        : html`<ul class="filas">${c.datos.map((x) => html`<li class="fila fila--columna" key=${x.id}>
            <span class="fila__datos"><span class="fila__nombre">${x.titulo}</span>
              <span class="fila__detalle">${TIPOS_PEDIDO[x.tipo]} · ${textoDonde(d, x)} · ${fmt.fechaHora.format(new Date(x.creado_en))}</span></span>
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
  return html`<div class="aviso-suave aviso-pedidos"><p><b>${n} ${n === 1 ? 'pedido nuevo' : 'pedidos nuevos'}</b> de los líderes de ministerio y los pastores.</p>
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
    <p class="ayuda">Lo que los líderes de ministerio y los pastores piden agregar, quitar o cambiar en sus herramientas, la página web o el panel. Tu respuesta les llega en su pestaña «Pedir cambios».</p>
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
  const avisarCorreo = async () => {
    setEnviando(true);
    const r = await sb.rpc('avisar_pedido_por_correo', { pedido: x.id });
    setEnviando(false);
    if (r.error) return avisar(mensajeError(r.error));
    if (r.data === 'enviado') toast('Correo enviado a la persona.');
    else if (r.data === 'sin_permiso') avisar('Esta persona no activó los correos en su perfil, así que no se le puede escribir. Puedes avisarle por Mensajes.');
    else if (r.data === 'sin_configurar') avisar('El correo de la iglesia todavía no está conectado.');
    else avisar('No se pudo enviar el correo.');
    listo();
  };
  const abierto = ['nuevo', 'en_proceso'].includes(x.estado);
  return html`<li class="fila fila--columna solicitud-servir">
    <span class="persona-y-lugar"><span class="fila__nombre">${x.titulo}</span>
      <span class="fila__detalle">${TIPOS_PEDIDO[x.tipo]} · ${textoDonde(d, x)}${x.donde !== 'ministerio' && x.ministerio_id ? ` · ${nombreMin(d, x.ministerio_id)}` : ''} · ${fmt.fechaHora.format(new Date(x.creado_en))}</span>
      <${PersonaFila} d=${d} id=${x.persona_id} lider /></span>
    <span class=${`chip ${CHIP[x.estado]}`}>${ESTADOS[x.estado]}</span>
    <div class="pedido-texto"><blockquote class="testimonio">${x.detalle}</blockquote>
      <button class="boton boton--borde-oscuro mini" type="button" aria-label="Copiar el texto del pedido" onClick=${() => copiarTexto(x.detalle)}>Copiar texto</button></div>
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
      <button class="boton boton--borde-oscuro mini" type="button" disabled=${enviando} onClick=${avisarCorreo}>Avisarle por correo</button>
    </span>
    ${x.avisado_en && html`<small class="fila__detalle">Avisado por correo el ${fmt.fechaHora.format(new Date(x.avisado_en))}</small>`}
  </li>`;
}
