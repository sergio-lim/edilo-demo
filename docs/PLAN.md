# EDILO — Plan de construcción

Versión del 2026-12-28. Reemplaza el plan técnico anterior (noviembre de 2026). Base: la demo Next.js existente (D-01). Definición funcional en [PRODUCTO.md](PRODUCTO.md), datos en [TECNICO.md](TECNICO.md).

## 1. Punto de partida

La demo Next.js (rama `demo-railway`) ya tiene: ingreso con correo y contraseña, sesiones, límite de intentos, alta del primer dueño, 4 roles (dueño, empresa, administración, vecino), registro por QR, aprobación de vecinos, pedidos de barbacoa y salón con 5 estados, turnos fijos con índice único, empleados, avisos dentro de la app, cobros del mes calculados desde pedidos realizados, exportación a Excel y Modo demo con reinicio.

Le falta, entre otras cosas: los 11 estados y la máquina de estados, presupuestos, propuestas de cambio, vencimientos, capacidad configurable, horarios por servicio, servicios configurables, residentes en varios edificios, cargos como entidad con ciclo propio, cierres, ajustes, correo, auditoría con valor anterior y nuevo, recuperación de contraseña, planes y marca.

La construcción reutiliza lo que sirve y reemplaza lo que no coincide con esta definición. Las migraciones nuevas se agregan después de las existentes.

## 2. Etapas

Orden: acceso y permisos, empresas y edificios, servicios y horarios, solicitudes, calendarios, trabajadores, cargos, notificaciones, superadministrador y marca. Cada etapa se prueba y se corrigen los errores antes de seguir.

### Etapa 0 — Preparación
- **Alcance**: traer la demo a la rama de trabajo, ordenar carpetas según TECNICO.md 2, configurar pruebas (Vitest y Playwright) y base de prueba PostgreSQL.
- **Pruebas**: la demo arranca, las migraciones corren, las pruebas de ejemplo pasan.
- **Terminado**: entorno de desarrollo reproducible y documentado.

### Etapa 1 — Acceso y permisos
- **Alcance**: roles Residente, Administrador de edificio, Administrador de empresa y Superadministrador; sesiones; recuperación de contraseña; límite de intentos; módulo único de permisos que verifica rol, empresa y edificio; separación demo/real; auditoría base.
- **Pruebas**: ingreso correcto e incorrecto; bloqueo tras 5 intentos; recuperación con token válido, vencido y usado; cada rol recibe 403 en acciones ajenas; un usuario de una empresa no accede a datos de otra por identificador directo.
- **Terminado**: matriz de permisos de PRODUCTO.md 4.2 aplicable en el servidor, con pruebas de aislamiento iniciales en verde.

### Etapa 2 — Empresas y edificios
- **Alcance**: empresas con configuración (país, moneda, zona horaria, plazos); edificios y apartamentos; código, enlace y QR de invitación; registro de residente con membresía pendiente; aprobación por empresa o administración; residente en varios edificios; administradores de edificio asignados; desactivación en lugar de borrado.
- **Pruebas**: crear edificio y apartamentos; registrarse con invitación válida e inválida; residente pendiente no puede pedir; aprobar residente; un residente se suma a un segundo edificio con la misma cuenta; renovar invitación invalida la anterior; desactivar edificio conserva historial.
- **Terminado**: una empresa puede dejar un edificio listo para recibir residentes sin tocar código.

### Etapa 3 — Servicios y horarios
- **Alcance**: servicios (duración, intervalo, capacidad, tipo de precio, forma de cobro, aprobación); condiciones por edificio (precio, forma de cobro, aprobación, capacidad por edificio); horarios semanales por servicio y por edificio; bloqueos; cálculo de turnos disponibles.
- **Pruebas**: turnos generados según horario, duración e intervalo; día bloqueado sin turnos; anticipación mínima y horizonte; precio distinto por edificio y servicio a presupuestar; capacidad por edificio; cambios de precio y horario auditados.
- **Terminado**: el residente ve solo turnos realmente disponibles para su edificio y servicio, con el precio y la forma de cobro correctos.

### Etapa 4 — Solicitudes
- **Alcance**: máquina de estados con la tabla de PRODUCTO.md 5.3; estado inicial; reserva temporal y vencimiento; control de concurrencia; presupuestos; aprobación del edificio; confirmación, rechazo, propuesta de cambio y respuesta; cancelación dentro y fuera de plazo; en ejecución, finalizada, no realizada; solicitudes manuales por teléfono o WhatsApp; asignación (básica, se completa en la etapa 6); historial y línea de tiempo; proceso automático de vencimientos.
- **Pruebas**: cada transición válida funciona y cada transición inválida es rechazada; dos envíos simultáneos al último lugar: solo uno entra; reserva vencida libera el turno y la solicitud queda Vencida; propuesta aceptada, rechazada y vencida; presupuesto aceptado sigue a aprobación o confirmación según corresponda; precio congelado tras cambiar la tarifa; cancelación antes y después del plazo; motivo obligatorio en rechazo, cancelación y no realizada.
- **Terminado**: el flujo completo de una limpieza (solicitar, confirmar, ejecutar, finalizar) funciona, y los caminos alternativos también.

