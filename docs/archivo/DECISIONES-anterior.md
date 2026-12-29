# Decisiones de negocio — EDILO (Serviport)

Registradas el 2026-11-08 a partir de las respuestas de Slim. Estas definiciones mandan
sobre el `PLAN.md`; si alguna cambia, se actualiza acá y se avisa.

## 1. Quién autoriza los servicios → **la administración del edificio**

El circuito queda: residente solicita → **administración del edificio autoriza** →
Serviport confirma y asigna personal → servicio realizado y validado → cargo al período.

Implicancias de diseño:
- El estado "Pendiente de autorización" es obligatorio en todo servicio que se cobre a
  gastos comunes o tenga costo para el edificio.
- El panel de administración del edificio es obligatorio desde la etapa 1, no es opcional.
- Hace falta un **plazo de respuesta**: si la administración no contesta en X horas, la
  solicitud se recuerda y después escala a Serviport (configurable, propuesto 24 h).
- Serviport igual puede rechazar o reprogramar después de la autorización, por
  disponibilidad de personal.

## 2. Acuerdo con cada administración → **va a existir**

Hay respaldo contractual para cargar servicios a gastos comunes.
Implicancias:
- El sistema guarda, por edificio, la fecha y referencia del acuerdo y la modalidad
  habilitada (A, B, C).
- Si un edificio no tiene acuerdo cargado, la modalidad A queda bloqueada en la app.

## 3. Validación de la realización → **control del supervisor**

No se cierra el servicio solo porque el operario lo marque.
Implicancias:
- Estados internos: el operario marca "trabajo terminado"; el **supervisor valida**;
  recién ahí el servicio pasa a "Finalizada" y el cargo queda apto para el período.
- El operario adjunta fotos; el supervisor puede aprobar o devolver con observación.
- Todo cambio de estado queda en auditoría con usuario y hora.

## 4. Titularidad → **todo de Slim**

Repo, Play Store, App Store, dominio, base de datos y cuentas de servicios quedan a
nombre de Slim. No se usan cuentas de Serviport ni de terceros.
Implicancias:
- Las credenciales y los despliegues se documentan en `docs/INFRA.md` cuando existan.
- Nada de cuentas compartidas ni claves en el repo.

## 5. Alta de residentes → **la carga la administración**

No hay auto-registro público (evita que cualquiera se declare del piso 5).
Implicancias:
- La administración (o Serviport) crea el residente con edificio, torre, apartamento,
  nombre, teléfono y email.
- El residente recibe una invitación (email o WhatsApp) para activar su acceso y fijar
  contraseña. Mientras no la active, la cuenta queda en estado "invitado".
- Un residente puede estar asociado a más de un apartamento (mismo dueño, dos unidades),
  pero siempre dentro de un edificio autorizado.

## Pendiente de decidir (bloquea el arranque)

- **Stack** (propuesta: NestJS + PostgreSQL + Prisma; app Flutter; panel web Next.js).
- Importe/umbral a partir del cual se exige autorización (¿todo o solo arriba de X?).
- Plazo de respuesta de la administración antes de escalar.
- Idioma y moneda: español rioplatense, pesos uruguayos (confirmar si hay edificios en AR).
