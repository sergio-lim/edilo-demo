# EDILO — Definición funcional del producto

Versión del 2026-12-28. Este documento describe cómo debe funcionar EDILO en la práctica. Las decisiones tomadas por falta de información están numeradas como D-xx y se detallan en [DECISIONES.md](DECISIONES.md).

## Índice

1. Qué es EDILO
2. El problema que resuelve
3. Flujo central paso a paso
4. Roles y permisos
5. Máquina de estados de la solicitud
6. Reglas de negocio
7. Calendarios y disponibilidad
8. Cobros y gastos comunes
9. Notificaciones
10. Pantallas por rol
11. Diseño
12. Datos de demostración
13. Fuera de alcance de esta versión

---

## 1. Qué es EDILO

EDILO es una plataforma SaaS multiempresa. Conecta a los residentes y a los administradores de edificios con las empresas que les prestan servicios.

- **Empresas de servicios**: por ejemplo, una empresa de limpieza. Cada empresa gestiona sus edificios, servicios, horarios, solicitudes, trabajadores y cargos. Una empresa nunca ve datos de otra.
- **Edificios**: cada edificio trabaja con una o varias empresas. Cada relación entre un edificio y una empresa es independiente (D-05).
- **Residentes**: piden servicios para su apartamento o para los espacios comunes que usan (barbacoa, salón).
- **Administradores de edificio**: la administración o la comisión del edificio. Validan residentes, aprueban solicitudes cuando el edificio lo exige, aprueban gastos y descargan reportes.
- **Superadministrador**: el dueño de EDILO. Da de alta empresas, asigna planes y marca, y ve estadísticas globales.

Es una aplicación web adaptable a celular e instalable como PWA, en español, con país, moneda y zona horaria configurables por empresa.

## 2. El problema que resuelve

Hoy, pedir la limpieza de una barbacoa después de un cumpleaños suele implicar:

- Mensajes de WhatsApp o llamadas a la empresa o a la administración, a cualquier hora.
- No saber si hay disponibilidad ni cuánto cuesta hasta que alguien responde.
- Anotar a mano quién pidió qué, para qué apartamento y cuánto se le cobra.
- Armar a fin de mes, en una planilla, la lista de cargos para los gastos comunes, con riesgo de olvidos y duplicados.
- Discusiones sobre si un servicio se hizo, quién lo autorizó y si se canceló a tiempo.

EDILO ordena ese circuito: el residente ve solo turnos realmente disponibles y el precio que le corresponde, la empresa responde desde un solo lugar, y al finalizar el servicio queda un único cargo listo para los gastos comunes, con historial de quién hizo qué.

## 3. Flujo central paso a paso

### 3.1 Flujo principal

| Paso | Quién | Qué pasa | Estado resultante |
|---|---|---|---|
| 1 | Residente | Elige edificio (si pertenece a varios), servicio, fecha y un turno disponible. Ve precio (o "A presupuestar") y forma de cobro. | — |
| 2 | Residente | Envía la solicitud. El turno queda reservado. Elegir un horario **no** confirma el servicio. | Según el servicio: Pendiente de presupuesto, Pendiente de aprobación o Pendiente de confirmación |
| 3a | Empresa | Si el servicio es a presupuestar: carga el presupuesto. El residente lo acepta o lo rechaza. | Pasa al paso siguiente del orden, o Rechazada |
| 3b | Administrador de edificio (o de empresa) | Si el servicio requiere autorización del edificio: aprueba o rechaza. | Pendiente de confirmación, o Rechazada |
| 4 | Empresa | Confirma, rechaza con motivo o propone otro horario. | Confirmada, Rechazada o Cambio propuesto |
| 4b | Residente | Si hay cambio propuesto: acepta o rechaza la propuesta. | Confirmada o vuelve a Pendiente de confirmación |
| 5 | Empresa | Asigna un trabajador cuando quiera, antes o después de confirmar. Puede cambiarlo; queda historial. | Sin cambio de estado |
| 6 | Empresa | El día del servicio lo marca En ejecución (opcional) y luego Finalizada. Si no se pudo hacer, lo marca No realizada con motivo. | En ejecución, Finalizada o No realizada |
| 7 | Sistema | Al finalizar crea un único cargo y registra el historial. | Finalizada, con cargo |

Orden de los pasos previos a la confirmación, cuando corresponden: **presupuesto, luego aprobación, luego confirmación**.

### 3.2 Ejemplo A: limpieza de barbacoa con precio fijo y sin aprobación

Edificio Torre Parque Rodó, apartamento 304. Servicio "Limpieza de barbacoa", precio fijo $1.500 para ese edificio, forma de cobro "Cargo al apartamento", sin autorización del edificio.

1. Valentina entra, toca "Solicitar servicio", elige "Limpieza de barbacoa" y el domingo 10/01.
2. Ve los turnos disponibles: 10:00, 12:00 y 16:00 (el de 14:00 no aparece porque ya está ocupado). Elige 12:00.
3. Revisa el resumen: barbacoa, domingo 10/01 12:00, $1.500, cargo al apartamento 304. Envía.
4. La solicitud queda **Pendiente de confirmación** y el turno de las 12:00 queda reservado para ella durante 24 horas. Valentina recibe el aviso "Solicitud enviada".
5. La empresa ve la solicitud nueva y la confirma. Queda **Confirmada**. Valentina recibe "Solicitud confirmada".
6. La empresa asigna a María Gómez. El estado no cambia.
7. El domingo, la empresa marca **En ejecución** y, al terminar, **Finalizada**.
8. El sistema crea un cargo de $1.500 al apartamento 304, en estado Pendiente, para el período enero 2027.

### 3.3 Ejemplo B: servicio con autorización del edificio

Edificio Rambla Pocitos. "Limpieza de barbacoa" a $1.800, y en ese edificio el servicio requiere aprobación de la administración.

1. Martín (apartamento 502) pide el sábado 09/01 a las 20:00.
2. La solicitud queda **Pendiente de aprobación**. El turno queda reservado.
3. La administración del edificio ve la solicitud en "Aprobaciones" y la aprueba. Queda **Pendiente de confirmación**.
4. La empresa confirma. Queda **Confirmada**.

Si la administración rechaza, la solicitud queda **Rechazada** con el motivo, y el turno se libera.

### 3.4 Ejemplo C: servicio con presupuesto previo

Edificio del Sur. "Reparación de bomba de agua" es un servicio a presupuestar.

1. La administración del edificio pide el servicio para el martes 12/01 a las 09:00, a cargo del edificio.
2. La solicitud queda **Pendiente de presupuesto**.
3. La empresa carga un presupuesto de $6.400 con el detalle "Cambio de sello mecánico y mano de obra". El residente o la administración que pidió recibe el aviso.
4. La administración acepta el presupuesto. El precio de la solicitud queda en $6.400.
5. Como el servicio no requiere aprobación adicional, pasa a **Pendiente de confirmación**. La empresa confirma.

