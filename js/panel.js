// Panel interno. Cada persona ve pestañas según sus cargos.
// Los permisos reales los aplica la base de datos (RLS); aquí solo se decide qué mostrar.
import { html, render, useState, useEffect, useCallback } from '../vendor/preact-htm.js';
import { sb, mensajeError } from './conexion.js';

// ---------- Datos ----------

async function cargarTodo(miId) {
  const [yo, cargos, ministerios, areas, integrantes, personas] = await Promise.all([
    sb.from('personas').select('*').eq('id', miId).single(),
    sb.from('cargos_generales').select('persona_id,cargo'),
    sb.from('ministerios').select('id,clave,nombre,orden').order('orden'),
    sb.from('areas').select('id,ministerio_id,nombre').order('nombre'),
    sb.from('integrantes').select('id,persona_id,ministerio_id,area_id,rol'),
    sb.from('personas').select('id,nombre,correo,estado,creado_en').order('nombre'),
  ]);
  if (yo.error) throw yo.error;
  return {
    yo: yo.data,
    cargos: cargos.data || [],
    ministerios: ministerios.data || [],
    areas: areas.data || [],
    integrantes: integrantes.data || [],
    personas: personas.data || [yo.data],
  };
}

function permisos(d) {
  const mios = d.cargos.filter((c) => c.persona_id === d.yo.id).map((c) => c.cargo);
  const misIntegrantes = d.integrantes.filter((i) => i.persona_id === d.yo.id);
  return {
    admin: mios.includes('admin'),
    pastor: mios.includes('pastor'),
    lideraMinisterio: (mId) => misIntegrantes.some((i) => i.ministerio_id === mId && !i.area_id && i.rol === 'lider'),
    lideraArea: (aId) => misIntegrantes.some((i) => i.area_id === aId && i.rol === 'lider'),
    misIntegrantes,
  };
}

// ---------- Utilidades de interfaz ----------

let mostrarToast = () => {};
function Toast() {
  const [t, setT] = useState(null);
  mostrarToast = (texto, ok = true) => { setT({ texto, ok }); setTimeout(() => setT(null), 3500); };
  if (!t) return null;
  return html`<p class="toast mensaje ${t.ok ? 'mensaje--ok' : 'mensaje--error'}" role="status">${t.texto}</p>`;
}

// Ejecuta una acción, muestra el resultado y recarga los datos.
function useAccion(recargar) {
  return useCallback(async (fn, exito) => {
    try {
      const r = await fn();
      if (r?.error) throw r.error;
      if (exito) mostrarToast(exito);
      await recargar();
    } catch (e) { mostrarToast(mensajeError(e), false); }
  }, [recargar]);
}

const nombreDe = (d, id) => d.personas.find((p) => p.id === id)?.nombre || 'Persona';

// ---------- Pantallas de espera ----------

function Espera({ yo, salir }) {
  const rechazado = yo.estado === 'rechazado';
  return html`<main class="espera contenedor">
    <img src="img/logo.webp" alt="" width="72" height="72" style="border-radius:50%" />
    <h1>${rechazado ? 'Tu cuenta no fue aprobada' : `Hola, ${yo.nombre.split(' ')[0]}`}</h1>
    <p>${rechazado
      ? 'Si crees que es un error, habla con el administrador de la iglesia.'
      : 'Tu cuenta está creada y espera la aprobación del administrador. Cuando te aprueben y te asignen un ministerio, aquí verás tus herramientas.'}</p>
    <button class="boton boton--borde-oscuro" onClick=${salir}>Salir</button>
  </main>`;
}

// ---------- Inicio ----------

