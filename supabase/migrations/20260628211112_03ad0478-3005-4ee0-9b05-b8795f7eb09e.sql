
-- viewer_profiles
CREATE TABLE public.viewer_profiles (
  username TEXT PRIMARY KEY,
  nickname TEXT,
  user_id TEXT,
  profile_picture TEXT,
  royalty_balance BIGINT NOT NULL DEFAULT 100,
  comments INTEGER NOT NULL DEFAULT 0,
  gifts_received INTEGER NOT NULL DEFAULT 0,
  follows INTEGER NOT NULL DEFAULT 0,
  shares INTEGER NOT NULL DEFAULT 0,
  song_requests INTEGER NOT NULL DEFAULT 0,
  skips_used INTEGER NOT NULL DEFAULT 0,
  total_spins INTEGER NOT NULL DEFAULT 0,
  total_royalties_won BIGINT NOT NULL DEFAULT 0,
  total_royalties_spent BIGINT NOT NULL DEFAULT 0,
  biggest_win BIGINT NOT NULL DEFAULT 0,
  last_spin_time BIGINT,
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.viewer_profiles TO anon, authenticated;
GRANT ALL ON public.viewer_profiles TO service_role;
ALTER TABLE public.viewer_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "viewer_profiles open read" ON public.viewer_profiles FOR SELECT USING (true);
CREATE POLICY "viewer_profiles open insert" ON public.viewer_profiles FOR INSERT WITH CHECK (true);
CREATE POLICY "viewer_profiles open update" ON public.viewer_profiles FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "viewer_profiles open delete" ON public.viewer_profiles FOR DELETE USING (true);

-- song_requests
CREATE TABLE public.song_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL,
  nickname TEXT,
  profile_picture TEXT,
  query TEXT NOT NULL,
  track JSONB,
  status TEXT NOT NULL DEFAULT 'pending',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.song_requests TO anon, authenticated;
GRANT ALL ON public.song_requests TO service_role;
ALTER TABLE public.song_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "song_requests open read" ON public.song_requests FOR SELECT USING (true);
CREATE POLICY "song_requests open insert" ON public.song_requests FOR INSERT WITH CHECK (true);
CREATE POLICY "song_requests open update" ON public.song_requests FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "song_requests open delete" ON public.song_requests FOR DELETE USING (true);

-- wheel_spins
CREATE TABLE public.wheel_spins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL,
  amount BIGINT NOT NULL,
  multiplier BIGINT NOT NULL,
  base INTEGER NOT NULL,
  reward BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wheel_spins TO anon, authenticated;
GRANT ALL ON public.wheel_spins TO service_role;
ALTER TABLE public.wheel_spins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "wheel_spins open read" ON public.wheel_spins FOR SELECT USING (true);
CREATE POLICY "wheel_spins open insert" ON public.wheel_spins FOR INSERT WITH CHECK (true);
CREATE POLICY "wheel_spins open delete" ON public.wheel_spins FOR DELETE USING (true);

-- activity_items
CREATE TABLE public.activity_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.activity_items TO anon, authenticated;
GRANT ALL ON public.activity_items TO service_role;
ALTER TABLE public.activity_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "activity_items open read" ON public.activity_items FOR SELECT USING (true);
CREATE POLICY "activity_items open insert" ON public.activity_items FOR INSERT WITH CHECK (true);
CREATE POLICY "activity_items open delete" ON public.activity_items FOR DELETE USING (true);

-- app_settings (singleton)
CREATE TABLE public.app_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  song_requests_enabled BOOLEAN NOT NULL DEFAULT true,
  song_request_cost INTEGER NOT NULL DEFAULT 20,
  skip_cost INTEGER NOT NULL DEFAULT 50,
  starter_royalties INTEGER NOT NULL DEFAULT 100,
  follow_reward INTEGER NOT NULL DEFAULT 20,
  share_reward INTEGER NOT NULL DEFAULT 25,
  like_reward_enabled BOOLEAN NOT NULL DEFAULT false,
  like_reward INTEGER NOT NULL DEFAULT 1,
  wheel_default_cost INTEGER NOT NULL DEFAULT 10,
  wheel_max_spin BIGINT NOT NULL DEFAULT 1000000,
  wheel_cooldown_seconds INTEGER NOT NULL DEFAULT 15,
  boosted_spins_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT app_settings_singleton CHECK (id = 1)
);
GRANT SELECT, INSERT, UPDATE ON public.app_settings TO anon, authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "app_settings open read" ON public.app_settings FOR SELECT USING (true);
CREATE POLICY "app_settings open insert" ON public.app_settings FOR INSERT WITH CHECK (true);
CREATE POLICY "app_settings open update" ON public.app_settings FOR UPDATE USING (true) WITH CHECK (true);
INSERT INTO public.app_settings (id) VALUES (1) ON CONFLICT DO NOTHING;

-- spotify_tokens (server only)
CREATE TABLE public.spotify_tokens (
  id INTEGER PRIMARY KEY DEFAULT 1,
  access_token TEXT,
  refresh_token TEXT,
  expires_at BIGINT,
  scope TEXT,
  token_type TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT spotify_tokens_singleton CHECK (id = 1)
);
GRANT ALL ON public.spotify_tokens TO service_role;
ALTER TABLE public.spotify_tokens ENABLE ROW LEVEL SECURITY;
INSERT INTO public.spotify_tokens (id) VALUES (1) ON CONFLICT DO NOTHING;

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql SET search_path = public;
CREATE TRIGGER touch_viewer_profiles BEFORE UPDATE ON public.viewer_profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER touch_app_settings BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER touch_spotify_tokens BEFORE UPDATE ON public.spotify_tokens
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.viewer_profiles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.song_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.wheel_spins;
ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_items;
ALTER PUBLICATION supabase_realtime ADD TABLE public.app_settings;
