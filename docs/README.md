# Documentación de EDILO

EDILO es una plataforma web multiempresa que conecta a residentes y administradores de edificios con empresas que prestan servicios. El primer caso de uso es la limpieza de barbacoas; cada empresa puede crear otros servicios (jardinería, piscinas, mantenimiento, reparaciones).

Toda la documentación está organizada alrededor del **flujo central**:

> El residente elige edificio, servicio, fecha y hora, y envía la solicitud. La empresa confirma, rechaza o propone otro horario, y asigna un trabajador cuando quiera. Se realiza el servicio, se finaliza, y se registran el cargo y el historial.

Esta documentación reemplaza a la especificación anterior (noviembre de 2026), que describía una app móvil para Serviport y quedó archivada en [`archivo/`](archivo/).

## Documentos

| Documento | Qué contiene | Para quién |
|---|---|---|
| [PRODUCTO.md](PRODUCTO.md) | Definición funcional: problema, flujo central paso a paso, roles y permisos, máquina de estados de la solicitud, reglas de negocio, calendarios y disponibilidad, cobros y gastos comunes, notificaciones, pantallas por rol, datos de demostración y fuera de alcance. | Producto, diseño, desarrollo, cliente |
| [COMERCIAL.md](COMERCIAL.md) | Propuesta de valor por tipo de cliente, planes Estándar y Premium, qué se vende en esta versión y casos de uso. | Comercial, cliente |
| [TECNICO.md](TECNICO.md) | Arquitectura y stack, multiempresa y aislamiento, modelo de datos completo, control de concurrencia de turnos, vencimientos automáticos, cargos sin duplicados, seguridad, PWA y despliegue. | Desarrollo |
| [PLAN.md](PLAN.md) | Plan de construcción por etapas, con alcance, pruebas y criterio de terminado de cada una, y las pruebas de entrega de punta a punta. | Desarrollo, seguimiento |
| [DECISIONES.md](DECISIONES.md) | Decisiones tomadas cuando faltaba información, con fecha y motivo, y decisiones anteriores que quedan anuladas. | Todos |
| [GUIAS.md](GUIAS.md) | Esqueleto de la guía breve por rol. Se completa durante la construcción. | Usuarios finales |

## Cómo leerla

1. Empezar por [PRODUCTO.md](PRODUCTO.md), secciones 3 (flujo central) y 5 (máquina de estados). Ahí está el comportamiento que todo lo demás debe respetar.
2. Seguir con las reglas de negocio (sección 6) y los calendarios (sección 7), que explican cómo se reservan y liberan los turnos.
3. Leer cobros (sección 8) y notificaciones (sección 9).
4. [TECNICO.md](TECNICO.md) traduce esa definición a arquitectura y modelo de datos.
5. [PLAN.md](PLAN.md) indica en qué orden se construye y cómo se prueba.
6. Ante cualquier duda sobre por qué algo se definió de cierta manera, consultar [DECISIONES.md](DECISIONES.md).

## Convenciones

- Los nombres de estados, roles y entidades son los mismos en todos los documentos.
- Estados de la solicitud: **Pendiente de presupuesto**, **Pendiente de aprobación**, **Pendiente de confirmación**, **Cambio propuesto**, **Confirmada**, **En ejecución**, **Finalizada**, **Rechazada**, **Cancelada**, **Vencida**, **No realizada**.
- Estados del cargo: **Pendiente**, **Aprobado**, **Exportado**, **Pagado**, **Anulado**.
- Roles: **Residente**, **Administrador de edificio**, **Administrador de empresa**, **Trabajador** (registro sin cuenta), **Superadministrador**.
- Los plazos que aparecen como valores por defecto (por ejemplo, 24 horas) son configurables por cada empresa, salvo que se indique lo contrario.
- Los importes de los ejemplos están en pesos uruguayos ($), la moneda por defecto.

## Estado

- 2026-12-28: redefinición funcional, comercial y técnica.
- 2026-12-29: la demo Next.js de `demo-railway` se trajo a la raíz de `main` (D-39). La aplicación vigente implementa el flujo de [PRODUCTO.md](PRODUCTO.md). Las guías por rol están en [GUIAS.md](GUIAS.md).
- La demo pública sigue publicada desde `demo-railway` y no se reemplaza en este trabajo (D-04).