function Inicio({ d, p }) {
  const lista = p.misIntegrantes.map((i) => {
    const m = d.ministerios.find((x) => x.id === i.ministerio_id);
    const a = d.areas.find((x) => x.id === i.area_id);
    return { ...i, texto: a ? `${m?.nombre} · ${a.nombre}` : m?.nombre };
  });
  return html`<section class="vista contenedor">
    <h1>Hola, ${d.yo.nombre.split(' ')[0]}</h1>
    <div class="bloque">
      <h2>Dónde sirves</h2>
      ${lista.length === 0
        ? html`<p class="vacio">Todavía no tienes un ministerio asignado. Tu líder o el administrador te lo asignará.</p>`
        : html`<ul class="filas">${lista.map((i) => html`<li class="fila" key=${i.id}>
            <span class="fila__nombre fila__datos">${i.texto}</span>
            <span class="chip ${i.rol === 'lider' ? 'chip--lider' : ''}">${i.rol === 'lider' ? 'Líder' : 'Servidor'}</span>
          </li>`)}</ul>`}
    </div>
    <div class="bloque">
      <h2>Lo que viene</h2>
      <p class="vacio">Programaciones, turnos, canciones, inventario y chat llegarán en las próximas fases.</p>
    </div>
  </section>`;
}

// ---------- Administración ----------

function Administracion({ d, accion }) {
  const pendientes = d.personas.filter((x) => x.estado === 'pendiente');
  const aprobados = d.personas.filter((x) => x.estado === 'aprobado');
  const tiene = (id, cargo) => d.cargos.some((c) => c.persona_id === id && c.cargo === cargo);

  const revisar = (id, estado) => accion(
    () => sb.rpc('revisar_persona', { p_persona: id, p_estado: estado }),
    estado === 'aprobado' ? 'Cuenta aprobada.' : 'Cuenta rechazada.');

  const cambiarCargo = (id, cargo, dar) => accion(
    () => dar
      ? sb.from('cargos_generales').insert({ persona_id: id, cargo, asignado_por: d.yo.id })
      : sb.from('cargos_generales').delete().match({ persona_id: id, cargo }),
    dar ? 'Cargo asignado.' : 'Cargo quitado.');

  return html`<section class="vista contenedor">
    <h1>Administración</h1>

    <div class="bloque">
      <h2>Cuentas por aprobar ${pendientes.length > 0 && html`<span class="contador">${pendientes.length}</span>`}</h2>
      ${pendientes.length === 0 ? html`<p class="vacio">No hay cuentas esperando.</p>` : html`<ul class="filas">
        ${pendientes.map((x) => html`<li class="fila" key=${x.id}>
          <span class="fila__datos"><span class="fila__nombre">${x.nombre}</span>
            <span class="fila__detalle">${x.correo} · se registró el ${new Date(x.creado_en).toLocaleDateString('es')}</span></span>
          <span class="fila__acciones">
            <button class="boton boton--principal mini" onClick=${() => revisar(x.id, 'aprobado')}>Aprobar</button>
            <button class="boton boton--peligro mini" onClick=${() => revisar(x.id, 'rechazado')}>Rechazar</button>
          </span></li>`)}
      </ul>`}
    </div>

    <div class="bloque">
      <h2>Personas <span class="contador">${aprobados.length}</span></h2>
      <ul class="filas">
        ${aprobados.map((x) => html`<li class="fila" key=${x.id}>
          <span class="fila__datos"><span class="fila__nombre">${x.nombre}</span><span class="fila__detalle">${x.correo}</span></span>
          <span class="fila__acciones">
            <label class="interruptor"><input type="checkbox" checked=${tiene(x.id, 'pastor')}
              onChange=${(e) => cambiarCargo(x.id, 'pastor', e.target.checked)} /> Pastor</label>
            <label class="interruptor"><input type="checkbox" checked=${tiene(x.id, 'admin')}
              disabled=${x.id === d.yo.id}
              onChange=${(e) => cambiarCargo(x.id, 'admin', e.target.checked)} /> Administrador</label>
          </span></li>`)}
      </ul>
    </div>

    <div class="bloque">
      <h2>Líderes de ministerio</h2>
      <ul class="filas">
        ${d.ministerios.map((m) => html`<${LideresMinisterio} key=${m.id} d=${d} m=${m} accion=${accion} />`)}
      </ul>
    </div>
  </section>`;
}

