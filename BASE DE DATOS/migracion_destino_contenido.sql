USE samuray;


ALTER TABLE contenido_academia
    ADD COLUMN IF NOT EXISTS clase_destino VARCHAR(40) NULL AFTER descripcion;
