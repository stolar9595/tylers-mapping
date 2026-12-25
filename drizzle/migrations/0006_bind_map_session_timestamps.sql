CREATE OR REPLACE FUNCTION public.stamp_map_session_times()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_at = now();
  ELSE
    NEW.created_at = OLD.created_at;
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.stamp_map_session_times() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS map_sessions_touch ON public.map_sessions;
CREATE TRIGGER map_sessions_stamp_times
  BEFORE INSERT OR UPDATE ON public.map_sessions
  FOR EACH ROW EXECUTE FUNCTION public.stamp_map_session_times();