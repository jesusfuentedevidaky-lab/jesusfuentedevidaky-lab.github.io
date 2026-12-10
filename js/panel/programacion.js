// Programaciones de un ministerio: cultos, ensayos y reuniones, con su equipo por puesto.
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo,
  cuando, fmt, aLocal, deLocal, seCruzan, confirmar , avisar } from './ui.js';
import { sb } from '../conexion.js';
import { nombreDe, personasConHabilidades } from './datos.js';
import { PersonaFila } from './retrato.js';
import { ListaCulto } from './canciones.js';
import { AvisoPersona, textoAsignado, copiarParaGrupo } from './whatsapp.js';

export const TIPOS = { culto: 'Culto', ensayo: 'Ensayo', reunion: 'Reunión', clase: 'Clase', vigilia: 'Vigilia', ayuno: 'Ayuno', salida: 'Salida evangelística', evento: 'Evento', trabajo: 'Jornada de trabajo', otro: 'Otro' };

// Actividades próximas de toda la iglesia y sus puestos (para avisar choques de horario).
export async function cargarAgenda({ desde = new Date(Date.now() - 86400000), hasta = null, ministerioId = null } = {}) {
  let q = sb.from('actividades').select('*').gte('fin', desde.toISOString()).order('inicio').limit(400);
  if (hasta) q = q.lte('inicio', hasta.toISOString());
  if (ministerioId) q = q.eq('ministerio_id', ministerioId);
  const actividades = datosDe(await q);
  const ids = actividades.map((a) => a.id);
  const puestos = ids.length ? datosDe(await sb.from('puestos').select('*').in('actividad_id', ids)) : [];
  return { actividades, puestos };
}

export function Programacion({ d, p, m, textos = {} }) {
  const puedeEditar = p.puede(m.id, 'programacion');
  const [verPasadas, setVerPasadas] = useState(false);
  const desde = verPasadas ? new Date(Date.now() - 90 * 86400000) : new Date(Date.now() - 86400000);
  const agenda = useConsulta(() => cargarAgenda({ desde }), [verPasadas]);
  const [editar, setEditar] = useState(null);   // actividad a editar, o {} para nueva
  const [abierta, setAbierta] = useState(null);

  if (agenda.error) return html`<${ErrorCarga} error=${agenda.error} reintentar=${agenda.recargar} />`;
  if (!agenda.datos) return html`<${Cargando} />`;
  const propias = agenda.datos.actividades.filter((a) => a.ministerio_id === m.id)
    .filter((a) => verPasadas ? new Date(a.fin) < new Date() : new Date(a.fin) >= new Date(Date.now() - 86400000));
  if (verPasadas) propias.reverse();

  return html`<div class="bloque">
    <h2>${textos.titulo || 'Programación'}</h2>
    <div class="barra-herramientas">
      ${puedeEditar && html`<button class="boton boton--principal mini" onClick=${() => setEditar({})}>${textos.nuevo || 'Nueva actividad'}</button>`}
      <label class="interruptor"><input type="checkbox" checked=${verPasadas} onChange=${(e) => setVerPasadas(e.target.checked)} /> Ver pasadas</label>
    </div>
    ${propias.length === 0 && html`<p class="vacio">${verPasadas ? 'No hay actividades pasadas en los últimos 3 meses.' : 'No hay actividades programadas.'}
      ${puedeEditar && !verPasadas ? ` Crea la primera con «${textos.nuevo || 'Nueva actividad'}».` : ''}</p>`}
    <ul class="filas">
      ${propias.map((a) => {
        const del = agenda.datos.puestos.filter((x) => x.actividad_id === a.id);
        return html`<li class="fila fila--actividad" key=${a.id}>
          <button class="fila__abrir" onClick=${() => setAbierta(a)} aria-label=${`Abrir ${a.titulo}`}>
            <span class="fecha-mini"><b>${new Date(a.inicio).getDate()}</b>${fmt.diaCorto.format(new Date(a.inicio)).split(' ')[0]}</span>
            <span class="fila__datos"><span class="fila__nombre">${a.titulo}</span>
              <span class="fila__detalle">${TIPOS[a.tipo]} · ${cuando(a.inicio, a.fin)}${a.lugar ? ` · ${a.lugar}` : ''}</span></span>
            <span class="chip">${del.length} ${del.length === 1 ? 'persona' : 'personas'}</span>
          </button>
        </li>`;
      })}
    </ul>
    ${editar && html`<${FormActividad} d=${d} m=${m} textos=${textos} actividad=${editar} cerrar=${() => setEditar(null)}
      guardado=${async () => { setEditar(null); await agenda.recargar(); }} />`}
    ${abierta && html`<${DetalleActividad} d=${d} p=${p} actividad=${agenda.datos.actividades.find((x) => x.id === abierta.id) || abierta}
      agenda=${agenda.datos} recargar=${agenda.recargar} cerrar=${() => setAbierta(null)}
      editar=${() => { setEditar(abierta); setAbierta(null); }} />`}
  </div>`;
}

