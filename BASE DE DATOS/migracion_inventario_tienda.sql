USE samuray;

ALTER TABLE solicitudes_pago
    ADD COLUMN IF NOT EXISTS producto_id INT NULL,
    ADD COLUMN IF NOT EXISTS stock_reservado TINYINT(1) NOT NULL DEFAULT 0,
    ADD INDEX IF NOT EXISTS idx_solicitudes_producto_estado (producto_id, estado);

SET @fk_producto_solicitud_existe = (
    SELECT COUNT(*)
    FROM information_schema.REFERENTIAL_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = 'solicitudes_pago'
      AND CONSTRAINT_NAME = 'fk_solicitudes_pago_producto'
);
SET @sql_agregar_fk_producto_solicitud = IF(
    @fk_producto_solicitud_existe = 0,
    'ALTER TABLE solicitudes_pago
     ADD CONSTRAINT fk_solicitudes_pago_producto
     FOREIGN KEY (producto_id) REFERENCES productos(id)
     ON DELETE RESTRICT ON UPDATE CASCADE',
    'SELECT 1'
);
PREPARE sentencia_fk_producto_solicitud FROM @sql_agregar_fk_producto_solicitud;
EXECUTE sentencia_fk_producto_solicitud;
DEALLOCATE PREPARE sentencia_fk_producto_solicitud;
