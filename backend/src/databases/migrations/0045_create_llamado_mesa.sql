-- databases/migrations/0045_create_llamado_mesa.sql
-- avisos que mandan los clientes desde la carta del QR: llamar al mesero o pedir la cuenta
-- quedan pendientes hasta que alguien del personal los marca como atendidos
-- (se puede volver a correr sin problema)

CREATE TABLE IF NOT EXISTS llamado_mesa (
    id            SERIAL PRIMARY KEY,
    mesa_numero   INTEGER NOT NULL,
    tipo          VARCHAR(10) NOT NULL CHECK (tipo IN ('MESERO', 'CUENTA')),
    creado        TIMESTAMP NOT NULL DEFAULT NOW(),
    atendido_por  INTEGER REFERENCES usuario(id),
    atendido_en   TIMESTAMP
);

-- para buscar rapido los pendientes
CREATE INDEX IF NOT EXISTS ix_llamado_mesa_pendientes ON llamado_mesa (creado) WHERE atendido_en IS NULL;