Si el mismo servicio además requiriera aprobación del edificio, después de aceptar el presupuesto pasaría a **Pendiente de aprobación**, y recién después a **Pendiente de confirmación**.

### 3.5 Ejemplo D: la empresa propone otro horario

1. Jorge pide limpieza de salón para el viernes 15/01 a las 22:00. Queda Pendiente de confirmación.
2. La empresa no tiene personal a esa hora y propone el sábado 16/01 a las 10:00, con el mensaje "Ese viernes tenemos todo el equipo ocupado".
3. La solicitud queda **Cambio propuesto**. El sábado 16/01 a las 10:00 queda reservado para Jorge durante 24 horas; el viernes 22:00 sigue reservado por si la propuesta no prospera.
4. Si Jorge acepta, la solicitud queda **Confirmada** para el sábado 10:00 y el viernes 22:00 se libera.
5. Si Jorge rechaza, la solicitud vuelve a **Pendiente de confirmación** con el horario original, y la empresa decide si lo confirma o lo rechaza.
6. Si Jorge no responde en 24 horas, la solicitud queda **Vencida** y se liberan los dos horarios.

### 3.6 Ejemplo E: solicitud por teléfono o WhatsApp

Un vecino llama a la empresa para pedir la limpieza de la barbacoa. La empresa carga la solicitud desde su panel: edificio, apartamento, nombre y teléfono del vecino, servicio, fecha y hora, y origen "Teléfono" o "WhatsApp". La solicitud respeta la capacidad del turno igual que cualquier otra. Como la empresa ya habló con el vecino, puede dejarla Pendiente de confirmación o crearla directamente Confirmada (D-21).

### 3.7 Caminos alternativos

- **Rechazo**: la empresa (o la administración, en Pendiente de aprobación) rechaza con motivo obligatorio. Estado **Rechazada**. Se libera el turno.
- **Cancelación**: el residente, la administración o la empresa cancelan, indicando motivo. Estado **Cancelada**, con registro de quién canceló. Ver regla 7 sobre cargos por cancelación tardía.
- **Vencimiento**: nadie respondió dentro del plazo de reserva. Estado **Vencida**. Se libera el turno.
- **No realizada**: el servicio estaba confirmado pero no se pudo hacer (falta de acceso, ausencia u otro motivo). Estado **No realizada**.

## 4. Roles y permisos

### 4.1 Descripción de roles

**Residente**
- Se registra con el código o enlace de invitación de su edificio, indica su apartamento y queda pendiente hasta que lo aprueban la empresa o el administrador del edificio.
- Solicita servicios, responde propuestas de cambio y presupuestos, cancela sus solicitudes y ve su historial y sus cargos.
- Puede pertenecer a varios edificios, incluso de empresas distintas, con una sola cuenta (D-06). Solo ve sus propias solicitudes y cargos.

**Administrador de edificio**
- Solo ve los edificios que tiene asignados.
- Solicita servicios para el edificio, aprueba o rechaza solicitudes que requieren autorización y presupuestos de esas solicitudes, valida residentes, aprueba o rechaza gastos, consulta el calendario del edificio y descarga reportes.

**Administrador de empresa**
- Gestiona todo lo de su empresa: edificios, apartamentos, residentes, administradores de edificio, servicios, precios, horarios, bloqueos, solicitudes, trabajadores, asignaciones, cargos, cierres mensuales, reportes y configuración.
- Puede hacer, dentro de su empresa, lo que hace un administrador de edificio.

**Trabajador**
- En esta versión es un registro sin cuenta: nombre, teléfono, correo opcional, servicios que realiza, observaciones y estado activo o inactivo.
- No entra a la plataforma. La empresa le pasa los trabajos por fuera (por ejemplo, con el botón de WhatsApp).

**Superadministrador**
- Crea, edita y suspende empresas. Gestiona planes, límites, períodos de prueba y marca. Ve estadísticas globales.
- No participa en la operación diaria de las solicitudes.

### 4.2 Matriz de permisos (rol x acción)

Leyenda: **Sí** = puede; **No** = no puede; **Propios** = solo sobre sus datos; **Sus edificios** = solo edificios asignados; **Su empresa** = solo datos de su empresa.

| Acción | Residente | Admin. de edificio | Admin. de empresa | Superadmin. |
|---|---|---|---|---|
| Registrarse con código de invitación | Sí | No | No | No |
| Aprobar o rechazar residentes | No | Sus edificios | Su empresa | No |
| Crear o editar edificios y apartamentos | No | No | Su empresa | No |
| Generar o renovar código de invitación | No | Sus edificios | Su empresa | No |
| Crear administradores de edificio | No | No | Su empresa | No |
| Crear o editar servicios, precios y horarios | No | No | Su empresa | No |
| Bloquear días | No | No | Su empresa | No |
| Ver turnos disponibles | Propios (sus edificios) | Sus edificios | Su empresa | No |
| Crear solicitud desde la app | Propios | Sus edificios | Su empresa | No |
| Cargar solicitud por teléfono o WhatsApp | No | Sus edificios | Su empresa | No |
| Cargar o modificar presupuesto | No | No | Su empresa | No |
| Aceptar o rechazar presupuesto | Propios | Sus edificios (solicitudes del edificio o propias) | Su empresa, en nombre del solicitante si lo pidió por teléfono | No |
| Aprobar o rechazar solicitud (autorización del edificio) | No | Sus edificios | Su empresa | No |
| Confirmar solicitud | No | No | Su empresa | No |
| Rechazar solicitud (con motivo) | No | Sus edificios (solo en Pendiente de aprobación) | Su empresa | No |
| Proponer otro horario | No | No | Su empresa | No |
| Aceptar o rechazar propuesta de cambio | Propios | Sus edificios (solicitudes del edificio o propias) | Su empresa, en nombre del solicitante si lo pidió por teléfono | No |
| Asignar o cambiar trabajador | No | No | Su empresa | No |
| Marcar En ejecución, Finalizada o No realizada | No | No | Su empresa | No |
| Cancelar solicitud | Propias | Sus edificios | Su empresa | No |
| Ver solicitudes | Propias | Sus edificios | Su empresa | No |
| Gestionar trabajadores | No | No | Su empresa | No |
| Ver cargos | Propios | Sus edificios | Su empresa | No |
| Aprobar o rechazar cargos | No | Sus edificios | Su empresa | No |
| Marcar cargo pagado o anular cargo | No | No | Su empresa | No |
| Cerrar mes por edificio | No | No | Su empresa | No |
| Exportar gastos comunes (Excel, CSV) | No | Sus edificios | Su empresa | No |
| Crear ajustes después del cierre | No | No | Su empresa | No |
| Ver reportes | No | Sus edificios | Su empresa | No |
| Ver auditoría | No | No | Su empresa | Sí |
| Configurar empresa (país, moneda, zona horaria, plazos) | No | No | Su empresa | Sí |
| Crear, editar, suspender empresas | No | No | No | Sí |
| Gestionar planes, límites, pruebas y marca | No | No | No | Sí |
| Ver estadísticas globales | No | No | No | Sí |

