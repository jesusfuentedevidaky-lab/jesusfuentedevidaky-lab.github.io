// Chat interno: un canal por ministerio, uno por área y grupos que crean los líderes.
// Los mensajes llegan en tiempo real. Los pastores pueden leer todas las conversaciones.
import { html, useState, useEffect, useRef, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, fmt, confirmar } from './ui.js';
import { sb } from '../conexion.js';
import { PersonaFila } from './retrato.js';
import { comprimirImagen, useGrabadora, puedeGrabar, subirAdjunto, borrarAdjunto, FotoChat, AudioChat, VisorFoto, mmss } from './adjuntos.js';
import { toast } from './ui.js';

export function Chat({ d, p, m }) {
  const c = useConsulta(async () => {
    const canales = datosDe(await sb.from('canales').select('*').eq('ministerio_id', m.id).order('tipo').order('nombre'));
    const ids = canales.filter((k) => k.tipo === 'grupo').map((k) => k.id);
    const miembros = ids.length ? datosDe(await sb.from('canal_miembros').select('*').in('canal_id', ids)) : [];
    return { canales, miembros };
  }, [m.id]);
  const [actual, setActual] = useState(null);
  const [nuevoGrupo, setNuevoGrupo] = useState(null);
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const { canales, miembros } = c.datos;
  const canal = canales.find((k) => k.id === actual) || canales[0];
  const etiqueta = (k) => k.tipo === 'ministerio' ? `Todo ${m.nombre}` : k.tipo === 'area' ? `Área ${k.nombre}` : k.nombre;

  return html`<div class="chat">
    <aside class="chat__canales" aria-label="Conversaciones">
      <ul>${canales.map((k) => html`<li key=${k.id}><button aria-current=${k.id === canal?.id ? 'true' : null} onClick=${() => setActual(k.id)}>
        <span class=${`chat__icono chat__icono--${k.tipo}`} aria-hidden="true"></span>${etiqueta(k)}</button></li>`)}</ul>
      ${p.puede(m.id, 'chat') && html`<button class="boton boton--borde-oscuro mini" onClick=${() => setNuevoGrupo({})}>Nuevo grupo</button>`}
    </aside>
    ${canal ? html`<${Conversacion} key=${canal.id} d=${d} p=${p} m=${m} canal=${canal} titulo=${etiqueta(canal)}
        miembros=${miembros.filter((x) => x.canal_id === canal.id)} editarGrupo=${() => setNuevoGrupo(canal)} />`
      : html`<p class="vacio">No tienes conversaciones en este ministerio.</p>`}
    ${nuevoGrupo && html`<${FormGrupo} d=${d} m=${m} grupo=${nuevoGrupo} miembros=${miembros.filter((x) => x.canal_id === nuevoGrupo.id)}
      cerrar=${() => setNuevoGrupo(null)} guardado=${async (id) => { setNuevoGrupo(null); await c.recargar(); if (id) setActual(id); }} />`}
  </div>`;
}

