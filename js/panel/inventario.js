// Inventario por ministerio, con código escaneado por la cámara o escrito a mano.
// Servicio y los pastores ven el inventario de toda la iglesia.
import { html, useState, useEffect, useRef, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, fmt, confirmar } from './ui.js';
import { sb } from '../conexion.js';
import { nombreDe } from './datos.js';

const ESTADOS = { bueno: 'Bueno', regular: 'Regular', danado: 'Dañado', perdido: 'Perdido' };

export function Inventario({ d, p, m, general = false }) {
  const [filtroM, setFiltroM] = useState(general ? '' : m.id);
  const c = useConsulta(async () => {
    let q = sb.from('inventario').select('*').order('nombre');
    if (filtroM) q = q.eq('ministerio_id', filtroM);
    return datosDe(await q);
  }, [filtroM]);
  const [buscar, setBuscar] = useState('');
  const [editar, setEditar] = useState(null);
  const [escaneando, setEscaneando] = useState(false);
  const [historial, setHistorial] = useState(null);

  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const puedeCrear = filtroM ? p.editaInventario(filtroM) : p.editaInventario(p.clave('servicio'));
  const t = buscar.trim().toLowerCase();
  const items = c.datos.filter((i) => !t || i.codigo.toLowerCase().includes(t) || i.nombre.toLowerCase().includes(t) || (i.ubicacion || '').toLowerCase().includes(t));
  const total = c.datos.reduce((s, i) => s + i.cantidad, 0);

  const alEscanear = (codigo) => {
    setEscaneando(false);
    const hallado = c.datos.find((i) => i.codigo === codigo);
    if (hallado) setEditar(hallado);
    else if (puedeCrear) setEditar({ codigo, ministerio_id: filtroM || m?.id });
    else { setBuscar(codigo); }
  };
  const ajustar = (i, delta) => ejecutar(() => sb.from('inventario').update({ cantidad: Math.max(0, i.cantidad + delta) }).eq('id', i.id), null, c.recargar);

  return html`<div class="bloque">
    <h2>${general ? 'Inventario de toda la iglesia' : 'Inventario'} <span class="contador">${c.datos.length}</span></h2>
    <p class="fila__detalle">${total} unidades en total${general ? '' : ` en ${m.nombre}`}.</p>
    <div class="barra-herramientas">
      <input class="buscador" type="search" placeholder="Buscar por código, nombre o ubicación" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar en el inventario" />
      <button class="boton boton--principal mini" onClick=${() => setEscaneando(true)}>Escanear código</button>
      ${puedeCrear && html`<button class="boton boton--borde-oscuro mini" onClick=${() => setEditar({ ministerio_id: filtroM || m?.id })}>Agregar a mano</button>`}
      ${general && html`<select aria-label="Filtrar por ministerio" value=${filtroM} onChange=${(e) => setFiltroM(e.target.value)}>
        <option value="">Todos los ministerios</option>${d.ministerios.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select>`}
    </div>
    ${items.length === 0 && html`<p class="vacio">${c.datos.length ? 'Nada coincide con la búsqueda.' : 'Todavía no hay equipos registrados. Escanea el código de un equipo o agrégalo a mano.'}</p>`}
    <div class="tabla-envoltura"><table class="tabla">
      ${items.length > 0 && html`<thead><tr><th>Código</th><th>Nombre</th>${general && html`<th>Ministerio</th>`}<th>Cantidad</th><th>Estado</th><th>Ubicación</th><th><span class="solo-lectores">Acciones</span></th></tr></thead>`}
      <tbody>${items.map((i) => {
        const edita = p.editaInventario(i.ministerio_id);
        return html`<tr key=${i.id}>
          <td><code>${i.codigo}</code></td>
          <td><button class="enlace" onClick=${() => setEditar(i)}>${i.nombre}</button></td>
          ${general && html`<td>${d.ministerios.find((x) => x.id === i.ministerio_id)?.nombre}</td>`}
          <td class="cantidad">${edita && html`<button class="quitar-x" aria-label="Restar uno" onClick=${() => ajustar(i, -1)} disabled=${i.cantidad === 0}>−</button>`}
            <b>${i.cantidad}</b>${edita && html`<button class="quitar-x" aria-label="Sumar uno" onClick=${() => ajustar(i, 1)}>+</button>`}</td>
          <td><span class=${`chip ${i.estado === 'bueno' ? '' : 'chip--pendiente'}`}>${ESTADOS[i.estado]}</span></td>
          <td>${i.ubicacion || '—'}</td>
          <td><button class="boton boton--borde-oscuro mini" onClick=${() => setHistorial(i)}>Historial</button></td>
        </tr>`;
      })}</tbody>
    </table></div>
    ${escaneando && html`<${Escaner} cerrar=${() => setEscaneando(false)} alLeer=${alEscanear} />`}
    ${editar && html`<${FormItem} d=${d} p=${p} item=${editar} cerrar=${() => setEditar(null)} guardado=${async () => { setEditar(null); await c.recargar(); }} />`}
    ${historial && html`<${Historial} d=${d} item=${historial} cerrar=${() => setHistorial(null)} />`}
  </div>`;
}

function FormItem({ d, p, item, cerrar, guardado }) {
  const nuevo = !item.id;
  const ministeriosPermitidos = d.ministerios.filter((x) => p.editaInventario(x.id));
  const [f, setF] = useState({
    codigo: item.codigo || '', nombre: item.nombre || '', cantidad: item.cantidad ?? 1, estado: item.estado || 'bueno',
    ubicacion: item.ubicacion || '', notas: item.notas || '', ministerio_id: item.ministerio_id || ministeriosPermitidos[0]?.id || '',
  });
  const [escaneando, setEscaneando] = useState(false);
  const soloVer = !p.editaInventario(item.ministerio_id || f.ministerio_id);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const guardar = async (e) => {
    e.preventDefault();
    const fila = { ...f, codigo: f.codigo.trim(), nombre: f.nombre.trim(), cantidad: Number(f.cantidad) || 0,
      ubicacion: f.ubicacion.trim() || null, notas: f.notas.trim() || null };
    const ok = await ejecutar(() => nuevo ? sb.from('inventario').insert(fila) : sb.from('inventario').update(fila).eq('id', item.id),
      nuevo ? 'Equipo registrado.' : 'Cambios guardados.');
    if (ok) guardado();
  };
  const borrar = async () => {
    if (!await confirmar(`¿Dar de baja «${item.nombre}» (${item.codigo})? Quedará anotado en el historial.`)) return;
    const ok = await ejecutar(() => sb.from('inventario').delete().eq('id', item.id), 'Equipo dado de baja.');
    if (ok) guardado();
  };

  return html`<${Modal} titulo=${nuevo ? 'Registrar equipo' : item.nombre} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <fieldset disabled=${soloVer} class="sin-borde">
      <div class="fila-campos">
        <${Campo} id="inv-codigo" etiqueta="Código de barras o ID" ancho="1 1 12rem">
          <input id="inv-codigo" required maxlength="80" value=${f.codigo} onInput=${set('codigo')} autocomplete="off" /><//>
        <button class="boton boton--borde-oscuro mini alinear-abajo" type="button" onClick=${() => setEscaneando(true)}>Escanear</button>
      </div>
      <${Campo} id="inv-nombre" etiqueta="Nombre"><input id="inv-nombre" required maxlength="120" placeholder="Ej.: Micrófono Shure SM58" value=${f.nombre} onInput=${set('nombre')} /><//>
      <div class="fila-campos">
        <${Campo} id="inv-cant" etiqueta="Cantidad" ancho="0 1 7rem"><input id="inv-cant" type="number" min="0" required value=${f.cantidad} onInput=${set('cantidad')} /><//>
        <${Campo} id="inv-estado" etiqueta="Estado" ancho="0 1 9rem">
          <select id="inv-estado" value=${f.estado} onChange=${set('estado')}>${Object.entries(ESTADOS).map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select><//>
        <${Campo} id="inv-ubic" etiqueta="Ubicación"><input id="inv-ubic" maxlength="120" placeholder="Ej.: Cabina de audio" value=${f.ubicacion} onInput=${set('ubicacion')} /><//>
      </div>
      ${ministeriosPermitidos.length > 1 && html`<${Campo} id="inv-min" etiqueta="Ministerio dueño">
        <select id="inv-min" value=${f.ministerio_id} onChange=${set('ministerio_id')}>${ministeriosPermitidos.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select><//>`}
      <${Campo} id="inv-notas" etiqueta="Notas"><textarea id="inv-notas" rows="3" maxlength="1000" value=${f.notas} onInput=${set('notas')}></textarea><//>
      </fieldset>
      ${!nuevo && html`<p class="ayuda">Última actualización: ${fmt.fechaHora.format(new Date(item.actualizado_en))}</p>`}
      <div class="acciones-form">
        ${!soloVer && html`<button class="boton boton--principal" type="submit">${nuevo ? 'Registrar' : 'Guardar'}</button>`}
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>${soloVer ? 'Cerrar' : 'Cancelar'}</button>
        ${!nuevo && !soloVer && html`<button class="boton boton--peligro" type="button" onClick=${borrar}>Dar de baja</button>`}
      </div>
    </form>
    ${escaneando && html`<${Escaner} cerrar=${() => setEscaneando(false)} alLeer=${(codigo) => { setF({ ...f, codigo }); setEscaneando(false); }} />`}
  <//>`;
}

function Historial({ d, item, cerrar }) {
  const c = useConsulta(async () => datosDe(await sb.from('movimientos_inventario').select('*').eq('item_id', item.id).order('fecha', { ascending: false }).limit(50)), [item.id]);
  const texto = (mv) => ({
    alta: `Registrado con ${mv.despues}`,
    cantidad: `Cantidad ${mv.antes} → ${mv.despues}`,
    edicion: 'Datos editados',
    baja: 'Dado de baja',
  }[mv.accion] || mv.accion);
  return html`<${Modal} titulo=${`Historial · ${item.nombre}`} cerrar=${cerrar}>
    ${c.error && html`<${ErrorCarga} error=${c.error} />`}
    ${!c.datos ? html`<${Cargando} />` : c.datos.length === 0 ? html`<p class="vacio">Sin movimientos.</p>` : html`<ul class="filas">
      ${c.datos.map((mv) => html`<li class="fila" key=${mv.id}><span class="fila__datos"><span class="fila__nombre">${texto(mv)}</span>
        <span class="fila__detalle">${fmt.fechaHora.format(new Date(mv.fecha))}${mv.persona_id ? ` · ${nombreDe(d, mv.persona_id)}` : ''}</span></span></li>`)}
    </ul>`}
  <//>`;
}

// ---------- Escáner con la cámara ----------
// Usa el lector del navegador si existe (Chrome/Android); si no, el lector incluido (iPhone/Safari).
async function crearLector() {
  if ('BarcodeDetector' in window) {
    try {
      const formatos = await window.BarcodeDetector.getSupportedFormats();
      if (formatos.length) return new window.BarcodeDetector({ formats: formatos });
    } catch { /* usar el incluido */ }
  }
  const mod = await import('../../vendor/barcode-detector.js');
  mod.setZXingModuleOverrides({
    locateFile: (ruta, prefijo) => ruta.endsWith('.wasm') ? new URL('../../vendor/zxing_reader.wasm', import.meta.url).href : prefijo + ruta,
  });
  return new mod.BarcodeDetector();
}

export function Escaner({ cerrar, alLeer }) {
  const video = useRef();
  const [estado, setEstado] = useState('Abriendo la cámara…');
  const [manual, setManual] = useState('');
  useEffect(() => {
    let flujo, activo = true, temporizador;
    (async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (!activo) return flujo.getTracks().forEach((t) => t.stop());
        video.current.srcObject = flujo;
        await video.current.play();
        setEstado('Apunta la cámara al código de barras.');
        const lector = await crearLector();
        const buscar = async () => {
          if (!activo) return;
          try {
            const r = await lector.detect(video.current);
            if (r.length && r[0].rawValue) {
              navigator.vibrate?.(80);
              return alLeer(r[0].rawValue.trim());
            }
          } catch { /* cuadro no listo todavía */ }
          temporizador = setTimeout(buscar, 250);
        };
        buscar();
      } catch (e) {
        setEstado(e.name === 'NotAllowedError'
          ? 'No hay permiso para usar la cámara. Actívalo en el navegador o escribe el código abajo.'
          : 'No se pudo abrir la cámara. Escribe el código abajo.');
      }
    })();
    return () => { activo = false; clearTimeout(temporizador); flujo?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return html`<${Modal} titulo="Escanear código" cerrar=${cerrar}>
    <div class="escaner"><video ref=${video} playsinline muted></video><div class="escaner__guia" aria-hidden="true"></div></div>
    <p class="ayuda" role="status">${estado}</p>
    <form class="agregar" onSubmit=${(e) => { e.preventDefault(); if (manual.trim()) alLeer(manual.trim()); }}>
      <div class="campo"><label for="esc-manual">O escribe el código</label>
        <input id="esc-manual" value=${manual} maxlength="80" inputmode="text" autocomplete="off" onInput=${(e) => setManual(e.target.value)} /></div>
      <button class="boton boton--principal mini" type="submit" disabled=${!manual.trim()}>Usar código</button>
    </form>
  <//>`;
}
