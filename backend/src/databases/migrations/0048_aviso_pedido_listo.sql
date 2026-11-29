-- databases/migrations/0048_aviso_pedido_listo.sql
-- la cocina tambien manda avisos: cuando una comanda queda lista le llega al mesero de esa orden
-- (en llamado_mesa con tipo LISTO, para usar la misma campana y el mismo aviso con sonido)
-- (se puede volver a correr sin problema)

ALTER TABLE llamado_mesa DROP CONSTRAINT IF EXISTS llamado_mesa_tipo_check;
ALTER TABLE llamado_mesa ADD CONSTRAINT llamado_mesa_tipo_check CHECK (tipo IN ('MESERO', 'CUENTA', 'LISTO'));