Todo permiso se verifica en el servidor en cada operación, junto con la empresa a la que pertenece el dato. Ocultar un botón en la pantalla no alcanza como control.

## 5. Máquina de estados de la solicitud

### 5.1 Estados

| Estado | Tipo | Significado | ¿Ocupa el turno? |
|---|---|---|---|
| Pendiente de presupuesto | En curso | El servicio no tiene precio fijo. La empresa debe cargar un presupuesto y el solicitante aceptarlo o rechazarlo. | Sí, hasta que vence la reserva |
| Pendiente de aprobación | En curso | El servicio requiere autorización del edificio. Falta que apruebe la administración o la empresa. | Sí, hasta que vence la reserva |
| Pendiente de confirmación | En curso | Espera que la empresa confirme, rechace o proponga otro horario. | Sí, hasta que vence la reserva |
| Cambio propuesto | En curso | La empresa propuso otra fecha u hora. Espera respuesta del solicitante. | Sí: el turno original y el propuesto |
| Confirmada | En curso | La empresa confirmó. El servicio está agendado. | Sí |
| En ejecución | En curso | El servicio se está realizando. | Sí |
| Finalizada | Final | El servicio se realizó. Se genera el cargo. | No (ya pasó) |
| Rechazada | Final | La empresa o la administración rechazó la solicitud. Motivo obligatorio. | No |
| Cancelada | Final | Alguien canceló. Se registra quién y el motivo. | No |
| Vencida | Final | Nadie respondió dentro del plazo de reserva, o el turno pasó sin confirmarse. | No |
| No realizada | Final | Estaba confirmada pero no se pudo hacer: falta de acceso, ausencia u otro motivo. | No |

### 5.2 Estado inicial

Al enviar la solicitud, el servidor calcula el estado inicial con la configuración del servicio en ese edificio, en este orden:

1. Si el precio es **a presupuestar**: **Pendiente de presupuesto**.
2. Si no, y el servicio **requiere autorización del edificio**: **Pendiente de aprobación**.
3. Si no: **Pendiente de confirmación**.

Excepción: una solicitud cargada por la empresa puede crearse directamente **Confirmada** si no está a presupuestar y no requiere aprobación (D-21).

### 5.3 Tabla de transiciones válidas

Cualquier cambio de estado que no esté en esta tabla es rechazado por el servidor con un mensaje claro, y no modifica nada.

| # | Estado origen | Acción | Quién puede | Estado destino | Efectos |
|---|---|---|---|---|---|
| T1 | (nueva) | Enviar solicitud | Residente aprobado, Admin. de edificio, Admin. de empresa | Estado inicial (5.2) | Reserva el turno si hay capacidad. Congela precio (si es fijo), forma de cobro y condiciones. Registra origen. Inicia plazo de reserva. Notifica a la empresa (solicitud nueva) y al residente (enviada). Si requiere aprobación, notifica al admin. de edificio. |
| T2 | (nueva) | Cargar solicitud y confirmarla directamente | Admin. de empresa | Confirmada | Solo si no está a presupuestar ni requiere aprobación. Verifica capacidad. |
| T3 | Pendiente de presupuesto | Cargar presupuesto | Admin. de empresa | Pendiente de presupuesto | Guarda importe y detalle. Reinicia el plazo de reserva (espera respuesta del solicitante). Notifica al solicitante. |
| T4 | Pendiente de presupuesto | Aceptar presupuesto | Solicitante (o Admin. de empresa en su nombre si fue por teléfono o WhatsApp) | Pendiente de aprobación si requiere autorización; si no, Pendiente de confirmación | El importe presupuestado pasa a ser el precio de la solicitud. Reinicia el plazo de reserva. Notifica a la empresa. |
| T5 | Pendiente de presupuesto | Rechazar presupuesto | Solicitante (o Admin. de empresa en su nombre) | Rechazada | Motivo obligatorio. Libera el turno. Notifica a la empresa. |
| T6 | Pendiente de aprobación | Aprobar solicitud | Admin. de edificio, Admin. de empresa | Pendiente de confirmación | Registra quién autorizó y cuándo. Reinicia el plazo de reserva. Notifica a la empresa y al residente. |
| T7 | Pendiente de aprobación | Rechazar solicitud | Admin. de edificio, Admin. de empresa | Rechazada | Motivo obligatorio. Libera el turno. Notifica al residente. |
| T8 | Pendiente de confirmación | Confirmar | Admin. de empresa | Confirmada | El turno queda ocupado de forma definitiva. Notifica al residente. |
| T9 | Pendiente de confirmación, Pendiente de presupuesto | Rechazar | Admin. de empresa | Rechazada | Motivo obligatorio. Libera el turno. Notifica al residente. |
| T10 | Pendiente de confirmación | Proponer otro horario | Admin. de empresa | Cambio propuesto | El nuevo turno debe estar disponible y queda reservado por el plazo de propuesta (24 h). El turno original sigue reservado. Notifica al residente. |
| T11 | Cambio propuesto | Aceptar propuesta | Solicitante (o Admin. de empresa en su nombre) | Confirmada | La fecha y hora pasan a ser las propuestas. Libera el turno original. Notifica a la empresa. |
| T12 | Cambio propuesto (venía de Pendiente de confirmación) | Rechazar propuesta | Solicitante (o Admin. de empresa en su nombre) | Pendiente de confirmación | Libera el turno propuesto. Mantiene el original. Reinicia el plazo de reserva. Notifica a la empresa (D-15). |
| T13 | Cambio propuesto (venía de Pendiente de confirmación) | Vence la propuesta sin respuesta | Sistema | Vencida | Libera el turno original y el propuesto. Notifica al residente y a la empresa (D-16). |
| T21 | Cambio propuesto (venía de Confirmada) | Vence la propuesta sin respuesta | Sistema | Confirmada | La solicitud sigue Confirmada en el horario original. Libera el turno propuesto. Marca la propuesta como vencida. Notifica al residente y a la empresa (D-16). |
| T14 | Pendiente de presupuesto, Pendiente de aprobación, Pendiente de confirmación | Vence la reserva sin respuesta, o llega la hora del turno sin confirmarse | Sistema | Vencida | Libera el turno. Notifica al residente y a la empresa. |
| T15 | Pendiente de presupuesto, Pendiente de aprobación, Pendiente de confirmación, Cambio propuesto, Confirmada | Cancelar | Residente (propias), Admin. de edificio (sus edificios), Admin. de empresa | Cancelada | Motivo obligatorio. Registra quién canceló. Libera los turnos. Si estaba Confirmada y se cancela con menos anticipación que el plazo de cancelación sin cargo (menos de 24 h antes), la empresa decide si genera cargo (8.4). Notifica a la empresa si canceló otro, y al residente si canceló la empresa. |
| T16 | Confirmada | Marcar en ejecución | Admin. de empresa | En ejecución | Registra la hora de inicio. |
| T17 | Confirmada, En ejecución | Finalizar | Admin. de empresa | Finalizada | Registra la hora de fin. Crea un único cargo (8.3). Notifica al residente. |
| T18 | Confirmada, En ejecución | Marcar no realizada | Admin. de empresa | No realizada | Motivo obligatorio (falta de acceso, ausencia, otro). La empresa decide si genera cargo (D-19). Notifica al residente. |
| T19 | Confirmada | Proponer otro horario | Admin. de empresa | Cambio propuesto | Igual que T10. Si se rechaza la propuesta, vuelve a Confirmada con el horario original (D-15). |
| T20 | Cambio propuesto (venía de Confirmada) | Rechazar propuesta | Solicitante | Confirmada | Libera el turno propuesto y mantiene el original. |

