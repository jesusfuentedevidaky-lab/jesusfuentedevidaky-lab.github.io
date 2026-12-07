// Datos base del panel (personas, cargos, ministerios, áreas, integrantes, habilidades)
// y cálculo de lo que cada persona puede ver. Los permisos reales los aplica RLS.
import { sb } from '../conexion.js';

export async function cargarBase(miId) {
  const r = await Promise.all([
    sb.from('personas').select('*').eq('id', miId).single(),
    sb.from('cargos_generales').select('persona_id,cargo'),
    sb.from('ministerios').select('id,clave,nombre,descripcion,orden').order('orden'),
    sb.from('areas').select('id,ministerio_id,nombre,descripcion,cargo').order('nombre'),
    sb.from('integrantes').select('id,persona_id,ministerio_id,area_id,rol'),
    sb.from('personas').select('id,nombre,correo,telefono,estado,creado_en,fecha_nacimiento,acerca,foto_url,direccion').order('nombre'),
    sb.from('habilidades').select('id,nombre,ministerio_id').order('nombre'),
    sb.from('persona_habilidades').select('persona_id,habilidad_id,confirmada'),
    sb.from('directorio').select('id,nombre,foto_url,rangos'),
    sb.from('canales').select('id,nombre').eq('tipo','junta').maybeSingle(),
    sb.from('area_permisos').select('area_id,permiso'),
  ]);
  if (r[0].error) throw r[0].error;
  const [yo, cargos, ministerios, areas, integrantes, completas, habilidades, personaHab, directorio, areaPermisos] = r.slice(0, 9).concat(r.slice(10)).map((x) => x.data || []);
  const junta = r[9].data || null;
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
    areaPermisos,
    junta,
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
  // Igual que la base de datos: gestiona el admin y el líder del ministerio; un líder de área
  // solo hace lo que el líder del ministerio le permitió a su área (area_permisos).
  const gestiona = (m) => admin || lideraMinisterio(m);
  const areaTiene = (a, permiso) => (d.areaPermisos || []).some((x) => x.area_id === a && x.permiso === permiso);
  const puede = (m, permiso) => gestiona(m) || misInt.some((i) => i.ministerio_id === m && i.area_id && i.rol === 'lider' && areaTiene(i.area_id, permiso));
  const pertenece = (m) => misInt.some((i) => i.ministerio_id === m);
  // ¿Alguna de mis áreas en este ministerio tiene ese permiso? (lo marca el líder del ministerio en Ajustes)
  const areaPermite = (m, permiso) => misInt.some((i) => i.ministerio_id === m && i.area_id && areaTiene(i.area_id, permiso));
  const clave = (c) => d.ministerios.find((m) => m.clave === c)?.id;
  const perteneceClave = (c) => pertenece(clave(c));
  const predicador = pastor || mios.includes('predicador');
  const veProyeccion = admin || pastor || misInt.some((i) => i.ministerio_id === clave('audiovisuales') && ((i.area_id && (d.areas.find((a) => a.id === i.area_id)?.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').startsWith('proyec')) || (!i.area_id && i.rol === 'lider')));
  return {
    junta: !!d.junta,
    admin, pastor, pastora, predicador, veProyeccion, veTodo: admin || pastor, misInt,
    lideraMinisterio, lideraArea, gestiona, pertenece, clave, perteneceClave, puede, areaTiene, areaPermite,
    esLider: admin || misInt.some((i) => i.rol === 'lider' && (!i.area_id || areaTiene(i.area_id, 'equipo'))),
    veCanciones: admin || pastor || ['alabanza', 'audiovisuales', 'danza'].some(perteneceClave),
    editaCanciones: ['alabanza', 'audiovisuales'].some((c) => puede(clave(c), 'canciones')),
    eligeCanciones: (actividad) => puede(actividad.ministerio_id, 'programacion') || puede(clave('alabanza'), 'programacion'),
    editaInventario: (m) => puede(m, 'inventario') || puede(clave('servicio'), 'inventario'),
    veTodoInventario: admin || pastor || perteneceClave('servicio'),
    veTesoreria: admin || pastor || perteneceClave('tesoreria'),
    editaTesoreria: puede(clave('tesoreria'), 'tesoreria'),
    gestionaTesoreria: admin || lideraMinisterio(clave('tesoreria')),
  };
}

// Nombre del cargo de quien dirige un área (lo pone el líder del ministerio en Ajustes); vacío = «Líder».
export const cargoDeArea = (d, areaId) => d.areas.find((a) => a.id === areaId)?.cargo || 'Líder';
export const nombreDe = (d, id) => d.personas.find((p) => p.id === id)?.nombre || 'Persona';
export const rangosDe = (d, id) => d.personas.find((x) => x.id === id)?.rangos || [];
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
