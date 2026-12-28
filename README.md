# EDILO

Sistema para pedidos de limpieza de barbacoa y salón en edificios.

Los datos quedan en la base del servidor. Cada persona entra con email y contraseña. El **Modo demo** sirve para mostrar los cuatro perfiles sin tocar las cuentas reales.

## Perfiles

- **Dueño de EDILO**: crea empresas, las activa o suspende, y ve el resumen del mes.
- **Empresa de limpieza**: confirma pedidos, agenda la semana, cobra el mes, crea edificios con QR y carga empleados.
- **Administración**: aprueba vecinos y pedidos de su edificio.
- **Vecino**: se registra con el QR, pide limpieza y recibe avisos.

## Cómo correrlo

```bash
npm install
npm run dev
```

Abrí `http://127.0.0.1:5173`.

La primera vez, si todavía no hay dueño real, la pantalla pide crear esa cuenta. **Probar en Modo Demo** abre los datos de ejemplo.
