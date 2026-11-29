// Piezas compartidas de Tesorería: nombres, formatos de dinero y fechas,
// catálogos (cuentas y métodos de pago), exportar a Excel e imprimir.
import { useConsulta, datosDe } from '../ui.js';
import { sb } from '../../conexion.js';
import { nombreDe } from '../datos.js';

export const TIPOS = {
  diezmo: 'Diezmo', ofrenda: 'Ofrenda', primicia: 'Primicia', pro_templo: 'Pro templo',
  mision: 'Misiones', especial: 'Ofrenda especial', otro: 'Otro',
};

export const CATEGORIAS = {
  servicios: 'Servicios (luz, agua, internet)', renta: 'Renta o hipoteca', mantenimiento: 'Mantenimiento y limpieza',
  materiales: 'Materiales y suministros', ayuda_social: 'Ayuda social', ofrenda_pastoral: 'Ofrenda pastoral',
  eventos: 'Eventos y actividades', equipo: 'Equipo', otro: 'Otro',
};

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const moneda = new Intl.NumberFormat('es-US', { style: 'currency', currency: 'USD' });
export const dinero = (n) => moneda.format(Number(n) || 0);
export const suma = (filas) => filas.reduce((s, x) => s + Number(x.monto), 0);

const dos = (n) => String(n).padStart(2, '0');
export const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; };
export const mesActual = () => hoy().slice(0, 7);
export const anioActual = () => Number(hoy().slice(0, 4));
const fechaLarga = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' });
export const fecha = (f) => fechaLarga.format(new Date(`${f}T12:00`));
export const nombreMes = (mes) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;

// Primer y último día de un mes 'AAAA-MM' o de un año.
export function rangoMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  return [`${mes}-01`, `${mes}-${dos(new Date(a, m, 0).getDate())}`];
}
export const rangoAnio = (anio) => [`${anio}-01-01`, `${anio}-12-31`];
export const aniosRecientes = () => { const a = anioActual(); return [a, a - 1, a - 2, a - 3]; };

// Cuentas (caja, banco…) y métodos de pago.
// Si no hay ajuste guardado, se avisa en los diezmos de menos de esta cantidad.
export const DIEZMO_AVISO = 100;

export function useCatalogos() {
  return useConsulta(async () => {
    const [cuentas, metodos, ajustes] = await Promise.all([
      sb.from('tesoreria_cuentas').select('*').order('orden'),
      sb.from('tesoreria_metodos').select('*').order('orden'),
      sb.from('tesoreria_ajustes').select('*').maybeSingle(),
    ]);
    return { cuentas: datosDe(cuentas), metodos: datosDe(metodos), ajustes: datosDe(ajustes) || { diezmo_aviso: DIEZMO_AVISO } };
  }, []);
}

// Saldo actual (o hasta una fecha) de cada cuenta, calculado por la base de datos.
export async function leerSaldos(hasta = null) {
  const filas = datosDe(await sb.rpc('tesoreria_saldos', hasta ? { hasta } : {}));
  return Object.fromEntries(filas.map((f) => [f.cuenta_id, Number(f.saldo)]));
}

export const nombrePor = (lista, id) => lista.find((x) => x.id === id)?.nombre || '—';
export const ANONIMO = 'Efectivo suelto (cesta, sin nombre)';
export const donanteDe = (d, e) => e.persona_id ? nombreDe(d, e.persona_id) : (e.donante || ANONIMO);
export const nombreMinisterio = (d, id) => id ? (d.ministerios.find((m) => m.id === id)?.nombre || 'Ministerio') : 'Gasto general';

// Descarga un archivo CSV que Excel abre con acentos (BOM) y sin fórmulas inyectadas.
export function descargarCSV(nombre, encabezados, filas) {
  const celda = (v) => {
    let t = v == null ? '' : String(v);
    if (/^[=+@\t\r]/.test(t)) t = `'${t}`;
    return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const texto = [encabezados, ...filas].map((f) => f.map(celda).join(',')).join('\r\n');
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob(['﻿' + texto], { type: 'text/csv;charset=utf-8' }));
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 2000);
}

// Imprime solo el elemento dado (constancias, informes).
export function imprimir(elemento) {
  document.body.classList.add('imprimiendo');
  elemento.classList.add('imprimir');
  const limpiar = () => {
    document.body.classList.remove('imprimiendo');
    elemento.classList.remove('imprimir');
    window.removeEventListener('afterprint', limpiar);
  };
  window.addEventListener('afterprint', limpiar);
  window.print();
}
