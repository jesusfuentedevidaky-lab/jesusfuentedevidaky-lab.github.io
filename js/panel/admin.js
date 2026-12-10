// Administración: aprobar cuentas, cargos generales (pastor, administrador), líderes de ministerio,
// datos de cada ministerio y catálogo de habilidades.
import { Papelera } from './seguridad.js';
import { BandejaPedidos, usePedidosNuevos } from './pedidos.js';
import { html, useState, ejecutar, Subpestanas, Campo, confirmar, useConsulta, datosDe, Cargando, ErrorCarga, toast, avisar, Modal, Selector } from './ui.js';
import { telefonoWa } from './whatsapp.js';
import { sb, mensajeError } from '../conexion.js';
import { SUPABASE_URL, SUPABASE_CLAVE_PUBLICA } from '../config.js';
import { nombreDe, rangosDe, cargoDeArea } from './datos.js';
import { Retrato, NombrePersona, PersonaFila } from './retrato.js';

export function Administracion({ d, p, recargar, sub }) {
  const pendientes = d.personas.filter((x) => x.estado === 'pendiente');
  const pedidos = usePedidosNuevos(true);
  const [vista, setVista] = useState(sub || (pendientes.length ? 'cuentas' : 'personas'));
  return html`<section class="vista contenedor">
    <h1>Administración</h1>
    <${Subpestanas} actual=${vista} cambiar=${setVista} pestanas=${[
      { id: 'cuentas', texto: 'Cuentas por aprobar', contador: pendientes.length },
      { id: 'pedidos', texto: 'Pedidos de los ministerios', contador: pedidos },
      { id: 'personas', texto: 'Personas y cargos' },
      { id: 'lideres', texto: 'Líderes de ministerio' },
      ...(d.junta ? [{ id: 'junta', texto: 'Junta' }] : []),
      { id: 'ministerios', texto: 'Ministerios' },
      { id: 'habilidades', texto: 'Habilidades' },
      { id: 'whatsapp', texto: 'Avisos por WhatsApp' },
      { id: 'papelera', texto: 'Papelera' },
    ]} />
    ${vista === 'pedidos' && html`<${BandejaPedidos} d=${d} />`}
    ${vista === 'papelera' && html`<${Papelera} d=${d} />`}
    ${vista === 'whatsapp' && html`<${AvisosWhatsapp} d=${d} />`}
    ${vista === 'cuentas' && html`<${Cuentas} d=${d} pendientes=${pendientes} recargar=${recargar} />`}
    ${vista === 'personas' && html`<${Personas} d=${d} recargar=${recargar} />`}
    ${vista === 'lideres' && html`<div class="bloque"><h2>Líderes de ministerio</h2>
      <p class="ayuda">El líder de cada ministerio crea sus áreas, nombra líderes de área y agrega servidores.</p>
      <ul class="filas">${d.ministerios.map((m) => html`<${LideresMinisterio} key=${m.id} d=${d} m=${m} recargar=${recargar} />`)}</ul></div>`}
    ${vista === 'junta' && d.junta && html`<${MiembrosJunta} d=${d} />`}
    ${vista === 'ministerios' && html`<${Ministerios} d=${d} recargar=${recargar} />`}
    ${vista === 'habilidades' && html`<${Habilidades} d=${d} recargar=${recargar} />`}
  </section>`;
}

// Eliminar una cuenta para siempre: primero su foto (archivo privado), luego la cuenta en la base.
async function eliminarCuenta(x, recargar) {
  if (!await confirmar(`¿Eliminar para siempre la cuenta de ${x.nombre}? Se borran su acceso, sus datos, mensajes y lugares donde sirve. Sus ofrendas quedan registradas con su nombre. No se puede deshacer.`, { si: 'Sí, eliminar la cuenta' })) return;
  const { data: fotos } = await sb.storage.from('perfiles').list(x.id);
  if (fotos?.length) await sb.storage.from('perfiles').remove(fotos.map((f) => `${x.id}/${f.name}`));
  await ejecutar(() => sb.rpc('eliminar_cuenta', { persona: x.id }), 'Cuenta eliminada.', recargar);
}

