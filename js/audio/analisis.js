// Análisis musical de una grabación: pulso (BPM), compás, tono y acordes en el tiempo.
// Sin DOM ni dependencias: corre en un Worker del navegador y también en Node (pruebas).
//
// Pasos:
//  1. Envolvente de ataques (FFT 1024) → tempo por autocorrelación → pulsos por programación dinámica.
//  2. Cromagrama (FFT 8192) con blanqueo espectral → 12 notas por instante (agudos y bajos aparte).
//  3. Tono: perfiles de Krumhansl sobre el cromagrama total.
//  4. Acordes: cromagrama promediado por pulso, comparado con plantillas (con armónicos)
//     y suavizado con un modelo oculto de Markov (Viterbi) que favorece los acordes del tono.
//  5. Bajo distinto de la raíz (G/B, D/F#) y compás 3/4 o 4/4 por el acento de los pulsos.

export const SR = 22050;

// ---------- FFT radix-2 ----------
function crearFFT(n) {
  const niveles = Math.round(Math.log2(n));
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) { let x = i, r = 0; for (let j = 0; j < niveles; j++) { r = (r << 1) | (x & 1); x >>>= 1; } rev[i] = r; }
  return (re, im) => {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let tam = 2; tam <= n; tam <<= 1) {
      const mitad = tam >> 1, paso = n / tam;
      for (let i = 0; i < n; i += tam) {
        for (let j = i, k = 0; j < i + mitad; j++, k += paso) {
          const l = j + mitad;
          const tre = re[l] * cos[k] + im[l] * sin[k];
          const tim = im[l] * cos[k] - re[l] * sin[k];
          re[l] = re[j] - tre; im[l] = im[j] - tim; re[j] += tre; im[j] += tim;
        }
      }
    }
  };
}
const hann = (n) => { const w = new Float64Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)); return w; };

// ---------- 1. Ataques, tempo y pulsos ----------
export function envolventeAtaques(pcm, avisar) {
  const N = 1024, H = 256, fft = crearFFT(N), w = hann(N);
  const cuadros = Math.max(1, Math.floor((pcm.length - N) / H) + 1);
  const kMax = Math.floor(8000 / (SR / N));
  const env = new Float32Array(cuadros);
  const re = new Float64Array(N), im = new Float64Array(N);
  let antes = new Float64Array(kMax), ahora = new Float64Array(kMax);
  for (let f = 0; f < cuadros; f++) {
    const o = f * H;
    for (let i = 0; i < N; i++) { re[i] = (pcm[o + i] || 0) * w[i]; im[i] = 0; }
    fft(re, im);
    let flujo = 0;
    for (let k = 1; k < kMax; k++) {
      const l = Math.log1p((100 * Math.hypot(re[k], im[k])) / (N / 4));
      ahora[k] = l;
      const d = l - antes[k];
      if (d > 0) flujo += d;
    }
    env[f] = f === 0 ? 0 : flujo;
    const t = antes; antes = ahora; ahora = t;
    if (avisar && f % 4000 === 0) avisar(f / cuadros);
  }
  // Quitar la tendencia (media de ~0,5 s), dejar solo lo positivo y normalizar.
  const fps = SR / H, ancho = Math.round(fps * 0.25);
  const acum = new Float64Array(cuadros + 1);
  for (let i = 0; i < cuadros; i++) acum[i + 1] = acum[i] + env[i];
  const sal = new Float32Array(cuadros);
  let s2 = 0;
  for (let i = 0; i < cuadros; i++) {
    const a = Math.max(0, i - ancho), b = Math.min(cuadros, i + ancho + 1);
    const v = Math.max(0, env[i] - (acum[b] - acum[a]) / (b - a));
    sal[i] = v; s2 += v * v;
  }
  const desv = Math.sqrt(s2 / cuadros) || 1;
  for (let i = 0; i < cuadros; i++) sal[i] /= desv;
  return { env: sal, fps };
}

