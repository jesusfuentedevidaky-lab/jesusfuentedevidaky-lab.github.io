// Biblia de estudio Reina-Valera 1960: lector por capítulos, búsqueda, subrayados, notas y plan de lectura.
// El texto llega en el momento desde API.Bible (licencia de Sociedades Bíblicas Unidas) a través de la
// función «biblia» de la base de datos; aquí solo se guardan las notas, subrayados y capítulos leídos.
import { html, useState, useEffect, toast, avisar, Cargando, Modal, Subpestanas } from './ui.js';
import { sb, mensajeError } from '../conexion.js';

// [código USFM, nombre en la RVR1960, capítulos]
export const LIBROS = [
  ['GEN', 'Génesis', 50], ['EXO', 'Éxodo', 40], ['LEV', 'Levítico', 27], ['NUM', 'Números', 36], ['DEU', 'Deuteronomio', 34],
  ['JOS', 'Josué', 24], ['JDG', 'Jueces', 21], ['RUT', 'Rut', 4], ['1SA', '1 Samuel', 31], ['2SA', '2 Samuel', 24],
  ['1KI', '1 Reyes', 22], ['2KI', '2 Reyes', 25], ['1CH', '1 Crónicas', 29], ['2CH', '2 Crónicas', 36], ['EZR', 'Esdras', 10],
  ['NEH', 'Nehemías', 13], ['EST', 'Ester', 10], ['JOB', 'Job', 42], ['PSA', 'Salmos', 150], ['PRO', 'Proverbios', 31],
  ['ECC', 'Eclesiastés', 12], ['SNG', 'Cantares', 8], ['ISA', 'Isaías', 66], ['JER', 'Jeremías', 52], ['LAM', 'Lamentaciones', 5],
  ['EZK', 'Ezequiel', 48], ['DAN', 'Daniel', 12], ['HOS', 'Oseas', 14], ['JOL', 'Joel', 3], ['AMO', 'Amós', 9],
  ['OBA', 'Abdías', 1], ['JON', 'Jonás', 4], ['MIC', 'Miqueas', 7], ['NAM', 'Nahúm', 3], ['HAB', 'Habacuc', 3],
  ['ZEP', 'Sofonías', 3], ['HAG', 'Hageo', 2], ['ZEC', 'Zacarías', 14], ['MAL', 'Malaquías', 4],
  ['MAT', 'Mateo', 28], ['MRK', 'Marcos', 16], ['LUK', 'Lucas', 24], ['JHN', 'Juan', 21], ['ACT', 'Hechos', 28],
  ['ROM', 'Romanos', 16], ['1CO', '1 Corintios', 16], ['2CO', '2 Corintios', 13], ['GAL', 'Gálatas', 6], ['EPH', 'Efesios', 6],
  ['PHP', 'Filipenses', 4], ['COL', 'Colosenses', 4], ['1TH', '1 Tesalonicenses', 5], ['2TH', '2 Tesalonicenses', 3],
  ['1TI', '1 Timoteo', 6], ['2TI', '2 Timoteo', 4], ['TIT', 'Tito', 3], ['PHM', 'Filemón', 1], ['HEB', 'Hebreos', 13],
  ['JAS', 'Santiago', 5], ['1PE', '1 Pedro', 5], ['2PE', '2 Pedro', 3], ['1JN', '1 Juan', 5], ['2JN', '2 Juan', 1],
  ['3JN', '3 Juan', 1], ['JUD', 'Judas', 1], ['REV', 'Apocalipsis', 22],
];
const AT = 39;
const TOTAL_CAPITULOS = LIBROS.reduce((s, l) => s + l[2], 0);   // 1189
const libro = (id) => LIBROS.find((l) => l[0] === id);
const nombreLibro = (id) => libro(id)?.[1] || id;
export const refLibro = (id) => (id === 'PSA' ? 'Salmo' : nombreLibro(id));   // para citas: «Salmo 23:1»
const COLORES = [['amarillo', 'Amarillo'], ['verde', 'Verde'], ['azul', 'Azul'], ['rosa', 'Rosa']];
const sinTildes = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// «Juan 3:16», «1 co 13», «sal 23» → { id, cap, vers }
export function leerCita(texto) {
  const m = sinTildes(texto).replace(/\s+/g, ' ').match(/^([1-3]?\s?[a-zñ]+)\.?\s+(\d{1,3})(?:\s*[:.]\s*(\d{1,3}))?/);
  if (!m) return null;
  const nombre = m[1].replace(/^([1-3])\s?/, '$1 ');
  const opciones = LIBROS.filter((l) => sinTildes(l[1]).startsWith(nombre) || (nombre === 'salmo' && l[0] === 'PSA'));
  if (opciones.length === 0) return null;
  const [id, , caps] = opciones[0];
  const cap = Number(m[2]);
  if (cap < 1 || cap > caps) return null;
  return { id, cap, vers: m[3] ? Number(m[3]) : null };
}
const leerRuta = (ruta) => {
  const [id, cap, vers] = ruta;
  const l = libro(id);
  if (!l) return null;
  const c = Math.min(Math.max(Number(cap) || 1, 1), l[2]);
  return { id, cap: c, vers: Number(vers) || null };
};
// La app «Biblia» (YouVersion): versión 149 = RVR1960. En el celular abre la app si está instalada.
const enlaceApp = (id, cap, vers) => `https://www.bible.com/es/bible/149/${id}.${cap}${vers ? `.${vers}` : ''}.RVR1960`;
const enlaceGateway = (id, cap) => `https://www.biblegateway.com/passage/?search=${encodeURIComponent(`${id === 'PSA' ? 'Salmos' : nombreLibro(id)} ${cap}`)}&version=RVR1960`;

