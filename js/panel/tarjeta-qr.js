// Bienvenida: el código QR de la tarjeta de bienvenida. Tocarlo lo pone en grande para que el
// visitante lo escanee; abre bienvenida.html (sin cuenta) y su tarjeta llega a «Visitantes».
import { html, useState, useEffect, useRef } from './ui.js';

const URL_TARJETA = 'https://jesusfuentedevidaky-lab.github.io/bienvenida.html';

export function TarjetaQR() {
  const [grande, setGrande] = useState(false);
  return html`<div class="bloque tarjeta-qr">
    <button type="button" class="tarjeta-qr__boton" onClick=${() => setGrande(true)} aria-label="Ver el código QR en grande">
      <img src="img/qr-bienvenida.svg" alt="Código QR de la tarjeta de bienvenida" width="220" height="220" />
      <span>Tocar para ponerlo en grande</span>
    </button>
    <div class="tarjeta-qr__texto">
      <h2>Tarjeta de bienvenida</h2>
      <p>El visitante escanea el código con la cámara de su teléfono, llena la tarjeta y aparece en «Visitantes».</p>
      <p><a class="boton boton--borde-oscuro mini" href=${URL_TARJETA} target="_blank" rel="noopener">Abrir la tarjeta</a></p>
    </div>
    ${grande && html`<${QRGrande} cerrar=${() => setGrande(false)} />`}
  </div>`;
}

function QRGrande({ cerrar }) {
  const ref = useRef(), cierre = useRef(cerrar);
  cierre.current = cerrar;
  useEffect(() => {
    const x = ref.current;
    if (x && !x.open) x.showModal();
    const cancelar = (e) => { e.preventDefault(); cierre.current(); };
    x?.addEventListener('cancel', cancelar);
    return () => x?.removeEventListener('cancel', cancelar);
  }, []);
  return html`<dialog class="qr-grande" ref=${ref} aria-label="Código QR de la tarjeta de bienvenida" onClick=${cerrar}>
    <p class="qr-grande__titulo">¡Bienvenido!</p>
    <img src="img/qr-bienvenida.svg" alt="Código QR de la tarjeta de bienvenida" />
    <p class="qr-grande__ayuda">Escanea con la cámara de tu teléfono</p>
    <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cerrar</button>
  </dialog>`;
}
