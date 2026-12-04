// Cultos de la página pública (domingo y jueves): el pastor, la pastora o el admin cambian
// el día, la hora, el nombre, la descripción y el título de la predicación. Se ve al instante en la página.
import { html, useState, useConsulta, datosDe, Cargando, ErrorCarga, ejecutar } from './ui.js';
import { sb } from '../conexion.js';

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export function CultosPublicos() {
  const c = useConsulta(async () => datosDe(await sb.from('cultos').select('*').order('orden')), []);
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  return html`<div class="bloque">
    <h2>Cultos de la página</h2>
    <p class="ayuda">Lo que guardes aquí aparece en la página pública de la iglesia (portada, «Tu primera visita», agenda y pie de página). Escribe el título de la predicación cuando quieras; déjalo vacío si todavía no lo hay.</p>
    <div class="rejilla">${c.datos.map((k) => html`<${FormCulto} key=${k.clave + k.actualizado_en} k=${k} recargar=${c.recargar} />`)}</div>
  </div>`;
}

function FormCulto({ k, recargar }) {
  const inicial = { dia: String(k.dia), hora: k.hora.slice(0, 5), nombre: k.nombre, descripcion: k.descripcion || '', predicacion: k.predicacion || '' };
  const [f, setF] = useState(inicial);
  const campo = (n) => (e) => setF({ ...f, [n]: e.target.value });
  const limpio = (t) => t.trim().replace(/\s+/g, ' ');
  const cambia = Object.keys(inicial).some((n) => limpio(f[n]) !== inicial[n]);
  const id = (n) => `culto-${k.clave}-${n}`;
  const guardar = (e) => {
    e.preventDefault();
    if (!limpio(f.nombre) || !f.hora) return;
    ejecutar(() => sb.from('cultos').update({
      dia: Number(f.dia), hora: f.hora, nombre: limpio(f.nombre),
      descripcion: limpio(f.descripcion) || null, predicacion: limpio(f.predicacion) || null,
    }).eq('clave', k.clave), `Culto del ${DIAS[Number(f.dia)].toLowerCase()} actualizado en la página.`, recargar);
  };
  return html`<form class="area" onSubmit=${guardar}>
    <h3>${k.clave === 'domingo' ? 'Culto principal (domingo)' : 'Culto entre semana (jueves)'}</h3>
    <div class="campo"><label for=${id('nombre')}>Nombre del culto</label>
      <input id=${id('nombre')} value=${f.nombre} maxlength="60" required placeholder="Por ejemplo: Culto de avivamiento" onInput=${campo('nombre')} /></div>
    <div class="campo"><label for=${id('dia')}>Día</label>
      <select id=${id('dia')} value=${f.dia} onChange=${campo('dia')}>${DIAS.map((d, i) => html`<option value=${String(i)}>${d}</option>`)}</select></div>
    <div class="campo"><label for=${id('hora')}>Hora</label>
      <input id=${id('hora')} type="time" value=${f.hora} required onInput=${campo('hora')} /></div>
    <div class="campo"><label for=${id('predicacion')}>Título de la predicación</label>
      <input id=${id('predicacion')} value=${f.predicacion} maxlength="120" placeholder="Por ejemplo: El poder de la oración" onInput=${campo('predicacion')} /></div>
    <div class="campo"><label for=${id('descripcion')}>Descripción (opcional)</label>
      <textarea id=${id('descripcion')} rows="2" maxlength="200" value=${f.descripcion} onInput=${campo('descripcion')}></textarea></div>
    <button class="boton boton--principal mini" type="submit" disabled=${!cambia || !limpio(f.nombre) || !f.hora}>Guardar cambios</button>
  </form>`;
}
