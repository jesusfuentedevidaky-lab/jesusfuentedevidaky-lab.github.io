// Permisos de las áreas: el líder del ministerio decide qué puede hacer cada líder de área.
// Los integrantes ven, pero no modifican; los líderes de área, solo lo que aquí se marque.
// La base de datos aplica lo mismo (tabla area_permisos y función puede()).
import { html, ejecutar } from './ui.js';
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
    <h2>Permisos de las áreas</h2>
    <p class="ayuda">El líder del ministerio lo gestiona todo. Los integrantes pueden ver, pero no cambiar nada. Cada <b>líder de área</b>
      solo puede hacer lo que marques aquí para su área.</p>
    ${areas.length === 0 ? html`<p class="vacio">Este ministerio todavía no tiene áreas. Créalas en la pestaña Equipo y nombra a su líder.</p>`
    : areas.map((a) => {
      const nombres = lideres(a.id);
      return html`<section class="permisos-area" key=${a.id}>
        <h3>${a.nombre}</h3>
        <p class="fila__detalle">${nombres.length ? `Líder: ${nombres.join(', ')}` : 'Todavía no tiene líder de área.'}</p>
        <ul class="permisos-lista">${lista.map((x) => html`<li key=${x.id}>
          <label class="interruptor"><input type="checkbox" checked=${tiene(a.id, x.id)} disabled=${!edita}
            onChange=${(e) => cambiar(a, x.id, e.target.checked)} /> ${x.texto}</label>
          <span class="ayuda">${x.ayuda}</span></li>`)}</ul>
      </section>`;
    })}
  </div>`;
}