// ---------- Convertir el JSON de API.Bible en versículos ----------
function versiculosDe(contenido) {
  const vers = new Map();         // número → { n, texto, parrafo, titulo }
  let titulo = null;
  let nuevoParrafo = true;
  const recorrer = (nodo) => {
    if (Array.isArray(nodo)) { nodo.forEach(recorrer); return; }
    if (!nodo || typeof nodo !== 'object') return;
    if (nodo.type === 'text' && nodo.attrs?.verseId) {
      const n = Number(nodo.attrs.verseId.split('.')[2]);
      if (!vers.has(n)) { vers.set(n, { n, texto: '', parrafo: nuevoParrafo, titulo }); titulo = null; nuevoParrafo = false; }
      vers.get(n).texto += nodo.text;
      return;
    }
    if (nodo.items) recorrer(nodo.items);
  };
  for (const bloque of contenido || []) {
    const estilo = bloque.attrs?.style || '';
    if (/^(s\d?|ms\d?|mr|d|sp)$/.test(estilo)) {
      const t = [];
      const juntar = (x) => { if (Array.isArray(x)) x.forEach(juntar); else if (x?.type === 'text') t.push(x.text); else if (x?.items) juntar(x.items); };
      juntar(bloque.items);
      if (t.join('').trim()) titulo = t.join('').trim();
      continue;
    }
    nuevoParrafo = true;
    recorrer(bloque.items);
  }
  return [...vers.values()].map((v) => ({ ...v, texto: v.texto.replace(/\s+/g, ' ').trim() })).sort((a, b) => a.n - b.n);
}

const cacheCap = new Map();
export async function pedirCapitulo(id, cap) {
  const clave = `${id}.${cap}`;
  if (cacheCap.has(clave)) return cacheCap.get(clave);
  const ruta = `chapters/${clave}?content-type=json&include-notes=false&include-titles=true&include-chapter-numbers=false&include-verse-numbers=false&include-verse-spans=false`;
  const { data, error } = await sb.rpc('biblia', { ruta });
  if (error) throw error;
  const r = { versiculos: versiculosDe(data?.data?.content), copyright: data?.data?.copyright || '' };
  if (r.versiculos.length === 0) throw new Error('El capítulo llegó vacío. Inténtalo de nuevo.');
  cacheCap.set(clave, r);
  return r;
}

