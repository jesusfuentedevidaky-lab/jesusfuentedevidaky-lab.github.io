// Entrada del panel interno. Rutas con # para que cada pestaña tenga su propio enlace:
// #inicio, #comunidad, #biblia/<libro>/<cap>, #calendario, #m/<clave>/<herramienta>, #supervision, #admin, #perfil
import { render } from '../../vendor/preact-htm.js';
import { html, useState, useEffect, useCallback, Toast, Confirmacion, Subpestanas } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { cargarBase, calcularPermisos } from './datos.js';
import { pestanasDe, lemaDe } from './herramientas.js';
import { Inicio } from './inicio.js';
import { VincularVisita } from './vincular.js';
import { Calendario } from './calendario.js';
import { Supervision } from './supervision.js';
import { EditorWeb } from './editor-web.js';
import { Mensajes } from './mensajes.js';
import { Junta } from './junta.js';
import { Predicacion } from './predicacion.js';
import { Cumpleanos } from './cumpleanos.js';
import { Administracion } from './admin.js';
import { Retrato } from './retrato.js';
import { usePedidosNuevos, AvisoPedidos } from './pedidos.js';
import { Perfil } from './perfil.js';
import { PerfilInicial } from './perfil-inicial.js';
import { Comunidad } from './comunidad.js';
import { Biblia } from './biblia.js';
import { DosPasos, nivelSesion } from './seguridad.js';

const leerRuta = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);

function Espera({ d, yo, salir, recargar }) {
  const rechazado = yo.estado === 'rechazado';
  return html`<main class="espera contenedor">
    <img src="img/logo.webp" alt="" width="72" height="72" />
    <h1>${rechazado ? 'Tu cuenta no fue aprobada' : `Bienvenido, ${yo.nombre.split(' ')[0]}`}</h1>
    <p>${rechazado
      ? 'Si crees que es un error, habla con el pastor o el administrador de la iglesia.'
      : 'Tu cuenta está creada. El administrador la revisará pronto; cuando te aprueben y te asignen un ministerio, aquí verás tus herramientas.'}</p>
    ${!rechazado && html`<p class="espera__versiculo">«Cada uno según el don que ha recibido, minístrelo a los otros.» — 1 Pedro 4:10</p>`}
    ${!rechazado && html`<${VincularVisita} />`}
    ${!rechazado && html`<${PerfilInicial} d=${d} recargar=${recargar} />`}
    <button class="boton boton--borde-oscuro" onClick=${salir}>Salir</button>
  </main>`;
}

function Ministerio({ d, p, m, herramienta, ir, recargar }) {
  const pestanas = pestanasDe(p, m);
  const actual = pestanas.find((t) => t.id === herramienta) || pestanas[0];
  const lema = lemaDe(m);
  const rol = p.lideraMinisterio(m.id) ? 'Líder del ministerio'
    : p.misInt.filter((i) => i.ministerio_id === m.id && i.rol === 'lider' && i.area_id)
      .map((i) => { const a = d.areas.find((x) => x.id === i.area_id); return a ? `${a.cargo || 'Líder'} · ${a.nombre}` : ''; })
      .filter(Boolean).join(' / ') || (p.misInt.some((i) => i.ministerio_id === m.id && i.rol === 'lider') ? 'Líder de área' : '')
    || (p.pertenece(m.id) ? 'Servidor' : p.pastor ? 'Vista pastoral' : p.admin ? 'Administrador' : '');
  return html`<section class="vista contenedor">
    <header class="ministerio__cabeza">
      <div><h1>${m.nombre}</h1>${rol && html`<span class="chip chip--lider">${rol}</span>`}</div>
      ${lema && html`<p class="ministerio__lema">${lema}</p>`}
    </header>
    <${Subpestanas} actual=${actual?.id} cambiar=${(id) => ir(`m/${m.clave}/${id}`)}
      pestanas=${pestanas.map((t) => ({ id: t.id, texto: t.texto }))} />
    ${actual ? actual.vista({ key: `${m.id}-${actual.id}`, d, p, m, recargar }) : html`<p class="vacio">No tienes herramientas en este ministerio.</p>`}
  </section>`;
}

