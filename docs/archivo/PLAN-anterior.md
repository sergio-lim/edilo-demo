# Plan técnico propuesto — EDILO

Borrador para aprobar. **No hay código todavía.**

## Lectura del negocio

No es una app de reservas suelta: es la puerta de entrada comercial de Serviport a los
edificios. El residente pide un servicio extra (barbacoa, salón, seguridad para un evento)
y muchas veces no lo pide porque implica coordinar a mano con la administración. EDILO
saca esa fricción y, sobre todo, permite **cobrar en la liquidación de gastos comunes**,
que es lo que convierte la venta en recurrente.

Consecuencia de diseño: el corazón del sistema no es el calendario, es el **circuito de
autorización y facturación** (residente pide → administración o Serviport autoriza →
personal asignado → servicio realizado → cargo del período → exportación para gastos
comunes). La app móvil es la cara visible; el panel web es donde está la plata.

## Arquitectura propuesta

- **App móvil**: Flutter (Android + iOS con un solo código). Es lo que ya venimos usando
  en otros proyectos y permite builds rápidos.
- **Panel web**: web responsive (mismo backend), pensado para escritorio de oficina.
- **Backend**: API REST propia. Opciones a decidir con Slim:
  1. Node/NestJS + PostgreSQL (lo más rápido de desarrollar y desplegar).
  2. Python/FastAPI + PostgreSQL (si se quiere todo en Python).
  3. Extender MiTrabajo (descartado salvo que Serviport ya sea cliente de esa plataforma).
- **Notificaciones**: push (FCM) para el residente; email/WhatsApp para Serviport.
- **Exportación**: XLSX/CSV por período, generada desde el panel.
- **Pagos**: etapa 1 sin pasarela (solo cargo a gastos comunes y a cargo del edificio).
  Modalidad B (link de pago) queda para etapa 2.

## Modelo de datos mínimo

- `edificio` (nombre, dirección, administración, modalidades de cobro habilitadas)
- `torre` (opcional), `apartamento`
- `usuario` (rol: residente / administración de edificio / operador Serviport / admin,
  estado: pendiente / aprobado / bloqueado)
- `servicio` (categoría, nombre, descripción, duración estimada, precio base, requiere
  autorización sí/no, modalidad de cobro permitida)
- `servicio_edificio` (qué servicios tiene habilitados cada edificio y a qué precio)
- `disponibilidad` (franjas por servicio/edificio: días, horarios, cupos, personal)
- `solicitud` (residente, edificio, apartamento, servicio, fecha/hora pedida, estado,
  importe, modalidad, quién autorizó, quién asignó, timestamps)
- `asignacion` (solicitud ↔ empleado, con estado e inicio/fin real)
- `cargo` (solicitud facturable, período, importe, estado: borrador / aprobado / exportado)
- `evidencia` (fotos y comentarios del servicio), `calificacion`
- `auditoria` (quién hizo qué y cuándo: clave para que la administración confíe)

## Etapas

**Etapa 1 — Núcleo (lo que hay que tener sí o sí)**
1. Alta de edificios, torres, apartamentos y usuarios con aprobación.
2. Catálogo de servicios por edificio con precios y modalidad de cobro.
3. Solicitud con calendario de disponibilidad + estados.
4. Panel Serviport: bandeja de solicitudes, aprobar/rechazar, asignar empleados.
5. Panel administración de edificio: solo su edificio, aprobaciones y cargos.
6. Cargos del período + exportación XLSX/CSV verificable contra un caso real.

**Etapa 2 — Operación**
- Notificaciones push, calificación, fotos de evidencia, historial del edificio.
- Reportes comerciales (qué edificios contratan más, ticket promedio).

**Etapa 3 — Dinero propio**
- Link de pago / pasarela (modalidad B), conciliación, facturación electrónica si aplica.
- Integración con sistemas de administración de edificios.

## Riesgos y decisiones que necesitan respuesta

1. **Quién autoriza cada servicio.** Si la administración aprueba todo, el circuito se
   traba; si Serviport aprueba todo, la administración desconfía del cargo. Propongo
   umbral por importe configurable por edificio.
2. **Precio y contrato.** El cargo a gastos comunes obliga a un acuerdo escrito con cada
   administración. Sin eso, el residente pide y después no se puede cobrar.
3. **Validación de la realización.** Foto del trabajo terminado + control del supervisor,
   si no después aparecen discusiones sobre el cargo.
4. **Quién es el dueño de las cuentas** (repo, Play Store, App Store, dominio, base de
   datos). Si es Serviport, hay que desplegar a su nombre desde el día uno.
5. **Datos personales**: residentes, teléfonos y consumos son datos sensibles; hace falta
   política de privacidad y control de acceso por edificio bien probado.

## Estado

- Especificación recibida: 2026-11-08.
- Repo creado, documentación cargada, **desarrollo sin comenzar** (por pedido de Slim).
- Próximo paso: aprobar stack y las 5 decisiones de arriba, después arrancar Etapa 1 con
  Cursor en la PC de Datamatic.
