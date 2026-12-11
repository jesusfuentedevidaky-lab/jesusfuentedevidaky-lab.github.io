// Fotos de perfil: subir la propia, mostrar el círculo con la foto (o las iniciales),
// verla en grande y abrir el perfil de otra persona.
import { html, useState, useEffect, useRef, Modal, toast } from './ui.js';
import { sb } from '../conexion.js';
import { useUrl } from './adjuntos.js';
import { telefonoWa } from './whatsapp.js';
import { rangosDe } from './datos.js';

const BALDE = 'perfiles';
const LADO = 480;              // la foto se recorta cuadrada y se guarda a 480 × 480 px
const CARGOS = { admin: 'Administración', pastor: 'Pastor', pastora: 'Pastora', anciano: 'Anciano', predicador: 'Predicador', lider: 'Líder' };
const CLASE = { admin: 'chip--lider', pastor: 'chip--pastor', pastora: 'chip--pastora', anciano: 'chip--anciano', predicador: 'chip--predicador', lider: 'chip--rango-lider' };
const ORDEN = ['pastor', 'pastora', 'anciano', 'predicador', 'lider', 'admin'];
// Rangos de una persona (visibles para todos) más sus cargos si el que mira puede verlos; sin repetir.
export const rangosVisibles = (d, id) => ORDEN.filter((c) => rangosDe(d, id).includes(c) || d.cargos.some((x) => x.persona_id === id && x.cargo === c));
export const Rangos = ({ d, id, mini, solo }) => rangosVisibles(d, id).filter((c) => (c !== 'admin' || !mini) && (!solo || solo.includes(c)))
  .map((c) => html`<span class=${`chip ${CLASE[c]}${mini ? ' mini' : ''}`} key=${c}>${CARGOS[c]}</span> `);

const persona = (d, id) => d.personas.find((x) => x.id === id) || { id, nombre: 'Persona' };
const iniciales = (n = '') => n.trim().split(/\s+/).slice(0, 2).map((x) => x[0] || '').join('').toUpperCase() || '?';

// ---------- Subir y quitar la propia foto ----------
export async function subirFotoPerfil(yo, archivo) {
  if (!archivo.type.startsWith('image/')) throw new Error('Ese archivo no es una foto.');
  const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bmp) throw new Error('No se pudo leer la foto. Prueba con otra (JPG o PNG).');
  const lado = Math.min(bmp.width, bmp.height);
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = Math.min(LADO, lado);
  lienzo.getContext('2d').drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, lienzo.width, lienzo.height);
  bmp.close?.();
  const blob = await new Promise((r) => lienzo.toBlob(r, 'image/jpeg', 0.85));
  const ruta = `${yo.id}/${Date.now()}.jpg`;
  const subida = await sb.storage.from(BALDE).upload(ruta, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (subida.error) throw subida.error;
  const cambio = await sb.from('personas').update({ foto_url: ruta }).eq('id', yo.id);
  if (cambio.error) { await sb.storage.from(BALDE).remove([ruta]); throw cambio.error; }
  if (yo.foto_url) await sb.storage.from(BALDE).remove([yo.foto_url]);
}

export async function quitarFotoPerfil(yo) {
  const cambio = await sb.from('personas').update({ foto_url: null }).eq('id', yo.id);
  if (cambio.error) throw cambio.error;
  if (yo.foto_url) await sb.storage.from(BALDE).remove([yo.foto_url]);
}

// ---------- El círculo con la foto ----------
// tam: 'p' (barra de arriba), 'm' (listas), 'g' (perfil). Con «ampliar», un clic la abre en grande.
export function Retrato({ d, id, tam = 'm', ampliar = false }) {
  const per = persona(d, id);
  const enlace = useUrl(per.foto_url || null, BALDE);
  const url = per.foto_url ? enlace.url : null;
  const [ver, setVer] = useState(false);
  const cara = url ? html`<img src=${url} alt="" loading="lazy" />` : html`<span aria-hidden="true">${iniciales(per.nombre)}</span>`;
  if (!ampliar || !url) return html`<span class=${`retrato retrato--${tam}`}>${cara}</span>`;
  return html`<button type="button" class=${`retrato retrato--${tam} retrato--boton`} onClick=${() => setVer(true)}
      aria-label=${`Ver la foto de ${per.nombre}`} title="Ver la foto">${cara}</button>
    ${ver && html`<${FotoGrande} url=${url} nombre=${per.nombre} cerrar=${() => setVer(false)} />`}`;
}

