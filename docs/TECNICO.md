# EDILO — Definición técnica

Versión del 2026-12-28. Traduce a arquitectura y datos lo definido en [PRODUCTO.md](PRODUCTO.md). Los nombres de estados y roles son los mismos.

## Índice

1. Arquitectura y stack
2. Estructura del código
3. Multiempresa y aislamiento
4. Modelo de datos
5. Concurrencia: cómo se evita la sobreventa de turnos
6. Vencimientos automáticos
7. Cargos sin duplicados
8. Auditoría
9. Seguridad
10. Notificaciones y correo
11. Exportaciones
12. PWA
13. Despliegue
14. Pruebas

---

## 1. Arquitectura y stack

**Decisión (D-01)**: una sola aplicación **Next.js full-stack** con TypeScript, PostgreSQL y Tailwind CSS, partiendo de la demo existente (rama `demo-railway`). El esqueleto NestJS + Prisma de `apps/api` en `main` y el plan anterior de app Flutter quedan descartados y archivados.

| Capa | Elección | Nota |
|---|---|---|
| Aplicación | Next.js 16 (App Router), React 19, TypeScript | La demo ya funciona así y está publicada en Railway. |
| Interfaz | Tailwind CSS 4, Plus Jakarta Sans, lucide-react | Diseño azul marino y blanco de la demo. |
| Servidor | Route handlers de Next.js (`app/api/[...path]`) que llaman a módulos de servidor (`server/`) | Toda la lógica de negocio y los permisos viven en el servidor. |
| Base de datos | PostgreSQL 16 | |
| Acceso a datos | SQL parametrizado con `pg`, migraciones SQL versionadas en `migrations/` (D-02) | Es lo que usa la demo. Las restricciones de integridad (únicas parciales, checks, exclusión) se escriben directo en SQL. |
| Contraseñas | scrypt (módulo `crypto` de Node) | Ya implementado en la demo. |
| Sesiones | Cookie httpOnly, Secure, SameSite=Lax; token aleatorio guardado hasheado en la base | Ya implementado en la demo. |
| Fechas | `timestamptz` en UTC; conversión a la zona horaria de la empresa para mostrar y calcular turnos | |
| Correo | SMTP configurable por variables de entorno (D-28) | |
| Exportación | XLSX (generador propio de la demo o librería) y CSV | |
| Pruebas | Vitest para lógica y base de datos; Playwright para punta a punta (D-35) | |
| Despliegue | Railway (proyecto `edilo`), servicio web + PostgreSQL | |

Por qué no NestJS + Flutter: el brief pide una web adaptable e instalable como PWA con Next.js, TypeScript, PostgreSQL y Tailwind; la demo ya cumple eso y tiene acceso, roles, sesiones, límite de intentos, migraciones y Modo demo funcionando. Mantener una API aparte y una app nativa duplicaría código y despliegue sin aportar al alcance actual.

## 2. Estructura del código

Propuesta de organización dentro de la misma aplicación:

```
app/                 rutas de páginas y API (route handlers)
server/
  auth/              sesiones, contraseñas, recuperación, límite de intentos
  permisos/          verificación de rol, empresa y edificio en cada operación
  empresas/          empresas, planes, marca, configuración
  edificios/         edificios, apartamentos, invitaciones, membresías
  servicios/         servicios, precios por edificio, horarios, bloqueos
  disponibilidad/    cálculo de turnos
  solicitudes/       máquina de estados, presupuestos, propuestas, asignaciones
  cargos/            cargos, cierres, ajustes, exportaciones
  notificaciones/    avisos en app y correo
  auditoria/
  trabajos/          vencimientos y recordatorios
  db.ts              conexión y transacciones
migrations/          migraciones SQL numeradas
src/                 componentes y vistas por rol
scripts/             migración, seed de demo
tests/
```

Reglas:
- Cada operación del servidor sigue el mismo orden: autenticar, verificar rol, verificar empresa y edificio del dato, validar entrada, ejecutar en transacción si modifica, auditar, notificar.
- La máquina de estados se implementa en un solo módulo con la tabla de transiciones de PRODUCTO.md 5.3. Ningún otro lugar cambia el estado de una solicitud.
- Secretos solo en variables de entorno.

