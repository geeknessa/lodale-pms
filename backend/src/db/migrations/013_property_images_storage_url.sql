-- 013_property_images_storage_url.sql
-- Rollback note: ALTER TABLE property_images DROP COLUMN IF EXISTS storage_url;
-- Adds storage_url column expected by propertyModel.js.

ALTER TABLE property_images ADD COLUMN IF NOT EXISTS storage_url TEXT;

