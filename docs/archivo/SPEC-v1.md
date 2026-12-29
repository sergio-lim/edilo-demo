# EDILO

Aplicación de servicios para edificios y residentes
Cliente: Serviport

## 1. Objetivo

Desarrollar una aplicación móvil para Serviport que permita a todos los residentes de los edificios contratar servicios de limpieza, mantenimiento, seguridad y otros servicios adicionales desde su celular.

Cada residente tendrá acceso a los servicios correspondientes a su edificio y podrá consultar disponibilidad, realizar reservas, solicitar presupuestos y seguir el estado de sus solicitudes.

Serviport contará con una plataforma administrativa centralizada para gestionar todas las solicitudes recibidas de los diferentes edificios.

## 2. Registro de residentes

Cada edificio tendrá un espacio privado dentro de la aplicación.

Cada residente contará con su propio usuario, vinculado a:

* Edificio.
* Torre, si corresponde.
* Número de apartamento.
* Nombre y apellido.
* Teléfono y correo electrónico.

Serviport o la administración del edificio podrá autorizar los registros y asignar los permisos correspondientes.

Los residentes solo podrán ver sus propias solicitudes y los servicios disponibles para su edificio.

## 3. Servicios disponibles

La aplicación permitirá solicitar servicios como:

Limpieza

* Limpieza de barbacoa después de eventos.
* Limpieza antes y después de fiestas.
* Limpieza de salones de usos múltiples.
* Limpiezas profundas.
* Limpieza de garajes, vidrios y espacios comunes.
* Personal de limpieza adicional por horas.

Seguridad y portería

* Personal de seguridad para eventos.
* Refuerzo de vigilancia.
* Personal adicional de portería.
* Coberturas especiales.

Mantenimiento y otros servicios

* Cerrajería.
* Electricidad.
* Sanitaria.
* Jardinería.
* Reparaciones y mantenimiento.
* Fumigación.
* Otros servicios que Serviport decida incorporar.

Los servicios complementarios estarán sujetos a su disponibilidad o a los acuerdos con proveedores.

## 4. Reservas mediante calendario

El residente podrá seleccionar un servicio y consultar un calendario con las fechas y horarios disponibles.

Por ejemplo, si organiza un cumpleaños en la barbacoa del edificio:

1. Ingresa a la aplicación.
2. Selecciona “Limpieza de barbacoa”.
3. Elige el día y la hora en que finaliza su evento.
4. Visualiza las opciones disponibles.
5. Consulta el precio y la modalidad de cobro.
6. Confirma su solicitud.
7. Recibe una notificación cuando Serviport confirma la reserva.

El calendario tendrá en cuenta la disponibilidad del personal, la duración del trabajo y los horarios habilitados.

## 5. Sistema de cobros y gastos comunes

La aplicación deberá permitir diferentes modalidades de cobro según el servicio y el edificio.

Modalidad A: Cargo a los gastos comunes del apartamento

Determinados servicios podrán cobrarse junto con los gastos comunes mensuales.

Ejemplo:

Un residente del apartamento 502 solicita la limpieza de la barbacoa por $1.500.

Antes de confirmar, la aplicación muestra:

* Servicio: Limpieza de barbacoa.
* Fecha: 15 de noviembre.
* Importe: $1.500.
* Forma de cobro: Gastos comunes del apartamento 502.

El residente acepta las condiciones y confirma.

La solicitud queda registrada y, una vez realizado y validado el servicio, se genera el cargo para su inclusión en la liquidación mensual de gastos comunes, de acuerdo con las condiciones acordadas con la administración.

Modalidad B: Pago particular

Para otros servicios, el cliente podrá pagar directamente mediante un enlace de pago o una pasarela integrada.

Esta modalidad podrá incorporarse en una segunda etapa.

Modalidad C: Servicio a cargo del edificio

Algunos servicios podrán solicitarse con cargo general al edificio y no a un apartamento específico.

Por ejemplo, una limpieza extraordinaria de áreas comunes contratada por la administración.

Configuración de cobros

Serviport podrá establecer qué modalidad corresponde a cada servicio y a cada edificio. El sistema deberá registrar quién solicitó el servicio, quién autorizó el gasto y a quién corresponde facturarlo.

## 6. Integración con la administración de gastos comunes

Se desarrollará una sección administrativa que permita consultar y exportar los cargos de cada período.

El reporte incluirá:

* Edificio.
* Apartamento.
* Residente solicitante.
* Servicio contratado.
* Fecha de realización.
* Importe.
* Modalidad de cobro.
* Estado de aprobación y facturación.

La plataforma permitirá generar un archivo Excel o CSV para enviar a la administración del edificio e incorporar los importes a los gastos comunes.

En una etapa posterior, se podrá evaluar la integración con los sistemas de administración de edificios que utilicen los clientes.

Los cargos no deberán enviarse automáticamente para su cobro sin contar con la autorización y validaciones correspondientes.

## 7. Panel administrativo de Serviport

Serviport tendrá acceso a un único panel web que reúna la información de todos los edificios.

Desde allí podrá:

* Recibir solicitudes en tiempo real.
* Identificar edificio, apartamento y solicitante.
* Consultar el calendario general.
* Aprobar o rechazar solicitudes.
* Asignar empleados a los servicios.
* Configurar horarios y disponibilidad.
* Administrar precios y condiciones.
* Registrar servicios realizados.
* Gestionar autorizaciones.
* Generar reportes para gastos comunes.
* Consultar servicios pendientes de facturación.
* Analizar qué edificios contratan más servicios.

## 8. Panel de administración del edificio

Las administraciones podrán tener un acceso específico con permisos limitados a su edificio.

Podrán:

* Visualizar solicitudes que requieran su aprobación.
* Consultar cargos destinados a gastos comunes.
* Aprobar o rechazar solicitudes según las reglas establecidas.
* Descargar reportes mensuales.
* Ver el historial de servicios del edificio.
* Informar incidencias y solicitar servicios generales.

## 9. Notificaciones y seguimiento

Cada residente podrá consultar el estado de sus solicitudes:

* Pendiente de confirmación.
* Pendiente de autorización.
* Confirmada.
* Personal asignado.
* En proceso.
* Finalizada.
* Cancelada.

La aplicación enviará notificaciones sobre confirmaciones, modificaciones y finalización de los trabajos.

También podrá permitir calificar los servicios realizados y enviar fotografías o comentarios.

## 10. Diseño y funcionamiento

La aplicación deberá estar disponible para Android y iPhone, con una interfaz moderna, clara y fácil de utilizar.

La pantalla principal incluirá:

* Mi edificio.
* Solicitar servicio.
* Servicios disponibles.
* Calendario de reservas.
* Mis solicitudes.
* Mis cargos por servicios.
* Notificaciones.
* Mi perfil.

La gestión operativa y administrativa se realizará desde un panel web responsive.

## 11. Objetivo comercial

La plataforma busca mejorar la atención y facilitar la contratación de servicios adicionales por parte de los residentes.

Al permitir que determinados servicios se incorporen directamente a los gastos comunes, se simplifica el proceso de contratación y se abre una nueva oportunidad comercial para Serviport.

La aplicación permitirá centralizar la operativa, reducir la coordinación manual, aumentar las contrataciones y fortalecer la relación con los edificios y sus residentes.