## 3. Multiempresa y aislamiento

- Todas las tablas de datos operativos tienen `empresa_id`.
- La empresa del usuario sale de la sesión en el servidor, nunca de un parámetro enviado por el navegador.
- Toda consulta o modificación sobre un dato de empresa incluye `empresa_id = <empresa de la sesión>`. Si el dato no pertenece a esa empresa, la respuesta es "no encontrado" (404), sin revelar que existe.
- Residente: además, solo accede a solicitudes y cargos donde es el solicitante, y a edificios donde tiene membresía aprobada.
- Administrador de edificio: además, solo accede a los edificios que tiene asignados.
- Un edificio que trabaja con varias empresas tiene un registro de edificio por empresa (D-05). Así, el aislamiento por `empresa_id` alcanza también para residentes, solicitudes y cargos de ese edificio.
- Superadministrador: accede a empresas, planes, marca y estadísticas agregadas. No opera solicitudes.
- Datos de demostración: marcados con `es_demo`. Una sesión demo solo ve datos demo y una sesión real solo ve datos reales.

**Pruebas de aislamiento** (obligatorias):
1. Con la sesión de la empresa A, intentar leer, modificar y listar edificios, apartamentos, residentes, servicios, horarios, solicitudes, trabajadores, cargos, cierres y notificaciones de la empresa B, por identificador directo y por filtros. Todo debe fallar con 404 o 403 y no cambiar nada.
2. Un administrador de edificio intenta acceder a otro edificio de su misma empresa que no tiene asignado: falla.
3. Un residente intenta ver la solicitud o el cargo de otro residente: falla.
4. Un residente pendiente intenta crear una solicitud: falla.
5. Una sesión demo intenta leer datos reales y viceversa: falla.
6. Un usuario de empresa suspendida no puede operar.

## 4. Modelo de datos

Convenciones: tablas en plural y snake_case, identificadores `uuid`, fechas `timestamptz`, importes `numeric(12,2)` con moneda de la empresa, borrado lógico con `activo` o `desactivado_en`.

### 4.1 Diagrama entidad-relación

```mermaid
erDiagram
    PLAN ||--o{ EMPRESA : "asigna"
    EMPRESA ||--|| CONFIGURACION_EMPRESA : "tiene"
    EMPRESA ||--|| MARCA_EMPRESA : "tiene"
    EMPRESA ||--o{ EDIFICIO : "atiende"
    EMPRESA ||--o{ SERVICIO : "ofrece"
    EMPRESA ||--o{ TRABAJADOR : "registra"
    EMPRESA ||--o{ USUARIO : "pertenece (admins)"
    USUARIO ||--o{ MEMBRESIA_RESIDENTE : "es residente en"
    EDIFICIO ||--o{ MEMBRESIA_RESIDENTE : "tiene"
    APARTAMENTO ||--o{ MEMBRESIA_RESIDENTE : "vive en"
    USUARIO ||--o{ ADMIN_EDIFICIO_ASIGNACION : "administra"
    EDIFICIO ||--o{ ADMIN_EDIFICIO_ASIGNACION : "es administrado por"
    EDIFICIO ||--o{ APARTAMENTO : "tiene"
    EDIFICIO ||--o{ INVITACION_EDIFICIO : "invita con"
    SERVICIO ||--o{ SERVICIO_EDIFICIO : "se ofrece en"
    EDIFICIO ||--o{ SERVICIO_EDIFICIO : "habilita"
    SERVICIO ||--o{ HORARIO_SERVICIO : "atiende en"
    EMPRESA ||--o{ BLOQUEO : "bloquea"
    EDIFICIO ||--o{ SOLICITUD : "recibe"
    SERVICIO ||--o{ SOLICITUD : "pide"
    SOLICITUD ||--o{ HISTORIAL_SOLICITUD : "registra"
    SOLICITUD ||--o{ PROPUESTA_CAMBIO : "tiene"
    SOLICITUD ||--o{ PRESUPUESTO : "tiene"
    SOLICITUD ||--o{ ASIGNACION : "asigna"
    TRABAJADOR ||--o{ ASIGNACION : "realiza"
    TRABAJADOR ||--o{ TRABAJADOR_SERVICIO : "puede hacer"
    SERVICIO ||--o{ TRABAJADOR_SERVICIO : "lo hace"
    SOLICITUD ||--o| CARGO : "genera"
    EDIFICIO ||--o{ CIERRE_MENSUAL : "cierra"
    CIERRE_MENSUAL ||--o{ CARGO : "bloquea"
    CARGO ||--o{ AJUSTE : "corrige"
    USUARIO ||--o{ NOTIFICACION : "recibe"
    EMPRESA ||--o{ AUDITORIA : "registra"
```

