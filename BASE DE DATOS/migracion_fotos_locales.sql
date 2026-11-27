USE samuray;

SET @producto_foto_url = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'productos' AND column_name = 'foto_url'
);
SET @producto_foto_archivo = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'productos' AND column_name = 'foto_archivo'
);
SET @sql = IF(@producto_foto_url > 0 AND @producto_foto_archivo = 0,
    'ALTER TABLE productos CHANGE COLUMN foto_url foto_archivo VARCHAR(255) NULL',
    IF(@producto_foto_url = 0 AND @producto_foto_archivo = 0,
        'ALTER TABLE productos ADD COLUMN foto_archivo VARCHAR(255) NULL',
        'SELECT 1'));
PREPARE migracion FROM @sql;
EXECUTE migracion;
DEALLOCATE PREPARE migracion;

SET @sql = IF(@producto_foto_url > 0 AND @producto_foto_archivo > 0,
    'UPDATE productos SET foto_archivo = COALESCE(foto_archivo, foto_url)',
    'SELECT 1');
PREPARE migracion FROM @sql;
EXECUTE migracion;
DEALLOCATE PREPARE migracion;

SET @sql = IF(@producto_foto_url > 0 AND @producto_foto_archivo > 0,
    'ALTER TABLE productos DROP COLUMN foto_url',
    'SELECT 1');
PREPARE migracion FROM @sql;
EXECUTE migracion;
DEALLOCATE PREPARE migracion;

SET @grupo_foto_url = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'grupos' AND column_name = 'foto_url'
);
SET @grupo_foto_archivo = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'grupos' AND column_name = 'foto_archivo'
);
SET @sql = IF(@grupo_foto_url > 0 AND @grupo_foto_archivo = 0,
    'ALTER TABLE grupos CHANGE COLUMN foto_url foto_archivo VARCHAR(255) NULL',
    IF(@grupo_foto_url = 0 AND @grupo_foto_archivo = 0,
        'ALTER TABLE grupos ADD COLUMN foto_archivo VARCHAR(255) NULL',
        'SELECT 1'));
PREPARE migracion FROM @sql;
EXECUTE migracion;
DEALLOCATE PREPARE migracion;

SET @sql = IF(@grupo_foto_url > 0 AND @grupo_foto_archivo > 0,
    'UPDATE grupos SET foto_archivo = COALESCE(foto_archivo, foto_url)',
    'SELECT 1');
PREPARE migracion FROM @sql;
EXECUTE migracion;
DEALLOCATE PREPARE migracion;

SET @sql = IF(@grupo_foto_url > 0 AND @grupo_foto_archivo > 0,
    'ALTER TABLE grupos DROP COLUMN foto_url',
    'SELECT 1');
PREPARE migracion FROM @sql;
EXECUTE migracion;
DEALLOCATE PREPARE migracion;
