// Página pública: menú en celular, próximo domingo, agenda, ministerios y formularios
// (oración, visita, quiero servir). Todo funciona aunque la base de datos no responda.
import { ENLACE_OFRENDAS } from './config.js';

// Horario fijo de respaldo, por si la agenda de la base de datos no carga.
// Se reemplaza con los cultos que el pastor edita en el panel (tabla «cultos»).
let HORARIO = [
  { clave: 'domingo', dia: 0, hora: 14, minuto: 0, titulo: 'Culto de adoración', duracionHoras: 2 },
  { clave: 'jueves', dia: 4, hora: 19, minuto: 30, titulo: 'Estudio bíblico y oración', duracionHoras: 1.5 },
];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const LUGAR = 'Jesús Fuente de Vida, 8804 National Tpke, Fairdale, KY 40118';
const ZONA = 'America/New_York';
const fmtDia = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONA });
const fmtDiaCorto = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', timeZone: ZONA });
const fmtHora = new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: ZONA });
const fmtMes = new Intl.DateTimeFormat('es', { month: 'short', timeZone: ZONA });
const fmtNum = new Intl.DateTimeFormat('es', { day: 'numeric', timeZone: ZONA });

// Conexión perezosa: solo se carga Supabase cuando hace falta.
let conexion;
const db = () => (conexion ||= import('./conexion.js').then((m) => m.sb));

// ---------- Menú en celular ----------
const botonMenu = document.querySelector('.boton-menu');
const menu = document.getElementById('menu');
botonMenu?.addEventListener('click', () => {
  const abierto = menu.classList.toggle('abierto');
  botonMenu.setAttribute('aria-expanded', String(abierto));
  botonMenu.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Abrir menú');
});
menu?.addEventListener('click', (e) => {
  if (e.target.closest('a')) { menu.classList.remove('abierto'); botonMenu.setAttribute('aria-expanded', 'false'); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('abierto')) botonMenu.click(); });

document.getElementById('anio').textContent = new Date().getFullYear();

// ---------- Fechas del horario fijo (en hora de Kentucky) ----------
// Crea una fecha a las hh:mm de Kentucky para el día dado.
function enKentucky(anio, mes, dia, hora, minuto) {
  const tentativa = new Date(Date.UTC(anio, mes, dia, hora, minuto));
  const enZona = new Date(tentativa.toLocaleString('en-US', { timeZone: ZONA }));
  const enUtc = new Date(tentativa.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(tentativa.getTime() + (enUtc - enZona));
}
function proximosFijos(cantidad, desde = new Date()) {
  const lista = [];
  const hoyKy = new Date(desde.toLocaleString('en-US', { timeZone: ZONA }));
  for (let d = 0; d < 28 && lista.length < cantidad * 2; d++) {
    const f = new Date(hoyKy.getFullYear(), hoyKy.getMonth(), hoyKy.getDate() + d);
    for (const h of HORARIO) {
      if (f.getDay() !== h.dia) continue;
      const inicio = enKentucky(f.getFullYear(), f.getMonth(), f.getDate(), h.hora, h.minuto);
      if (inicio > desde) lista.push({ clave: h.clave, titulo: h.titulo, inicio, fin: new Date(inicio.getTime() + h.duracionHoras * 3600000) });
    }
  }
  return lista.sort((a, b) => a.inicio - b.inicio).slice(0, cantidad);
}

// Próximo culto principal en la tarjeta de la portada.
function pintarDomingo() {
  const domingo = proximosFijos(4).find((e) => e.clave === 'domingo');
  if (!domingo) return;
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: ZONA });
  const dia = domingo.inicio.toLocaleDateString('en-CA', { timeZone: ZONA });
  const nombreDia = new Intl.DateTimeFormat('es', { weekday: 'long', timeZone: ZONA }).format(domingo.inicio);
  document.getElementById('domingo-dia').textContent = dia === hoy ? 'Te esperamos hoy' : `Te esperamos el ${nombreDia} ${fmtDiaCorto.format(domingo.inicio)}`;
}
pintarDomingo();

