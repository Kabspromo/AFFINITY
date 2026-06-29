
-- viewer_profiles: drop all existing write policies, keep public read
DROP POLICY IF EXISTS "Public can insert viewer_profiles" ON public.viewer_profiles;
DROP POLICY IF EXISTS "Public can update viewer_profiles" ON public.viewer_profiles;
DROP POLICY IF EXISTS "Public can delete viewer_profiles" ON public.viewer_profiles;
DROP POLICY IF EXISTS "Public can insert profiles" ON public.viewer_profiles;
DROP POLICY IF EXISTS "Public can update profiles" ON public.viewer_profiles;
DROP POLICY IF EXISTS "Public can delete profiles" ON public.viewer_profiles;
DROP POLICY IF EXISTS "Anyone can insert viewer_profiles" ON public.viewer_profiles;
DROP POLICY IF EXISTS "Anyone can update viewer_profiles" ON public.viewer_profiles;
DROP POLICY IF EXISTS "Anyone can delete viewer_profiles" ON public.viewer_profiles;

-- app_settings
DROP POLICY IF EXISTS "Public can insert app_settings" ON public.app_settings;
DROP POLICY IF EXISTS "Public can update app_settings" ON public.app_settings;
DROP POLICY IF EXISTS "Anyone can insert app_settings" ON public.app_settings;
DROP POLICY IF EXISTS "Anyone can update app_settings" ON public.app_settings;

-- wheel_spins
DROP POLICY IF EXISTS "Public can insert wheel_spins" ON public.wheel_spins;
DROP POLICY IF EXISTS "Public can delete wheel_spins" ON public.wheel_spins;
DROP POLICY IF EXISTS "Anyone can insert wheel_spins" ON public.wheel_spins;
DROP POLICY IF EXISTS "Anyone can delete wheel_spins" ON public.wheel_spins;

-- activity_items
DROP POLICY IF EXISTS "Public can insert activity_items" ON public.activity_items;
DROP POLICY IF EXISTS "Public can delete activity_items" ON public.activity_items;
DROP POLICY IF EXISTS "Anyone can insert activity_items" ON public.activity_items;
DROP POLICY IF EXISTS "Anyone can delete activity_items" ON public.activity_items;

-- song_requests
DROP POLICY IF EXISTS "Public can insert song_requests" ON public.song_requests;
DROP POLICY IF EXISTS "Public can update song_requests" ON public.song_requests;
DROP POLICY IF EXISTS "Public can delete song_requests" ON public.song_requests;
DROP POLICY IF EXISTS "Anyone can insert song_requests" ON public.song_requests;
DROP POLICY IF EXISTS "Anyone can update song_requests" ON public.song_requests;
DROP POLICY IF EXISTS "Anyone can delete song_requests" ON public.song_requests;

-- Nuke any other permissive-true write policies these tables might have had under different names
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname, cmd
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('viewer_profiles','app_settings','wheel_spins','activity_items','song_requests')
      AND cmd IN ('INSERT','UPDATE','DELETE','ALL')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

-- Revoke direct write privileges from anon/authenticated; service_role keeps full access
REVOKE INSERT, UPDATE, DELETE ON public.viewer_profiles FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.app_settings    FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.wheel_spins     FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.activity_items  FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.song_requests   FROM anon, authenticated;

GRANT ALL ON public.viewer_profiles TO service_role;
GRANT ALL ON public.app_settings    TO service_role;
GRANT ALL ON public.wheel_spins     TO service_role;
GRANT ALL ON public.activity_items  TO service_role;
GRANT ALL ON public.song_requests   TO service_role;