Asignar o cambiar un trabajador no cambia el estado de la solicitud; se registra en el historial de asignaciones.

Los estados finales (Finalizada, Rechazada, Cancelada, Vencida, No realizada) no tienen salida. Una corrección posterior de importes se hace con ajustes sobre el cargo, no cambiando la solicitud.

### 5.4 Diagrama

```mermaid
stateDiagram-v2
    [*] --> PendienteDePresupuesto: enviar (a presupuestar)
    [*] --> PendienteDeAprobacion: enviar (requiere aprobación)
    [*] --> PendienteDeConfirmacion: enviar (precio fijo, sin aprobación)
    [*] --> Confirmada: carga la empresa y confirma

    PendienteDePresupuesto --> PendienteDeAprobacion: acepta presupuesto (requiere aprobación)
    PendienteDePresupuesto --> PendienteDeConfirmacion: acepta presupuesto (sin aprobación)
    PendienteDePresupuesto --> Rechazada: rechaza presupuesto / rechaza empresa

    PendienteDeAprobacion --> PendienteDeConfirmacion: aprueba edificio
    PendienteDeAprobacion --> Rechazada: rechaza edificio

    PendienteDeConfirmacion --> Confirmada: confirma empresa
    PendienteDeConfirmacion --> Rechazada: rechaza empresa
    PendienteDeConfirmacion --> CambioPropuesto: propone otro horario

    CambioPropuesto --> Confirmada: acepta propuesta
    CambioPropuesto --> PendienteDeConfirmacion: rechaza propuesta (venía de pendiente)
    CambioPropuesto --> Confirmada: rechaza propuesta (venía de confirmada)
    CambioPropuesto --> Vencida: vence propuesta (venia de pendiente)
    CambioPropuesto --> Confirmada: vence propuesta (venia de confirmada)

    Confirmada --> CambioPropuesto: propone otro horario
    Confirmada --> EnEjecucion: inicia
    Confirmada --> Finalizada: finaliza
    EnEjecucion --> Finalizada: finaliza
    Confirmada --> NoRealizada: no se pudo hacer
    EnEjecucion --> NoRealizada: no se pudo hacer

    PendienteDePresupuesto --> Vencida: vence reserva
    PendienteDeAprobacion --> Vencida: vence reserva
    PendienteDeConfirmacion --> Vencida: vence reserva

    PendienteDePresupuesto --> Cancelada: cancela
    PendienteDeAprobacion --> Cancelada: cancela
    PendienteDeConfirmacion --> Cancelada: cancela
    CambioPropuesto --> Cancelada: cancela
    Confirmada --> Cancelada: cancela

    Finalizada --> [*]
    Rechazada --> [*]
    Cancelada --> [*]
    Vencida --> [*]
    NoRealizada --> [*]
```

### 5.5 Historial y línea de tiempo

Cada cambio de estado, asignación, presupuesto y propuesta queda en el historial de la solicitud con fecha y hora, usuario, estado anterior, estado nuevo y motivo o comentario. El residente ve ese historial como línea de tiempo en el detalle de su solicitud, por ejemplo:

- 03/01 18:42 — Solicitud enviada por Valentina (apartamento 304).
- 03/01 19:10 — Confirmada por Limpieza del Este.
- 03/01 19:12 — Trabajador asignado: María Gómez.
- 10/01 12:05 — En ejecución.
- 10/01 13:40 — Finalizada. Cargo de $1.500 al apartamento 304.

## 6. Reglas de negocio

Los plazos son valores iniciales que cada empresa puede cambiar en su configuración.

