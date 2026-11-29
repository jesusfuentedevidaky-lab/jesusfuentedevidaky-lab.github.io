// Piezas comunes del inventario: catálogos (los mismos del Excel de la iglesia), totales y exportar.
import { dinero, descargarCSV } from '../tesoreria/comun.js';

export { dinero };
export const ESTADOS = { bueno: 'Bueno', regular: 'Regular', danado: 'Dañado', en_reparacion: 'En reparación', perdido: 'Perdido', retirado: 'Retirado' };
export const CATEGORIAS = ['Audio', 'Video', 'Cableado', 'Instrumentos', 'Iluminación', 'Mobiliario', 'Oficina', 'Limpieza', 'Cocina',
  'Tecnología', 'Decoración', 'Literatura', 'Seguridad', 'Otros'];
export const UBICACIONES = ['Almacén', 'Cabina', 'Plataforma', 'Oficina', 'Salón principal', 'Cocina', 'Aula', 'Templo'];
export const UNIDADES = ['Unidad', 'Caja', 'Paquete', 'Juego', 'Par', 'Metro', 'Litro', 'Kilogramo', 'Rollo', 'Bolsa'];
export const MOVIMIENTOS = {
  entrada: 'Entrada', salida: 'Salida', ajuste: 'Ajuste por conteo', alta: 'Alta', baja: 'Baja',
  cantidad: 'Cambio de cantidad', edicion: 'Datos editados',
};

export const valorDe = (i) => i.cantidad * Number(i.valor_unitario || 0);
// Igual que la columna «Alerta» del Excel: existencia actual ≤ existencia mínima → reponer.
export const pideReponer = (i) => i.cantidad <= i.minimo;
export const nombreMinisterio = (d, id) => d.ministerios.find((x) => x.id === id)?.nombre || '—';

export function totales(items) {
  return {
    articulos: items.length,
    existencias: items.reduce((s, i) => s + i.cantidad, 0),
    valor: items.reduce((s, i) => s + valorDe(i), 0),
    alertas: items.filter(pideReponer).length,
  };
}

// Agrupa por una clave (ministerio, categoría, ubicación…) con los mismos totales, de mayor a menor valor.
export function agrupar(items, clave) {
  const grupos = new Map();
  for (const i of items) {
    const k = clave(i) || 'Sin indicar';
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(i);
  }
  return [...grupos].map(([nombre, lista]) => ({ nombre, ...totales(lista) })).sort((a, b) => b.valor - a.valor || b.articulos - a.articulos);
}

// Opciones para sugerir al escribir: las de siempre más las que ya se usan.
export const opciones = (base, items, campo) => [...new Set([...base, ...items.map((i) => i[campo]).filter(Boolean)])].sort((a, b) => a.localeCompare(b));

export function exportar(d, items, archivo) {
  descargarCSV(archivo,
    ['Código', 'Artículo', 'Ministerio', 'Categoría', 'Unidad', 'Existencia', 'Mínimo', 'Alerta', 'Valor unitario', 'Valor total',
      'Ubicación', 'Estado', 'Responsable', 'Fecha de compra', 'Proveedor / donante', 'Marca / modelo', 'Número de serie', 'Notas'],
    items.map((i) => [i.codigo, i.nombre, nombreMinisterio(d, i.ministerio_id), i.categoria, i.unidad, i.cantidad, i.minimo,
      pideReponer(i) ? 'REPONER' : 'OK', Number(i.valor_unitario).toFixed(2), valorDe(i).toFixed(2), i.ubicacion, ESTADOS[i.estado],
      i.responsable, i.fecha_compra, i.proveedor, i.marca, i.serie, i.notas]));
}
