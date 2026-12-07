// Chat interno: un canal por ministerio, uno por área y grupos que crean los líderes.
// Los mensajes llegan en tiempo real. Los pastores pueden leer todas las conversaciones.
import { html, useState, useEffect, useRef, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, fmt, confirmar, Subpestanas } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { PersonaFila } from './retrato.js';
import { comprimirImagen, useGrabadora, puedeGrabar, subirAdjunto, subirDocumento, borrarAdjunto, FotoChat, AudioChat, DocumentoChat, VisorFoto, mmss } from './adjuntos.js';
import { toast, avisar } from './ui.js';
import { nombreDe } from './datos.js';

// Llama una función de la base y avisa el error. Devuelve true si salió bien.
async function rpc(nombre, args) {
  const { error } = await sb.rpc(nombre, args);
  if (error) { avisar(mensajeError(error)); return false; }
  return true;
}
const irA = (id) => document.getElementById(`msg-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
const resumen = (x) => (x.texto ? x.texto.slice(0, 120) : x.adjunto_tipo === 'imagen' ? 'Foto' : x.adjunto_tipo === 'audio' ? 'Nota de voz' : x.adjunto_tipo === 'documento' ? 'Documento' : '');

// Votaciones de los mensajes: filas de votaciones + votos, recargadas al llegar cambios en tiempo real.
function useVotaciones(ids, activo) {
  const [datos, setDatos] = useState({ vt: {}, votos: [] });
  const clave = ids.join(',');
  const cargar = useRef();
  cargar.current = async () => {
    if (!ids.length) return;
    const [a, b] = await Promise.all([sb.from('votaciones').select('*').in('id', ids), sb.from('votos').select('*').in('votacion_id', ids)]);
    if (a.error || b.error) return;
    setDatos({ vt: Object.fromEntries(a.data.map((v) => [v.id, v])), votos: b.data });
  };
  useEffect(() => { if (activo) cargar.current(); }, [clave, activo]);
  useEffect(() => {
    if (!activo) return;
    const sub = sb.channel(`votaciones-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'votos' }, () => cargar.current())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'votaciones' }, () => cargar.current())
      .subscribe();
    return () => sb.removeChannel(sub);
  }, [activo]);
  return datos;
}

export function TarjetaVotacion({ d, p, v, votos }) {
  if (!v) return html`<span class="burbuja__texto">Cargando votación…</span>`;
  const yo = d.yo.id;
  const cerrada = v.cerrada || (v.cierra_en && new Date(v.cierra_en) <= new Date());
  const mio = votos.find((x) => x.persona_id === yo)?.opcion;
  const total = votos.length;
  const votar = async (i) => { if (!cerrada) await rpc('votar', { v: v.id, opcion: i }); };
  const cerrar = async () => { if (await confirmar('¿Cerrar esta votación? Ya no se podrá votar.')) await rpc('cerrar_votacion', { v: v.id }); };
  return html`<div class="votacion">
    <strong class="votacion__pregunta">${v.pregunta}</strong>
    <span class="votacion__estado">${cerrada ? 'Cerrada' : 'Abierta'}${!cerrada && v.cierra_en ? ` · Cierra el ${fmt.fechaHora.format(new Date(v.cierra_en))}` : ''}</span>
    ${v.opciones.map((o, i) => {
      const de = votos.filter((x) => x.opcion === i);
      const pct = total ? Math.round((de.length / total) * 100) : 0;
      return html`<div class="votacion__opcion" key=${i}>
        <button type="button" class=${`votacion__boton ${mio === i ? 'votacion__boton--mio' : ''}`} disabled=${cerrada} aria-pressed=${mio === i} onClick=${() => votar(i)}>
          <span class="votacion__barra" style=${`width:${pct}%`}></span>
          <span class="votacion__texto">${o}</span><span class="votacion__cuenta">${de.length} · ${pct}%</span></button>
        ${de.length > 0 && html`<small class="votacion__quienes">${de.map((x) => nombreDe(d, x.persona_id)).join(', ')}</small>`}
      </div>`;
    })}
    ${!cerrada && (v.creado_por === yo || p.pastor || p.admin) && html`<button type="button" class="enlace" onClick=${cerrar}>Cerrar votación</button>`}
  </div>`;
}

