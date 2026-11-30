-- Store the requester's app language so dua-admin can localize reply pushes.
ALTER TABLE IF EXISTS user_metadata
  ADD COLUMN IF NOT EXISTS app_language TEXT;

COMMENT ON COLUMN user_metadata.app_language IS
  'App UI language (dari|pashto|english|turkish|arabic) used for localized push copy.';
