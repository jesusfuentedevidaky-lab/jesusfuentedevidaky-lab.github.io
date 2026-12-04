// Mientras una cuenta espera aprobación: invitación OPCIONAL a poner foto, teléfono y dirección,
// para que la administración reconozca a la persona. Se puede saltar; el «saltar» se recuerda en este aparato.
import { html, useState, useRef, ejecutar, Campo, avisar, toast } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { Retrato, subirFotoPerfil } from './retrato.js';
import { telefonoWa } from './whatsapp.js';

const claveSaltar = (id) => `perfil-inicial-saltado:${id}`;
const leerSaltado = (id) => { try { return localStorage.getItem(claveSaltar(id)) === '1'; } catch { return false; } };
const guardarSaltado = (id, si) => { try { si ? localStorage.setItem(claveSaltar(id), '1') : localStorage.removeItem(claveSaltar(id)); } catch { /* sin almacenamiento */ } };

export function PerfilInicial({ d, recargar }) {
  const yo = d.yo;
  const completo = !!(yo.foto_url && yo.telefono);
  const [abierto, setAbierto] = useState(!leerSaltado(yo.id) && !completo);
  const [f, setF] = useState({ telefono: yo.telefono || '', direccion: yo.direccion || '' });
  const [subiendo, setSubiendo] = useState(false);
  const elegir = useRef();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const telOk = !f.telefono.trim() || telefonoWa(f.telefono);

  const saltar = () => { guardarSaltado(yo.id, true); setAbierto(false); };
  const abrir = () => { guardarSaltado(yo.id, false); setAbierto(true); };

  const cambiarFoto = async (e) => {
    const a = e.target.files?.[0]; e.target.value = '';
    if (!a) return;
    setSubiendo(true);
    try { await subirFotoPerfil(yo, a); toast('Foto guardada.'); await recargar(); }
    catch (err) { avisar(mensajeError(err)); }
    finally { setSubiendo(false); }
  };
  const guardar = async (e) => {
    e.preventDefault();
    if (!telOk) return avisar('Revisa el teléfono: escribe los 10 dígitos, o el número completo con código de país si no es de Estados Unidos.');
    const cambios = { telefono: f.telefono.trim() || null };
    if ('direccion' in yo) cambios.direccion = f.direccion.trim().replace(/\s+/g, ' ') || null;
    if (await ejecutar(() => sb.from('personas').update(cambios).eq('id', yo.id), '¡Gracias! Tus datos quedaron guardados.', recargar)) {
      guardarSaltado(yo.id, true);
      setAbierto(false);
    }
  };

  if (!abierto) {
    return html`<p class="perfil-inicial__cerrado">
      ${completo ? '¡Gracias! La administración ya puede reconocerte.' : 'Puedes completar tu perfil cuando quieras.'}
      <button class="enlace" type="button" onClick=${abrir}>${completo ? 'Editar mis datos' : 'Completar mi perfil'}</button></p>`;
  }

  return html`<section class="bloque perfil-inicial" aria-labelledby="pi-titulo">
    <h2 id="pi-titulo">Ayúdanos a reconocerte</h2>
    <p class="ayuda">Mientras esperas, pon tu foto y tus datos. Así la administración sabrá quién eres y podrá aprobar tu cuenta más rápido. Es opcional.</p>
    <div class="mi-foto">
      <${Retrato} d=${d} id=${yo.id} tam="g" />
      <div class="mi-foto__acciones">
        <button class="boton boton--borde-oscuro mini" type="button" disabled=${subiendo} onClick=${() => elegir.current.click()}>
          ${subiendo ? 'Subiendo…' : yo.foto_url ? 'Cambiar foto' : 'Poner foto de perfil'}</button>
        <p class="ayuda">Una foto donde se vea bien tu cara.</p>
      </div>
      <input ref=${elegir} type="file" accept="image/*" hidden onChange=${cambiarFoto} />
    </div>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <${Campo} id="pi-tel" etiqueta="Teléfono" ayuda=${telOk ? 'Solo lo ven la administración, los pastores y tus líderes.' : 'Faltan dígitos: escribe los 10 números (ej.: 502 555 1234).'}>
        <input id="pi-tel" type="tel" maxlength="30" autocomplete="tel" placeholder="502 555 1234" value=${f.telefono} onInput=${set('telefono')} aria-invalid=${!telOk} /><//>
      ${'direccion' in yo && html`<${Campo} id="pi-dir" etiqueta="Dirección" ayuda="Ciudad o dirección donde vives. Opcional.">
        <input id="pi-dir" maxlength="200" autocomplete="street-address" placeholder="Ej.: Fairdale, KY" value=${f.direccion} onInput=${set('direccion')} /><//>`}
      <div class="acciones-form perfil-inicial__acciones">
        <button class="boton boton--principal" type="submit">Guardar mis datos</button>
        <button class="enlace" type="button" onClick=${saltar}>Saltar por ahora</button>
      </div>
    </form>
  </section>`;
}
