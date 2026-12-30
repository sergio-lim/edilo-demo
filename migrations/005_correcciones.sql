-- Columnas nuevas con valores por defecto para no romper datos ya cargados.

alter table edificio
  add column if not exists modalidad text not null default 'calendario',
  add column if not exists quien_pide text not null default 'residentes';

alter table edificio drop constraint if exists edificio_modalidad_chk;
alter table edificio add constraint edificio_modalidad_chk check (modalidad in ('solicitud', 'calendario'));
alter table edificio drop constraint if exists edificio_quien_pide_chk;
alter table edificio add constraint edificio_quien_pide_chk check (quien_pide in ('administracion', 'residentes'));

alter table servicio
  add column if not exists dias_trabajo smallint[] not null default '{0,1,2,3,4,5,6}';

alter table solicitud
  add column if not exists franja text,
  add column if not exists hora_definida boolean not null default true,
  add column if not exists realizado_en timestamptz;

alter table configuracion_empresa
  add column if not exists codigo_pais text not null default '598';
