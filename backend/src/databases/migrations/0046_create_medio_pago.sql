-- databases/migrations/0046_create_medio_pago.sql
-- a donde le llega la plata al negocio cuando pagan por Nequi, Daviplata, llave Bre-B o transferencia
-- y en cada pago queda a cual medio llego y la referencia del comprobante
-- (se puede volver a correr sin problema)

CREATE TABLE IF NOT EXISTS medio_pago (
    id           SERIAL PRIMARY KEY,
    -- NEQUI y DAVIPLATA = numero de celular, BREB = llave Bre-B, CUENTA = cuenta bancaria
    tipo         VARCHAR(20) NOT NULL CHECK (tipo IN ('NEQUI', 'DAVIPLATA', 'BREB', 'CUENTA')),
    nombre       VARCHAR(60) NOT NULL,
    titular      VARCHAR(80) NOT NULL,
    numero       VARCHAR(60) NOT NULL,
    banco        VARCHAR(60),
    tipo_cuenta  VARCHAR(20) CHECK (tipo_cuenta IS NULL OR tipo_cuenta IN ('AHORROS', 'CORRIENTE')),
    -- foto del QR oficial que da la app del banco o de Nequi (opcional)
    qr_imagen    TEXT,
    estado       BOOLEAN NOT NULL DEFAULT TRUE,
    creado       TIMESTAMP NOT NULL DEFAULT NOW(),
    actualizado  TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE orden_pago ADD COLUMN IF NOT EXISTS medio_pago_id INTEGER REFERENCES medio_pago(id) ON DELETE SET NULL;
ALTER TABLE orden_pago ADD COLUMN IF NOT EXISTS referencia VARCHAR(40);