// ---------- Selector de libro y capítulo ----------
function ElegirPasaje({ actual, ir, cerrar }) {
  const [elegido, setElegido] = useState(actual.id);
  const l = libro(elegido);
  const grupo = (desde, hasta, t) => html`<fieldset class="libros"><legend>${t}</legend>
    ${LIBROS.slice(desde, hasta).map(([id, n]) => html`<button key=${id} type="button" class=${`libros__uno ${id === elegido ? 'libros__uno--activo' : ''}`} onClick=${() => setElegido(id)}>${n}</button>`)}</fieldset>`;
  return html`<${Modal} titulo="Elegir libro y capítulo" cerrar=${cerrar}>
    <div class="elegir-pasaje">
      <div class="elegir-pasaje__libros">${grupo(0, AT, 'Antiguo Testamento')}${grupo(AT, LIBROS.length, 'Nuevo Testamento')}</div>
      <div class="elegir-pasaje__caps">
        <h3>${l[1]}</h3>
        <div class="capitulos">${Array.from({ length: l[2] }, (_, i) => html`<button key=${i} type="button" class="capitulos__uno"
          onClick=${() => { ir(elegido, i + 1); cerrar(); }}>${i + 1}</button>`)}</div>
      </div>
    </div>
  <//>`;
}

// ---------- Lector ----------
function Lector({ d, pos, ir, conectada, notas, guardarNota, leidos, marcarLeido }) {
  const [cap, setCap] = useState({ cargando: true });
  const [sel, setSel] = useState([]);                 // números de versículo seleccionados
  const [notaAbierta, setNotaAbierta] = useState(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [letra, setLetra] = useState(() => Number(localStorage.getItem('biblia-letra')) || 1.15);
  const l = libro(pos.id);
  const nom = pos.id === 'PSA' ? 'Salmo' : l[1];   // «Salmo 23», como se cita en español
  const leido = leidos.has(`${pos.id}.${pos.cap}`);

  useEffect(() => {
    setSel([]);
    if (!conectada) { setCap({ cargando: false }); return; }
    let vivo = true;
    setCap({ cargando: true });
    pedirCapitulo(pos.id, pos.cap).then((r) => vivo && setCap(r)).catch((e) => vivo && setCap({ error: mensajeError(e) }));
    localStorage.setItem('biblia-ultimo', `${pos.id}/${pos.cap}`);
    return () => { vivo = false; };
  }, [pos.id, pos.cap, conectada]);
  useEffect(() => {
    if (pos.vers && cap.versiculos) {
      const el = document.getElementById(`v${pos.vers}`);
      if (el) { el.scrollIntoView({ block: 'center' }); setSel([pos.vers]); }
    }
  }, [cap.versiculos, pos.vers]);
  useEffect(() => { localStorage.setItem('biblia-letra', String(letra)); }, [letra]);

  const anterior = () => { if (pos.cap > 1) ir(pos.id, pos.cap - 1); else { const i = LIBROS.indexOf(l); if (i > 0) ir(LIBROS[i - 1][0], LIBROS[i - 1][2]); } };
  const siguiente = () => { if (pos.cap < l[2]) ir(pos.id, pos.cap + 1); else { const i = LIBROS.indexOf(l); if (i < LIBROS.length - 1) ir(LIBROS[i + 1][0], 1); } };
  const alternar = (n) => setSel((s) => (s.includes(n) ? s.filter((x) => x !== n) : [...s, n].sort((a, b) => a - b)));
  const rango = (lista) => {
    const partes = [];
    for (let i = 0; i < lista.length; i++) {
      let j = i;
      while (j + 1 < lista.length && lista[j + 1] === lista[j] + 1) j++;
      partes.push(i === j ? `${lista[i]}` : `${lista[i]}-${lista[j]}`);
      i = j;
    }
    return partes.join(',');
  };
  const citaSel = () => `${nom} ${pos.cap}:${rango(sel)}`;
  const textoSel = () => sel.map((n) => cap.versiculos.find((v) => v.n === n)?.texto).join(' ');
  const copiar = async () => {
    const t = `«${textoSel()}» — ${citaSel()} (RVR1960)`;
    try { await navigator.clipboard.writeText(t); toast('Versículo copiado.'); } catch { window.prompt('Copia el versículo:', t); }
  };
  const compartir = () => {
    sessionStorage.setItem('compartir-versiculo', JSON.stringify({ texto: textoSel(), cita: citaSel(), ruta: `${pos.id}/${pos.cap}/${sel[0]}` }));
    location.hash = 'comunidad';
  };
  const colorear = async (color) => {
    for (const n of sel) {
      const actual = notas.get(`${pos.id}.${pos.cap}.${n}`);
      await guardarNota({ libro: pos.id, capitulo: pos.cap, versiculo: n, color: actual?.color === color ? null : color, nota: actual?.nota || null });
    }
    setSel([]);
  };

  return html`<div class="lector">
    <div class="lector__barra">
      <button class="lector__pasaje" onClick=${() => setEligiendo(true)} aria-haspopup="dialog">${nom} ${pos.cap}</button>
      <div class="lector__letra" role="group" aria-label="Tamaño de letra">
        <button onClick=${() => setLetra(Math.max(0.95, +(letra - 0.1).toFixed(2)))} aria-label="Letra más pequeña">A−</button>
        <button onClick=${() => setLetra(Math.min(1.75, +(letra + 0.1).toFixed(2)))} aria-label="Letra más grande">A+</button>
      </div>
    </div>

    ${!conectada ? html`<div class="lector__sin-conexion">
        <p>Lee ${nom} ${pos.cap} en la Reina-Valera 1960. En el celular se abre la app «Biblia» si la tienes instalada.</p>
        <div class="fila-botones">
          <a class="boton boton--principal" href=${enlaceApp(pos.id, pos.cap, pos.vers)} target="_blank" rel="noopener">Leer ${nom} ${pos.cap} en la app Biblia</a>
          <a class="boton boton--borde-oscuro" href=${enlaceGateway(pos.id, pos.cap)} target="_blank" rel="noopener">Leer en BibleGateway</a>
        </div>
        <p class="vista__sub">Al terminar, marca el capítulo como leído. Tus notas y tu plan de lectura se guardan aquí.</p></div>`
      : cap.cargando ? html`<${Cargando} texto="Abriendo el capítulo…" />`
      : cap.error ? html`<div class="lector__sin-conexion"><p>${cap.error}</p>
          <a class="boton boton--borde-oscuro" href=${enlaceGateway(pos.id, pos.cap)} target="_blank" rel="noopener">Leerlo en BibleGateway</a></div>`
      : html`<article class="texto-biblico" style=${`--letra:${letra}rem`} lang="es" aria-label=${`${nom} capítulo ${pos.cap}`}>
          <h2 class="texto-biblico__cap"><span>${l[1]}</span>${pos.cap}</h2>
          ${cap.versiculos.map((v) => {
            const nota = notas.get(`${pos.id}.${pos.cap}.${v.n}`);
            return html`${v.titulo && html`<h3 class="texto-biblico__titulo" key=${`t${v.n}`}>${v.titulo}</h3>`}
              ${v.parrafo && v.n !== 1 && !v.titulo && html`<span class="texto-biblico__parrafo" key=${`p${v.n}`}></span>`}
              <span key=${v.n} id=${`v${v.n}`} role="button" tabindex="0" aria-pressed=${sel.includes(v.n)}
                class=${`vers ${nota?.color ? `vers--${nota.color}` : ''} ${sel.includes(v.n) ? 'vers--sel' : ''}`}
                onClick=${() => alternar(v.n)} onKeyDown=${(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), alternar(v.n))}>
                <sup>${v.n}</sup>${v.texto}${nota?.nota && html`<button class="vers__nota" aria-label=${`Ver tu nota del versículo ${v.n}`}
                  onClick=${(e) => { e.stopPropagation(); setNotaAbierta(v.n); }}>✎</button>`}
              </span> `;
          })}
          <p class="texto-biblico__derechos">${cap.copyright || 'Reina-Valera 1960 © Sociedades Bíblicas en América Latina, 1960. Renovado © Sociedades Bíblicas Unidas, 1988.'}</p>
        </article>`}

    <div class="lector__pie">
      <button class="boton boton--borde-oscuro" onClick=${anterior} disabled=${pos.id === 'GEN' && pos.cap === 1}>Capítulo anterior</button>
      <button class=${`boton ${leido ? 'boton--borde-oscuro' : 'boton--principal'}`} onClick=${() => marcarLeido(pos.id, pos.cap, !leido)}>
        ${leido ? 'Leído ✓ (desmarcar)' : 'Marcar como leído'}</button>
      <button class="boton boton--borde-oscuro" onClick=${siguiente} disabled=${pos.id === 'REV' && pos.cap === 22}>Capítulo siguiente</button>
    </div>

    ${sel.length > 0 && cap.versiculos && html`<div class="acciones-vers" role="toolbar" aria-label=${`Acciones para ${citaSel()}`}>
      <b>${citaSel()}</b>
      <div class="acciones-vers__colores">${COLORES.map(([c, n]) => html`<button key=${c} class=${`muestra muestra--${c}`} onClick=${() => colorear(c)} aria-label=${`Subrayar en ${n.toLowerCase()}`} title=${n}></button>`)}</div>
      ${sel.length === 1 && html`<button class="boton boton--borde-oscuro mini" onClick=${() => setNotaAbierta(sel[0])}>Nota</button>`}
      <button class="boton boton--borde-oscuro mini" onClick=${copiar}>Copiar</button>
      <button class="boton boton--borde-oscuro mini" onClick=${compartir}>Compartir en Comunidad</button>
      <button class="enlace mini" onClick=${() => setSel([])}>Cerrar</button>
    </div>`}

    ${notaAbierta && html`<${EditarNota} cita=${`${nom} ${pos.cap}:${notaAbierta}`} texto=${cap.versiculos?.find((v) => v.n === notaAbierta)?.texto}
      nota=${notas.get(`${pos.id}.${pos.cap}.${notaAbierta}`)} cerrar=${() => setNotaAbierta(null)}
      guardar=${async (texto) => { const a = notas.get(`${pos.id}.${pos.cap}.${notaAbierta}`);
        const ok = await guardarNota({ libro: pos.id, capitulo: pos.cap, versiculo: notaAbierta, color: a?.color || null, nota: texto || null });
        if (ok) { setNotaAbierta(null); setSel([]); } }} />`}
    ${eligiendo && html`<${ElegirPasaje} actual=${pos} ir=${ir} cerrar=${() => setEligiendo(false)} />`}
  </div>`;
}

function EditarNota({ cita, texto, nota, cerrar, guardar }) {
  const [t, setT] = useState(nota?.nota || '');
  return html`<${Modal} titulo=${`Nota en ${cita}`} cerrar=${cerrar}>
    <form class="formulario" onSubmit=${(e) => { e.preventDefault(); guardar(t.trim()); }}>
      ${texto && html`<blockquote class="nota__versiculo">${texto}</blockquote>`}
      <label for="nota-texto">Lo que Dios te habla en este versículo</label>
      <textarea id="nota-texto" rows="6" maxlength="4000" value=${t} onInput=${(e) => setT(e.target.value)}></textarea>
      <p class="vista__sub">Solo tú puedes ver tus notas.</p>
      <div class="fila-botones"><button class="boton boton--principal">Guardar nota</button>
        ${nota?.nota && html`<button type="button" class="boton boton--peligro" onClick=${() => guardar('')}>Borrar nota</button>`}</div>
    </form>
  <//>`;
}

// ---------- Búsqueda ----------
function Buscar({ conectada, ir }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [cargando, setCargando] = useState(false);
  const buscar = async (e) => {
    e.preventDefault();
    const t = q.trim();
    if (!t) return;
    const c = leerCita(t);
    if (c) { ir(c.id, c.cap, c.vers); return; }
    if (!conectada) { avisar('La búsqueda por palabras funciona cuando la Biblia esté conectada. Escribe una cita, por ejemplo «Juan 3:16».'); return; }
    setCargando(true);
    const { data, error } = await sb.rpc('biblia', { ruta: `search?query=${encodeURIComponent(t)}&limit=30&sort=canonical` });
    setCargando(false);
    if (error) { avisar(mensajeError(error)); return; }
    const vs = data?.data?.verses || [];
    const ps = (data?.data?.passages || []).map((p) => ({ id: p.id, reference: p.reference, text: (p.content || '').replace(/<[^>]+>/g, ' ') }));
    setRes([...vs, ...ps]);
  };
  return html`<div class="bloque buscar-biblia">
    <form class="buscar-biblia__form" onSubmit=${buscar} role="search">
      <label class="solo-lectores" for="buscar-biblia">Buscar en la Biblia</label>
      <input id="buscar-biblia" type="search" value=${q} onInput=${(e) => setQ(e.target.value)} placeholder="Juan 3:16, Salmo 23 o una palabra: gracia" />
      <button class="boton boton--principal" disabled=${cargando}>${cargando ? 'Buscando…' : 'Buscar'}</button>
    </form>
    ${res && (res.length === 0 ? html`<p class="vacio">No se encontraron versículos con «${q}».</p>`
      : html`<ul class="resultados-biblia">${res.map((v) => {
          const [id, cap, vers] = (v.id || '').split('.');
          return html`<li key=${v.id}><button class="fila__abrir" onClick=${() => ir(id, Number(cap), Number(vers) || null)}>
            <b>${v.reference}</b><span>${v.text}</span></button></li>`;
        })}</ul>`)}
  </div>`;
}

// ---------- Plan de lectura ----------
function Plan({ leidos, ir }) {
  const hechos = leidos.size;
  const pct = Math.round((hechos / TOTAL_CAPITULOS) * 1000) / 10;
  const pendientes = [];
  for (const [id, , caps] of LIBROS) for (let c = 1; c <= caps && pendientes.length < 4; c++) if (!leidos.has(`${id}.${c}`)) pendientes.push([id, c]);
  const [abierto, setAbierto] = useState(null);
  return html`<div class="plan">
    <div class="bloque">
      <h2>La Biblia en un año</h2>
      <p>Leyendo entre 3 y 4 capítulos al día terminas la Biblia en un año. Marca cada capítulo como leído al terminarlo.</p>
      <div class="progreso" role="progressbar" aria-valuemin="0" aria-valuemax=${TOTAL_CAPITULOS} aria-valuenow=${hechos} aria-label="Capítulos leídos">
        <span style=${`width:${pct}%`}></span></div>
      <p class="plan__cifra"><b>${hechos}</b> de ${TOTAL_CAPITULOS} capítulos leídos (${pct} %)</p>
      ${pendientes.length > 0 && html`<div><h3>Tu lectura de hoy</h3>
        <ul class="plan__hoy">${pendientes.map(([id, c]) => html`<li key=${id + c}><button class="boton boton--borde-oscuro mini" onClick=${() => ir(id, c)}>${refLibro(id)} ${c}</button></li>`)}</ul></div>`}
    </div>
    <div class="bloque">
      <h2>Avance por libro</h2>
      <ul class="plan__libros">${LIBROS.map(([id, n, caps]) => {
        let k = 0; for (let c = 1; c <= caps; c++) if (leidos.has(`${id}.${c}`)) k++;
        return html`<li key=${id}>
          <button class="plan__libro" aria-expanded=${abierto === id} onClick=${() => setAbierto(abierto === id ? null : id)}>
            <span>${n}</span><span class=${k === caps ? 'chip chip--lider' : 'chip'}>${k}/${caps}</span></button>
          ${abierto === id && html`<div class="capitulos capitulos--plan">${Array.from({ length: caps }, (_, i) => html`<button key=${i}
            class=${`capitulos__uno ${leidos.has(`${id}.${i + 1}`) ? 'capitulos__uno--leido' : ''}`} onClick=${() => ir(id, i + 1)}
            aria-label=${`${n} ${i + 1}${leidos.has(`${id}.${i + 1}`) ? ', leído' : ''}`}>${i + 1}</button>`)}</div>`}
        </li>`;
      })}</ul>
    </div>
  </div>`;
}

// ---------- Mis notas ----------
function MisNotas({ notas, ir, guardarNota }) {
  const [filtro, setFiltro] = useState('todas');
  const [cita, setCita] = useState('');
  const [texto, setTexto] = useState('');
  const [color, setColor] = useState('');
  const agregar = async (e) => {
    e.preventDefault();
    const c = leerCita(cita);
    if (!c || !c.vers) { avisar('Escribe la cita con capítulo y versículo, por ejemplo «Juan 3:16».'); return; }
    if (!texto.trim() && !color) { avisar('Escribe la nota o elige un color.'); return; }
    if (await guardarNota({ libro: c.id, capitulo: c.cap, versiculo: c.vers, color: color || null, nota: texto.trim() || null })) {
      toast(`Nota guardada en ${refLibro(c.id)} ${c.cap}:${c.vers}.`); setCita(''); setTexto(''); setColor('');
    }
  };
  const orden = (n) => LIBROS.findIndex((l) => l[0] === n.libro) * 1e6 + n.capitulo * 1e3 + n.versiculo;
  const lista = [...notas.values()].filter((n) => (filtro === 'notas' ? n.nota : filtro === 'todas' ? true : n.color === filtro)).sort((a, b) => orden(a) - orden(b));
  return html`<div class="plan">
    <form class="bloque formulario" onSubmit=${agregar}>
      <h2>Nueva nota</h2>
      <label for="nota-cita">Cita</label>
      <input id="nota-cita" value=${cita} onInput=${(e) => setCita(e.target.value)} placeholder="Juan 3:16" autocomplete="off" />
      <label for="nota-nueva">Lo que Dios te habla en este versículo</label>
      <textarea id="nota-nueva" rows="5" maxlength="4000" value=${texto} onInput=${(e) => setTexto(e.target.value)}></textarea>
      <fieldset class="nota__colores"><legend>Marcar con color (opcional)</legend>
        ${[['', 'Sin color'], ...COLORES].map(([c, n]) => html`<label key=${c || 'no'}><input type="radio" name="nota-color" checked=${color === c} onChange=${() => setColor(c)} />
          ${c ? html`<span class=${`muestra muestra--${c}`} aria-hidden="true"></span>` : ''} ${n}</label>`)}</fieldset>
      <p class="vista__sub">Solo tú puedes ver tus notas.</p>
      <button class="boton boton--principal">Guardar nota</button>
    </form>
    <div class="bloque">
    <h2>Mis notas y subrayados</h2>
    <div class="comunidad__filtro" role="group" aria-label="Filtrar">
      ${[['todas', 'Todo'], ['notas', 'Con nota'], ...COLORES].map(([id, t]) => html`<button key=${id} class=${`reaccion ${filtro === id ? 'reaccion--mia' : ''}`} aria-pressed=${filtro === id} onClick=${() => setFiltro(id)}>${t}</button>`)}
    </div>
    ${lista.length === 0 ? html`<p class="vacio">Todavía no tienes notas aquí. Escribe una a la izquierda con su cita.</p>`
      : html`<ul class="filas">${lista.map((n) => html`<li class="fila" key=${n.id}>
          <button class="fila__abrir" onClick=${() => ir(n.libro, n.capitulo, n.versiculo)}>
            ${n.color && html`<span class=${`muestra muestra--${n.color}`} aria-hidden="true"></span>`}
            <span class="fila__datos"><span class="fila__nombre">${refLibro(n.libro)} ${n.capitulo}:${n.versiculo}</span>
              ${n.nota && html`<span class="fila__detalle">${n.nota}</span>`}</span></button></li>`)}</ul>`}
  </div></div>`;
}

// ---------- Conectar (solo administrador) ----------
function ConectarBiblia({ listo }) {
  const [llave, setLlave] = useState('');
  const [guardando, setGuardando] = useState(false);
  const guardar = async (e) => {
    e.preventDefault();
    setGuardando(true);
    const { error } = await sb.rpc('guardar_llave_biblia', { llave });
    if (!error) {
      const prueba = await sb.rpc('biblia', { ruta: 'chapters/JHN.1?content-type=json&include-notes=false' });
      setGuardando(false);
      if (prueba.error) { avisar(`La llave se guardó, pero: ${mensajeError(prueba.error)}`); return; }
      setLlave(''); toast('Biblia conectada. ¡Ya se puede leer la RVR1960 en el panel!'); listo();
      return;
    }
    setGuardando(false);
    avisar(mensajeError(error));
  };
  return html`<details class="bloque conectar-biblia">
    <summary><b>Conectar la Biblia (solo administrador)</b></summary>
    <p>La Reina-Valera 1960 tiene derechos de autor (Sociedades Bíblicas Unidas). En noviembre de 2026 no estaba en los planes gratis de API.Bible ni de YouVersion. Si la iglesia consigue la licencia en API.Bible, pega aquí la llave y el texto se mostrará dentro del panel.</p>
    <ol class="pasos-config">
      <li>Pide la licencia de la RVR1960 para la iglesia escribiendo a support@api.bible.</li>
      <li>Cuando la aprueben, copia la API key de tu aplicación en <a href="https://scripture.api.bible" target="_blank" rel="noopener">API.Bible</a>.</li>
      <li>Pega la llave aquí. Se guarda cifrada y nadie más la ve.</li>
    </ol>
    <form class="buscar-biblia__form" onSubmit=${guardar}>
      <label class="solo-lectores" for="llave-biblia">API key de API.Bible</label>
      <input id="llave-biblia" type="password" autocomplete="off" value=${llave} onInput=${(e) => setLlave(e.target.value)} placeholder="Pega aquí la API key" />
      <button class="boton boton--principal" disabled=${guardando || llave.trim().length < 16}>${guardando ? 'Probando…' : 'Guardar y probar'}</button>
    </form>
  </details>`;
}

// ---------- Vista principal ----------
export function Biblia({ d, p, ruta }) {
  const pos = leerRuta(ruta) || leerRuta((localStorage.getItem('biblia-ultimo') || 'JHN/1').split('/')) || { id: 'JHN', cap: 1 };
  const [pestana, setPestana] = useState('leer');
  const [conectada, setConectada] = useState(null);
  const [notas, setNotas] = useState(new Map());
  const [leidos, setLeidos] = useState(new Set());
  const [error, setError] = useState(null);

  const revisar = () => sb.rpc('biblia_configurada').then(({ data, error: e }) => setConectada(e ? false : !!data));
  useEffect(() => {
    revisar();
    Promise.all([sb.from('biblia_notas').select('*'), sb.from('biblia_leidos').select('libro,capitulo')]).then(([n, l]) => {
      if (n.error || l.error) { setError(mensajeError(n.error || l.error)); return; }
      setNotas(new Map(n.data.map((x) => [`${x.libro}.${x.capitulo}.${x.versiculo}`, x])));
      setLeidos(new Set(l.data.map((x) => `${x.libro}.${x.capitulo}`)));
    });
  }, []);
  const ir = (id, cap, vers) => { setPestana('leer'); location.hash = `biblia/${id}/${cap}${vers ? `/${vers}` : ''}`; };

  const guardarNota = async (n) => {
    const clave = `${n.libro}.${n.capitulo}.${n.versiculo}`;
    const vacia = !n.color && !n.nota;
    const r = vacia
      ? await sb.from('biblia_notas').delete().match({ persona_id: d.yo.id, libro: n.libro, capitulo: n.capitulo, versiculo: n.versiculo })
      : await sb.from('biblia_notas').upsert({ ...n, persona_id: d.yo.id, editado_en: new Date().toISOString() }, { onConflict: 'persona_id,libro,capitulo,versiculo' }).select().single();
    if (r.error) { avisar(mensajeError(r.error)); return false; }
    setNotas((m) => { const x = new Map(m); if (vacia) x.delete(clave); else x.set(clave, r.data); return x; });
    return true;
  };
  const marcarLeido = async (libroId, cap, si) => {
    const clave = `${libroId}.${cap}`;
    const r = si ? await sb.from('biblia_leidos').upsert({ persona_id: d.yo.id, libro: libroId, capitulo: cap })
      : await sb.from('biblia_leidos').delete().match({ persona_id: d.yo.id, libro: libroId, capitulo: cap });
    if (r.error) { avisar(mensajeError(r.error)); return; }
    setLeidos((s) => { const x = new Set(s); if (si) x.add(clave); else x.delete(clave); return x; });
    if (si) toast(`${refLibro(libroId)} ${cap} marcado como leído.`);
  };

  return html`<section class="vista contenedor biblia">
    <header class="biblia__cabeza">
      <h1>Biblia de estudio</h1>
      <p class="vista__sub">Reina-Valera 1960. «Lámpara es a mis pies tu palabra, y lumbrera a mi camino.» — Salmo 119:105</p>
    </header>
    ${error && html`<p class="mensaje mensaje--error">${error}</p>`}
    ${p.admin && conectada === false && html`<${ConectarBiblia} listo=${revisar} />`}
    <${Subpestanas} actual=${pestana} cambiar=${setPestana}
      pestanas=${[{ id: 'leer', texto: 'Leer' }, { id: 'buscar', texto: 'Buscar' }, { id: 'notas', texto: 'Mis notas' }, { id: 'plan', texto: 'Plan de lectura' }]} />
    ${conectada === null ? html`<${Cargando} />`
      : pestana === 'buscar' ? html`<${Buscar} conectada=${conectada} ir=${ir} />`
      : pestana === 'notas' ? html`<${MisNotas} notas=${notas} ir=${ir} guardarNota=${guardarNota} />`
      : pestana === 'plan' ? html`<${Plan} leidos=${leidos} ir=${ir} />`
      : html`<${Lector} d=${d} pos=${pos} ir=${ir} conectada=${conectada} notas=${notas} guardarNota=${guardarNota} leidos=${leidos} marcarLeido=${marcarLeido} />`}
  </section>`;
}