export function Conversacion({ d, p, m = null, canal, titulo, miembros = [], editarGrupo, desde = null }) {
  const directo = canal.tipo === 'directo';
  const [mensajes, setMensajes] = useState(null);
  const [error, setError] = useState(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const fondo = useRef();
  // Borrar: el autor solo durante el primer minuto; admin, pastores y líderes del ministerio, siempre.
  // En un mensaje directo nadie modera: cada quien borra lo suyo durante el primer minuto.
  const modera = !directo && (p.veTodo || (m && p.puede(m.id, 'chat')));
  const [, tic] = useState(0);
  const aTiempo = (x) => Date.now() - new Date(x.creado_en).getTime() < 60000;
  const puedeBorrar = (x) => modera || (x.persona_id === d.yo.id && aTiempo(x));
  const hayRecientes = !modera && (mensajes || []).some((x) => x.persona_id === d.yo.id && aTiempo(x));
  const borrarMensaje = async (x) => {
    if (!await confirmar(modera ? '¿Borrar este mensaje?' : '¿Borrar este mensaje? Solo se puede durante el primer minuto.')) return;
    // Si la base de datos no lo deja (pasó el minuto), no devuelve filas: avisamos en vez de fingir que se borró.
    const r = await ejecutar(() => sb.from('mensajes').delete().eq('id', x.id).select('id'));
    if (!r) return;
    if (!r.length) { toast('Ya pasó el minuto: solo un líder, un pastor o el administrador puede borrar este mensaje.', false); tic((n) => n + 1); return; }
    borrarAdjunto(x.adjunto);
    setMensajes((l) => l.filter((y) => y.id !== x.id));
    toast('Mensaje borrado.');
  };
  useEffect(() => { if (!hayRecientes) return; const t = setInterval(() => tic((n) => n + 1), 5000); return () => clearInterval(t); }, [hayRecientes]);

  useEffect(() => {
    let vivo = true;
    let q = sb.from('mensajes').select('*').eq('canal_id', canal.id);
    if (desde) q = q.gt('creado_en', desde);
    q.order('creado_en', { ascending: false }).limit(150)
      .then((r) => { if (!vivo) return; if (r.error) setError(r.error.message); else setMensajes(r.data.reverse()); });
    const sub = sb.channel(`mensajes-${canal.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensajes', filter: `canal_id=eq.${canal.id}` },
        (e) => setMensajes((lista) => lista && !(desde && new Date(e.new.creado_en) <= new Date(desde)) && !lista.some((x) => x.id === e.new.id) ? [...lista, e.new] : lista))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'mensajes' },
        (e) => setMensajes((lista) => lista && lista.filter((x) => x.id !== e.old.id)))
      .subscribe();
    return () => { vivo = false; sb.removeChannel(sub); };
  }, [canal.id, desde]);
  useEffect(() => { fondo.current?.scrollIntoView({ block: 'end' }); }, [mensajes?.length]);

  const [foto, setFoto] = useState(null);       // foto elegida, esperando «Enviar»
  const [visor, setVisor] = useState(null);
  const elegirFoto = useRef();
  const sumar = (r) => setMensajes((lista) => lista.some((x) => x.id === r.id) ? lista : [...lista, r]);

  // Sube el archivo (si hay) y guarda el mensaje. Si falla el mensaje, borra el archivo subido.
  const mandar = async ({ t = '', adjunto = null }) => {
    setEnviando(true);
    try {
      let extra = {};
      if (adjunto) {
        const ruta = await subirAdjunto({ canalId: canal.id, personaId: d.yo.id, ...adjunto });
        extra = { adjunto: ruta, adjunto_tipo: adjunto.tipo.startsWith('image/') ? 'imagen' : 'audio',
          duracion: adjunto.duracion ?? null, ancho: adjunto.ancho ?? null, alto: adjunto.alto ?? null };
      }
      const r = await ejecutar(() => sb.from('mensajes').insert({ canal_id: canal.id, persona_id: d.yo.id, texto: t, ...extra }).select().single());
      if (r) { sumar(r); return true; }
      if (extra.adjunto) borrarAdjunto(extra.adjunto);
      return false;
    } catch (err) {
      toast(err.message?.includes('exceeded') ? 'El archivo es muy grande (máximo 12 MB).' : 'No se pudo enviar el archivo. Revisa tu conexión e inténtalo otra vez.', false);
      return false;
    } finally { setEnviando(false); }
  };

  const enviar = async (e) => {
    e?.preventDefault();
    const t = texto.trim();
    if (enviando) return;
    if (foto) { if (await mandar({ t, adjunto: foto })) { URL.revokeObjectURL(foto.vista); setFoto(null); setTexto(''); } return; }
    if (t && await mandar({ t })) setTexto('');
  };

  const prepararFoto = async (archivo) => {
    if (!archivo) return;
    try { const f = await comprimirImagen(archivo); setFoto({ ...f, vista: URL.createObjectURL(f.blob) }); }
    catch (err) { toast(err.message, false); }
  };
  const grabadora = useGrabadora((audio) => mandar({ adjunto: audio }));
  const grabando = grabadora.estado === 'grabando';

  let diaAnterior = '';
  return html`<section class="chat__conversacion" aria-label=${titulo}>
    <header class="chat__cabeza"><h2>${titulo}</h2>
      ${canal.tipo === 'grupo' && html`<span class="fila__detalle">${miembros.length} ${miembros.length === 1 ? 'integrante' : 'integrantes'}</span>
        ${m && p.puede(m.id, 'chat') && html`<button class="enlace" onClick=${editarGrupo}>Editar grupo</button>`}`}
    </header>
    <p class="chat__aviso">${directo ? 'Conversación privada: solo ustedes dos pueden leerla.' : 'Los pastores pueden leer esta conversación.'} «Ninguna palabra corrompida salga de vuestra boca, sino la que sea buena para la necesaria edificación» (Efesios 4:29).</p>
    <div class="chat__mensajes" role="log" aria-live="polite">
      ${error && html`<p class="mensaje mensaje--error">${error}</p>`}
      ${!mensajes && !error && html`<${Cargando} />`}
      ${mensajes && mensajes.length === 0 && html`<p class="vacio">Todavía no hay mensajes. Escribe el primero.</p>`}
      ${mensajes && mensajes.map((x) => {
        const dia = fmt.dia.format(new Date(x.creado_en));
        const separador = dia !== diaAnterior ? html`<p class="chat__dia">${dia}</p>` : null;
        diaAnterior = dia;
        const mio = x.persona_id === d.yo.id;
        return html`${separador}<div class=${`burbuja ${mio ? 'burbuja--mia' : ''}`} key=${x.id}>
          ${!mio && !directo && html`<span class="burbuja__autor"><${PersonaFila} d=${d} id=${x.persona_id} /></span>`}
          ${x.adjunto_tipo === 'imagen' && html`<${FotoChat} m=${x} abrir=${setVisor} />`}
          ${x.adjunto_tipo === 'audio' && html`<${AudioChat} m=${x} mio=${mio} />`}
          ${x.texto && html`<span class="burbuja__texto">${x.texto}</span>`}
          <span class="burbuja__hora">${fmt.hora.format(new Date(x.creado_en))}
            ${puedeBorrar(x) && html` <button class="enlace" aria-label="Borrar mensaje"
              onClick=${() => borrarMensaje(x)}>Borrar</button>`}</span>
        </div>`;
      })}
      <div ref=${fondo}></div>
    </div>
    ${foto && html`<div class="chat__vista-foto">
      <img src=${foto.vista} alt="Foto lista para enviar" />
      <span>Escribe un comentario si quieres y presiona «Enviar».</span>
      <button class="enlace" type="button" onClick=${() => { URL.revokeObjectURL(foto.vista); setFoto(null); }}>Quitar foto</button>
    </div>`}
    ${grabando ? html`<div class="chat__escribir chat__grabando" role="status">
        <button class="chat__icono-boton chat__icono-boton--basura" type="button" onClick=${grabadora.cancelar} aria-label="Cancelar nota de voz"></button>
        <span class="grabando__punto" aria-hidden="true"></span>
        <span class="grabando__tiempo">${mmss(grabadora.segundos)}</span>
        <span class="grabando__texto">Grabando nota de voz…</span>
        <button class="chat__enviar" type="button" onClick=${grabadora.enviar} aria-label="Enviar nota de voz"></button>
      </div>`
    : html`<form class="chat__escribir" onSubmit=${enviar}
        onDragOver=${(e) => e.preventDefault()} onDrop=${(e) => { e.preventDefault(); prepararFoto(e.dataTransfer.files[0]); }}>
      <input ref=${elegirFoto} type="file" accept="image/*" hidden onChange=${(e) => { prepararFoto(e.target.files[0]); e.target.value = ''; }} />
      <button class="chat__icono-boton chat__icono-boton--foto" type="button" onClick=${() => elegirFoto.current.click()}
        aria-label="Enviar una foto" title="Enviar una foto" disabled=${enviando}></button>
      <label class="solo-lectores" for=${`msg-${canal.id}`}>Escribe un mensaje</label>
      <textarea id=${`msg-${canal.id}`} rows="1" maxlength="4000" placeholder=${foto ? 'Agrega un comentario…' : 'Escribe un mensaje…'} value=${texto}
        onInput=${(e) => setTexto(e.target.value)}
        onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); prepararFoto(f); } }}
        onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(e); } }}></textarea>
      ${texto.trim() || foto || !puedeGrabar()
        ? html`<button class="chat__enviar" type="submit" disabled=${(!texto.trim() && !foto) || enviando} aria-label="Enviar"></button>`
        : html`<button class="chat__enviar chat__enviar--micro" type="button" onClick=${grabadora.empezar} disabled=${enviando}
            aria-label="Grabar nota de voz" title="Grabar nota de voz"></button>`}
    </form>`}
    ${enviando && html`<p class="chat__subiendo" role="status">Enviando…</p>`}
    ${visor && html`<${VisorFoto} url=${visor} cerrar=${() => setVisor(null)} />`}
  </section>`;
}

function FormGrupo({ d, m, grupo, miembros, cerrar, guardado }) {
  const nuevo = !grupo.id;
  const [nombre, setNombre] = useState(grupo.nombre || '');
  const [elegidos, setElegidos] = useState(miembros.map((x) => x.persona_id));
  const delMinisterio = [...new Set(d.integrantes.filter((i) => i.ministerio_id === m.id).map((i) => i.persona_id))];
  const candidatos = d.personas.filter((x) => x.estado === 'aprobado' && (delMinisterio.includes(x.id) || elegidos.includes(x.id)));
  const otros = d.personas.filter((x) => x.estado === 'aprobado' && !candidatos.includes(x));
  const [extra, setExtra] = useState('');

  const guardar = async (e) => {
    e.preventDefault();
    let id = grupo.id;
    if (nuevo) {
      const r = await ejecutar(() => sb.from('canales').insert({ tipo: 'grupo', ministerio_id: m.id, nombre: nombre.trim(), creado_por: d.yo.id }).select().single());
      if (!r) return;
      id = r.id;
    } else if (nombre.trim() !== grupo.nombre) {
      if (!await ejecutar(() => sb.from('canales').update({ nombre: nombre.trim() }).eq('id', id))) return;
    }
    const antes = miembros.map((x) => x.persona_id);
    const poner = elegidos.filter((x) => !antes.includes(x)).map((persona_id) => ({ canal_id: id, persona_id }));
    const quitar = antes.filter((x) => !elegidos.includes(x));
    if (poner.length && !await ejecutar(() => sb.from('canal_miembros').insert(poner))) return;
    if (quitar.length && !await ejecutar(() => sb.from('canal_miembros').delete().eq('canal_id', id).in('persona_id', quitar))) return;
    guardado(id);
  };
  const borrar = async () => {
    if (!await confirmar(`¿Borrar el grupo «${grupo.nombre}» y todos sus mensajes?`)) return;
    if (await ejecutar(() => sb.from('canales').delete().eq('id', grupo.id), 'Grupo borrado.')) guardado(null);
  };
  const alternar = (id) => setElegidos(elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id]);

  return html`<${Modal} titulo=${nuevo ? 'Nuevo grupo' : 'Editar grupo'} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <${Campo} id="gr-nombre" etiqueta="Nombre del grupo"><input id="gr-nombre" required maxlength="80" placeholder="Ej.: Equipo del domingo" value=${nombre} onInput=${(e) => setNombre(e.target.value)} /><//>
      <fieldset class="sin-borde"><legend>Integrantes</legend>
        <p class="ayuda">Los líderes del ministerio siempre ven el grupo.</p>
        <ul class="casillas">${candidatos.map((x) => html`<li key=${x.id}><label class="casilla">
          <input type="checkbox" checked=${elegidos.includes(x.id)} onChange=${() => alternar(x.id)} /> ${x.nombre}</label></li>`)}</ul>
        ${otros.length > 0 && html`<div class="agregar agregar--sin-borde"><div class="campo"><label for="gr-extra">Invitar a alguien de otro ministerio</label>
          <select id="gr-extra" value=${extra} onChange=${(e) => setExtra(e.target.value)}><option value="">Elegir…</option>
            ${otros.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select></div>
          <button class="boton boton--borde-oscuro mini" type="button" disabled=${!extra} onClick=${() => { alternar(extra); setExtra(''); }}>Invitar</button></div>`}
      </fieldset>
      <div class="acciones-form">
        <button class="boton boton--principal" type="submit">${nuevo ? 'Crear grupo' : 'Guardar'}</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cancelar</button>
        ${!nuevo && html`<button class="boton boton--peligro" type="button" onClick=${borrar}>Borrar grupo</button>`}
      </div>
    </form>
  <//>`;
}

// Para pastores: todas las conversaciones de la iglesia, de solo lectura salvo que escriban.
export function TodasLasConversaciones({ d, p }) {
  const [m, setM] = useState(d.ministerios[0]?.id);
  const min = d.ministerios.find((x) => x.id === m);
  return html`<div class="bloque">
    <h2>Conversaciones de los ministerios</h2>
    <div class="barra-herramientas"><label for="sup-chat">Ministerio</label>
      <select id="sup-chat" value=${m} onChange=${(e) => setM(e.target.value)}>${d.ministerios.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select></div>
    ${min && html`<${Chat} key=${min.id} d=${d} p=${p} m=${min} />`}
  </div>`;
}