// periodoArmonico: cada cuántos segundos cambian los acordes (suele ser un compás).
// El pulso correcto divide ese período en 2, 3, 4, 6 u 8 tiempos.
export function estimarTempo(env, fps, { min = 50, max = 190, centro = 92, periodoArmonico = 0 } = {}) {
  const n = env.length;
  const lagMin = Math.floor((60 * fps) / max), lagMax = Math.ceil((60 * fps) / min);
  const ac = new Float64Array(2 * lagMax + 2);
  for (let lag = lagMin; lag <= Math.min(2 * lagMax + 1, n - 1); lag++) {
    let s = 0;
    for (let i = lag; i < n; i++) s += env[i] * env[i - lag];
    ac[lag] = s / (n - lag);
  }
  const armonia = (bpm) => {
    if (!periodoArmonico) return 1;
    let m = 0;
    for (const [tiempos, peso] of [[4, 1], [2, 0.75], [3, 0.7], [8, 0.5], [6, 0.5]]) {
      const esperado = (60 * tiempos) / periodoArmonico;
      m = Math.max(m, peso * Math.exp(-0.5 * (Math.log2(bpm / esperado) / 0.035) ** 2));
    }
    return 0.25 + m;
  };
  const puntaje = (lag) => {
    const bpm = (60 * fps) / lag;
    const peso = Math.exp(-0.5 * (Math.log2(bpm / centro) / 1.0) ** 2);
    return peso * armonia(bpm) * (ac[lag] + 0.5 * (ac[2 * lag] || 0) + 0.25 * (ac[Math.round(lag / 2)] || 0));
  };
  let mejor = lagMin, mejorV = -Infinity;
  for (let lag = lagMin; lag <= lagMax; lag++) { const v = puntaje(lag); if (v > mejorV) { mejorV = v; mejor = lag; } }
  // Interpolación parabólica para afinar.
  const a = ac[mejor - 1] || 0, b = ac[mejor], c = ac[mejor + 1] || 0;
  const d = a - 2 * b + c;
  const fino = d < 0 ? mejor + (0.5 * (a - c)) / d : mejor;
  return (60 * fps) / fino;
}

export function seguirPulso(env, fps, bpm, firmeza = 100) {
  const n = env.length, p = (60 * fps) / bpm;
  const lo = Math.max(1, Math.round(p / 2)), hi = Math.round(2 * p);
  const pen = new Float64Array(hi + 1);
  for (let tau = lo; tau <= hi; tau++) pen[tau] = -firmeza * Math.log(tau / p) ** 2;
  const puntos = new Float64Array(n), previo = new Int32Array(n).fill(-1);
  for (let t = 0; t < n; t++) {
    let mejor = -Infinity, arg = -1;
    for (let tau = lo; tau <= hi && t - tau >= 0; tau++) {
      const v = puntos[t - tau] + pen[tau];
      if (v > mejor) { mejor = v; arg = t - tau; }
    }
    if (arg >= 0 && mejor > 0) { puntos[t] = env[t] + mejor; previo[t] = arg; }
    else puntos[t] = env[t];
  }
  // Terminar en el mejor punto del último período.
  let fin = n - 1, mejorFin = -Infinity;
  for (let t = Math.max(0, n - Math.ceil(p)); t < n; t++) if (puntos[t] > mejorFin) { mejorFin = puntos[t]; fin = t; }
  const pulsos = [];
  for (let t = fin; t >= 0; t = previo[t]) { pulsos.push(t / fps); if (previo[t] < 0) break; }
  return pulsos.reverse();
}

