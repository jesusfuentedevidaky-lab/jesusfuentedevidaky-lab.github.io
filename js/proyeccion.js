// Proyección de letras de la lista de canciones de un culto o ensayo.
// Cada canción empieza con su título; luego, una estrofa (separada por línea en blanco) por pantalla.
import { sb } from './conexion.js';
import { soloLetra } from './acordes.js';

const pantalla = document.getElementById('pantalla');
const posicion = document.getElementById('posicion');
const saltar = document.getElementById('saltar');
const estado = (texto) => { pantalla.innerHTML = ''; const p = document.createElement('p'); p.className = 'pantalla__estado'; p.innerHTML = texto; pantalla.append(p); };

const url = new URLSearchParams(location.search);
const id = url.get('actividad');
const predicaId = url.get('predica');
const { data: { session } } = await sb.auth.getSession();
let diapositivas = [];
let actual = 0;

if (!session) estado('Para proyectar, primero <a href="entrar.html">entra con tu cuenta</a>.');
else if (!id && predicaId) {
  const r = await sb.rpc('versiculos_predicas', { p: predicaId });
  if (r.error) estado('No se pudo cargar la prédica. Revisa tu conexión o pide acceso.');
  else if (!r.data.length) estado('Esta prédica todavía no tiene versículos listos.');
  else {
    document.title = 'Versículos · Proyección';
    r.data.forEach((row, n) => {
      diapositivas.push({ cancion: n, texto: row.texto, nombre: row.referencia });
      const op = document.createElement('option');
      op.value = n;
      op.textContent = `${n + 1}. ${row.referencia}`;
      saltar.append(op);
    });
    mostrar(0);
  }
} else if (!id) estado('Abre la proyección desde la lista de canciones de un culto en el panel.');
else {
  const [act, lista] = await Promise.all([
    sb.from('actividades').select('titulo,inicio').eq('id', id).single(),
    sb.from('lista_canciones').select('orden, tono, cancion:canciones(titulo, autor, letra)').eq('actividad_id', id).order('orden'),
  ]);
  if (act.error || lista.error) estado('No se pudo cargar la lista. Revisa tu conexión o pide acceso a tu líder.');
  else if (!lista.data.length) estado('Esta actividad todavía no tiene canciones elegidas.');
  else {
    document.title = `${act.data.titulo} · Proyección`;
    lista.data.forEach((x, n) => {
      const c = x.cancion;
      if (!c) return;
      diapositivas.push({ cancion: n, titulo: true, texto: c.titulo, autor: c.autor, nombre: c.titulo });
      soloLetra(c.letra).split(/\n\s*\n/).map((e) => e.trim()).filter(Boolean)
        .forEach((e) => diapositivas.push({ cancion: n, texto: e, nombre: c.titulo }));
      const op = document.createElement('option');
      op.value = diapositivas.findIndex((d) => d.cancion === n);
      op.textContent = `${n + 1}. ${c.titulo}`;
      saltar.append(op);
    });
    mostrar(0);
  }
}

function mostrar(n) {
  if (!diapositivas.length) return;
  actual = Math.max(0, Math.min(diapositivas.length - 1, n));
  const d = diapositivas[actual];
  pantalla.innerHTML = '';
  const caja = document.createElement('div');
  caja.className = `diapositiva${d.titulo ? ' diapositiva--titulo' : ''}`;
  const t = document.createElement('p'); t.className = 'diapositiva__texto'; t.textContent = d.texto; caja.append(t);
  if (d.titulo && d.autor) { const a = document.createElement('p'); a.className = 'diapositiva__autor'; a.textContent = d.autor; caja.append(a); }
  pantalla.append(caja);
  if (!d.titulo) { const pie = document.createElement('p'); pie.className = 'diapositiva__pie'; pie.textContent = d.nombre; pantalla.append(pie); }
  posicion.textContent = `${actual + 1} / ${diapositivas.length}`;
  saltar.value = [...saltar.options].reverse().find((o) => Number(o.value) <= actual)?.value ?? '';
}

function negro(forzar) {
  const b = document.querySelector('[data-accion="negro"]');
  const on = forzar ?? !pantalla.classList.contains('pantalla--negra');
  pantalla.classList.toggle('pantalla--negra', on);
  b.setAttribute('aria-pressed', String(on));
}
const completa = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT') return;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); negro(false); mostrar(actual + 1); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); negro(false); mostrar(actual - 1); }
  else if (e.key === 'Home') mostrar(0);
  else if (e.key === 'End') mostrar(diapositivas.length - 1);
  else if (e.key.toLowerCase() === 'b' || e.key === '.') negro();
  else if (e.key.toLowerCase() === 'f') completa();
});
pantalla.addEventListener('click', (e) => { negro(false); mostrar(actual + (e.clientX > innerWidth / 2 ? 1 : -1)); });
document.querySelector('.controles').addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.accion;
  if (a === 'anterior') mostrar(actual - 1);
  if (a === 'siguiente') mostrar(actual + 1);
  if (a === 'negro') negro();
  if (a === 'completa') completa();
});
saltar.addEventListener('change', () => mostrar(Number(saltar.value)));