### 4.2 Planes, empresas, configuración y marca

**plan**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| codigo | text único | `estandar`, `premium` |
| nombre | text | |
| limite_edificios | int | Configurable |
| limite_usuarios | int | Configurable; cuenta usuarios activos vinculados a la empresa |
| permite_marca_premium | boolean | Nombre comercial, icono, bienvenida, dominio |
| activo | boolean | |

**empresa**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| nombre | text | |
| email, telefono | text | Contacto |
| plan_id | uuid | |
| limite_edificios, limite_usuarios | int nulos | Ajuste particular; si es nulo, vale el del plan |
| estado | text | `prueba`, `activa`, `suspendida`, `prueba_vencida` |
| prueba_hasta | date nulo | |
| suscripcion_activada_en | timestamptz nulo | Activación manual |
| es_demo | boolean | |
| creado_en, actualizado_en | timestamptz | |

**configuracion_empresa** (una por empresa)
| Campo | Tipo | Defecto |
|---|---|---|
| empresa_id | uuid único | |
| pais | text | `UY` |
| moneda | text | `UYU` |
| zona_horaria | text | `America/Montevideo` |
| horas_reserva_pendiente | int | 24 |
| horas_reserva_propuesta | int | 24 |
| horas_cancelacion_sin_cargo | int | 24 |
| anticipacion_minima_horas | int | 2 |
| horizonte_reserva_dias | int | 30 |
| horas_recordatorio_previo | int | 24 |
| aviso_sin_responder_pct | int | 50 (porcentaje del plazo de reserva) |

**marca_empresa** (una por empresa)
| Campo | Tipo | Nota |
|---|---|---|
| empresa_id | uuid único | |
| nombre_comercial | text nulo | Solo Premium |
| logo_url | text nulo | |
| color_primario, color_secundario | text nulo | |
| icono_url | text nulo | Solo Premium |
| bienvenida_titulo, bienvenida_texto, bienvenida_imagen_url | text nulo | Solo Premium |
| dominio_propio | text único nulo | Solo Premium |

Los archivos de imagen se guardan en un almacenamiento de objetos o volumen configurado por variables de entorno; en la base solo queda la referencia (D-36).

### 4.3 Usuarios, sesiones y acceso

**usuario**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| email | text | Único por ámbito real/demo |
| password_hash | text | scrypt |
| nombre | text | |
| telefono | text nulo | Opcional |
| rol | text | `superadmin`, `admin_empresa`, `admin_edificio`, `residente` |
| empresa_id | uuid nulo | Obligatorio para admin_empresa |
| activo | boolean | |
| es_demo | boolean | |
| ultimo_ingreso_en | timestamptz nulo | |

Restricciones: único (`lower(email)`, `es_demo`). Un usuario tiene un solo rol (D-07).

**sesion**: id, usuario_id, token_hash único, expira_en, creado_en, es_demo.

**token_recuperacion**: id, usuario_id, token_hash único, expira_en (1 hora), usado_en, creado_en.

**intento_acceso**: id, clave (correo + IP), creado_en. Índice (clave, creado_en). Ya existe en la demo como `auth_attempts`.

### 4.4 Edificios, apartamentos, invitaciones y membresías

**edificio** (un registro por relación edificio-empresa)
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id | uuid | |
| nombre | text | |
| direccion | text | |
| notas | text nulo | |
| modalidad | text | `calendario` o `solicitud` |
| quien_pide | text | `residentes` o `administracion` |
| activo | boolean | |
| es_demo | boolean | |

