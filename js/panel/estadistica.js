// Estadística: registro de todos los miembros (con o sin cuenta en el panel) y cifras de la iglesia.
// Permisos en la base de datos: ve_registro() (migración 046).
import { html, useState, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, Selector, toast, confirmar } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { PersonaFila } from './retrato.js';

const ESTADOS = [['activo', 'Activo'], ['revision', 'En revisión'], ['inactivo', 'Inactivo'], ['trasladado', 'Trasladado'], ['fallecido', 'Fallecido']];
const CIVIL = [['soltero', 'Soltero/a'], ['casado', 'Casado/a'], ['union_libre', 'Unión libre'], ['divorciado', 'Divorciado/a'], ['viudo', 'Viudo/a']];
const texto = (lista, v) => lista.find((x) => x[0] === v)?.[1] || '';
const edad = (f) => {
  if (!f) return null;
  const [a, m, d] = f.split('-').map(Number), h = new Date();
  return h.getFullYear() - a - ((h.getMonth() + 1 < m || (h.getMonth() + 1 === m && h.getDate() < d)) ? 1 : 0);
};
const iniciales = (n = '') => n.trim().split(/\s+/).slice(0, 2).map((x) => x[0] || '').join('').toUpperCase() || '?';
const VACIA = { nombre: '', sexo: '', fecha_nacimiento: '', telefono: '', correo: '', direccion: '', estado_civil: '', familia: '',
  fecha_conversion: '', bautizado: false, fecha_bautismo: '', miembro_desde: '', estado: 'activo', notas: '', persona_id: '' };

// Nombre con foto: si tiene cuenta, foto y perfil; si no, sus iniciales.
function NombreRegistro({ d, r }) {
  if (r.persona_id && d.personas.some((x) => x.id === r.persona_id)) return html`<${PersonaFila} d=${d} id=${r.persona_id} />`;
  return html`<span class="persona-fila"><span class="retrato retrato--p"><span aria-hidden="true">${iniciales(r.nombre)}</span></span><b>${r.nombre}</b></span>`;
}

