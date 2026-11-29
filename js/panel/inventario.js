// Inventario: cada ministerio ve y lleva el suyo; administración, pastores y Servicio ven el de toda la iglesia.
// Artículos con su valor (patrimonio), movimientos con motivo, resumen como el Excel y escáner de códigos.
import { html, useState, useEffect, useRef, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Subpestanas } from './ui.js';
import { sb } from '../conexion.js';
import { Articulos } from './inventario/articulos.js';
import { FormArticulo } from './inventario/form.js';
import { FormMovimiento, HistorialArticulo, Movimientos } from './inventario/movimientos.js';
import { Resumen } from './inventario/resumen.js';

export function Inventario({ d, p, m, general = false }) {
  const [filtroM, setFiltroM] = useState(general ? '' : m.id);
  const [vista, setVista] = useState('articulos');
  const [editar, setEditar] = useState(null);
  const [mover, setMover] = useState(null);
  const [historial, setHistorial] = useState(null);
  const [lector, setLector] = useState(null);
  const c = useConsulta(async () => {
    let q = sb.from('inventario').select('*').order('codigo');
    if (filtroM) q = q.eq('ministerio_id', filtroM);
    return datosDe(await q);
  }, [filtroM]);

  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const items = c.datos;
  const puedeCrear = filtroM ? p.editaInventario(filtroM) : d.ministerios.some((x) => p.editaInventario(x.id));
  const listo = async () => { setEditar(null); setMover(null); await c.recargar(); };

  // Escanear desde la lista: si el código existe se abre su ficha; si no, se registra nuevo con ese código.
  const escanearLista = () => setLector(() => (codigo) => {
    const hallado = items.find((i) => i.codigo === codigo);
    if (hallado) setEditar(hallado);
    else if (puedeCrear) setEditar({ codigo, ministerio_id: filtroM || m?.id });
  });

  return html`<div>
    <div class="barra-herramientas">
      <h2 class="titulo-en-linea">${general ? 'Inventario de toda la iglesia' : `Inventario de ${m.nombre}`}</h2>
      ${general && html`<select aria-label="Ministerio" value=${filtroM} onChange=${(e) => setFiltroM(e.target.value)}>
        <option value="">Todos los ministerios</option>${d.ministerios.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select>`}
    </div>
    <${Subpestanas} actual=${vista} cambiar=${setVista} pestanas=${[
      { id: 'articulos', texto: 'Artículos', contador: items.length },
      { id: 'resumen', texto: 'Resumen y patrimonio' },
      { id: 'movimientos', texto: 'Movimientos' },
    ]} />
    ${vista === 'articulos' && html`<${Articulos} d=${d} p=${p} items=${items} general=${general && !filtroM} puedeCrear=${puedeCrear}
      abrir=${(i) => setEditar(i.id ? i : { ministerio_id: filtroM || m?.id })} mover=${setMover} historial=${setHistorial} escanear=${escanearLista} />`}
    ${vista === 'resumen' && html`<${Resumen} d=${d} items=${items} general=${general && !filtroM} />`}
    ${vista === 'movimientos' && html`<${Movimientos} d=${d} items=${items} ministerio=${filtroM} />`}
    ${editar && html`<${FormArticulo} d=${d} p=${p} items=${items} item=${editar} cerrar=${() => setEditar(null)} guardado=${listo}
      escanear=${(alLeer) => setLector(() => alLeer)} />`}
    ${mover && html`<${FormMovimiento} item=${mover} cerrar=${() => setMover(null)} guardado=${listo} />`}
    ${historial && html`<${HistorialArticulo} d=${d} item=${historial} cerrar=${() => setHistorial(null)} />`}
    ${lector && html`<${Escaner} cerrar=${() => setLector(null)} alLeer=${(codigo) => { const f = lector; setLector(null); f(codigo); }} />`}
  </div>`;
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