| # | Regla | Valor por defecto |
|---|---|---|
| R1 | Elegir un horario no confirma el servicio. Solo la empresa confirma. | — |
| R2 | Una solicitud pendiente (de presupuesto, de aprobación o de confirmación) reserva el turno durante un plazo. Si nadie responde, vence y el turno se libera. El plazo se reinicia cada vez que la solicitud avanza de etapa o vuelve de una propuesta rechazada (D-14). En ningún caso la reserva dura más allá de la hora de inicio del turno. | 24 horas por etapa |
| R3 | Dos solicitudes nunca pueden superar la capacidad de un turno, aunque se envíen al mismo tiempo. El control se hace en el servidor dentro de una transacción (ver [TECNICO.md](TECNICO.md), sección 5). | Capacidad 1 por turno |
| R4 | Una propuesta de cambio reserva el nuevo horario durante un plazo. El solicitante la acepta o la rechaza. Si no responde, la solicitud vence. | 24 horas |
| R5 | Se puede confirmar sin asignar trabajador. La asignación se puede cambiar y conserva su historial. | — |
| R6 | Al asignar, si el trabajador ya tiene otro trabajo que se superpone en horario, el sistema avisa. Es una advertencia: la empresa puede asignar igual, y queda registrado (D-22). Un trabajador inactivo o que no realiza ese servicio no se puede asignar. | — |
| R7 | El residente puede cancelar sin cargo hasta cierto tiempo antes del inicio. Si cancela después, y la solicitud estaba Confirmada, la empresa decide si genera un cargo y por qué importe (hasta el precio de la solicitud). Si la empresa o la administración cancelan, no se genera cargo (D-18). Cancelar una solicitud que todavía no estaba confirmada nunca genera cargo. | 24 horas antes |
| R8 | El precio queda guardado al enviar la solicitud. Los cambios de tarifa posteriores no afectan solicitudes anteriores. En servicios a presupuestar, el precio queda guardado cuando el solicitante acepta el presupuesto. | — |
| R9 | El precio puede variar por edificio. Ejemplo: edificio A $1.500, edificio B $2.000, edificio C con presupuesto previo. También pueden variar por edificio la forma de cobro y si requiere aprobación. | — |
| R10 | La empresa puede cargar solicitudes recibidas por teléfono o WhatsApp, indicando apartamento, nombre y teléfono del vecino aunque no tenga cuenta. El administrador de edificio también puede cargar solicitudes de su edificio. | — |
| R11 | Un edificio puede trabajar con varias empresas, pero cada empresa ve solo sus propios datos, incluidos sus residentes, solicitudes y cargos de ese edificio. | — |
| R12 | Los registros con historial (edificios, apartamentos, servicios, trabajadores, usuarios) se desactivan, no se borran. Los desactivados no aparecen para nuevas operaciones, pero siguen visibles en el historial. | — |
| R13 | Un residente solo puede solicitar servicios si su membresía en ese edificio está aprobada. | — |
| R14 | Solo se pueden pedir turnos que el sistema muestre como disponibles: dentro del horario del servicio, con capacidad libre, en días no bloqueados, con la anticipación mínima y dentro del horizonte de reserva. | Anticipación mínima 2 horas; horizonte 30 días |
| R15 | Toda transición de estado pasa por la tabla de 5.3. El servidor rechaza cualquier otra. | — |
| R16 | Rechazar, cancelar y marcar no realizada exigen motivo. | — |
| R17 | Al finalizar se crea exactamente un cargo por solicitud. Finalizar dos veces no crea dos cargos. Para finalizar hace falta un trabajador asignado y la fecha y hora real de realización. No se puede finalizar antes del día del servicio. | — |
| R20 | Las fechas y horas se muestran en la zona horaria de la empresa, con el formato `mar 5 ene, 10:00`. | — |
| R21 | Si la administración del edificio carga el pedido, la solicitud queda aprobada y pasa a la empresa. Si el servicio es a presupuestar, primero sigue el presupuesto. | — |
| R22 | Cada edificio define si el pedido es solo solicitud (día, franja opcional y nota; la empresa pone la hora al confirmar) o con calendario. También define si piden los residentes o solo la administración. | — |
| R23 | Cada servicio define los días de la semana en que se presta. Esos días se respetan en el calendario y en la modalidad solo solicitud. | — |
| R18 | Si una empresa es suspendida por el superadministrador, sus usuarios no pueden operar; los datos se conservan. | — |
| R19 | Los límites del plan (cantidad de edificios y de usuarios activos) se controlan al crear. Si se alcanza el límite, se muestra un mensaje que indica cuál es el límite. | Según plan |

## 7. Calendarios y disponibilidad

### 7.1 Qué define la disponibilidad

| Elemento | Dónde se configura | Ejemplo |
|---|---|---|
| Horario semanal del servicio | Por servicio, con opción de horario propio para un edificio (D-12) | Limpieza de barbacoa: lunes a domingo de 08:00 a 22:00 |
| Duración del servicio | Por servicio | 2 horas |
| Intervalo entre inicios de turno | Por servicio; si no se define, es igual a la duración | 2 horas |
| Capacidad del turno | Por servicio: cuántos trabajos de ese servicio puede hacer la empresa al mismo tiempo, sumando todos sus edificios (D-10) | 2 equipos |
| Capacidad por edificio | Por servicio y edificio: cuántas solicitudes del mismo edificio pueden coincidir en un turno | 1 (hay una sola barbacoa) |
| Días de trabajo | Por servicio: qué días de la semana se presta | Lunes a viernes |
| Días bloqueados | Por empresa: toda la empresa, un servicio o un edificio | 01/01 feriado; 15/02 mantenimiento de la barbacoa de Rambla Pocitos |
| Anticipación mínima | Por empresa | 2 horas |
| Horizonte de reserva | Por empresa | 30 días |

### 7.2 Cómo se calculan los turnos

Para un servicio, un edificio y una fecha:

1. Se toma el horario semanal que corresponde a ese día (el propio del edificio si existe; si no, el del servicio).
2. Se generan los inicios de turno desde la hora de apertura, avanzando según el intervalo, mientras el turno completo (inicio + duración) termine antes o a la hora de cierre. Ejemplo: de 08:00 a 22:00, duración 2 horas, intervalo 2 horas: 08:00, 10:00, 12:00, 14:00, 16:00, 18:00 y 20:00.
3. Se descarta la fecha si está bloqueada para la empresa, para ese servicio o para ese edificio.
4. Se descartan los turnos que empiezan antes de "ahora + anticipación mínima" o después del horizonte de reserva. Todo se calcula en la zona horaria de la empresa.
5. Para cada turno se calcula la ocupación:
   - **Ocupación de la empresa**: cantidad de solicitudes de ese servicio, en todos los edificios de la empresa, que ocupan ese turno. Una solicitud ocupa el turno si está Confirmada, En ejecución, en un estado pendiente con reserva vigente, o si es el turno propuesto de un Cambio propuesto vigente. Los turnos se consideran ocupados durante toda la duración del servicio, así que dos turnos que se superponen compiten por la misma capacidad (D-11).
   - **Ocupación del edificio**: lo mismo, contando solo las solicitudes de ese edificio.
6. El turno está disponible si la ocupación de la empresa es menor que la capacidad del turno **y** la ocupación del edificio es menor que la capacidad por edificio.
7. Las reservas vencidas no cuentan, aunque el proceso automático todavía no las haya marcado como Vencidas.

### 7.3 Reservas temporales

- Al enviar una solicitud, el turno queda reservado durante el plazo de reserva (24 horas por defecto).
- Al proponer un cambio, el nuevo turno queda reservado durante el plazo de propuesta (24 horas por defecto), y el original sigue reservado.
- La reserva termina cuando la solicitud se confirma (pasa a ocupación definitiva), se rechaza, se cancela o vence.
- Un proceso automático marca como Vencidas las solicitudes cuya reserva venció, para que el estado visible sea correcto y se envíen los avisos. La disponibilidad no depende de ese proceso, porque las reservas vencidas ya no se cuentan (7.2, punto 7).

### 7.4 Concurrencia

