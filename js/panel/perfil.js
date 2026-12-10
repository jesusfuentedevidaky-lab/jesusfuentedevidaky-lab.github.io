// Mi perfil (nombre, teléfono, cumpleaños, habilidades) y la vista de habilidades del equipo para líderes.
import { html, useState, useRef, ejecutar, Campo , avisar, toast, confirmar } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { Retrato, Rangos, rangosVisibles, PersonaFila, subirFotoPerfil, quitarFotoPerfil } from './retrato.js';
import { nombreDe } from './datos.js';
import { telefonoWa } from './whatsapp.js';
import { NotificacionesDispositivo } from './notificaciones.js';
import { MisDatosEstadistica } from './estadistica.js';

export function Perfil({ d, recargar }) {
  const [f, setF] = useState({ nombre: d.yo.nombre, telefono: d.yo.telefono || '', fecha_nacimiento: d.yo.fecha_nacimiento || '',
    avisos_whatsapp: !!d.yo.avisos_whatsapp, avisos_correo: !!d.yo.avisos_correo, acerca: d.yo.acerca || '', direccion: d.yo.direccion || '',
    versiculo_favorito: d.yo.versiculo_favorito || '', testimonio_corto: d.yo.testimonio_corto || '' });
  const [subiendo, setSubiendo] = useState(false);
  const elegir = useRef();
  const cambiarFoto = async (e) => { const a = e.target.files?.[0]; e.target.value = ''; if (!a) return; setSubiendo(true); try { await subirFotoPerfil(d.yo, a); toast('Foto de perfil guardada.'); await recargar(); } catch (err) { avisar(mensajeError(err)); } finally { setSubiendo(false); } };
  const quitarFoto = async () => { if (!await confirmar('¿Quitar tu foto de perfil?')) return; setSubiendo(true); try { await quitarFotoPerfil(d.yo); toast('Foto quitada.'); await recargar(); } catch (err) { avisar(mensajeError(err)); } finally { setSubiendo(false); } };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const telOk = !f.telefono.trim() || telefonoWa(f.telefono);
  const mias = d.personaHab.filter((h) => h.persona_id === d.yo.id);
  const [nuevaHab, setNuevaHab] = useState('');
  const [clave, setClave] = useState('');

  const guardar = (e) => {
    e.preventDefault();
    if (!telOk) return avisar('Revisa el teléfono: escribe los 10 dígitos, o el número completo con código de país si no es de Estados Unidos.');
    if (f.avisos_whatsapp && !f.telefono.trim()) return avisar('Para recibir avisos por WhatsApp, escribe tu teléfono.');
    const cambios = { nombre: f.nombre.trim(), telefono: f.telefono.trim() || null, fecha_nacimiento: f.fecha_nacimiento || null };
    if ('avisos_whatsapp' in d.yo) cambios.avisos_whatsapp = f.avisos_whatsapp;
    if ('avisos_correo' in d.yo) cambios.avisos_correo = f.avisos_correo;
    if ('acerca' in d.yo) cambios.acerca = f.acerca.trim() || null;
    if ('versiculo_favorito' in d.yo) cambios.versiculo_favorito = f.versiculo_favorito.trim() || null;
    if ('testimonio_corto' in d.yo) cambios.testimonio_corto = f.testimonio_corto.trim() || null;
    if ('direccion' in d.yo) cambios.direccion = f.direccion.trim().replace(/\s+/g, ' ') || null;
    ejecutar(() => sb.from('personas').update(cambios).eq('id', d.yo.id), 'Perfil guardado.', recargar);
  };
  const alternar = (h) => {
    const tengo = mias.find((x) => x.habilidad_id === h.id);
    ejecutar(() => tengo ? sb.from('persona_habilidades').delete().match({ persona_id: d.yo.id, habilidad_id: h.id })
      : sb.from('persona_habilidades').insert({ persona_id: d.yo.id, habilidad_id: h.id }), null, recargar);
  };
  const crearHab = async (e) => {
    e.preventDefault();
    const r = await ejecutar(() => sb.from('habilidades').insert({ nombre: nuevaHab.trim() }).select().single(), 'Habilidad agregada al catálogo.');
    if (r) { await ejecutar(() => sb.from('persona_habilidades').insert({ persona_id: d.yo.id, habilidad_id: r.id }), null, recargar); setNuevaHab(''); }
  };
  const cambiarClave = async (e) => {
    e.preventDefault();
    if (clave.length < 12) return avisar('La contraseña debe tener al menos 12 caracteres.');
    if (await ejecutar(() => sb.auth.updateUser({ password: clave }), 'Contraseña cambiada.')) setClave('');
  };
  const esLider = d.integrantes.some((i) => i.persona_id === d.yo.id && i.rol === 'lider');
  const porMinisterio = [...d.ministerios.map((m) => ({ m, lista: d.habilidades.filter((h) => h.ministerio_id === m.id) })),
    { m: { id: 'gen', nombre: 'Generales' }, lista: d.habilidades.filter((h) => !h.ministerio_id) }].filter((g) => g.lista.length);

  return html`<section class="vista contenedor">
    <h1>Mi perfil</h1>
    ${rangosVisibles(d, d.yo.id).length > 0 && html`<p class="perfil-persona__chips"><${Rangos} d=${d} id=${d.yo.id} /></p>`}
    <nav class="perfil__accesos" aria-label="Para todos los miembros">
      <a class="bloque perfil__acceso" href="#comunidad"><b>Comunidad</b><span>Publica testimonios, fotos y enlaces, y anima a los hermanos.</span></a>
      <a class="bloque perfil__acceso" href="#biblia"><b>Biblia de estudio</b><span>Reina-Valera 1960 con subrayados, notas y plan de lectura.</span></a>
    </nav>
    <div class="rejilla rejilla--dos">
      <div class="bloque">
        <h2>Mis datos</h2>
        <div class="mi-foto"><${Retrato} d=${d} id=${d.yo.id} tam="g" ampliar /><div class="mi-foto__acciones"><button class="boton boton--borde-oscuro mini" type="button" disabled=${subiendo} onClick=${() => elegir.current.click()}>${subiendo ? 'Subiendo…' : d.yo.foto_url ? 'Cambiar foto' : 'Poner foto de perfil'}</button>${d.yo.foto_url && html`<button class="enlace" type="button" disabled=${subiendo} onClick=${quitarFoto}>Quitar foto</button>`}<p class="ayuda">La verán los hermanos junto a tu nombre. Es opcional.</p></div><input ref=${elegir} type="file" accept="image/*" hidden onChange=${cambiarFoto} /></div>
        <form class="formulario formulario--plano" onSubmit=${guardar}>
          <${Campo} id="pf-nombre" etiqueta="Nombre completo"><input id="pf-nombre" required maxlength="120" value=${f.nombre} onInput=${set('nombre')} /><//>
          <${Campo} id="pf-tel" etiqueta="Teléfono" ayuda=${telOk ? 'Lo ven tus líderes y los pastores. Si no es de EE. UU., ponlo con código de país.' : 'Faltan dígitos: escribe los 10 números (ej.: 502 555 1234).'}><input id="pf-tel" type="tel" maxlength="30" autocomplete="tel" placeholder="502 555 1234" value=${f.telefono} onInput=${set('telefono')} aria-invalid=${!telOk} /><//>
          <label class="casilla"><input type="checkbox" checked=${f.avisos_whatsapp} onChange=${set('avisos_whatsapp')} /> Avisarme por WhatsApp cuando me asignen a un ensayo, culto o turno, o si cambia o se cancela</label>
          <label class="casilla"><input type="checkbox" checked=${f.avisos_correo} onChange=${set('avisos_correo')} /> Recibir correos de la iglesia en ${d.yo.correo}: cuando me asignen a un culto, ensayo o reunión, si algo cambia o se cancela, y respuestas a mis pedidos.</label>
          <p class="ayuda">Los envía la cuenta de la iglesia. Puedes desactivarlo cuando quieras.</p>
          ${'direccion' in d.yo && html`<${Campo} id="pf-dir" etiqueta="Dirección" ayuda="Opcional. La ven la administración, los pastores y tus líderes."><input id="pf-dir" maxlength="200" autocomplete="street-address" value=${f.direccion} onInput=${set('direccion')} /><//>`}
          <${Campo} id="pf-nac" etiqueta="Cumpleaños" ayuda="Para celebrarte en la iglesia."><input id="pf-nac" type="date" value=${f.fecha_nacimiento} onInput=${set('fecha_nacimiento')} /><//>
          <${Campo} id="pf-acerca" etiqueta="Sobre mí" ayuda="Lo que te gusta, a qué te dedicas, cómo te gusta servir. Lo ven tus líderes y los pastores."><textarea id="pf-acerca" rows="3" maxlength="600" value=${f.acerca} onInput=${set('acerca')}></textarea><//>
          ${'versiculo_favorito' in d.yo && html`<${Campo} id="pf-vers" etiqueta="Versículo favorito"><input id="pf-vers" maxlength="300" placeholder="Ej.: Filipenses 4:13" value=${f.versiculo_favorito} onInput=${set('versiculo_favorito')} /><//>`}
          ${'testimonio_corto' in d.yo && html`<${Campo} id="pf-test" etiqueta="Mi testimonio"><textarea id="pf-test" rows="3" maxlength="1000" value=${f.testimonio_corto} onInput=${set('testimonio_corto')}></textarea><//>`}
          ${d.yo.correo && html`<p class="ayuda">Correo: ${d.yo.correo}</p>`}
          <div class="acciones-form"><button class="boton boton--principal" type="submit">Guardar</button></div>
        </form>
      </div>
      ${d.yo.estado === 'aprobado' && !d.cargos.some((c) => c.persona_id === d.yo.id && c.cargo === 'admin') && html`<${MisDatosEstadistica} />`}
      <div class="bloque">
        <h2>Cambiar contraseña</h2>
        <form class="formulario formulario--plano" onSubmit=${cambiarClave}>
          <${Campo} id="pf-clave" etiqueta="Nueva contraseña" ayuda="Mínimo 12 caracteres."><input id="pf-clave" type="password" autocomplete="new-password" minlength="12" value=${clave} onInput=${(e) => setClave(e.target.value)} /><//>
          <div class="acciones-form"><button class="boton boton--borde-oscuro" type="submit" disabled=${clave.length < 12}>Cambiar contraseña</button></div>
        </form>
      </div>
    </div>
    <${NotificacionesDispositivo} d=${d} recargar=${recargar} />
    <div class="bloque">
      <h2>Mis dones y habilidades</h2>
      <p class="ayuda">Marca lo que sabes hacer. Tu líder lo confirmará y así podrá asignarte en los turnos. «Cada uno según el don que ha recibido, minístrelo a los otros» (1 Pedro 4:10).</p>
      ${porMinisterio.map((g) => html`<fieldset class="grupo-habilidades" key=${g.m.id}><legend>${g.m.nombre}</legend>
        <ul class="casillas">${g.lista.map((h) => {
          const mia = mias.find((x) => x.habilidad_id === h.id);
          return html`<li key=${h.id}><label class="casilla"><input type="checkbox" checked=${!!mia} onChange=${() => alternar(h)} /> ${h.nombre}
            ${mia && html` <span class=${`chip ${mia.confirmada ? 'chip--lider' : 'chip--pendiente'}`}>${mia.confirmada ? 'Confirmada' : 'Por confirmar'}</span>`}</label></li>`;
        })}</ul></fieldset>`)}
      ${esLider && html`<form class="agregar" onSubmit=${crearHab}>
        <div class="campo"><label for="pf-nh">¿Falta alguna? Agrégala al catálogo</label><input id="pf-nh" maxlength="60" value=${nuevaHab} onInput=${(e) => setNuevaHab(e.target.value)} /></div>
        <button class="boton boton--principal mini" type="submit" disabled=${!nuevaHab.trim()}>Agregar</button></form>`}
    </div>
  </section>`;
}

// Para líderes: habilidades del equipo de su ministerio, para confirmar o agregar.
export function HabilidadesEquipo({ d, p, m, recargar }) {
  const equipo = [...new Set(d.integrantes.filter((i) => i.ministerio_id === m.id).map((i) => i.persona_id))]
    .sort((a, b) => nombreDe(d, a).localeCompare(nombreDe(d, b), 'es'));
  const delMin = d.habilidades.filter((h) => h.ministerio_id === m.id || !h.ministerio_id);
  const [persona, setPersona] = useState('');
  const [hab, setHab] = useState('');
  const confirmar = (x, si) => ejecutar(() => sb.from('persona_habilidades').update({ confirmada: si, confirmada_por: si ? d.yo.id : null })
    .match({ persona_id: x.persona_id, habilidad_id: x.habilidad_id }), si ? 'Habilidad confirmada.' : null, recargar);
  const agregar = async (e) => {
    e.preventDefault();
    if (await ejecutar(() => sb.from('persona_habilidades').insert({ persona_id: persona, habilidad_id: hab, confirmada: true, confirmada_por: d.yo.id }), 'Habilidad asignada.', recargar)) setHab('');
  };
  const pendientes = d.personaHab.filter((x) => equipo.includes(x.persona_id) && !x.confirmada);

  return html`<div class="bloque">
    <h2>Habilidades del equipo</h2>
    ${pendientes.length > 0 && html`<div class="aviso-suave"><h3>Por confirmar <span class="contador">${pendientes.length}</span></h3>
      <ul class="filas">${pendientes.map((x) => html`<li class="fila" key=${x.persona_id + x.habilidad_id}>
        <span class="fila__datos"><span class="fila__nombre"><${PersonaFila} d=${d} id=${x.persona_id} /></span><span class="fila__detalle">${d.habilidades.find((h) => h.id === x.habilidad_id)?.nombre}</span></span>
        <span class="fila__acciones"><button class="boton boton--principal mini" onClick=${async () => await confirmar(x, true)}>Confirmar</button>
          <button class="boton boton--peligro mini" onClick=${() => ejecutar(() => sb.from('persona_habilidades').delete().match({ persona_id: x.persona_id, habilidad_id: x.habilidad_id }), null, recargar)}>No</button></span>
      </li>`)}</ul></div>`}
    ${equipo.length === 0 ? html`<p class="vacio">Agrega personas en «Equipo» para ver sus habilidades.</p>` : html`<div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>Persona</th><th>Habilidades</th></tr></thead>
      <tbody>${equipo.map((id) => html`<tr key=${id}><td><${PersonaFila} d=${d} id=${id} /></td><td>${d.personaHab.filter((x) => x.persona_id === id).map((x) => {
        const h = d.habilidades.find((y) => y.id === x.habilidad_id);
        return h && html`<span class=${`chip ${x.confirmada ? 'chip--lider' : 'chip--pendiente'}`} title=${x.confirmada ? 'Confirmada' : 'Por confirmar'}>${h.nombre}</span> `;
      })}</td></tr>`)}</tbody></table></div>`}
    ${equipo.length > 0 && html`<form class="agregar" onSubmit=${agregar}>
      <div class="campo"><label for="he-p">Persona</label><select id="he-p" value=${persona} onChange=${(e) => setPersona(e.target.value)}>
        <option value="">Elegir…</option>${equipo.map((id) => html`<option value=${id}>${nombreDe(d, id)}</option>`)}</select></div>
      <div class="campo"><label for="he-h">Habilidad</label><select id="he-h" value=${hab} onChange=${(e) => setHab(e.target.value)}>
        <option value="">Elegir…</option>${delMin.filter((h) => !d.personaHab.some((x) => x.persona_id === persona && x.habilidad_id === h.id)).map((h) => html`<option value=${h.id}>${h.nombre}</option>`)}</select></div>
      <button class="boton boton--principal mini" type="submit" disabled=${!persona || !hab}>Asignar</button></form>`}
  </div>`;
}