Índice (empresa_id, activo).

**apartamento**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id, edificio_id | uuid | |
| torre | text nulo | |
| numero | text | "502", "5B" |
| activo | boolean | |

Único (edificio_id, coalesce(torre, ''), numero).

**invitacion_edificio**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id, edificio_id | uuid | |
| codigo | text único | Código corto legible, por ejemplo `POC-7K3Q` |
| token | text único | Para el enlace y el QR |
| activo | boolean | Al renovar, la anterior se desactiva |
| creado_por | uuid | |
| creado_en | timestamptz | |

**membresia_residente** (permite varios edificios por residente)
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| usuario_id, empresa_id, edificio_id | uuid | |
| apartamento_id | uuid | |
| estado | text | `pendiente`, `aprobada`, `rechazada`, `desactivada` |
| resuelto_por | uuid nulo | Quién aprobó o rechazó |
| resuelto_en | timestamptz nulo | |
| motivo_rechazo | text nulo | |

Único (usuario_id, edificio_id, apartamento_id). Índices (edificio_id, estado) y (usuario_id).

**admin_edificio_asignacion**: id, usuario_id, empresa_id, edificio_id, activo. Único (usuario_id, edificio_id).

### 4.5 Servicios, precios, horarios y bloqueos

**servicio**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id | uuid | |
| nombre, descripcion | text | |
| duracion_minutos | int | |
| intervalo_minutos | int nulo | Si es nulo, igual a la duración |
| capacidad | int | Trabajos simultáneos de la empresa para este servicio; defecto 1 |
| tipo_precio | text | `fijo`, `presupuesto` |
| precio_base | numeric(12,2) nulo | Nulo si es a presupuestar |
| forma_cobro | text | `particular`, `apartamento`, `administracion`, `gastos_comunes` |
| requiere_aprobacion | boolean | |
| activo | boolean | |

**servicio_edificio** (habilitación y condiciones por edificio)
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id, servicio_id, edificio_id | uuid | |
| habilitado | boolean | |
| tipo_precio | text nulo | Si es nulo, el del servicio |
| precio | numeric(12,2) nulo | Si es nulo, el precio base |
| forma_cobro | text nulo | Si es nulo, la del servicio |
| requiere_aprobacion | boolean nulo | Si es nulo, el del servicio |
| capacidad_edificio | int | Defecto 1 |

Único (servicio_id, edificio_id).

**horario_servicio** (franjas semanales)
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id, servicio_id | uuid | |
| edificio_id | uuid nulo | Nulo = horario general del servicio |
| dia_semana | smallint | 0 domingo a 6 sábado |
| hora_desde, hora_hasta | time | |
| activo | boolean | |

Índice (servicio_id, edificio_id, dia_semana). Las franjas del mismo servicio, edificio y día no se superponen (se valida en el servidor).

**bloqueo**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id | uuid | |
| servicio_id | uuid nulo | Nulo = todos los servicios |
| edificio_id | uuid nulo | Nulo = todos los edificios |
| fecha_desde, fecha_hasta | date | Un día o un rango |
| motivo | text nulo | |
| creado_por | uuid | |

Índice (empresa_id, fecha_desde, fecha_hasta).

### 4.6 Solicitudes, historial, presupuestos, propuestas y asignaciones

