-- Reemplaza el esquema de la demo por el modelo de TECNICO.md.
-- Las tablas viejas solo existen en bases de desarrollo de la demo; la demo pública no usa esta rama.

drop table if exists notifications cascade;
drop table if exists orders cascade;
drop table if exists employees cascade;
drop table if exists sessions cascade;
drop table if exists users cascade;
drop table if exists buildings cascade;
drop table if exists companies cascade;

create extension if not exists pgcrypto;

create table plan (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  nombre text not null,
  limite_edificios int not null,
  limite_usuarios int not null,
  permite_marca_premium boolean not null default false,
  activo boolean not null default true
);

create table empresa (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  email text not null,
  telefono text not null default '',
  plan_id uuid not null references plan(id),
  limite_edificios int,
  limite_usuarios int,
  estado text not null default 'prueba',
  prueba_hasta date,
  suscripcion_activada_en timestamptz,
  es_demo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint empresa_estado_chk check (estado in ('prueba', 'activa', 'suspendida', 'prueba_vencida'))
);

create table configuracion_empresa (
  empresa_id uuid primary key references empresa(id),
  pais text not null default 'UY',
  moneda text not null default 'UYU',
  zona_horaria text not null default 'America/Montevideo',
  horas_reserva_pendiente int not null default 24,
  horas_reserva_propuesta int not null default 24,
  horas_cancelacion_sin_cargo int not null default 24,
  anticipacion_minima_horas int not null default 2,
  horizonte_reserva_dias int not null default 30,
  horas_recordatorio_previo int not null default 24,
  aviso_sin_responder_pct int not null default 50
);

create table marca_empresa (
  empresa_id uuid primary key references empresa(id),
  nombre_comercial text,
  logo_url text,
  color_primario text,
  color_secundario text,
  icono_url text,
  bienvenida_titulo text,
  bienvenida_texto text,
  bienvenida_imagen_url text,
  dominio_propio text unique
);

create table usuario (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text not null,
  nombre text not null,
  telefono text,
  rol text not null,
  empresa_id uuid references empresa(id),
  activo boolean not null default true,
  es_demo boolean not null default false,
  ultimo_ingreso_en timestamptz,
  creado_en timestamptz not null default now(),
  constraint usuario_rol_chk check (rol in ('superadmin', 'admin_empresa', 'admin_edificio', 'residente'))
);

create unique index usuario_email_ambito on usuario (lower(email), es_demo);

create table sesion (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuario(id),
  token_hash text not null unique,
  expira_en timestamptz not null,
  es_demo boolean not null default false,
  creado_en timestamptz not null default now()
);

create table token_recuperacion (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuario(id),
  token_hash text not null unique,
  expira_en timestamptz not null,
  usado_en timestamptz,
  creado_en timestamptz not null default now()
);

create table edificio (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  nombre text not null,
  direccion text not null,
  notas text,
  activo boolean not null default true,
  es_demo boolean not null default false,
  creado_en timestamptz not null default now()
);

create index edificio_empresa_idx on edificio (empresa_id, activo);

create table apartamento (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  edificio_id uuid not null references edificio(id),
  torre text,
  numero text not null,
  activo boolean not null default true
);

create unique index apartamento_unico on apartamento (edificio_id, coalesce(torre, ''), numero);

create table invitacion_edificio (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  edificio_id uuid not null references edificio(id),
  codigo text not null unique,
  token text not null unique,
  activo boolean not null default true,
  creado_por uuid references usuario(id),
  creado_en timestamptz not null default now()
);

create table membresia_residente (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuario(id),
  empresa_id uuid not null references empresa(id),
  edificio_id uuid not null references edificio(id),
  apartamento_id uuid not null references apartamento(id),
  estado text not null default 'pendiente',
  resuelto_por uuid references usuario(id),
  resuelto_en timestamptz,
  motivo_rechazo text,
  creado_en timestamptz not null default now(),
  constraint membresia_estado_chk check (estado in ('pendiente', 'aprobada', 'rechazada', 'desactivada')),
  unique (usuario_id, edificio_id, apartamento_id)
);

create index membresia_edificio_idx on membresia_residente (edificio_id, estado);
create index membresia_usuario_idx on membresia_residente (usuario_id);

create table admin_edificio_asignacion (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuario(id),
  empresa_id uuid not null references empresa(id),
  edificio_id uuid not null references edificio(id),
  activo boolean not null default true,
  unique (usuario_id, edificio_id)
);

create table servicio (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  nombre text not null,
  descripcion text not null default '',
  duracion_minutos int not null,
  intervalo_minutos int,
  capacidad int not null default 1,
  tipo_precio text not null,
  precio_base numeric(12,2),
  forma_cobro text not null,
  requiere_aprobacion boolean not null default false,
  activo boolean not null default true,
  constraint servicio_precio_chk check (tipo_precio in ('fijo', 'presupuesto')),
  constraint servicio_cobro_chk check (forma_cobro in ('particular', 'apartamento', 'administracion', 'gastos_comunes'))
);