function Cuentas({ d, pendientes, recargar }) {
  const revisar = (id, estado) => ejecutar(() => sb.rpc('revisar_persona', { p_persona: id, p_estado: estado }),
    estado === 'aprobado' ? 'Cuenta aprobada.' : 'Cuenta rechazada.', recargar);
  const rechazados = d.personas.filter((x) => x.estado === 'rechazado');
  return html`<div class="bloque">
    <h2>Cuentas por aprobar</h2>
    <p class="ayuda">Aprueba solo a personas que conoces de la iglesia. Después, nómbralas en un ministerio.</p>
    ${pendientes.length === 0 ? html`<p class="vacio">No hay cuentas esperando.</p>` : html`<ul class="filas">
      ${pendientes.map((x) => html`<li class="fila" key=${x.id}>
        <${Retrato} d=${d} id=${x.id} tam="m" ampliar />
        <span class="fila__datos"><span class="fila__nombre"><${NombrePersona} d=${d} id=${x.id} /></span>
          <span class="fila__detalle">${x.correo} · se registró el ${new Date(x.creado_en).toLocaleDateString('es')}</span>
          ${(x.telefono || x.direccion) && html`<span class="fila__detalle">${[x.telefono, x.direccion].filter(Boolean).join(' · ')}</span>`}
          ${!x.foto_url && !x.telefono && html`<span class="fila__detalle">Todavía no puso foto ni teléfono.</span>`}</span>
        <span class="fila__acciones">
          <button class="boton boton--principal mini" onClick=${() => revisar(x.id, 'aprobado')}>Aprobar</button>
          <button class="boton boton--peligro mini" onClick=${async () => await confirmar(`¿Rechazar la cuenta de ${x.nombre}?`) && revisar(x.id, 'rechazado')}>Rechazar</button>
          <button class="enlace" onClick=${() => eliminarCuenta(x, recargar)}>Eliminar</button>
        </span></li>`)}</ul>`}
    ${rechazados.length > 0 && html`<h3 class="subtitulo-modal">Rechazadas</h3><ul class="filas">${rechazados.map((x) => html`<li class="fila" key=${x.id}>
      <span class="fila__datos"><span class="fila__nombre"><${PersonaFila} d=${d} id=${x.id} /></span><span class="fila__detalle">${x.correo}</span></span>
      <span class="fila__acciones"><button class="boton boton--borde-oscuro mini" onClick=${() => revisar(x.id, 'aprobado')}>Aprobar</button>
        <button class="boton boton--peligro mini" onClick=${() => eliminarCuenta(x, recargar)}>Eliminar cuenta</button></span></li>`)}</ul>`}
  </div>`;
}

// «DIRECTOR» → «Director» (solo para mostrar; lo guardado no cambia).
const suave = (t = '') => (t && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t);

