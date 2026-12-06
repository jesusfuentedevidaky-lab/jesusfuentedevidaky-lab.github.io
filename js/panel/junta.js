// Junta: conversación privada (pastores, miembros que añaden la administración o los pastores, y la administración).
import { html, useState, useConsulta, datosDe, Cargando, ErrorCarga } from './ui.js';
import { sb } from '../conexion.js';
import { Conversacion, NuevaVotacion } from './chat.js';
import { PersonaFila } from './retrato.js';
import { rangosDe } from './datos.js';
import { MiembrosJunta } from './admin.js';

export function Junta({ d, p }) {
  const [abierta, setAbierta] = useState(false);
  const [editar, setEditar] = useState(false);
  const gestiona = p.admin || p.pastor || p.pastora;
  const { datos, error, cargando, recargar } = useConsulta(async () =>
    datosDe(await sb.from('canal_miembros').select('persona_id').eq('canal_id', d.junta.id)), [d.junta.id]);
  const pastores = d.personas.filter((x) => rangosDe(d, x.id).some((r) => r === 'pastor' || r === 'pastora'));
  const ids = new Set(pastores.map((x) => x.id));
  const otros = (datos || []).map((x) => x.persona_id).filter((id) => !ids.has(id));
  return html`<section class="vista contenedor">
    <h1>Junta</h1>
    <p class="ayuda">Conversación privada de la junta.</p>
    <div class="rejilla rejilla--dos">
      <div>
        <p><button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setAbierta(!abierta)}>Nueva votación</button></p>
        ${abierta && html`<${NuevaVotacion} alCrear=${() => setAbierta(false)} />`}
        <${Conversacion} d=${d} p=${p} canal=${{ id: d.junta.id, tipo: 'junta' }} titulo="Junta" avanzado />
      </div>
      <aside class="bloque">
        <h2>Miembros</h2>
        ${cargando ? html`<${Cargando} />` : error ? html`<${ErrorCarga} error=${error} reintentar=${recargar} />` : html`<ul class="filas">
          ${pastores.map((x) => html`<li class="fila" key=${x.id}><${PersonaFila} d=${d} id=${x.id} />
            <small>${rangosDe(d, x.id).includes('pastora') ? 'Pastora' : 'Pastor'} · siempre</small></li>`)}
          ${otros.map((id) => html`<li class="fila" key=${id}><${PersonaFila} d=${d} id=${id} /></li>`)}</ul>`}
        ${gestiona && html`<p><button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setEditar(!editar)}>${editar ? 'Cerrar' : 'Editar miembros'}</button></p>`}
        ${gestiona && editar && html`<${MiembrosJunta} d=${d} alGuardar=${() => { setEditar(false); recargar(); }} />`}
      </aside>
    </div>
  </section>`;
}
