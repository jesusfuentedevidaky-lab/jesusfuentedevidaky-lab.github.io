// Arma la partitura (ChordPro) a partir de la letra con tiempos (LRCLIB) y, si hay,
// los acordes detectados en el audio: separa en partes (Verso, Coro, Puente…),
// coloca cada acorde sobre la palabra en la que suena, une las repeticiones (en las
// partes que se repiten gana el acorde que más veces se detectó: así se corrigen
// errores sueltos) y agrega intro, interludios y final. Sin DOM: se prueba en Node.
import { pareceEncabezado } from '../acordes.js';

const SOST = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BEM = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const MAYORES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MENORES = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
const TONOS_BEMOL = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

export const nombreTono = ({ tonica, menor }) => (menor ? MENORES : MAYORES)[tonica];
export function nombreAcorde(a, tono) {
  if (!a || a.raiz == null) return null;
  const n = TONOS_BEMOL.has(tono) ? BEM : SOST;
  return n[a.raiz] + (a.menor ? 'm' : '') + (a.bajo != null ? `/${n[a.bajo]}` : '');
}

export const normalizar = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();

// «[01:23.45] texto» → [{ t, texto }]
export function leerSincronia(lrc) {
  const lineas = [];
  for (const l of (lrc || '').split(/\r?\n/)) {
    const marcas = [...l.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
    if (!marcas.length) continue;
    const texto = l.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of marcas) lineas.push({ t: +m[1] * 60 + parseFloat(m[2].replace(':', '.')), texto });
  }
  return lineas.sort((a, b) => a.t - b.t);
}

const mediana = (xs) => { const v = [...xs].sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : 0; };
const promedio = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

// Texto seguro para ChordPro: sin corchetes ni llaves, y que no se confunda con un encabezado («Coro»).
function limpiar(t) {
  const s = t.replace(/[[{]/g, '(').replace(/[\]}]/g, ')').replace(/\s+/g, ' ').trim();
  return pareceEncabezado(s) ? s + '​' : s;
}

// ---------- Estrofas ----------
// Primero con las líneas en blanco de la letra simple (marcan dónde empieza cada estrofa);
// si no coinciden, por los silencios entre líneas. Ninguna línea cantada se pierde.
function estrofas(cantadas, sinc, simple) {
  if (!cantadas.length) return [];
  if (simple && /\n\s*\n/.test(simple)) {
    const inicio = new Set();
    let j = 0, coinciden = 0, nueva = true;
    for (const l of simple.replace(/\r/g, '').split('\n')) {
      if (!l.trim()) { nueva = true; continue; }
      const n = normalizar(l);
      let k = j;
      while (k < cantadas.length && k < j + 4 && normalizar(cantadas[k].texto) !== n) k++;
      if (k < cantadas.length && k < j + 4) { if (nueva) inicio.add(k); nueva = false; j = k + 1; coinciden++; }
    }
    if (coinciden >= cantadas.length * 0.8) {
      const grupos = [];
      cantadas.forEach((l, k) => { if (!grupos.length || inicio.has(k)) grupos.push([]); grupos[grupos.length - 1].push(l); });
      return dividirLargas(grupos);
    }
  }
  const saltos = cantadas.slice(1).map((l, k) => l.t - cantadas[k].t);
  const g = mediana(saltos) || 4;
  const grupos = [[cantadas[0]]];
  for (let k = 1; k < cantadas.length; k++) {
    const salto = cantadas[k].t - cantadas[k - 1].t;
    const hayVacia = sinc.slice(cantadas[k - 1].i + 1, cantadas[k].i).some((l) => !l.texto);
    if (hayVacia || salto > Math.max(g * 1.75, g + 3.5)) grupos.push([]);
    grupos[grupos.length - 1].push(cantadas[k]);
  }
  return dividirLargas(grupos);
}
function dividirLargas(grupos) {
  const sal = [];
  for (const g of grupos) {
    const pila = [g];
    while (pila.length) {
      const x = pila.shift();
      if (x.length <= 8) { sal.push(x); continue; }
      // Partir por la pausa más larga hasta que queden de 8 líneas o menos.
      let corte = 4, mayor = -1;
      for (let k = 2; k <= x.length - 2; k++) { const s = x[k].t - x[k - 1].t; if (s > mayor) { mayor = s; corte = k; } }
      pila.unshift(x.slice(0, corte), x.slice(corte));
    }
  }
  return sal;
}

