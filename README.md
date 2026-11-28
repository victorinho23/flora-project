# Flora

Sistema web para el restaurante/café Flora: usuarios y permisos, menú con recetas, órdenes con mesas y comanda,
cocina, cobro (efectivo, Nequi/Daviplata, transferencia) con cuenta dividida, propina y descuentos, recibo, cierre de caja con arqueo,
tablero de ventas, inventario que se descuenta solo con avisos de stock bajo y de vencimiento, compras a proveedores y carta digital con QR por mesa.

| Carpeta | Qué es | Cómo arrancarlo |
| --- | --- | --- |
| [`backend`](backend/README.md) | API en Node + Express + PostgreSQL | `cd backend && npm install && npm run dev` |
| [`frontend`](frontend/README.md) | React + Vite + Tailwind (Material Design 3 con los tokens de Flora) | `cd frontend && npm install && npm run dev` |

Primero el backend (puerto 4000) y después el frontend (http://localhost:5173).

## Primera vez

1. Crear la base `flora` y correr las migraciones de `backend/src/databases/migrations` en orden (0001 a 0044).
   Si ya tenías la base, corre solo las que te falten (las últimas: 0038 a 0044).
2. Copiar las variables de entorno del backend (están en `backend/README.md`).
3. Si hay fotos viejas sueltas en `backend/uploads`, correr una vez `npm run organizar-uploads` dentro de `backend`.

## Pruebas y copias de seguridad

- `cd backend && npm test` corre las pruebas del cobro, la devuelta, el descuento de inventario y el cierre de caja.
- `cd frontend && E2E_EMAIL=... E2E_PASSWORD=... npm run e2e` corre las pruebas de pantalla (orden → cocina → cobro → cierre, y la carta del QR).
  Necesita el backend y el frontend prendidos; la primera vez `npx playwright install chromium` (o `E2E_CHROME=1` si ya tienes Chrome).
- `cd backend && npm run backup` guarda la base y las fotos en `backend/backups` (ver `backend/scripts/backup.sh` para dejarlo diario con cron).

## Publicarlo en internet

[DEPLOY.md](DEPLOY.md): paso a paso para subir Flora gratis y con HTTPS (Oracle Cloud Always Free + DuckDNS + Caddy).

## Manual

[MANUAL.md](MANUAL.md): cómo se usa cada módulo, pensado para meseros, cocina y administración.

## Imágenes

Cada módulo guarda sus fotos en su carpeta: `backend/uploads/usuarios`, `backend/uploads/menu` y `backend/uploads/inventario`.

## Licencia

Ver [LICENSE](LICENSE).