function FormActividad({ d, m, textos = {}, actividad, cerrar, guardado }) {
  const tipos = textos.tipos || Object.keys(TIPOS);
  const nueva = !actividad.id;
  const manana = new Date(); manana.setDate(manana.getDate() + 1); manana.setHours(19, 0, 0, 0);
  const [f, setF] = useState({
    tipo: actividad.tipo || tipos[0],
    titulo: actividad.titulo || '',
    inicio: aLocal(actividad.inicio || manana),
    fin: aLocal(actividad.fin || new Date(manana.getTime() + 2 * 3600000)),
    lugar: actividad.lugar || 'Iglesia',
    notas: actividad.notas || '',
    area_id: actividad.area_id || '',
    publica: actividad.publica || false,
  });
  const [repetir, setRepetir] = useState(0);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const areas = d.areas.filter((a) => a.ministerio_id === m.id);

  const guardar = async (e) => {
    e.preventDefault();
    if (new Date(f.fin) <= new Date(f.inicio)) return avisar('La hora de fin tiene que ser después del inicio.');
    const base = {
      ministerio_id: m.id, tipo: f.tipo, titulo: f.titulo.trim() || TIPOS[f.tipo], lugar: f.lugar.trim() || null,
      notas: f.notas.trim() || null, area_id: f.area_id || null, publica: f.publica,
    };
    const inicio = new Date(f.inicio), fin = new Date(f.fin);
    let ok;
    if (nueva) {
      // Repetir semanalmente: crea varias copias, una por semana.
      const filas = Array.from({ length: repetir + 1 }, (_, k) => ({
        ...base, creado_por: d.yo.id,
        inicio: new Date(inicio.getTime() + k * 7 * 86400000).toISOString(),
        fin: new Date(fin.getTime() + k * 7 * 86400000).toISOString(),
      }));
      ok = await ejecutar(() => sb.from('actividades').insert(filas), filas.length > 1 ? `${filas.length} actividades creadas.` : 'Actividad creada.');
    } else {
      ok = await ejecutar(() => sb.from('actividades').update({ ...base, inicio: deLocal(f.inicio), fin: deLocal(f.fin) }).eq('id', actividad.id), 'Cambios guardados.');
    }
    if (ok) guardado();
  };

  return html`<${Modal} titulo=${nueva ? 'Nueva actividad' : 'Editar actividad'} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <div class="fila-campos">
        <${Campo} id="act-tipo" etiqueta="Tipo" ancho="0 1 10rem">
          <select id="act-tipo" value=${f.tipo} onChange=${set('tipo')}>
            ${[...new Set([...tipos, f.tipo])].map((v) => html`<option value=${v}>${TIPOS[v]}</option>`)}
          </select><//>
        <${Campo} id="act-titulo" etiqueta="Título" ancho="1 1 14rem">
          <input id="act-titulo" value=${f.titulo} maxlength="120" placeholder=${TIPOS[f.tipo]} onInput=${set('titulo')} /><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="act-inicio" etiqueta="Empieza"><input id="act-inicio" type="datetime-local" required value=${f.inicio}
          onInput=${(e) => { const ini = e.target.value; const dur = new Date(f.fin) - new Date(f.inicio);
            setF({ ...f, inicio: ini, fin: aLocal(new Date(new Date(ini).getTime() + (dur > 0 ? dur : 7200000))) }); }} /><//>
        <${Campo} id="act-fin" etiqueta="Termina"><input id="act-fin" type="datetime-local" required value=${f.fin} onInput=${set('fin')} /><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="act-lugar" etiqueta="Lugar"><input id="act-lugar" value=${f.lugar} maxlength="120" onInput=${set('lugar')} /><//>
        ${areas.length > 0 && html`<${Campo} id="act-area" etiqueta="Área (opcional)">
          <select id="act-area" value=${f.area_id} onChange=${set('area_id')}>
            <option value="">Todo el ministerio</option>${areas.map((a) => html`<option value=${a.id}>${a.nombre}</option>`)}
          </select><//>`}
      </div>
      <${Campo} id="act-notas" etiqueta="Notas"><textarea id="act-notas" maxlength="2000" rows="3" value=${f.notas} onInput=${set('notas')}></textarea><//>
      ${nueva && html`<${Campo} id="act-rep" etiqueta="Repetir cada semana" ayuda="Crea la misma actividad varias semanas seguidas.">
        <select id="act-rep" value=${repetir} onChange=${(e) => setRepetir(Number(e.target.value))}>
          <option value="0">No repetir</option>
          ${[3, 7, 11, 25].map((n) => html`<option value=${n}>${n + 1} semanas</option>`)}
        </select><//>`}
      <label class="casilla"><input type="checkbox" checked=${f.publica} onChange=${set('publica')} /> Mostrar en la página pública (agenda de la iglesia)</label>
      <div class="acciones-form">
        <button class="boton boton--principal" type="submit">${nueva ? 'Crear' : 'Guardar cambios'}</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cancelar</button>
      </div>
    </form>
  <//>`;
}