// ---------- Nombres de las partes ----------
function similitud(a, b) {
  const A = new Set(a.map((l) => normalizar(l.texto))), B = new Set(b.map((l) => normalizar(l.texto)));
  let comun = 0;
  A.forEach((x) => { if (B.has(x)) comun++; });
  return comun / Math.max(1, Math.min(A.size, B.size)) * (Math.min(A.size, B.size) / Math.max(A.size, B.size)) ** 0.5;
}
const paso = (e) => mediana(e.slice(1).map((l, k) => l.t - e[k].t)) || 4;

/**
 * Coro: la parte que más se repite entre las que aparecen en la primera mitad (si una
 * casi siempre lleva a otra igual de repetida, la otra es el coro). Precoro: se repite y
 * va entre un verso y el coro. Puente: se repite y aparece por primera vez en la segunda
 * mitad. Verso: lo de antes del primer coro y lo que tiene la forma del verso (mismo ritmo
 * de líneas). Lo demás (partes libres que no se repiten) es «Espontáneo».
 */
export function nombrarPartes(lista) {
  const n = lista.length;
  const grupo = new Array(n).fill(-1);
  let g = 0;
  for (let i = 0; i < n; i++) {
    if (grupo[i] >= 0) continue;
    grupo[i] = g;
    for (let j = i + 1; j < n; j++) if (grupo[j] < 0 && similitud(lista[i], lista[j]) >= 0.7) grupo[j] = g;
    g++;
  }
  const t0 = lista[0][0].t, t1 = lista[n - 1][0].t;
  const pos = (i) => (t1 > t0 ? (lista[i][0].t - t0) / (t1 - t0) : 0);
  const veces = new Array(g).fill(0), primera = new Array(g).fill(-1);
  grupo.forEach((x, i) => { veces[x]++; if (primera[x] < 0) primera[x] = i; });
  const todos = [...Array(g).keys()];

  const siguienteDe = (x) => {
    const c = new Map();
    grupo.forEach((y, i) => { if (y === x && i + 1 < n && grupo[i + 1] !== x) c.set(grupo[i + 1], (c.get(grupo[i + 1]) || 0) + 1); });
    let mejor = -1, m = 0;
    c.forEach((v, k) => { if (v > m) { m = v; mejor = k; } });
    return { grupo: mejor, veces: m };
  };
  let candidatos = todos.filter((x) => veces[x] >= 2 && pos(primera[x]) < 0.5);
  if (!candidatos.length) candidatos = todos.filter((x) => veces[x] >= 2);
  const finales = candidatos.filter((x) => {
    const s = siguienteDe(x);
    return !(s.grupo >= 0 && candidatos.includes(s.grupo) && s.veces >= veces[x] * 0.6 && veces[s.grupo] >= veces[x]);
  });
  const elegir = (xs) => xs.reduce((a, x) => (a < 0 || veces[x] > veces[a] || (veces[x] === veces[a] && primera[x] < primera[a]) ? x : a), -1);
  const coro = elegir(finales.length ? finales : candidatos);

  const nombres = new Array(g).fill(null);
  if (coro >= 0) nombres[coro] = 'Coro';
  for (const x of todos) {
    if (x === coro || coro < 0 || veces[x] < 2) continue;
    let antes = 0, despuesDeOtra = 0;
    grupo.forEach((y, i) => {
      if (y !== x) return;
      if (grupo[i + 1] === coro) antes++;
      if (i > 0 && grupo[i - 1] !== x && grupo[i - 1] !== coro) despuesDeOtra++;
    });
    if (antes >= veces[x] * 0.6 && despuesDeOtra >= veces[x] * 0.5) nombres[x] = 'Precoro';
  }
  const porOrden = [...todos].sort((a, b) => primera[a] - primera[b]);
  let puentes = 0;
  for (const x of porOrden) if (!nombres[x] && veces[x] >= 2 && pos(primera[x]) >= 0.45) nombres[x] = puentes++ ? `Puente ${puentes}` : 'Puente';

  const primerCoro = coro >= 0 ? primera[coro] : n;
  const versos = [];
  let referencia = null;
  for (const x of porOrden) {
    if (nombres[x]) continue;
    const e = lista[primera[x]];
    let esVerso = veces[x] >= 2 || primera[x] < primerCoro;
    if (!esVerso && referencia) {
      const r = paso(e) / paso(referencia);
      esVerso = r > 0.65 && r < 1.55 && Math.abs(e.length - referencia.length) <= Math.max(2, referencia.length * 0.5);
    }
    if (!esVerso && !referencia) esVerso = true;
    if (esVerso) { versos.push(x); referencia ??= e; } else if (!puentes && pos(primera[x]) >= 0.45) { nombres[x] = 'Puente'; puentes++; } else nombres[x] = 'Espontáneo';
  }
  versos.forEach((x, k) => { nombres[x] = versos.length === 1 ? 'Verso' : `Verso ${k + 1}`; });
  return grupo.map((x) => ({ grupo: x, nombre: nombres[x] }));
}

