// Datos base del panel (personas, cargos, ministerios, áreas, integrantes, habilidades)
// y cálculo de lo que cada persona puede ver. Los permisos reales los aplica RLS.
import { sb } from '../conexion.js';

export async function cargarBase(miId) {
  const r = await Promise.all([
    sb.from('personas').select('*').eq('id', miId).single(),
    sb.from('cargos_generales').select('persona_id,cargo'),
    sb.from('ministerios').select('id,clave,nombre,descripcion,orden').order('orden'),
    sb.from('areas').select('id,ministerio_id,nombre,descripcion').order('nombre'),
    sb.from('integrantes').select('id,persona_id,ministerio_id,area_id,rol'),
    sb.from('personas').select('id,nombre,correo,telefono,estado,creado_en').order('nombre'),
    sb.from('habilidades').select('id,nombre,ministerio_id').order('nombre'),
    sb.from('persona_habilidades').select('persona_id,habilidad_id,confirmada'),
    sb.from('directorio').select('id,nombre,foto_url'),
  ]);
  if (r[0].error) throw r[0].error;
  const [yo, cargos, ministerios, areas, integrantes, completas, habilidades, personaHab, directorio] = r.map((x) => x.data || []);
  // Une el directorio (nombres de todos) con los datos completos que la persona puede ver.
  const porId = new Map(directorio.map((x) => [x.id, { ...x, estado: 'aprobado' }]));
  completas.forEach((x) => porId.set(x.id, { ...porId.get(x.id), ...x }));
  if (!porId.has(yo.id)) porId.set(yo.id, yo);
  const personas = [...porId.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return {
    yo,
    cargos,
    ministerios,
    areas,
    integrantes,
    personas,
    habilidades,
    personaHab,
  };
}

export function calcularPermisos(d) {
  const mios = d.cargos.filter((c) => c.persona_id === d.yo.id).map((c) => c.cargo);
  const misInt = d.integrantes.filter((i) => i.persona_id === d.yo.id);
  const admin = mios.includes('admin');
  const pastora = mios.includes('pastora');
  const pastor = pastora || mios.includes('pastor');
  const lideraMinisterio = (m) => misInt.some((i) => i.ministerio_id === m && !i.area_id && i.rol === 'lider');
  const lideraArea = (a) => misInt.some((i) => i.area_id === a && i.rol === 'lider');
  const gestiona = (m) => admin || misInt.some((i) => i.ministerio_id === m && i.rol === 'lider');
  const pertenece = (m) => misInt.some((i) => i.ministerio_id === m);
  const clave = (c) => d.ministerios.find((m) => m.clave === c)?.id;
  const perteneceClave = (c) => pertenece(clave(c));
  return {
    admin, pastor, pastora, veTodo: admin || pastor, misInt,
    lideraMinisterio, lideraArea, gestiona, pertenece, clave, perteneceClave,
    esLider: misInt.some((i) => i.rol === 'lider'),
    veCanciones: admin || pastor || ['alabanza', 'audiovisuales', 'danza'].some(perteneceClave),
    editaCanciones: admin || ['alabanza', 'audiovisuales'].some(perteneceClave),
    eligeCanciones: (actividad) => gestiona(actividad.ministerio_id) || gestiona(clave('alabanza')),
    editaInventario: (m) => gestiona(m) || gestiona(clave('servicio')),
    veTodoInventario: admin || pastor || perteneceClave('servicio'),
    veTesoreria: admin || pastor || perteneceClave('tesoreria'),
    editaTesoreria: admin || perteneceClave('tesoreria'),
    gestionaTesoreria: admin || lideraMinisterio(clave('tesoreria')),
  };
}

export const nombreDe = (d, id) => d.personas.find((p) => p.id === id)?.nombre || 'Persona';
export const primerNombre = (d, id) => nombreDe(d, id).split(' ')[0];

// Personas aprobadas, con sus habilidades confirmadas como texto.
export function personasConHabilidades(d) {
  return d.personas.filter((p) => p.estado === 'aprobado').map((p) => ({
    ...p,
    habilidades: d.personaHab.filter((h) => h.persona_id === p.id)
      .map((h) => ({ ...d.habilidades.find((x) => x.id === h.habilidad_id), confirmada: h.confirmada }))
      .filter((h) => h.id),
  }));
}
