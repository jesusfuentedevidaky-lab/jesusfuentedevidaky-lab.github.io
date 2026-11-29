// Peticiones que llegan desde la página pública:
// oración (las ve Oración), visitas (Bienvenida) y voluntarios (líder del ministerio elegido).
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, fmt } from './ui.js';
import { sb } from '../conexion.js';
import { nombreDe } from './datos.js';
import { PersonaFila } from './retrato.js';

const TEXTOS = {
  oracion: { titulo: 'Peticiones de oración', vacio: 'No hay peticiones de oración. Cuando alguien escriba desde la página, aparecerá aquí.', atender: 'Marcar como orada' },
  visita: { titulo: 'Visitas planeadas', vacio: 'Nadie ha avisado su visita todavía. El formulario «Planea tu visita» de la página llega aquí.', atender: 'Marcar como recibida' },
  voluntario: { titulo: 'Quieren servir', vacio: 'Nadie ha pedido servir en este ministerio todavía.', atender: 'Marcar como atendida' },
};

export function Solicitudes({ d, p, tipo, m = null, seguimientoEn = null }) {
  const [estado, setEstado] = useState('nueva');
  const c = useConsulta(async () => {
    let q = sb.from('peticiones').select('*').eq('tipo', tipo).eq('estado', estado).order('creado_en', { ascending: false }).limit(200);
    if (tipo === 'voluntario' && m) q = q.eq('ministerio_id', m.id);
    return datosDe(await q);
  }, [tipo, estado, m?.id]);
  const [testimonio, setTestimonio] = useState(null);
  const t = TEXTOS[tipo];

  const atender = (x, nuevoEstado) => ejecutar(() => sb.from('peticiones')
    .update({ estado: nuevoEstado, atendida_por: nuevoEstado === 'atendida' ? d.yo.id : null }).eq('id', x.id),
    nuevoEstado === 'atendida' ? 'Listo.' : 'Devuelta a pendientes.', c.recargar);
  const orar = (x) => {
    const orando = x.orando.includes(d.yo.id) ? x.orando.filter((y) => y !== d.yo.id) : [...x.orando, d.yo.id];
    ejecutar(() => sb.from('peticiones').update({ orando }).eq('id', x.id), null, c.recargar);
  };
  const aSeguimiento = (x) => ejecutar(async () => {
    const r = await sb.from('seguimientos').insert({ ministerio_id: seguimientoEn, nombre: x.nombre || 'Sin nombre', telefono: x.contacto && !x.contacto.includes('@') ? x.contacto.slice(0, 30) : null,
      correo: (x.contacto || '').includes('@') ? x.contacto : null, origen: tipo === 'visita' ? 'visita' : 'otro', notas: x.mensaje, peticion_id: x.id, creado_por: d.yo.id });
    if (r.error) return r;
    return sb.from('peticiones').update({ estado: 'atendida', atendida_por: d.yo.id }).eq('id', x.id);
  }, 'Agregada al seguimiento.', c.recargar);

  return html`<div class="bloque">
    <h2>${t.titulo}</h2>
    <div class="barra-herramientas" role="group" aria-label="Filtrar">
      <button class=${`boton mini ${estado === 'nueva' ? 'boton--principal' : 'boton--borde-oscuro'}`} onClick=${() => setEstado('nueva')}>Pendientes</button>
      <button class=${`boton mini ${estado === 'atendida' ? 'boton--principal' : 'boton--borde-oscuro'}`} onClick=${() => setEstado('atendida')}>${tipo === 'oracion' ? 'Oradas' : 'Atendidas'}</button>
    </div>
    ${c.error ? html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />` : !c.datos ? html`<${Cargando} />`
      : c.datos.length === 0 ? html`<p class="vacio">${estado === 'nueva' ? t.vacio : 'Nada por aquí todavía.'}</p>`
      : html`<ul class="peticiones">${c.datos.map((x) => html`<li class="peticion" key=${x.id}>
          <p class="peticion__texto">${x.mensaje}</p>
          ${x.persona_id ? html`<p class="peticion__quien"><${PersonaFila} d=${d} id=${x.persona_id} lider /></p>` : html`<p class="peticion__quien"><span class="persona-fila"><span class="retrato retrato--m"><span aria-hidden="true">${(x.nombre || '?').trim()[0]?.toUpperCase() || '?'}</span></span><span>${x.nombre || 'Anónimo'}</span></span></p>`}
          <p class="fila__detalle">${x.contacto ? `${x.contacto} · ` : ''}${fmt.fechaHora.format(new Date(x.creado_en))}
            ${tipo === 'voluntario' && !m && x.ministerio_id ? ` · ${d.ministerios.find((y) => y.id === x.ministerio_id)?.nombre}` : ''}</p>
          <p class="peticion__chips">
            ${tipo === 'oracion' && x.privada && html`<span class="chip chip--pendiente">Privada: no mencionar en el culto</span>`}
            ${tipo === 'oracion' && x.orando.length > 0 && html`<span class="chip">${x.orando.length} ${x.orando.length === 1 ? 'persona orando' : 'personas orando'}</span>`}
            ${x.atendida_por && html`<span class="chip">Atendida por ${nombreDe(d, x.atendida_por)}</span>`}
          </p>
          ${x.testimonio && html`<blockquote class="testimonio">${x.testimonio}</blockquote>`}
          <div class="fila__acciones">
            ${tipo === 'oracion' && html`<button class=${`boton mini ${x.orando.includes(d.yo.id) ? 'boton--principal' : 'boton--borde-oscuro'}`}
              aria-pressed=${x.orando.includes(d.yo.id)} onClick=${() => orar(x)}>${x.orando.includes(d.yo.id) ? 'Estoy orando' : 'Me uno en oración'}</button>`}
            ${estado === 'nueva'
              ? html`<button class="boton boton--borde-oscuro mini" onClick=${() => atender(x, 'atendida')}>${t.atender}</button>`
              : html`<button class="boton boton--borde-oscuro mini" onClick=${() => atender(x, 'nueva')}>Volver a pendientes</button>`}
            ${tipo === 'oracion' && html`<button class="boton boton--borde-oscuro mini" onClick=${() => setTestimonio(x)}>${x.testimonio ? 'Editar testimonio' : 'Dios respondió'}</button>`}
            ${seguimientoEn && estado === 'nueva' && html`<button class="boton boton--borde-oscuro mini" onClick=${() => aSeguimiento(x)}>Pasar a seguimiento</button>`}
          </div>
        </li>`)}</ul>`}
    ${testimonio && html`<${FormTestimonio} x=${testimonio} cerrar=${() => setTestimonio(null)} guardado=${async () => { setTestimonio(null); await c.recargar(); }} />`}
  </div>`;
}

function FormTestimonio({ x, cerrar, guardado }) {
  const [texto, setTexto] = useState(x.testimonio || '');
  const guardar = async (e) => {
    e.preventDefault();
    if (await ejecutar(() => sb.from('peticiones').update({ testimonio: texto.trim() || null }).eq('id', x.id), '¡Gloria a Dios! Testimonio guardado.')) guardado();
  };
  return html`<${Modal} titulo="Testimonio de oración contestada" cerrar=${cerrar}>
    <p class="fila__detalle">${x.mensaje}</p>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <${Campo} id="testi" etiqueta="¿Cómo respondió Dios?" ayuda="Queda guardado aquí para animar al equipo de oración.">
        <textarea id="testi" rows="5" maxlength="2000" value=${texto} onInput=${(e) => setTexto(e.target.value)}></textarea><//>
      <div class="acciones-form"><button class="boton boton--principal" type="submit">Guardar</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cancelar</button></div>
    </form>
  <//>`;
}