### Etapa 5 — Calendarios
- **Alcance**: selector de día y turno del residente; calendario de empresa con vistas día, semana y mes, colores por estado y filtros por trabajador y edificio; calendario de solo lectura del administrador de edificio; días bloqueados visibles.
- **Pruebas**: el residente no ve turnos ocupados ni bloqueados; las vistas muestran las solicitudes correctas en la zona horaria de la empresa; los filtros funcionan; una reserva vencida vuelve a aparecer como disponible.
- **Terminado**: las tres vistas funcionan con datos reales y coinciden con la disponibilidad calculada.

### Etapa 6 — Trabajadores
- **Alcance**: alta, edición y desactivación de trabajadores; servicios que realiza; asignación y cambio con historial; aviso de superposición; filtro por trabajador.
- **Pruebas**: asignar antes y después de confirmar; cambiar trabajador conserva historial; aviso si se superpone; no se puede asignar un trabajador inactivo o que no hace ese servicio.
- **Terminado**: la empresa asigna y reasigna trabajadores con historial visible.

### Etapa 7 — Cargos y gastos comunes
- **Alcance**: cargo único al finalizar; cargos por cancelación tardía o no realizada a decisión de la empresa; ciclo de estados del cargo; aprobación o rechazo por la administración; cierre mensual por edificio; ajustes; exportación Excel y CSV; vista de cargos del residente.
- **Pruebas**: finalizar crea un solo cargo aunque se intente dos veces; aprobar, exportar, pagar y anular según transiciones; cierre bloquea cargos; ajuste posterior al cierre sin modificar el original; exportación con columnas correctas, sin anulados ni pagos particulares, y pasa aprobados a exportado.
- **Terminado**: se exportan los gastos comunes de un mes de un edificio y el archivo coincide con los cargos.

### Etapa 8 — Notificaciones
- **Alcance**: avisos en la aplicación y por correo según PRODUCTO.md 9.1; recordatorios; avisos de solicitudes sin responder; botón de WhatsApp con mensaje preparado.
- **Pruebas**: cada evento genera aviso al destinatario correcto; un fallo de correo no rompe la operación; recordatorio y aviso sin responder se envían una sola vez; el enlace de WhatsApp abre con el mensaje correcto.
- **Terminado**: todos los eventos de la tabla generan sus avisos.

### Etapa 9 — Superadministrador y marca
- **Alcance**: alta, edición, suspensión y reactivación de empresas con su primer administrador; planes y límites; pruebas y activación manual; marca Estándar y Premium; dominio propio; estadísticas globales; datos de demostración completos y reinicio.
- **Pruebas**: crear una empresa desde el superadministrador y dejarla operando sin tocar código; límite de edificios y usuarios respetado; empresa suspendida no opera; prueba vencida pasa a solo lectura; marca aplicada según plan; reinicio de demo no toca datos reales.
- **Terminado**: el superadministrador gestiona empresas, planes y marca desde la interfaz.

### Etapa 10 — Cierre
- **Alcance**: pruebas de entrega de punta a punta; revisión de diseño en celular y escritorio; guías por rol; instrucciones de instalación, publicación y copias de seguridad; revisión de seguridad.
- **Terminado**: todos los criterios de entrega pasan y están documentados con su resultado.

## 3. Criterios de entrega (pruebas de punta a punta)

| # | Prueba | Resultado esperado |
|---|---|---|
| E1 | Crear una empresa y dejarla operando sin tocar código. | El superadministrador crea la empresa y su administrador; la empresa crea edificio, apartamentos, servicio, horarios e invitación; un residente se registra, es aprobado y puede pedir. |
| E2 | Solicitar, confirmar, asignar, ejecutar y finalizar una limpieza. | La solicitud pasa por Pendiente de confirmación, Confirmada, En ejecución y Finalizada; queda un cargo y la línea de tiempo completa. |
| E3 | Dos residentes intentan reservar el último turno. | Solo uno lo consigue; el otro recibe "Ese horario se acaba de ocupar. Elegí otro turno." |
| E4 | Proponer otro horario, aceptarlo y dejar vencer otra propuesta. | La aceptada queda Confirmada en el nuevo horario y libera el original; la vencida queda Vencida y libera los dos horarios. |
| E5 | Aprobar un presupuesto y generar un solo cargo. | La solicitud pasa de Pendiente de presupuesto a Pendiente de confirmación (o a Pendiente de aprobación), se confirma y finaliza con un único cargo por el importe presupuestado. |
| E6 | Cancelar dentro y fuera del plazo. | Dentro del plazo: Cancelada sin cargo. Fuera del plazo, estando Confirmada: Cancelada y la empresa decide si genera cargo. |
| E7 | Exportar los gastos comunes de un mes. | Excel y CSV con los cargos del edificio y período, columnas correctas, sin anulados ni pagos particulares. |
| E8 | Comprobar que una empresa no accede a datos de otra. | Todas las pruebas de aislamiento de TECNICO.md 3 fallan con 404 o 403 y no modifican nada. |

## 4. Entregables finales

- Código en el repositorio.
- Pruebas automatizadas y resultado de las pruebas de entrega.
- Datos de demostración con reinicio.
- Instrucciones de instalación y publicación, incluidas las copias de seguridad.
- Guía breve para cada rol ([GUIAS.md](GUIAS.md)).

## 5. Forma de trabajo

- Si falta información, se elige la opción más simple y se anota en [DECISIONES.md](DECISIONES.md). Se pregunta solo si el error sería costoso o irreversible.
- No se dice que algo funciona sin haberlo probado.
