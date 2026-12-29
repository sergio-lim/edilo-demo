# Cambios en la especificación

## Versión 2 — 2026-11-08 (vigente)

Slim mandó la versión actualizada en dos mensajes (el segundo continuaba el primero), con
la instrucción de olvidar la anterior. `docs/SPEC.md` contiene ahora el texto completo de
esa versión. La v1 queda archivada en `docs/SPEC-v1.md`.

### Contraste real (diff palabra por palabra)

**No hay diferencias de fondo: la v2 es idéntica a la v1.** Comparadas con un diff a nivel
de palabra, la única diferencia es la línea de encabezado "Cliente: Serviport" que había
agregado yo en la v1 y que no forma parte del documento original.

Esto incluye:

- Secciones 1 a 5: iguales.
- Frase de trazabilidad ("El sistema deberá registrar quién solicitó el servicio, quién
  autorizó el gasto y a quién corresponde facturarlo"): presente en las dos.
- Secciones 6 a 11 (exportación a gastos comunes, panel de Serviport, panel de la
  administración, notificaciones y estados, pantallas, objetivo comercial): presentes e
  idénticas.

El primer mensaje de la v2 parecía recortar el alcance solo porque venía cortado en el
punto 5; el segundo mensaje trajo el resto sin cambios.

### Consecuencia

Ni el plan técnico (`docs/PLAN.md`) ni las decisiones de negocio (`docs/DECISIONES.md`)
necesitan cambios: siguen alineados con el texto vigente.

### Pendiente

Si la intención era cambiar algo concreto (servicios, precios, alcance, circuito de
aprobación), falta que Slim lo diga: el texto actualizado no introduce ningún cambio
respecto del anterior.