Si dos residentes envían al mismo tiempo una solicitud para el último lugar de un turno, solo uno lo consigue. El otro recibe el mensaje: "Ese horario se acaba de ocupar. Elegí otro turno." El mismo control se aplica al proponer un cambio de horario y al cargar una solicitud manual. El mecanismo técnico está en [TECNICO.md](TECNICO.md), sección 5.

### 7.5 Calendario del residente

- Muestra solo turnos realmente disponibles, según las reglas de 7.2.
- Primero elige el día (los días sin turnos aparecen deshabilitados) y después el turno.
- No muestra quién ocupa los otros turnos.

### 7.6 Calendario de la empresa

- Vistas de día, semana y mes.
- Cada solicitud se muestra con el color de su estado (10.6).
- Filtros por trabajador (incluye "Sin asignar") y por edificio, y opcionalmente por servicio.
- Desde el calendario se abre el detalle de la solicitud para confirmar, asignar, proponer cambio o finalizar.
- Muestra también los días bloqueados.

### 7.7 Calendario del administrador de edificio

- Vista de semana y mes con las solicitudes de sus edificios para esa empresa, con colores por estado.
- Solo lectura, salvo abrir el detalle para aprobar o rechazar lo que le corresponde.

## 8. Cobros y gastos comunes

### 8.1 Dos conceptos separados

**Precio**: cómo se determina el importe.
- **Fijo**: hay un importe definido para el servicio, que puede variar por edificio.
- **Presupuesto previo**: el importe se define con un presupuesto que el solicitante acepta.

**Forma de cobro**: quién paga y cómo se cobra.

| Forma de cobro | Significado | ¿Entra en la exportación de gastos comunes? |
|---|---|---|
| Pago particular | El residente le paga directamente a la empresa, fuera de la plataforma. | No |
| Cargo al apartamento | Se cobra al apartamento del solicitante junto con sus gastos comunes. | Sí |
| Cargo a la administración | Lo paga la administración del edificio (por ejemplo, servicios pedidos por ella). | Sí |
| Gastos comunes | Se reparte entre todos los copropietarios como gasto común del edificio. | Sí |

La forma de cobro se define por servicio y puede cambiar por edificio. Se muestra al residente antes de enviar la solicitud y queda guardada en ella.

EDILO no cobra dinero en esta versión: registra, aprueba y exporta los cargos. El cobro lo hace la administración o la empresa por sus medios.

### 8.2 Ejemplo

Un residente del apartamento 502 pide limpieza de barbacoa para el 15/01. Antes de enviar ve:

- Servicio: Limpieza de barbacoa
- Fecha: viernes 15/01, 20:00
- Importe: $1.500
- Forma de cobro: Cargo al apartamento 502

### 8.3 El cargo

Al finalizar una solicitud, el sistema crea **un único cargo** con:

- Importe (el precio guardado en la solicitud).
- Edificio y apartamento (el apartamento puede estar vacío si es un cargo a la administración o a gastos comunes).
- Servicio y fecha de realización.
- Solicitante.
- Autorización (quién aprobó la solicitud o el gasto, si hubo).
- Forma de cobro.
- Período (mes de la fecha de realización, en la zona horaria de la empresa).
- Estado.

Estados del cargo:

| Estado | Significado | Quién lo cambia |
|---|---|---|
| Pendiente | Recién creado, falta revisión. | Sistema (al crearlo) |
| Aprobado | Revisado y aceptado para cobro. | Admin. de edificio o Admin. de empresa |
| Exportado | Incluido en una exportación de gastos comunes. | Sistema (al exportar) o Admin. de empresa |
| Pagado | Cobrado. | Admin. de empresa |
| Anulado | No corresponde cobrarlo. Motivo obligatorio. | Admin. de edificio (rechaza el gasto, antes del cierre) o Admin. de empresa |

Transiciones: Pendiente a Aprobado, Pendiente a Anulado, Aprobado a Exportado, Aprobado a Pagado, Exportado a Pagado, Aprobado o Exportado a Anulado (solo antes del cierre). Un cargo de pago particular puede pasar de Aprobado a Pagado sin exportarse.

**Sin duplicados**: una solicitud tiene como máximo un cargo. Lo garantiza una restricción única en la base de datos.

### 8.4 Cargos por cancelación tardía o servicio no realizado

- Si una solicitud Confirmada se cancela con menos tiempo que el plazo de cancelación sin cargo, o se marca No realizada, la empresa ve la opción "Generar cargo" con el importe (por defecto, el precio de la solicitud, editable hacia abajo) y un motivo.
- Si la empresa decide no cobrar, no se crea cargo.
- Ese cargo sigue el mismo ciclo que los demás.

### 8.5 Cierre mensual por edificio

1. La empresa elige edificio y mes.
2. Ve los cargos del período con su estado. Si hay cargos Pendientes, el sistema avisa y permite cerrar igual. Esos cargos quedan bloqueados como Pendientes; si se aprueban después del cierre, el importe se incorpora al primer período abierto de ese edificio como ajuste, sin modificar el cargo original (D-25).
3. Al cerrar, los cargos de ese edificio y período quedan bloqueados: no se pueden modificar ni anular.
4. El cierre registra quién cerró y cuándo.

### 8.6 Ajustes después del cierre

Después del cierre, las correcciones se hacen con un **ajuste**, sin modificar el cargo original:

- El ajuste indica el cargo original (o el edificio y apartamento si no hay cargo), el importe (positivo para cobrar más, negativo para devolver), el motivo y el período en que se aplica (el primer período abierto de ese edificio).
- Ejemplo: en enero se cobró $1.800 al apartamento 502 por una limpieza que se había anulado. En febrero se carga un ajuste de -$1.800 con motivo "Servicio anulado, cobrado por error".
- Los ajustes aparecen en la exportación del período en que se aplican.

### 8.7 Exportación a Excel y CSV

- Se exporta por edificio y mes, o por empresa y mes con todos sus edificios.
- Columnas: edificio, apartamento, residente solicitante, servicio, fecha de realización, importe, forma de cobro, estado del cargo, quién autorizó, tipo (cargo o ajuste) y motivo (en ajustes).
- Incluye solo las formas de cobro que van a gastos comunes (8.1) y excluye los cargos anulados.
- Formatos: Excel (.xlsx) y CSV (separado por punto y coma, con codificación UTF-8 para que Excel muestre bien los acentos).
- Al exportar, los cargos Aprobados pasan a Exportado.
- La exportación la descargan la empresa y el administrador del edificio. EDILO no la envía sola a nadie.

## 9. Notificaciones

Canales: **dentro de la aplicación** (campana con avisos no leídos) y **correo electrónico**. Además, en el detalle de una solicitud hay un botón para **abrir WhatsApp** con un mensaje preparado; no se integra la API de WhatsApp.

### 9.1 Eventos, destinatarios y canales