// ---------- Acordes sobre la letra ----------
function inicioDePalabra(texto, pos) {
  pos = Math.max(0, Math.min(texto.length, Math.round(pos)));
  for (let d = 0; d <= 4; d++) {
    for (const p of [pos - d, pos + d]) {
      if (p < 0 || p > texto.length) continue;
      if (p === 0 || (texto[p - 1] === ' ' && texto[p] !== ' ')) return p;
    }
  }
  return pos;
}
function ponerAcordes(texto, marcas) {
  // marcas: [{ pos, nombre }] ordenadas; dos acordes no pueden caer encima uno del otro.
  let sal = '', ultimo = 0, usada = -1;
  for (const m of marcas) {
    const p = Math.min(Math.max(m.pos, usada + 1), texto.length);
    sal += texto.slice(ultimo, p) + `[${m.nombre}]`;
    ultimo = p;
    usada = p + Math.max(1, m.nombre.length - 1);
  }
  return sal + texto.slice(ultimo);
}

// «G D Em C G D Em C» → { vuelta: [G, D, Em, C], veces: 2 }; tolera algún acorde mal detectado.
export function comprimir(nombres) {
  const n = nombres.filter((x, i) => x !== nombres[i - 1]);
  let mejor = null;
  if (n.length >= 4) {
    for (let L = 2; L <= Math.min(8, Math.floor(n.length / 2)); L++) {
      const vuelta = [];
      for (let p = 0; p < L; p++) {
        const c = new Map();
        for (let i = p; i < n.length; i += L) c.set(n[i], (c.get(n[i]) || 0) + 1);
        vuelta.push([...c.entries()].sort((a, b) => b[1] - a[1])[0][0]);
      }
      const aciertos = n.filter((x, i) => x === vuelta[i % L]).length / n.length;
      if (aciertos >= 0.8 && (!mejor || aciertos > mejor.aciertos + 0.1)) mejor = { vuelta, veces: Math.round(n.length / L), aciertos };
    }
  }
  if (mejor) return { vuelta: mejor.vuelta.filter((x, i) => x !== mejor.vuelta[i - 1]), veces: mejor.veces };
  return n.length > 12 ? { vuelta: n.slice(0, 12), veces: 1, cortado: true } : { vuelta: n, veces: 1 };
}
function parecidoAcordes(a, b) {
  const A = a ? a.split(' ') : [], B = b ? b.split(' ') : [];
  if (!A.length && !B.length) return 1;
  const resto = [...B];
  let comun = 0;
  for (const x of A) { const k = resto.indexOf(x); if (k >= 0) { comun++; resto.splice(k, 1); } }
  return comun / Math.max(A.length, B.length);
}

