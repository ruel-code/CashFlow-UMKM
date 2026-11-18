-- ====================================================================
-- MIGRATION: 20260109000000_team_invitation_preview.sql
-- DESCRIPTION: Preview undangan tim aman untuk calon anggota melalui token
-- ENGINE: PostgreSQL 15+ (Supabase)
-- ====================================================================

CREATE OR REPLACE FUNCTION public.get_invitation_preview(p_token VARCHAR)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_invitation RECORD;
    v_caller_email VARCHAR;
    v_business_name VARCHAR;
    v_status VARCHAR;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terautentikasi. Silakan masuk terlebih dahulu.';
    END IF;

    SELECT * INTO v_invitation
    FROM public.invitations
    WHERE token = p_token;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Undangan tidak ditemukan atau tautan tidak valid.';
    END IF;

    SELECT email INTO v_caller_email
    FROM auth.users
    WHERE id = auth.uid();

    IF v_caller_email IS NULL THEN
        SELECT email INTO v_caller_email
        FROM public.profiles
        WHERE id = auth.uid();
    END IF;

    SELECT name INTO v_business_name
    FROM public.businesses
    WHERE id = v_invitation.business_id;

    v_status := v_invitation.status;
    IF v_status = 'pending' AND v_invitation.expires_at < now() THEN
        v_status := 'expired';
    END IF;

    RETURN jsonb_build_object(
        'email', v_invitation.email,
        'role', v_invitation.role,
        'status', v_status,
        'expires_at', v_invitation.expires_at,
        'business_name', COALESCE(v_business_name, 'Bisnis'),
        'email_matches', lower(trim(v_invitation.email)) = lower(trim(COALESCE(v_caller_email, '')))
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_invitation_preview(VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invitation_preview(VARCHAR) TO authenticated;
