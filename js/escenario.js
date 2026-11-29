// Modo escenario de Alabanza: la canción a pantalla completa para tocar y cantar.
// Transponer, cejilla, Nashville, solo letra, tamaño, desplazamiento automático,
// metrónomo, mapa de secciones, lista del culto y pedal Bluetooth (flechas / Re Pág / Av Pág / espacio).
import { html, render, useState, useEffect, useRef, useCallback, useMemo } from '../vendor/preact-htm.js';
import { sb } from './conexion.js';
import { Partitura, opcionesTono, mapaDeSecciones } from './partitura.js';
import { transportarTono, adivinarTono, TONOS, leer } from './acordes.js';
import { normalizar } from './audio/partitura-auto.js';
import { puedeSeguirVoz, lineasDeLaPagina, elegirLinea, empezarVoz } from './escenario-voz.js';

const params = new URLSearchParams(location.search);
const raiz = document.getElementById('app');
const estado = (texto, enlace) => render(html`<p class="escenario__estado">${texto}${enlace ? html` <a href=${enlace[1]}>${enlace[0]}</a>` : ''}</p>`, raiz);

// ---------- Preferencias guardadas en este aparato ----------
const leerLocal = (k, def) => { try { return { ...def, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return def; } };
const guardarLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin espacio */ } };
const PREF = 'escenario:preferencias';
const PREF_DEF = { tamano: 22, tema: 'oscuro', acordes: true, nashville: false, columnas: false };

// ---------- Metrónomo (Web Audio, programado con anticipación para que no se atrase) ----------
function crearMetronomo(alPulso) {
  let ctx = null, timer = null, siguiente = 0, pulso = 0, bpm = 72, porCompas = 4;
  const programar = () => {
    while (siguiente < ctx.currentTime + 0.12) {
      const acento = pulso % porCompas === 0;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = acento ? 1500 : 1000;
      g.gain.setValueAtTime(0.0001, siguiente);
      g.gain.exponentialRampToValueAtTime(acento ? 0.6 : 0.35, siguiente + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, siguiente + 0.05);
      o.connect(g).connect(ctx.destination);
      o.start(siguiente); o.stop(siguiente + 0.06);
      const espera = Math.max(0, (siguiente - ctx.currentTime) * 1000);
      const n = pulso % porCompas;
      setTimeout(() => alPulso(n), espera);
      siguiente += 60 / bpm;
      pulso++;
    }
  };
  return {
    iniciar(b, compas) {
      bpm = b; porCompas = compas;
      ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume();
      pulso = 0; siguiente = ctx.currentTime + 0.05;
      clearInterval(timer); timer = setInterval(programar, 25); programar();
    },
    cambiar(b, compas) { bpm = b; porCompas = compas; },
    parar() { clearInterval(timer); timer = null; alPulso(-1); },
    get sonando() { return !!timer; },
  };
}
const pulsosDe = (compas) => ({ '2/4': 2, '3/4': 3, '4/4': 4, '6/8': 6, '12/8': 12 }[compas] || 4);

// ---------- Mantener la pantalla encendida ----------
let bloqueo = null;
async function pantallaEncendida() {
  try { if ('wakeLock' in navigator && document.visibilityState === 'visible') bloqueo = await navigator.wakeLock.request('screen'); } catch { /* no disponible */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pantallaEncendida(); });