// ---------- 2. Cromagrama ----------
const MIN_M = 33, MAX_M = 96;   // La1 (55 Hz) a Do7
export function cromagrama(pcm, avisar) {
  const N = 8192, H = 2048, fft = crearFFT(N), w = hann(N);
  const cuadros = Math.max(1, Math.floor((pcm.length - N) / H) + 1);
  const NS = MAX_M - MIN_M;
  const kMax = Math.ceil((440 * 2 ** ((MAX_M + 0.5 - 69) / 12)) / (SR / N)) + 1;
  const binM = new Int16Array(kMax).fill(-1), binW = new Float64Array(kMax), suma = new Float64Array(NS);
  for (let k = 1; k < kMax; k++) {
    const f = (k * SR) / N, p = 69 + 12 * Math.log2(f / 440), m = Math.round(p);
    if (m < MIN_M || m >= MAX_M) continue;
    binM[k] = m - MIN_M; binW[k] = Math.exp(-0.5 * ((p - m) / 0.3) ** 2); suma[m - MIN_M] += binW[k];
  }
  const agudo = new Float32Array(cuadros * 12), grave = new Float32Array(cuadros * 12), energia = new Float32Array(cuadros);
  const re = new Float64Array(N), im = new Float64Array(N), S = new Float64Array(NS);
  for (let f = 0; f < cuadros; f++) {
    const o = f * H;
    let e = 0;
    for (let i = 0; i < N; i++) { const x = pcm[o + i] || 0; e += x * x; re[i] = x * w[i]; im[i] = 0; }
    energia[f] = Math.sqrt(e / N);
    fft(re, im);
    S.fill(0);
    for (let k = 1; k < kMax; k++) {
      const m = binM[k];
      if (m >= 0) S[m] += binW[k] * Math.log1p((100 * Math.hypot(re[k], im[k])) / (N / 4));
    }
    for (let i = 0; i < NS; i++) S[i] /= suma[i] || 1;
    // Blanqueo: restar el fondo local (±6 semitonos) deja los picos armónicos y quita ruido y platillos.
    for (let i = 0; i < NS; i++) {
      let s = 0, c = 0;
      for (let j = Math.max(0, i - 6); j <= Math.min(NS - 1, i + 6); j++) { s += S[j]; c++; }
      const v = Math.max(0, S[i] - s / c);
      const m = i + MIN_M, pc = m % 12;
      if (m >= 48) agudo[f * 12 + pc] += v;
      if (m < 57) grave[f * 12 + pc] += v;
    }
    if (avisar && f % 300 === 0) avisar(f / cuadros);
  }
  return { agudo, grave, energia, cuadros, tiempo: (f) => (f * H + N / 2) / SR };
}

// Cada cuánto cambia la armonía: autocorrelación de la «novedad» del cromagrama (1,5 a 8 s).
export function periodoArmonico(cg) {
  const H = 2048, fps = SR / H, n = cg.cuadros;
  if (n < fps * 6) return 0;
  const nov = new Float64Array(n);
  for (let t = 2; t < n; t++) {
    let d = 0, na = 0, nb = 0;
    for (let k = 0; k < 12; k++) { const a = cg.agudo[t * 12 + k], b = cg.agudo[(t - 2) * 12 + k]; d += a * b; na += a * a; nb += b * b; }
    nov[t] = 1 - d / (Math.sqrt(na * nb) || 1);
  }
  let mejor = 0, mejorV = -Infinity, prevV = -Infinity, subiendo = false;
  for (let lag = Math.floor(fps * 1.5); lag <= Math.min(n - 1, Math.ceil(fps * 8)); lag++) {
    let s = 0;
    for (let i = lag; i < n; i++) s += nov[i] * nov[i - lag];
    const v = s / (n - lag);
    if (subiendo && v < prevV && prevV > mejorV) { mejorV = prevV; mejor = lag - 1; }
    subiendo = v >= prevV; prevV = v;
  }
  return mejor ? mejor / fps : 0;
}

// ---------- 3. Tono ----------
const PERFIL_MAYOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const PERFIL_MENOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function correlacion(a, b) {
  const n = a.length; let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let s = 0, sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; s += x * y; sa += x * x; sb += y * y; }
  return s / (Math.sqrt(sa * sb) || 1);
}
export function estimarTono(perfil) {
  const opciones = [];
  for (let t = 0; t < 12; t++) {
    const rot = (P) => Array.from({ length: 12 }, (_, i) => P[(i - t + 12) % 12]);
    opciones.push({ tonica: t, menor: false, r: correlacion(perfil, rot(PERFIL_MAYOR)) });
    opciones.push({ tonica: t, menor: true, r: correlacion(perfil, rot(PERFIL_MENOR)) });
  }
  opciones.sort((a, b) => b.r - a.r);
  return { ...opciones[0], segundo: opciones[1], confianza: opciones[0].r - opciones[1].r };
}

// ---------- 4. Acordes ----------
// 24 acordes (12 mayores, 12 menores) + «sin acorde». Plantillas con armónicos (2.º, 3.º y 4.º).
const ACORDES = [];
for (let r = 0; r < 12; r++) for (const menor of [false, true]) ACORDES.push({ raiz: r, menor });
const PLANTILLAS = ACORDES.map(({ raiz, menor }) => {
  const v = new Float64Array(12);
  for (const iv of [0, menor ? 3 : 4, 7]) {
    const n = (raiz + iv) % 12;
    v[n] += 1 + 0.6 + 0.216;      // fundamental, octava y doble octava
    v[(n + 7) % 12] += 0.36;      // tercer armónico (la quinta)
  }
  return v;
});

