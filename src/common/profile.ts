/**
 * Datos personales que un conductor debe tener completos antes de ser aprobado.
 * El pasajero solo necesita nombre; la foto es opcional para él.
 */
export const DRIVER_PROFILE_FIELDS: [column: string, label: string][] = [
  ['avatar_key', 'foto de perfil'],
  ['first_name', 'nombre'],
  ['last_name', 'apellido'],
  ['gender', 'género (hombre o mujer)'],
  ['document_number', 'número de cédula'],
  ['birth_date', 'fecha de nacimiento'],
  ['address', 'dirección'],
  ['city', 'ciudad'],
  ['emergency_name', 'contacto de emergencia'],
  ['emergency_phone', 'teléfono de emergencia'],
];

/** Edad en años cumplidos a hoy. */
export function ageFrom(birth: string | Date | null | undefined): number | null {
  if (!birth) return null;
  const b = new Date(birth);
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

/** Lista legible de lo que falta en el perfil de un conductor (vacía = completo). */
export function missingDriverProfile(p: Record<string, any> | null | undefined): string[] {
  const missing = DRIVER_PROFILE_FIELDS.filter(([c]) => !p || p[c] == null || String(p[c]).trim() === '').map(([, l]) => l);
  const age = ageFrom(p?.birth_date);
  if (age != null && age < 18) missing.push('ser mayor de edad');
  return missing;
}
