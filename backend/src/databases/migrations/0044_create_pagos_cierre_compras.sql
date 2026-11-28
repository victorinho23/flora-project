-- databases/migrations/0044_create_pagos_cierre_compras.sql
-- cuenta dividida, propina y descuentos al cobrar; arqueo del cierre de caja; compras a proveedores
-- (se puede volver a correr sin problema)

-- ===== cobro =====
-- propina y descuento quedan en la orden; el total cobrado = platillos - descuento + propina
ALTER TABLE orden ADD COLUMN IF NOT EXISTS propina INTEGER NOT NULL DEFAULT 0 CHECK (propina >= 0);
ALTER TABLE orden ADD COLUMN IF NOT EXISTS descuento INTEGER NOT NULL DEFAULT 0 CHECK (descuento >= 0);
ALTER TABLE orden ADD COLUMN IF NOT EXISTS descuento_motivo VARCHAR(150);

-- una orden se puede pagar en partes (ej: mitad en efectivo y mitad por Nequi, o cada amigo lo suyo)
CREATE TABLE IF NOT EXISTS orden_pago (
    id        SERIAL PRIMARY KEY,
    orden_id  INTEGER NOT NULL REFERENCES orden(id) ON DELETE CASCADE,
    metodo    VARCHAR(20) NOT NULL CHECK (metodo IN ('EFECTIVO', 'NEQUI_DAVIPLATA', 'TRANSFERENCIA')),
    monto     INTEGER NOT NULL CHECK (monto > 0),
    recibido  INTEGER NOT NULL CHECK (recibido >= monto)
);
CREATE INDEX IF NOT EXISTS ix_orden_pago_orden ON orden_pago (orden_id);

-- las ordenes que ya se pagaron con la 0043 (un solo metodo) pasan a la tabla nueva
INSERT INTO orden_pago (orden_id, metodo, monto, recibido)
SELECT o.id, o.metodo_pago, t.total, GREATEST(COALESCE(o.monto_recibido, t.total), t.total)
FROM orden o
JOIN (SELECT orden_id, SUM(cantidad * precio_unitario)::INTEGER AS total FROM orden_platillo GROUP BY orden_id) t ON t.orden_id = o.id
WHERE o.estado = 'PAGADA' AND o.metodo_pago IS NOT NULL AND t.total > 0
  AND NOT EXISTS (SELECT 1 FROM orden_pago p WHERE p.orden_id = o.id);

-- con varias formas de pago la columna vieja guarda 'MIXTO'
ALTER TABLE orden DROP CONSTRAINT IF EXISTS ck_orden_metodo_pago;
ALTER TABLE orden ADD CONSTRAINT ck_orden_metodo_pago
    CHECK (metodo_pago IS NULL OR metodo_pago IN ('EFECTIVO', 'NEQUI_DAVIPLATA', 'TRANSFERENCIA', 'MIXTO'));

-- ===== arqueo: lo que se conto en el cajon al cerrar el dia =====
CREATE TABLE IF NOT EXISTS cierre_caja (
    id           SERIAL PRIMARY KEY,
    fecha        DATE NOT NULL,
    esperado     INTEGER NOT NULL,
    contado      INTEGER NOT NULL CHECK (contado >= 0),
    diferencia   INTEGER NOT NULL,
    total_ventas INTEGER NOT NULL,
    observacion  VARCHAR(300),
    usuario_id   INTEGER NOT NULL REFERENCES usuario(id),
    creado       TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_cierre_caja_fecha ON cierre_caja (fecha DESC);

-- ===== compras a proveedores: cada linea crea un lote nuevo en el inventario =====
CREATE TABLE IF NOT EXISTS compra (
    id            SERIAL PRIMARY KEY,
    proveedor_id  INTEGER NOT NULL REFERENCES proveedor(id),
    factura       VARCHAR(40),
    total         INTEGER NOT NULL DEFAULT 0,
    observacion   VARCHAR(300),
    usuario_id    INTEGER NOT NULL REFERENCES usuario(id),
    fecha         TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_compra_proveedor ON compra (proveedor_id, fecha DESC);

CREATE TABLE IF NOT EXISTS compra_detalle (
    id                 SERIAL PRIMARY KEY,
    compra_id          INTEGER NOT NULL REFERENCES compra(id) ON DELETE CASCADE,
    producto_id        VARCHAR(20) NOT NULL REFERENCES producto(id),
    lote_id            INTEGER REFERENCES lote(id) ON DELETE SET NULL,
    cantidad           INTEGER NOT NULL CHECK (cantidad > 0),
    costo_unitario     INTEGER NOT NULL CHECK (costo_unitario >= 0),
    fecha_vencimiento  DATE NOT NULL
);

-- ===== permisos nuevos (y el grupo Administrador los recibe todos) =====
INSERT INTO permissions (permission_name, permission_codename, content_type_id)
VALUES
    ('Aplicar descuentos y cortesías', 'ordenes_descuento', (SELECT content_type_id FROM content_type WHERE app_label = 'orders')),
    ('Hacer el cierre de caja', 'ordenes_cierre_caja', (SELECT content_type_id FROM content_type WHERE app_label = 'orders')),
    ('Registrar compras a proveedores', 'proveedores_compras', (SELECT content_type_id FROM content_type WHERE app_label = 'suppliers'))
ON CONFLICT (permission_codename) DO NOTHING;

INSERT INTO group_permissions (group_id, permission_id)
SELECT g.group_id, p.permission_id
FROM groups g
CROSS JOIN permissions p
WHERE g.group_name = 'Administrador'
  AND p.permission_codename IN ('ordenes_descuento', 'ordenes_cierre_caja', 'proveedores_compras')
ON CONFLICT DO NOTHING;