// Peso de cada acorde según el tono (los del tono son los más probables).
function pesosDelTono(tono) {
  const T = tono.menor ? (tono.tonica + 3) % 12 : tono.tonica;   // en menor, se usa el relativo mayor
  const pesos = new Float64Array(24).fill(0.06);
  const poner = (iv, menor, p) => { pesos[((T + iv) % 12) * 2 + (menor ? 1 : 0)] = p; };
  poner(0, false, 1); poner(5, false, 1); poner(7, false, 1); poner(9, true, 1);    // I IV V vi
  poner(2, true, 0.7); poner(4, true, 0.45);                                          // ii iii
  poner(10, false, 0.4); poner(2, false, 0.25); poner(4, false, 0.25);               // bVII, II (V/V), III (V/vi)
  poner(8, false, 0.25); poner(5, true, 0.2); poner(7, true, 0.12);                   // bVI, iv, v
  if (tono.menor) poner(4, false, 0.45);                                              // V del relativo menor
  return pesos;
}

function viterbi(obs, pesos, quedarse = 0.82) {
  const T = obs.length, S = 25;   // 24 acordes + 24 = sin acorde
  if (!T) return [];
  const logPeso = Array.from(pesos, (p) => Math.log(p));
  const trans = Array.from({ length: S }, (_, i) => {
    const fila = new Float64Array(S);
    let total = 0;
    for (let j = 0; j < 24; j++) if (j !== i) total += pesos[j];
    for (let j = 0; j < S; j++) {
      if (j === i) fila[j] = Math.log(quedarse);
      else if (j === 24) fila[j] = Math.log(0.02);
      else if (i === 24) fila[j] = Math.log((1 - quedarse) * pesos[j] / total);
      else fila[j] = Math.log(((1 - quedarse - 0.02) * pesos[j]) / total);
    }
    return fila;
  });
  let delta = Float64Array.from({ length: S }, (_, j) => obs[0][j] + (j < 24 ? logPeso[j] : Math.log(0.05)));
  const atras = [];
  for (let t = 1; t < T; t++) {
    const nuevo = new Float64Array(S), arg = new Int8Array(S);
    for (let j = 0; j < S; j++) {
      let m = -Infinity, a = 0;
      for (let i = 0; i < S; i++) { const v = delta[i] + trans[i][j]; if (v > m) { m = v; a = i; } }
      nuevo[j] = m + obs[t][j]; arg[j] = a;
    }
    atras.push(arg); delta = nuevo;
  }
  let fin = 0;
  for (let j = 1; j < S; j++) if (delta[j] > delta[fin]) fin = j;
  const camino = new Array(T);
  camino[T - 1] = fin;
  for (let t = T - 1; t > 0; t--) camino[t - 1] = atras[t - 1][camino[t]];
  return camino;
}

