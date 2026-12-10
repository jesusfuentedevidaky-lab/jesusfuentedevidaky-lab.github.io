// Herramientas de cada ministerio, con nombres según lo que hace cada uno.
// Cada pestaña: { id, texto, ver(p, m) → boolean, vista(props) → html }.
import { html } from './ui.js';
import { Equipo } from './equipo.js';
import { Programacion } from './programacion.js';
import { Canciones } from './canciones.js';
import { Inventario } from './inventario.js';
import { PedirCambios } from './pedidos.js';
import { Chat } from './chat.js';
import { Avisos } from './avisos.js';
import { Solicitudes } from './solicitudes.js';
import { Recursos } from './recursos.js';
import { VersiculosPredica } from './predicacion.js';
import { Seguimiento } from './seguimiento.js';
import { Asistencia } from './asistencia.js';
import { HabilidadesEquipo } from './perfil.js';
import { Caja } from './tesoreria/caja.js';
import { Entradas } from './tesoreria/entradas.js';
import { Salidas } from './tesoreria/salidas.js';
import { Informes } from './tesoreria/informes.js';
import { Constancias } from './tesoreria/constancias.js';
import { Historial } from './tesoreria/historial.js';
import { Permisos } from './permisos.js';
import { Ajustes } from './tesoreria/ajustes.js';
import { Registro, Cifras, AsistenciaCultos, RegistroDamas } from './estadistica.js';
import { TarjetaQR } from './tarjeta-qr.js';

const miembro = (p, m) => p.veTodo || p.pertenece(m.id);
// Herramientas del ministerio: las ven el admin, los pastores y el líder del ministerio; los demás,
// solo si su área tiene ese permiso en Ajustes (quien dirige el área la usa; los integrantes solo la ven).
const accede = (permiso) => (p, m) => p.veTodo || p.lideraMinisterio(m.id) || p.areaPermite(m.id, permiso);

// Piezas reutilizables.
const programacion = (texto, textos) => ({ id: 'programacion', texto, ver: accede('programacion'), vista: (x) => html`<${Programacion} ...${x} textos=${{ titulo: texto, ...textos }} />` });
const recursos = (texto, textos) => ({ id: 'recursos', texto, ver: accede('recursos'), vista: (x) => html`<${Recursos} ...${x} textos=${{ titulo: texto, ...textos }} />` });
const inventario = (texto) => ({ id: 'inventario', texto, ver: accede('inventario'), vista: (x) => html`<${Inventario} ...${x} />` });
const asistencia = (texto, textos) => ({ id: 'asistencia', texto, ver: accede('asistencia'), vista: (x) => html`<${Asistencia} ...${x} textos=${{ titulo: texto, ...textos }} />` });
const seguimiento = (texto, textos) => ({ id: 'seguimiento', texto, ver: accede('seguimiento'), vista: (x) => html`<${Seguimiento} ...${x} textos=${{ titulo: texto, ...textos }} />` });
const canciones = (texto = 'Canciones') => ({ id: 'canciones', texto, ver: (p, m) => p.veCanciones && (m.clave === 'danza' || accede('canciones')(p, m)), vista: (x) => html`<${Canciones} ...${x} />` });

const comunes = [
  { id: 'pedidos', texto: 'Pedir cambios', ver: (p, m) => p.lideraMinisterio(m.id), vista: (x) => html`<${PedirCambios} ...${x} />` },
  { id: 'equipo', texto: 'Equipo', ver: miembro, vista: (x) => html`<${Equipo} ...${x} />` },
  { id: 'habilidades', texto: 'Habilidades', ver: (p, m) => p.veTodo || p.puede(m.id, 'equipo'), vista: (x) => html`<${HabilidadesEquipo} ...${x} />` },
  { id: 'chat', texto: 'Chat', ver: miembro, vista: (x) => html`<${Chat} ...${x} />` },
  { id: 'avisos', texto: 'Avisos', ver: miembro, vista: (x) => html`<${Avisos} ...${x} />` },
  { id: 'voluntarios', texto: 'Quieren servir', ver: (p, m) => p.veTodo || p.lideraMinisterio(m.id),
    vista: (x) => html`<${Solicitudes} ...${x} tipo="voluntario" />` },
  { id: 'permisos', texto: 'Ajustes', ver: (p, m) => p.veTodo || p.lideraMinisterio(m.id),
    vista: (x) => html`<${Permisos} ...${x} ids=${pestanasDe(x.p, x.m).map((t) => t.id)} />` },
];