**solicitud**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| numero | int | Número visible por empresa |
| empresa_id, edificio_id, servicio_id | uuid | |
| apartamento_id | uuid nulo | Nulo si es servicio del edificio sin apartamento |
| solicitante_usuario_id | uuid nulo | Nulo si se cargó a nombre de un vecino sin cuenta |
| solicitante_membresia_id | uuid nulo | |
| contacto_nombre, contacto_telefono | text | Copia del nombre y teléfono al momento de pedir |
| origen | text | `app`, `telefono`, `whatsapp`, `administracion`, `empresa` |
| creado_por_usuario_id | uuid | Quién la cargó |
| inicio_en, fin_en | timestamptz | Turno vigente |
| estado | text | Uno de los 11 estados (valores internos en snake_case: `pendiente_presupuesto`, `pendiente_aprobacion`, `pendiente_confirmacion`, `cambio_propuesto`, `confirmada`, `en_ejecucion`, `finalizada`, `rechazada`, `cancelada`, `vencida`, `no_realizada`) |
| estado_antes_propuesta | text nulo | `pendiente_confirmacion` o `confirmada`, para saber a dónde volver si se rechaza la propuesta |
| tipo_precio | text | Congelado: `fijo` o `presupuesto` |
| precio | numeric(12,2) nulo | Congelado al enviar (fijo) o al aceptar presupuesto |
| moneda | text | Congelada |
| forma_cobro | text | Congelada |
| requiere_aprobacion | boolean | Congelado |
| reserva_vence_en | timestamptz nulo | Fin de la reserva en estados pendientes |
| aprobado_por, aprobado_en | uuid, timestamptz nulos | Autorización del edificio |
| confirmado_por, confirmado_en | uuid, timestamptz nulos | |
| motivo_rechazo | text nulo | Obligatorio si Rechazada |
| cancelado_por_usuario_id, cancelado_por_rol, motivo_cancelacion, cancelado_en | | Obligatorios si Cancelada |
| cancelacion_tardia | boolean | Si estaba confirmada y se canceló con menos anticipación que el plazo sin cargo |
| motivo_no_realizada | text nulo | `falta_acceso`, `ausencia`, `otro` + detalle |
| notas | text nulo | |
| iniciado_en, finalizado_en | timestamptz nulos | |
| creado_en, actualizado_en | timestamptz | |

Índices: (empresa_id, estado, inicio_en), (empresa_id, edificio_id, inicio_en), (solicitante_usuario_id, creado_en), (servicio_id, inicio_en, fin_en) para calcular ocupación, (reserva_vence_en) parcial para estados pendientes. Único (empresa_id, numero).

**historial_solicitud**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id, solicitud_id | uuid | |
| tipo | text | `estado`, `asignacion`, `presupuesto`, `propuesta`, `cargo` |
| estado_anterior, estado_nuevo | text nulos | |
| accion | text | Por ejemplo `confirmar`, `proponer_cambio` |
| usuario_id | uuid nulo | Nulo si fue el sistema |
| detalle | text nulo | Motivo o comentario |
| creado_en | timestamptz | |

Índice (solicitud_id, creado_en).

**presupuesto**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id, solicitud_id | uuid | |
| importe | numeric(12,2) | |
| detalle | text | |
| estado | text | `enviado`, `aceptado`, `rechazado`, `reemplazado` |
| enviado_por, enviado_en | | |
| respondido_por, respondido_en | nulos | |
| motivo_rechazo | text nulo | |

Un solo presupuesto `enviado` por solicitud: único parcial (solicitud_id) donde estado = 'enviado'. Si la empresa corrige el presupuesto antes de la respuesta, el anterior pasa a `reemplazado`.

**propuesta_cambio**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id, solicitud_id | uuid | |
| inicio_propuesto_en, fin_propuesto_en | timestamptz | |
| mensaje | text nulo | |
| estado | text | `pendiente`, `aceptada`, `rechazada`, `vencida`, `cancelada` |
| vence_en | timestamptz | |
| propuesta_por, propuesta_en | | |
| respondido_por, respondido_en | nulos | |

Una sola propuesta pendiente por solicitud: único parcial (solicitud_id) donde estado = 'pendiente'. Índice (estado, vence_en).

**trabajador**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id | uuid | |
| nombre | text | |
| telefono | text | |
| email | text nulo | |
| observaciones | text nulo | |
| activo | boolean | |

**trabajador_servicio**: trabajador_id, servicio_id, empresa_id. Único (trabajador_id, servicio_id).

**asignacion** (historial: cada asignación es una fila; al cambiar, la anterior se cierra)
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id, solicitud_id, trabajador_id | uuid | |
| asignado_por, asignado_en | | |
| quitado_por, quitado_en | nulos | Nulos mientras es la asignación vigente |
| advertencia_superposicion | boolean | Si se asignó a pesar del aviso |
| motivo_cambio | text nulo | |

