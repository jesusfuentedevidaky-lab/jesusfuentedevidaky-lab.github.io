// Inicio del panel: versículo del día, mis próximos turnos, avisos y lo que viene en mis ministerios.
import { html, useConsulta, datosDe, Cargando, ErrorCarga, fmt, cuando } from './ui.js';
import { sb } from '../conexion.js';
import { primerNombre } from './datos.js';
import { ListaAvisos } from './avisos.js';
import { TIPOS } from './programacion.js';
import { QuieroServir } from './servir.js';
import { Invitar } from './invitar.js';
import { VincularVisita } from './vincular.js';

const VERSICULOS = [
  ['Porque yo sé los pensamientos que tengo acerca de vosotros, dice Jehová, pensamientos de paz, y no de mal, para daros el fin que esperáis.', 'Jeremías 29:11'],
  ['Jesús le dijo: Yo soy el camino, y la verdad, y la vida; nadie viene al Padre, sino por mí.', 'Juan 14:6'],
  ['El que bebiere del agua que yo le daré, no tendrá sed jamás; sino que el agua que yo le daré será en él una fuente de agua que salte para vida eterna.', 'Juan 4:14'],
  ['Todo lo puedo en Cristo que me fortalece.', 'Filipenses 4:13'],
  ['Mas buscad primeramente el reino de Dios y su justicia, y todas estas cosas os serán añadidas.', 'Mateo 6:33'],
  ['Jehová es mi pastor; nada me faltará.', 'Salmo 23:1'],
  ['Venid a mí todos los que estáis trabajados y cargados, y yo os haré descansar.', 'Mateo 11:28'],
  ['Y sabemos que a los que aman a Dios, todas las cosas les ayudan a bien.', 'Romanos 8:28'],
  ['Fíate de Jehová de todo tu corazón, y no te apoyes en tu propia prudencia.', 'Proverbios 3:5'],
  ['Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.', 'Juan 3:16'],
  ['El ladrón no viene sino para hurtar y matar y destruir; yo he venido para que tengan vida, y para que la tengan en abundancia.', 'Juan 10:10'],
  ['Servid a Jehová con alegría; venid ante su presencia con regocijo.', 'Salmo 100:2'],
  ['¡Mirad cuán bueno y cuán delicioso es habitar los hermanos juntos en armonía!', 'Salmo 133:1'],
  ['Así alumbre vuestra luz delante de los hombres, para que vean vuestras buenas obras, y glorifiquen a vuestro Padre que está en los cielos.', 'Mateo 5:16'],
];

