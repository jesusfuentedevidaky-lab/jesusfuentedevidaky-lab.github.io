// Envío de peticiones (oración, visita, voluntario) a la tabla `peticiones`.
import { sb, mensajeError } from './conexion.js';

export async function enviarPeticionOracion({ nombre, contacto, peticion, privada }) {
  const { error } = await sb.from('peticiones').insert({
    tipo: 'oracion',
    nombre: nombre?.trim() || null,
    contacto: contacto?.trim() || null,
    mensaje: peticion.trim(),
    privada: Boolean(privada),
  });
  if (error) throw new Error(mensajeError(error));
}