// ---------- Cultos: los edita el pastor en el panel (Supervisión → Cultos de la página) ----------
const horaTexto = (h, m) => new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(2000, 0, 1, h, m));
async function cargarAvisosPublicos() {
  try {
    const sb = await db();
    const { data, error } = await sb.from('avisos').select('id,titulo,texto,creado_en').eq('alcance', 'publico').order('creado_en', { ascending: false }).limit(3);
    if (error || !data?.length) return;
    const ul = document.getElementById('avisos-publicos');
    for (const a of data) {
      const li = document.createElement('li');
      li.className = 'aviso-publico';
      const h = document.createElement('h3'); h.textContent = a.titulo;
      const t = document.createElement('p'); t.textContent = a.texto;
      const f = document.createElement('small'); f.textContent = new Date(a.creado_en).toLocaleDateString('es', { day: 'numeric', month: 'long' });
      li.append(h, t, f);
      ul.append(li);
    }
    document.getElementById('avisos').hidden = false;
  } catch { /* sin avisos públicos */ }
}
async function cargarCultos() {
  try {
    const sb = await db();
    const { data, error } = await sb.from('cultos').select('clave,dia,hora,nombre,descripcion,predicacion,duracion_min').order('orden');
    if (error || !data?.length) return;
    HORARIO = data.map((c) => {
      const [h, m] = c.hora.split(':').map(Number);
      return { clave: c.clave, dia: c.dia, hora: h, minuto: m, titulo: c.nombre, duracionHoras: c.duracion_min / 60 };
    });
    for (const c of data) {
      const [h, m] = c.hora.split(':').map(Number);
      const hora = horaTexto(h, m);
      const dia = mayuscula(DIAS[c.dia]);
      const predica = c.predicacion ? `Predicación: «${c.predicacion}»` : '';
      const art = document.querySelector(`[data-culto="${c.clave}"]`);
      if (art) {
        art.querySelector('.horario__dia').textContent = dia;
        art.querySelector('h3').textContent = c.nombre;
        const texto = art.querySelector('.horario__texto');
        texto.textContent = c.descripcion || '';
        texto.hidden = !c.descripcion;
        const pred = art.querySelector('.horario__predicacion');
        pred.textContent = predica;
        pred.hidden = !predica;
        art.querySelector('.horario__hora').textContent = hora;
      }
      const linea = document.querySelector(`[data-culto-linea="${c.clave}"]`);
      if (linea) linea.textContent = `${dia}, ${c.nombre}: ${hora}`;
      if (c.clave === 'domingo') {
        document.getElementById('domingo-nombre').textContent = c.nombre;
        document.getElementById('domingo-hora').textContent = hora;
        const pred = document.getElementById('domingo-predicacion');
        pred.textContent = predica;
        pred.hidden = !predica;
      }
    }
    pintarDomingo();
    pintarAgenda(proximosFijos(3));
  } catch { /* se queda el horario escrito en la página */ }
}

// ---------- Agenda ----------
function archivoCalendario(ev) {
  const utc = (f) => f.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jesus Fuente de Vida//ES', 'BEGIN:VEVENT',
    `UID:${utc(ev.inicio)}-${ev.titulo.length}@fuentedevida`, `DTSTAMP:${utc(new Date())}`,
    `DTSTART:${utc(ev.inicio)}`, `DTEND:${utc(ev.fin)}`,
    `SUMMARY:${ev.titulo.replace(/[,;]/g, ' ')} · Jesús Fuente de Vida`, `LOCATION:${(ev.lugar || LUGAR).replace(/([,;])/g, '\\$1')}`,
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
}
function pintarAgenda(eventos) {
  const agenda = document.getElementById('agenda');
  agenda.replaceChildren(...eventos.map((ev) => {
    const li = document.createElement('li');
    li.className = 'evento';
    li.innerHTML = `<div class="evento__fecha"><span class="evento__num"></span><span class="evento__mes"></span></div>
      <div><h4 class="evento__titulo"></h4><span class="evento__cuando"></span></div>
      <a class="boton boton--borde-oscuro" download="encuentro.ics">Añadir a mi calendario</a>`;
    li.querySelector('.evento__num').textContent = fmtNum.format(ev.inicio);
    li.querySelector('.evento__mes').textContent = fmtMes.format(ev.inicio).replace('.', '');
    li.querySelector('.evento__titulo').textContent = ev.titulo;
    li.querySelector('.evento__cuando').textContent = `${fmtDia.format(ev.inicio)}, ${fmtHora.format(ev.inicio)}${ev.lugar && ev.lugar !== 'Iglesia' ? ` · ${ev.lugar}` : ''}`;
    li.querySelector('a').href = archivoCalendario(ev);
    return li;
  }));
}
pintarAgenda(proximosFijos(3));

