// Entradas de dinero: diezmos, ofrendas y demás, por mes, con filtros y exportación.
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, confirmar, avisar } from '../ui.js';
import { sb } from '../../conexion.js';
import { TIPOS, ANONIMO, dinero, suma, fecha, hoy, mesActual, nombreMes, rangoMes, useCatalogos, nombrePor, donanteDe, descargarCSV } from './comun.js';
import { Cambios } from './historial.js';

export function Entradas({ d, p }) {
  const cat = useCatalogos();
  const [mes, setMes] = useState(mesActual());
  const [tipo, setTipo] = useState('');
  const [metodo, setMetodo] = useState('');
  const [buscar, setBuscar] = useState('');
  const [editar, setEditar] = useState(null);
  const c = useConsulta(async () => {
    const [desde, hasta] = rangoMes(mes);
    return datosDe(await sb.from('tesoreria_entradas').select('*').gte('fecha', desde).lte('fecha', hasta)
      .order('fecha', { ascending: false }).order('creado_en', { ascending: false }));
  }, [mes]);

  if (c.error || cat.error) return html`<${ErrorCarga} error=${c.error || cat.error} reintentar=${() => { c.recargar(); cat.recargar(); }} />`;
  if (!c.datos || !cat.datos) return html`<${Cargando} />`;
  const t = buscar.trim().toLowerCase();
  const filas = c.datos.filter((e) => (!tipo || e.tipo === tipo) && (!metodo || e.metodo_id === metodo)
    && (!t || donanteDe(d, e).toLowerCase().includes(t) || (e.referencia || '').toLowerCase().includes(t)));
  const porTipo = Object.keys(TIPOS).map((k) => [k, suma(filas.filter((e) => e.tipo === k))]).filter(([, v]) => v > 0);

  const exportar = () => descargarCSV(`entradas-${mes}.csv`,
    ['Fecha', 'Quién dio', 'Tipo', 'Monto', 'Método', 'Cuenta', 'Referencia', 'Notas'],
    filas.map((e) => [e.fecha, donanteDe(d, e), TIPOS[e.tipo], Number(e.monto).toFixed(2), nombrePor(cat.datos.metodos, e.metodo_id),
      nombrePor(cat.datos.cuentas, e.cuenta_id), e.referencia, e.notas]));

  return html`<div class="bloque">
    <h2>Entradas <span class="contador">${filas.length}</span></h2>
    <dl class="cifras">
      <div><dt>Total de ${nombreMes(mes).toLowerCase()}</dt><dd>${dinero(suma(filas))}</dd></div>
      ${porTipo.map(([k, v]) => html`<div key=${k}><dt>${TIPOS[k]}</dt><dd>${dinero(v)}</dd></div>`)}
    </dl>
    <div class="barra-herramientas">
      ${p.editaTesoreria && html`<button class="boton boton--principal mini" onClick=${() => setEditar({})}>Registrar entrada</button>`}
      <input type="month" aria-label="Mes" value=${mes} onChange=${(e) => e.target.value && setMes(e.target.value)} />
      <select aria-label="Tipo" value=${tipo} onChange=${(e) => setTipo(e.target.value)}>
        <option value="">Todos los tipos</option>${Object.entries(TIPOS).map(([v, x]) => html`<option value=${v}>${x}</option>`)}</select>
      <select aria-label="Método de pago" value=${metodo} onChange=${(e) => setMetodo(e.target.value)}>
        <option value="">Todos los métodos</option>${cat.datos.metodos.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select>
      <input class="buscador" type="search" placeholder="Buscar persona o referencia" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar" />
      <button class="boton boton--borde-oscuro mini" onClick=${exportar} disabled=${!filas.length}>Exportar a Excel</button>
    </div>
    ${filas.length === 0 ? html`<p class="vacio">${c.datos.length ? 'Nada coincide con los filtros.' : `No hay entradas registradas en ${nombreMes(mes).toLowerCase()}.`}</p>`
    : html`<div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>Fecha</th><th>Quién dio</th><th>Tipo</th><th>Método</th><th class="num">Monto</th></tr></thead>
      <tbody>${filas.map((e) => html`<tr key=${e.id}>
        <td>${fecha(e.fecha)}</td>
        <td><button class="enlace" onClick=${() => setEditar(e)}>${donanteDe(d, e)}</button>${e.referencia && html`<br /><small class="ayuda">${e.referencia}</small>`}</td>
        <td>${TIPOS[e.tipo]}</td>
        <td>${nombrePor(cat.datos.metodos, e.metodo_id)}</td>
        <td class="num">${dinero(e.monto)}</td>
      </tr>`)}</tbody>
      <tfoot><tr><th colspan="4">Total</th><th class="num">${dinero(suma(filas))}</th></tr></tfoot>
    </table></div>`}
    ${editar && html`<${FormEntrada} d=${d} p=${p} cat=${cat} entrada=${editar} cerrar=${() => setEditar(null)}
      guardado=${async (otra) => { if (!otra) setEditar(null); await c.recargar(); }} />`}
  </div>`;
}

