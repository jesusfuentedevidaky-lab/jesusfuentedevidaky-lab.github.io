// Datos públicos de conexión a Supabase.
// La clave "publishable" está hecha para ir en el navegador: la seguridad
// la ponen las reglas RLS de la base de datos (supabase/migraciones).
// NUNCA poner aquí la clave secreta (sb_secret_… / service_role).

export const SUPABASE_URL = 'https://aowqdjcvslenrlccmksg.supabase.co';
export const SUPABASE_CLAVE_PUBLICA = 'sb_publishable_si10Cu9g7vJNfAuv-4mw5g_-uC9iWZw';

// Enlace para dar en línea (por ejemplo, un «Payment Link» de Stripe). Vacío = «Muy pronto».
export const ENLACE_OFRENDAS = '';

// Entrar con Google: ponlo en true cuando Google esté activado en Supabase (Authentication → Sign In / Providers).
export const ENTRAR_CON_GOOGLE = true;

// Clave pública VAPID para las notificaciones push (es pública a propósito; la privada vive solo en la Edge Function).
export const VAPID_PUBLICA = 'BDMITdqpEgmZFtYOZRac2IR_xFHojBHtxHdoF-iB0UBFuEAnzH_T_hdN1aVKfMtBpZ7Xd2WRErNIndivprszoZc';