export function Registro({ d }) {
  const { datos, error, cargando, recargar } = useConsulta(async () =>
    datosDe(await sb.from('registro_miembros').select('*').order('nombre')), []);
  const [buscar, setBuscar] = useState('');
  const [filtro, setFiltro] = useState('activo');
  const [ficha, setFicha] = useState(null);       // null | {} (nueva) | fila
  const [trayendo, setTrayendo] = useState(false);

  if (cargando) return html`<${Cargando} />`;
  if (error) return html`<${ErrorCarga} error=${error} reintentar=${recargar} />`;
  const q = buscar.trim().toLowerCase();
  const lista = datos.filter((r) => (!filtro || r.estado === filtro)
    && (!q || [r.nombre, r.familia, r.telefono, r.correo].some((x) => (x || '').toLowerCase().includes(q))));

  const traer = async () => {
    setTrayendo(true);
    const { data, error: e } = await sb.rpc('importar_miembros_con_cuenta');
    setTrayendo(false);
    if (e) { toast(mensajeError(e), false); return; }
    toast(data ? `Se añadieron ${data} miembros con cuenta` : 'Todos los miembros con cuenta ya están en el registro');
    recargar();
  };
  const descargar = () => {
    const cab = ['Nombre', 'Sexo', 'Nacimiento', 'Edad', 'Teléfono', 'Correo', 'Dirección', 'Estado civil', 'Familia',
      'Conversión', 'Bautizado', 'Fecha de bautismo', 'Miembro desde', 'Estado', 'Notas'];
    const filas = lista.map((r) => [r.nombre, r.sexo === 'M' ? 'Hombre' : r.sexo === 'F' ? 'Mujer' : '', r.fecha_nacimiento, edad(r.fecha_nacimiento) ?? '',
      r.telefono, r.correo, r.direccion, texto(CIVIL, r.estado_civil), r.familia, r.fecha_conversion, r.bautizado ? 'Sí' : 'No',
      r.fecha_bautismo, r.miembro_desde, texto(ESTADOS, r.estado), r.notas]);
    const csv = [cab, ...filas].map((f) => f.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'registro-de-miembros.csv'; a.click(); URL.revokeObjectURL(a.href);
  };

  return html`<div class="registro">
    <div class="registro__barra">
      <input class="buscador" type="search" placeholder="Buscar por nombre, familia o teléfono" aria-label="Buscar en el registro"
        value=${buscar} onInput=${(e) => setBuscar(e.target.value)} />
      <select aria-label="Filtrar por estado" value=${filtro} onChange=${(e) => setFiltro(e.target.value)}>
        <option value="">Todos (${datos.length})</option>
        ${ESTADOS.map(([v, t]) => html`<option value=${v}>${t} (${datos.filter((r) => r.estado === v).length})</option>`)}
      </select>
      <button class="boton boton--principal mini" type="button" onClick=${() => setFicha({})}>Añadir persona</button>
      <button class="boton boton--borde-oscuro mini" type="button" disabled=${trayendo} onClick=${traer}>${trayendo ? 'Trayendo…' : 'Traer miembros con cuenta'}</button>
      <button class="boton boton--borde-oscuro mini" type="button" disabled=${!lista.length} onClick=${descargar}>Descargar lista (Excel)</button>
    </div>
    ${datos.some((r) => r.estado === 'revision') && filtro !== 'revision' && html`<button type="button" class="aviso-revision" onClick=${() => setFiltro('revision')}>
      <b>${datos.filter((r) => r.estado === 'revision').length}</b> personas en revisión. Ver y revisar</button>`}
    ${!datos.length ? html`<p class="ayuda">El registro está vacío. Añade personas o trae a los miembros que ya tienen cuenta.</p>`
      : !lista.length ? html`<p class="ayuda">Nadie coincide con la búsqueda.</p>`
      : html`<ul class="filas">${lista.map((r) => html`<li class="fila registro__fila" key=${r.id}>
          <${NombreRegistro} d=${d} r=${r} />
          <span class="registro__datos">
            ${edad(r.fecha_nacimiento) !== null && html`<span>${edad(r.fecha_nacimiento)} años</span>`}
            ${r.familia && html`<span>${r.familia}</span>`}
            ${r.bautizado && html`<span class="chip mini">Bautizado</span>`}
            ${r.estado !== 'activo' && html`<span class=${`chip mini${r.estado === 'revision' ? ' chip--revision' : ''}`}>${texto(ESTADOS, r.estado)}</span>`}
          </span>
          <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setFicha(r)}>Ver ficha</button>
        </li>`)}</ul>`}
    ${ficha && html`<${Ficha} d=${d} fila=${ficha} todos=${datos} cerrar=${() => setFicha(null)} alGuardar=${() => { setFicha(null); recargar(); }} />`}
  </div>`;
}

function Ficha({ d, fila, todos, cerrar, alGuardar }) {
  const nueva = !fila.id;
  const [f, setF] = useState(() => {
    const x = { ...VACIA };
    for (const k of Object.keys(VACIA)) if (fila[k] !== null && fila[k] !== undefined) x[k] = fila[k];
    return x;
  });
  const [guardando, setGuardando] = useState(false);
  const poner = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const set = (k) => (e) => poner(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
  const enlazados = new Set(todos.filter((r) => r.persona_id && r.id !== fila.id).map((r) => r.persona_id));
  const cuentas = d.personas.filter((x) => x.estado === 'aprobado' && !enlazados.has(x.id))
    .map((x) => ({ valor: x.id, texto: x.nombre })).sort((a, b) => a.texto.localeCompare(b.texto, 'es'));

  const guardar = async (e) => {
    e.preventDefault();
    if (!f.nombre.trim()) { toast('Escribe el nombre.', false); return; }
    const datos = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? (v.trim() || null) : v]));
    datos.nombre = f.nombre.trim();
    if (!datos.bautizado) datos.fecha_bautismo = null;
    setGuardando(true);
    const r = nueva ? await sb.from('registro_miembros').insert(datos) : await sb.from('registro_miembros').update(datos).eq('id', fila.id);
    setGuardando(false);
    if (r.error) { toast(mensajeError(r.error), false); return; }
    toast(nueva ? 'Persona añadida al registro' : 'Ficha guardada');
    alGuardar();
  };
  const borrar = async () => {
    if (!(await confirmar(`¿Borrar a ${fila.nombre} del registro? No se puede deshacer. Si solo dejó de venir, mejor cambia su estado.`, { si: 'Borrar del registro' }))) return;
    const { error } = await sb.from('registro_miembros').delete().eq('id', fila.id);
    if (error) toast(mensajeError(error), false); else { toast('Borrado del registro'); alGuardar(); }
  };

  return html`<${Modal} titulo=${nueva ? 'Añadir persona' : fila.nombre} cerrar=${cerrar}>
    <form class="formulario ficha-registro" onSubmit=${guardar}>
      <${Campo} id="rm-nombre" etiqueta="Nombre completo"><input id="rm-nombre" required maxlength="120" value=${f.nombre} onInput=${set('nombre')} /><//>
      <div class="fila-campos">
        <${Campo} id="rm-sexo" etiqueta="Sexo"><${Selector} id="rm-sexo" valor=${f.sexo} cambiar=${(v) => poner('sexo', v)}
          opciones=${[{ valor: 'M', texto: 'Hombre' }, { valor: 'F', texto: 'Mujer' }]} /><//>
        <${Campo} id="rm-nac" etiqueta="Fecha de nacimiento"><input id="rm-nac" type="date" value=${f.fecha_nacimiento} onInput=${set('fecha_nacimiento')} /><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="rm-tel" etiqueta="Teléfono"><input id="rm-tel" type="tel" maxlength="30" value=${f.telefono} onInput=${set('telefono')} /><//>
        <${Campo} id="rm-correo" etiqueta="Correo"><input id="rm-correo" type="email" maxlength="160" value=${f.correo} onInput=${set('correo')} /><//>
      </div>
      <${Campo} id="rm-dir" etiqueta="Dirección"><input id="rm-dir" maxlength="200" value=${f.direccion} onInput=${set('direccion')} /><//>
      <div class="fila-campos">
        <${Campo} id="rm-civil" etiqueta="Estado civil"><${Selector} id="rm-civil" valor=${f.estado_civil} cambiar=${(v) => poner('estado_civil', v)}
          opciones=${CIVIL.map(([valor, texto]) => ({ valor, texto }))} /><//>
        <${Campo} id="rm-fam" etiqueta="Familia"><input id="rm-fam" maxlength="80" placeholder="Familia Serrano" value=${f.familia} onInput=${set('familia')} /><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="rm-conv" etiqueta="Fecha de conversión"><input id="rm-conv" type="date" value=${f.fecha_conversion} onInput=${set('fecha_conversion')} /><//>
        <${Campo} id="rm-desde" etiqueta="Miembro desde"><input id="rm-desde" type="date" value=${f.miembro_desde} onInput=${set('miembro_desde')} /><//>
      </div>
      <div class="fila-campos">
        <label class="casilla"><input type="checkbox" checked=${f.bautizado} onChange=${set('bautizado')} /> Bautizado</label>
        ${f.bautizado && html`<${Campo} id="rm-baut" etiqueta="Fecha de bautismo"><input id="rm-baut" type="date" value=${f.fecha_bautismo} onInput=${set('fecha_bautismo')} /><//>`}
      </div>
      <div class="fila-campos">
        <${Campo} id="rm-estado" etiqueta="Estado"><${Selector} id="rm-estado" valor=${f.estado} vacio=${null} cambiar=${(v) => poner('estado', v)}
          opciones=${ESTADOS.map(([valor, texto]) => ({ valor, texto }))} /><//>
        <${Campo} id="rm-cuenta" etiqueta="Su cuenta en el panel"><${Selector} id="rm-cuenta" valor=${f.persona_id} vacio="Sin cuenta"
          cambiar=${(v) => poner('persona_id', v)} opciones=${cuentas} /><//>
      </div>
      <${Campo} id="rm-notas" etiqueta="Notas"><textarea id="rm-notas" rows="3" maxlength="1000" value=${f.notas} onInput=${set('notas')} /><//>
      <div class="ficha-registro__acciones">
        <button class="boton boton--principal" type="submit" disabled=${guardando}>${guardando ? 'Guardando…' : nueva ? 'Añadir al registro' : 'Guardar ficha'}</button>
        ${!nueva && html`<button class="enlace enlace--peligro" type="button" onClick=${borrar}>Borrar del registro</button>`}
      </div>
    </form>
  <//>`;
}