export function Inicio({ d, p, ir }) {
  const misMin = [...new Set(p.misInt.map((i) => i.ministerio_id))];
  const c = useConsulta(async () => {
    const ahora = new Date(Date.now() - 3 * 3600000).toISOString();
    const [puestos, acts, avisos] = await Promise.all([
      sb.from('puestos').select('id,puesto,actividad:actividades!inner(id,titulo,inicio,fin,lugar,ministerio_id,tipo)').eq('persona_id', d.yo.id)
        .gte('actividad.fin', ahora).order('actividad(inicio)').limit(20),
      sb.from('actividades').select('*').gte('fin', ahora).order('inicio').limit(60),
      sb.from('avisos').select('*').order('creado_en', { ascending: false }).limit(8),
    ]);
    return { puestos: datosDe(puestos), acts: datosDe(acts), avisos: datosDe(avisos) };
  }, []);

  const dia = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
  const [texto, cita] = VERSICULOS[dia % VERSICULOS.length];
  const hora = new Date().getHours();
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  const lugares = p.misInt.map((i) => {
    const m = d.ministerios.find((x) => x.id === i.ministerio_id);
    const a = d.areas.find((x) => x.id === i.area_id);
    return { ...i, m, texto: a ? `${m?.nombre} · ${a.nombre}` : m?.nombre };
  });

  return html`<section class="vista contenedor">
    <${VincularVisita} />
    <header class="saludo">
      <p class="saludo__hola">${saludo}, ${primerNombre(d, d.yo.id)}</p>
      <figure class="versiculo"><blockquote>${texto}</blockquote><figcaption>${cita}</figcaption></figure>
    </header>
    ${c.error && html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`}
    ${d.yo.avisos_whatsapp === false && html`<p class="aviso-suave aviso-suave--fila">
      <span>¿Quieres que te avisemos por WhatsApp cuando te asignen a un ensayo, culto o turno?</span>
      <a class="boton boton--principal mini" href="#perfil">Activar avisos</a></p>`}
    <div class="rejilla rejilla--dos">
      <div class="bloque">
        <h2>Mis próximos turnos</h2>
        ${!c.datos ? html`<${Cargando} />` : c.datos.puestos.length === 0
          ? html`<p class="vacio">No tienes turnos asignados próximamente. Cuando tu líder te asigne en un culto o ensayo, aparecerá aquí.</p>`
          : html`<ul class="filas">${c.datos.puestos.map((x) => html`<li class="fila" key=${x.id}>
              <span class="fecha-mini"><b>${new Date(x.actividad.inicio).getDate()}</b>${fmt.diaCorto.format(new Date(x.actividad.inicio)).split(' ')[0]}</span>
              <span class="fila__datos"><span class="fila__nombre">${x.puesto} · ${x.actividad.titulo}</span>
                <span class="fila__detalle">${cuando(x.actividad.inicio, x.actividad.fin)}${x.actividad.lugar ? ` · ${x.actividad.lugar}` : ''}</span></span>
            </li>`)}</ul>`}
      </div>
      <div class="bloque">
        <h2>Avisos</h2>
        ${!c.datos ? html`<${Cargando} />` : html`<${ListaAvisos} d=${d} p=${p} avisos=${c.datos.avisos} conMinisterio=${true} />`}
      </div>
    </div>
    <div class="rejilla rejilla--dos">
      <div class="bloque">
        <h2>Lo que viene en mis ministerios</h2>
        ${!c.datos ? html`<${Cargando} />` : (() => {
          const mias = c.datos.acts.filter((a) => misMin.includes(a.ministerio_id)).slice(0, 8);
          return mias.length === 0 ? html`<p class="vacio">No hay actividades programadas en tus ministerios.</p>`
            : html`<ul class="filas">${mias.map((a) => html`<li class="fila" key=${a.id}>
                <span class="fecha-mini"><b>${new Date(a.inicio).getDate()}</b>${fmt.diaCorto.format(new Date(a.inicio)).split(' ')[0]}</span>
                <span class="fila__datos"><span class="fila__nombre">${a.titulo}</span>
                  <span class="fila__detalle">${TIPOS[a.tipo]} · ${d.ministerios.find((m) => m.id === a.ministerio_id)?.nombre} · ${cuando(a.inicio, a.fin)}</span></span></li>`)}</ul>`;
        })()}
        <button class="enlace" onClick=${() => ir('calendario')}>Ver el calendario de toda la iglesia</button>
      </div>
      <div class="bloque">
        <h2>Dónde sirvo</h2>
        ${lugares.length === 0
          ? html`<p class="vacio">Todavía no tienes un ministerio asignado. Habla con un líder o el pastor: ¡hay un lugar para ti!</p>`
          : html`<ul class="filas">${lugares.map((i) => html`<li class="fila" key=${i.id}>
              <button class="fila__abrir" onClick=${() => ir(`m:${i.m.clave}`)}>
                <span class="fila__datos fila__nombre">${i.texto}</span>
                <span class=${`chip ${i.rol === 'lider' ? 'chip--lider' : ''}`}>${i.rol === 'lider' ? 'Líder' : 'Servidor'}</span></button></li>`)}</ul>`}
        <${QuieroServir} d=${d} ir=${ir} />
      </div>
    </div>
    <${Invitar} />
  </section>`;
}
