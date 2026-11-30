# 01 — Alcance funcional

## Aplicación pasajero (PWA)
- Registro/inicio de sesión por teléfono y OTP.
- Permisos de ubicación con explicación y alternativa de ingreso manual.
- Origen, destino, ruta, distancia estimada y precio total antes de confirmar.
- Comparación de conductores disponibles: categoría, vehículo, fotos, tarifa, ETA, calificación y atributos.
- Selección de método de pago, confirmación y seguimiento del viaje.
- Compartir viaje mediante enlace temporal; contacto de confianza y botón SOS.
- Historial, recibos, calificaciones, soporte y gestión de privacidad.

## Aplicación conductor (PWA inicial)
- Registro, identidad y carga de documentos personales y del vehículo.
- Alta de uno o más vehículos; moto y auto inicialmente.
- Fotos, marca/modelo/año, matrícula, capacidad, características y vencimientos.
- Tarifa por km y disponibilidad online/offline.
- Recepción de ofertas con recogida, destino, importe y tiempo de respuesta.
- Aceptar/rechazar; navegar; marcar llegada, inicio y finalización.
- Historial, ganancias, liquidaciones, calificación y soporte.

## Panel Super Admin
- Usuarios, conductores, vehículos y revisión de documentos.
- Viajes, solicitudes, pagos, reembolsos, comisión y liquidaciones.
- Ciudades, zonas, categorías, límites de tarifa y reglas de cancelación.
- Promociones, notificaciones, reclamos, incidentes, reportes y auditoría.
- Roles y permisos; toda acción sensible debe dejar registro.

## Reglas esenciales
1. Una cuenta puede actuar como pasajero y conductor con roles separados.
2. Solo conductores y vehículos aprobados pueden recibir solicitudes.
3. Un conductor/vehículo no puede aceptar dos viajes simultáneos.
4. El precio cotizado queda congelado al confirmar. Si cambia destino o se agrega parada, presentar nueva cotización y pedir aceptación.
5. Un rechazo o expiración no debe generar doble cobro; aplicar reembolso o nueva búsqueda conforme a política.
6. Solo se permite calificar un viaje completado.
7. GPS visible solo para las partes autorizadas y durante el período operativo necesario.
8. SOS y soporte deben tener procedimientos operativos reales, no solo botones visuales.