/**
 * @param {object} o
 *  sincronizada: texto LRC de LRCLIB · simple: letra simple · duracion: segundos
 *  analisis: resultado de analizar() (opcional) · desfase, escala: tiempo de letra = (tiempo de audio − desfase) × escala
 * @returns {{ texto: string, tono: string|null, partes: string[], acordesPuestos: number, renglones: number[] }}
 *  renglones[n]: en qué renglón con letra de la partitura se ve la línea cantada n (para seguir la grabación).
 */
export function armarPartitura({ sincronizada, simple = '', duracion = 0, analisis = null, desfase = 0, escala = 1 }) {
  const sinc = leerSincronia(sincronizada);
  const tono = analisis ? nombreTono(analisis.tono) : null;
  const cantadas = sinc.map((l, i) => ({ ...l, i })).filter((l) => l.texto).map((l, n) => ({ ...l, n }));
  if (!cantadas.length) {
    // Sin tiempos: se inventan (2 s por renglón) solo para separar en partes; nunca se guardan.
    const renglonesSimple = (simple || '').replace(/\r/g, '').split('\n');
    if (renglonesSimple.some((l) => l.trim())) {
      const falsa = renglonesSimple.map((l, k) => {
        const c = k * 200;
        return `[${String(Math.floor(c / 6000)).padStart(2, '0')}:${String((c % 6000) / 100).padStart(2, '0')}.00]${l.trim()}`;
      }).join('\n');
      return { ...armarPartitura({ sincronizada: falsa, simple, duracion: 0, analisis: null }), tono, sinTiempos: true, renglones: [] };
    }
    return { texto: (simple || '').trim(), tono, partes: [], acordesPuestos: 0, renglones: [] };
  }
  const durTotal = Math.max(duracion || 0, cantadas[cantadas.length - 1].t + 5);
  const lista = estrofas(cantadas, sinc, simple);
  const nombres = nombrarPartes(lista);

  // Acordes en el tiempo de la letra.
  const cambios = analisis ? analisis.acordes
    .filter((a) => a.raiz != null)
    .map((a) => ({ t: (a.t - desfase) * escala, nombre: nombreAcorde(a, tono) })) : [];
  const pulso = analisis ? (60 / analisis.bpm) * escala : 0.8;
  const lead = pulso * 0.45;
  const umbralInterludio = Math.max(6, pulso * 8);
  const activo = (t) => { let r = null; for (const c of cambios) { if (c.t <= t) r = c; else break; } return r; };

  // Velocidad de canto (letras por segundo) para saber cuándo termina de cantarse cada línea.
  const vel = mediana(cantadas.slice(0, -1).map((l, k) => {
    const sig = cantadas[k + 1].t - l.t;
    return sig > 0.5 && sig < 10 ? l.texto.length / sig : null;
  }).filter(Boolean)) || 12;
  const finCanto = (l) => { const sig = cantadas[l.n + 1]?.t ?? l.t + 8; return l.t + Math.min(sig - l.t, (l.texto.length / vel) * 1.15, 12); };

  // 1) Cada estrofa con sus acordes.
  const bloques = lista.map((estrofa, e) => {
    const ultima = estrofa[estrofa.length - 1];
    const hastaSig = lista[e + 1]?.[0].t ?? durTotal;
    const finEstrofa = Math.min(hastaSig, ultima.t + Math.max(finCanto(ultima) - ultima.t, paso(estrofa)));
    const minimo = e === lista.length - 1 ? Math.max(2, pulso * 4) : umbralInterludio;
    const interludio = cambios.length > 0 && hastaSig - finEstrofa >= minimo;
    const lineas = estrofa.map((l, k) => {
      const texto = limpiar(l.texto);
      if (!cambios.length) return { n: l.n, texto, clave: normalizar(l.texto), render: texto, seq: '' };
      const fin = finCanto(l);
      // El acorde con que arranca la línea (un cambio dentro del primer pulso cuenta como del inicio)
      // y después los cambios mientras se canta, en la palabra que les toca.
      const arranque = l.t + pulso * 0.6;
      const marcas = [];
      const alEmpezar = activo(arranque);
      if (alEmpezar) marcas.push({ pos: 0, nombre: alEmpezar.nombre });
      for (const c of cambios) {
        if (c.t <= arranque || c.t >= fin) continue;
        const rel = (c.t - l.t) / Math.max(0.5, fin - l.t);
        marcas.push({ pos: inicioDePalabra(texto, rel * texto.length), nombre: c.nombre });
      }
      marcas.sort((a, b) => a.pos - b.pos);
      const limpias = marcas.filter((m, i) => m.nombre !== marcas[i - 1]?.nombre);
      // Acordes que suenan después de cantar la línea y antes de la siguiente.
      const limite = k < estrofa.length - 1 ? (cantadas[l.n + 1]?.t ?? fin) - lead : (interludio ? finEstrofa : hastaSig - lead);
      const despues = cambios.filter((c) => c.t >= fin && c.t < limite).map((c) => c.nombre);
      const cola = despues.length ? comprimir(despues).vuelta.filter((x, i) => i > 0 || x !== limpias[limpias.length - 1]?.nombre) : [];
      const render = ponerAcordes(texto, limpias) + (cola.length ? ' ' + cola.map((x) => `[${x}]`).join(' ') : '');
      return { n: l.n, texto, clave: normalizar(l.texto), render, seq: [...limpias.map((m) => m.nombre), ...cola].join(' ') };
    });
    // Repeticiones de una misma línea dentro de la estrofa: cada una vota aparte.
    const vistas = new Map();
    for (const l of lineas) { const k = vistas.get(l.clave) || 0; vistas.set(l.clave, k + 1); l.clave += '#' + k; }
    return { lineas, finEstrofa, hastaSig, interludio };
  });

  // 2) Partes que se repiten: en cada línea gana la secuencia de acordes más detectada.
  if (cambios.length) {
    const porGrupo = new Map();
    bloques.forEach((b, e) => { const x = nombres[e].grupo; if (!porGrupo.has(x)) porGrupo.set(x, []); porGrupo.get(x).push(b); });
    for (const bs of porGrupo.values()) {
      if (bs.length < 2) continue;
      const votos = new Map();
      for (const b of bs) for (const l of b.lineas) {
        if (!votos.has(l.clave)) votos.set(l.clave, new Map());
        const v = votos.get(l.clave), x = v.get(l.seq) || { veces: 0, render: l.render };
        x.veces++;
        v.set(l.seq, x);
      }
      const ganador = (clave) => [...votos.get(clave).entries()].sort((a, b) => b[1].veces - a[1].veces)[0];
      for (const b of bs) {
        // Si casi nada coincide (cambio de tono, otro arreglo), se deja como sonó.
        if (promedio(b.lineas.map((l) => parecidoAcordes(l.seq, ganador(l.clave)[0]))) < 0.5) continue;
        for (const l of b.lineas) { const [seq, x] = ganador(l.clave); l.seq = seq; l.render = x.render; }
      }
    }
  }

  // 3) Texto final.
  const salida = [], origen = [];
  const poner = (linea, ns = null) => { salida.push(linea); origen.push(ns); };
  const instrumental = (nombre, desde, hasta) => {
    const dentro = cambios.filter((c) => c.t >= desde - pulso * 0.5 && c.t < hasta - pulso * 0.5).map((c) => c.nombre);
    const alEmpezar = desde > 0 ? activo(desde)?.nombre : null;
    if (alEmpezar && dentro[0] !== alEmpezar) dentro.unshift(alEmpezar);
    if (!dentro.length) return false;
    const { vuelta, veces, cortado } = comprimir(dentro);
    poner(`{comment: ${nombre}${veces > 1 ? ` (x${veces})` : ''}}`);
    poner(vuelta.map((x) => `[${x}]`).join(' ') + (cortado ? ' […]' : ''));
    poner('');
    return true;
  };

  if (cambios.length && lista[0][0].t >= Math.max(2, pulso * 4)) instrumental('Intro', 0, lista[0][0].t);
  let encabezado = -1, mostradas = [], firmaAnterior = null, enLibre = false, separado = true;
  const cerrarLibre = () => { if (enLibre) { while (salida[salida.length - 1] === '') { salida.pop(); origen.pop(); } poner('{end_of_verse}'); poner(''); enLibre = false; } };
  for (let e = 0; e < lista.length; e++) {
    const b = bloques[e], { grupo, nombre } = nombres[e];
    const firma = b.lineas.map((l) => l.clave + '|' + l.seq).join('\n');
    const anterior = e > 0 ? nombres[e - 1] : null;
    if (!separado && anterior?.grupo === grupo && firma === firmaAnterior && encabezado >= 0) {
      // Igual a la anterior y seguida: «Coro» → «Coro (x2)» → «Coro (x3)».
      const m = salida[encabezado].match(/\(x(\d+)\)\}$/);
      salida[encabezado] = m ? salida[encabezado].replace(/\(x\d+\)\}$/, `(x${+m[1] + 1})}`) : salida[encabezado].replace(/\}$/, ' (x2)}');
      b.lineas.forEach((l, k) => origen[mostradas[k]]?.push(l.n));
    } else {
      if (nombre === 'Espontáneo' && enLibre && !separado) poner('');   // la misma parte libre sigue
      else {
        cerrarLibre();
        encabezado = salida.length;
        if (nombre === 'Espontáneo') { poner(`{start_of_verse: ${nombre}}`); enLibre = true; } else poner(`{comment: ${nombre}}`);
      }
      mostradas = b.lineas.map((l) => { poner(l.render, [l.n]); return salida.length - 1; });
      if (!enLibre) poner('');
    }
    firmaAnterior = firma;
    separado = false;
    const ultima = e === lista.length - 1;
    if (b.interludio) {
      cerrarLibre();
      separado = instrumental(ultima ? 'Final' : 'Interludio', b.finEstrofa, ultima ? Math.max(durTotal, b.finEstrofa) : b.hastaSig);
    }
  }
  cerrarLibre();

  const texto = salida.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const renglones = new Array(cantadas.length).fill(-1);
  let r = 0;
  origen.forEach((ns) => { if (ns) { ns.forEach((n) => { renglones[n] = r; }); r++; } });
  return {
    texto,
    tono,
    partes: (texto.match(/\{(?:comment|start_of_verse): ([^}]+)\}/g) || []).map((x) => x.replace(/^\{[a-z_]+: |\}$/g, '')),
    acordesPuestos: (texto.match(/\[[^\]…]+\]/g) || []).length,
    renglones,
  };
}

// Tiempos de la letra para «seguir la grabación» en el modo escenario: [segundo, texto, renglón].
export function datosSincronia(sincronizada, { id = null, duracion = 0, renglones = [], fuente = 'lrclib' } = {}) {
  const lineas = leerSincronia(sincronizada).filter((l) => l.texto).map((l, n) => [+l.t.toFixed(2), l.texto, renglones[n] ?? -1]);
  return lineas.length ? { fuente, id, duracion, lineas } : null;
}
