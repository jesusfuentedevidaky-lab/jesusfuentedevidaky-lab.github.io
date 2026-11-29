// «Invita a tus hermanos»: código QR que lleva a la página de registro.
// Un toque lo agranda para escanearlo fácil (en el teléfono ocupa casi todo el ancho).
import { html, useState, useEffect, useRef, toast } from './ui.js';

const REGISTRO = new URL('entrar.html?modo=registro', location.href).href;
const QR = 'img/qr-registro.svg';

export function Invitar() {
  const [grande, setGrande] = useState(false);
  const compartir = async () => {
    const datos = { title: 'Jesús Fuente de Vida', text: 'Regístrate en el panel de la iglesia Jesús Fuente de Vida:', url: REGISTRO };
    if (navigator.share) { try { await navigator.share(datos); } catch { /* la persona cerró el menú */ } return; }
    try { await navigator.clipboard.writeText(REGISTRO); toast('Enlace copiado. Pégalo en un mensaje.'); }
    catch { toast(REGISTRO); }
  };
  return html`<section class="bloque invitar">
    <div class="invitar__texto">
      <h2>Invita a tus hermanos</h2>
      <p>¿Alguien de la iglesia todavía no tiene su cuenta? Que escanee este código con la cámara de su teléfono: llegará directo a la página para registrarse y servir junto a nosotros.</p>
      <p class="invitar__versiculo">«¡Mirad cuán bueno y cuán delicioso es habitar los hermanos juntos en armonía!» — Salmo 133:1</p>
      <button class="boton boton--borde-oscuro mini" type="button" onClick=${compartir}>Compartir el enlace</button>
    </div>
    <button class="invitar__qr" type="button" onClick=${() => setGrande(true)} aria-label="Agrandar el código QR para escanearlo">
      <img src=${QR} alt="Código QR para registrarse" width="160" height="160" />
      <span>Toca para agrandar</span>
    </button>
    ${grande && html`<${QrGrande} cerrar=${() => setGrande(false)} />`}
  </section>`;
}

function QrGrande({ cerrar }) {
  const ref = useRef(), cierre = useRef(cerrar);
  cierre.current = cerrar;
  useEffect(() => {
    const x = ref.current;
    if (x && !x.open) x.showModal();
    const cancelar = (e) => { e.preventDefault(); cierre.current(); };
    x?.addEventListener('cancel', cancelar);
    return () => x?.removeEventListener('cancel', cancelar);
  }, []);
  return html`<dialog class="qr-grande" ref=${ref} aria-label="Código QR para registrarse" onClick=${(e) => e.target === ref.current && cerrar()}>
    <p class="qr-grande__titulo">Escanea para registrarte</p>
    <img src=${QR} alt="Código QR para registrarse en Jesús Fuente de Vida" onClick=${cerrar} />
    <p class="qr-grande__ayuda">Abre la cámara del teléfono y apunta al código.</p>
    <button class="boton boton--borde-oscuro mini" type="button" onClick=${cerrar}>Cerrar</button>
  </dialog>`;
}
