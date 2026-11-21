-- 002_convert_text_ids_to_uuid.sql
-- Rollback note: Restore from pre-backend pg_dump or alter UUID columns back to TEXT USING col::text.
-- Converts all valid-UUID TEXT primary keys, foreign key columns, and *_id columns in public schema to native UUID.

DO $$
DECLARE
  fk RECORD;
  col RECORD;
  bad_count INTEGER;
BEGIN
  CREATE TEMP TABLE _saved_fks (
    table_name TEXT,
    constraint_name TEXT,
    constraint_def TEXT
  ) ON COMMIT DROP;

  CREATE TEMP TABLE _fk_cols (
    table_name TEXT,
    column_name TEXT
  ) ON COMMIT DROP;

  -- Record all FK referencing & referenced columns before dropping FKs
  INSERT INTO _fk_cols (table_name, column_name)
  SELECT DISTINCT cl.relname::text, a.attname::text
  FROM pg_constraint c
  JOIN pg_namespace n ON n.oid = c.connamespace
  JOIN pg_class cl ON cl.oid = c.conrelid
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
  WHERE c.contype = 'f' AND n.nspname = 'public'
  UNION
  SELECT DISTINCT pcl.relname::text, pa.attname::text
  FROM pg_constraint c
  JOIN pg_namespace n ON n.oid = c.connamespace
  JOIN pg_class pcl ON pcl.oid = c.confrelid
  JOIN pg_attribute pa ON pa.attrelid = c.confrelid AND pa.attnum = ANY(c.confkey)
  WHERE c.contype = 'f' AND n.nspname = 'public';

  -- Save and drop all foreign keys in public schema
  FOR fk IN
    SELECT
      c.conrelid::regclass::text AS table_name,
      c.conname AS constraint_name,
      pg_get_constraintdef(c.oid) AS constraint_def
    FROM pg_constraint c
    JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE c.contype = 'f' AND n.nspname = 'public'
  LOOP
    INSERT INTO _saved_fks VALUES (fk.table_name, fk.constraint_name, fk.constraint_def);
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', fk.table_name, fk.constraint_name);
  END LOOP;

  -- Convert TEXT/VARCHAR UUID columns (PKs, FKs, and *_id columns excluding external/non-UUID identifiers)
  FOR col IN
    SELECT DISTINCT c.table_name, c.column_name, c.column_default
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
    LEFT JOIN _fk_cols f ON f.table_name = c.table_name AND f.column_name = c.column_name
    WHERE c.table_schema = 'public'
      AND c.data_type IN ('text', 'character varying')
      AND (
        f.column_name IS NOT NULL
        OR c.column_name = 'id'
        OR (
          c.column_name LIKE '%\_id' ESCAPE '\'
          AND c.column_name NOT IN ('tax_id', 'event_id', 'external_id', 'paystack_id', 'reference_id', 'entity_id')
        )
      )
      AND c.table_name <> '_prisma_migrations'
  LOOP
    EXECUTE format(
      'SELECT COUNT(*)::int FROM public.%I WHERE %I IS NOT NULL AND %I !~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$''',
      col.table_name, col.column_name, col.column_name
    ) INTO bad_count;

    IF bad_count = 0 THEN
      IF col.column_default IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP DEFAULT', col.table_name, col.column_name);
      END IF;

      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN %I TYPE uuid USING %I::uuid',
        col.table_name, col.column_name, col.column_name
      );

      IF col.column_name = 'id' THEN
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT gen_random_uuid()', col.table_name, col.column_name);
      END IF;
    END IF;
  END LOOP;

  -- Re-create all saved foreign keys
  FOR fk IN SELECT * FROM _saved_fks LOOP
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s', fk.table_name, fk.constraint_name, fk.constraint_def);
  END LOOP;
END $$;