function LideresMinisterio({ d, m, accion }) {
  const [elegido, setElegido] = useState('');
  const lideres = d.integrantes.filter((i) => i.ministerio_id === m.id && !i.area_id && i.rol === 'lider');
  const disponibles = d.personas.filter((x) => x.estado === 'aprobado' && !lideres.some((l) => l.persona_id === x.id));
  const nombrar = async () => {
    if (!elegido) return;
    // Si ya era servidor a nivel ministerio, se le sube a líder.
    const previo = d.integrantes.find((i) => i.ministerio_id === m.id && !i.area_id && i.persona_id === elegido);
    await accion(() => previo
      ? sb.from('integrantes').update({ rol: 'lider' }).eq('id', previo.id)
      : sb.from('integrantes').insert({ persona_id: elegido, ministerio_id: m.id, rol: 'lider' }),
      `Nuevo líder de ${m.nombre}.`);
    setElegido('');
  };
  return html`<li class="fila">
    <span class="fila__datos"><span class="fila__nombre">${m.nombre}</span>
      <span class="fila__detalle">${lideres.length ? lideres.map((l) => nombreDe(d, l.persona_id)).join(', ') : 'Sin líder'}</span></span>
    <span class="fila__acciones">
      ${lideres.map((l) => html`<button class="boton boton--peligro mini" key=${l.id}
        onClick=${() => accion(() => sb.from('integrantes').delete().eq('id', l.id), 'Líder quitado.')}>Quitar a ${nombreDe(d, l.persona_id).split(' ')[0]}</button>`)}
      <select aria-label=${`Nombrar líder de ${m.nombre}`} value=${elegido} onChange=${(e) => setElegido(e.target.value)}
        style="padding:.45rem .6rem;border:1.5px solid var(--linea);border-radius:10px;font:inherit">
        <option value="">Elegir persona…</option>
        ${disponibles.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}
      </select>
      <button class="boton boton--principal mini" disabled=${!elegido} onClick=${nombrar}>Nombrar líder</button>
    </span>
  </li>`;
}

// ---------- Ministerio (para líderes) ----------

function Ministerio({ d, p, m, accion }) {
  const esLiderM = p.admin || p.lideraMinisterio(m.id);
  const areas = d.areas.filter((a) => a.ministerio_id === m.id);
  const [nuevaArea, setNuevaArea] = useState('');
  const generales = d.integrantes.filter((i) => i.ministerio_id === m.id && !i.area_id);

  const crearArea = async (e) => {
    e.preventDefault();
    if (!nuevaArea.trim()) return;
    await accion(() => sb.from('areas').insert({ ministerio_id: m.id, nombre: nuevaArea.trim() }), 'Área creada.');
    setNuevaArea('');
  };

  return html`<section class="vista contenedor">
    <h1>${m.nombre}</h1>
    <p class="vista__sub">${esLiderM ? 'Eres líder de este ministerio.' : 'Vista de tu área.'}</p>

    ${esLiderM && html`<div class="bloque">
      <h2>Equipo del ministerio</h2>
      <${ListaEquipo} d=${d} filas=${generales} puedeQuitar=${(i) => p.admin || i.rol === 'servidor'} accion=${accion} />
      <${AgregarPersona} d=${d} accion=${accion} ministerioId=${m.id} areaId=${null} rolesPermitidos=${['servidor']} />
    </div>`}

    <div class="bloque">
      <h2>Áreas</h2>
      ${areas.length === 0 && html`<p class="vacio">Este ministerio todavía no tiene áreas.${esLiderM ? ' Crea la primera abajo, por ejemplo «Audio» o «Cámaras».' : ''}</p>`}
      <div class="rejilla">
        ${areas.filter((a) => esLiderM || p.lideraArea(a.id)).map((a) => html`<${Area} key=${a.id} d=${d} p=${p} a=${a} esLiderM=${esLiderM} accion=${accion} />`)}
      </div>
      ${esLiderM && html`<form class="agregar" onSubmit=${crearArea}>
        <div class="campo"><label for=${`na-${m.id}`}>Nueva área</label>
          <input id=${`na-${m.id}`} value=${nuevaArea} maxlength="80" placeholder="Nombre del área"
            onInput=${(e) => setNuevaArea(e.target.value)} /></div>
        <button class="boton boton--principal mini" type="submit" disabled=${!nuevaArea.trim()}>Crear área</button>
      </form>`}
    </div>
  </section>`;
}

