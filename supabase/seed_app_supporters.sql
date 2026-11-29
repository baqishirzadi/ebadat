-- Sample inserts for Sadaqah Jariyah supporters shown in the app marquee.
-- Only add a name after explicit WhatsApp consent.
-- Replace the example names before running in production.

-- Prerequisites: migration 032_create_app_supporters.sql must already be applied.

INSERT INTO public.app_supporters (display_name, sort_order, consent_confirmed, is_published)
VALUES
  ('احمد محمدی', 10, true, true),
  ('فاطمه رضایی', 20, true, true);

-- Hide temporarily without deleting:
-- UPDATE public.app_supporters SET is_published = false WHERE display_name = 'احمد محمدی';

-- Remove completely:
-- DELETE FROM public.app_supporters WHERE display_name = 'احمد محمدی';
