// Vincular el registro de visitante (Bienvenida, Damas, Caballeros…) con la cuenta nueva.
// Aparece si coincide el correo CONFIRMADO (057) o el teléfono más una palabra del nombre (059).
import { html, useState, useConsulta, datosDe, toast } from './ui.js';
import { sb, mensajeError } from '../conexion.js';

export function VincularVisita() {
  const c = useConsulta(async () => datosDe(await sb.rpc('mis_visitas_por_vincular')), []);
  const [estado, setEstado] = useState('');          // '' | 'enviando' | 'listo' | 'despues'
  const filas = c.datos || [];
  if (c.error || !filas.length || estado === 'listo' || estado === 'despues') return null;
  const primera = filas[filas.length - 1];
  const fecha = new Date(`${primera.fecha}T12:00`).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
  const vincular = async () => {
    setEstado('enviando');
    const { error } = await sb.rpc('vincular_mis_visitas');
    if (error) { setEstado(''); toast(mensajeError(error), false); return; }
    setEstado('listo');
    toast('Listo. Tu registro de visitante quedó unido a tu cuenta.');
  };
  return html`<section class="vincular" aria-labelledby="vincular-titulo">
    <h2 id="vincular-titulo">¿Eres ${primera.nombre}?</h2>
    <p>Encontramos tu registro como visitante del ${fecha}, con este mismo ${primera.via === 'telefono' ? 'teléfono' : 'correo'}. Vincúlalo a tu cuenta para que la iglesia tenga toda tu información junta.</p>
    <div class="vincular__botones">
      <button class="boton boton--principal" type="button" disabled=${estado === 'enviando'} onClick=${vincular}>${estado === 'enviando' ? 'Vinculando…' : 'Vincular a mi cuenta'}</button>
      <button class="boton boton--borde-oscuro" type="button" onClick=${() => setEstado('despues')}>Ahora no</button>
    </div>
  </section>`;
}
