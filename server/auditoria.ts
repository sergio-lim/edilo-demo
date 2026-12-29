import { sql, type QueryFn } from './db'

export async function auditar(
  input: {
    empresaId?: string | null
    usuarioId?: string | null
    accion: string
    entidad: string
    entidadId?: string | null
    anterior?: unknown
    nuevo?: unknown
  },
  query: QueryFn = sql,
): Promise<void> {
  await query(
    `insert into auditoria (empresa_id, usuario_id, accion, entidad, entidad_id, valor_anterior, valor_nuevo)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)`,
    [
      input.empresaId ?? null,
      input.usuarioId ?? null,
      input.accion,
      input.entidad,
      input.entidadId ?? null,
      input.anterior === undefined ? null : JSON.stringify(input.anterior),
      input.nuevo === undefined ? null : JSON.stringify(input.nuevo),
    ],
  )
}
