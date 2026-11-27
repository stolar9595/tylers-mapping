CREATE TABLE public.admin_setup (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  claimed_by uuid,
  claimed_at timestamptz
);
GRANT ALL ON public.admin_setup TO service_role;
ALTER TABLE public.admin_setup ENABLE ROW LEVEL SECURITY;
INSERT INTO public.admin_setup(singleton, claimed_by, claimed_at)
SELECT true, user_id, now() FROM public.user_roles WHERE role = 'admin' ORDER BY id LIMIT 1;
INSERT INTO public.admin_setup(singleton) VALUES (true) ON CONFLICT DO NOTHING;

CREATE FUNCTION public.get_admin_setup_status()
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid(); first_user uuid; confirmed timestamptz;
BEGIN
  IF caller IS NULL THEN RETURN 'signed_out'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = caller AND role = 'admin') THEN RETURN 'admin'; END IF;
  IF EXISTS (SELECT 1 FROM public.admin_setup WHERE claimed_at IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN RETURN 'unavailable'; END IF;
  SELECT id INTO first_user FROM auth.users WHERE is_anonymous IS NOT TRUE ORDER BY created_at, id LIMIT 1;
  IF caller IS DISTINCT FROM first_user THEN RETURN 'unavailable'; END IF;
  SELECT email_confirmed_at INTO confirmed FROM auth.users WHERE id = caller;
  IF confirmed IS NULL THEN RETURN 'unconfirmed'; END IF;
  RETURN 'eligible';
END;
$$;
REVOKE ALL ON FUNCTION public.get_admin_setup_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_setup_status() TO authenticated;

CREATE FUNCTION public.claim_first_account_admin()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid(); first_user uuid; confirmed timestamptz; consumed timestamptz;
BEGIN
  IF caller IS NULL THEN RAISE EXCEPTION 'Sign in before claiming admin access.' USING ERRCODE = '42501'; END IF;
  SELECT claimed_at INTO consumed FROM public.admin_setup WHERE singleton = true FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Admin setup is unavailable.' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = caller AND role = 'admin') THEN RETURN 'admin'; END IF;
  IF consumed IS NOT NULL OR EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    RAISE EXCEPTION 'Admin setup has already been completed.' USING ERRCODE = '42501';
  END IF;
  SELECT id INTO first_user FROM auth.users WHERE is_anonymous IS NOT TRUE ORDER BY created_at, id LIMIT 1;
  IF caller IS DISTINCT FROM first_user THEN RAISE EXCEPTION 'Only the first registered account can claim admin access.' USING ERRCODE = '42501'; END IF;
  SELECT email_confirmed_at INTO confirmed FROM auth.users WHERE id = caller;
  IF confirmed IS NULL THEN RAISE EXCEPTION 'Confirm your email before claiming admin access.' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.user_roles(user_id, role) VALUES (caller, 'admin');
  UPDATE public.admin_setup SET claimed_by = caller, claimed_at = now() WHERE singleton = true;
  RETURN 'admin';
END;
$$;
REVOKE ALL ON FUNCTION public.claim_first_account_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_first_account_admin() TO authenticated;