Una sola asignación vigente por solicitud: único parcial (solicitud_id) donde quitado_en es nulo. Índice (trabajador_id, quitado_en).

### 4.7 Cargos, cierres y ajustes

**cargo**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id, edificio_id | uuid | |
| apartamento_id | uuid nulo | |
| solicitud_id | uuid único | Garantiza un solo cargo por solicitud |
| servicio_id | uuid | |
| solicitante_usuario_id | uuid nulo | |
| solicitante_nombre | text | Copia |
| autorizado_por | uuid nulo | |
| concepto | text | `servicio`, `cancelacion_tardia`, `no_realizada` |
| importe | numeric(12,2) | |
| moneda | text | |
| forma_cobro | text | |
| fecha_realizacion | date | |
| periodo | char(7) | `2027-01` |
| estado | text | `pendiente`, `aprobado`, `exportado`, `pagado`, `anulado` |
| aprobado_por, aprobado_en | nulos | |
| exportado_en, pagado_en | nulos | |
| motivo_anulacion | text nulo | |
| cierre_id | uuid nulo | Se completa al cerrar el mes |
| creado_en, actualizado_en | timestamptz | |

Índices (empresa_id, edificio_id, periodo, estado), (apartamento_id, periodo).

**cierre_mensual**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id, edificio_id | uuid | |
| periodo | char(7) | |
| cerrado_por, cerrado_en | | |
| total_cargos | numeric(12,2) | Foto del total al cerrar |
| cantidad_cargos | int | |

Único (edificio_id, periodo).

**ajuste**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id, edificio_id | uuid | |
| apartamento_id | uuid nulo | |
| cargo_id | uuid nulo | Cargo original corregido |
| cierre_id | uuid | Cierre que se corrige |
| periodo_aplicacion | char(7) | Primer período abierto del edificio |
| importe | numeric(12,2) | Positivo o negativo, distinto de cero |
| motivo | text | Obligatorio |
| estado | text | `pendiente`, `aprobado`, `exportado`, `anulado` |
| creado_por, creado_en | | |

Índice (edificio_id, periodo_aplicacion).

**exportacion** (registro de cada descarga)
id, empresa_id, edificio_id nulo, periodo, formato (`xlsx`, `csv`), cantidad, generado_por, generado_en.

### 4.8 Notificaciones y auditoría

**notificacion**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id | uuid nulo | |
| usuario_id | uuid | Destinatario |
| solicitud_id, cargo_id | uuid nulos | |
| evento | text | Por ejemplo `solicitud_confirmada` |
| titulo, mensaje | text | |
| leida_en | timestamptz nulo | |
| correo_estado | text | `pendiente`, `enviado`, `error`, `omitido` |
| correo_error | text nulo | |
| creado_en | timestamptz | |

Índice (usuario_id, leida_en, creado_en). Único (usuario_id, solicitud_id, evento) para eventos que se envían una sola vez, como recordatorios y avisos de vencimiento.

**auditoria**
| Campo | Tipo | Nota |
|---|---|---|
| id | uuid | |
| empresa_id | uuid nulo | |
| usuario_id | uuid nulo | Nulo si fue el sistema |
| accion | text | `confirmar`, `rechazar`, `asignar`, `cambiar_horario`, `cambiar_precio`, `aprobar_cargo`, etc. |
| entidad, entidad_id | text, uuid | |
| valor_anterior, valor_nuevo | jsonb | |
| creado_en | timestamptz | |

Índices (empresa_id, creado_en), (entidad, entidad_id). La auditoría solo se inserta; no se modifica ni se borra desde la aplicación.

## 5. Concurrencia: cómo se evita la sobreventa de turnos

Objetivo: dos solicitudes simultáneas nunca superan la capacidad de un turno (R3), tampoco al proponer un cambio ni al cargar una solicitud manual.

Mecanismo: **transacción + bloqueo consultivo por servicio** (`pg_advisory_xact_lock`).

