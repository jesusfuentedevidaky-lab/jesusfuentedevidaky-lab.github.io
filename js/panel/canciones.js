// Repositorio de canciones y lista de canciones de cada culto o ensayo.
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, cuando, confirmar } from './ui.js';
import { sb } from '../conexion.js';

// La letra y los acordes no se copian a la página (tienen derechos de autor):
// con el título y el autor se arma la dirección exacta en letras.com y en Cifra Club
// (acordes con el tono, que allí mismo se puede subir o bajar).
const slug = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, ' y ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export function enlacesCancion(s) {
  const buscar = (sitio) => `https://www.google.com/search?q=${encodeURIComponent(`site:${sitio} ${s.titulo} ${s.autor || ''}`)}`;
  if (!s.autor) return { letra: buscar('letras.com'), acordes: buscar('cifraclub.com'), exacto: false };
  const ruta = `${slug(s.autor)}/${slug(s.titulo)}/`;
  return { letra: `https://www.letras.com/${ruta}`, acordes: `https://www.cifraclub.com/${ruta}`, buscarLetra: buscar('letras.com'), exacto: true };
}
export function BotonesLetra({ s, mini }) {
  if (!s?.titulo) return null;
  const e = enlacesCancion(s);
  return html`<div class="letra-enlaces">
    <a class=${`boton boton--principal${mini ? ' mini' : ''}`} href=${e.letra} target="_blank" rel="noopener">Ver letra</a>
    <a class=${`boton boton--borde-oscuro${mini ? ' mini' : ''}`} href=${e.acordes} target="_blank" rel="noopener">Ver acordes y tono</a>
    ${e.exacto && !mini && html`<a class="letra-enlaces__otra" href=${e.buscarLetra} target="_blank" rel="noopener">¿No abre la canción correcta? Buscarla</a>`}
  </div>`;
}

export function Canciones({ d, p, m }) {
  const [vista, setVista] = useState('proximas');
  return html`
    <div class="barra-herramientas">
      <button class=${`boton mini ${vista === 'proximas' ? 'boton--principal' : 'boton--borde-oscuro'}`} onClick=${() => setVista('proximas')}>Próximos cultos</button>
      <button class=${`boton mini ${vista === 'repositorio' ? 'boton--principal' : 'boton--borde-oscuro'}`} onClick=${() => setVista('repositorio')}>Todas las canciones</button>
    </div>
    ${vista === 'proximas' ? html`<${ProximasListas} d=${d} p=${p} />` : html`<${Repositorio} d=${d} p=${p} />`}`;
}

// Listas elegidas para los próximos cultos y ensayos (lo que ve Audiovisuales).
function ProximasListas({ d, p }) {
  const c = useConsulta(async () => {
    const acts = datosDe(await sb.from('actividades').select('*').in('tipo', ['culto', 'ensayo'])
      .gte('fin', new Date(Date.now() - 6 * 3600000).toISOString()).order('inicio').limit(12));
    return acts;
  }, []);
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  if (c.datos.length === 0) return html`<div class="bloque"><p class="vacio">No hay cultos ni ensayos programados. Alabanza los crea en su pestaña «Programación».</p></div>`;
  return html`<div class="rejilla">${c.datos.map((a) => html`<div class="bloque" key=${a.id}>
    <h2>${a.titulo}</h2>
    <p class="fila__detalle">${cuando(a.inicio, a.fin)} · ${d.ministerios.find((x) => x.id === a.ministerio_id)?.nombre}</p>
    <${ListaCulto} d=${d} p=${p} actividad=${a} />
  </div>`)}</div>`;
}

