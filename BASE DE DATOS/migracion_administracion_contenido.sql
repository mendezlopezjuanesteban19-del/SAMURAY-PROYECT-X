USE samuray;

ALTER TABLE productos
    ADD COLUMN IF NOT EXISTS foto_archivo VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS activo TINYINT(1) NOT NULL DEFAULT 1;

ALTER TABLE productos
    ADD INDEX IF NOT EXISTS idx_productos_activo (activo),
    ADD INDEX IF NOT EXISTS idx_productos_fecha (fecha_creacion);
