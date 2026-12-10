// Ajustes del ministerio: el líder del ministerio nombra el cargo de quien dirige cada área
// (p. ej. «Director» en Transmisión) y decide qué puede hacer.
// Los integrantes ven, pero no modifican; los líderes de área, solo lo que aquí se marque.
// La base de datos aplica lo mismo (tabla area_permisos y función puede()).
import { html, useState, ejecutar } from './ui.js';
import { sb } from '../conexion.js';
import { nombreDe } from './datos.js';

const PERMISOS = [
  { id: 'programacion', texto: 'Programación', ayuda: 'Crear y cambiar actividades, puestos y las canciones de cada culto.', si: (ids) => ids.includes('programacion') },
  { id: 'equipo', texto: 'Equipo de su área', ayuda: 'Agregar o quitar servidores de su área y confirmar habilidades.', si: () => true },
  { id: 'canciones', texto: 'Repertorio de canciones', ayuda: 'Agregar y editar canciones y letras.', si: (ids, m) => ['alabanza', 'audiovisuales'].includes(m.clave) },
  { id: 'recursos', texto: 'Recursos', ayuda: 'Subir, editar y borrar recursos.', si: (ids) => ids.includes('recursos') },
  { id: 'seguimiento', texto: 'Seguimiento de personas', ayuda: 'Agregar personas, editarlas y anotar contactos.', si: (ids) => ids.includes('seguimiento') },
  { id: 'asistencia', texto: 'Asistencia', ayuda: 'Registrar y corregir la asistencia.', si: (ids) => ids.includes('asistencia') },
  { id: 'inventario', texto: 'Inventario', ayuda: 'Registrar artículos, moverlos y darlos de baja.', si: (ids) => ids.includes('inventario') },
  { id: 'avisos', texto: 'Avisos', ayuda: 'Publicar avisos del ministerio.', si: (ids) => ids.includes('avisos') },
  { id: 'chat', texto: 'Grupos de chat', ayuda: 'Crear grupos, elegir quién está y moderar mensajes.', si: (ids) => ids.includes('chat') },
  { id: 'tesoreria', texto: 'Registrar dinero', ayuda: 'Anotar entradas, salidas, depósitos y cuadres (borrar sigue siendo del líder).', si: (ids, m) => m.clave === 'tesoreria' },
  { id: 'registro', texto: 'Registro de miembros', ayuda: 'Ver y editar el registro de miembros y sus cifras.', si: (ids, m) => ['estadistica', 'damas'].includes(m.clave) },
];

export function Permisos({ d, p, m, recargar, ids = [] }) {
  const edita = p.admin || p.lideraMinisterio(m.id);
  const areas = d.areas.filter((a) => a.ministerio_id === m.id);
  const lista = PERMISOS.filter((x) => x.si(ids, m));
  const tiene = (a, permiso) => (d.areaPermisos || []).some((x) => x.area_id === a && x.permiso === permiso);
  const lideres = (a) => d.integrantes.filter((i) => i.area_id === a && i.rol === 'lider').map((i) => nombreDe(d, i.persona_id));
  const cambiar = (a, permiso, dar) => ejecutar(() => dar
    ? sb.from('area_permisos').insert({ area_id: a.id, permiso, concedido_por: d.yo.id })
    : sb.from('area_permisos').delete().match({ area_id: a.id, permiso }),
  dar ? `Permiso dado a ${a.nombre}.` : `Permiso quitado a ${a.nombre}.`, recargar);

  return html`<div class="bloque">
    <h2>Cargos y permisos de las áreas</h2>
    <p class="ayuda">Ponle nombre al cargo de quien dirige cada área (por ejemplo «Director», «Coordinador» o «Encargado»); si lo dejas vacío se llama «Líder». El líder del ministerio lo ve y gestiona todo. Cada área <b>solo ve las herramientas que marques aquí</b>: quien la dirige puede usarlas y modificarlas; sus integrantes solo verlas. Lo que no marques, no le aparece.</p>
    ${areas.length === 0 ? html`<p class="vacio">Este ministerio todavía no tiene áreas. Créalas en la pestaña Equipo y nombra a su líder.</p>`
    : areas.map((a) => {
      const nombres = lideres(a.id);
      return html`<section class="permisos-area" key=${a.id}>
        <h3>${a.nombre}</h3>
        <${NombreCargo} a=${a} edita=${edita} recargar=${recargar} />
        <p class="fila__detalle">${nombres.length ? `${a.cargo || 'Líder'}: ${nombres.join(', ')}` : `Todavía nadie tiene este cargo. Asígnalo en la pestaña Equipo.`}</p>
        <ul class="permisos-lista">${lista.map((x) => html`<li key=${x.id}>
          <label class="interruptor"><input type="checkbox" checked=${tiene(a.id, x.id)} disabled=${!edita}
            onChange=${(e) => cambiar(a, x.id, e.target.checked)} /> ${x.texto}</label>
          <span class="ayuda">${x.ayuda}</span></li>`)}</ul>
      </section>`;
    })}
  </div>`;
}

function NombreCargo({ a, edita, recargar }) {
  const [valor, setValor] = useState(a.cargo || '');
  const limpio = valor.trim().replace(/\s+/g, ' ');
  const cambia = limpio !== (a.cargo || '');
  const guardar = (e) => {
    e.preventDefault();
    if (!cambia) return;
    ejecutar(() => sb.from('areas').update({ cargo: limpio || null }).eq('id', a.id),
      limpio ? `Cargo de ${a.nombre}: «${limpio}».` : `${a.nombre} vuelve a usar «Líder».`, recargar);
  };
  if (!edita) return html`<p class="fila__detalle">Cargo: <b>${a.cargo || 'Líder'}</b></p>`;
  return html`<form class="agregar agregar--sin-borde" onSubmit=${guardar}>
    <div class="campo"><label for=${`cargo-${a.id}`}>Nombre del cargo</label>
      <input id=${`cargo-${a.id}`} value=${valor} maxlength="40" placeholder="Líder"
        onInput=${(e) => setValor(e.target.value)} /></div>
    <button class="boton boton--principal mini" type="submit" disabled=${!cambia}>Guardar</button>
  </form>`;
}