export function DetalleActividad({ d, p, actividad: a, agenda, recargar, cerrar, editar }) {
  const puedeEditar = p.puede(a.ministerio_id, 'programacion');
  const ministerio = d.ministerios.find((x) => x.id === a.ministerio_id);
  const puestos = agenda.puestos.filter((x) => x.actividad_id === a.id);
  const borrar = async () => {
    if (!await confirmar(`¿Borrar «${a.titulo}»? También se borrará su equipo y su lista de canciones.`)) return;
    const ok = await ejecutar(() => sb.from('actividades').delete().eq('id', a.id), 'Actividad borrada.', recargar);
    if (ok) cerrar();
  };
  return html`<${Modal} titulo=${a.titulo} cerrar=${cerrar}>
    <p class="detalle-act">${TIPOS[a.tipo]} de ${ministerio?.nombre} · ${cuando(a.inicio, a.fin)}${a.lugar ? ` · ${a.lugar}` : ''}</p>
    ${a.notas && html`<p class="notas">${a.notas}</p>`}
    ${puedeEditar && html`<div class="barra-herramientas">
      ${editar && html`<button class="boton boton--borde-oscuro mini" onClick=${editar}>Editar</button>`}
      <button class="boton boton--peligro mini" onClick=${borrar}>Borrar</button></div>`}
    <h3 class="subtitulo-modal">Equipo</h3>
    <${Puestos} d=${d} a=${a} puestos=${puestos} agenda=${agenda} puedeEditar=${puedeEditar} recargar=${recargar} />
    ${(a.tipo === 'culto' || a.tipo === 'ensayo') && p.veCanciones && html`
      <h3 class="subtitulo-modal">Canciones</h3>
      <${ListaCulto} d=${d} p=${p} actividad=${a} />`}
  <//>`;
}