const OTRA = '__otra', ANON = '__anonimo', SIN_CUENTA = 'n:';

// Nombres de personas sin cuenta que ya han dado (para elegirlos de nuevo sin reescribirlos).
function useDonantes() {
  return useConsulta(async () => {
    const filas = datosDe(await sb.from('tesoreria_entradas').select('donante').not('donante', 'is', null));
    return [...new Set(filas.map((x) => x.donante))].sort((a, b) => a.localeCompare(b));
  }, []);
}

export function FormEntrada({ d, p, cat, entrada, cerrar, guardado }) {
  const nueva = !entrada.id;
  const metodos = cat.datos.metodos.filter((x) => x.activo || x.id === entrada.metodo_id);
  const personas = d.personas.filter((x) => x.estado === 'aprobado').sort((a, b) => a.nombre.localeCompare(b.nombre));
  const lista = useDonantes();
  const donantes = [...new Set([...(lista.datos || []), ...(entrada.donante ? [entrada.donante] : [])])];
  const quienInicial = entrada.persona_id || (entrada.donante ? SIN_CUENTA + entrada.donante : (nueva ? '' : ANON));
  const vacio = { fecha: entrada.fecha || hoy(), quien: quienInicial, donante: entrada.donante || '', tipo: entrada.tipo || 'diezmo',
    monto: entrada.monto ?? '', metodo_id: entrada.metodo_id || metodos[0]?.id || '', referencia: entrada.referencia || '', notas: entrada.notas || '' };
  const [f, setF] = useState(vacio);
  const [nuevoMetodo, setNuevoMetodo] = useState(null);
  const soloVer = !p.editaTesoreria;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  // El efectivo de la cesta casi siempre es ofrenda en efectivo: se llena solo y se puede cambiar.
  const efectivo = metodos.find((x) => cat.datos.cuentas.find((c) => c.id === x.cuenta_id)?.tipo === 'efectivo');
  const elegirQuien = (e) => {
    const quien = e.target.value;
    setF(quien === ANON && nueva ? { ...f, quien, tipo: 'ofrenda', metodo_id: efectivo?.id || f.metodo_id } : { ...f, quien });
  };

  const guardar = async (otra) => {
    const monto = Math.round(Number(String(f.monto).replace(',', '.')) * 100) / 100;
    if (!(monto > 0)) return avisar('Escribe una cantidad mayor que cero.');
    if (!f.quien) return avisar('Elige quién dio el dinero.');
    if (f.quien === OTRA && !f.donante.trim()) return avisar('Escribe el nombre de la persona.');
    // Un diezmo pequeño a nombre de alguien suele ser una ofrenda mal marcada: se pregunta antes de guardar.
    const limite = Number(cat.datos.ajustes.diezmo_aviso) || 0;
    if (f.tipo === 'diezmo' && f.quien !== ANON && monto < limite && !(f.tipo === entrada.tipo && monto === Number(entrada.monto))
      && !await confirmar(`Este diezmo es de ${dinero(monto)}, menos de ${dinero(limite)}. ¿Seguro que es diezmo y no ofrenda?`, { si: 'Sí, es diezmo', no: 'No, es ofrenda' })) {
      setF({ ...f, tipo: 'ofrenda' });
      return avisar('Cambié el tipo a Ofrenda. Pulsa Registrar para guardarla.');
    }
    // Un nombre nuevo que ya existe (con otras mayúsculas o espacios) se guarda con la forma que ya tenía.
    const escrito = f.donante.trim().replace(/\s+/g, ' ');
    const nombreSinCuenta = f.quien.startsWith(SIN_CUENTA) ? f.quien.slice(SIN_CUENTA.length)
      : f.quien === OTRA ? (donantes.find((x) => x.toLowerCase() === escrito.toLowerCase()) || escrito) : null;
    // Si el método no cambió, la entrada se queda en su cuenta (los registros viejos están en Caja).
    const cuenta_id = !nueva && f.metodo_id === entrada.metodo_id ? entrada.cuenta_id : null;
    const fila = { fecha: f.fecha, tipo: f.tipo, monto, metodo_id: f.metodo_id, cuenta_id,
      persona_id: nombreSinCuenta || f.quien === ANON ? null : f.quien,
      donante: nombreSinCuenta,
      referencia: f.referencia.trim() || null, notas: f.notas.trim() || null };
    const ok = await ejecutar(() => nueva ? sb.from('tesoreria_entradas').insert(fila) : sb.from('tesoreria_entradas').update(fila).eq('id', entrada.id),
      nueva ? `Entrada de ${dinero(monto)} registrada.` : 'Cambios guardados.');
    if (!ok) return;
    if (otra) setF({ ...vacio, fecha: f.fecha, tipo: f.tipo, metodo_id: f.metodo_id, quien: '', donante: '' });
    if (nombreSinCuenta) lista.recargar();
    guardado(otra);
  };
  const borrar = async () => {
    if (!await confirmar(`¿Borrar la entrada de ${dinero(entrada.monto)} de ${donanteDe(d, entrada)}? Quedará anotado en el historial.`)) return;
    if (await ejecutar(() => sb.from('tesoreria_entradas').delete().eq('id', entrada.id), 'Entrada borrada.')) guardado();
  };
  const agregarMetodo = async () => {
    const nombre = (nuevoMetodo || '').trim();
    if (!nombre) return;
    const banco = cat.datos.cuentas.find((x) => x.tipo === 'banco') || cat.datos.cuentas[0];
    const r = await ejecutar(() => sb.from('tesoreria_metodos').insert({ nombre, cuenta_id: banco.id, orden: 100 }).select().single(), `Método «${nombre}» agregado.`);
    if (r) { await cat.recargar(); setF({ ...f, metodo_id: r.id }); setNuevoMetodo(null); }
  };

  return html`<${Modal} titulo=${nueva ? 'Registrar entrada' : `Entrada de ${dinero(entrada.monto)}`} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${(e) => { e.preventDefault(); guardar(false); }}>
      <fieldset disabled=${soloVer} class="sin-borde">
      <${Campo} id="ent-quien" etiqueta="¿Quién dio?">
        <select id="ent-quien" required value=${f.quien} onChange=${elegirQuien}>
          <option value="">Elegir…</option>
          <option value=${ANON}>${ANONIMO}</option>
          <option value=${OTRA}>Persona nueva sin cuenta (escribir nombre)…</option>
          <optgroup label="Miembros con cuenta">${personas.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</optgroup>
          ${donantes.length > 0 && html`<optgroup label="Sin cuenta todavía">${donantes.map((x) => html`<option value=${SIN_CUENTA + x}>${x}</option>`)}</optgroup>`}
        </select><//>
      ${f.quien === OTRA && html`<${Campo} id="ent-donante" etiqueta="Nombre de la persona" ayuda="Si ya aparece en la lista, elígelo de ahí para no repetirlo.">
        <input id="ent-donante" maxlength="120" list="ent-donantes" autocomplete="off" value=${f.donante} onInput=${set('donante')} />
        <datalist id="ent-donantes">${donantes.map((x) => html`<option value=${x} />`)}</datalist><//>`}
      <div class="fila-campos">
        <${Campo} id="ent-tipo" etiqueta="Tipo" ancho="1 1 9rem">
          <select id="ent-tipo" value=${f.tipo} onChange=${set('tipo')}>${Object.entries(TIPOS).map(([v, x]) => html`<option value=${v}>${x}</option>`)}</select><//>
        <${Campo} id="ent-monto" etiqueta="Cantidad (USD)" ancho="1 1 8rem">
          <input id="ent-monto" required inputmode="decimal" type="number" min="0.01" step="0.01" value=${f.monto} onInput=${set('monto')} /><//>
        <${Campo} id="ent-fecha" etiqueta="Fecha" ancho="1 1 9rem"><input id="ent-fecha" type="date" required value=${f.fecha} onInput=${set('fecha')} /><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="ent-metodo" etiqueta="Método de pago" ancho="1 1 10rem">
          <select id="ent-metodo" required value=${f.metodo_id} onChange=${set('metodo_id')}>
            ${metodos.map((x) => html`<option value=${x.id}>${x.nombre} → ${nombrePor(cat.datos.cuentas, x.cuenta_id)}</option>`)}</select><//>
        ${nuevoMetodo === null
          ? html`<button class="boton boton--borde-oscuro mini alinear-abajo" type="button" onClick=${() => setNuevoMetodo('')}>Otro método…</button>`
          : html`<${Campo} id="ent-nuevo-metodo" etiqueta="Nuevo método" ancho="1 1 9rem">
              <input id="ent-nuevo-metodo" maxlength="40" placeholder="Ej.: Cash App" value=${nuevoMetodo} onInput=${(e) => setNuevoMetodo(e.target.value)} /><//>
            <button class="boton boton--borde-oscuro mini alinear-abajo" type="button" onClick=${agregarMetodo}>Agregar</button>`}
      </div>
      <${Campo} id="ent-ref" etiqueta="Referencia (opcional)" ayuda="Número de cheque o de confirmación de Zelle.">
        <input id="ent-ref" maxlength="120" value=${f.referencia} onInput=${set('referencia')} /><//>
      <${Campo} id="ent-notas" etiqueta="Notas (opcional)"><textarea id="ent-notas" rows="2" maxlength="1000" value=${f.notas} onInput=${set('notas')}></textarea><//>
      </fieldset>
      <div class="acciones-form">
        ${!soloVer && html`<button class="boton boton--principal" type="submit">${nueva ? 'Registrar' : 'Guardar'}</button>`}
        ${!soloVer && nueva && html`<button class="boton boton--borde-oscuro" type="button" onClick=${() => guardar(true)}>Registrar y anotar otra</button>`}
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>${soloVer ? 'Cerrar' : 'Cancelar'}</button>
        ${!nueva && p.gestionaTesoreria && html`<button class="boton boton--peligro" type="button" onClick=${borrar}>Borrar</button>`}
      </div>
    </form>
    ${!nueva && html`<${Cambios} d=${d} filaId=${entrada.id} />`}
  <//>`;
}