// Cuando la página carga, se completa la agenda con las actividades públicas del panel.
async function agendaDesdePanel() {
  try {
    const sb = await db();
    const { data, error } = await sb.from('actividades').select('titulo,inicio,fin,lugar')
      .eq('publica', true).gte('fin', new Date().toISOString()).order('inicio').limit(6);
    if (error || !data?.length) return;
    const extra = data.map((a) => ({ titulo: a.titulo, inicio: new Date(a.inicio), fin: new Date(a.fin), lugar: a.lugar }));
    // Une con el horario fijo, sin repetir lo que ya cae a la misma hora.
    const fijos = proximosFijos(4).filter((f) => !extra.some((x) => Math.abs(x.inicio - f.inicio) < 3600000));
    pintarAgenda([...extra, ...fijos].sort((a, b) => a.inicio - b.inicio).slice(0, 5));
  } catch { /* se queda el horario fijo */ }
}

// ---------- Ministerios: descripciones y lista para «Quiero servir» ----------
let ministerios = [];
async function cargarMinisterios() {
  try {
    const sb = await db();
    const { data } = await sb.from('ministerios').select('id,clave,nombre,descripcion').order('orden');
    if (!data?.length) return;
    ministerios = data;
    for (const m of data) {
      const li = document.querySelector(`.ministerio[data-clave="${m.clave}"]`);
      if (li && m.descripcion) li.querySelector('p').textContent = m.descripcion;
      if (li) li.querySelector('h3').textContent = m.nombre;
    }
    const sel = document.getElementById('se-ministerio');
    for (const m of data) sel.append(new Option(m.nombre, m.id));
  } catch { /* se quedan los textos de la página */ }
}

// ---------- Textos cambiados por el pastor (Panel → Editor web) ----------
// Solo texto (textContent), nunca HTML.
async function aplicarTextos() {
  try {
    const sb = await db();
    const { data, error } = await sb.from('textos_web').select('clave,valor');
    if (error || !data?.length) return;
    for (const { clave, valor } of data) {
      for (const el of document.querySelectorAll(`[data-texto="${CSS.escape(clave)}"]`)) el.textContent = valor;
    }
  } catch { /* se quedan los textos originales */ }
}
aplicarTextos();

// Cargar datos cuando el navegador esté libre (no retrasa la portada).
const cuandoPuedas = window.requestIdleCallback || ((fn) => setTimeout(fn, 600));
window.addEventListener('load', () => cuandoPuedas(async () => { cargarAvisosPublicos(); cargarMinisterios(); await cargarCultos(); agendaDesdePanel(); }));

// ---------- Ofrendas ----------
if (ENLACE_OFRENDAS) {
  const a = document.getElementById('dar-enlace');
  a.href = ENLACE_OFRENDAS; a.hidden = false;
  document.getElementById('dar-texto').textContent = 'Da tu diezmo u ofrenda con tarjeta de forma segura.';
}