export function NuevaVotacion({ alCrear }) {
  const [pregunta, setPregunta] = useState('');
  const [opciones, setOpciones] = useState('Sí\nNo\nMe abstengo');
  const [cierra, setCierra] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const crear = async (e) => {
    e.preventDefault();
    const ops = opciones.split('\n').map((o) => o.trim()).filter(Boolean);
    if (ops.length < 2 || ops.length > 8) { avisar('Escribe entre 2 y 8 opciones, una por línea.'); return; }
    setOcupado(true);
    const { error } = await sb.rpc('crear_votacion', { pregunta: pregunta.trim(), opciones: ops, cierra_en: cierra ? new Date(cierra).toISOString() : null });
    setOcupado(false);
    if (error) { avisar(mensajeError(error)); return; }
    toast('Votación creada.');
    alCrear?.();
  };
  return html`<form class="formulario formulario--plano" onSubmit=${crear}>
    <${Campo} id="nv-pregunta" etiqueta="Pregunta"><input id="nv-pregunta" required maxlength="300" value=${pregunta} onInput=${(e) => setPregunta(e.target.value)} /><//>
    <${Campo} id="nv-opciones" etiqueta="Opciones (una por línea)"><textarea id="nv-opciones" rows="4" value=${opciones} onInput=${(e) => setOpciones(e.target.value)}></textarea><//>
    <${Campo} id="nv-cierra" etiqueta="Cierra el (opcional)"><input id="nv-cierra" type="datetime-local" value=${cierra} onInput=${(e) => setCierra(e.target.value)} /><//>
    <div class="acciones-form"><button class="boton boton--principal" type="submit" disabled=${ocupado || !pregunta.trim()}>Crear votación</button></div>
  </form>`;
}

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