// ---------- Aplicación ----------
// Une los tiempos de la grabación (LRCLIB) con los renglones de la partitura. Si la letra
// se editó después, se busca cada línea por su texto. Sin coincidencias suficientes, no hay seguimiento.
function prepararSincronia(s, letra) {
  const lineas = Array.isArray(s?.lineas) ? s.lineas.filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && typeof x[1] === 'string') : [];
  if (!lineas.length || !letra) return null;
  const renglones = leer(letra).flatMap((sec) => sec.lineas).filter((l) => l.some((p) => p.texto.trim()))
    .map((l) => normalizar(l.map((p) => p.texto).join('')));
  let pos = 0, bien = 0;
  const mapa = lineas.map(([t, texto, r]) => {
    const n = normalizar(texto);
    let k = Number.isInteger(r) && renglones[r] === n ? r : -1;
    if (k < 0) { k = renglones.indexOf(n, pos); if (k < 0) k = renglones.indexOf(n); }
    if (k >= 0) { bien++; pos = k + 1; }
    return { t, k };
  });
  if (bien < lineas.length * 0.5) return null;
  return { lineas: mapa, duracion: Math.max(+s.duracion || 0, mapa[mapa.length - 1].t + 5) };
}
const mmss = (x) => { const t = Math.max(0, Math.floor(x)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const suave = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

function Escenario({ canciones, titulo, actividadId, inicio }) {
  const [n, setN] = useState(Math.min(inicio, canciones.length - 1));
  const [pref, setPref] = useState(() => leerLocal(PREF, PREF_DEF));
  const item = canciones[n];
  const c = item.cancion;
  const claveCancion = `escenario:${actividadId ? `lista:${actividadId}:` : ''}${c.id}`;
  const tonoBase = c.tono || adivinarTono(c.letra) || '';
  // Ajustes de esta canción (tono, cejilla, velocidad, tempo), guardados por canción y por culto.
  const ajusteInicial = () => ({ ...leerLocal(claveCancion, { tono: item.tono || tonoBase, capo: c.capo || 0, velocidad: 4, bpm: c.bpm || 0 }), clave: claveCancion });
  const [ajusteEstado, setAjusteEstado] = useState(ajusteInicial);
  const ajuste = ajusteEstado.clave === claveCancion ? ajusteEstado : ajusteInicial();
  const setAjuste = (f) => setAjusteEstado((a) => {
    const base = a.clave === claveCancion ? a : ajusteInicial();
    return { ...(typeof f === 'function' ? f(base) : f), clave: claveCancion };
  });
  const [desplazando, setDesplazando] = useState(false);
  const [barras, setBarras] = useState(true);
  const [panel, setPanel] = useState(false);
  const [pulso, setPulso] = useState(-1);
  const [metroOn, setMetroOn] = useState(false);
  const metro = useRef(null);
  const toques = useRef([]);
  // Seguir la grabación: base = momento (performance.now) en que la grabación estaba en 0; pausa = segundo donde quedó.
  const sinc = useMemo(() => prepararSincronia(c.sincronia, c.letra), [c.id, c.letra, c.sincronia]);
  const [siguiendo, setSiguiendo] = useState(false);
  const [ahora, setAhora] = useState(-1);
  const [segundo, setSegundo] = useState(0);
  const tiempo = useRef({ base: 0, pausa: 0 });
  // Seguir mi voz: el micrófono oye y se resalta la línea que se canta.
  const [voz, setVoz] = useState(false);
  const [avisoVoz, setAvisoVoz] = useState('');
  const ahoraRef = useRef(-1);
  ahoraRef.current = ahora;

  metro.current ??= crearMetronomo(setPulso);

  // Al cambiar de canción: cargar sus ajustes y volver arriba.
  useEffect(() => {
    setDesplazando(false);
    setSiguiendo(false); setVoz(false); setAvisoVoz(''); setAhora(-1); setSegundo(0); tiempo.current = { base: 0, pausa: 0 };
    window.scrollTo(0, 0);
    document.title = `${c.titulo} · Escenario`;
    const u = new URL(location.href); if (actividadId) { u.searchParams.set('n', n); history.replaceState(null, '', u); }
  }, [n]);
  useEffect(() => { guardarLocal(PREF, pref); document.body.dataset.tema = pref.tema; document.documentElement.style.setProperty('--tamano', `${pref.tamano}px`); }, [pref]);
  useEffect(() => { if (ajusteEstado.clave === claveCancion) { const { clave, ...v } = ajusteEstado; guardarLocal(clave, v); } }, [ajusteEstado]);
  useEffect(() => { pantallaEncendida(); }, []);

  const bpm = ajuste.bpm || c.bpm || 0;
  const compas = c.compas || '4/4';
  useEffect(() => { if (metro.current.sonando) metro.current.cambiar(bpm || 72, pulsosDe(compas)); }, [bpm, compas]);
  useEffect(() => () => metro.current.parar(), []);
  const alternarMetronomo = () => {
    if (metro.current.sonando) { metro.current.parar(); setMetroOn(false); }
    else { metro.current.iniciar(bpm || 72, pulsosDe(compas)); setMetroOn(true); }
  };
  const tocarTempo = () => {
    const ahora = performance.now();
    toques.current = [...toques.current.filter((t) => ahora - t < 2500), ahora].slice(-5);
    if (toques.current.length >= 3) {
      const d = toques.current.slice(1).map((t, i) => t - toques.current[i]);
      const nuevo = Math.round(60000 / (d.reduce((a, b) => a + b, 0) / d.length));
      if (nuevo >= 30 && nuevo <= 300) setAjuste((a) => ({ ...a, bpm: nuevo }));
    }
  };

  // Desplazamiento automático.
  useEffect(() => {
    if (!desplazando) return;
    let previo = performance.now(), resto = 0, id;
    const paso = (t) => {
      resto += ((t - previo) / 1000) * (ajuste.velocidad * 7);
      previo = t;
      const px = Math.floor(resto);
      if (px) { window.scrollBy(0, px); resto -= px; }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) { setDesplazando(false); return; }
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    setBarras(false);
    return () => cancelAnimationFrame(id);
  }, [desplazando, ajuste.velocidad]);

  // Seguir la grabación: resalta la línea que se canta y la mantiene a la vista.
  const centrar = (k) => {
    const el = document.querySelector(`.hoja [data-renglon="${k}"]`);
    if (!el) return;
    const objetivo = window.innerHeight * 0.32, arriba = el.getBoundingClientRect().top;
    if (Math.abs(arriba - objetivo) > window.innerHeight * 0.1) window.scrollBy({ top: arriba - objetivo, behavior: suave() });
  };
  useEffect(() => {
    if (!siguiendo || !sinc) return;
    let id, ultimo = -1, ultimoSeg = -1;
    const paso = () => {
      const t = (performance.now() - tiempo.current.base) / 1000;
      let k = -1;
      for (const l of sinc.lineas) { if (l.t > t + 0.3) break; if (l.k >= 0) k = l.k; }   // 0,3 s antes, para alcanzar a leerla
      if (k !== ultimo && k >= 0) { ultimo = k; setAhora(k); centrar(k); }
      if (Math.floor(t) !== ultimoSeg) { ultimoSeg = Math.floor(t); setSegundo(t); }
      if (t > sinc.duracion + 2) { tiempo.current.pausa = 0; setSiguiendo(false); return; }
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    setBarras(false);
    return () => cancelAnimationFrame(id);
  }, [siguiendo, sinc]);
  // Seguir mi voz: se vuelve a leer la letra de la pantalla cada vez que se enciende (o cambia la canción).
  useEffect(() => {
    if (!voz) return;
    const lineas = lineasDeLaPagina();
    const ctl = empezarVoz({
      alOir: (palabras) => {
        const i = elegirLinea(palabras, lineas, lineas.findIndex((l) => l.k === ahoraRef.current));
        if (i >= 0 && lineas[i].k !== ahoraRef.current) { ahoraRef.current = lineas[i].k; setAhora(lineas[i].k); centrar(lineas[i].k); }
      },
      alError: (msg) => { setAvisoVoz(msg); setVoz(false); setBarras(true); },
      alEstado: () => {},
    });
    setBarras(false);
    return () => ctl.parar();
  }, [voz, n]);
  const alternarVoz = () => {
    if (!voz && !puedeSeguirVoz()) return;
    setAvisoVoz('');
    if (!voz && siguiendo) alternarSeguir();
    if (!voz) setDesplazando(false);
    setVoz(!voz);
  };
  const segundoActual = () => (siguiendo ? (performance.now() - tiempo.current.base) / 1000 : tiempo.current.pausa);
  const alternarSeguir = () => {
    if (!sinc) return;
    if (siguiendo) { tiempo.current.pausa = segundoActual(); setSiguiendo(false); return; }
    tiempo.current.base = performance.now() - tiempo.current.pausa * 1000;
    setDesplazando(false); setVoz(false);
    setSiguiendo(true);
  };
  const mover = (d) => {
    const t = Math.max(0, segundoActual() + d);
    tiempo.current = { base: performance.now() - t * 1000, pausa: t };
    setSegundo(t);
  };
  const reiniciarSeguir = () => { tiempo.current = { base: performance.now(), pausa: 0 }; setSegundo(0); setAhora(-1); window.scrollTo(0, 0); };
  // Tocar la línea que se está cantando corrige el reloj (la repetición más cercana al tiempo actual).
  const sincronizarEn = (el) => {
    const r = +el.dataset.renglon, t = segundoActual();
    let mejor = null;
    for (const l of sinc.lineas) if (l.k === r && (mejor === null || Math.abs(l.t - t) < Math.abs(mejor - t))) mejor = l.t;
    if (mejor === null) return false;
    tiempo.current = { base: performance.now() - mejor * 1000, pausa: mejor };
    setAhora(r);
    setSegundo(mejor);
    return true;
  };

  const irA = useCallback((k) => { if (k >= 0 && k < canciones.length) setN(k); }, [canciones.length]);
  const transponer = (d) => setAjuste((a) => ({ ...a, tono: transportarTono(a.tono || tonoBase, d) }));

  // Pedal Bluetooth y teclado.
  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') { setPanel(false); return; }
      if (e.target.matches('input:not([type="checkbox"]), textarea')) return;
      // El pedal manda flechas: que no cambien un selector o casilla que quedó enfocado.
      if (e.target.matches('select, input[type="checkbox"]')) e.target.blur();
      const alto = window.innerHeight * 0.8;
      const alFinal = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const alInicio = window.scrollY <= 4;
      switch (e.key) {
        case ' ': e.preventDefault(); if (siguiendo) alternarSeguir(); else { setVoz(false); setDesplazando((x) => !x); } break;
        case 's': case 'S': alternarSeguir(); break;
        case 'v': case 'V': alternarVoz(); break;
        case '[': mover(-0.5); break;
        case ']': mover(0.5); break;
        case 'PageDown': case 'ArrowDown':
          e.preventDefault();
          if (alFinal) irA(n + 1); else window.scrollBy({ top: alto, behavior: 'smooth' });
          break;
        case 'PageUp': case 'ArrowUp':
          e.preventDefault();
          if (alInicio) irA(n - 1); else window.scrollBy({ top: -alto, behavior: 'smooth' });
          break;
        case 'ArrowRight': e.preventDefault(); irA(n + 1); break;
        case 'ArrowLeft': e.preventDefault(); irA(n - 1); break;
        case '+': case '=': transponer(1); break;
        case '-': case '_': transponer(-1); break;
        case 'm': case 'M': alternarMetronomo(); break;
        case 'f': case 'F': pantallaCompleta(); break;
      }
    };
    addEventListener('keydown', tecla);
    return () => removeEventListener('keydown', tecla);
  });

  const { tonoSonando, tonoFiguras } = opcionesTono({ tonoOriginal: tonoBase, tonoDestino: ajuste.tono, capo: ajuste.capo });
  const mapa = mapaDeSecciones(c.letra);
  const set = (k, v) => setPref((p) => ({ ...p, [k]: v }));
  const notas = [item.notas, c.notas].filter(Boolean);

  return html`
    <header class=${`barra-sup${barras ? '' : ' oculta'}`}>
      <a class="icono" href="panel.html" onClick=${(e) => { if (history.length > 1 && document.referrer.startsWith(location.origin)) { e.preventDefault(); history.back(); } }} aria-label="Volver al panel">‹</a>
      <div class="barra-sup__titulo">
        <strong>${c.titulo}</strong>
        <span>${c.autor || ''}${canciones.length > 1 ? ` · ${titulo} · ${n + 1} de ${canciones.length}` : ''}</span>
      </div>
      <div class="datos">
        ${tonoSonando && html`<span class="dato dato--tono" title="Tono que suena">${tonoSonando}</span>`}
        ${ajuste.capo ? html`<span class="dato" title="Cejilla">Cejilla ${ajuste.capo} · ${tonoFiguras}</span>` : ''}
        ${bpm ? html`<span class="dato">${bpm} BPM · ${compas}</span>` : ''}
      </div>
    </header>

    ${mapa.length > 0 && html`<nav class=${`mapa${barras ? '' : ' oculta'}`} aria-label="Partes de la canción">
      ${mapa.map((s) => html`<button class=${`mapa__parte mapa__parte--${s.tipo || 'normal'}`} onClick=${() => document.getElementById(`seccion-${s.i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>${s.nombre}</button>`)}
    </nav>`}

    <main class=${`hoja${pref.columnas ? ' hoja--columnas' : ''}`} onClick=${(e) => {
      if (e.target.closest('button, a')) return;
      const toque = voz && e.target.closest('[data-renglon]');
      if (toque) { const k = +toque.dataset.renglon; ahoraRef.current = k; setAhora(k); centrar(k); return; }
      const linea = siguiendo && sinc && e.target.closest('[data-renglon]');
      if (linea && sincronizarEn(linea)) return;
      setBarras((b) => !b);
    }}>
      ${notas.length > 0 && html`<aside class="nota">${notas.map((t) => html`<p>${t}</p>`)}</aside>`}
      <${Partitura} texto=${c.letra} tonoOriginal=${tonoBase} tonoDestino=${ajuste.tono} capo=${ajuste.capo} nashville=${pref.nashville} acordes=${pref.acordes} ahora=${(sinc || voz) ? ahora : -1} />
      ${!c.letra && html`<p class="ayuda-vacia">Pega la letra con acordes en el panel: Alabanza → Canciones → «${c.titulo}» → Editar.</p>`}
      ${n < canciones.length - 1 && html`<button class="siguiente" onClick=${() => irA(n + 1)}>Siguiente: <strong>${canciones[n + 1].cancion.titulo}</strong> ›</button>`}
    </main>

    ${avisoVoz && html`<p class="aviso-voz" role="status">${avisoVoz}</p>`}

    <button class=${`mostrar-barras${barras ? ' mostrar-barras--abierto' : ''}`} onClick=${() => setBarras((b) => !b)} aria-pressed=${barras}
      aria-label=${barras ? 'Ocultar los controles' : 'Mostrar los controles'} title=${barras ? 'Ocultar los controles' : 'Mostrar los controles'}>${barras ? '✕' : '☰'}</button>

    <nav class=${`barra-inf${barras ? '' : ' oculta'}`} aria-label="Controles">
      ${canciones.length > 1 && html`<button class="icono" disabled=${n === 0} onClick=${() => irA(n - 1)} aria-label="Canción anterior">⏮</button>`}
      <div class="grupo" role="group" aria-label="Tono">
        <button onClick=${() => transponer(-1)} aria-label="Bajar medio tono">−</button>
        <select aria-label="Tono" value=${ajuste.tono || ''} onChange=${(e) => setAjuste((a) => ({ ...a, tono: e.target.value }))}>
          ${!ajuste.tono && html`<option value="">Tono</option>`}
          ${TONOS.map((t) => html`<option value=${t}>${t}${t === tonoBase ? ' (original)' : ''}</option>`)}
        </select>
        <button onClick=${() => transponer(1)} aria-label="Subir medio tono">+</button>
      </div>
      <div class="grupo" role="group" aria-label="Desplazamiento automático">
        <button class=${desplazando ? 'activo' : ''} onClick=${() => { if (siguiendo) alternarSeguir(); setVoz(false); setDesplazando((x) => !x); }} aria-pressed=${desplazando}>${desplazando ? '❚❚' : '▶'}<span class="txt"> Desplazar</span></button>
        <button onClick=${() => setAjuste((a) => ({ ...a, velocidad: Math.max(1, a.velocidad - 1) }))} aria-label="Más lento">−</button>
        <span class="valor" aria-label="Velocidad">${ajuste.velocidad}</span>
        <button onClick=${() => setAjuste((a) => ({ ...a, velocidad: Math.min(15, a.velocidad + 1) }))} aria-label="Más rápido">+</button>
      </div>
      ${sinc && html`<div class="grupo" role="group" aria-label="Seguir la grabación">
        <button class=${siguiendo ? 'activo' : ''} onClick=${alternarSeguir} aria-pressed=${siguiendo} title="Dale play a la grabación y toca aquí al mismo tiempo">${siguiendo ? '❚❚' : '♪'}<span class="txt"> Seguir</span></button>
        <button onClick=${() => mover(-0.5)} aria-label="Atrasar medio segundo">−</button>
        <span class="valor valor--reloj" aria-label="Segundo de la grabación">${mmss(segundo)}</span>
        <button onClick=${() => mover(0.5)} aria-label="Adelantar medio segundo">+</button>
      </div>`}
      ${puedeSeguirVoz() && html`<div class="grupo" role="group" aria-label="Seguir mi voz">
        <button class=${voz ? 'activo' : ''} onClick=${alternarVoz} aria-pressed=${voz} title="El micrófono oye cantar y marca la línea que se canta">🎤<span class="txt"> Seguir mi voz</span></button>
        ${voz && html`<span class="voz-escucha"><span class="luz luz--pulso voz-punto" aria-hidden="true"></span> Escuchando…</span>`}
      </div>`}
      <div class="grupo" role="group" aria-label="Metrónomo">
        <button class=${metroOn ? 'activo' : ''} onClick=${alternarMetronomo} aria-pressed=${metroOn}>
          <span class=${`luz${pulso === 0 ? ' luz--acento' : pulso > 0 ? ' luz--pulso' : ''}`} aria-hidden="true"></span>${bpm || 72}<span class="txt"> BPM</span></button>
        <button onClick=${tocarTempo} title="Toca al ritmo para medir el tempo">Tap</button>
      </div>
      <button class=${`icono${panel ? ' activo' : ''}`} onClick=${() => setPanel((x) => !x)} aria-expanded=${panel} aria-label="Más ajustes">Aa</button>
      ${canciones.length > 1 && html`<button class="icono" disabled=${n === canciones.length - 1} onClick=${() => irA(n + 1)} aria-label="Canción siguiente">⏭</button>`}
    </nav>

    ${panel && html`<div class="ajustes" role="dialog" aria-label="Ajustes de la vista">
      <div class="ajustes__fila"><span>Tamaño de letra</span>
        <span class="grupo"><button onClick=${() => set('tamano', Math.max(14, pref.tamano - 2))}>A−</button><span class="valor">${pref.tamano}</span><button onClick=${() => set('tamano', Math.min(48, pref.tamano + 2))}>A+</button></span></div>
      <label class="ajustes__fila"><span>Mostrar acordes<small>Apágalo para cantantes</small></span><input type="checkbox" checked=${pref.acordes} onChange=${(e) => set('acordes', e.target.checked)} /></label>
      <label class="ajustes__fila"><span>Números de Nashville<small>1, 4, 5, 6m… en vez de acordes</small></span><input type="checkbox" checked=${pref.nashville} onChange=${(e) => set('nashville', e.target.checked)} /></label>
      <label class="ajustes__fila"><span>Dos columnas<small>Para tableta horizontal o pantalla grande</small></span><input type="checkbox" checked=${pref.columnas} onChange=${(e) => set('columnas', e.target.checked)} /></label>
      <div class="ajustes__fila"><span>Cejilla (capo)<small>${ajuste.capo ? `Suena en ${tonoSonando}, se toca como ${tonoFiguras}` : 'Sin cejilla'}</small></span>
        <select value=${ajuste.capo} onChange=${(e) => setAjuste((a) => ({ ...a, capo: +e.target.value }))}>
          ${Array.from({ length: 12 }, (_, i) => html`<option value=${i}>${i === 0 ? 'Sin cejilla' : `Traste ${i}`}</option>`)}
        </select></div>
      <div class="ajustes__fila"><span>Tempo</span>
        <span class="grupo"><button onClick=${() => setAjuste((a) => ({ ...a, bpm: Math.max(30, (a.bpm || bpm || 72) - 1) }))}>−</button><span class="valor">${bpm || 72}</span><button onClick=${() => setAjuste((a) => ({ ...a, bpm: Math.min(300, (a.bpm || bpm || 72) + 1) }))}>+</button></span></div>
      ${sinc && html`<div class="ajustes__fila"><span>Seguir la grabación<small>Dale play a la grabación y toca ♪ al mismo tiempo. Si se adelanta o se atrasa, toca la línea que se está cantando o usa − y +.</small></span>
        <button class="ancho ancho--corto" onClick=${reiniciarSeguir}>Empezar de cero</button></div>`}
      <label class="ajustes__fila"><span>Tema</span>
        <select value=${pref.tema} onChange=${(e) => set('tema', e.target.value)}><option value="oscuro">Oscuro (escenario)</option><option value="claro">Claro</option><option value="sepia">Sepia</option></select></label>
      <div class="ajustes__fila">
        <button class="ancho" onClick=${pantallaCompleta}>Pantalla completa</button>
        <button class="ancho" onClick=${() => { localStorage.removeItem(claveCancion); setAjuste({ tono: item.tono || tonoBase, capo: c.capo || 0, velocidad: 4, bpm: c.bpm || 0 }); }}>Volver al tono original</button>
      </div>
      <p class="ajustes__teclas">Pedal o teclado: espacio = desplazar · ↓ / Av Pág = bajar (al final, siguiente canción) · ↑ / Re Pág = subir · ← → = canción anterior o siguiente · + − = tono · M = metrónomo · V = seguir mi voz${sinc ? ' · S = seguir la grabación · [ ] = atrasar o adelantar' : ''}</p>
    </div>`}
  `;
}

function pantallaCompleta() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

// ---------- Cargar ----------
const { data: { session } } = await sb.auth.getSession();
const cancionId = params.get('cancion');
const actividadId = params.get('actividad');

if (!session) estado('Para ver las canciones, primero', ['entra con tu cuenta.', 'entrar.html']);
else if (actividadId) {
  const [act, lista] = await Promise.all([
    sb.from('actividades').select('titulo').eq('id', actividadId).single(),
    sb.from('lista_canciones').select('orden, tono, notas, cancion:canciones(*)').eq('actividad_id', actividadId).order('orden'),
  ]);
  if (act.error || lista.error) estado('No se pudo cargar la lista. Revisa tu conexión o pide acceso a tu líder.');
  else {
    const canciones = lista.data.filter((x) => x.cancion);
    if (!canciones.length) estado('Esta actividad todavía no tiene canciones elegidas.');
    else render(html`<${Escenario} canciones=${canciones} titulo=${act.data.titulo} actividadId=${actividadId} inicio=${+params.get('n') || 0} />`, raiz);
  }
} else if (cancionId) {
  const r = await sb.from('canciones').select('*').eq('id', cancionId).single();
  if (r.error) estado('No se encontró la canción, o tu cuenta no tiene acceso.');
  else render(html`<${Escenario} canciones=${[{ cancion: r.data, tono: null, notas: null }]} titulo="" actividadId=${null} inicio=${0} />`, raiz);
} else estado('Abre una canción desde el panel:', ['Alabanza → Canciones.', 'panel.html']);
