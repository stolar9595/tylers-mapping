CREATE OR REPLACE FUNCTION public.get_shared_map(_id uuid)
RETURNS TABLE (name text, state jsonb, is_public boolean, is_mine boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.name, m.state, m.is_public, (auth.uid() IS NOT NULL AND m.user_id = auth.uid())
  FROM public.map_sessions m
  WHERE m.id = _id
    AND (m.is_public OR (auth.uid() IS NOT NULL AND m.user_id = auth.uid()))
$$;

REVOKE ALL ON FUNCTION public.get_shared_map(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_map(uuid) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Shared maps are viewable" ON public.map_sessions;
REVOKE SELECT ON public.map_sessions FROM anon;