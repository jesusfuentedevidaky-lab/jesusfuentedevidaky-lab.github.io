// Ficha de un artículo: qué es, de quién es, dónde está, cuánto vale y sus datos de compra.
// La cantidad de un artículo ya registrado se cambia con «Mover», para que quede en el historial.
import { html, useState, ejecutar, Modal, Campo, confirmar, avisar, fmt } from '../ui.js';
import { sb } from '../../conexion.js';
import { ESTADOS, CATEGORIAS, UBICACIONES, UNIDADES, dinero, opciones } from './comun.js';

export function FormArticulo({ d, p, items, item, cerrar, guardado, escanear }) {
  const nuevo = !item.id;
  const permitidos = d.ministerios.filter((x) => p.editaInventario(x.id));
  const [f, setF] = useState({
    codigo: item.codigo || '', nombre: item.nombre || '', ministerio_id: item.ministerio_id || permitidos[0]?.id || '',
    categoria: item.categoria || '', unidad: item.unidad || 'Unidad', cantidad: item.cantidad ?? 1, minimo: item.minimo ?? 0,
    valor_unitario: item.valor_unitario ?? '', ubicacion: item.ubicacion || '', estado: item.estado || 'bueno',
    responsable: item.responsable || '', fecha_compra: item.fecha_compra || '', proveedor: item.proveedor || '',
    marca: item.marca || '', serie: item.serie || '', notas: item.notas || '',
  });
  const soloVer = !p.editaInventario(item.ministerio_id || f.ministerio_id);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const texto = (v) => String(v).trim() || null;
  const numero = (v) => Number(String(v).replace(',', '.'));

  const guardar = async (e) => {
    e.preventDefault();
    // Cada artículo lleva su valor, para saber el patrimonio de la iglesia y de cada ministerio.
    const valor = Math.round(numero(f.valor_unitario) * 100) / 100;
    if (f.valor_unitario === '' || !Number.isFinite(valor) || valor < 0) return avisar('Escribe cuánto vale cada unidad (lo que costaría reponerla).');
    let codigo = f.codigo.trim();
    if (!codigo) {
      const r = await sb.rpc('siguiente_codigo_inventario');
      if (r.error) return avisar('No se pudo crear el código. Escríbelo a mano.');
      codigo = r.data;
    }
    const fila = {
      codigo, nombre: f.nombre.trim(), ministerio_id: f.ministerio_id, categoria: texto(f.categoria), unidad: f.unidad.trim() || 'Unidad',
      minimo: Math.max(0, parseInt(f.minimo, 10) || 0), valor_unitario: valor, ubicacion: texto(f.ubicacion), estado: f.estado,
      responsable: texto(f.responsable), fecha_compra: f.fecha_compra || null, proveedor: texto(f.proveedor), marca: texto(f.marca),
      serie: texto(f.serie), notas: texto(f.notas),
      ...(nuevo ? { cantidad: Math.max(0, parseInt(f.cantidad, 10) || 0) } : {}),
    };
    const ok = await ejecutar(() => nuevo ? sb.from('inventario').insert(fila) : sb.from('inventario').update(fila).eq('id', item.id),
      nuevo ? `Artículo ${codigo} registrado.` : 'Cambios guardados.');
    if (ok) guardado();
  };
  const darDeBaja = async () => {
    if (!await confirmar(`¿Dar de baja «${item.nombre}» (${item.codigo})? Desaparece del inventario y queda anotado en el historial. Si solo está dañado o lo retiraron, mejor cambia su estado.`)) return;
    if (await ejecutar(() => sb.from('inventario').delete().eq('id', item.id), 'Artículo dado de baja.')) guardado();
  };
  const lista = (id, base, campo) => html`<datalist id=${id}>${opciones(base, items, campo).map((x) => html`<option value=${x} />`)}</datalist>`;

  return html`<${Modal} titulo=${nuevo ? 'Registrar artículo' : `${item.codigo} · ${item.nombre}`} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <fieldset disabled=${soloVer} class="sin-borde">
      <${Campo} id="art-nombre" etiqueta="Nombre del artículo">
        <input id="art-nombre" required maxlength="120" placeholder="Ej.: Micrófono Shure SM58" value=${f.nombre} onInput=${set('nombre')} /><//>
      <div class="fila-campos">
        <${Campo} id="art-codigo" etiqueta="Código" ancho="1 1 9rem" ayuda=${nuevo ? 'Déjalo vacío y se asigna solo (INV-0081…), o escanea la etiqueta.' : null}>
          <input id="art-codigo" maxlength="80" autocomplete="off" value=${f.codigo} onInput=${set('codigo')} /><//>
        <button class="boton boton--borde-oscuro mini alinear-abajo" type="button" onClick=${() => escanear((c) => setF((x) => ({ ...x, codigo: c })))}>Escanear</button>
        ${permitidos.length > 1 && html`<${Campo} id="art-min" etiqueta="Ministerio dueño" ancho="1 1 10rem">
          <select id="art-min" value=${f.ministerio_id} onChange=${set('ministerio_id')}>${permitidos.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select><//>`}
      </div>
      <div class="fila-campos">
        <${Campo} id="art-cat" etiqueta="Categoría" ancho="1 1 9rem"><input id="art-cat" list="art-cats" maxlength="60" value=${f.categoria} onInput=${set('categoria')} />${lista('art-cats', CATEGORIAS, 'categoria')}<//>
        <${Campo} id="art-ubic" etiqueta="¿Dónde está?" ancho="1 1 9rem"><input id="art-ubic" list="art-ubics" maxlength="120" value=${f.ubicacion} onInput=${set('ubicacion')} />${lista('art-ubics', UBICACIONES, 'ubicacion')}<//>
        <${Campo} id="art-estado" etiqueta="Estado" ancho="1 1 8rem">
          <select id="art-estado" value=${f.estado} onChange=${set('estado')}>${Object.entries(ESTADOS).map(([v, x]) => html`<option value=${v}>${x}</option>`)}</select><//>
      </div>
      <div class="fila-campos">
        ${nuevo ? html`<${Campo} id="art-cant" etiqueta="Cantidad" ancho="1 1 6rem"><input id="art-cant" type="number" min="0" step="1" required value=${f.cantidad} onInput=${set('cantidad')} /><//>`
          : html`<${Campo} id="art-cant" etiqueta="Existencia" ancho="1 1 6rem" ayuda="Se cambia con «Mover»."><input id="art-cant" value=${item.cantidad} disabled /><//>`}
        <${Campo} id="art-unidad" etiqueta="Unidad" ancho="1 1 6rem"><input id="art-unidad" list="art-unidades" maxlength="30" value=${f.unidad} onInput=${set('unidad')} />${lista('art-unidades', UNIDADES, 'unidad')}<//>
        <${Campo} id="art-minimo" etiqueta="Existencia mínima" ancho="1 1 7rem" ayuda="Avisa «Reponer» al llegar aquí.">
          <input id="art-minimo" type="number" min="0" step="1" value=${f.minimo} onInput=${set('minimo')} /><//>
        <${Campo} id="art-valor" etiqueta="Valor unitario (USD)" ancho="1 1 8rem">
          <input id="art-valor" type="number" min="0" step="0.01" inputmode="decimal" required value=${f.valor_unitario} onInput=${set('valor_unitario')} /><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="art-resp" etiqueta="Responsable" ancho="1 1 10rem"><input id="art-resp" list="art-resps" maxlength="120" value=${f.responsable} onInput=${set('responsable')} />${lista('art-resps', d.personas.filter((x) => x.estado === 'aprobado').map((x) => x.nombre), 'responsable')}<//>
        <${Campo} id="art-marca" etiqueta="Marca / modelo" ancho="1 1 10rem"><input id="art-marca" maxlength="120" value=${f.marca} onInput=${set('marca')} /><//>
        <${Campo} id="art-serie" etiqueta="Número de serie" ancho="1 1 10rem"><input id="art-serie" maxlength="120" value=${f.serie} onInput=${set('serie')} /><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="art-fecha" etiqueta="Fecha de compra" ancho="1 1 9rem"><input id="art-fecha" type="date" value=${f.fecha_compra} onInput=${set('fecha_compra')} /><//>
        <${Campo} id="art-prov" etiqueta="Proveedor o donante" ancho="2 1 12rem"><input id="art-prov" maxlength="120" value=${f.proveedor} onInput=${set('proveedor')} /><//>
      </div>
      <${Campo} id="art-notas" etiqueta="Notas"><textarea id="art-notas" rows="2" maxlength="1000" value=${f.notas} onInput=${set('notas')}></textarea><//>
      </fieldset>
      ${!nuevo && html`<p class="ayuda">Valor total: <b>${dinero(item.cantidad * Number(item.valor_unitario || 0))}</b> · Última actualización: ${fmt.fechaHora.format(new Date(item.actualizado_en))}</p>`}
      <div class="acciones-form">
        ${!soloVer && html`<button class="boton boton--principal" type="submit">${nuevo ? 'Registrar' : 'Guardar'}</button>`}
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>${soloVer ? 'Cerrar' : 'Cancelar'}</button>
        ${!nuevo && !soloVer && html`<button class="boton boton--peligro" type="button" onClick=${darDeBaja}>Dar de baja</button>`}
      </div>
    </form>
  <//>`;
}
