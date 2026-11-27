// Página pública: menú en celular, próximos encuentros y formulario de oración.

// Horario semanal. En la fase 2 vendrá de la base de datos (programaciones).
const HORARIO = [
  { dia: 0, hora: 14, minuto: 0, titulo: 'Culto de adoración', duracionHoras: 2 },
  { dia: 4, hora: 19, minuto: 30, titulo: 'Estudio bíblico y oración', duracionHoras: 1.5 },
];
const LUGAR = 'Jesús Fuente de Vida, 8804 National Tpke, Fairdale, KY 40118';

// Menú en celular
const botonMenu = document.querySelector('.boton-menu');
const menu = document.getElementById('menu');
botonMenu?.addEventListener('click', () => {
  const abierto = menu.classList.toggle('abierto');
  botonMenu.setAttribute('aria-expanded', String(abierto));
  botonMenu.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Abrir menú');
});
menu?.addEventListener('click', (e) => {
  if (e.target.closest('a')) {
    menu.classList.remove('abierto');
    botonMenu.setAttribute('aria-expanded', 'false');
  }
});

document.getElementById('anio').textContent = new Date().getFullYear();

// Próximos encuentros: los 3 siguientes según el horario semanal.
function proximos(cantidad, desde = new Date()) {
  const lista = [];
  for (let d = 0; lista.length < cantidad && d < 21; d++) {
    const fecha = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() + d);
    for (const h of HORARIO) {
      if (fecha.getDay() !== h.dia) continue;
      const inicio = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), h.hora, h.minuto);
      if (inicio > desde) lista.push({ ...h, inicio });
    }
  }
  return lista.sort((a, b) => a.inicio - b.inicio).slice(0, cantidad);
}

const fmtDia = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtHora = new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit', hour12: true });
const fmtMes = new Intl.DateTimeFormat('es', { month: 'short' });

function archivoCalendario(evento) {
  const p = (n) => String(n).padStart(2, '0');
  const local = (f) => `${f.getFullYear()}${p(f.getMonth() + 1)}${p(f.getDate())}T${p(f.getHours())}${p(f.getMinutes())}00`;
  const fin = new Date(evento.inicio.getTime() + evento.duracionHoras * 3600000);
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jesus Fuente de Vida//ES',
    'BEGIN:VEVENT',
    `UID:${local(evento.inicio)}-${evento.dia}@fuentedevida`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;TZID=America/New_York:${local(evento.inicio)}`,
    `DTEND;TZID=America/New_York:${local(fin)}`,
    `SUMMARY:${evento.titulo} · Jesús Fuente de Vida`,
    `LOCATION:${LUGAR.replace(/,/g, '\\,')}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  return URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
}

const agenda = document.getElementById('agenda');
for (const ev of proximos(3)) {
  const li = document.createElement('li');
  li.className = 'evento';
  const mes = fmtMes.format(ev.inicio).replace('.', '');
  li.innerHTML = `
    <div class="evento__fecha"><span class="evento__num">${ev.inicio.getDate()}</span><span class="evento__mes">${mes}</span></div>
    <div><h4 class="evento__titulo">${ev.titulo}</h4>
      <span class="evento__cuando">${fmtDia.format(ev.inicio)}, ${fmtHora.format(ev.inicio)}</span></div>
    <a class="boton boton--borde-oscuro" download="encuentro.ics">Añadir a mi calendario</a>`;
  li.querySelector('a').href = archivoCalendario(ev);
  agenda.append(li);
}

// Petición de oración. Se conecta a la base de datos cuando exista Supabase.
const form = document.getElementById('form-oracion');
const aviso = document.getElementById('or-mensaje');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const datos = Object.fromEntries(new FormData(form));
  if (!datos.peticion?.trim()) {
    mostrar('Escribe tu petición antes de enviarla.', false);
    form.peticion.focus();
    return;
  }
  const { enviarPeticionOracion } = await import('./peticiones.js');
  const boton = form.querySelector('button');
  boton.disabled = true;
  try {
    await enviarPeticionOracion({ ...datos, privada: form.privada.checked });
    form.reset();
    mostrar('Recibimos tu petición. Estaremos orando por ti.', true);
  } catch (err) {
    mostrar(err.message || 'No se pudo enviar la petición. Inténtalo de nuevo en unos minutos.', false);
  } finally {
    boton.disabled = false;
  }
});

function mostrar(texto, ok) {
  aviso.textContent = texto;
  aviso.className = `mensaje ${ok ? 'mensaje--ok' : 'mensaje--error'}`;
  aviso.hidden = false;
}
