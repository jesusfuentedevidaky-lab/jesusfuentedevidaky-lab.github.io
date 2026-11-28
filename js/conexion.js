// Cliente único de Supabase para todas las páginas.
// Requiere cargar antes <script src="vendor/supabase.js"></script>.
import { SUPABASE_URL, SUPABASE_CLAVE_PUBLICA } from './config.js';

// Nadie puede meter esta página dentro de otra (evita engaños de «clickjacking»).
if (window.top !== window.self) {
  try { window.top.location.replace(window.location.href); } catch { document.documentElement.hidden = true; }
}

export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_CLAVE_PUBLICA, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

// Convierte errores técnicos en mensajes claros.
export function mensajeError(error) {
  const m = (error?.message || '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'El correo o la contraseña no coinciden.';
  if (m.includes('email not confirmed')) return 'Primero confirma tu correo: revisa tu bandeja de entrada.';
  if (m.includes('user already registered')) return 'Ya existe una cuenta con ese correo. Prueba a entrar.';
  if (m.includes('password should be at least') || m.includes('weak')) return 'La contraseña es muy débil. Usa al menos 12 caracteres.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
  if (error?.code === '42501' || m.includes('row-level security')) return 'Tu cargo no permite hacer esto.';
  if (error?.code === 'PGRST205' || m.includes('schema cache')) return 'Esta herramienta todavía no está activada en la base de datos.';
  if (error?.code === '23505' || m.includes('duplicate key')) return 'Eso ya existe: revisa que no esté repetido.';
  if (error?.code === '23514' || m.includes('violates check constraint')) return 'Algún dato no es válido o es demasiado largo. Revísalo.';
  if (error?.code === '23503') return 'No se puede, porque está unido a otros datos.';
  return error?.message || 'Algo salió mal. Inténtalo de nuevo.';
}