function Area({ d, p, a, esLiderM, accion }) {
  const filas = d.integrantes.filter((i) => i.area_id === a.id);
  const borrar = () => {
    if (!confirm(`¿Borrar el área «${a.nombre}»? Sus integrantes dejarán de estar asignados a ella.`)) return;
    accion(() => sb.from('areas').delete().eq('id', a.id), 'Área borrada.');
  };
  return html`<div class="area">
    <h3>${a.nombre} ${esLiderM && html`<button class="boton boton--peligro mini" onClick=${borrar}>Borrar</button>`}</h3>
    <${ListaEquipo} d=${d} filas=${filas} puedeQuitar=${(i) => esLiderM || i.rol === 'servidor'} accion=${accion} />
    <${AgregarPersona} d=${d} accion=${accion} ministerioId=${a.ministerio_id} areaId=${a.id}
      rolesPermitidos=${esLiderM ? ['servidor', 'lider'] : ['servidor']} />
  </div>`;
}

function ListaEquipo({ d, filas, puedeQuitar, accion }) {
  if (filas.length === 0) return html`<p class="vacio">Nadie asignado todavía.</p>`;
  const orden = [...filas].sort((x, y) => (x.rol === 'lider' ? -1 : 1) - (y.rol === 'lider' ? -1 : 1));
  return html`<ul class="filas">${orden.map((i) => html`<li class="fila" key=${i.id}>
    <span class="fila__datos fila__nombre">${nombreDe(d, i.persona_id)}</span>
    <span class="chip ${i.rol === 'lider' ? 'chip--lider' : ''}">${i.rol === 'lider' ? 'Líder' : 'Servidor'}</span>
    ${puedeQuitar(i) && html`<button class="boton boton--peligro mini"
      onClick=${() => accion(() => sb.from('integrantes').delete().eq('id', i.id), 'Persona quitada.')}>Quitar</button>`}
  </li>`)}</ul>`;
}

function AgregarPersona({ d, accion, ministerioId, areaId, rolesPermitidos }) {
  const [persona, setPersona] = useState('');
  const [rol, setRol] = useState(rolesPermitidos[0]);
  const yaEstan = d.integrantes.filter((i) => i.ministerio_id === ministerioId && (i.area_id || null) === areaId).map((i) => i.persona_id);
  const opciones = d.personas.filter((x) => x.estado === 'aprobado' && !yaEstan.includes(x.id));
  const agregar = async (e) => {
    e.preventDefault();
    if (!persona) return;
    await accion(() => sb.from('integrantes').insert({ persona_id: persona, ministerio_id: ministerioId, area_id: areaId, rol }),
      'Persona agregada.');
    setPersona('');
  };
  const idBase = `ag-${areaId || ministerioId}`;
  return html`<form class="agregar" onSubmit=${agregar}>
    <div class="campo"><label for=${idBase}>Agregar persona</label>
      <select id=${idBase} value=${persona} onChange=${(e) => setPersona(e.target.value)}>
        <option value="">Elegir…</option>
        ${opciones.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}
      </select></div>
    ${rolesPermitidos.length > 1 && html`<div class="campo" style="flex:0 1 9rem"><label for=${`${idBase}-rol`}>Como</label>
      <select id=${`${idBase}-rol`} value=${rol} onChange=${(e) => setRol(e.target.value)}>
        <option value="servidor">Servidor</option><option value="lider">Líder del área</option>
      </select></div>`}
    <button class="boton boton--principal mini" type="submit" disabled=${!persona}>Agregar</button>
  </form>`;
}

// ---------- Supervisión (pastores) ----------