create table servicio_edificio (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  servicio_id uuid not null references servicio(id),
  edificio_id uuid not null references edificio(id),
  habilitado boolean not null default true,
  tipo_precio text,
  precio numeric(12,2),
  forma_cobro text,
  requiere_aprobacion boolean,
  capacidad_edificio int not null default 1,
  unique (servicio_id, edificio_id)
);

create table horario_servicio (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  servicio_id uuid not null references servicio(id),
  edificio_id uuid references edificio(id),
  dia_semana smallint not null,
  hora_desde time not null,
  hora_hasta time not null,
  activo boolean not null default true,
  constraint horario_dia_chk check (dia_semana between 0 and 6)
);

create index horario_servicio_idx on horario_servicio (servicio_id, edificio_id, dia_semana);

create table bloqueo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  servicio_id uuid references servicio(id),
  edificio_id uuid references edificio(id),
  fecha_desde date not null,
  fecha_hasta date not null,
  motivo text,
  creado_por uuid references usuario(id),
  creado_en timestamptz not null default now()
);

create index bloqueo_empresa_idx on bloqueo (empresa_id, fecha_desde, fecha_hasta);

create table solicitud (
  id uuid primary key default gen_random_uuid(),
  numero int not null,
  empresa_id uuid not null references empresa(id),
  edificio_id uuid not null references edificio(id),
  servicio_id uuid not null references servicio(id),
  apartamento_id uuid references apartamento(id),
  solicitante_usuario_id uuid references usuario(id),
  solicitante_membresia_id uuid references membresia_residente(id),
  contacto_nombre text not null,
  contacto_telefono text not null default '',
  origen text not null,
  creado_por_usuario_id uuid not null references usuario(id),
  inicio_en timestamptz not null,
  fin_en timestamptz not null,
  estado text not null,
  estado_antes_propuesta text,
  tipo_precio text not null,
  precio numeric(12,2),
  moneda text not null,
  forma_cobro text not null,
  requiere_aprobacion boolean not null,
  reserva_vence_en timestamptz,
  aprobado_por uuid references usuario(id),
  aprobado_en timestamptz,
  confirmado_por uuid references usuario(id),
  confirmado_en timestamptz,
  motivo_rechazo text,
  cancelado_por_usuario_id uuid references usuario(id),
  cancelado_por_rol text,
  motivo_cancelacion text,
  cancelado_en timestamptz,
  cancelacion_tardia boolean not null default false,
  motivo_no_realizada text,
  notas text,
  iniciado_en timestamptz,
  finalizado_en timestamptz,
  es_demo boolean not null default false,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (empresa_id, numero),
  constraint solicitud_estado_chk check (estado in (
    'pendiente_presupuesto', 'pendiente_aprobacion', 'pendiente_confirmacion',
    'cambio_propuesto', 'confirmada', 'en_ejecucion', 'finalizada',
    'rechazada', 'cancelada', 'vencida', 'no_realizada'
  ))
);

create index solicitud_empresa_estado_idx on solicitud (empresa_id, estado, inicio_en);
create index solicitud_edificio_idx on solicitud (empresa_id, edificio_id, inicio_en);
create index solicitud_solicitante_idx on solicitud (solicitante_usuario_id, creado_en);
create index solicitud_servicio_idx on solicitud (servicio_id, inicio_en, fin_en);
create index solicitud_reserva_idx on solicitud (reserva_vence_en)
  where estado in ('pendiente_presupuesto', 'pendiente_aprobacion', 'pendiente_confirmacion');

create table historial_solicitud (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  solicitud_id uuid not null references solicitud(id),
  tipo text not null,
  estado_anterior text,
  estado_nuevo text,
  accion text not null,
  usuario_id uuid references usuario(id),
  detalle text,
  creado_en timestamptz not null default now()
);

create index historial_solicitud_idx on historial_solicitud (solicitud_id, creado_en);

create table presupuesto (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  solicitud_id uuid not null references solicitud(id),
  importe numeric(12,2) not null,
  detalle text not null,
  estado text not null,
  enviado_por uuid not null references usuario(id),
  enviado_en timestamptz not null default now(),
  respondido_por uuid references usuario(id),
  respondido_en timestamptz,
  motivo_rechazo text
);

create unique index presupuesto_enviado_unico on presupuesto (solicitud_id) where estado = 'enviado';

create table propuesta_cambio (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  solicitud_id uuid not null references solicitud(id),
  inicio_propuesto_en timestamptz not null,
  fin_propuesto_en timestamptz not null,
  mensaje text,
  estado text not null,
  vence_en timestamptz not null,
  propuesta_por uuid not null references usuario(id),
  propuesta_en timestamptz not null default now(),
  respondido_por uuid references usuario(id),
  respondido_en timestamptz
);

