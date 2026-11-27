DROP POLICY IF EXISTS "Admins can view catalog" ON public.catalog_datasets;
GRANT SELECT ON public.catalog_datasets TO anon, authenticated;
CREATE POLICY "Anyone can view catalog" ON public.catalog_datasets FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.map_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL DEFAULT 'Untitled map',
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_public boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.map_sessions TO authenticated;
GRANT SELECT ON public.map_sessions TO anon;
GRANT ALL ON public.map_sessions TO service_role;
ALTER TABLE public.map_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage their maps" ON public.map_sessions FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Shared maps are viewable" ON public.map_sessions FOR SELECT TO anon, authenticated
  USING (is_public);
CREATE INDEX map_sessions_user_idx ON public.map_sessions(user_id, updated_at DESC);
CREATE TRIGGER map_sessions_touch BEFORE UPDATE ON public.map_sessions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();