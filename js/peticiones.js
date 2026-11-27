// Envío de peticiones (oración, visita, voluntario) a la tabla `peticiones`.
// Los visitantes no tienen cuenta: la base de datos solo les permite insertar, nunca leer.
import { sb, mensajeError } from './conexion.js';

export async function enviarPeticion({ tipo, nombre, contacto, mensaje, privada = true, ministerioId = null }) {
  const { error } = await sb.from('peticiones').insert({
    tipo,
    nombre: nombre?.trim() || null,
    contacto: contacto?.trim() || null,
    mensaje: mensaje.trim().slice(0, 2000),
    privada: Boolean(privada),
    ministerio_id: ministerioId,
  });
  if (error) throw new Error(mensajeError(error));
}

export const enviarPeticionOracion = ({ nombre, contacto, peticion, privada }) =>
  enviarPeticion({ tipo: 'oracion', nombre, contacto, mensaje: peticion, privada });
