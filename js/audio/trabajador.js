// Analiza el audio aparte, para que la página no se congele mientras escucha la canción.
import { analizar } from './analisis.js';

let ultimo = 0;
self.onmessage = (e) => {
  const { pcm, bpm = null } = e.data || {};
  try {
    const resultado = analizar(pcm, {
      bpm,
      avisar: (etapa, valor) => {
        const ahora = Date.now();
        if (valor < 1 && ahora - ultimo < 120) return;   // no saturar la página con avisos
        ultimo = ahora;
        self.postMessage({ tipo: 'avance', etapa, valor });
      },
    });
    self.postMessage({ tipo: 'listo', resultado });
  } catch (err) {
    self.postMessage({ tipo: 'error', mensaje: err?.message || String(err) });
  }
};