create unique index propuesta_pendiente_unica on propuesta_cambio (solicitud_id) where estado = 'pendiente';
create index propuesta_vence_idx on propuesta_cambio (estado, vence_en);

create table trabajador (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  nombre text not null,
  telefono text not null,
  email text,
  observaciones text,
  activo boolean not null default true
);

create table trabajador_servicio (
  trabajador_id uuid not null references trabajador(id),
  servicio_id uuid not null references servicio(id),
  empresa_id uuid not null references empresa(id),
  primary key (trabajador_id, servicio_id)
);

create table asignacion (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  solicitud_id uuid not null references solicitud(id),
  trabajador_id uuid not null references trabajador(id),
  asignado_por uuid not null references usuario(id),
  asignado_en timestamptz not null default now(),
  quitado_por uuid references usuario(id),
  quitado_en timestamptz,
  advertencia_superposicion boolean not null default false,
  motivo_cambio text
);

create unique index asignacion_vigente_unica on asignacion (solicitud_id) where quitado_en is null;
create index asignacion_trabajador_idx on asignacion (trabajador_id, quitado_en);

create table cargo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  edificio_id uuid not null references edificio(id),
  apartamento_id uuid references apartamento(id),
  solicitud_id uuid not null unique references solicitud(id),
  servicio_id uuid not null references servicio(id),
  solicitante_usuario_id uuid references usuario(id),
  solicitante_nombre text not null,
  autorizado_por uuid references usuario(id),
  concepto text not null,
  importe numeric(12,2) not null,
  moneda text not null,
  forma_cobro text not null,
  fecha_realizacion date not null,
  periodo char(7) not null,
  estado text not null default 'pendiente',
  aprobado_por uuid references usuario(id),
  aprobado_en timestamptz,
  exportado_en timestamptz,
  pagado_en timestamptz,
  motivo_anulacion text,
  cierre_id uuid,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint cargo_estado_chk check (estado in ('pendiente', 'aprobado', 'exportado', 'pagado', 'anulado')),
  constraint cargo_concepto_chk check (concepto in ('servicio', 'cancelacion_tardia', 'no_realizada'))
);

create index cargo_periodo_idx on cargo (empresa_id, edificio_id, periodo, estado);

create table cierre_mensual (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  edificio_id uuid not null references edificio(id),
  periodo char(7) not null,
  cerrado_por uuid not null references usuario(id),
  cerrado_en timestamptz not null default now(),
  total_cargos numeric(12,2) not null,
  cantidad_cargos int not null,
  unique (edificio_id, periodo)
);

alter table cargo
  add constraint cargo_cierre_fk foreign key (cierre_id) references cierre_mensual(id);

create table ajuste (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  edificio_id uuid not null references edificio(id),
  apartamento_id uuid references apartamento(id),
  cargo_id uuid references cargo(id),
  cierre_id uuid not null references cierre_mensual(id),
  periodo_aplicacion char(7) not null,
  importe numeric(12,2) not null,
  motivo text not null,
  estado text not null default 'pendiente',
  creado_por uuid not null references usuario(id),
  creado_en timestamptz not null default now(),
  constraint ajuste_importe_chk check (importe <> 0),
  constraint ajuste_estado_chk check (estado in ('pendiente', 'aprobado', 'exportado', 'anulado'))
);

create index ajuste_periodo_idx on ajuste (edificio_id, periodo_aplicacion);

create table exportacion (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresa(id),
  edificio_id uuid references edificio(id),
  periodo char(7) not null,
  formato text not null,
  cantidad int not null,
  generado_por uuid not null references usuario(id),
  generado_en timestamptz not null default now()
);

create table notificacion (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references empresa(id),
  usuario_id uuid not null references usuario(id),
  solicitud_id uuid references solicitud(id),
  cargo_id uuid references cargo(id),
  evento text not null,
  titulo text not null,
  mensaje text not null,
  leida_en timestamptz,
  correo_estado text not null default 'pendiente',
  correo_error text,
  creado_en timestamptz not null default now()
);

create index notificacion_usuario_idx on notificacion (usuario_id, leida_en, creado_en);
create unique index notificacion_unica_evento on notificacion (usuario_id, solicitud_id, evento)
  where solicitud_id is not null and evento in ('solicitud_proxima', 'solicitud_sin_responder', 'solicitud_vencida');

create table auditoria (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid references empresa(id),
  usuario_id uuid references usuario(id),
  accion text not null,
  entidad text not null,
  entidad_id uuid,
  valor_anterior jsonb,
  valor_nuevo jsonb,
  creado_en timestamptz not null default now()
);

create index auditoria_empresa_idx on auditoria (empresa_id, creado_en);
create index auditoria_entidad_idx on auditoria (entidad, entidad_id);

insert into plan (codigo, nombre, limite_edificios, limite_usuarios, permite_marca_premium)
values
  ('estandar', 'Estándar', 5, 40, false),
  ('premium', 'Premium', 20, 150, true);