function FotoGrande({ url, nombre, cerrar }) {
  const ref = useRef(), cierre = useRef(cerrar);
  cierre.current = cerrar;
  useEffect(() => {
    const x = ref.current;
    if (x && !x.open) x.showModal();
    const cancelar = (e) => { e.preventDefault(); cierre.current(); };
    x?.addEventListener('cancel', cancelar);
    return () => x?.removeEventListener('cancel', cancelar);
  }, []);
  return html`<dialog class="foto-grande" ref=${ref} aria-label=${`Foto de ${nombre}`} onClick=${(e) => e.target === ref.current && cerrar()}>
    <img src=${url} alt=${`Foto de ${nombre}`} />
    <p class="foto-grande__nombre">${nombre}</p>
    <button class="boton boton--borde-claro mini" type="button" onClick=${cerrar}>Cerrar</button>
  </dialog>`;
}

// ---------- Nombre que abre el perfil ----------
export function NombrePersona({ d, id, texto }) {
  const [abierto, setAbierto] = useState(false);
  return html`<button type="button" class="nombre-persona" onClick=${() => setAbierto(true)} title="Ver su perfil">${texto || persona(d, id).nombre}</button>
    ${abierto && html`<${PerfilPersona} d=${d} id=${id} cerrar=${() => setAbierto(false)} />`}`;
}

// Foto + nombre en una fila, en TODO el panel (regla del usuario): tocar la foto la amplía,
// tocar el nombre abre el perfil (con «Enviar mensaje»). `lider` ya no se usa; se acepta por compatibilidad.
export function PersonaFila({ d, id, tam = 'p', rangos }) {
  return html`<span class="persona-fila"><${Retrato} d=${d} id=${id} tam=${tam} ampliar />
    <${NombrePersona} d=${d} id=${id} /> <${Rangos} d=${d} id=${id} mini solo=${rangos} /></span>`;
}

// Abre (o crea) la conversación privada con esa persona y va a «Mensajes».
export async function enviarMensajeA(id) {
  const r = await sb.rpc('abrir_directo', { otra: id });
  if (r.error) { toast(r.error.message || 'No se pudo abrir la conversación.', false); return false; }
  location.hash = `mensajes/${r.data}`;
  return true;
}

function rolEn(d, i) {
  const area = i.area_id && d.areas.find((a) => a.id === i.area_id)?.nombre;
  if (i.rol === 'lider') return area ? `${d.areas.find((a) => a.id === i.area_id)?.cargo || 'Líder'} · ${area}` : 'Líder del ministerio';
  return area ? `Servidor · ${area}` : 'Servidor';
}

const cumple = (f) => { const [a, m, dia] = f.split('-').map(Number); return new Date(a, m - 1, dia).toLocaleDateString('es', { day: 'numeric', month: 'long' }); };