export function ListaCulto({ d, p, actividad }) {
  const puedeElegir = p.eligeCanciones(actividad);
  const c = useConsulta(async () => {
    const lista = datosDe(await sb.from('lista_canciones').select('*, cancion:canciones(id,titulo,autor,tono)').eq('actividad_id', actividad.id).order('orden'));
    const todas = puedeElegir ? datosDe(await sb.from('canciones').select('id,titulo,autor').order('titulo')) : [];
    return { lista, todas };
  }, [actividad.id]);
  const [elegida, setElegida] = useState('');
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const { lista, todas } = c.datos;

  const agregar = async (e) => {
    e.preventDefault();
    if (!elegida) return;
    const orden = (lista.at(-1)?.orden || 0) + 1;
    const ok = await ejecutar(() => sb.from('lista_canciones').insert({ actividad_id: actividad.id, cancion_id: elegida, orden }), 'Canción agregada.', c.recargar);
    if (ok) setElegida('');
  };
  const mover = async (i, delta) => {
    const a = lista[i], b = lista[i + delta];
    if (!b) return;
    await ejecutar(async () => {
      const r1 = await sb.from('lista_canciones').update({ orden: b.orden }).eq('id', a.id);
      if (r1.error) return r1;
      return sb.from('lista_canciones').update({ orden: a.orden }).eq('id', b.id);
    }, null, c.recargar);
  };

  return html`
    ${lista.length === 0 && html`<p class="vacio">${puedeElegir ? 'Todavía no hay canciones elegidas.' : 'Alabanza todavía no eligió las canciones.'}</p>`}
    <ol class="lista-canciones">
      ${lista.map((x, i) => html`<li key=${x.id}>
        <span class="lista-canciones__titulo">${x.cancion?.titulo}${(x.tono || x.cancion?.tono) ? html` <span class="chip">${x.tono || x.cancion.tono}</span>` : ''}</span>
        ${x.cancion && html`<a class="lista-canciones__letra" href=${enlacesCancion(x.cancion).letra} target="_blank" rel="noopener">Letra</a>
          <a class="lista-canciones__letra" href=${enlacesCancion(x.cancion).acordes} target="_blank" rel="noopener">Acordes</a>`}
        ${puedeElegir && html`<span class="fila__acciones">
          <button class="quitar-x" aria-label="Subir" disabled=${i === 0} onClick=${() => mover(i, -1)}>↑</button>
          <button class="quitar-x" aria-label="Bajar" disabled=${i === lista.length - 1} onClick=${() => mover(i, 1)}>↓</button>
          <button class="quitar-x" aria-label="Quitar" onClick=${() => ejecutar(() => sb.from('lista_canciones').delete().eq('id', x.id), null, c.recargar)}>×</button>
        </span>`}
      </li>`)}
    </ol>
    ${lista.length > 0 && html`<a class="boton boton--borde-oscuro mini" href=${`proyeccion.html?actividad=${actividad.id}`} target="_blank" rel="noopener">Abrir proyección</a>`}
    ${puedeElegir && html`<form class="agregar" onSubmit=${agregar}>
      <div class="campo"><label for=${`lc-${actividad.id}`}>Agregar canción</label>
        <select id=${`lc-${actividad.id}`} value=${elegida} onChange=${(e) => setElegida(e.target.value)}>
          <option value="">Elegir del repositorio…</option>
          ${todas.filter((t) => !lista.some((x) => x.cancion_id === t.id)).map((t) => html`<option value=${t.id}>${t.titulo}${t.autor ? ` — ${t.autor}` : ''}</option>`)}
        </select></div>
      <button class="boton boton--principal mini" type="submit" disabled=${!elegida}>Agregar</button>
    </form>
    ${todas.length === 0 && html`<p class="ayuda">El repositorio está vacío. Agrega canciones en «Todas las canciones».</p>`}`}`;
}