| Evento | Residente / solicitante | Admin. de empresa | Admin. de edificio | App | Correo |
|---|---|---|---|---|---|
| Solicitud enviada | Sí | Sí (solicitud nueva) | Sí, si requiere aprobación | Sí | Sí |
| Presupuesto cargado | Sí | — | Sí, si es solicitud del edificio | Sí | Sí |
| Presupuesto aceptado o rechazado | — | Sí | — | Sí | Sí |
| Solicitud aprobada por el edificio | Sí | Sí | — | Sí | Sí |
| Solicitud confirmada | Sí | — | — | Sí | Sí |
| Solicitud rechazada | Sí | — | Sí, si es solicitud del edificio | Sí | Sí |
| Cambio propuesto | Sí | — | — | Sí | Sí |
| Respuesta a una propuesta (aceptada o rechazada) | — | Sí | — | Sí | Sí |
| Solicitud cancelada | Sí, si no la canceló él | Sí | Sí, si es solicitud del edificio | Sí | Sí |
| Solicitud próxima a realizarse (recordatorio) | Sí | — | — | Sí | Sí |
| Solicitud finalizada | Sí | — | — | Sí | Sí |
| Solicitud no realizada | Sí | — | — | Sí | Sí |
| Solicitud vencida | Sí | Sí (sin responder) | — | Sí | Sí |
| Solicitud sin responder (aviso antes de que venza) | — | Sí | Sí, si espera su aprobación | Sí | Sí |
| Residente pendiente de aprobación | — | Sí | Sí | Sí | Sí |
| Residente aprobado o rechazado | Sí | — | — | Sí | Sí |
| Cargo aprobado o anulado | Sí | — | — | Sí | No |

El recordatorio de solicitud próxima se envía 24 horas antes del inicio (configurable). El aviso de solicitud sin responder se envía cuando pasó la mitad del plazo de reserva (configurable).

Si el envío de correo falla o no hay correo configurado, la notificación dentro de la aplicación se crea igual y el fallo queda registrado (D-28).

### 9.2 Botón de WhatsApp

- Aparece en el detalle de la solicitud, para la empresa y el administrador de edificio, si hay un teléfono cargado.
- Abre WhatsApp (web o app) con el número y un mensaje preparado que la persona puede editar antes de enviar.
- Ejemplos de mensaje:
  - Confirmación: "Hola Valentina, te confirmamos la limpieza de barbacoa en Torre Parque Rodó, apartamento 304, para el domingo 10/01 a las 12:00. Precio: $1.500."
  - Propuesta: "Hola Jorge, no podemos hacer la limpieza del salón el viernes 15/01 a las 22:00. Te proponemos el sábado 16/01 a las 10:00. Podés aceptarla o rechazarla en EDILO."
  - Al trabajador: "Hola María, tenés asignada limpieza de barbacoa en Rambla Pocitos el sábado 09/01 a las 20:00. Dirección: Rambla Rep. del Perú 1245."

## 10. Pantallas por rol

Criterios comunes a todas las pantallas:

- **Carga**: indicador visible mientras se cargan datos; los botones de acción se deshabilitan mientras se envían para evitar dobles envíos.
- **Estado vacío**: mensaje que explica qué falta y ofrece la acción siguiente. Ejemplo: "Todavía no tenés solicitudes. Pedí tu primer servicio." con botón "Solicitar servicio".
- **Errores**: mensajes en español que dicen qué pasó y qué hacer. Ejemplo: "Ese horario se acaba de ocupar. Elegí otro turno." Nunca códigos técnicos.
- **Confirmación**: antes de rechazar, cancelar, finalizar, anular un cargo, cerrar un mes, desactivar un registro o suspender una empresa, se pide confirmación y, cuando corresponde, el motivo.
- Sin botones que no funcionen.

### 10.1 Residente (celular primero)

Objetivo: pedir una limpieza en menos de un minuto. Con un solo edificio y el último servicio usado preseleccionado, alcanza con elegir día, turno y enviar (D-31).

| Pantalla | Qué ve | Qué hace |
|---|---|---|
| Registro por invitación | Nombre del edificio, formulario: nombre, correo, teléfono, apartamento, contraseña | Se registra y queda pendiente. Ve "Tu registro está pendiente de aprobación". |
| Ingreso | Correo y contraseña, "Olvidé mi contraseña" | Entra. Si pertenece a varios edificios, elige con cuál trabajar. |
| Inicio | Edificio actual, próxima solicitud confirmada, solicitudes que esperan su respuesta (propuesta o presupuesto), avisos sin leer, botón grande "Solicitar servicio" | Abre la solicitud pendiente de respuesta o empieza una nueva. |
| Solicitar servicio | Paso 1: servicio (con precio o "A presupuestar"). Paso 2: día y turno, solo disponibles. Paso 3: resumen con fecha, hora, importe, forma de cobro y apartamento. | Envía la solicitud. Ve la confirmación de envío: "Solicitud enviada. La empresa la tiene que confirmar." |
| Mis solicitudes | Lista separada en "Activas" e "Historial", con estado en color | Abre el detalle. |
| Detalle de solicitud | Datos, estado, precio, forma de cobro, trabajador asignado (nombre), línea de tiempo. Propuesta de cambio o presupuesto con botones Aceptar y Rechazar. | Acepta o rechaza propuesta o presupuesto, cancela (con motivo; si es cancelación tardía, avisa que la empresa puede cobrar). |
| Cargos | Cargos de sus solicitudes por mes, con importe, forma de cobro y estado | Consulta. |
| Avisos | Lista de notificaciones | Abre la solicitud relacionada. |
| Perfil | Nombre, teléfono, correo, edificios y apartamentos, cambiar contraseña, cerrar sesión | Edita sus datos y cambia la contraseña. |

### 10.2 Administrador de empresa (escritorio primero, usable en celular)