const ESTUDIOS = { tipos: ['estudio', 'devocional', 'bosquejo', 'documento'], nuevo: 'Nuevo estudio', vacio: 'Guarda aquí los estudios bíblicos y devocionales del grupo.' };

export const HERRAMIENTAS = {
  tesoreria: {
    lema: 'Procurando hacer las cosas honradamente, no sólo delante del Señor sino también delante de los hombres. — 2 Corintios 8:21',
    pestanas: [
      { id: 'caja', texto: 'Caja', ver: (p) => p.veTesoreria, vista: (x) => html`<${Caja} ...${x} />` },
      { id: 'entradas', texto: 'Entradas', ver: (p) => p.veTesoreria, vista: (x) => html`<${Entradas} ...${x} />` },
      { id: 'salidas', texto: 'Salidas', ver: (p) => p.veTesoreria, vista: (x) => html`<${Salidas} ...${x} />` },
      { id: 'informes', texto: 'Informes', ver: (p) => p.veTesoreria, vista: (x) => html`<${Informes} ...${x} />` },
      { id: 'constancias', texto: 'Constancias', ver: (p) => p.veTesoreria, vista: (x) => html`<${Constancias} ...${x} />` },
      { id: 'historial', texto: 'Historial', ver: (p) => p.veTesoreria, vista: (x) => html`<${Historial} ...${x} />` },
      { id: 'ajustes', texto: 'Ajustes', ver: (p) => p.veTesoreria, vista: (x) => html`<${Ajustes} ...${x} />` },
      inventario('Inventario'),
    ],
    comunes: ['equipo', 'chat', 'avisos', 'permisos', 'pedidos'],
  },
  estadistica: {
    lema: 'Pero hágase todo decentemente y con orden. — 1 Corintios 14:40',
    pestanas: [
      { id: 'registro', texto: 'Registro de miembros', ver: accede('registro'), vista: (x) => html`<${Registro} ...${x} />` },
      { id: 'asistencia', texto: 'Asistencia por culto', ver: (p, m) => accede('registro')(p, m) || accede('asistencia')(p, m), vista: (x) => html`<${AsistenciaCultos} ...${x} />` },
      { id: 'cifras', texto: 'Cifras', ver: accede('registro'), vista: (x) => html`<${Cifras} ...${x} />` },
    ],
    comunes: ['equipo', 'chat', 'avisos', 'permisos', 'pedidos'],
  },
  alabanza: {
    lema: 'Exaltad a Jehová nuestro Dios, y postraos ante el estrado de sus pies. — Salmo 99:5',
    pestanas: [
      programacion('Cultos y ensayos', { tipos: ['ensayo', 'culto', 'reunion', 'evento'], nuevo: 'Programar culto o ensayo' }),
      canciones('Canciones y listas'),
      inventario('Instrumentos y equipo'),
    ],
  },
  audiovisuales: {
    lema: 'Todo lo que hagáis, hacedlo de corazón, como para el Señor. — Colosenses 3:23',
    pestanas: [
      programacion('Turnos de servicio', { tipos: ['culto', 'evento', 'reunion', 'ensayo'], nuevo: 'Nuevo turno' }),
      { id: 'versiculos', texto: 'Versículos de la prédica', ver: (p) => p.veProyeccion, vista: (x) => html`<${VersiculosPredica} ...${x} />` },
      canciones('Letras para proyectar'),
      inventario('Equipos'),
      recursos('Guías y guiones', { tipos: ['guion', 'documento', 'otro'], nuevo: 'Nueva guía', vacio: 'Guarda aquí manuales de la consola, guiones del culto y procedimientos de transmisión.' }),
    ],
  },
  danza: {
    lema: 'Alaben su nombre con danza; con pandero y arpa a él canten. — Salmo 149:3',
    pestanas: [
      programacion('Ensayos y presentaciones', { tipos: ['ensayo', 'culto', 'evento', 'reunion'], nuevo: 'Programar ensayo' }),
      recursos('Coreografías', { tipos: ['coreografia', 'documento'], conCancion: true, nuevo: 'Nueva coreografía', etiquetaFecha: 'Fecha de presentación',
        ayudaContenido: 'Describe los pasos por partes de la canción (intro, estrofa, coro…) y quién va en cada posición.', vacio: 'Guarda aquí cada coreografía con su canción y un enlace al video de referencia.' }),
      canciones('Canciones'),
      inventario('Vestuario y utilería'),
    ],
  },
  oracion: {
    lema: 'Orad sin cesar. — 1 Tesalonicenses 5:17',
    pestanas: [
      { id: 'peticiones', texto: 'Peticiones de oración', ver: miembro, vista: (x) => html`<${Solicitudes} ...${x} tipo="oracion" />` },
      programacion('Vigilias, ayunos y turnos', { tipos: ['vigilia', 'ayuno', 'reunion', 'culto'], nuevo: 'Programar vigilia o turno' }),
      recursos('Devocionales', { tipos: ['devocional', 'estudio', 'documento'], nuevo: 'Nuevo devocional', vacio: 'Comparte aquí devocionales y guías de oración para el equipo.' }),
      inventario('Inventario'),
    ],
  },
  ninos: {
    lema: 'Dejad a los niños venir a mí, y no se lo impidáis. — Marcos 10:14',
    pestanas: [
      recursos('Lecciones', { tipos: ['leccion', 'devocional', 'documento'], nuevo: 'Nueva lección', etiquetaFecha: 'Para el domingo',
        ayudaContenido: 'Incluye el versículo para memorizar, la historia, la actividad o manualidad y los materiales.', vacio: 'Planea aquí las lecciones de cada domingo: historia bíblica, versículo, actividad y materiales.' }),
      programacion('Clases y actividades', { tipos: ['clase', 'evento', 'reunion'], nuevo: 'Programar clase' }),
      asistencia('Asistencia', { grupos: ['Cuna (0–2)', 'Párvulos (3–5)', 'Primarios (6–8)', 'Intermedios (9–12)'],
        ayuda: 'Anota cuántos niños hubo en cada salón. Por cuidado de los niños, aquí no se guardan nombres.' }),
      inventario('Materiales'),
    ],
  },
  jovenes: {
    lema: 'Ninguno tenga en poco tu juventud, sino sé ejemplo de los creyentes. — 1 Timoteo 4:12',
    pestanas: [
      programacion('Reuniones y eventos', { tipos: ['reunion', 'evento', 'salida', 'culto', 'vigilia'], nuevo: 'Programar reunión' }),
      recursos('Estudios bíblicos', ESTUDIOS),
      asistencia('Asistencia', { grupos: ['Jóvenes', 'Adolescentes'] }),
      seguimiento('Nuevos jóvenes', { nuevo: 'Agregar joven', origen: 'invitado', vacio: 'Anota aquí a cada joven nuevo para acompañarlo, orar por él y que se sienta en casa.' }),
      inventario('Inventario'),
    ],
  },
  damas: {
    lema: 'Mujer virtuosa, ¿quién la hallará? Porque su estima sobrepasa largamente a la de las piedras preciosas. — Proverbios 31:10',
    pestanas: [
      programacion('Reuniones y eventos', { tipos: ['reunion', 'evento', 'ayuno', 'culto'], nuevo: 'Programar reunión' }),
      recursos('Estudios bíblicos', ESTUDIOS),
      asistencia('Asistencia', { grupos: ['Damas'] }),
      { id: 'registro', texto: 'Registro de damas', ver: accede('registro'), vista: (x) => html`<${RegistroDamas} ...${x} />` },
      seguimiento('Acompañamiento', { nuevo: 'Agregar hermana', origen: 'invitado', vacio: 'Anota aquí a las hermanas nuevas o que necesitan visita y oración.' }),
      inventario('Inventario'),
    ],
  },
  caballeros: {
    lema: 'Velad, estad firmes en la fe; portaos varonilmente, y esforzaos. — 1 Corintios 16:13',
    pestanas: [
      programacion('Reuniones y eventos', { tipos: ['reunion', 'evento', 'ayuno', 'culto'], nuevo: 'Programar reunión' }),
      recursos('Estudios bíblicos', ESTUDIOS),
      asistencia('Asistencia', { grupos: ['Caballeros'] }),
      seguimiento('Acompañamiento', { nuevo: 'Agregar hermano', origen: 'invitado', vacio: 'Anota aquí a los hermanos nuevos o que necesitan visita y oración.' }),
      inventario('Herramientas'),
    ],
  },
  servicio: {
    lema: 'El Hijo del Hombre no vino para ser servido, sino para servir. — Marcos 10:45',
    pestanas: [
      programacion('Turnos de cocina, servicio y ujieres', { tipos: ['culto', 'evento', 'reunion'], nuevo: 'Nuevo turno' }),
      { id: 'inventario', texto: 'Inventario de la iglesia', ver: accede('inventario'), vista: (x) => html`<${Inventario} ...${x} general=${true} />` },
      { id: 'asistencia', texto: 'Conteo de asistencia', ver: accede('asistencia'), vista: () => html`<${AsistenciaCultos} soloLectura=${true} />` },
    ],
  },
  decoracion: {
    lema: 'Alabanza y magnificencia delante de él; Poder y gloria en su santuario. — Salmo 96:6',
    pestanas: [
      programacion('Turnos de trabajo', { tipos: ['trabajo', 'evento', 'culto', 'reunion'], nuevo: 'Programar trabajo' }),
      inventario('Inventario de decoración'),
    ],
  },
  evangelismo: {
    lema: 'Id por todo el mundo y predicad el evangelio a toda criatura. — Marcos 16:15',
    pestanas: [
      programacion('Salidas y campañas', { tipos: ['salida', 'evento', 'reunion', 'culto'], nuevo: 'Programar salida' }),
      seguimiento('Almas alcanzadas', { nuevo: 'Agregar persona alcanzada', origen: 'evangelismo',
        vacio: 'Cada persona que escucha el evangelio merece seguimiento. Anótala aquí para llamarla, orar por ella e invitarla.' }),
      recursos('Bosquejos y material', { tipos: ['bosquejo', 'estudio', 'documento'], nuevo: 'Nuevo bosquejo', vacio: 'Guarda aquí bosquejos de predicación, tratados y el plan de discipulado para nuevos creyentes.' }),
      inventario('Material'),
    ],
  },
  bienvenida: {
    lema: 'Recibíos los unos a los otros, como también Cristo nos recibió. — Romanos 15:7',
    pestanas: [
      { id: 'tarjeta', texto: 'Tarjeta (QR)', ver: miembro, vista: () => html`<${TarjetaQR} />` },
      { id: 'visitas', texto: 'Visitas planeadas', ver: miembro, vista: (x) => html`<${Solicitudes} ...${x} tipo="visita" seguimientoEn=${x.m.id} />` },
      seguimiento('Visitantes', { nuevo: 'Agregar visitante', origen: 'visita',
        vacio: 'Anota a cada persona que nos visita por primera vez para darle la bienvenida y acompañarla.' }),
      programacion('Turnos de recepción', { tipos: ['culto', 'evento', 'reunion'], nuevo: 'Nuevo turno' }),
      asistencia('Primeras visitas', { grupos: ['Visitantes nuevos', 'Adultos', 'Niños'] }),
      inventario('Materiales de recepción'),
    ],
  },
};

// Pestañas que ve una persona en un ministerio.
export function pestanasDe(p, m) {
  const conf = HERRAMIENTAS[m.clave] || { pestanas: [programacion('Programación', {}), recursos('Recursos', {}), inventario('Inventario')] };
  const extras = conf.comunes ? comunes.filter((t) => conf.comunes.includes(t.id)) : comunes;
  return [...conf.pestanas, ...extras].filter((t) => t.ver(p, m));
}
export const lemaDe = (m) => HERRAMIENTAS[m.clave]?.lema;