// Enviar a una persona a un ministerio (y opcionalmente sacarla de los demás).
export function Reasignar({ d, persona, cerrar, recargar }) {
  const ministerios = d.ministerios.filter((m) => m.activo !== false).slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const [min, setMin] = useState('');
  const [area, setArea] = useState('');
  const [rol, setRol] = useState('servidor');
  const [mover, setMover] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const actuales = d.integrantes.filter((i) => i.persona_id === persona.id);
  const areas = d.areas.filter((a) => a.ministerio_id === min).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const nombreMin = (id) => d.ministerios.find((m) => m.id === id)?.nombre || '';
  const donde = (i) => `${nombreMin(i.ministerio_id)}${i.area_id ? ` · ${d.areas.find((a) => a.id === i.area_id)?.nombre || ''}` : ''}${i.rol !== 'lider' ? '' : i.area_id ? ` (líder de área${d.areas.find((x) => x.id === i.area_id)?.cargo ? `: ${suave(cargoDeArea(d, i.area_id))}` : ''})` : ' (líder)'}`;
  const otros = actuales.filter((i) => i.ministerio_id !== min);

  const guardar = async (e) => {
    e.preventDefault();
    if (!min) { toast('Elige el ministerio.', false); return; }
    if (mover && otros.length && !(await confirmar(`¿Quitar a ${persona.nombre} de ${otros.map(donde).join(', ')}?`, { si: 'Sí, moverla' }))) return;
    setGuardando(true);
    try {
      const igual = actuales.find((i) => i.ministerio_id === min && (i.area_id || '') === area);
      if (igual) {
        if (igual.rol !== rol) { const { error } = await sb.from('integrantes').update({ rol }).eq('id', igual.id); if (error) throw error; }
      } else {
        const { error } = await sb.from('integrantes').insert({ persona_id: persona.id, ministerio_id: min, area_id: area || null, rol });
        if (error) throw error;
      }
      if (mover && otros.length) {
        const { error } = await sb.from('integrantes').delete().in('id', otros.map((i) => i.id));
        if (error) throw error;
      }
      toast(igual && igual.rol === rol && !(mover && otros.length) ? `${persona.nombre} ya forma parte de ${nombreMin(min)}.` : `${persona.nombre} ahora forma parte de ${nombreMin(min)}.`);
      cerrar(); recargar();
    } catch (err) { toast(mensajeError(err), false); }
    setGuardando(false);
  };

  return html`<${Modal} titulo=${`Reasignar a ${persona.nombre}`} cerrar=${cerrar}>
    <form class="formulario reasignar" onSubmit=${guardar}>
      <p class="reasignar__ahora"><b>Ahora sirve en:</b> ${actuales.length ? actuales.map(donde).join(' · ') : 'ningún ministerio'}</p>
      <${Campo} id="ra-min" etiqueta="Enviar al ministerio"><${Selector} id="ra-min" valor=${min} requerido
        cambiar=${(v) => { setMin(v); setArea(''); }} opciones=${ministerios.map((m) => ({ valor: m.id, texto: m.nombre }))} /><//>
      ${areas.length > 0 && html`<${Campo} id="ra-area" etiqueta="Área"><${Selector} id="ra-area" valor=${area} vacio="Todo el ministerio (sin área)"
        cambiar=${setArea} opciones=${areas.map((a) => ({ valor: a.id, texto: a.nombre }))} /><//>`}
      <${Campo} id="ra-rol" etiqueta="Papel"><${Selector} id="ra-rol" valor=${rol} vacio=${null} cambiar=${setRol}
        opciones=${[{ valor: 'servidor', texto: 'Servidor' }, { valor: 'lider', texto: area ? cargoDeArea(d, area) : 'Líder del ministerio' }]} /><//>
      ${actuales.length > 0 && html`<label class="casilla"><input type="checkbox" checked=${mover} onChange=${(e) => setMover(e.target.checked)} />
        Quitarla de sus otros ministerios (moverla en vez de añadirla)</label>`}
      <button class="boton boton--principal" type="submit" disabled=${guardando || !min}>${guardando ? 'Guardando…' : mover ? 'Mover al ministerio' : 'Añadir al ministerio'}</button>
    </form>
  <//>`;
}