1. Toda operación que ocupa un turno (crear solicitud, aceptar propuesta que cambia el horario, crear solicitud manual) corre dentro de una transacción.
2. Al empezar, toma `pg_advisory_xact_lock(hash(servicio_id))`. Así, las operaciones sobre turnos del mismo servicio se ejecutan de a una; las de otros servicios siguen en paralelo. Como la capacidad es por servicio a nivel empresa, alcanza con bloquear por servicio.
3. Con el bloqueo tomado, recalcula la disponibilidad del turno (PRODUCTO.md 7.2): ocupación de la empresa contra capacidad del servicio, y ocupación del edificio contra capacidad por edificio. Las reservas vencidas no se cuentan.
4. Si hay lugar, inserta o actualiza la solicitud y confirma la transacción, lo que libera el bloqueo. Si no hay lugar, deshace y responde 409 con "Ese horario se acaba de ocupar. Elegí otro turno."
5. Al proponer un cambio, se verifica el turno propuesto con el mismo mecanismo.

Por qué no alcanza un índice único: la demo usaba un índice único parcial por edificio, servicio, fecha y hora, que solo sirve para capacidad 1 y no contempla duración, reservas que vencen ni capacidad mayor a 1. El bloqueo consultivo funciona para cualquier capacidad y es simple de razonar.

Refuerzo: una restricción de exclusión no se usa porque la capacidad puede ser mayor a 1. La prueba de concurrencia (dos envíos simultáneos al último lugar) es obligatoria y se ejecuta contra PostgreSQL real.

## 6. Vencimientos automáticos

- **Al leer**: toda consulta de disponibilidad, de solicitudes o de detalle trata como vencida una reserva cuyo `reserva_vence_en` ya pasó, aunque el estado todavía no se haya actualizado. Así la disponibilidad siempre es correcta.
- **Antes de actuar**: cualquier acción sobre una solicitud pendiente primero aplica el vencimiento si corresponde.
- **Proceso periódico**: cada 5 minutos, un trabajo dentro del mismo servicio web (o una tarea programada de Railway que llame a un endpoint protegido con `CRON_SECRET`) (D-26):
  1. Pasa a Vencida las solicitudes pendientes con reserva vencida o cuyo turno ya empezó sin confirmarse (T14).
  2. En las solicitudes en Cambio propuesto con propuesta vencida, marca la propuesta como vencida y aplica T13 (queda Vencida) o T21 (vuelve a Confirmada), según el estado anterior.
  3. Envía recordatorios de solicitudes próximas.
  4. Envía avisos de solicitudes sin responder.
  5. Marca como `prueba_vencida` las empresas cuya prueba terminó.
- El proceso usa `pg_advisory_lock` para no correr dos veces en paralelo, y cada paso es idempotente: correrlo dos veces no duplica avisos ni cambios (la unicidad de notificaciones ayuda).

## 7. Cargos sin duplicados

- `cargo.solicitud_id` es único. Si se intenta finalizar dos veces, la segunda transición es inválida (la solicitud ya está Finalizada) y, aunque hubiera una carrera, la base rechaza el segundo cargo.
- Finalizar y crear el cargo ocurren en la misma transacción.
- El cargo por cancelación tardía o no realizada usa la misma solicitud, así que también queda limitado a uno.

## 8. Auditoría

Se registra usuario, fecha, acción, entidad, valor anterior y valor nuevo en:
- Confirmaciones, rechazos, cancelaciones, propuestas, aprobaciones y cambios de estado de solicitudes.
- Asignaciones y cambios de trabajador.
- Creación y cambios de horarios, bloqueos y capacidad.
- Creación y cambios de precios y condiciones por edificio.
- Creación y cambios de estado de cargos, cierres y ajustes.
- Cambios de configuración de la empresa, planes, límites y marca.

## 9. Seguridad

