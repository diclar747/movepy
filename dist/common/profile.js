"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DRIVER_PROFILE_FIELDS = void 0;
exports.ageFrom = ageFrom;
exports.missingDriverProfile = missingDriverProfile;
exports.DRIVER_PROFILE_FIELDS = [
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
function ageFrom(birth) {
    if (!birth)
        return null;
    const b = new Date(birth);
    if (Number.isNaN(b.getTime()))
        return null;
    const now = new Date();
    let age = now.getFullYear() - b.getFullYear();
    const m = now.getMonth() - b.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < b.getDate()))
        age--;
    return age;
}
function missingDriverProfile(p) {
    const missing = exports.DRIVER_PROFILE_FIELDS.filter(([c]) => !p || p[c] == null || String(p[c]).trim() === '').map(([, l]) => l);
    const age = ageFrom(p?.birth_date);
    if (age != null && age < 18)
        missing.push('ser mayor de edad');
    return missing;
}
//# sourceMappingURL=profile.js.map