// ---------- 5. Todo junto ----------
export function analizar(pcm, { avisar = () => {}, bpm: bpmDado = null } = {}) {
  const duracion = pcm.length / SR;
  avisar('pulso', 0);
  const { env, fps } = envolventeAtaques(pcm, (x) => avisar('pulso', x * 0.3));
  avisar('notas', 0.3);
  const cg = cromagrama(pcm, (x) => avisar('notas', 0.3 + x * 0.6));
  const armonico = periodoArmonico(cg);
  const bpmAudio = bpmDado || estimarTempo(env, fps, { periodoArmonico: armonico });
  let pulsos = seguirPulso(env, fps, bpmAudio);

  // Silencio: cuadros con energía muy baja (antes de empezar y al terminar).
  const energias = Array.from(cg.energia).sort((a, b) => a - b);
  const mediana = energias[Math.floor(energias.length / 2)] || 0;
  const umbral = mediana * 0.12;
  let primero = 0;
  while (primero < cg.cuadros && cg.energia[primero] < umbral) primero++;
  let ultimo = cg.cuadros - 1;
  while (ultimo > primero && cg.energia[ultimo] < umbral) ultimo--;
  const inicioSonido = Math.max(0, cg.tiempo(primero) - 0.2);
  const finSonido = cg.tiempo(ultimo);
  pulsos = pulsos.filter((t) => t >= inicioSonido - 0.1 && t <= finSonido + 0.3);
  if (pulsos.length < 4) {   // grabación muy corta o sin ritmo: pulsos regulares
    pulsos = [];
    for (let t = inicioSonido; t < finSonido; t += 60 / bpmAudio) pulsos.push(t);
  }

  // Perfil total para el tono.
  const perfil = new Float64Array(12);
  for (let f = primero; f <= ultimo; f++) for (let k = 0; k < 12; k++) perfil[k] += cg.agudo[f * 12 + k] + 0.5 * cg.grave[f * 12 + k];
  let tono = estimarTono(Array.from(perfil));

  // Cromagrama por pulso.
  const porPulso = [];
  let f = 0;
  for (let i = 0; i < pulsos.length; i++) {
    const a = pulsos[i], b = pulsos[i + 1] ?? a + 60 / bpmAudio;
    const ag = new Float64Array(12), gr = new Float64Array(12);
    let e = 0, c = 0;
    while (f < cg.cuadros && cg.tiempo(f) < a) f++;
    let g = f;
    while (g < cg.cuadros && cg.tiempo(g) < b) {
      for (let k = 0; k < 12; k++) { ag[k] += cg.agudo[g * 12 + k]; gr[k] += cg.grave[g * 12 + k]; }
      e += cg.energia[g]; c++; g++;
    }
    if (!c && f < cg.cuadros) { for (let k = 0; k < 12; k++) { ag[k] = cg.agudo[f * 12 + k]; gr[k] = cg.grave[f * 12 + k]; } e = cg.energia[f]; c = 1; }
    porPulso.push({ t: a, ag, gr, e: c ? e / c : 0 });
  }

  const observar = (k = 12) => porPulso.map(({ ag, gr, e }) => {
    const v = Array.from(ag, (x, i) => x + 0.3 * gr[i]);
    const o = new Float64Array(25);
    for (let j = 0; j < 24; j++) o[j] = k * correlacion(v, PLANTILLAS[j]);
    o[24] = e < umbral ? k : -k * 0.6;
    return o;
  });
  const obs = observar();
  let camino = viterbi(obs, pesosDelTono(tono));

  // Afinar el tono con los acordes: entre el tono y su relativo, gana el que tenga más tiempo de tónica.
  const durAcorde = new Float64Array(25);
  camino.forEach((s) => durAcorde[s]++);
  const T = tono.menor ? (tono.tonica + 3) % 12 : tono.tonica;   // relativo mayor
  const mayorI = durAcorde[T * 2], menorVi = durAcorde[((T + 9) % 12) * 2 + 1];
  const finalAcorde = [...camino].reverse().find((s) => s < 24);
  const terminaEnMenor = finalAcorde === ((T + 9) % 12) * 2 + 1;
  const tonoFinal = (menorVi > mayorI * 1.25 || (terminaEnMenor && menorVi > mayorI * 0.9))
    ? { tonica: (T + 9) % 12, menor: true } : { tonica: T, menor: false };
  if (tonoFinal.tonica !== tono.tonica || tonoFinal.menor !== tono.menor) {
    tono = { ...tono, ...tonoFinal };
    camino = viterbi(obs, pesosDelTono(tono));
  }

  // Segmentos de acordes (con bajo distinto si se nota claro: G/B, D/F#).
  const segmentos = [];
  for (let i = 0; i < camino.length; i++) {
    const s = camino[i];
    const ult = segmentos[segmentos.length - 1];
    if (ult && ult.s === s) { ult.fin = porPulso[i + 1]?.t ?? ult.fin + 60 / bpmAudio; ult.pulsos++; ult.idx.push(i); continue; }
    segmentos.push({ s, t: porPulso[i].t, fin: porPulso[i + 1]?.t ?? porPulso[i].t + 60 / bpmAudio, pulsos: 1, idx: [i] });
  }
  // Un acorde de un solo pulso entre dos iguales suele ser un error: se une.
  for (let i = 1; i < segmentos.length - 1; i++) {
    const a = segmentos[i - 1], b = segmentos[i], c = segmentos[i + 1];
    if (b.pulsos === 1 && a.s === c.s) { a.fin = c.fin; a.pulsos += 1 + c.pulsos; a.idx.push(...b.idx, ...c.idx); segmentos.splice(i, 2); i--; }
  }
  const acordes = segmentos.map((g) => {
    if (g.s === 24) return { t: g.t, fin: g.fin, raiz: null };
    const { raiz, menor } = ACORDES[g.s];
    const bajo = new Float64Array(12);
    g.idx.forEach((i) => porPulso[i].gr.forEach((x, k) => { bajo[k] += x; }));
    let bk = 0;
    for (let k = 1; k < 12; k++) if (bajo[k] > bajo[bk]) bk = k;
    const tercera = (raiz + (menor ? 3 : 4)) % 12;
    const conBajo = bk === tercera && bajo[tercera] > bajo[raiz] * 1.35 && g.pulsos >= 2 ? tercera : null;
    return { t: g.t, fin: g.fin, raiz, menor, bajo: conBajo };
  });

  // Compás: acento cada 3 o cada 4 pulsos.
  const acento = porPulso.map((p) => {
    const i = Math.round(p.t * fps);
    let m = 0;
    for (let j = Math.max(0, i - 3); j <= Math.min(env.length - 1, i + 3); j++) m = Math.max(m, env[j]);
    return m;
  });
  const contraste = (P) => {
    let mejor = 0;
    for (let fase = 0; fase < P; fase++) {
      let a = 0, na = 0, o = 0, no = 0;
      acento.forEach((v, i) => { if (i % P === fase) { a += v; na++; } else { o += v; no++; } });
      if (na && no) mejor = Math.max(mejor, a / na - o / no);
    }
    return mejor;
  };
  const c3 = contraste(3), c4 = contraste(4);
  const compas = c3 > c4 * 1.3 && c3 > 0.15 ? '3/4' : '4/4';

  avisar('listo', 1);
  return {
    duracion, bpm: Math.round(bpmAudio), compas, periodoArmonico: +armonico.toFixed(2),
    tono: { tonica: tono.tonica, menor: tono.menor, confianza: +tono.confianza.toFixed(3) },
    inicioSonido, finSonido,
    pulsos: pulsos.map((t) => +t.toFixed(3)),
    acordes: acordes.map((a) => ({ ...a, t: +a.t.toFixed(3), fin: +a.fin.toFixed(3) })),
    progresion: progresionPrincipal(acordes),
  };
}

