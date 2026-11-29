-- PIN-gated RPCs for managing published Sadaqah Jariyah supporter names.
-- Direct table writes remain blocked for anon/authenticated; only these functions write.

CREATE OR REPLACE FUNCTION public.admin_add_app_supporter(
  p_pin TEXT,
  p_display_name TEXT,
  p_sort_order INTEGER DEFAULT 0
)
RETURNS TABLE (id BIGINT, display_name TEXT, sort_order INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cleaned_name TEXT := btrim(COALESCE(p_display_name, ''));
BEGIN
  IF COALESCE(p_pin, '') IS DISTINCT FROM '0852' THEN
    RAISE EXCEPTION 'invalid_pin';
  END IF;

  IF char_length(cleaned_name) < 1 OR char_length(cleaned_name) > 80 THEN
    RAISE EXCEPTION 'invalid_display_name';
  END IF;

  RETURN QUERY
  INSERT INTO public.app_supporters (
    display_name,
    sort_order,
    consent_confirmed,
    is_published
  )
  VALUES (
    cleaned_name,
    COALESCE(p_sort_order, 0),
    true,
    true
  )
  RETURNING
    app_supporters.id,
    app_supporters.display_name,
    app_supporters.sort_order;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_remove_app_supporter(
  p_pin TEXT,
  p_id BIGINT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(p_pin, '') IS DISTINCT FROM '0852' THEN
    RAISE EXCEPTION 'invalid_pin';
  END IF;

  IF p_id IS NULL THEN
    RAISE EXCEPTION 'invalid_id';
  END IF;

  DELETE FROM public.app_supporters
  WHERE id = p_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_add_app_supporter(TEXT, TEXT, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_remove_app_supporter(TEXT, BIGINT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.admin_add_app_supporter(TEXT, TEXT, INTEGER)
  TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_remove_app_supporter(TEXT, BIGINT)
  TO anon, authenticated;