// ---------- Asistencia por culto ----------
const CULTOS = ['Culto de adoración', 'Estudio bíblico y oración', 'Culto especial'];
const hoyISO = () => { const h = new Date(); return new Date(h.getTime() - h.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const cultoDe = (f) => { const dia = new Date(`${f}T12:00`).getDay(); return dia === 0 ? CULTOS[0] : dia === 4 ? CULTOS[1] : CULTOS[2]; };
const diaCorto = (f) => new Date(`${f}T12:00`).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' });
const num = (v) => Math.max(0, Math.min(100000, parseInt(v, 10) || 0));

// soloLectura: Servicio ve el informe que anota Estadística, sin poder cambiarlo.
export function AsistenciaCultos({ soloLectura = false } = {}) {
  const [mes, setMes] = useState(hoyISO().slice(0, 7));
  const { datos, error, cargando, recargar } = useConsulta(async () => {
    const [a, m] = mes.split('-').map(Number);
    const fin = new Date(a, m, 0).getDate();
    return datosDe(await sb.from('asistencia_cultos').select('*').gte('fecha', `${mes}-01`).lte('fecha', `${mes}-${String(fin).padStart(2, '0')}`)
      .order('fecha', { ascending: false }).order('culto'));
  }, [mes]);
  const vacio = () => { const f = hoyISO(); return { fecha: f, culto: cultoDe(f), adultos: '', ninos: '', notas: '' }; };
  const [f, setF] = useState(vacio);
  const [guardando, setGuardando] = useState(false);
  const poner = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const total = num(f.adultos) + num(f.ninos);

  const guardar = async (e) => {
    e.preventDefault();
    if (!f.culto.trim()) { toast('Escribe el nombre del culto.', false); return; }
    if (!total) { toast('Escribe cuántos adultos y cuántos niños asistieron.', false); return; }
    setGuardando(true);
    const fila = { fecha: f.fecha, culto: f.culto.trim(), adultos: num(f.adultos), ninos: num(f.ninos), notas: f.notas.trim() || null };
    const { error: err } = await sb.from('asistencia_cultos').upsert(fila, { onConflict: 'fecha,culto' });
    setGuardando(false);
    if (err) { toast(mensajeError(err), false); return; }
    toast(`Asistencia guardada: ${total} personas`);
    setF(vacio());
    if (f.fecha.slice(0, 7) !== mes) setMes(f.fecha.slice(0, 7)); else recargar();
  };
  const editar = (r) => { setF({ fecha: r.fecha, culto: r.culto, adultos: String(r.adultos), ninos: String(r.ninos), notas: r.notas || '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const borrar = async (r) => {
    if (!(await confirmar(`¿Borrar la asistencia del ${diaCorto(r.fecha)} (${r.culto})?`, { si: 'Borrar asistencia' }))) return;
    const { error: err } = await sb.from('asistencia_cultos').delete().eq('id', r.id);
    if (err) toast(mensajeError(err), false); else { toast('Asistencia borrada'); recargar(); }
  };

  const lista = datos || [];
  const suma = (k) => lista.reduce((t, r) => t + (k === 'total' ? r.adultos + r.ninos : r[k] || 0), 0);
  const prom = (k) => lista.length ? Math.round(suma(k) / lista.length) : 0;
  const nombreMes = new Date(`${mes}-15T12:00`).toLocaleDateString('es', { month: 'long', year: 'numeric' });
  const descargar = () => {
    const filas = [['Fecha', 'Culto', 'Adultos', 'Niños', 'Total', 'Notas'],
      ...lista.slice().reverse().map((r) => [r.fecha, r.culto, r.adultos, r.ninos, r.adultos + r.ninos, r.notas]),
      ['', 'Total del mes', suma('adultos'), suma('ninos'), suma('total'), ''],
      ['', 'Promedio por culto', prom('adultos'), prom('ninos'), prom('total'), '']];
    const csv = filas.map((x) => x.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `asistencia-${mes}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };

  return html`<div class="asistencia-cultos">
    ${!soloLectura && html`<form class="formulario" onSubmit=${guardar}>
      <h2>Anotar asistencia</h2>
      <div class="fila-campos">
        <${Campo} id="ac-fecha" etiqueta="Fecha"><input id="ac-fecha" type="date" required value=${f.fecha}
          onInput=${(e) => { const v = e.target.value; setF((x) => ({ ...x, fecha: v, culto: CULTOS.includes(x.culto) && v ? cultoDe(v) : x.culto })); }} /><//>
        <${Campo} id="ac-culto" etiqueta="Culto"><input id="ac-culto" list="ac-cultos" required maxlength="80" value=${f.culto} onInput=${(e) => poner('culto', e.target.value)} />
          <datalist id="ac-cultos">${CULTOS.map((c) => html`<option value=${c} />`)}</datalist><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="ac-adultos" etiqueta="Adultos"><input id="ac-adultos" type="number" min="0" inputmode="numeric" value=${f.adultos} onInput=${(e) => poner('adultos', e.target.value)} /><//>
        <${Campo} id="ac-ninos" etiqueta="Niños"><input id="ac-ninos" type="number" min="0" inputmode="numeric" value=${f.ninos} onInput=${(e) => poner('ninos', e.target.value)} /><//>
      </div>
      <${Campo} id="ac-notas" etiqueta="Notas"><input id="ac-notas" maxlength="500" value=${f.notas} onInput=${(e) => poner('notas', e.target.value)} /><//>
      <div class="asistencia-cultos__guardar">
        <p class="asistencia-cultos__total">Total: <b>${total}</b> personas</p>
        <button class="boton boton--principal" type="submit" disabled=${guardando}>${guardando ? 'Guardando…' : 'Guardar asistencia'}</button>
      </div>
    </form>`}

    <section class="bloque">
      <div class="asistencia-cultos__cab">
        <h2>Informe de ${nombreMes}</h2>
        <span><label class="solo-lectores" for="ac-mes">Mes</label>
          <input id="ac-mes" type="month" value=${mes} onInput=${(e) => e.target.value && setMes(e.target.value)} />
          <button class="boton boton--borde-oscuro mini" type="button" disabled=${!lista.length} onClick=${descargar}>Descargar (Excel)</button></span>
      </div>
      ${cargando ? html`<${Cargando} />` : error ? html`<${ErrorCarga} error=${error} reintentar=${recargar} />`
        : !lista.length ? html`<p class="ayuda">No hay asistencia anotada en este mes.</p>`
        : html`<div class="tabla-envoltura"><table class="tabla asistencia-cultos__tabla">
            <thead><tr><th>Fecha</th><th>Culto</th><th>Adultos</th><th>Niños</th><th>Total</th>${!soloLectura && html`<th><span class="solo-lectores">Acciones</span></th>`}</tr></thead>
            <tbody>${lista.map((r) => html`<tr key=${r.id}>
              <td>${diaCorto(r.fecha)}</td><td>${r.culto}${r.notas && html`<br /><small>${r.notas}</small>`}</td>
              <td>${r.adultos}</td><td>${r.ninos}</td><td><b>${r.adultos + r.ninos}</b></td>
              ${!soloLectura && html`<td class="asistencia-cultos__acciones"><button class="enlace" type="button" onClick=${() => editar(r)}>Editar</button>
                <button class="enlace enlace--peligro" type="button" onClick=${() => borrar(r)}>Borrar</button></td>`}</tr>`)}</tbody>
            <tfoot>
              <tr><th colspan="2">Total del mes (${lista.length} cultos)</th><td>${suma('adultos')}</td><td>${suma('ninos')}</td><td><b>${suma('total')}</b></td>${!soloLectura && html`<td></td>`}</tr>
              <tr><th colspan="2">Promedio por culto</th><td>${prom('adultos')}</td><td>${prom('ninos')}</td><td><b>${prom('total')}</b></td>${!soloLectura && html`<td></td>`}</tr>
            </tfoot></table></div>`}
    </section>
  </div>`;
}

// ---------- Cifras ----------
function Barras({ filas }) {
  const max = Math.max(1, ...filas.map((x) => x[1]));
  return html`<ul class="barras">${filas.map(([t, n]) => html`<li key=${t}>
    <span class="barras__texto">${t}</span>
    <span class="barras__pista"><span class="barras__barra" style=${`width:${(n / max) * 100}%`}></span></span>
    <b class="barras__num">${n}</b></li>`)}</ul>`;
}

export function Cifras({ d }) {
  const { datos: c, error, cargando, recargar } = useConsulta(async () => datosDe(await sb.rpc('cifras_iglesia')), []);
  if (cargando) return html`<${Cargando} />`;
  if (error) return html`<${ErrorCarga} error=${error} reintentar=${recargar} />`;
  const e = c.edades || {};
  const mes = new Date().toLocaleDateString('es', { month: 'long' });
  return html`<div class="cifras-iglesia">
    <dl class="cifras-iglesia__tarjetas">
      <div><dt>Miembros activos</dt><dd>${c.activos}</dd></div>
      <div><dt>Familias</dt><dd>${c.familias}</dd></div>
      <div><dt>Nuevos este año</dt><dd>${c.nuevos_ano}</dd></div>
      <div><dt>Asistencia promedio por culto</dt><dd>${c.asistencia_promedio}</dd><small>${c.asistencia_dias ? `${c.asistencia_adultos} adultos y ${c.asistencia_ninos} niños · ${c.asistencia_dias} cultos en los últimos 3 meses` : 'Sin asistencia anotada en los últimos 3 meses'}</small></div>
    </dl>
    <div class="rejilla rejilla--dos">
      <section class="bloque"><h2>Hombres y mujeres</h2>
        <${Barras} filas=${[['Hombres', c.hombres], ['Mujeres', c.mujeres], ['Sin indicar', c.activos - c.hombres - c.mujeres]]} /></section>
      <section class="bloque"><h2>Edades</h2>
        <${Barras} filas=${[['Niños (0–12)', e.ninos], ['Adolescentes (13–17)', e.adolescentes], ['Jóvenes (18–29)', e.jovenes],
          ['Adultos (30–59)', e.adultos], ['Mayores (60+)', e.mayores], ['Sin fecha', e.sin_fecha]]} /></section>
      <section class="bloque"><h2>Bautismo</h2>
        <${Barras} filas=${[['Bautizados', c.bautizados], ['Sin bautizar', c.no_bautizados]]} /></section>
      <section class="bloque"><h2>Estado en el registro</h2>
        <${Barras} filas=${ESTADOS.map(([v, t]) => [t, c.por_estado?.[v] || 0])} /></section>
    </div>
    <section class="bloque"><h2>Cumpleaños de ${mes}</h2>
      ${!c.cumpleanos_mes.length ? html`<p class="ayuda">Nadie cumple años este mes.</p>`
        : html`<ul class="filas">${c.cumpleanos_mes.map((r) => html`<li class="fila registro__fila" key=${r.id}>
            <${NombreRegistro} d=${d} r=${r} /><span class="registro__datos"><span>${r.dia} de ${mes}</span></span></li>`)}</ul>`}
    </section>
  </div>`;
}

// ---------- Mi perfil: mis datos para Estadística ----------
export function MisDatosEstadistica() {
  const { datos, error, cargando, recargar } = useConsulta(async () => datosDe(await sb.rpc('mi_registro')), []);
  const [f, setF] = useState(null);
  const [guardando, setGuardando] = useState(false);
  if (cargando) return html`<div class="bloque"><${Cargando} /></div>`;
  if (error) return html`<div class="bloque"><${ErrorCarga} error=${error} reintentar=${recargar} /></div>`;
  const base = { sexo: '', estado_civil: '', familia: '', fecha_conversion: '', bautizado: false, fecha_bautismo: '', miembro_desde: '' };
  const v = f || Object.fromEntries(Object.keys(base).map((k) => [k, datos?.[k] ?? base[k]]));
  const poner = (k, x) => setF((y) => ({ ...(y || v), [k]: x }));
  const guardar = async (e) => {
    e.preventDefault();
    setGuardando(true);
    const { error: err } = await sb.rpc('guardar_mi_registro', {
      sexo: v.sexo || '', estado_civil: v.estado_civil || '', familia: v.familia || '',
      fecha_conversion: v.fecha_conversion || null, bautizado: !!v.bautizado,
      fecha_bautismo: v.bautizado ? v.fecha_bautismo || null : null, miembro_desde: v.miembro_desde || null });
    setGuardando(false);
    if (err) { toast(mensajeError(err), false); return; }
    toast('Datos guardados.'); setF(null); recargar();
  };
  return html`<div class="bloque">
    <h2>Mis datos para Estadística</h2>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <div class="fila-campos">
        <${Campo} id="me-sexo" etiqueta="Sexo"><${Selector} id="me-sexo" valor=${v.sexo} cambiar=${(x) => poner('sexo', x)}
          opciones=${[{ valor: 'M', texto: 'Hombre' }, { valor: 'F', texto: 'Mujer' }]} /><//>
        <${Campo} id="me-civil" etiqueta="Estado civil"><${Selector} id="me-civil" valor=${v.estado_civil} cambiar=${(x) => poner('estado_civil', x)}
          opciones=${CIVIL.map(([valor, texto]) => ({ valor, texto }))} /><//>
      </div>
      <${Campo} id="me-fam" etiqueta="Familia"><input id="me-fam" maxlength="80" placeholder="Familia Serrano" value=${v.familia} onInput=${(e) => poner('familia', e.target.value)} /><//>
      <div class="fila-campos">
        <${Campo} id="me-conv" etiqueta="Fecha de conversión"><input id="me-conv" type="date" value=${v.fecha_conversion} onInput=${(e) => poner('fecha_conversion', e.target.value)} /><//>
        <${Campo} id="me-desde" etiqueta="Miembro de la iglesia desde"><input id="me-desde" type="date" value=${v.miembro_desde} onInput=${(e) => poner('miembro_desde', e.target.value)} /><//>
      </div>
      <div class="fila-campos">
        <label class="casilla"><input type="checkbox" checked=${v.bautizado} onChange=${(e) => poner('bautizado', e.target.checked)} /> Estoy bautizado</label>
        ${v.bautizado && html`<${Campo} id="me-baut" etiqueta="Fecha de bautismo"><input id="me-baut" type="date" value=${v.fecha_bautismo} onInput=${(e) => poner('fecha_bautismo', e.target.value)} /><//>`}
      </div>
      <div class="acciones-form"><button class="boton boton--principal" type="submit" disabled=${guardando}>${guardando ? 'Guardando…' : 'Guardar'}</button></div>
    </form>
  </div>`;
}

// Damas: todas las mujeres del registro de Estadística (solo lectura; se editan en Estadística).
// rpc registro_damas (migración 055): sin correo, dirección ni notas.
export function RegistroDamas({ d }) {
  const { datos, error, cargando, recargar } = useConsulta(async () => datosDe(await sb.rpc('registro_damas')), []);
  const [buscar, setBuscar] = useState('');
  if (cargando) return html`<${Cargando} />`;
  if (error) return html`<${ErrorCarga} error=${error} reintentar=${recargar} />`;
  const q = buscar.trim().toLowerCase();
  const lista = datos.filter((r) => !q || [r.nombre, r.familia, r.telefono].some((x) => (x || '').toLowerCase().includes(q)));
  const cumple = (f) => f ? new Date(`${f}T12:00`).toLocaleDateString('es', { day: 'numeric', month: 'long' }) : null;
  const descargar = () => {
    const cab = ['Nombre', 'Nacimiento', 'Edad', 'Teléfono', 'Estado civil', 'Familia', 'Estado'];
    const filas = lista.map((r) => [r.nombre, r.fecha_nacimiento, edad(r.fecha_nacimiento) ?? '', r.telefono, texto(CIVIL, r.estado_civil), r.familia, texto(ESTADOS, r.estado)]);
    const csv = [cab, ...filas].map((f) => f.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'registro-de-damas.csv'; a.click(); URL.revokeObjectURL(a.href);
  };
  return html`<div class="registro">
    <h2>Registro de damas <span class="contador">${datos.length}</span></h2>
    <div class="registro__barra">
      <input class="buscador" type="search" placeholder="Buscar por nombre, familia o teléfono" aria-label="Buscar en el registro de damas"
        value=${buscar} onInput=${(e) => setBuscar(e.target.value)} />
      <button class="boton boton--borde-oscuro mini" type="button" disabled=${!lista.length} onClick=${descargar}>Descargar lista (Excel)</button>
    </div>
    ${!datos.length ? html`<p class="ayuda">Todavía no hay mujeres en el registro. Aparecen cuando su sexo está anotado en Estadística.</p>`
      : !lista.length ? html`<p class="ayuda">Nadie coincide con la búsqueda.</p>`
      : html`<ul class="filas">${lista.map((r) => html`<li class="fila registro__fila" key=${r.id}>
          <${NombreRegistro} d=${d} r=${r} />
          <span class="registro__datos">
            ${edad(r.fecha_nacimiento) !== null && html`<span>${edad(r.fecha_nacimiento)} años · cumple el ${cumple(r.fecha_nacimiento)}</span>`}
            ${r.telefono && html`<a href=${`tel:${r.telefono.replace(/[^0-9+]/g, '')}`}>${r.telefono}</a>`}
            ${r.estado_civil && html`<span>${texto(CIVIL, r.estado_civil)}</span>`}
            ${r.familia && html`<span>${r.familia}</span>`}
            ${r.estado === 'revision' && html`<span class="chip mini chip--revision">En revisión</span>`}
          </span>
        </li>`)}</ul>`}
  </div>`;
}