export function Conversacion({ d, p, m = null, canal, titulo, miembros = [], editarGrupo, desde = null, avanzado = false, soloLectura = false }) {
  const directo = canal.tipo === 'directo';
  const [mensajes, setMensajes] = useState(null);
  const [error, setError] = useState(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const fondo = useRef();
  // Borrar: el autor solo durante los primeros 3 minutos; admin, pastores y líderes del ministerio, siempre.
  // En un mensaje directo solo modera un pastor; cada quien borra lo suyo durante los primeros 3 minutos.
  const modera = !directo && (p.veTodo || (m && p.puede(m.id, 'chat')));
  const [, tic] = useState(0);
  const aTiempo = (x) => Date.now() - new Date(x.creado_en).getTime() < 180000;
  const puedeBorrar = (x) => !soloLectura && (modera || (x.persona_id === d.yo.id && aTiempo(x)));
  const hayRecientes = !soloLectura && !modera && (mensajes || []).some((x) => x.persona_id === d.yo.id && aTiempo(x));
  const borrarMensaje = async (x) => {
    if (!await confirmar(modera ? '¿Borrar este mensaje?' : '¿Borrar este mensaje? Solo se puede durante los primeros 3 minutos.')) return;
    // Si la base de datos no lo deja (pasaron los 3 minutos), no devuelve filas: avisamos en vez de fingir que se borró.
    const r = await ejecutar(() => sb.from('mensajes').delete().eq('id', x.id).select('id'));
    if (!r) return;
    if (!r.length) { toast('Ya pasaron los 3 minutos: solo un líder, un pastor o el administrador puede borrar este mensaje.', false); tic((n) => n + 1); return; }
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
    let canalRt = sb.channel(`mensajes-${canal.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensajes', filter: `canal_id=eq.${canal.id}` },
        (e) => setMensajes((lista) => lista && !(desde && new Date(e.new.creado_en) <= new Date(desde)) && !lista.some((x) => x.id === e.new.id) ? [...lista, e.new] : lista))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'mensajes' },
        (e) => setMensajes((lista) => lista && lista.filter((x) => x.id !== e.old.id)));
    if (avanzado) canalRt = canalRt.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'mensajes', filter: `canal_id=eq.${canal.id}` },
      (e) => setMensajes((lista) => lista && lista.map((x) => x.id === e.new.id ? { ...x, ...e.new } : x)));
    const sub = canalRt.subscribe();
    return () => { vivo = false; sb.removeChannel(sub); };
  }, [canal.id, desde]);

  // ----- Modo avanzado: visto por, votaciones, responder, documentos -----
  const [lecturas, setLecturas] = useState([]);
  const [verVisto, setVerVisto] = useState(null);
  const [respuesta, setRespuesta] = useState(null);
  const elegirDoc = useRef();
  const ultimoLeido = useRef({ t: 0, timer: null });
  const { vt, votos } = useVotaciones((mensajes || []).filter((x) => x.votacion_id).map((x) => x.votacion_id), avanzado);
  useEffect(() => {
    if (!avanzado) return;
    let vivo = true;
    sb.from('canal_lecturas').select('*').eq('canal_id', canal.id).then((r) => { if (vivo && !r.error) setLecturas(r.data); });
    const sub = sb.channel(`lecturas-${canal.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'canal_lecturas', filter: `canal_id=eq.${canal.id}` },
        (e) => e.new?.persona_id && setLecturas((l) => [...l.filter((x) => x.persona_id !== e.new.persona_id), e.new]))
      .subscribe();
    return () => { vivo = false; sb.removeChannel(sub); };
  }, [canal.id, avanzado]);
  // Marca como leído al abrir y cuando llegan mensajes (máximo una vez cada 5 s).
  useEffect(() => {
    if (soloLectura || !avanzado || !mensajes || document.visibilityState === 'hidden') return;
    const u = ultimoLeido.current;
    const espera = Math.max(0, 5000 - (Date.now() - u.t));
    if (u.timer) return;
    u.timer = setTimeout(() => { u.timer = null; u.t = Date.now(); sb.rpc('marcar_leido', { c: canal.id }); }, espera);
  }, [mensajes?.length, avanzado, canal.id]);
  useEffect(() => () => clearTimeout(ultimoLeido.current.timer), []);
  const fijar = (x) => rpc('fijar_mensaje', { m: x.id, fijar: !x.fijado_en });
  useEffect(() => { fondo.current?.scrollIntoView({ block: 'end' }); }, [mensajes?.length]);

  const [foto, setFoto] = useState(null);       // foto elegida, esperando «Enviar»
  const [visor, setVisor] = useState(null);
  const elegirFoto = useRef();
  const sumar = (r) => setMensajes((lista) => lista.some((x) => x.id === r.id) ? lista : [...lista, r]);

  // Sube el archivo (si hay) y guarda el mensaje. Si falla el mensaje, borra el archivo subido.
  const mandar = async ({ t = '', adjunto = null, doc = null }) => {
    setEnviando(true);
    try {
      let extra = {};
      if (avanzado && respuesta) extra.responde_a = respuesta.id;
      if (doc) {
        extra = { ...extra, adjunto: await subirDocumento(canal.id, d.yo.id, doc), adjunto_tipo: 'documento', adjunto_nombre: doc.name.slice(0, 200) };
      } else if (adjunto) {
        const ruta = await subirAdjunto({ canalId: canal.id, personaId: d.yo.id, ...adjunto });
        extra = { ...extra, adjunto: ruta, adjunto_tipo: adjunto.tipo.startsWith('image/') ? 'imagen' : 'audio',
          duracion: adjunto.duracion ?? null, ancho: adjunto.ancho ?? null, alto: adjunto.alto ?? null };
      }
      const r = await ejecutar(() => sb.from('mensajes').insert({ canal_id: canal.id, persona_id: d.yo.id, texto: t, ...extra }).select().single());
      if (r) { sumar(r); if (respuesta) setRespuesta(null); return true; }
      if (extra.adjunto) borrarAdjunto(extra.adjunto);
      return false;
    } catch (err) {
      if (err.amable) { avisar(err.message); return false; }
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

  const prepararDoc = async (archivo) => {
    if (!archivo) return;
    if (archivo.size > 20 * 1024 * 1024) { avisar('El documento es muy grande (máximo 20 MB).'); return; }
    if (await mandar({ t: texto.trim(), doc: archivo })) setTexto('');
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
    <p class="chat__aviso">${directo ? 'Conversación privada. Los pastores pueden leerla.' : canal.tipo === 'junta' ? 'Conversación privada de la junta.' : 'Los pastores pueden leer esta conversación.'} «Ninguna palabra corrompida salga de vuestra boca, sino la que sea buena para la necesaria edificación» (Efesios 4:29).</p>
    ${avanzado && (mensajes || []).some((x) => x.fijado_en) && html`<div class="chat__fijados">
      <strong>📌 Fijados (${mensajes.filter((x) => x.fijado_en).length})</strong>
      <ul>${mensajes.filter((x) => x.fijado_en).map((x) => html`<li key=${x.id}><button type="button" class="enlace" onClick=${() => irA(x.id)}>
        <b>${nombreDe(d, x.persona_id)}:</b> ${resumen(x).slice(0, 80)}</button></li>`)}</ul>
    </div>`}
    <div class="chat__mensajes" role="log" aria-live="polite">
      ${error && html`<p class="mensaje mensaje--error">${error}</p>`}
      ${!mensajes && !error && html`<${Cargando} />`}
      ${mensajes && mensajes.length === 0 && html`<p class="vacio">Todavía no hay mensajes. Escribe el primero.</p>`}
      ${mensajes && mensajes.map((x) => {
        const dia = fmt.dia.format(new Date(x.creado_en));
        const separador = dia !== diaAnterior ? html`<p class="chat__dia">${dia}</p>` : null;
        diaAnterior = dia;
        const mio = x.persona_id === d.yo.id;
        const orig = avanzado && x.responde_a ? mensajes.find((y) => y.id === x.responde_a) : null;
        const lectores = avanzado && mio ? lecturas.filter((l) => l.persona_id !== d.yo.id && new Date(l.leido_hasta) >= new Date(x.creado_en)) : [];
        return html`${separador}<div class=${`burbuja ${mio ? 'burbuja--mia' : ''} ${avanzado && x.fijado_en ? 'burbuja--fijada' : ''}`} key=${x.id} id=${avanzado ? `msg-${x.id}` : null}>
          ${!mio && !directo && html`<span class="burbuja__autor"><${PersonaFila} d=${d} id=${x.persona_id} /></span>`}
          ${avanzado && x.responde_a && html`<button type="button" class="cita" onClick=${() => irA(x.responde_a)}>
            ${orig ? html`<b>${nombreDe(d, orig.persona_id)}</b> ${resumen(orig)}` : 'Mensaje anterior'}</button>`}
          ${x.adjunto_tipo === 'imagen' && html`<${FotoChat} m=${x} abrir=${setVisor} />`}
          ${x.adjunto_tipo === 'audio' && html`<${AudioChat} m=${x} mio=${mio} />`}
          ${x.adjunto_tipo === 'documento' && html`<${DocumentoChat} m=${x} />`}
          ${avanzado && x.votacion_id ? html`<${TarjetaVotacion} d=${d} p=${p} v=${vt[x.votacion_id]} votos=${votos.filter((o) => o.votacion_id === x.votacion_id)} />`
            : x.texto && html`<span class="burbuja__texto">${x.texto}</span>`}
          <span class="burbuja__hora">${fmt.hora.format(new Date(x.creado_en))}
            ${avanzado && !soloLectura && html` <button class="enlace" type="button" onClick=${() => setRespuesta(x)}>Responder</button>
              <button class="enlace" type="button" onClick=${() => fijar(x)}>${x.fijado_en ? 'Desfijar' : 'Fijar'}</button>`}
            ${puedeBorrar(x) && html` <button class="enlace" aria-label="Borrar mensaje"
              onClick=${() => borrarMensaje(x)}>Borrar</button>`}</span>
          ${lectores.length > 0 && html`<span class="visto-por"><button type="button" class="enlace" onClick=${() => setVerVisto(verVisto === x.id ? null : x.id)}>Visto por ${lectores.length}</button>
            ${verVisto === x.id && html`<ul>${lectores.map((l) => html`<li key=${l.persona_id}><${PersonaFila} d=${d} id=${l.persona_id} /></li>`)}</ul>`}</span>`}
        </div>`;
      })}
      <div ref=${fondo}></div>
    </div>
    ${soloLectura ? html`<p class="ayuda">Solo lectura.</p>` : html`${foto && html`<div class="chat__vista-foto">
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
    : html`${avanzado && respuesta && html`<div class="chat__respondiendo"><span>Respondiendo a <b>${nombreDe(d, respuesta.persona_id)}</b>: ${resumen(respuesta).slice(0, 80)}</span>
        <button type="button" class="enlace" aria-label="Cancelar respuesta" onClick=${() => setRespuesta(null)}>✕</button></div>`}
      <form class="chat__escribir" onSubmit=${enviar}
        onDragOver=${(e) => e.preventDefault()} onDrop=${(e) => { e.preventDefault(); prepararFoto(e.dataTransfer.files[0]); }}>
      ${avanzado && html`<input ref=${elegirDoc} type="file" hidden
        accept=".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange=${(e) => { prepararDoc(e.target.files[0]); e.target.value = ''; }} />
        <button class="chat__icono-boton" type="button" onClick=${() => elegirDoc.current.click()} aria-label="Enviar un documento" title="Enviar un documento" disabled=${enviando}>📎</button>`}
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
    </form>`}`}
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

// Para pastores: todos los mensajes directos, solo para leer.
function MensajesPrivados({ d, p }) {
  const [ver, setVer] = useState(null);
  const c = useConsulta(async () => {
    const canales = datosDe(await sb.from('canales').select('id,creado_en').eq('tipo', 'directo'));
    const ids = canales.map((k) => k.id);
    if (!ids.length) return [];
    const [miembros, ultimos] = await Promise.all([
      sb.from('canal_miembros').select('canal_id,persona_id').in('canal_id', ids),
      sb.from('mensajes').select('canal_id,creado_en').in('canal_id', ids).order('creado_en', { ascending: false }).limit(1000),
    ]);
    const ms = datosDe(miembros); const us = datosDe(ultimos);
    return canales.map((k) => ({ id: k.id, gente: ms.filter((x) => x.canal_id === k.id).map((x) => x.persona_id), ultimo: us.find((x) => x.canal_id === k.id)?.creado_en }))
      .filter((k) => k.ultimo).sort((a, b) => new Date(b.ultimo) - new Date(a.ultimo));
  }, []);
  // Solo un pastor borra de verdad el registro: primero los archivos del chat, luego la conversación.
  const eliminar = async (k) => {
    const nombres = k.gente.map((i) => nombreDe(d, i)).join(' y ');
    if (!(await confirmar(`¿Eliminar por completo la conversación de ${nombres}? Se borran todos sus mensajes y archivos y no se puede deshacer.`, { si: 'Eliminar por completo' }))) return;
    try {
      const balde = sb.storage.from('chat');
      const carpetas = datosDe(await balde.list(k.id, { limit: 1000 }));
      const rutas = [];
      for (const f of carpetas) {
        const archivos = datosDe(await balde.list(`${k.id}/${f.name}`, { limit: 1000 }));
        archivos.forEach((a) => rutas.push(`${k.id}/${f.name}/${a.name}`));
      }
      if (rutas.length) { const { error } = await balde.remove(rutas); if (error) throw error; }
      const { error } = await sb.rpc('eliminar_directo', { c: k.id });
      if (error) throw error;
      toast('Conversación eliminada por completo');
      setVer(null); c.recargar();
    } catch (e) { toast(mensajeError(e), false); }
  };
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const abierto = c.datos.find((k) => k.id === ver);
  if (abierto) return html`<div>
    <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setVer(null)}>Volver</button>
    <${Conversacion} key=${abierto.id} d=${d} p=${p} canal=${{ id: abierto.id, tipo: 'directo' }} titulo=${abierto.gente.map((i) => nombreDe(d, i)).join(' y ')} soloLectura />
  </div>`;
  if (!c.datos.length) return html`<p class="ayuda">No hay mensajes privados.</p>`;
  return html`<ul class="filas">${c.datos.map((k) => html`<li class="fila" key=${k.id}>
    ${k.gente.map((i, n) => html`${n > 0 && ' y '}<${PersonaFila} d=${d} id=${i} />`)}
    <small>${fmt.fechaHora.format(new Date(k.ultimo))}</small>
    <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setVer(k.id)}>Ver</button>
    <button class="enlace enlace--peligro" type="button" onClick=${() => eliminar(k)}>Eliminar por completo</button>
  </li>`)}</ul>`;
}

// Para pastores: todas las conversaciones de la iglesia, de solo lectura salvo que escriban.
export function TodasLasConversaciones({ d, p }) {
  const [m, setM] = useState(d.ministerios[0]?.id);
  const [vista, setVista] = useState('ministerios');
  const min = d.ministerios.find((x) => x.id === m);
  return html`<div class="bloque">
    <h2>Conversaciones de los ministerios</h2>
    ${p.pastor && html`<${Subpestanas} actual=${vista} cambiar=${setVista} pestanas=${[{ id: 'ministerios', texto: 'Ministerios' }, { id: 'privados', texto: 'Mensajes privados' }]} />`}
    ${p.pastor && vista === 'privados' ? html`<${MensajesPrivados} d=${d} p=${p} />` : html`<div class="barra-herramientas"><label for="sup-chat">Ministerio</label>
      <select id="sup-chat" value=${m} onChange=${(e) => setM(e.target.value)}>${d.ministerios.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select></div>
    ${min && html`<${Chat} key=${min.id} d=${d} p=${p} m=${min} />`}`}
  </div>`;
}