- **Permisos en servidor**: cada endpoint verifica sesión, rol, empresa y, según el rol, edificio o propiedad del dato. Ver sección 3.
- **Contraseñas**: hash scrypt con sal por usuario. Mínimo 8 caracteres.
- **Recuperación de contraseña**: enlace por correo con token aleatorio de un solo uso, guardado hasheado, válido por 1 hora. Al cambiar la contraseña se cierran las demás sesiones del usuario. La respuesta es la misma exista o no el correo, para no revelar cuentas.
- **Límite de intentos de acceso**: máximo 5 intentos fallidos por correo e IP en 15 minutos; después se bloquea temporalmente con un mensaje claro. También se limita el registro y la recuperación de contraseña.
- **Sesiones**: cookie httpOnly, Secure en producción, SameSite=Lax; vencimiento a los 30 días.
- **Datos personales mínimos**: del residente se pide nombre, correo, teléfono (opcional, para contacto y WhatsApp) y apartamento. No se piden documento, fecha de nacimiento ni otros datos.
- **Secretos**: en variables de entorno, nunca en el código ni en el repositorio. Variables previstas: `DATABASE_URL`, `APP_URL`, `SESSION_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `CRON_SECRET`, `DEMO_RESET_SECRET` (si hace falta), y las del almacenamiento de imágenes.
- **Copias de seguridad**: usar las copias de seguridad de PostgreSQL de Railway (backups del volumen) y, además, una exportación lógica periódica con `pg_dump` guardada fuera de Railway. Documentar en la guía de instalación: cómo activar los backups, frecuencia, retención, y cómo restaurar en una base nueva probando la restauración al menos una vez antes de la entrega.
- **Registro de errores**: sin contraseñas, tokens ni datos personales innecesarios en los logs.

## 10. Notificaciones y correo

- Cada evento de PRODUCTO.md 9.1 crea una notificación en la aplicación para cada destinatario y deja el correo en estado `pendiente`.
- El envío de correo se hace después de confirmar la transacción, para que un fallo de correo no deshaga la operación. El resultado se guarda en `correo_estado`.
- Si no hay SMTP configurado, el correo queda `omitido` y la aplicación funciona igual.
- Plantillas en español con la marca de la empresa y enlace directo a la solicitud.
- Botón de WhatsApp: enlace `https://wa.me/<telefono>?text=<mensaje>` armado en el servidor o en la interfaz con los datos de la solicitud.

## 11. Exportaciones

- CSV: separador punto y coma, UTF-8 con BOM, una fila por cargo o ajuste, columnas de PRODUCTO.md 8.7.
- XLSX: misma información, con encabezados y formato de moneda.
- La exportación se genera en el servidor, verificando permisos y edificio.
- Al exportar, los cargos y ajustes Aprobados pasan a Exportado, y queda registro en `exportacion`.

## 12. PWA

- `manifest.webmanifest` con nombre, iconos (192 y 512 px), color de tema azul marino y `display: standalone`. En Premium, el manifiesto puede tomar nombre e icono de la empresa.
- Service worker mínimo para instalabilidad y pantalla de "sin conexión". No se promete uso sin conexión: los datos siempre vienen del servidor.
- Instalable en Android y iPhone desde el navegador.

## 13. Despliegue

- Railway, proyecto `edilo`: servicio web y PostgreSQL.
- La demo actual se publica desde el repositorio público temporal `sergio-lim/edilo-demo` y desde la rama `demo-railway` de `sergio-lim/edilo`. Para la construcción conviene dar permiso a Railway sobre el repo privado y publicar desde `main` (D-03).
- Arranque: `node scripts/migrate.mjs && next start`, como en la demo. Las migraciones nuevas se agregan numeradas después de las existentes.
- La demo pública actual sigue disponible hasta que Sergio diga lo contrario; los cambios de la construcción no deben dejarla fuera de servicio sin avisar.
- Ambientes: producción y demo comparten aplicación y base, separados por `es_demo`. Un ambiente de prueba aparte es opcional.

## 14. Pruebas

- **Unitarias**: cálculo de turnos (horarios, duración, intervalo, capacidad, bloqueos, anticipación, horizonte, zona horaria), estado inicial, tabla de transiciones, plazos y cancelación tardía, cálculo de período.
- **Integración con PostgreSQL**: concurrencia de turnos, vencimientos, cargo único, aislamiento entre empresas, permisos por rol, cierres y ajustes.
- **Punta a punta**: los criterios de entrega de [PLAN.md](PLAN.md), sección 3.
- No se declara terminada una etapa sin haber corrido sus pruebas y visto el resultado.
