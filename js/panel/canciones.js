// Repertorio de Alabanza: canciones con letra y acordes (ChordPro), listas de cada culto y modo escenario.
import { html, useState, useRef, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, cuando, confirmar, toast } from './ui.js';
import { sb } from '../conexion.js';
import { prepararTexto, adivinarTono, esChordPro, tieneAcordesEncima, tieneAcordes, TONOS } from '../acordes.js';
import { Partitura } from '../partitura.js';
import { CargaAutomatica } from './cancion-auto.js';

const escenario = (q) => `escenario.html?${q}`;

// Dónde buscar los acordes para copiarlos (no se copian solos: tienen derechos de autor).
const slug = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/&/g, ' y ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export function enlacesCancion(s) {
  const buscar = (sitio) => `https://www.google.com/search?q=${encodeURIComponent(`site:${sitio} ${s.titulo} ${s.autor || ''}`)}`;
  if (!s.autor) return { letra: buscar('letras.com'), acordes: buscar('cifraclub.com') };
  const ruta = `${slug(s.autor)}/${slug(s.titulo)}/`;
  return { letra: `https://www.letras.com/${ruta}`, acordes: `https://www.cifraclub.com/${ruta}` };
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

// Listas elegidas para los próximos cultos y ensayos.
function ProximasListas({ d, p }) {
  const c = useConsulta(async () => datosDe(await sb.from('actividades').select('*').in('tipo', ['culto', 'ensayo'])
    .gte('fin', new Date(Date.now() - 6 * 3600000).toISOString()).order('inicio').limit(12)), []);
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
    const lista = datosDe(await sb.from('lista_canciones').select('*, cancion:canciones(id,titulo,autor,tono,bpm)').eq('actividad_id', actividad.id).order('orden'));
    const todas = puedeElegir ? datosDe(await sb.from('canciones').select('id,titulo,autor,tono').order('titulo')) : [];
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
  const cambiarTono = (x, tono) => ejecutar(() => sb.from('lista_canciones').update({ tono: tono || null }).eq('id', x.id), 'Tono guardado para este culto.', c.recargar);

  return html`
    ${lista.length === 0 && html`<p class="vacio">${puedeElegir ? 'Todavía no hay canciones elegidas.' : 'Alabanza todavía no eligió las canciones.'}</p>`}
    <ol class="lista-canciones">
      ${lista.map((x, i) => html`<li key=${x.id}>
        <a class="lista-canciones__titulo" href=${escenario(`actividad=${actividad.id}&n=${i}`)}>${x.cancion?.titulo}</a>
        ${puedeElegir
          ? html`<select class="tono-culto" aria-label=${`Tono de ${x.cancion?.titulo} en este culto`} value=${x.tono || ''} onChange=${(e) => cambiarTono(x, e.target.value)}>
              <option value="">${x.cancion?.tono ? `${x.cancion.tono} (original)` : 'Tono'}</option>
              ${TONOS.filter((t) => t !== x.cancion?.tono).map((t) => html`<option value=${t}>${t}</option>`)}
            </select>`
          : (x.tono || x.cancion?.tono) && html`<span class="chip chip--tono">${x.tono || x.cancion.tono}</span>`}
        ${x.cancion?.bpm && html`<span class="chip">${x.cancion.bpm} BPM</span>`}
        ${puedeElegir && html`<span class="fila__acciones">
          <button class="quitar-x" aria-label="Subir" disabled=${i === 0} onClick=${() => mover(i, -1)}>↑</button>
          <button class="quitar-x" aria-label="Bajar" disabled=${i === lista.length - 1} onClick=${() => mover(i, 1)}>↓</button>
          <button class="quitar-x" aria-label="Quitar" onClick=${() => ejecutar(() => sb.from('lista_canciones').delete().eq('id', x.id), null, c.recargar)}>×</button>
        </span>`}
      </li>`)}
    </ol>
    ${lista.length > 0 && html`<div class="acciones-lista">
      <a class="boton boton--principal mini" href=${escenario(`actividad=${actividad.id}`)}>Abrir en modo escenario</a>
      <a class="boton boton--borde-oscuro mini" href=${`proyeccion.html?actividad=${actividad.id}`} target="_blank" rel="noopener">Proyección</a>
    </div>`}
    ${puedeElegir && html`<form class="agregar" onSubmit=${agregar}>
      <div class="campo"><label for=${`lc-${actividad.id}`}>Agregar canción</label>
        <select id=${`lc-${actividad.id}`} value=${elegida} onChange=${(e) => setElegida(e.target.value)}>
          <option value="">Elegir del repertorio…</option>
          ${todas.filter((t) => !lista.some((x) => x.cancion_id === t.id)).map((t) => html`<option value=${t.id}>${t.titulo}${t.autor ? ` — ${t.autor}` : ''}${t.tono ? ` (${t.tono})` : ''}</option>`)}
        </select></div>
      <button class="boton boton--principal mini" type="submit" disabled=${!elegida}>Agregar</button>
    </form>
    ${todas.length === 0 && html`<p class="ayuda">El repertorio está vacío. Agrega canciones en «Todas las canciones».</p>`}`}`;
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
    ${lista.length === 0 && html`<p class="vacio">${c.datos.length ? 'Ninguna canción coincide con la búsqueda.' : 'El repertorio está vacío.'}</p>`}
    <ul class="filas">${lista.map((s) => html`<li class="fila" key=${s.id}>
      <button class="fila__abrir" onClick=${() => setVer(s)}>
        <span class="fila__datos"><span class="fila__nombre">${s.titulo}</span>
          <span class="fila__detalle">${s.autor || 'Autor sin indicar'}${!tieneAcordes(s.letra) ? (s.letra ? ' · Solo letra' : ' · Sin acordes todavía') : ''}</span></span>
      </button>
      <span class="fila__chips">
        ${s.tono && html`<span class="chip chip--tono">${s.tono}</span>`}
        ${s.bpm && html`<span class="chip">${s.bpm} BPM</span>`}
      </span>
      <a class="boton boton--principal mini" href=${escenario(`cancion=${s.id}`)}>Abrir</a>
    </li>`)}</ul>
    ${ver && html`<${Modal} titulo=${ver.titulo} cerrar=${() => setVer(null)}>
      <p class="fila__detalle">${[ver.autor, ver.tono && `Tono ${ver.tono}`, ver.bpm && `${ver.bpm} BPM`, ver.compas, ver.capo && `Cejilla ${ver.capo}`].filter(Boolean).join(' · ')}</p>
      ${ver.notas && html`<p class="nota-cancion">${ver.notas}</p>`}
      <div class="acciones-form">
        <a class="boton boton--principal" href=${escenario(`cancion=${ver.id}`)}>Abrir en modo escenario</a>
        ${p.editaCanciones && html`<button class="boton boton--borde-oscuro" onClick=${() => { setEditar(ver); setVer(null); }}>Editar</button>`}
        ${ver.enlace && html`<a class="boton boton--borde-oscuro" href=${ver.enlace} target="_blank" rel="noopener">Escuchar referencia</a>`}
      </div>
      <div class="vista-partitura"><${Partitura} texto=${ver.letra} tonoOriginal=${ver.tono} /></div>
    <//>`}
    ${editar && html`<${FormCancion} d=${d} p=${p} cancion=${editar} cerrar=${() => setEditar(null)} guardado=${async () => { setEditar(null); await c.recargar(); }} />`}
  </div>`;
}

function FormCancion({ d, p, cancion, cerrar, guardado }) {
  const nueva = !cancion.id;
  const [f, setF] = useState({
    titulo: cancion.titulo || '', autor: cancion.autor || '', tono: cancion.tono || '', letra: cancion.letra || '', enlace: cancion.enlace || '',
    bpm: cancion.bpm || '', compas: cancion.compas || '', capo: cancion.capo || 0, notas: cancion.notas || '',
    sincronia: cancion.sincronia || null, duracion: cancion.duracion || null,
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const fuentes = enlacesCancion(f);
  const inicial = useRef(JSON.stringify(f));
  const cerrarSeguro = async () => {
    if (JSON.stringify(f) !== inicial.current && !(await confirmar('Hay cambios sin guardar. ¿Cerrar sin guardar?', { si: 'Cerrar sin guardar' }))) return;
    cerrar();
  };

  // Al pegar desde Cifra Club o letras.com (acordes encima de la letra), se convierte solo.
  const alPegar = (e) => {
    const pegado = e.clipboardData?.getData('text/plain');
    if (!pegado || esChordPro(pegado) || !tieneAcordesEncima(pegado)) return;
    e.preventDefault();
    const el = e.target;
    const convertido = prepararTexto(pegado);
    const letra = el.value.slice(0, el.selectionStart) + convertido + el.value.slice(el.selectionEnd);
    setF((x) => ({ ...x, letra, tono: x.tono || adivinarTono(convertido) }));
    toast('Acordes convertidos: quedaron sobre la letra y con sus secciones.');
  };
  const convertir = () => {
    const letra = prepararTexto(f.letra);
    setF({ ...f, letra, tono: f.tono || adivinarTono(letra) });
  };

  const guardar = async (e) => {
    e.preventDefault();
    const letra = prepararTexto(f.letra);
    const fila = {
      titulo: f.titulo.trim(), autor: f.autor.trim() || null, tono: f.tono || adivinarTono(letra) || null, letra,
      enlace: f.enlace.trim() || null, bpm: f.bpm ? +f.bpm : null, compas: f.compas || null, capo: +f.capo || 0,
      notas: f.notas.trim() || null, sincronia: f.sincronia || null, duracion: f.duracion || null, editado_en: new Date().toISOString(),
    };
    const ok = await ejecutar(() => nueva ? sb.from('canciones').insert({ ...fila, creado_por: d.yo.id }) : sb.from('canciones').update(fila).eq('id', cancion.id),
      nueva ? 'Canción agregada.' : 'Canción guardada.');
    if (ok) guardado();
  };
  const borrar = async () => {
    if (!await confirmar(`¿Borrar «${cancion.titulo}» del repertorio? Se quitará también de las listas de los cultos.`)) return;
    const ok = await ejecutar(() => sb.from('canciones').delete().eq('id', cancion.id), 'Canción borrada.');
    if (ok) guardado();
  };
  const sinConvertir = !esChordPro(f.letra) && tieneAcordesEncima(f.letra);

  return html`<${Modal} titulo=${nueva ? 'Nueva canción' : 'Editar canción'} cerrar=${cerrarSeguro}>
    <form class="formulario formulario--plano form-cancion" onSubmit=${guardar}>
      <div class="fila-campos">
        <${Campo} id="ca-titulo" etiqueta="Título" ancho="2 1 14rem"><input id="ca-titulo" required maxlength="150" value=${f.titulo} onInput=${set('titulo')} /><//>
        <${Campo} id="ca-autor" etiqueta="Autor o grupo" ancho="1 1 10rem"><input id="ca-autor" maxlength="120" value=${f.autor} onInput=${set('autor')} /><//>
      </div>
      <${CargaAutomatica} f=${f} setF=${setF} />
      <div class="fila-campos">
        <${Campo} id="ca-tono" etiqueta="Tono original" ancho="1 1 7rem">
          <select id="ca-tono" value=${f.tono} onChange=${set('tono')}><option value="">Detectar</option>${TONOS.map((t) => html`<option value=${t}>${t}</option>`)}</select><//>
        <${Campo} id="ca-bpm" etiqueta="Tempo (BPM)" ancho="1 1 6rem"><input id="ca-bpm" type="number" min="30" max="300" inputmode="numeric" value=${f.bpm} onInput=${set('bpm')} /><//>
        <${Campo} id="ca-compas" etiqueta="Compás" ancho="1 1 6rem">
          <select id="ca-compas" value=${f.compas} onChange=${set('compas')}><option value="">—</option>${['4/4', '3/4', '6/8', '2/4', '12/8'].map((t) => html`<option value=${t}>${t}</option>`)}</select><//>
        <${Campo} id="ca-capo" etiqueta="Cejilla" ancho="1 1 6rem">
          <select id="ca-capo" value=${f.capo} onChange=${set('capo')}>${Array.from({ length: 12 }, (_, i) => html`<option value=${i}>${i ? `Traste ${i}` : 'Sin cejilla'}</option>`)}</select><//>
      </div>

      <div class="fuentes-acordes">
        <span>¿No la tienes? Ábrela, copia los acordes y pégalos abajo:</span>
        <a href=${fuentes.acordes} target="_blank" rel="noopener">Cifra Club (acordes)</a>
        <a href=${fuentes.letra} target="_blank" rel="noopener">letras.com (letra)</a>
      </div>

      <div class="editor-cancion">
        <${Campo} id="ca-letra" etiqueta="Letra y acordes" ayuda="Pega tal como sale en Cifra Club (acordes encima de la letra): se acomoda solo. También acepta ChordPro: [G]palabra y {comment: Coro}.">
          <textarea id="ca-letra" class="editor-cancion__texto" rows="18" maxlength="20000" spellcheck="false" value=${f.letra} onInput=${set('letra')} onPaste=${alPegar}></textarea><//>
        <div class="editor-cancion__vista" aria-label="Vista previa">
          <span class="editor-cancion__etiqueta">Vista previa</span>
          <div class="vista-partitura"><${Partitura} texto=${prepararTexto(f.letra)} tonoOriginal=${f.tono} /></div>
        </div>
      </div>
      ${sinConvertir && html`<p class="aviso-convertir">El texto tiene acordes encima de la letra. <button type="button" class="boton boton--borde-oscuro mini" onClick=${convertir}>Acomodar acordes</button> (también se hace solo al guardar).</p>`}

      <${Campo} id="ca-notas" etiqueta="Notas para el equipo" ayuda="Ej.: «Coro 2 veces al final», «Entra solo piano».">
        <input id="ca-notas" maxlength="1000" value=${f.notas} onInput=${set('notas')} /><//>
      <${Campo} id="ca-enlace" etiqueta="Enlace de referencia (YouTube, Spotify…)"><input id="ca-enlace" type="url" maxlength="500" value=${f.enlace} onInput=${set('enlace')} /><//>
      <div class="acciones-form">
        <button class="boton boton--principal" type="submit">${nueva ? 'Agregar' : 'Guardar'}</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrarSeguro}>Cancelar</button>
        ${!nueva && p.admin || (!nueva && p.gestiona(p.clave('alabanza'))) ? html`<button class="boton boton--peligro" type="button" onClick=${borrar}>Borrar</button>` : ''}
      </div>
    </form>
  <//>`;
}