// La vuelta de acordes que más se repite (p. ej. G D Em C).
export function progresionPrincipal(acordes) {
  const sec = acordes.filter((a) => a.raiz !== null).map((a) => `${a.raiz}${a.menor ? 'm' : ''}`);
  const limpia = sec.filter((x, i) => x !== sec[i - 1]);
  for (const L of [4, 3, 2]) {
    const cuenta = new Map();
    for (let i = 0; i + L <= limpia.length; i++) {
      const clave = limpia.slice(i, i + L).join(' ');
      if (new Set(limpia.slice(i, i + L)).size < L) continue;
      cuenta.set(clave, (cuenta.get(clave) || 0) + 1);
    }
    const mejor = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0];
    if (mejor && mejor[1] >= 2) return mejor[0].split(' ').map((x) => ({ raiz: parseInt(x, 10), menor: x.endsWith('m') }));
  }
  return [];
}

// Tono a partir de los acordes de una o varias muestras (cada una con su peso): gana el tono
// donde esos acordes son los propios (I, IV, V, vi…), con un extra para el acorde de la tónica.
// Ayuda cuando una muestra corta solo tiene dos acordes y el perfil de notas queda dudoso.
export function tonoDeAcordes(grupos) {
  const dur = new Float64Array(24);
  for (const { acordes = [], peso = 1 } of grupos) {
    for (const a of acordes) if (a.raiz != null) dur[a.raiz * 2 + (a.menor ? 1 : 0)] += peso * Math.max(0, a.fin - a.t);
  }
  const total = dur.reduce((x, y) => x + y, 0);
  if (!total) return null;
  const opciones = [];
  for (let t = 0; t < 12; t++) for (const menor of [false, true]) {
    const pesos = pesosDelTono({ tonica: t, menor });
    let s = 0.6 * dur[t * 2 + (menor ? 1 : 0)];
    for (let j = 0; j < 24; j++) s += dur[j] * pesos[j];
    opciones.push({ tonica: t, menor, s: s / total });
  }
  opciones.sort((a, b) => b.s - a.s);
  return { tonica: opciones[0].tonica, menor: opciones[0].menor, confianza: +(opciones[0].s - opciones[1].s).toFixed(3) };
}
