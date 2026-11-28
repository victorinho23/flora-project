-- databases/migrations/0042_create_registro_sesion.sql
-- registro de los inicios de sesion: quien entro (o intento entrar), cuando, desde donde y si pudo
-- sirve para revisar accesos raros (muchos intentos fallidos, horas extrañas)

CREATE TABLE IF NOT EXISTS registro_sesion (
    id          SERIAL PRIMARY KEY,
    usuario_id  INTEGER REFERENCES usuario(id) ON DELETE CASCADE,  -- vacio si el correo no existe
    correo      VARCHAR(150) NOT NULL,
    exito       BOOLEAN NOT NULL,
    motivo      VARCHAR(60) NOT NULL,                               -- ingreso, clave_incorrecta, bloqueado, inhabilitado, correo_no_existe
    ip          VARCHAR(60),
    navegador   VARCHAR(300),
    fecha       TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_registro_sesion_usuario_fecha ON registro_sesion (usuario_id, fecha DESC);
