// Dibuja una canción en ChordPro: acordes sobre la letra, secciones con color,
// transpuesta al tono pedido, con números de Nashville o solo letra.
import { html } from '../vendor/preact-htm.js';
import { leer, semitonos, transportarAcorde, transportarTono, usaBemoles, aNashville, esAcorde } from './acordes.js';

export function opcionesTono({ tonoOriginal, tonoDestino, capo = 0 }) {
  const s = tonoOriginal && tonoDestino ? semitonos(tonoOriginal, tonoDestino) : 0;
  // Con cejilla (capo), se tocan las figuras de un tono más bajo.
  const tonoSonando = tonoDestino || tonoOriginal || '';
  const tonoFiguras = capo ? transportarTono(tonoSonando, -capo) : tonoSonando;
  return { s: (s - (capo || 0) + 12) % 12, tonoSonando, tonoFiguras, bemoles: usaBemoles(tonoFiguras) };
}

export function Partitura({ texto, tonoOriginal, tonoDestino, capo = 0, nashville = false, acordes = true, secciones: soloSecciones, ahora = -1 }) {
  const { s, tonoFiguras, bemoles } = opcionesTono({ tonoOriginal, tonoDestino, capo });
  const mostrarAcorde = (a) => {
    if (!a || !esAcorde(a)) return a;
    const t = s ? transportarAcorde(a, s, bemoles) : a;
    return nashville && tonoFiguras ? aNashville(t, tonoFiguras) : t;
  };
  const secciones = leer(texto);
  if (!secciones.length) return html`<p class="partitura__vacia">Esta canción todavía no tiene letra ni acordes.</p>`;
  // Cada renglón con letra lleva su número (para seguir la grabación en el modo escenario).
  let renglon = 0;
  const numero = (l) => (l.some((p) => p.texto.trim()) ? renglon++ : null);

  return html`<div class=${`partitura${acordes ? '' : ' partitura--solo-letra'}`}>
    ${secciones.map((sec, i) => {
      const lineas = sec.lineas.map((l) => {
        const conAcorde = l.some((p) => p.acorde);
        const soloAcordes = conAcorde && l.every((p) => !p.texto.trim());
        const k = soloAcordes ? null : numero(l);
        const clase = (base) => (k !== null && k === ahora ? `${base} linea--ahora` : base);
        if (!acordes) {
          if (soloAcordes) return null;
          return html`<div class=${clase('linea')} data-renglon=${k}>${l.map((p) => p.texto).join('')}</div>`;
        }
        if (soloAcordes) return html`<div class="linea linea--acordes">${l.filter((p) => p.acorde).map((p) => html`<span class="acorde">${mostrarAcorde(p.acorde)}</span>`)}</div>`;
        if (!conAcorde) return html`<div class=${clase('linea')} data-renglon=${k}>${l.map((p) => p.texto).join('')}</div>`;
        return html`<div class=${clase('linea linea--con-acordes')} data-renglon=${k}>${l.map((p) => html`<span class="trozo">
          <span class="acorde" aria-hidden=${p.acorde ? null : 'true'}>${p.acorde ? mostrarAcorde(p.acorde) : ' '}</span><span class="texto">${p.texto || ' '}</span></span>`)}</div>`;
      }).filter(Boolean);
      if (!lineas.length && !sec.nombre) return null;
      if (!lineas.length && !acordes) return null;
      return html`<section class=${`seccion seccion--${sec.tipo || 'normal'}`} id=${`seccion-${i}`} data-seccion=${i}>
        ${sec.nombre && html`<h3 class="seccion__nombre">${sec.nombre}</h3>`}
        ${lineas}
      </section>`;
    })}
  </div>`;
}

// Mapa de la canción: Intro · Verso · Coro… (para saltar a cada parte).
export function mapaDeSecciones(texto) {
  return leer(texto).map((s, i) => ({ i, nombre: s.nombre, tipo: s.tipo })).filter((s) => s.nombre);
}