| Pantalla | Qué ve | Qué hace |
|---|---|---|
| Resumen del día | Trabajos de hoy y de mañana, solicitudes por responder, propuestas esperando respuesta, residentes pendientes, cargos pendientes de aprobar | Entra directo a cada pendiente. |
| Solicitudes | Tabla con filtros por estado, edificio, servicio, fecha y trabajador. Marca las que están por vencer. | Abre el detalle; crea una solicitud manual. |
| Detalle de solicitud | Todos los datos, historial, asignación actual e historial de asignaciones | Confirma, rechaza con motivo, propone otro horario, carga presupuesto, aprueba en nombre del edificio, asigna o cambia trabajador (con aviso de superposición), marca en ejecución, finaliza, marca no realizada, cancela, decide cargo por cancelación tardía, abre WhatsApp. |
| Nueva solicitud manual | Edificio, apartamento, nombre y teléfono del vecino (o residente existente), servicio, día, turno, origen (teléfono, WhatsApp, otro) | Crea la solicitud, pendiente o confirmada. |
| Calendario | Día, semana, mes; colores por estado; filtros por trabajador y edificio; días bloqueados | Abre solicitudes, bloquea o desbloquea días. |
| Edificios | Lista de edificios con cantidad de apartamentos, residentes pendientes y código de invitación | Crea y edita edificios y apartamentos, genera enlace y código o QR de invitación, crea administradores de edificio, desactiva edificios. |
| Edificio (detalle) | Apartamentos, residentes (pendientes, aprobados), administradores, servicios habilitados con precio, forma de cobro y aprobación | Aprueba residentes, configura servicios por edificio. |
| Servicios y precios | Servicios con duración, precio base, tipo de precio, forma de cobro, si requiere aprobación, horarios y capacidad | Crea y edita servicios, precios por edificio, horarios, bloqueos. |
| Trabajadores | Lista con servicios que realiza y estado | Crea, edita, desactiva trabajadores. |
| Gastos comunes | Cargos por edificio y mes, con estado; cierres realizados; ajustes | Aprueba o anula cargos, marca pagados, cierra el mes, crea ajustes, exporta Excel y CSV. |
| Reportes | Servicios por período, por edificio, por servicio y por estado; importes por forma de cobro | Filtra y exporta. |
| Configuración | Datos de la empresa, país, moneda, zona horaria, plazos (reserva, propuesta, cancelación, anticipación, horizonte, recordatorios), logo y colores, usuarios de la empresa | Edita y guarda. Los cambios de plazos y precios quedan auditados. |
| Auditoría | Registro de cambios en confirmaciones, rechazos, asignaciones, horarios, precios y cargos, con usuario, fecha, valor anterior y nuevo | Consulta y filtra. |

### 10.3 Administrador de edificio

| Pantalla | Qué ve | Qué hace |
|---|---|---|
| Aprobaciones | Solicitudes de sus edificios en Pendiente de aprobación, y presupuestos de solicitudes del edificio que esperan respuesta | Aprueba o rechaza con motivo; acepta o rechaza presupuestos. |
| Solicitudes | Solicitudes de sus edificios con filtros | Abre el detalle, solicita un servicio para el edificio, carga una solicitud recibida de un vecino, cancela. |
| Calendario | Semana y mes de sus edificios | Consulta. |
| Residentes | Residentes pendientes y aprobados, con apartamento | Aprueba o rechaza, desactiva, comparte el código de invitación. |
| Cargos | Cargos de sus edificios por mes | Aprueba o rechaza gastos. |
| Reportes | Resumen mensual por edificio | Descarga Excel y CSV. |

### 10.4 Superadministrador

| Pantalla | Qué ve | Qué hace |
|---|---|---|
| Empresas | Lista con plan, estado (prueba, activa, suspendida), edificios y usuarios usados contra el límite | Crea una empresa con su primer administrador, edita, suspende o reactiva. |
| Empresa (detalle) | Datos, plan, fechas de prueba, límites particulares, marca y dominio | Cambia plan, extiende prueba, ajusta límites, configura marca. |
| Planes | Planes Estándar y Premium con límites | Edita límites. |
| Marca | Logo, colores, nombre comercial, icono, pantalla de bienvenida, dominio propio | Configura la marca de cada empresa según su plan. |
| Estadísticas | Cantidad de empresas por estado, solicitudes por mes, servicios más pedidos, edificios activos | Consulta. |

### 10.5 Acceso

- Ingreso con correo y contraseña.
- Recuperación de contraseña por correo.
- Alta del primer superadministrador en la instalación, una sola vez.
- Entrada al Modo demo desde la pantalla de ingreso, con selector de perfil.

### 10.6 Colores por estado

| Estado | Color sugerido |
|---|---|
| Pendiente de presupuesto | Violeta |
| Pendiente de aprobación | Naranja |
| Pendiente de confirmación | Ámbar |
| Cambio propuesto | Celeste |
| Confirmada | Azul marino |
| En ejecución | Azul |
| Finalizada | Verde |
| Rechazada | Rojo |
| Cancelada | Gris |
| Vencida | Gris oscuro |
| No realizada | Marrón |

El color siempre va acompañado del nombre del estado, para que no dependa solo del color.

## 11. Diseño

- Aspecto profesional, claro y propio, no de plantilla genérica.
- Se mantiene como base el diseño actual de la demo: azul marino (#0B1F3A) y blanco, tipografía Plus Jakarta Sans, iconos lucide (D-30). Cada empresa puede aplicar su logo y colores según su plan.
- Celular primero para residentes: botones grandes, poco texto, pasos cortos. Escritorio para empresas: tablas, filtros y calendario con más densidad.
- Interfaz en español. Fechas, horas e importes con el formato del país, la moneda y la zona horaria de la empresa.

## 12. Datos de demostración

Entorno separado dentro de la misma aplicación, marcado como demo y aislado de los datos reales (D-29).

- **2 empresas**: "Limpieza del Este" (plan Premium, con marca propia) y "Limpieza del Sur" (plan Estándar).
- **3 edificios**: Rambla Pocitos y Torre Parque Rodó (Limpieza del Este), Edificio del Sur (Limpieza del Sur). Rambla Pocitos requiere aprobación para la limpieza de barbacoa.
- **Apartamentos**: varios por edificio (por ejemplo, 101, 210, 301, 304, 502, 801, 1102).
- **Servicios con precios distintos**: limpieza de barbacoa (A $1.800, B $1.500, C $1.600), limpieza de salón, jardinería, mantenimiento de piscina y reparación con presupuesto previo.
- **Trabajadores**: al menos 3, uno inactivo.
- **Solicitudes en los 11 estados**, incluidas una con propuesta vigente, una con presupuesto cargado, una cancelada tarde con cargo y una cargada por teléfono.
- **Cargos** en todos los estados, un mes cerrado y un ajuste.
- **Un usuario de prueba por rol**: superadministrador, administrador de cada empresa, administrador de edificio, residente aprobado y residente pendiente.
- **Reiniciar la demo**: botón que borra y vuelve a crear solo los datos de demostración.

## 13. Fuera de alcance de esta versión

- Pagos online y pasarelas de pago.
- Facturación electrónica.
- Acceso de trabajadores a la plataforma.
- Aplicaciones publicadas en tiendas (la PWA cubre la instalación en el celular).
- Integraciones externas (sistemas de administración de edificios, API de WhatsApp, calendarios externos).
- Fotos de evidencia y calificación del servicio, que estaban en la especificación anterior (D-33).

La estructura de datos deja lugar para estas funciones, pero no se muestran botones que no funcionen.