export function PerfilPersona({ d, id, cerrar }) {
  const per = persona(d, id);
  const cargos = rangosVisibles(d, id);
  const servicio = d.integrantes.filter((i) => i.persona_id === id)
    .map((i) => ({ i, m: d.ministerios.find((m) => m.id === i.ministerio_id) })).filter((x) => x.m);
  const dones = d.personaHab.filter((x) => x.persona_id === id)
    .map((x) => ({ ...x, h: d.habilidades.find((h) => h.id === x.habilidad_id) })).filter((x) => x.h);
  const wa = per.telefono && telefonoWa(per.telefono);
  const contacto = per.telefono || per.correo;

  return html`<${Modal} titulo="Perfil" cerrar=${cerrar}>
    <div class="perfil-persona">
      <div class="perfil-persona__cabeza">
        <${Retrato} d=${d} id=${id} tam="g" ampliar />
        <div>
          <h3 class="perfil-persona__nombre">${per.nombre}</h3>
          ${cargos.length > 0 && html`<p class="perfil-persona__chips"><${Rangos} d=${d} id=${id} /></p>`}
          ${per.creado_en && html`<p class="fila__detalle">En la iglesia desde ${new Date(per.creado_en).toLocaleDateString('es', { month: 'long', year: 'numeric' })}</p>`}
        </div>
      </div>

      ${id !== d.yo.id && html`<p><button class="boton boton--principal mini" type="button"
        onClick=${async () => { if (await enviarMensajeA(id)) cerrar(); }}>Enviar mensaje</button></p>`}
      ${'acerca' in per && html`<section><h4>Sobre mí</h4>
        ${per.acerca ? html`<p class="perfil-persona__acerca">${per.acerca}</p>` : html`<p class="vacio">Todavía no ha escrito nada sobre sí.</p>`}
      </section>`}

      <${PerfilExtra} d=${d} id=${id} mostrarCumple=${!per.fecha_nacimiento} />

      ${servicio.length > 0 && html`<section><h4>Dónde sirve</h4>
        <ul class="perfil-persona__lista">${servicio.map(({ i, m }) => html`<li key=${i.id}><b>${m.nombre}</b> · ${rolEn(d, i)}</li>`)}</ul></section>`}

      ${dones.length > 0 && html`<section><h4>Dones y habilidades</h4>
        <p>${dones.map((x) => html`<span class=${`chip ${x.confirmada ? 'chip--lider' : 'chip--pendiente'}`} title=${x.confirmada ? 'Confirmada' : 'Por confirmar'}>${x.h.nombre}</span> `)}</p></section>`}

      <section>
        <h4>Datos</h4>
        ${contacto || per.fecha_nacimiento ? html`<dl class="perfil-persona__datos">
          ${per.telefono && html`<dt>Teléfono</dt><dd><a href=${`tel:${per.telefono}`}>${per.telefono}</a>${typeof wa === 'string' && html` · <a href=${`https://wa.me/${wa.replace(/\D/g, '')}`} target="_blank" rel="noopener">WhatsApp</a>`}</dd>`}
          ${per.correo && html`<dt>Correo</dt><dd><a href=${`mailto:${per.correo}`}>${per.correo}</a></dd>`}
          ${per.fecha_nacimiento && html`<dt>Cumpleaños</dt><dd>${cumple(per.fecha_nacimiento)}</dd>`}
        </dl>` : html`<p class="vacio">Sus datos de contacto solo los ven sus líderes y los pastores.</p>`}
      </section>
    </div>
  <//>`;
}

// Versículo favorito, testimonio, cumpleaños (día y mes) y últimas publicaciones (rpc perfil_hermano, migración 062).
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function PerfilExtra({ d, id, mostrarCumple }) {
  const [x, setX] = useState(null);
  useEffect(() => {
    let vivo = true;
    Promise.all([
      sb.rpc('perfil_hermano', { p: id }),
      sb.from('publicaciones').select('id,texto,tipo,creado_en').eq('persona_id', id).order('creado_en', { ascending: false }).limit(3),
    ]).then(([a, b]) => { if (vivo) setX({ perfil: a.data || {}, pubs: b.data || [] }); });
    return () => { vivo = false; };
  }, [id]);
  if (!x) return null;
  const { perfil, pubs } = x;
  return html`
    ${perfil.versiculo && html`<section><h4>Versículo favorito</h4><p class="perfil-persona__versiculo">${perfil.versiculo}</p></section>`}
    ${perfil.testimonio && html`<section><h4>Testimonio</h4><p class="perfil-persona__acerca">${perfil.testimonio}</p></section>`}
    ${mostrarCumple && perfil.cumple && html`<section><h4>Cumpleaños</h4><p>${perfil.cumple.dia} de ${MESES[perfil.cumple.mes - 1]}</p></section>`}
    ${pubs.length > 0 && html`<section><h4>Sus publicaciones</h4><ul class="perfil-persona__pubs">${pubs.map((p) => html`<li key=${p.id}>
      <a href="#comunidad">${(p.texto || 'Publicó una foto').slice(0, 120)}${(p.texto || '').length > 120 ? '…' : ''}</a>
      <small>${new Date(p.creado_en).toLocaleDateString('es', { day: 'numeric', month: 'short' })}</small></li>`)}</ul></section>`}`;
}
