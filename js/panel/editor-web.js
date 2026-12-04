// Editor web (pastor, pastora, admin): cambiar los textos de la página pública.
// Lee la propia index.html para saber qué textos hay (data-texto) y cuál es el original;
// guarda solo los cambiados en la tabla textos_web. Los versículos y los horarios no se editan aquí.
import { html, useState, useConsulta, datosDe, Cargando, ErrorCarga, toast, avisar, confirmar } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { CultosPublicos } from './cultos.js';

const GRUPOS = {
  header: 'Encabezado', nav: 'Menú de arriba', portada: 'Portada', jesus: 'Conoce a Jesús',
  visita: 'Tu primera visita', esperar: 'Qué esperar', palabra: 'La invitación de Jesús',
  ministerios: 'Ministerios y «Quiero servir»', oracion: 'Oración', ofrendas: 'Ofrendas',
  visitanos: 'Cómo llegar', footer: 'Pie de página',
};
const TIPO = { h1: 'Título principal', h2: 'Título', h3: 'Subtítulo', p: 'Texto', a: 'Botón o enlace', button: 'Botón',
  label: 'Pregunta del formulario', span: 'Texto', small: 'Texto pequeño', b: 'Inicio en negrita', li: 'Renglón' };
const limpio = (t) => t.replace(/\s+/g, ' ').trim();

async function cargar() {
  const [pagina, guardados] = await Promise.all([
    fetch(`index.html?editor=${Date.now()}`, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error('No se pudo leer la página.'); return r.text(); }),
    sb.from('textos_web').select('clave,valor'),
  ]);
  const doc = new DOMParser().parseFromString(pagina, 'text/html');
  const items = [...doc.querySelectorAll('[data-texto]')].map((el) => ({
    clave: el.dataset.texto, original: limpio(el.textContent), tipo: TIPO[el.tagName.toLowerCase()] || 'Texto',
    grupo: el.dataset.texto.replace(/-[0-9a-z]+$/, ''),
  }));
  const vistos = new Set();
  const unicos = items.filter((x) => !vistos.has(x.clave) && vistos.add(x.clave));
  return { items: unicos, guardado: Object.fromEntries(datosDe(guardados).map((r) => [r.clave, r.valor])) };
}

export function EditorWeb() {
  const c = useConsulta(cargar, []);
  const [buscar, setBuscar] = useState('');
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} texto="Leyendo la página…" />`;
  const { items, guardado } = c.datos;
  const q = limpio(buscar).toLowerCase();
  const visibles = q ? items.filter((x) => (guardado[x.clave] || x.original).toLowerCase().includes(q) || x.original.toLowerCase().includes(q)) : items;
  const grupos = [...new Set(visibles.map((x) => x.grupo))];
  const cambiados = items.filter((x) => guardado[x.clave] !== undefined).length;

  return html`<section class="vista contenedor">
    <h1>Editor web</h1>
    <p class="vista__sub">Cambia los textos de la página pública de la iglesia. Lo que guardes se ve al momento para todos.
      <a class="enlace" href="./" target="_blank" rel="noopener">Ver la página</a></p>
    <${CultosPublicos} />
    <div class="bloque">
      <h2>Textos de la página</h2>
      <p class="ayuda">Escribe el texto como quieras que se vea. «Volver al original» deshace tus cambios en ese texto.
        Los versículos no se editan aquí para que siempre sean de la Reina-Valera 1960 al pie de la letra.
        ${cambiados > 0 && html` Has cambiado ${cambiados} ${cambiados === 1 ? 'texto' : 'textos'}.`}</p>
      <div class="campo editor-web__buscar"><label for="ew-buscar">Buscar un texto</label>
        <input id="ew-buscar" type="search" value=${buscar} placeholder="Por ejemplo: Te esperamos" onInput=${(e) => setBuscar(e.target.value)} /></div>
      ${grupos.length === 0 && html`<p class="vacio">Ningún texto coincide con «${buscar}».</p>`}
      ${grupos.map((g) => html`<${Grupo} key=${g + q} titulo=${GRUPOS[g] || g} items=${visibles.filter((x) => x.grupo === g)}
        guardado=${guardado} recargar=${c.recargar} />`)}
    </div>
  </section>`;
}

function Grupo({ titulo, items, guardado, recargar }) {
  const actual = (x) => guardado[x.clave] ?? x.original;
  const [f, setF] = useState(() => Object.fromEntries(items.map((x) => [x.clave, actual(x)])));
  const [guardando, setGuardando] = useState(false);
  const pendientes = items.filter((x) => limpio(f[x.clave] || '') !== actual(x));

  const guardar = async (e) => {
    e.preventDefault();
    const vacios = pendientes.filter((x) => !limpio(f[x.clave] || ''));
    if (vacios.length) return avisar('Hay un texto vacío. Escribe algo o usa «Volver al original».');
    setGuardando(true);
    try {
      const volver = pendientes.filter((x) => limpio(f[x.clave]) === x.original).map((x) => x.clave);
      const nuevos = pendientes.filter((x) => limpio(f[x.clave]) !== x.original).map((x) => ({ clave: x.clave, valor: limpio(f[x.clave]) }));
      if (nuevos.length) { const r = await sb.from('textos_web').upsert(nuevos, { onConflict: 'clave' }); if (r.error) throw r.error; }
      if (volver.length) { const r = await sb.from('textos_web').delete().in('clave', volver); if (r.error) throw r.error; }
      toast(`${titulo}: cambios guardados en la página.`);
      await recargar();
    } catch (err) { avisar(mensajeError(err)); } finally { setGuardando(false); }
  };
  const original = async (x) => {
    if (!await confirmar(`¿Volver al texto original?\n«${x.original}»`)) return;
    try { const r = await sb.from('textos_web').delete().eq('clave', x.clave); if (r.error) throw r.error; toast('Texto original restaurado.'); await recargar(); }
    catch (err) { avisar(mensajeError(err)); }
  };

  return html`<form class="editor-web__grupo" onSubmit=${guardar}>
    <h3>${titulo}</h3>
    ${items.map((x) => {
      const largo = x.original.length > 60 || (f[x.clave] || '').length > 60;
      const id = `ew-${x.clave}`;
      return html`<div class="campo editor-web__texto" key=${x.clave}>
        <label for=${id}>${x.tipo}${guardado[x.clave] !== undefined && html` <span class="chip chip--lider">Cambiado</span>`}</label>
        ${largo
          ? html`<textarea id=${id} rows="3" maxlength="2000" value=${f[x.clave]} onInput=${(e) => setF({ ...f, [x.clave]: e.target.value })}></textarea>`
          : html`<input id=${id} maxlength="2000" value=${f[x.clave]} onInput=${(e) => setF({ ...f, [x.clave]: e.target.value })} />`}
        ${guardado[x.clave] !== undefined && html`<p class="ayuda">Original: «${x.original}» <button class="enlace" type="button" onClick=${() => original(x)}>Volver al original</button></p>`}
      </div>`;
    })}
    <div class="acciones-form"><button class="boton boton--principal" type="submit" disabled=${!pendientes.length || guardando}>
      ${guardando ? 'Guardando…' : pendientes.length ? `Guardar cambios (${pendientes.length})` : 'Sin cambios'}</button></div>
  </form>`;
}
