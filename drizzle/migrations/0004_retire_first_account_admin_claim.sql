-- First-account setup was completed by the owner; the self-service claim path is retired so that
-- no sign-up can ever grant itself the admin role. Admins are now added only by a direct database change.
REVOKE ALL ON FUNCTION public.claim_first_account_admin() FROM PUBLIC, anon, authenticated;
DROP FUNCTION public.claim_first_account_admin();

CREATE OR REPLACE FUNCTION public.get_admin_setup_status()
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid();
BEGIN
  IF caller IS NULL THEN RETURN 'signed_out'; END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = caller AND role = 'admin') THEN RETURN 'admin'; END IF;
  RETURN 'unavailable';
END;
$$;
REVOKE ALL ON FUNCTION public.get_admin_setup_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_setup_status() TO authenticated;

COMMENT ON TABLE public.admin_setup IS 'DEPRECATED: records the completed one-time admin setup; no function writes to it any more.';