-- databases/migrations/0047_asignacion_llamados_y_comprobante.sql
-- 1) cada llamado de una mesa se le asigna a un mesero disponible (conectado y sin estar atendiendo otra mesa)
--    y el que le da "Atender" queda a cargo de esa mesa
-- 2) en un pago por Nequi o transferencia queda la foto del comprobante (privada, no se sirve por /uploads)
-- (se puede volver a correr sin problema)

-- ultima vez que el mesero estuvo conectado y hasta cuando esta ocupado (tomando un pedido)
CREATE TABLE IF NOT EXISTS mesero_estado (
    usuario_id       INTEGER PRIMARY KEY REFERENCES usuario(id) ON DELETE CASCADE,
    ultima_conexion  TIMESTAMP NOT NULL DEFAULT NOW(),
    ocupado_hasta    TIMESTAMP
);

ALTER TABLE llamado_mesa ADD COLUMN IF NOT EXISTS asignado_a INTEGER REFERENCES usuario(id);
ALTER TABLE llamado_mesa ADD COLUMN IF NOT EXISTS asignado_en TIMESTAMP;
ALTER TABLE llamado_mesa ADD COLUMN IF NOT EXISTS aceptado_por INTEGER REFERENCES usuario(id);
ALTER TABLE llamado_mesa ADD COLUMN IF NOT EXISTS aceptado_en TIMESTAMP;

ALTER TABLE orden_pago ADD COLUMN IF NOT EXISTS comprobante TEXT;