function Repositorio({ d, p }) {
  const c = useConsulta(async () => datosDe(await sb.from('canciones').select('*').order('titulo')), []);
  const [buscar, setBuscar] = useState('');
  const [editar, setEditar] = useState(null);
  const [ver, setVer] = useState(null);
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const t = buscar.trim().toLowerCase();
  const lista = c.datos.filter((s) => !t || s.titulo.toLowerCase().includes(t) || (s.autor || '').toLowerCase().includes(t) || s.letra.toLowerCase().includes(t));

  return html`<div class="bloque">
    <h2>Canciones <span class="contador">${c.datos.length}</span></h2>
    <div class="barra-herramientas">
      <input class="buscador" type="search" placeholder="Buscar por título, autor o letra" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar canción" />
      ${p.editaCanciones && html`<button class="boton boton--principal mini" onClick=${() => setEditar({})}>Nueva canción</button>`}
    </div>
    ${lista.length === 0 && html`<p class="vacio">${c.datos.length ? 'Ninguna canción coincide con la búsqueda.' : 'El repositorio está vacío.'}</p>`}
    <ul class="filas">${lista.map((s) => html`<li class="fila" key=${s.id}>
      <button class="fila__abrir" onClick=${() => setVer(s)}>
        <span class="fila__datos"><span class="fila__nombre">${s.titulo}</span><span class="fila__detalle">${s.autor || 'Autor sin indicar'}${s.tono ? ` · Tono ${s.tono}` : ''}</span></span>
      </button>
    </li>`)}</ul>
    ${ver && html`<${Modal} titulo=${ver.titulo} cerrar=${() => setVer(null)}>
      <p class="fila__detalle">${ver.autor || ''}${ver.tono ? ` · Tono ${ver.tono}` : ''}</p>
      <${BotonesLetra} s=${ver} />
      ${ver.enlace && html`<p><a href=${ver.enlace} target="_blank" rel="noopener">Escuchar referencia</a></p>`}
      ${ver.letra && html`<pre class="letra">${ver.letra}</pre>`}
      ${p.editaCanciones && html`<button class="boton boton--borde-oscuro mini" onClick=${() => { setEditar(ver); setVer(null); }}>Editar</button>`}
    <//>`}
    ${editar && html`<${FormCancion} d=${d} p=${p} cancion=${editar} cerrar=${() => setEditar(null)} guardado=${async () => { setEditar(null); await c.recargar(); }} />`}
  </div>`;
}

function FormCancion({ d, p, cancion, cerrar, guardado }) {
  const nueva = !cancion.id;
  const [f, setF] = useState({ titulo: cancion.titulo || '', autor: cancion.autor || '', tono: cancion.tono || '', letra: cancion.letra || '', enlace: cancion.enlace || '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const guardar = async (e) => {
    e.preventDefault();
    const fila = { titulo: f.titulo.trim(), autor: f.autor.trim() || null, tono: f.tono.trim() || null, letra: f.letra, enlace: f.enlace.trim() || null, editado_en: new Date().toISOString() };
    const ok = await ejecutar(() => nueva ? sb.from('canciones').insert({ ...fila, creado_por: d.yo.id }) : sb.from('canciones').update(fila).eq('id', cancion.id),
      nueva ? 'Canción agregada.' : 'Canción guardada.');
    if (ok) guardado();
  };
  const borrar = async () => {
    if (!await confirmar(`¿Borrar «${cancion.titulo}» del repositorio? Se quitará también de las listas de los cultos.`)) return;
    const ok = await ejecutar(() => sb.from('canciones').delete().eq('id', cancion.id), 'Canción borrada.');
    if (ok) guardado();
  };
  return html`<${Modal} titulo=${nueva ? 'Nueva canción' : 'Editar canción'} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <${Campo} id="ca-titulo" etiqueta="Título"><input id="ca-titulo" required maxlength="150" value=${f.titulo} onInput=${set('titulo')} /><//>
      <div class="fila-campos">
        <${Campo} id="ca-autor" etiqueta="Autor o grupo" ancho="1 1 12rem"><input id="ca-autor" maxlength="120" value=${f.autor} onInput=${set('autor')} /><//>
        <${Campo} id="ca-tono" etiqueta="Tono" ancho="0 1 6rem"><input id="ca-tono" maxlength="10" placeholder="Ej.: G" value=${f.tono} onInput=${set('tono')} /><//>
      </div>
      <p class="ayuda">Con el título y el autor, el panel abre la letra (letras.com) y los acordes con el tono (Cifra Club). Compruébalo aquí:</p>
      <${BotonesLetra} s=${f} mini />
      <${Campo} id="ca-letra" etiqueta="Letra propia (opcional)" ayuda="Solo para canciones de la iglesia o sin derechos de autor. Deja una línea en blanco entre estrofas.">
        <textarea id="ca-letra" rows="14" maxlength="20000" value=${f.letra} onInput=${set('letra')}></textarea><//>
      <${Campo} id="ca-enlace" etiqueta="Enlace de referencia (YouTube, Spotify…)"><input id="ca-enlace" type="url" maxlength="500" value=${f.enlace} onInput=${set('enlace')} /><//>
      <div class="acciones-form">
        <button class="boton boton--principal" type="submit">${nueva ? 'Agregar' : 'Guardar'}</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cancelar</button>
        ${!nueva && p.admin || (!nueva && p.gestiona(p.clave('alabanza'))) ? html`<button class="boton boton--peligro" type="button" onClick=${borrar}>Borrar</button>` : ''}
      </div>
    </form>
  <//>`;
}
