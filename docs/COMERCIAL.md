# EDILO — Definición comercial

Versión del 2026-12-28. Este documento es breve a propósito: lo que se vende es el funcionamiento descrito en [PRODUCTO.md](PRODUCTO.md).

## 1. Qué se vende

EDILO es una plataforma para que una empresa de servicios reciba, confirme, programe y cobre servicios en edificios, sin coordinar por WhatsApp y planillas. El residente pide en menos de un minuto, la empresa responde desde un solo lugar y a fin de mes sale la lista de cargos para los gastos comunes.

## 2. Propuesta de valor por tipo de cliente

| Cliente | Problema hoy | Qué le da EDILO |
|---|---|---|
| Empresa de servicios (cliente que paga la suscripción) | Pedidos dispersos en llamadas y mensajes, turnos duplicados, cobros anotados a mano. | Bandeja única de solicitudes, agenda con capacidad real, asignación de trabajadores, cargos automáticos al finalizar, exportación a gastos comunes, su logo y colores en la app. |
| Administración de edificio | No sabe qué servicios se pidieron ni qué se va a cobrar; aprueba gastos por mensajes. | Ve solo sus edificios, aprueba solicitudes y gastos, valida residentes y descarga el reporte mensual en Excel o CSV. |
| Residente | Tiene que llamar y esperar para saber si hay lugar y cuánto cuesta. | Ve turnos disponibles y precio, pide desde el celular, sigue el estado y consulta sus cargos. |
| Dueño de EDILO (superadministrador) | — | Da de alta empresas sin tocar código, asigna planes y límites, activa suscripciones y ve estadísticas globales. |

## 3. Planes

| | Estándar | Premium |
|---|---|---|
| Marca | Aplicación EDILO con logotipo y colores de la empresa. | Nombre comercial, logotipo, colores, icono, pantalla de bienvenida y dominio propio. |
| Funciones operativas | Todas: solicitudes, calendarios, trabajadores, cargos, exportaciones, notificaciones. | Todas. |
| Límite de edificios | Configurable por plan. | Configurable por plan. |
| Límite de usuarios | Configurable por plan. | Configurable por plan. |
| Período de prueba | Configurable por empresa. | Configurable por empresa. |

- Los límites de edificios y usuarios se configuran por plan, y el superadministrador puede ajustarlos para una empresa en particular.
- La suscripción se activa manualmente en esta versión: no hay cobro automático ni pasarela.
- Al terminar la prueba sin activación, la empresa pasa a solo lectura: puede consultar y exportar, pero no crear solicitudes nuevas, hasta que el superadministrador active la suscripción (D-27).
- Los precios de los planes no están definidos en esta documentación; los fija el dueño de EDILO.

## 4. Qué se vende en esta versión y qué no

**Incluido**
- Registro de residentes por invitación con aprobación.
- Solicitudes con disponibilidad real, confirmación, rechazo, propuesta de cambio, presupuestos y aprobación del edificio.
- Calendarios para residente, empresa y administración.
- Trabajadores y asignaciones con historial.
- Cargos, aprobación de gastos, cierre mensual, ajustes y exportación a Excel y CSV.
- Notificaciones en la aplicación y por correo, y botón de WhatsApp con mensaje preparado.
- Multiempresa con aislamiento de datos.
- Marca por empresa según plan.
- Modo demo para mostrar el producto.

**No incluido (preparado para más adelante)**
- Pagos online.
- Facturación electrónica.
- Acceso de trabajadores.
- Aplicaciones en tiendas.
- Integraciones externas, incluida la API de WhatsApp.

## 5. Casos de uso

| Servicio | Precio habitual | Particularidades |
|---|---|---|
| Limpieza de barbacoa (primer caso) | Fijo, distinto por edificio (ejemplo: $1.500, $1.800, $2.000) | Suele cargarse al apartamento. A veces requiere aprobación del edificio. Turnos después de eventos, fines de semana. |
| Limpieza de salón de usos múltiples | Fijo por edificio | Similar a barbacoa. |
| Jardinería | Fijo o presupuesto | Pedido por la administración, a cargo del edificio. Puede ser periódico. |
| Mantenimiento de piscina | Fijo mensual o por visita | Pedido por la administración. Temporada. |
| Mantenimiento general | Presupuesto previo | Requiere visita o detalle antes de poner precio. |
| Reparaciones (sanitaria, electricidad, cerrajería) | Presupuesto previo | A veces urgente; puede requerir aprobación si lo paga el edificio. |

Cada empresa crea sus propios servicios y define para cada edificio el precio, la forma de cobro y si requiere aprobación. Un servicio periódico (por ejemplo, jardinería semanal) se carga en esta versión como solicitudes individuales (D-34).
