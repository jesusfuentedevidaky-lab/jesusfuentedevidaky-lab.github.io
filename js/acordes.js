// Motor de acordes para Alabanza: lee, convierte y transporta canciones.
// Formato guardado: ChordPro ([G]palabra, {comment: Coro}, {soc}/{eoc}).
// También entiende el texto copiado de Cifra Club, letras.com u otras páginas
// (acordes en una línea y la letra debajo) y lo convierte a ChordPro.
// Sin dependencias: lo usan el panel, el modo escenario y la proyección.

const NOTAS_SOST = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTAS_BEMOL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const INDICE = { C: 0, 'B#': 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, 'E#': 5, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11 };
const LATINO = { do: 'C', re: 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' };
// Tonos que se escriben con bemoles.
const TONOS_BEMOL = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

export const TONOS = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

// Acorde: raíz, calidad/extensiones y bajo opcional. Acepta notación latina (Do, Re, Sol#m…).
const RAIZ = '(?:[A-G]|Do|Re|Mi|Fa|Sol|La|Si)[#b♯♭]?';
const CALIDAD = "(?:maj|Maj|min|dim|aug|sus|add|m|M|º|°|ø|\\+|-|\\d|\\(|\\)|b|#|♯|♭|\\/(?=\\d)|,|')*";
const ACORDE_RE = new RegExp(`^(${RAIZ})(${CALIDAD})(?:\\/(${RAIZ}))?$`);

function normalizarNota(n) {
  if (!n) return n;
  n = n.replace('♯', '#').replace('♭', 'b');
  const m = n.match(/^(Do|Re|Mi|Fa|Sol|La|Si)(.*)$/i);
  return m ? LATINO[m[1].toLowerCase()] + m[2] : n;
}

export function esAcorde(t) {
  if (!t || t.length > 14) return false;
  const m = t.match(ACORDE_RE);
  if (!m) return false;
  // «La», «Mi», «Si», «Do», «Re», «Fa» solas son palabras comunes: solo cuentan con algo más (Lam, Sol7…).
  if (/^(La|Mi|Si|Do|Re|Fa|Sol)$/.test(t)) return false;
  return true;
}

// Una línea de solo acordes (permite | - x2 (2x) y paréntesis de repetición).
function esLineaDeAcordes(linea) {
  const fichas = linea.replace(/[|]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!fichas.length) return false;
  let acordes = 0;
  for (const f of fichas) {
    const limpio = f.replace(/^\(|\)$/g, '');
    if (esAcorde(limpio)) acordes++;
    else if (!/^(x\d+|\d+x|\(?x?\d+x?\)?|-+|\/+|%|N\.?C\.?|\.{2,})$/i.test(f)) return false;
  }
  return acordes > 0;
}

const SECCION_RE = /^\s*\[?\s*((?:intro(?:ducci[oó]n)?|verso|verses?|estrofa|pre-?coro|pre-?chorus|pr[eé]-?refr[aã]o|coro|estribillo|refr[aã]o|chorus|bridge|puente|ponte|interludio|interlude|instrumental|solo|final|outro|tag|vamp|parte|primera parte|segunda parte|tercera parte|primeira parte|segunda|terceira parte|precoro|post-?coro|espont[aá]neo|declaraci[oó]n)(?:\s*\d+)?(?:\s*\(?\s*x?\d+x?\s*\)?)?)\s*\]?\s*:?\s*(.*)$/i;

// ¿La línea es solo un encabezado («Coro», «[Verso 2]», «Puente:»)?
export function pareceEncabezado(l) {
  const sec = l.match(SECCION_RE);
  return !!sec && sec[2] === '' && !/\[[A-G]/.test(l);
}

function nombreSeccion(n) {
  const t = n.trim().replace(/\s+/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

// ¿El texto ya está en ChordPro? (acordes entre corchetes pegados a la letra, o directivas)
export function esChordPro(texto) {
  if (/^\s*\{[a-z_]+[:}]/im.test(texto)) return true;
  const corchetes = texto.match(/\[([^\]\n]{1,14})\]/g) || [];
  return corchetes.filter((c) => esAcorde(c.slice(1, -1))).length >= 2;
}

// ¿Parece copiado de una página de acordes (acordes arriba, letra abajo)?
export function tieneAcordesEncima(texto) {
  return texto.split('\n').filter((l) => l.trim() && esLineaDeAcordes(l)).length >= 2;
}

// Convierte «acordes encima de la letra» a ChordPro.
export function aChordPro(texto) {
  const lineas = texto.replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  const sal = [];
  for (let i = 0; i < lineas.length; i++) {
    let l = lineas[i].replace(/\s+$/, '');
    // Encabezados: «[Coro]», «Coro:», «[Intro] G D Em C»
    const sec = l.match(SECCION_RE);
    if (sec && (sec[2] === '' || esLineaDeAcordes(sec[2]))) {
      sal.push(`{comment: ${nombreSeccion(sec[1])}}`);
      if (!sec[2]) continue;
      l = sec[2];
    }
    if (l.trim() && esLineaDeAcordes(l)) {
      const sig = lineas[i + 1]?.replace(/\s+$/, '') ?? '';
      const posiciones = [];
      l.replace(/\S+/g, (f, p) => { const a = f.replace(/^\(|\)$/g, ''); if (esAcorde(a)) posiciones.push([p, a]); return f; });
      if (sig.trim() && !esLineaDeAcordes(sig) && !(sig.match(SECCION_RE) && sig.match(SECCION_RE)[2] === '')) {
        // Insertar los acordes en la letra, de derecha a izquierda para no correr las posiciones.
        let letra = sig.padEnd(Math.max(sig.length, (posiciones.at(-1)?.[0] ?? 0)), ' ');
        for (let k = posiciones.length - 1; k >= 0; k--) {
          const [p, a] = posiciones[k];
          letra = letra.slice(0, p) + `[${a}]` + letra.slice(p);
        }
        sal.push(letra.replace(/\s+$/, ''));
        i++;
      } else {
        sal.push(posiciones.map(([, a]) => `[${a}]`).join(' '));
      }
      continue;
    }
    sal.push(l);
  }
  return sal.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Lo que se guarda: si viene con acordes encima, se convierte; si ya es ChordPro o solo letra, igual.
export function prepararTexto(texto) {
  const t = (texto || '').replace(/\r/g, '');
  if (!esChordPro(t) && tieneAcordesEncima(t)) return aChordPro(t);
  return t.trim();
}

// ---------- Transposición ----------
export function semitonos(de, a) {
  const x = INDICE[normalizarNota(raizDeTono(de))], y = INDICE[normalizarNota(raizDeTono(a))];
  if (x == null || y == null) return 0;
  return ((y - x) % 12 + 12) % 12;
}
const raizDeTono = (t) => (t || '').match(/^(?:[A-G]|Do|Re|Mi|Fa|Sol|La|Si)[#b♯♭]?/)?.[0] || '';
export const esMenor = (t) => /m$/.test(t || '') && !/maj$/i.test(t || '');

export function usaBemoles(tono) {
  return TONOS_BEMOL.has(tono);
}

function moverNota(n, s, bemoles) {
  const i = INDICE[normalizarNota(n)];
  if (i == null) return n;
  return (bemoles ? NOTAS_BEMOL : NOTAS_SOST)[(i + s + 12) % 12];
}

export function transportarTono(tono, s) {
  if (!tono) return tono;
  const raiz = raizDeTono(tono);
  const resto = tono.slice(raiz.length);
  const sinB = moverNota(raiz, s, false);
  const conB = moverNota(raiz, s, true);
  // Elegir la escritura más usada para ese tono.
  return TONOS_BEMOL.has(conB + resto) || (!TONOS.includes(sinB + resto) && TONOS.includes(conB + resto)) ? conB + resto : sinB + resto;
}

export function transportarAcorde(acorde, s, bemoles) {
  const m = acorde.match(ACORDE_RE);
  if (!m) return acorde;
  const [, raiz, calidad, bajo] = m;
  return moverNota(raiz, s, bemoles) + calidad + (bajo ? '/' + moverNota(bajo, s, bemoles) : '');
}

// Números de Nashville (1–7) respecto al tono.
const GRADOS = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];
export function aNashville(acorde, tono) {
  const m = acorde.match(ACORDE_RE);
  if (!m || !tono) return acorde;
  let base = INDICE[normalizarNota(raizDeTono(tono))];
  if (esMenor(tono)) base = (base + 3) % 12;   // en tono menor, se cuenta desde su relativo mayor
  const grado = (n) => GRADOS[(INDICE[normalizarNota(n)] - base + 12) % 12];
  return grado(m[1]) + m[2] + (m[3] ? '/' + grado(m[3]) : '');
}

// Adivina el tono con el primer y el último acorde (suele ser la tónica).
export function adivinarTono(texto) {
  const acordes = [...(texto || '').matchAll(/\[([^\]]+)\]/g)].map((x) => x[1]).filter(esAcorde);
  if (!acordes.length) return '';
  const raizDe = (a) => { const m = a.match(ACORDE_RE); return normalizarNota(m[1]) + (/^m(?!aj)/.test(m[2]) ? 'm' : ''); };
  const cuenta = {};
  acordes.forEach((a, i) => { const r = raizDe(a); cuenta[r] = (cuenta[r] || 0) + (i === 0 || i === acordes.length - 1 ? 3 : 1); });
  return Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0][0];
}

// ---------- Lectura ----------
// Devuelve secciones: [{ nombre, tipo, lineas: [[{ acorde, texto }]] }]
export function leer(texto) {
  const secciones = [];
  let actual = null, entorno = false;
  const cerrar = () => { while (actual && actual.lineas.length && esVacia(actual.lineas[actual.lineas.length - 1])) actual.lineas.pop(); };
  const nueva = (nombre = '') => { cerrar(); actual = { nombre, tipo: tipoDeSeccion(nombre), lineas: [] }; secciones.push(actual); };
  for (const crudo of (texto || '').replace(/\r/g, '').split('\n')) {
    const l = crudo.replace(/\s+$/, '');
    const dir = l.match(/^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i);
    if (dir) {
      const [, d, v = ''] = dir;
      const k = d.toLowerCase();
      const inicio = k.match(/^start_of_(\w+)$/) || (['soc', 'sov', 'sob'].includes(k) && [k, { soc: 'chorus', sov: 'verse', sob: 'bridge' }[k]]);
      if (['comment', 'c', 'comment_italic', 'ci', 'comment_box', 'cb', 'section', 'seccion'].includes(k)) { nueva(v); entorno = false; }
      else if (inicio) {
        const porDefecto = { chorus: 'Coro', verse: 'Verso', bridge: 'Puente', intro: 'Intro', outro: 'Final' }[inicio[1]] || '';
        nueva(v || porDefecto);
        entorno = true;
      } else if (/^end_of_\w+$/.test(k) || ['eoc', 'eov', 'eob'].includes(k)) { cerrar(); actual = null; entorno = false; }
      continue;
    }
    if (!l.trim()) {
      // Dentro de un entorno la línea en blanco solo separa estrofas de la misma parte.
      if (entorno && actual) { if (actual.lineas.length && !esVacia(actual.lineas[actual.lineas.length - 1])) actual.lineas.push([{ acorde: null, texto: '' }]); }
      else if (actual && actual.lineas.length) actual = null;
      continue;
    }
    // Letra sin acordes con encabezado al estilo «Coro:» o «[Coro]»
    const sec = l.match(SECCION_RE);
    if (sec && sec[2] === '' && !/\[[A-G]/.test(l)) { nueva(nombreSeccion(sec[1])); entorno = false; continue; }
    if (!actual) nueva('');
    actual.lineas.push(partirLinea(l));
  }
  cerrar();
  return secciones.filter((s) => s.lineas.length || s.nombre);
}
const esVacia = (linea) => linea.every((p) => p.acorde === null && !p.texto.trim());

function partirLinea(l) {
  const partes = [];
  const re = /\[([^\]]*)\]/g;
  let ultimo = 0, acorde = null, m;
  while ((m = re.exec(l))) {
    const texto = l.slice(ultimo, m.index);
    if (texto || acorde !== null) partes.push({ acorde, texto });
    acorde = m[1];
    ultimo = re.lastIndex;
  }
  partes.push({ acorde, texto: l.slice(ultimo) });
  return partes.filter((p, i) => p.acorde !== null || p.texto || i === 0);
}

export function tipoDeSeccion(nombre) {
  const n = (nombre || '').toLowerCase();
  if (/pre-?coro|pre-?chorus|pr[eé]-?refr/.test(n)) return 'precoro';
  if (/coro|estribillo|refr|chorus/.test(n)) return 'coro';
  if (/puente|bridge|ponte/.test(n)) return 'puente';
  if (/intro|interlud|instrument|solo|final|outro|tag|vamp/.test(n)) return 'instrumental';
  if (/espont|ministr|declara|exhorta/.test(n)) return 'libre';
  if (/verso|estrofa|verse|parte/.test(n)) return 'verso';
  return n ? 'otro' : '';
}

// Solo la letra (para la proyección): sin acordes, sin directivas, estrofas separadas por línea en blanco.
export function soloLetra(texto) {
  return leer(texto).map((s) => s.lineas.map((l) => {
    const t = l.map((p) => p.texto).join('').replace(/\s{2,}/g, ' ').trim();
    return t || (l.some((p) => p.acorde) ? null : '');
  }).filter((x) => x !== null).join('\n').replace(/\n{2,}/g, '\n\n').trim()).filter(Boolean).join('\n\n');
}

export const tieneAcordes = (texto) => /\[[^\]]+\]/.test(texto || '');