// ---------- Formularios ----------
function avisar(el, texto, ok) { el.textContent = texto; el.className = `mensaje ${ok ? 'mensaje--ok' : 'mensaje--error'}`; el.hidden = false; }
function validar(form, campos) {
  let primero = null;
  for (const nombre of campos) {
    const c = form.elements[nombre];
    const malo = !c.value.trim();
    c.setAttribute('aria-invalid', String(malo));
    if (malo && !primero) primero = c;
  }
  primero?.focus();
  return !primero;
}
async function enviarFormulario(form, aviso, campos, armar, exito) {
  if (!validar(form, campos)) return avisar(aviso, 'Completa los campos marcados.', false);
  const boton = form.querySelector('button[type="submit"]');
  boton.disabled = true;
  try {
    const { enviarPeticion } = await import('./peticiones.js');
    await enviarPeticion(armar(Object.fromEntries(new FormData(form))));
    form.reset();
    form.querySelectorAll('[aria-invalid]').forEach((c) => c.removeAttribute('aria-invalid'));
    avisar(aviso, exito, true);
  } catch (err) {
    avisar(aviso, err.message || 'No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.', false);
  } finally { boton.disabled = false; }
}

// Oración
const formOracion = document.getElementById('form-oracion');
formOracion.addEventListener('submit', (e) => {
  e.preventDefault();
  enviarFormulario(formOracion, document.getElementById('or-mensaje'), ['peticion'],
    (d) => ({ tipo: 'oracion', nombre: d.nombre, contacto: d.contacto, mensaje: d.peticion, privada: formOracion.privada.checked }),
    'Recibimos tu petición. Estaremos orando por ti. «Clama a mí, y yo te responderé» (Jeremías 33:3).');
});
// «Quiero conocer a Jesús» deja la petición escrita.
document.querySelectorAll('[data-peticion]').forEach((a) => a.addEventListener('click', () => {
  const t = formOracion.peticion;
  if (!t.value.trim()) t.value = a.dataset.peticion;
  setTimeout(() => formOracion.nombre.focus({ preventScroll: true }), 500);
}));

// Planea tu visita: próximos domingos y jueves.
const selDia = document.getElementById('vi-dia');
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
for (const ev of proximosFijos(6)) {
  const texto = `${mayuscula(fmtDia.format(ev.inicio))}, ${fmtHora.format(ev.inicio)}`;
  selDia.append(new Option(`${texto} (${ev.titulo.startsWith('Culto') ? 'culto' : 'estudio'})`, `${ev.titulo}: ${texto}`));
}
selDia.append(new Option('Todavía no sé el día', 'Sin fecha'));
const formVisita = document.getElementById('form-visita');
formVisita.addEventListener('submit', (e) => {
  e.preventDefault();
  enviarFormulario(formVisita, document.getElementById('vi-aviso'), ['nombre', 'contacto'],
    (d) => ({ tipo: 'visita', nombre: d.nombre, contacto: d.contacto,
      mensaje: [`Vendrá: ${d.dia}.`, `Adultos: ${d.adultos || 1}. Niños: ${d.ninos || 0}.`, d.mensaje?.trim()].filter(Boolean).join('\n') }),
    '¡Gracias! Te esperamos con alegría. Alguien de Bienvenida te recibirá en la entrada.');
});

// Quiero servir
const formServir = document.getElementById('form-servir');
formServir.addEventListener('submit', (e) => {
  e.preventDefault();
  enviarFormulario(formServir, document.getElementById('se-aviso'), ['nombre', 'contacto', 'ministerio', 'mensaje'],
    (d) => ({ tipo: 'voluntario', nombre: d.nombre, contacto: d.contacto, mensaje: d.mensaje, ministerioId: d.ministerio || null }),
    '¡Gracias por tu corazón dispuesto! El líder del ministerio se pondrá en contacto contigo.');
});
document.querySelectorAll('[data-abrir]').forEach((a) => a.addEventListener('click', () => { document.getElementById(a.dataset.abrir).open = true; }));
document.getElementById('servir').addEventListener('toggle', (e) => { if (e.target.open && !ministerios.length) cargarMinisterios(); });