function Supervision({ d }) {
  return html`<section class="vista contenedor">
    <h1>Toda la iglesia</h1>
    <p class="vista__sub">Vista de supervisión: quién sirve en cada ministerio y área.</p>
    <div class="rejilla">
      ${d.ministerios.map((m) => {
        const del = d.integrantes.filter((i) => i.ministerio_id === m.id);
        const areas = d.areas.filter((a) => a.ministerio_id === m.id);
        return html`<div class="bloque" key=${m.id}>
          <h2>${m.nombre} <span class="contador">${new Set(del.map((i) => i.persona_id)).size}</span></h2>
          <${ListaEquipo} d=${d} filas=${del.filter((i) => !i.area_id)} puedeQuitar=${() => false} />
          ${areas.map((a) => html`<div class="area" key=${a.id}><h3>${a.nombre}</h3>
            <${ListaEquipo} d=${d} filas=${del.filter((i) => i.area_id === a.id)} puedeQuitar=${() => false} /></div>`)}
        </div>`;
      })}
    </div>
  </section>`;
}

// ---------- Aplicación ----------

function App({ sesion }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const [pestana, setPestana] = useState(() => sessionStorage.getItem('pestana') || 'inicio');

  const recargar = useCallback(async () => {
    try { setD(await cargarTodo(sesion.user.id)); setError(null); }
    catch (e) { setError(mensajeError(e)); }
  }, [sesion]);
  useEffect(() => { recargar(); }, [recargar]);
  useEffect(() => { sessionStorage.setItem('pestana', pestana); }, [pestana]);
  const accion = useAccion(recargar);

  const salir = async () => { await sb.auth.signOut(); location.replace('entrar.html'); };

  if (error) return html`<main class="espera contenedor"><h1>No se pudo cargar tu panel</h1><p>${error}</p>
    <button class="boton boton--principal" onClick=${recargar}>Reintentar</button></main>`;
  if (!d) return html`<p class="panel__cargando">Cargando tu panel…</p>`;
  if (d.yo.estado !== 'aprobado') return html`<${Espera} yo=${d.yo} salir=${salir} />`;

  const p = permisos(d);
  // Ministerios que la persona puede gestionar: los que lidera, o donde lidera un área.
  const misMinisterios = d.ministerios.filter((m) =>
    p.lideraMinisterio(m.id) || d.areas.some((a) => a.ministerio_id === m.id && p.lideraArea(a.id)));

  const pestanas = [
    { id: 'inicio', texto: 'Inicio' },
    ...misMinisterios.map((m) => ({ id: `m:${m.id}`, texto: m.nombre })),
    ...(p.admin || p.pastor ? [{ id: 'iglesia', texto: 'Toda la iglesia' }] : []),
    ...(p.admin ? [{ id: 'admin', texto: 'Administración' }] : []),
  ];
  const actual = pestanas.some((t) => t.id === pestana) ? pestana : 'inicio';
  const mActual = actual.startsWith('m:') && d.ministerios.find((m) => `m:${m.id}` === actual);

  return html`
    <header class="barra">
      <div class="contenedor barra__fila">
        <a class="marca" href="./"><img src="img/logo.webp" alt="" width="40" height="40" /><span>Jesús<small>Fuente de Vida</small></span></a>
        <span class="barra__usuario">${d.yo.nombre}${p.admin ? ' · Administrador' : p.pastor ? ' · Pastor' : ''}</span>
        <button onClick=${salir}>Salir</button>
      </div>
      <nav class="contenedor pestanas" role="tablist" aria-label="Secciones del panel">
        ${pestanas.map((t) => html`<button role="tab" key=${t.id} aria-selected=${t.id === actual} onClick=${() => setPestana(t.id)}>${t.texto}</button>`)}
      </nav>
    </header>
    <main>
      ${actual === 'inicio' && html`<${Inicio} d=${d} p=${p} />`}
      ${actual === 'admin' && html`<${Administracion} d=${d} accion=${accion} />`}
      ${actual === 'iglesia' && html`<${Supervision} d=${d} />`}
      ${mActual && html`<${Ministerio} d=${d} p=${p} m=${mActual} accion=${accion} />`}
    </main>
    <${Toast} />`;
}

const { data: { session } } = await sb.auth.getSession();
if (!session) location.replace('entrar.html');
else render(html`<${App} sesion=${session} />`, document.getElementById('app'));

sb.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') location.replace('entrar.html'); });