function Personas({ d, recargar }) {
  const [buscar, setBuscar] = useState('');
  const [reasignar, setReasignar] = useState(null);
  const [clavePara, setClavePara] = useState(null);
  const tiene = (id, cargo) => d.cargos.some((c) => c.persona_id === id && c.cargo === cargo);
  const cambiarCargo = (id, cargo, dar) => ejecutar(() => dar
    ? sb.from('cargos_generales').insert({ persona_id: id, cargo, asignado_por: d.yo.id })
    : sb.from('cargos_generales').delete().match({ persona_id: id, cargo }), dar ? 'Cargo asignado.' : 'Cargo quitado.', recargar);
  const esLider = (id) => d.integrantes.some((i) => i.persona_id === id && i.rol === 'lider');
  const q = buscar.trim().toLowerCase();
  const lista = d.personas.filter((x) => x.estado === 'aprobado' && (!q || x.nombre.toLowerCase().includes(q) || (x.correo || '').toLowerCase().includes(q)));
  const dondeSirve = (id) => d.integrantes.filter((i) => i.persona_id === id).map((i) => {
    const m = d.ministerios.find((x) => x.id === i.ministerio_id)?.nombre;
    const a = d.areas.find((x) => x.id === i.area_id)?.nombre;
    const cargo = d.areas.find((x) => x.id === i.area_id)?.cargo;
    return `${m}${a ? ` · ${a}` : ''}${i.rol !== 'lider' ? '' : a ? ` (líder de área${cargo ? `: ${suave(cargo)}` : ''})` : ' (líder)'}`;
  });
  const exportar = () => {
    const filas = [['Nombre', 'Correo', 'Teléfono', 'Cargos', 'Ministerios'],
      ...lista.map((x) => [x.nombre, x.correo, x.telefono || '', ['pastor', 'pastora', 'admin'].filter((c) => tiene(x.id, c)).join(' '), dondeSirve(x.id).join('; ')])];
    const csv = '﻿' + filas.map((f) => f.map((v) => `"${String(v ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: 'miembros-fuente-de-vida.csv' });
    a.click(); URL.revokeObjectURL(a.href);
  };
  return html`<div class="bloque">
    <h2>Personas <span class="contador">${lista.length}</span></h2>
    <div class="barra-herramientas">
      <input class="buscador" type="search" placeholder="Buscar por nombre o correo" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar persona" />
      <button class="boton boton--borde-oscuro mini" onClick=${exportar}>Descargar lista (Excel)</button>
    </div>
    <ul class="filas">${lista.map((x) => html`<li class="fila" key=${x.id}>
      <span class="fila__datos"><span class="fila__nombre"><${PersonaFila} d=${d} id=${x.id} />
        <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setReasignar(x)}>Reasignar</button>
        ${tiene(d.yo.id, 'admin') && x.id !== d.yo.id && !tiene(x.id, 'admin') && html`<button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setClavePara(x)}>Contraseña</button>`}</span>
        <span class="fila__detalle">${[x.correo, x.telefono].filter(Boolean).join(' · ') || 'Sin correo ni teléfono'}</span>
        <span class="fila__detalle">${dondeSirve(x.id).join(' · ') || 'Sin ministerio'}</span></span>
      <span class="fila__acciones">
        <label class="interruptor"><input type="checkbox" checked=${tiene(x.id, 'pastor')} onChange=${(e) => cambiarCargo(x.id, 'pastor', e.target.checked)} /> Pastor</label>
        <label class="interruptor"><input type="checkbox" checked=${tiene(x.id, 'pastora')} onChange=${(e) => cambiarCargo(x.id, 'pastora', e.target.checked)} /> Pastora</label>
        <label class="interruptor"><input type="checkbox" checked=${tiene(x.id, 'admin')} disabled=${x.id === d.yo.id}
          onChange=${async (e) => { const marcar = e.target.checked; e.target.checked = !marcar; if (!marcar || await confirmar(`¿Dar a ${x.nombre} control total del sistema?`, { si: 'Sí, hacerlo administrador' })) cambiarCargo(x.id, 'admin', marcar); }} /> Administrador</label>
        ${esLider(x.id) && html`<label class="interruptor"><input type="checkbox" checked=${tiene(x.id, 'anciano')} onChange=${(e) => cambiarCargo(x.id, 'anciano', e.target.checked)} /> Anciano</label>`}
        <label class="interruptor"><input type="checkbox" checked=${tiene(x.id, 'predicador')} onChange=${(e) => cambiarCargo(x.id, 'predicador', e.target.checked)} /> Predicador</label>
        ${x.id !== d.yo.id && !tiene(x.id, 'admin') && html`<button class="enlace enlace--peligro" type="button" onClick=${() => eliminarCuenta(x, recargar)}>Eliminar cuenta</button>`}
      </span></li>`)}</ul>
    ${reasignar && html`<${Reasignar} d=${d} persona=${reasignar} cerrar=${() => setReasignar(null)} recargar=${recargar} />`}
    ${clavePara && html`<${NuevaClave} persona=${clavePara} cerrar=${() => setClavePara(null)} />`}
  </div>`;
}

export function MiembrosJunta({ d, alGuardar }) {
  const { datos, error, cargando, recargar } = useConsulta(async () =>
    datosDe(await sb.from('canal_miembros').select('persona_id').eq('canal_id', d.junta.id)), [d.junta.id]);
  const [marcados, setMarcados] = useState(null);
  const esPastor = (id) => rangosDe(d, id).some((r) => r === 'pastor' || r === 'pastora');
  if (cargando) return html`<${Cargando} />`;
  if (error) return html`<${ErrorCarga} error=${error} reintentar=${recargar} />`;
  const actuales = new Set(datos.map((x) => x.persona_id));
  const sel = marcados || actuales;
  const lideres = new Set(d.integrantes.filter((i) => i.rol === 'lider').map((i) => i.persona_id));
  const candidatos = d.personas.filter((x) => x.estado === 'aprobado' && !esPastor(x.id) && (lideres.has(x.id) || actuales.has(x.id)));
  const ministerios = (id) => [...new Set(d.integrantes.filter((i) => i.persona_id === id).map((i) => d.ministerios.find((m) => m.id === i.ministerio_id)?.nombre).filter(Boolean))].join(' · ');
  const alternar = (id) => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setMarcados(n); };
  const guardar = async () => {
    const altas = [...sel].filter((id) => !actuales.has(id)), bajas = [...actuales].filter((id) => !sel.has(id));
    try {
      if (altas.length) datosDe(await sb.from('canal_miembros').insert(altas.map((persona_id) => ({ canal_id: d.junta.id, persona_id }))));
      if (bajas.length) datosDe(await sb.from('canal_miembros').delete().eq('canal_id', d.junta.id).in('persona_id', bajas));
      toast('Miembros de la junta guardados.'); setMarcados(null); await recargar(); alGuardar?.();
    } catch (e) { avisar(mensajeError(e)); }
  };
  return html`<div class="bloque"><h2>Junta</h2>
    <p class="ayuda">Marca a los líderes que entran a la conversación de la junta.</p>
    <h3 class="subtitulo-modal">Siempre incluidos</h3>
    <ul class="filas">${d.personas.filter((x) => esPastor(x.id)).map((x) => html`<li class="fila" key=${x.id}><${PersonaFila} d=${d} id=${x.id} /></li>`)}</ul>
    <h3 class="subtitulo-modal">Líderes</h3>
    <ul class="filas">${candidatos.map((x) => html`<li class="fila" key=${x.id}>
      <label class="interruptor"><input type="checkbox" checked=${sel.has(x.id)} onChange=${() => alternar(x.id)} /></label>
      <span class="fila__datos"><${PersonaFila} d=${d} id=${x.id} /><span class="fila__detalle">${ministerios(x.id) || 'Sin ministerio'}</span></span></li>`)}</ul>
    <p><button class="boton boton--principal" type="button" disabled=${!marcados} onClick=${guardar}>Guardar</button></p></div>`;
}

function LideresMinisterio({ d, m, recargar }) {
  const [elegido, setElegido] = useState('');
  const lideres = d.integrantes.filter((i) => i.ministerio_id === m.id && !i.area_id && i.rol === 'lider');
  const disponibles = d.personas.filter((x) => x.estado === 'aprobado' && !lideres.some((l) => l.persona_id === x.id));
  const nombrar = async () => {
    if (!elegido) return;
    const previo = d.integrantes.find((i) => i.ministerio_id === m.id && !i.area_id && i.persona_id === elegido);
    await ejecutar(() => previo ? sb.from('integrantes').update({ rol: 'lider' }).eq('id', previo.id)
      : sb.from('integrantes').insert({ persona_id: elegido, ministerio_id: m.id, rol: 'lider' }), `Nuevo líder de ${m.nombre}.`, recargar);
    setElegido('');
  };
  return html`<li class="fila">
    <span class="fila__datos"><span class="fila__nombre">${m.nombre}</span>
      <span class="fila__detalle">${lideres.length ? lideres.map((l) => html`<${PersonaFila} key=${l.id} d=${d} id=${l.persona_id} />`) : 'Sin líder'}</span></span>
    <span class="fila__acciones">
      ${lideres.map((l) => html`<button class="boton boton--peligro mini" key=${l.id}
        onClick=${async () => await confirmar(`¿Quitar a ${nombreDe(d, l.persona_id)} como líder de ${m.nombre}?`) && ejecutar(() => sb.from('integrantes').delete().eq('id', l.id), 'Líder quitado.', recargar)}>Quitar a ${nombreDe(d, l.persona_id).split(' ')[0]}</button>`)}
      <select aria-label=${`Nombrar líder de ${m.nombre}`} value=${elegido} onChange=${(e) => setElegido(e.target.value)}>
        <option value="">Elegir persona…</option>${disponibles.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select>
      <button class="boton boton--principal mini" disabled=${!elegido} onClick=${nombrar}>Nombrar líder</button>
    </span></li>`;
}

function Ministerios({ d, recargar }) {
  const [editar, setEditar] = useState(null);
  const [f, setF] = useState({});
  const abrir = (m) => { setEditar(m.id); setF({ nombre: m.nombre, descripcion: m.descripcion || '' }); };
  const guardar = async (e) => {
    e.preventDefault();
    if (await ejecutar(() => sb.from('ministerios').update({ nombre: f.nombre.trim(), descripcion: f.descripcion.trim() || null }).eq('id', editar), 'Ministerio guardado.', recargar)) setEditar(null);
  };
  return html`<div class="bloque">
    <h2>Ministerios</h2>
    <p class="ayuda">La descripción aparece en la página pública, en la sección de ministerios.</p>
    <ul class="filas">${d.ministerios.map((m) => html`<li class="fila" key=${m.id}>
      ${editar === m.id ? html`<form class="formulario formulario--plano ancho-completo" onSubmit=${guardar}>
          <${Campo} id="mi-n" etiqueta="Nombre"><input id="mi-n" required maxlength="80" value=${f.nombre} onInput=${(e) => setF({ ...f, nombre: e.target.value })} /><//>
          <${Campo} id="mi-d" etiqueta="Descripción"><textarea id="mi-d" rows="2" maxlength="300" value=${f.descripcion} onInput=${(e) => setF({ ...f, descripcion: e.target.value })}></textarea><//>
          <div class="acciones-form"><button class="boton boton--principal mini" type="submit">Guardar</button>
            <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setEditar(null)}>Cancelar</button></div></form>`
        : html`<span class="fila__datos"><span class="fila__nombre">${m.nombre}</span><span class="fila__detalle">${m.descripcion}</span></span>
          <button class="boton boton--borde-oscuro mini" onClick=${() => abrir(m)}>Editar</button>`}
    </li>`)}</ul>
  </div>`;
}

function Habilidades({ d, recargar }) {
  const [nombre, setNombre] = useState('');
  const [min, setMin] = useState('');
  const crear = async (e) => {
    e.preventDefault();
    if (await ejecutar(() => sb.from('habilidades').insert({ nombre: nombre.trim(), ministerio_id: min || null }), 'Habilidad creada.', recargar)) setNombre('');
  };
  const cuantos = (id) => d.personaHab.filter((x) => x.habilidad_id === id).length;
  return html`<div class="bloque">
    <h2>Catálogo de habilidades</h2>
    <form class="agregar" onSubmit=${crear}>
      <div class="campo"><label for="hb-n">Nueva habilidad</label><input id="hb-n" maxlength="60" value=${nombre} onInput=${(e) => setNombre(e.target.value)} /></div>
      <div class="campo"><label for="hb-m">Ministerio</label><select id="hb-m" value=${min} onChange=${(e) => setMin(e.target.value)}>
        <option value="">General</option>${d.ministerios.map((m) => html`<option value=${m.id}>${m.nombre}</option>`)}</select></div>
      <button class="boton boton--principal mini" type="submit" disabled=${!nombre.trim()}>Crear</button>
    </form>
    <ul class="filas">${d.habilidades.map((h) => html`<li class="fila" key=${h.id}>
      <span class="fila__datos"><span class="fila__nombre">${h.nombre}</span>
        <span class="fila__detalle">${d.ministerios.find((m) => m.id === h.ministerio_id)?.nombre || 'General'} · ${cuantos(h.id)} ${cuantos(h.id) === 1 ? 'persona' : 'personas'}</span></span>
      <button class="boton boton--peligro mini" onClick=${async () => await confirmar(`¿Borrar «${h.nombre}»? Se quitará de todas las personas.`) && ejecutar(() => sb.from('habilidades').delete().eq('id', h.id), 'Borrada.', recargar)}>Borrar</button>
    </li>`)}</ul>
  </div>`;
}

// Estado de los avisos por WhatsApp: quién los recibe, cuáles salieron y cómo activar el envío automático.
const ESTADOS = { enviado: ['Enviado', 'chip--lider'], pendiente: ['Pendiente', 'chip--pendiente'], omitido: ['No enviado', ''], error: ['Error', 'chip--peligro'] };
const TIPOS_AVISO = { asignado: 'Asignación', cambio: 'Cambio', cancelado: 'Cancelación' };

function AvisosWhatsapp({ d }) {
  const c = useConsulta(async () => {
    const [conf, lista, resp] = await Promise.all([
      sb.rpc('whatsapp_configurado'),
      sb.from('notificaciones').select('*').order('creado_en', { ascending: false }).limit(40),
      sb.rpc('respuestas_whatsapp', { limite: 40 }),
    ]);
    if (conf.error) throw conf.error;
    return { configurado: conf.data, lista: datosDe(lista), respuestas: resp.data || [] };
  });
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const aprobados = d.personas.filter((x) => x.estado === 'aprobado');
  const activos = aprobados.filter((x) => x.avisos_whatsapp && telefonoWa(x.telefono));
  const sinTel = aprobados.filter((x) => !telefonoWa(x.telefono));
  const respuestaDe = (id) => c.datos.respuestas.find((r) => r.id === id);

  return html`<div class="bloque">
    <h2>Avisos por WhatsApp</h2>
    <p class="ayuda">Cada vez que un líder asigna a alguien a un puesto, cambia la hora o el lugar, o cancela una actividad, se prepara un aviso para las personas del equipo.</p>
    <dl class="cifras">
      <div><dt>Envío</dt><dd>${c.datos.configurado ? 'Automático' : 'Manual'}</dd></div>
      <div><dt>Activaron los avisos</dt><dd>${activos.length} de ${aprobados.length}</dd></div>
      <div><dt>Sin teléfono</dt><dd>${sinTel.length}</dd></div>
    </dl>
    <p class="ayuda">${c.datos.configurado ? 'WhatsApp Business está conectado: los avisos salen solos.' : 'Por ahora los líderes envían cada aviso con el botón verde «WhatsApp» que aparece junto a cada persona del equipo.'}</p>
    ${!c.datos.configurado && html`<details class="aviso-suave">
      <summary><b>Cómo activar el envío automático</b></summary>
      <ol class="pasos-config">
        <li>Crea una cuenta en Meta Business y agrega <b>WhatsApp</b> en developers.facebook.com (app de tipo «Business»). Usa un número de la iglesia que no esté abierto en la app de WhatsApp.</li>
        <li>Crea una plantilla de categoría <b>Utilidad</b>, idioma Español, llamada <code>aviso_iglesia</code>, con este texto:
          <pre>Hola {{1}}, {{2}}

Dios te bendiga. — Jesús Fuente de Vida</pre></li>
        <li>Cuando Meta la apruebe, en Supabase ve a <b>Project Settings → Vault</b> y guarda dos secretos: <code>whatsapp_token</code> (token permanente) y <code>whatsapp_phone_id</code> (Phone number ID).</li>
        <li>Vuelve aquí: debe decir «Automático». Desde ese momento los avisos salen solos para quienes los activaron en «Mi perfil».</li>
      </ol>
      <p class="ayuda">Meta cobra unos pocos centavos por aviso después de las primeras conversaciones gratis de cada mes.</p>
    </details>`}
    <h3 class="subtitulo-modal">Últimos avisos</h3>
    ${c.datos.lista.length === 0 ? html`<p class="vacio">Todavía no hay avisos. Aparecerán cuando un líder asigne a alguien a una actividad.</p>`
      : html`<div class="tabla-envoltura"><table class="tabla">
        <thead><tr><th>Fecha</th><th>Para</th><th>Aviso</th><th>Estado</th></tr></thead>
        <tbody>${c.datos.lista.map((n) => {
          const [txt, cls] = ESTADOS[n.estado] || [n.estado, ''];
          const r = respuestaDe(n.id);
          const fallo = r && (r.codigo < 200 || r.codigo >= 300);
          return html`<tr key=${n.id}>
            <td>${new Date(n.creado_en).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' })}</td>
            <td><${PersonaFila} d=${d} id=${n.persona_id} /></td>
            <td><b>${TIPOS_AVISO[n.tipo]}:</b> ${n.texto}</td>
            <td><span class=${`chip ${fallo ? 'chip--peligro' : cls}`} title=${fallo ? r.respuesta : n.detalle || ''}>${fallo ? 'Meta lo rechazó' : txt}</span>
              ${n.detalle && !fallo ? html`<br /><small>${n.detalle}</small>` : ''}</td></tr>`;
        })}</tbody></table></div>`}
  </div>`;
}

// Poner una contraseña nueva a quien la olvidó (sobre todo cuentas con teléfono, que no reciben correos).
// La cambia la Edge Function «cambiar-clave», que comprueba en el servidor que quien llama es administración.
const LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789';
function claveAlAzar() {
  const n = crypto.getRandomValues(new Uint32Array(12));
  const t = [...n].map((x) => LETRAS[x % LETRAS.length]).join('');
  return `${t.slice(0, 4)}-${t.slice(4, 8)}-${t.slice(8)}`;
}

export function NuevaClave({ persona, cerrar }) {
  const [clave, setClave] = useState(claveAlAzar);
  const [estado, setEstado] = useState('');   // '' | 'guardando' | 'lista'
  const copiar = async () => {
    try { await navigator.clipboard.writeText(clave); toast('Contraseña copiada.'); } catch { window.prompt('Copia la contraseña:', clave); }
  };
  const guardar = async (e) => {
    e.preventDefault();
    if (clave.length < 12) { avisar('La contraseña necesita al menos 12 caracteres.'); return; }
    setEstado('guardando');
    try {
      const { data: { session } } = await sb.auth.getSession();
      const r = await fetch(`${SUPABASE_URL}/functions/v1/cambiar-clave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_CLAVE_PUBLICA, Authorization: `Bearer ${session?.access_token || ''}` },
        body: JSON.stringify({ persona: persona.id, clave }),
      });
      const res = await r.json().catch(() => ({}));
      if (!r.ok) { setEstado(''); avisar(res.error || 'No se pudo cambiar la contraseña.'); return; }
      setEstado('lista');
      toast('Contraseña cambiada.');
    } catch { setEstado(''); avisar('No se pudo conectar. Inténtalo otra vez.'); }
  };
  const acceso = persona.correo || persona.telefono || 'su cuenta';
  return html`<${Modal} titulo=${`Contraseña de ${persona.nombre}`} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      ${estado === 'lista'
        ? html`<p>Listo. Dale a ${persona.nombre.split(' ')[0]} su contraseña nueva. Entra con <b>${acceso}</b> y esta contraseña:</p>
          <p class="clave-nueva"><code>${clave}</code></p>
          <div class="fila-botones"><button class="boton boton--principal" type="button" onClick=${copiar}>Copiar contraseña</button>
            <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cerrar</button></div>`
        : html`<p>La contraseña que tenía dejará de funcionar. Después díctale o envíale la nueva.</p>
          <${Campo} id="nc-clave" etiqueta="Contraseña nueva"><input id="nc-clave" value=${clave} minlength="12" maxlength="72" required autocomplete="off" spellcheck="false"
            onInput=${(e) => setClave(e.target.value)} /><//>
          <div class="fila-botones">
            <button class="boton boton--borde-oscuro" type="button" onClick=${() => setClave(claveAlAzar())}>Generar otra</button>
            <button class="boton boton--principal" type="submit" disabled=${estado === 'guardando'}>${estado === 'guardando' ? 'Cambiando…' : 'Cambiar contraseña'}</button>
          </div>`}
    </form>
  <//>`;
}