function Puestos({ d, a, puestos, agenda, puedeEditar, recargar }) {
  const [puesto, setPuesto] = useState('');
  const [habilidad, setHabilidad] = useState('');
  const [persona, setPersona] = useState('');
  const gente = personasConHabilidades(d);
  const ministerio = d.ministerios.find((x) => x.id === a.ministerio_id)?.nombre || '';
  // Avisos automáticos ya enviados (los ve el líder del ministerio).
  const avisos = useConsulta(async () => puedeEditar
    ? datosDe(await sb.from('notificaciones').select('persona_id,tipo,estado').eq('actividad_id', a.id).eq('tipo', 'asignado'))
    : [], [puestos.length]);
  const avisoDe = (pid) => (avisos.datos || []).find((n) => n.persona_id === pid && n.estado === 'enviado');
  const habDelMinisterio = d.habilidades.filter((h) => !h.ministerio_id || h.ministerio_id === a.ministerio_id);
  const candidatos = habilidad ? gente.filter((g) => g.habilidades.some((h) => h.id === habilidad)) : gente;

  // Otras actividades a la misma hora donde ya está esa persona.
  const choquesDe = (pid) => agenda.puestos
    .filter((x) => x.persona_id === pid && x.actividad_id !== a.id)
    .map((x) => agenda.actividades.find((y) => y.id === x.actividad_id))
    .filter((y) => y && seCruzan(y, a));

  const agregar = async (e) => {
    e.preventDefault();
    const nombrePuesto = puesto.trim() || d.habilidades.find((h) => h.id === habilidad)?.nombre;
    if (!persona || !nombrePuesto) return;
    const choques = choquesDe(persona);
    if (choques.length && !await confirmar(`${nombreDe(d, persona)} ya está en «${choques[0].titulo}» a esa hora. ¿Asignarla de todas formas?`)) return;
    const ok = await ejecutar(() => sb.from('puestos').insert({ actividad_id: a.id, puesto: nombrePuesto, persona_id: persona }),
      'Asignado. Avísale con el botón de WhatsApp junto a su nombre.', recargar);
    if (ok) setPersona('');
  };

  const porPuesto = {};
  puestos.forEach((x) => { (porPuesto[x.puesto] ||= []).push(x); });

  return html`
    ${puestos.length === 0 && html`<p class="vacio">Nadie asignado todavía.</p>`}
    <ul class="filas">
      ${Object.entries(porPuesto).map(([nombre, lista]) => html`<li class="fila" key=${nombre}>
        <span class="fila__datos"><span class="fila__nombre">${nombre}</span>
          <span class="fila__detalle">${lista.map((x) => {
            const ch = choquesDe(x.persona_id);
            return html`<span class="persona-puesto"><${PersonaFila} d=${d} id=${x.persona_id} />${ch.length ? html` <span class="chip chip--pendiente" title=${`También en ${ch.map((c) => c.titulo).join(', ')}`}>choque de horario</span>` : ''}
              ${puedeEditar && new Date(a.fin) > new Date() && html` <${AvisoPersona} persona=${d.personas.find((y) => y.id === x.persona_id)}
                texto=${textoAsignado(x.puesto, a, ministerio)} aviso=${avisoDe(x.persona_id)} />`}
              ${puedeEditar && html`<button class="quitar-x" aria-label=${`Quitar a ${nombreDe(d, x.persona_id)}`}
                onClick=${() => ejecutar(() => sb.from('puestos').delete().eq('id', x.id), 'Quitado.', recargar)}>×</button>`}</span>`;
          })}</span></span>
      </li>`)}
    </ul>
    ${puedeEditar && puestos.length > 0 && html`<p class="acciones-equipo">
      <button class="boton boton--borde-oscuro mini" onClick=${() => copiarParaGrupo(a, ministerio, porPuesto, (id) => nombreDe(d, id))}>Copiar equipo para el grupo de WhatsApp</button></p>`}
    ${puedeEditar && html`<form class="agregar" onSubmit=${agregar}>
      <div class="campo"><label for="pu-hab">Puesto</label>
        <select id="pu-hab" value=${habilidad} onChange=${(e) => { setHabilidad(e.target.value); setPersona(''); }}>
          <option value="">Otro (escribir)…</option>
          ${habDelMinisterio.map((h) => html`<option value=${h.id}>${h.nombre}</option>`)}
        </select></div>
      ${!habilidad && html`<div class="campo"><label for="pu-nombre">Nombre del puesto</label>
        <input id="pu-nombre" value=${puesto} maxlength="60" placeholder="Ej.: Audio" onInput=${(e) => setPuesto(e.target.value)} /></div>`}
      <div class="campo"><label for="pu-persona">Persona ${habilidad ? `(saben ${d.habilidades.find((h) => h.id === habilidad)?.nombre.toLowerCase()})` : ''}</label>
        <select id="pu-persona" value=${persona} onChange=${(e) => setPersona(e.target.value)}>
          <option value="">Elegir…</option>
          ${candidatos.map((g) => {
            const ch = choquesDe(g.id).length > 0;
            const conf = habilidad && g.habilidades.find((h) => h.id === habilidad)?.confirmada;
            return html`<option value=${g.id}>${g.nombre}${habilidad && !conf ? ' (sin confirmar)' : ''}${ch ? ' ⚠ ocupado' : ''}</option>`;
          })}
        </select></div>
      <button class="boton boton--principal mini" type="submit" disabled=${!persona || (!puesto.trim() && !habilidad)}>Asignar</button>
    </form>
    ${habilidad && candidatos.length === 0 && html`<p class="ayuda">Nadie tiene esta habilidad todavía. Cada persona la marca en «Mi perfil» y su líder la confirma.</p>`}`}`;
}