// Lo que vería un miembro aprobado sin cargos ni ministerio: sin sus cargos ni equipos,
// y de los demás solo nombre y foto (como el directorio).
function comoMiembro(d) {
  const yo = d.yo.id;
  return {
    ...d,
    cargos: d.cargos.filter((c) => c.persona_id !== yo),
    integrantes: d.integrantes.filter((i) => i.persona_id !== yo),
    personaHab: d.personaHab.filter((x) => x.persona_id === yo),
    personas: d.personas.filter((x) => x.estado === 'aprobado' || x.id === yo)
      .map((x) => x.id === yo ? x : { id: x.id, nombre: x.nombre, foto_url: x.foto_url, rangos: x.rangos, estado: 'aprobado' }),
  };
}

function App({ sesion }) {
  let [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const [ruta, setRuta] = useState(leerRuta);
  const [menu, setMenu] = useState(false);
  const [nivel, setNivel] = useState(null);
  const pedidosNuevos = usePedidosNuevos(!!sesion);       // 'aal1' | 'aal2': si la sesión pasó la verificación en dos pasos

  const recargar = useCallback(async () => {
    try { setD(await cargarBase(sesion.user.id)); setError(null); }
    catch (e) { setError(mensajeError(e)); }
  }, [sesion]);
  useEffect(() => { recargar(); nivelSesion().then(setNivel); }, [recargar]);
  useEffect(() => {
    const cambio = () => { setRuta(leerRuta()); setMenu(false); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', cambio);
    return () => window.removeEventListener('hashchange', cambio);
  }, []);
  const ir = (destino) => { location.hash = destino.startsWith('m:') ? `m/${destino.slice(2)}` : destino; };
  const salir = async () => { await sb.auth.signOut(); location.replace('entrar.html'); };

  if (error) return html`<main class="espera contenedor"><h1>No se pudo cargar tu panel</h1><p>${error}</p>
    <button class="boton boton--principal" onClick=${recargar}>Reintentar</button></main>`;
  if (!d) return html`<p class="panel__cargando">Cargando tu panel…</p>`;
  if (d.yo.estado !== 'aprobado') return html`<${Espera} d=${d} yo=${d.yo} salir=${salir} recargar=${recargar} />`;

  const real = calcularPermisos(d);
  // La cuenta de administración no entra sin el segundo paso (la base de datos tampoco le da poderes sin él).
  if (real.admin && nivel === null) return html`<p class="panel__cargando">Cargando tu panel…</p>`;
  if (real.admin && nivel !== 'aal2') {
    return html`<${DosPasos} yo=${d.yo} salir=${salir} listo=${async () => { setNivel(await nivelSesion()); recargar(); }} /><${Toast} />`;
  }
  // Vista previa solo para la administración: el panel como lo ve un miembro aprobado sin ministerio.
  const vistaMiembro = real.admin && sessionStorage.getItem('vistaMiembro') === '1';
  const cambiarVista = (si) => { si ? sessionStorage.setItem('vistaMiembro', '1') : sessionStorage.removeItem('vistaMiembro'); location.hash = 'inicio'; setRuta(['inicio']); };
  if (vistaMiembro) d = comoMiembro(d);
  const p = vistaMiembro ? calcularPermisos(d) : real;
  const misMinisterios = d.ministerios.filter((m) => p.pertenece(m.id));
  const otros = p.veTodo ? d.ministerios.filter((m) => !p.pertenece(m.id)) : [];
  const [seccion = 'inicio', clave, herramienta] = ruta;
  const mActual = seccion === 'm' && d.ministerios.find((m) => m.clave === clave && (p.veTodo || p.pertenece(m.id)));
  const pendientes = d.personas.filter((x) => x.estado === 'pendiente').length;

  const enlaces = [
    { id: 'inicio', texto: 'Inicio' },
    { id: 'comunidad', texto: 'Comunidad' },
    { id: 'biblia', texto: 'Biblia' },
    { id: 'calendario', texto: 'Calendario' },
    { id: 'cumpleanos', texto: 'Cumpleaños' },
    ...misMinisterios.map((m) => ({ id: `m/${m.clave}`, texto: m.nombre })),
    { id: 'mensajes', texto: 'Mensajes' },
    ...(p.junta ? [{ id: 'junta', texto: 'Junta' }] : []),
    ...(p.predicador ? [{ id: 'predicacion', texto: 'Predicación' }] : []),
    ...(p.veTodo ? [{ id: 'supervision', texto: 'Supervisión' }, { id: 'editor', texto: 'Editor web' }] : []),
    ...(p.admin ? [{ id: 'admin', texto: 'Administración', contador: pendientes + pedidosNuevos }] : []),
  ];
  const activo = mActual ? `m/${mActual.clave}` : seccion;

  return html`
    <a class="saltar" href="#contenido">Ir al contenido</a>
    <header class="barra">
      <div class="contenedor barra__fila">
        <a class="marca" href="./"><img src="img/logo.webp" alt="" width="40" height="40" /><span>Jesús<small>Fuente de Vida</small></span></a>
        <button class="barra__menu" aria-expanded=${menu} aria-controls="nav-panel" onClick=${() => setMenu(!menu)}>Menú</button>
        <a class="barra__usuario" href="#perfil" title="Mi perfil"><${Retrato} d=${d} id=${d.yo.id} tam="p" /><span class="barra__usuario-nombre">${d.yo.nombre.split(' ')[0]}${p.admin ? ' · Admin' : p.pastora ? ' · Pastora' : p.pastor ? ' · Pastor' : ''}</span></a>
        <button class="barra__salir" onClick=${salir}>Salir</button>
      </div>
      <nav id="nav-panel" class=${`contenedor pestanas ${menu ? 'pestanas--abiertas' : ''}`} aria-label="Secciones del panel">
        ${enlaces.map((t) => html`<a key=${t.id} href=${`#${t.id}`} aria-current=${t.id === activo ? 'page' : null}>${t.texto}${t.contador ? html` <span class="contador">${t.contador}</span>` : ''}</a>`)}
        ${otros.length > 0 && html`<select class="pestanas__otros" aria-label="Ver otro ministerio" value=${mActual && !p.pertenece(mActual.id) ? mActual.clave : ''}
          onChange=${(e) => e.target.value && ir(`m/${e.target.value}`)}>
          <option value="">Otros ministerios…</option>${otros.map((m) => html`<option value=${m.clave}>${m.nombre}</option>`)}</select>`}
        ${real.admin && !vistaMiembro && html`<button class="pestanas__otros" type="button" onClick=${() => cambiarVista(true)}>Ver como miembro</button>`}
        <a href="#perfil" aria-current=${seccion === 'perfil' ? 'page' : null}>Mi perfil</a>
      </nav>
    </header>
    ${vistaMiembro && html`<div class="vista-miembro" role="status"><div class="contenedor vista-miembro__fila">
      <p><b>Vista de miembro.</b> Así ve el panel una persona aprobada que no pertenece a ningún ministerio. Lo que muestran el calendario y los avisos todavía sale de tu cuenta, así que ahí puede verse algo de más.</p>
      <button class="boton boton--principal mini" type="button" onClick=${() => cambiarVista(false)}>Volver a mi vista</button></div></div>`}
    <main id="contenido" tabindex="-1">
      ${mActual ? html`<${Ministerio} key=${mActual.id} d=${d} p=${p} m=${mActual} herramienta=${herramienta} ir=${ir} recargar=${recargar} />`
        : seccion === 'calendario' ? html`<${Calendario} d=${d} p=${p} />`
        : seccion === 'supervision' && p.veTodo ? html`<${Supervision} d=${d} p=${p} />`
        : seccion === 'editor' && p.veTodo ? html`<${EditorWeb} />`
        : seccion === 'mensajes' ? html`<${Mensajes} d=${d} p=${p} canalId=${leerRuta()[1] || null} />`
        : seccion === 'junta' && p.junta ? html`<${Junta} d=${d} p=${p} />`
        : seccion === 'predicacion' && p.predicador ? html`<${Predicacion} d=${d} />`
        : seccion === 'admin' && p.admin ? html`<${Administracion} key=${clave || 'admin'} d=${d} p=${p} recargar=${recargar} sub=${clave} />`
        : seccion === 'cumpleanos' ? html`<${Cumpleanos} d=${d} />`
        : seccion === 'comunidad' ? html`<${Comunidad} d=${d} p=${p} />`
        : seccion === 'biblia' ? html`<${Biblia} d=${d} p=${p} ruta=${ruta.slice(1)} />`
        : seccion === 'perfil' ? html`<${Perfil} d=${d} recargar=${recargar} />`
        : html`${p.admin && html`<div class="contenedor"><${AvisoPedidos} ir=${ir} /></div>`}<${Inicio} d=${d} p=${p} ir=${ir} />`}
    </main>
    <footer class="pie-panel contenedor"><p>«Servíos por amor los unos a los otros.» — Gálatas 5:13</p></footer>
    <${Toast} />
    <${Confirmacion} />`;
}

const { data: { session } } = await sb.auth.getSession();
if (!session) location.replace('entrar.html');
else render(html`<${App} sesion=${session} />`, document.getElementById('app'));
sb.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') location.replace('entrar.html'); });
