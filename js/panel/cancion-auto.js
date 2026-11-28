// Cargar una canción sola. Con el título y el grupo:
//  1) trae la letra con el segundo en que se canta cada línea (LRCLIB) y la separa en partes,
//  2) escucha la muestra de 30 s (iTunes o Deezer) para sacar el tono, el tempo y el compás,
//  3) si se escucha la canción completa (pestaña de YouTube, micrófono o archivo), pone
//     los acordes sobre cada línea.
import { html, useState, useRef, useEffect, toast, confirmar } from './ui.js';
import {
  buscarLetras, buscarMuestras, mejoresMuestras, versionPreferida, mismoGrupo, descargarAudio, decodificar, analizarEnSegundoPlano,
  empezarEscucha, puedeEscucharPestana, puedeUsarMicrofono,
} from '../audio/fuentes.js';
import { armarPartitura, datosSincronia, nombreTono, nombreAcorde, leerSincronia } from '../audio/partitura-auto.js';
import { SR, tonoDeAcordes } from '../audio/analisis.js';

const reloj = (s) => { const t = Math.max(0, Math.round(s || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const VELOCIDADES = [1, 1.25, 1.5, 1.75, 2];
const PASOS = [
  ['letra', 'Letra con el tiempo de cada línea'],
  ['muestra', 'Muestra de audio de 30 segundos'],
  ['analisis', 'Tono, tempo y compás'],
  ['partes', 'Partes de la canción'],
];
const vuelta = (analisis, tono) => (analisis?.progresion || []).map((a) => nombreAcorde(a, tono)).join(' – ');
const resumen = (partes) => `${partes.length} partes: ${[...new Set(partes.map((p) => p.replace(/\s*\(x\d+\)$/, '')))].join(', ')}`;
const coma = (x) => String(x).replace('.', ',');
const lrcTiempo = (s) => { const c = Math.round(s * 100); return `[${String(Math.floor(c / 6000)).padStart(2, '0')}:${((c % 6000) / 100).toFixed(2).padStart(5, '0')}]`; };
const fuenteDe = (v) => (v.marcada ? 'marcada' : 'lrclib');
const POCAS = 'Marcaste muy pocas líneas. Vuelve a intentarlo marcando cada línea cuando empieza.';
// Marcas (segundos de lo escuchado) → LRC con el segundo de la canción de cada línea.
function lrcDeMarcas(marcas, lineas, d, e) {
  const t = marcas.map((m) => Math.max(0, (m - d) * e));
  const pasos = t.slice(1).map((x, k) => x - t[k]).slice(-5).sort((a, b) => a - b);
  const salto = Math.max(0.05, pasos[Math.floor(pasos.length / 2)] || 3);
  for (let k = 0; k < lineas.length; k++) {
    if (k >= t.length) t.push(t[k - 1] + salto);
    if (k && t[k] < t[k - 1] + 0.05) t[k] = t[k - 1] + 0.05;
  }
  return lineas.map((l, k) => `${lrcTiempo(t[k])}${l}`).join('\n');
}

export function CargaAutomatica({ f, setF }) {
  const [pasos, setPasos] = useState(null);
  const [versiones, setVersiones] = useState([]);
  const [elegida, setElegida] = useState(0);
  const [escucha, setEscucha] = useState(null);      // { modo, segundos, nivel, primerSonido } o { analizando, valor }
  const [completo, setCompleto] = useState(null);    // acordes de la canción completa ya puestos
  const [velocidad, setVelocidad] = useState(1);
  const [error, setError] = useState('');
  const [marcas, setMarcas] = useState([]);          // segundos (de lo escuchado) en que empieza cada línea, si la versión no trae tiempos
  const [archivo, setArchivo] = useState(null);      // { url, pcm }: archivo subido esperando las marcas
  const control = useRef(null), oyente = useRef(null), canto = useRef(null), actual = useRef(f), muestrasHalladas = useRef([]);
  const artistaPedido = useRef(''), marcasRef = useRef([]), reproductor = useRef(null), ahora = useRef(null), archivoRef = useRef(null);
  actual.current = f;
  archivoRef.current = archivo;

  useEffect(() => () => { control.current?.abort(); oyente.current?.cancelar(); if (archivoRef.current) URL.revokeObjectURL(archivoRef.current.url); }, []);

  const marcar = (clave, estado, detalle = '') => setPasos((p) => ({ ...p, [clave]: { estado, detalle } }));
  const version = versiones[elegida];
  const buscando = pasos && Object.values(pasos).some((p) => p.estado === 'activo');
  const listo = !!pasos?.partes;
  const lineas = (version?.simple || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const sinTiempos = !!version && !version.sincronizada && lineas.length > 0;
  const marcando = sinTiempos && listo && (!!archivo || (!!escucha && !escucha.analizando));
  useEffect(() => { if (marcando) ahora.current?.focus(); }, [marcando]);
  const ponerMarcas = (m) => { marcasRef.current = m; setMarcas(m); };
  const pocas = (m) => m.length < 4 || m.length < lineas.length / 2;

  // ---------- 1) Letra, tono y tempo ----------
  const usarVersion = async (v, c) => {
    setCompleto(null);
    setError('');
    setPasos({
      letra: v.otroGrupo
        ? { estado: 'aviso', detalle: `No encontré la de ${artistaPedido.current}. Esta letra es de ${v.artista}: revisa que sea la misma canción antes de guardar.` }
        : { estado: 'ok', detalle: `${v.titulo} — ${v.artista}${v.duracion ? ` · ${reloj(v.duracion)}` : ''}${v.sincronizada ? '' : ' · sin tiempos'}` },
      muestra: { estado: 'activo', detalle: '' },
    });
    // Muestras: primero la misma grabación; si el tono no queda claro, se escuchan hasta 3 partes distintas.
    const resultados = [];
    try {
      if (!muestrasHalladas.current.length) muestrasHalladas.current = await buscarMuestras({ titulo: v.titulo, artista: v.artista }, c.signal);
      const vistas = new Set();
      for (const m of mejoresMuestras(muestrasHalladas.current, v.duracion, artistaPedido.current)) {
        if (resultados.length >= 3 || (resultados.length && resultados[0].analisis.tono.confianza >= 0.05)) break;
        const clave = `${m.titulo}|${m.duracion}`;
        if (vistas.has(m.url) || vistas.has(clave)) continue;
        vistas.add(m.url); vistas.add(clave);
        let pcm;
        try { pcm = await descargarAudio(m.url, c.signal); } catch (e) { if (e.name === 'AbortError') throw e; continue; }
        if (!resultados.length) marcar('muestra', 'ok', `${m.fuente}: ${m.titulo} — ${m.artista}${m.misma ? '' : ' (otra grabación)'}`);
        marcar('analisis', 'activo', resultados.length ? 'Escuchando otra parte de la canción para confirmar el tono…' : 'Escuchando la muestra…');
        const a = await analizarEnSegundoPlano(pcm, { avance: (_, x) => { if (!resultados.length) marcar('analisis', 'activo', `Escuchando la muestra… ${Math.round(x * 100)} %`); } });
        resultados.push({ m, analisis: a });
      }
      if (!resultados.length) marcar('muestra', 'aviso', 'No apareció una muestra para escuchar: el tono y el tempo se pueden poner a mano.');
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      marcar(resultados.length ? 'analisis' : 'muestra', 'aviso', e.message);
    }
    if (c.signal.aborted) return;
    const principal = resultados[0];
    const analisis = principal?.analisis || null;
    let tonoElegido = analisis?.tono || null, seguro = (analisis?.tono.confianza ?? 0) >= 0.05;
    if (analisis && !seguro) {
      const porAcordes = tonoDeAcordes(resultados.map((r) => ({ acordes: r.analisis.acordes, peso: r.m.misma ? 1 : 0.6 })));
      if (porAcordes && porAcordes.confianza >= 0.04) { tonoElegido = porAcordes; seguro = true; }
    }
    const tono = tonoElegido ? nombreTono(tonoElegido) : '';
    if (analisis) {
      const dudas = !mismoGrupo(principal.m.artista, artistaPedido.current) ? ' (de otro grupo: confírmalo)' : !seguro ? ' (no muy seguro: confírmalo con el teclado)' : !principal.m.misma ? ' (de otra grabación: confírmalo)' : '';
      marcar('analisis', 'ok', `Tono ${tono} · ${analisis.bpm} BPM · ${analisis.compas}${dudas}`);
    }

    const armado = armarPartitura({ sincronizada: v.sincronizada, simple: v.simple, duracion: v.duracion });
    marcar('partes', armado.partes.length ? 'ok' : 'aviso', armado.partes.length ? resumen(armado.partes) + (armado.sinTiempos ? ' (sin tiempos)' : '') : 'Esta versión no trae los tiempos: la letra queda sin dividir en partes.');
    const progresion = vuelta(resultados.find((r) => r.analisis.progresion?.length)?.analisis, tono);
    setF((x) => ({
      ...x,
      autor: x.autor || v.artista,
      letra: armado.texto,
      tono: tono || x.tono,
      bpm: analisis?.bpm || x.bpm,
      compas: analisis?.compas || x.compas,
      notas: x.notas || (progresion ? `Vuelta principal: ${progresion}` : ''),
      sincronia: v.sincronizada ? datosSincronia(v.sincronizada, { id: v.id, duracion: v.duracion, renglones: armado.renglones, fuente: fuenteDe(v) }) : null,
      duracion: v.duracion || null,
    }));
  };

  const buscar = async () => {
    const titulo = f.titulo.trim(), artista = f.autor.trim();
    if (!titulo) { toast('Escribe primero el título (y si puedes, el grupo o cantante).', false); return; }
    if (f.letra.trim() && !(await confirmar('La letra que ya está escrita se cambia por la que se encuentre. ¿Continuar?', { si: 'Sí, buscar' }))) return;
    control.current?.abort();
    oyente.current?.cancelar();
    oyente.current = null;
    cancelarArchivo();
    ponerMarcas([]);
    artistaPedido.current = artista;
    const c = new AbortController();
    control.current = c;
    setEscucha(null); setCompleto(null); setVersiones([]); setElegida(0); setError('');
    setPasos({ letra: { estado: 'activo', detalle: 'Buscando…' } });
    muestrasHalladas.current = [];
    try {
      const [lista, muestras] = await Promise.all([
        buscarLetras({ titulo, artista }, c.signal),
        buscarMuestras({ titulo, artista }, c.signal).catch((e) => { if (e.name === 'AbortError') throw e; return []; }),
      ]);
      if (c.signal.aborted) return;
      if (!lista.length) { marcar('letra', 'error', 'No apareció. Revisa cómo se escribe el título y el nombre del grupo.'); return; }
      muestrasHalladas.current = muestras;
      const i = Math.max(0, versionPreferida(lista, muestras));
      setVersiones(lista);
      setElegida(i);
      await usarVersion(lista[i], c);
    } catch (e) {
      if (e.name !== 'AbortError') marcar('letra', 'error', e.message);
    }
  };

  const cambiarVersion = async (i) => {
    control.current?.abort();
    cancelarEscucha();
    cancelarArchivo();
    const c = new AbortController();
    control.current = c;
    setElegida(i);
    try { await usarVersion(versiones[i], c); } catch (e) { if (e.name !== 'AbortError') setError(e.message); }
  };

  // ---------- 2) Acordes de la canción completa ----------
  const aplicar = (datos, version = versiones[elegida]) => {
    const { analisis, desfase, escala, ajuste } = datos;
    const tono = nombreTono(analisis.tono);
    const armado = armarPartitura({ sincronizada: version.sincronizada, simple: version.simple, duracion: version.duracion, analisis, desfase: desfase + ajuste, escala });
    setF((x) => ({
      ...x,
      letra: armado.texto,
      tono,
      bpm: Math.round(analisis.bpm / escala) || x.bpm,
      compas: analisis.compas || x.compas,
      sincronia: datosSincronia(version.sincronizada, { id: version.id, duracion: version.duracion, renglones: armado.renglones, fuente: fuenteDe(version) }),
    }));
    setCompleto({ ...datos, tono, puestos: armado.acordesPuestos });
  };

  const analizarCompleta = async (pcm, { escala, marcaCanto = null, archivo = false }) => {
    setEscucha({ analizando: true, valor: 0 });
    try {
      const analisis = await analizarEnSegundoPlano(pcm, { avance: (_, x) => setEscucha({ analizando: true, valor: x }) });
      const primera = leerSincronia(version.sincronizada).find((l) => l.texto)?.t ?? 0;
      // En qué segundo de lo escuchado empieza la grabación.
      const desfase = marcaCanto != null ? Math.max(0, marcaCanto - 0.3 - primera / escala) : archivo ? 0 : Math.max(0, (analisis.inicioSonido || 0) - 0.1);
      setEscucha(null);
      aplicar({ analisis, desfase, escala, ajuste: 0, antes: actual.current.letra });
    } catch (e) {
      setEscucha(null);
      setError(e.message);
    }
  };

  // Versión sin tiempos: con las marcas se arma el LRC y desde ahí se trata como una versión con tiempos.
  const analizarMarcadas = async (pcm, { escala, archivo = false }) => {
    const m = marcasRef.current;
    setEscucha({ analizando: true, valor: 0 });
    try {
      const analisis = await analizarEnSegundoPlano(pcm, { avance: (_, x) => setEscucha({ analizando: true, valor: x }) });
      const d = archivo ? 0 : Math.max(0, (analisis.inicioSonido || 0) - 0.1), e = archivo ? 1 : escala;
      const v = { ...version, sincronizada: lrcDeMarcas(m, lineas, d, e), marcada: true };
      setVersiones((vs) => vs.map((x, i) => (i === elegida ? v : x)));
      setEscucha(null);
      ponerMarcas([]);
      aplicar({ analisis, desfase: d, escala: e, ajuste: 0, antes: actual.current.letra }, v);
    } catch (err) {
      setEscucha(null);
      setError(err.message);
    }
  };

  const terminar = async () => {
    const o = oyente.current;
    if (!o) return;
    oyente.current = null;
    const pcm = o.terminar();
    if (sinTiempos && pocas(marcasRef.current)) {
      setEscucha(null);
      ponerMarcas([]);
      setError(POCAS);
      return;
    }
    if (pcm.length < SR * 20) {
      setEscucha(null);
      setError('Se escuchó muy poco (menos de 20 segundos). Vuelve a intentarlo dejando sonar la canción completa.');
      return;
    }
    if (sinTiempos) await analizarMarcadas(pcm, { escala: velocidad });
    else await analizarCompleta(pcm, { escala: velocidad, marcaCanto: canto.current });
  };

  const escuchar = async (modo) => {
    setError('');
    canto.current = null;
    ponerMarcas([]);
    const esperado = (version.duracion || 600) / velocidad;
    let primerSonido = null, silencio = 0, antes = 0;
    try {
      const o = await empezarEscucha(modo, {
        avance: ({ segundos, nivel }) => {
          if (primerSonido === null && nivel > 0.02) primerSonido = segundos;
          silencio = nivel < 0.004 ? silencio + (segundos - antes) : 0;
          antes = segundos;
          setEscucha((x) => (x && !x.analizando ? { ...x, segundos, nivel, primerSonido } : x));
          // Termina solo: ya pasó la canción entera, o hay un silencio largo cerca del final.
          if (primerSonido !== null && (segundos > primerSonido + esperado + 6 || (silencio > 8 && segundos - primerSonido > esperado * 0.6))) terminar();
        },
      });
      oyente.current = o;
      setEscucha({ modo, segundos: 0, nivel: 0, primerSonido: null });
      o.cortada.then(() => { if (oyente.current === o) terminar(); });
    } catch (e) {
      setError(e.message);
    }
  };

  const cancelarEscucha = () => { oyente.current?.cancelar(); oyente.current = null; setEscucha(null); ponerMarcas([]); };
  const cancelarArchivo = () => {
    if (archivoRef.current) URL.revokeObjectURL(archivoRef.current.url);
    archivoRef.current = null;
    setArchivo(null);
    ponerMarcas([]);
  };
  const listoArchivo = async () => {
    if (pocas(marcasRef.current)) { setError(POCAS); return; }
    setError('');
    const { url, pcm } = archivo;
    URL.revokeObjectURL(url);
    archivoRef.current = null;
    setArchivo(null);
    await analizarMarcadas(pcm, { escala: 1, archivo: true });
  };

  const subirArchivo = async (e) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (archivo.size > 80 * 1024 * 1024) { setError('El archivo pesa más de 80 MB. Usa un MP3 de la canción.'); return; }
    setError('');
    setEscucha({ analizando: true, valor: 0 });
    try {
      const pcm = await decodificar(await archivo.arrayBuffer());
      if (sinTiempos) {
        ponerMarcas([]);
        setEscucha(null);
        setArchivo({ url: URL.createObjectURL(archivo), pcm });
      } else await analizarCompleta(pcm, { escala: 1, archivo: true });
    } catch (err) {
      setEscucha(null);
      setError(err.message);
    }
  };

  const ajustar = (d) => aplicar({ ...completo, ajuste: Math.round((completo.ajuste + d) * 10) / 10 });
  const quitarAcordes = () => {
    const armado = armarPartitura({ sincronizada: version.sincronizada, simple: version.simple, duracion: version.duracion });
    setF((x) => ({ ...x, letra: completo.antes, sincronia: datosSincronia(version.sincronizada, { id: version.id, duracion: version.duracion, renglones: armado.renglones, fuente: fuenteDe(version) }) }));
    setCompleto(null);
  };

  const youtube = version ? `https://www.youtube.com/results?search_query=${encodeURIComponent(`${version.titulo} ${version.artista}`)}` : '#';
  const pestana = puedeEscucharPestana(), microfono = puedeUsarMicrofono();

  // Marcar el momento en que empieza cada línea; «tiempo» da el segundo actual (de lo escuchado o del reproductor).
  const panelMarcas = (tiempo) => {
    const n = marcas.length;
    return html`<div class="auto-marcar">
      <div aria-live="polite">${n < lineas.length ? html`
        <small>Línea ${n + 1} de ${lineas.length}</small>
        <p class="auto-marcar__linea">${lineas[n]}</p>
        ${lineas[n + 1] && html`<p class="auto-marcar__sig">${lineas[n + 1]}</p>`}` : html`<p class="auto-marcar__linea">Ya marcaste todas las líneas.</p>`}</div>
      <div class="auto-botones">
        <button type="button" class="boton boton--principal auto-marcar__ahora" ref=${ahora} disabled=${n >= lineas.length}
          onClick=${() => { if (marcasRef.current.length < lineas.length) ponerMarcas([...marcasRef.current, tiempo()]); }}>Ahora</button>
        <button type="button" class="boton boton--borde-oscuro mini" disabled=${!n} onClick=${() => { ponerMarcas(marcasRef.current.slice(0, -1)); ahora.current?.focus(); }}>Deshacer</button>
      </div>
    </div>`;
  };

  const pasoAcordes = () => {
    if (!version.sincronizada && !sinTiempos) return html`<p class="auto-nota">Esta versión no trae el tiempo de cada línea, así que los acordes no se pueden poner solos. ${versiones.length > 1 ? 'Prueba con otra versión.' : ''}</p>`;
    if (completo) return html`
      <p class="auto-ok">Listo: ${completo.puestos} acordes sobre la letra · tono ${completo.tono} · ${Math.round(completo.analisis.bpm / completo.escala)} BPM. Revísalos en la vista previa antes de guardar.</p>
      <div class="auto-ajuste">
        <span>¿Caen antes o después de la palabra? Muévelos:</span>
        <button type="button" class="boton boton--borde-oscuro mini" onClick=${() => ajustar(-0.5)}>Más temprano</button>
        <output aria-live="polite">${completo.ajuste > 0 ? '+' : ''}${coma(completo.ajuste.toFixed(1))} s</output>
        <button type="button" class="boton boton--borde-oscuro mini" onClick=${() => ajustar(0.5)}>Más tarde</button>
        <button type="button" class="boton boton--borde-oscuro mini" onClick=${quitarAcordes}>Quitar los acordes</button>
      </div>`;
    if (escucha?.analizando) return html`
      <div class="auto-analizando" role="status"><span>Buscando los acordes… ${Math.round(escucha.valor * 100)} %</span><progress max="1" value=${escucha.valor}></progress></div>`;
    if (archivo) return html`
      <div class="auto-marcar-caja">
        <audio controls src=${archivo.url} ref=${reproductor} onPlay=${() => ahora.current?.focus()}></audio>
        ${panelMarcas(() => reproductor.current?.currentTime || 0)}
        <div class="auto-botones">
          <button type="button" class="boton boton--principal mini" onClick=${listoArchivo}>Listo, poner acordes</button>
          <button type="button" class="boton boton--borde-oscuro mini" onClick=${cancelarArchivo}>Cancelar</button>
        </div>
      </div>`;
    if (escucha) return html`
      <div class="auto-escucha" role="status">
        <span><span class="auto-escucha__punto" aria-hidden="true"></span>Escuchando ${escucha.modo === 'pestana' ? 'la pestaña' : 'el micrófono'} · ${reloj(escucha.segundos)} de ${reloj((version.duracion || 0) / velocidad)}</span>
        <span class="auto-nivel" aria-hidden="true"><span style=${`width:${Math.round(escucha.nivel * 100)}%`}></span></span>
        <small>${escucha.primerSonido == null ? 'Todavía no llega sonido: dale play a la canción.' : 'Deja que suene hasta el final; se detiene sola. Puedes seguir usando la computadora.'}</small>
        ${sinTiempos && panelMarcas(() => escucha.segundos)}
        <div class="auto-botones">
          ${!sinTiempos && html`<button type="button" class="boton boton--borde-oscuro mini" onClick=${() => { canto.current = escucha.segundos; toast('Anotado: con eso los acordes quedan más justos.'); }}>Ya empezaron a cantar</button>`}
          <button type="button" class="boton boton--principal mini" onClick=${terminar}>Terminar y poner acordes</button>
          <button type="button" class="boton boton--borde-oscuro mini" onClick=${cancelarEscucha}>Cancelar</button>
        </div>
      </div>`;
    return html`
      <p class="auto-nota">${sinTiempos
        ? 'Esta versión no trae el tiempo de cada línea. Mientras suena la canción, toca «Ahora» justo cuando empieza cada línea: así se ponen los acordes y después se puede seguir la grabación.'
        : `Para ponerlos hay que escuchar la canción completa (${reloj(version.duracion)}). Se detiene sola al terminar.`}</p>
      <ol class="auto-instrucciones">
        ${pestana ? html`
          <li><a href=${youtube} target="_blank" rel="noopener">Abre la canción en YouTube</a> en otra pestaña.</li>
          <li>Vuelve aquí, toca «Escuchar la pestaña» y elige la de YouTube con «Compartir audio» marcado.</li>
          <li>Dale play. Si la pones más rápida, indica aquí la velocidad.</li>` : html`
          <li>Pon la canción en otro aparato o bocina, cerca de este teléfono.</li>
          <li>Toca «Usar el micrófono» y dale play.</li>`}
      </ol>
      <div class="auto-botones">
        ${pestana && html`<button type="button" class="boton boton--principal mini" onClick=${() => escuchar('pestana')}>Escuchar la pestaña</button>`}
        ${microfono && html`<button type="button" class=${`boton mini ${pestana ? 'boton--borde-oscuro' : 'boton--principal'}`} onClick=${() => escuchar('microfono')}>Usar el micrófono</button>`}
        <label class="boton boton--borde-oscuro mini auto-archivo">Subir archivo de audio<input type="file" accept="audio/*,.mp3,.m4a,.wav" onChange=${subirArchivo} /></label>
        <label class="auto-velocidad">Velocidad
          <select value=${velocidad} onChange=${(e) => setVelocidad(+e.target.value)}>${VELOCIDADES.map((x) => html`<option value=${x}>${x === 1 ? 'Normal' : `${coma(x)}×`}</option>`)}</select></label>
      </div>`;
  };

  return html`<section class="carga-auto" aria-label="Cargar la canción sola">
    <div class="carga-auto__cabeza">
      <div>
        <strong>Cargar sola</strong>
        <span>Con el título y el grupo trae la letra separada en partes y escucha una muestra para sacar el tono y el tempo.</span>
      </div>
      <button type="button" class="boton boton--principal" onClick=${buscar} disabled=${!f.titulo.trim() || buscando}>${buscando ? 'Buscando…' : pasos ? 'Buscar de nuevo' : 'Buscar letra, tono y tempo'}</button>
    </div>
    ${versiones.length > 1 && html`<label class="carga-auto__version">Versión
      <select value=${elegida} onChange=${(e) => cambiarVersion(+e.target.value)} disabled=${buscando}>
        ${versiones.map((v, i) => html`<option value=${i}>${v.titulo} — ${v.artista}${v.album ? ` · ${v.album}` : ''}${v.duracion ? ` · ${reloj(v.duracion)}` : ''}${v.sincronizada ? '' : ' · sin tiempos'}${v.otroGrupo ? ' · otro grupo' : ''}</option>`)}
      </select></label>`}
    ${pasos && html`<ol class="auto-pasos">
      ${PASOS.filter(([k]) => pasos[k]).map(([k, texto]) => html`<li class=${`auto-paso auto-paso--${pasos[k].estado}`}>
        <span>${texto}</span>${pasos[k].detalle && html`<span class="auto-paso__detalle">${pasos[k].detalle}</span>`}</li>`)}
    </ol>`}
    ${listo && version && html`<div class="auto-acordes"><strong>Acordes sobre cada línea</strong>${pasoAcordes()}</div>`}
    ${error && html`<p class="auto-error" role="alert">${error}</p>`}
  </section>`;
}
