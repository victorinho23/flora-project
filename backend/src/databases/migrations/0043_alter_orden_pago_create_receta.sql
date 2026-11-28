-- databases/migrations/0043_alter_orden_pago_create_receta.sql
-- 1. pago de la orden: como pago (efectivo, Nequi/Daviplata o transferencia), cuanto entrego en efectivo,
--    cuando se pago y quien cobro. Con esto sale el recibo y el cierre de caja del dia
-- 2. receta de cada platillo: que productos del inventario usa y cuanto, para descontarlos al pagar

ALTER TABLE orden ADD COLUMN IF NOT EXISTS metodo_pago VARCHAR(20);
ALTER TABLE orden ADD COLUMN IF NOT EXISTS monto_recibido INTEGER;
ALTER TABLE orden ADD COLUMN IF NOT EXISTS fecha_pago TIMESTAMP;
ALTER TABLE orden ADD COLUMN IF NOT EXISTS cajero_id INTEGER REFERENCES usuario(id);
-- para no descontar dos veces el inventario de la misma orden
ALTER TABLE orden ADD COLUMN IF NOT EXISTS inventario_descontado BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE orden DROP CONSTRAINT IF EXISTS ck_orden_metodo_pago;
ALTER TABLE orden ADD CONSTRAINT ck_orden_metodo_pago
    CHECK (metodo_pago IS NULL OR metodo_pago IN ('EFECTIVO', 'NEQUI_DAVIPLATA', 'TRANSFERENCIA'));

CREATE INDEX IF NOT EXISTS ix_orden_fecha_pago ON orden (fecha_pago);

CREATE TABLE IF NOT EXISTS platillo_receta (
    platillo_id INTEGER NOT NULL REFERENCES platillo(id) ON DELETE CASCADE,
    producto_id VARCHAR(20) NOT NULL REFERENCES producto(id) ON DELETE CASCADE,
    cantidad    INTEGER NOT NULL CHECK (cantidad > 0),
    PRIMARY KEY (platillo_id, producto_id)
);
