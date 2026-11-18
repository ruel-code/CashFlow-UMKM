-- ====================================================================
-- MIGRATION: 20260110000000_team_rls_hardening.sql
-- DESCRIPTION: Menutup eskalasi peran tim dan memaksa semua perubahan tim melalui RPC
-- ENGINE: PostgreSQL 15+ (Supabase)
-- ====================================================================

-- 1. Cegah penambahan owner baru melalui tulisan langsung ke business_members
CREATE OR REPLACE FUNCTION public.validate_member_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_role VARCHAR;
    v_caller_email VARCHAR;
BEGIN
    IF NEW.role NOT IN ('owner', 'admin', 'cashier', 'staff') THEN
        RAISE EXCEPTION 'Role tidak valid. Role yang diizinkan: owner, admin, cashier, staff.';
    END IF;

    IF NEW.role = 'owner' THEN
        IF NEW.user_id != auth.uid()
           OR NOT EXISTS (
               SELECT 1 FROM public.businesses b
               WHERE b.id = NEW.business_id AND b.owner_id = auth.uid()
           )
        THEN
            RAISE EXCEPTION 'Akses ditolak: hanya pemilik bisnis yang dapat menetapkan role owner.';
        END IF;
        RETURN NEW;
    END IF;

    v_caller_role := public.get_user_business_role(NEW.business_id);
    IF v_caller_role NOT IN ('owner', 'admin') THEN
        SELECT email INTO v_caller_email
        FROM auth.users
        WHERE id = auth.uid();

        IF v_caller_email IS NULL THEN
            SELECT email INTO v_caller_email
            FROM public.profiles
            WHERE id = auth.uid();
        END IF;

        IF NEW.user_id != auth.uid()
           OR v_caller_email IS NULL
           OR NOT EXISTS (
               SELECT 1 FROM public.invitations i
               WHERE i.business_id = NEW.business_id
                 AND lower(i.email) = lower(v_caller_email)
                 AND i.role = NEW.role
                 AND i.status = 'pending'
                 AND i.expires_at >= now()
           )
        THEN
            RAISE EXCEPTION 'Akses ditolak: hanya Owner atau Admin yang dapat menambah anggota tim.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_member_insert ON public.business_members;
CREATE TRIGGER on_member_insert
BEFORE INSERT ON public.business_members
FOR EACH ROW EXECUTE FUNCTION public.validate_member_insert();

-- 2. RPC atomik untuk menghapus anggota / keluar dari tim
CREATE OR REPLACE FUNCTION public.remove_team_member(
    p_business_id UUID,
    p_member_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_role VARCHAR;
    v_target RECORD;
    v_action VARCHAR;
BEGIN
    v_caller_role := public.get_user_business_role(p_business_id);
    IF v_caller_role IS NULL THEN
        RAISE EXCEPTION 'Akses ditolak: Anda bukan anggota bisnis ini.';
    END IF;

    SELECT user_id, role INTO v_target
    FROM public.business_members
    WHERE id = p_member_id AND business_id = p_business_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Data anggota tim tidak ditemukan.';
    END IF;

    IF v_target.user_id != auth.uid() AND v_caller_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Akses ditolak: hanya Owner dan Admin yang dapat menghapus anggota tim.';
    END IF;

    v_action := CASE
        WHEN v_target.user_id = auth.uid() THEN 'LEAVE_TEAM'
        ELSE 'REMOVE_MEMBER'
    END;

    DELETE FROM public.business_members
    WHERE id = p_member_id AND business_id = p_business_id;

    INSERT INTO public.activity_logs (
        business_id, user_id, action, entity_name, entity_id, details
    )
    VALUES (
        p_business_id, auth.uid(), v_action, 'MEMBER', v_target.user_id,
        jsonb_build_object('role', v_target.role)
    );

    RETURN jsonb_build_object(
        'success', true,
        'member_id', p_member_id,
        'user_id', v_target.user_id
    );
END;
$$;

-- 3. Tutup tulisan langsung; semua perubahan tim wajib lewat RPC
REVOKE INSERT, UPDATE, DELETE ON public.business_members FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.invitations FROM anon, authenticated;

REVOKE ALL ON FUNCTION public.get_business_team_members(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_team_invitation(UUID, VARCHAR, VARCHAR) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.accept_team_invitation(VARCHAR) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_team_member_role(UUID, UUID, VARCHAR) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.revoke_team_invitation(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_invitation_preview(VARCHAR) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.remove_team_member(UUID, UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_business_team_members(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_team_invitation(UUID, VARCHAR, VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_team_invitation(VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_team_member_role(UUID, UUID, VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_team_invitation(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_invitation_preview(VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_team_member(UUID, UUID) TO authenticated;
