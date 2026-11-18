-- ====================================================================
-- MIGRATION: 20260102000000_team_management_rbac.sql
-- DESCRIPTION: Peningkatan Manajemen Tim, Undangan & Keamanan Hak Akses (RBAC)
-- ENGINE: PostgreSQL 15+ (Supabase)
-- STANDAR: Zero Trust Multi-Tenant, Server-Side Privilege Guard, RLS
-- ====================================================================

-- 1. Tambah kolom email pada public.profiles jika belum ada
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email VARCHAR(255);

-- 2. Perbarui trigger handle_new_user agar merekam email pengguna
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, email, avatar_url)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'avatar_url', '')
    )
    ON CONFLICT (id) DO UPDATE SET
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        email = COALESCE(EXCLUDED.email, public.profiles.email);
    RETURN NEW;
END;
$$;

-- 3. Sinkronkan email yang sudah ada dari auth.users ke public.profiles
UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE p.id = u.id AND (p.email IS NULL OR p.email = '');

-- ====================================================================
-- 4. KEBIJAKAN INTEGRITAS ANGGOTA TIM (TRIGGERS PENCEGAH PRIVILEGE ESCALATION)
-- ====================================================================

-- Trigger sebelum penghapusan anggota tim
CREATE OR REPLACE FUNCTION public.validate_member_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_role VARCHAR;
BEGIN
    -- Owner tidak boleh dihapus sama sekali dari bisnis
    IF OLD.role = 'owner' THEN
        RAISE EXCEPTION 'Pemilik Usaha (Owner) tidak dapat dihapus dari bisnis.';
    END IF;

    -- Pengguna keluar dari tim sendiri (selama bukan owner)
    IF OLD.user_id = auth.uid() THEN
        RETURN OLD;
    END IF;

    -- Validasi wewenang penghapus
    v_caller_role := public.get_user_business_role(OLD.business_id);
    IF v_caller_role = 'owner' THEN
        RETURN OLD;
    ELSIF v_caller_role = 'admin' THEN
        -- Admin TIDAK BOLEH menghapus sesama Admin atau Owner!
        IF OLD.role IN ('owner', 'admin') THEN
            RAISE EXCEPTION 'Akses ditolak: Admin tidak dapat menghapus sesama Admin atau Pemilik.';
        END IF;
        RETURN OLD;
    ELSE
        RAISE EXCEPTION 'Akses ditolak: Hanya Owner dan Admin yang berhak menghapus anggota tim.';
    END IF;
END;
$$;

CREATE OR REPLACE TRIGGER on_member_delete
BEFORE DELETE ON public.business_members
FOR EACH ROW EXECUTE FUNCTION public.validate_member_deletion();

-- Trigger sebelum pengubahan anggota tim (Update Role Guard)
CREATE OR REPLACE FUNCTION public.validate_member_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_role VARCHAR;
BEGIN
    -- 1. Owner tidak boleh diturunkan rolenya
    IF OLD.role = 'owner' AND NEW.role != 'owner' THEN
        RAISE EXCEPTION 'Role Pemilik Usaha (Owner) tidak dapat diubah atau diturunkan.';
    END IF;

    -- 2. Cegah pengubahan role menjadi owner langsung
    IF OLD.role != 'owner' AND NEW.role = 'owner' THEN
        RAISE EXCEPTION 'Tidak dapat menaikkan anggota menjadi Owner secara langsung.';
    END IF;

    -- 3. Cegah pengguna mengubah role akun dirinya sendiri
    IF OLD.user_id = auth.uid() AND OLD.role != NEW.role THEN
        RAISE EXCEPTION 'Anda tidak diizinkan mengubah role akun Anda sendiri.';
    END IF;

    -- 4. Hanya Owner yang boleh mengubah role anggota tim
    v_caller_role := public.get_user_business_role(OLD.business_id);
    IF v_caller_role != 'owner' THEN
        RAISE EXCEPTION 'Akses ditolak: Hanya Pemilik Usaha (Owner) yang berhak mengubah role anggota tim.';
    END IF;

    -- 5. Role yang valid hanya admin, cashier, staff
    IF NEW.role NOT IN ('admin', 'cashier', 'staff') THEN
        RAISE EXCEPTION 'Role tidak valid. Role yang diizinkan: admin, cashier, staff.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER on_member_update
BEFORE UPDATE ON public.business_members
FOR EACH ROW EXECUTE FUNCTION public.validate_member_update();

-- ====================================================================
-- 5. PROSEDUR ATOMIK: PENGAMBILAN ANGGOTA TIM LENGKAP
-- ====================================================================
CREATE OR REPLACE FUNCTION public.get_business_team_members(p_business_id UUID)
RETURNS TABLE (
    member_id UUID,
    user_id UUID,
    role VARCHAR,
    joined_at TIMESTAMPTZ,
    full_name VARCHAR,
    email VARCHAR,
    avatar_url TEXT,
    phone_number VARCHAR
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_business_member(p_business_id) THEN
        RAISE EXCEPTION 'Akses ditolak: Anda bukan anggota bisnis ini.';
    END IF;

    RETURN QUERY
    SELECT 
        bm.id AS member_id,
        bm.user_id,
        bm.role,
        bm.joined_at,
        p.full_name,
        p.email,
        p.avatar_url,
        p.phone_number
    FROM public.business_members bm
    LEFT JOIN public.profiles p ON p.id = bm.user_id
    WHERE bm.business_id = p_business_id
    ORDER BY 
        CASE bm.role
            WHEN 'owner' THEN 1
            WHEN 'admin' THEN 2
            WHEN 'cashier' THEN 3
            WHEN 'staff' THEN 4
            ELSE 5
        END,
        bm.joined_at ASC;
END;
$$;

-- ====================================================================
-- 6. PROSEDUR ATOMIK: PEMBUATAN UNDANGAN ANGGOTA TIM
-- ====================================================================
CREATE OR REPLACE FUNCTION public.create_team_invitation(
    p_business_id UUID,
    p_email VARCHAR,
    p_role VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_role VARCHAR;
    v_token VARCHAR;
    v_invitation_id UUID;
    v_clean_email VARCHAR;
    v_existing_member BOOLEAN;
BEGIN
    v_caller_role := public.get_user_business_role(p_business_id);
    IF v_caller_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Akses ditolak: Hanya Owner atau Admin yang berhak mengundang anggota baru.';
    END IF;

    IF p_role NOT IN ('admin', 'cashier', 'staff') THEN
        RAISE EXCEPTION 'Role tidak valid. Role yang diizinkan untuk diundang: admin, cashier, staff.';
    END IF;

    v_clean_email := LOWER(TRIM(p_email));
    IF v_clean_email IS NULL OR v_clean_email = '' OR v_clean_email NOT LIKE '%@%.%' THEN
        RAISE EXCEPTION 'Format alamat email tidak valid.';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.business_members bm
        JOIN public.profiles p ON p.id = bm.user_id
        WHERE bm.business_id = p_business_id
        AND LOWER(p.email) = v_clean_email
    ) INTO v_existing_member;

    IF v_existing_member THEN
        RAISE EXCEPTION 'Pengguna dengan email ini sudah menjadi anggota tim aktif di bisnis Anda.';
    END IF;

    UPDATE public.invitations
    SET status = 'revoked'
    WHERE business_id = p_business_id
    AND LOWER(email) = v_clean_email
    AND status = 'pending';

    v_token := encode(gen_random_bytes(24), 'hex');

    INSERT INTO public.invitations (
        business_id, email, role, token, status, invited_by, expires_at
    )
    VALUES (
        p_business_id, v_clean_email, p_role, v_token, 'pending', auth.uid(), (now() + INTERVAL '7 days')
    )
    RETURNING id INTO v_invitation_id;

    INSERT INTO public.activity_logs (
        business_id, user_id, action, entity_name, entity_id, details
    )
    VALUES (
        p_business_id, auth.uid(), 'CREATE', 'INVITATION', v_invitation_id,
        jsonb_build_object('email', v_clean_email, 'role', p_role)
    );

    RETURN jsonb_build_object(
        'id', v_invitation_id,
        'email', v_clean_email,
        'role', p_role,
        'token', v_token,
        'status', 'pending',
        'expires_at', (now() + INTERVAL '7 days')
    );
END;
$$;

-- ====================================================================
-- 7. PROSEDUR ATOMIK: PENERIMAAN UNDANGAN (ACCEPT INVITATION)
-- ====================================================================
CREATE OR REPLACE FUNCTION public.accept_team_invitation(
    p_token VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_invitation RECORD;
    v_caller_id UUID;
    v_caller_email VARCHAR;
    v_business_name VARCHAR;
BEGIN
    v_caller_id := auth.uid();
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terautentikasi. Silakan masuk terlebih dahulu.';
    END IF;

    SELECT email INTO v_caller_email FROM auth.users WHERE id = v_caller_id;
    IF v_caller_email IS NULL THEN
        SELECT email INTO v_caller_email FROM public.profiles WHERE id = v_caller_id;
    END IF;

    SELECT * INTO v_invitation
    FROM public.invitations
    WHERE token = p_token;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Undangan tidak ditemukan atau token tidak valid.';
    END IF;

    IF v_invitation.status = 'accepted' THEN
        RAISE EXCEPTION 'Undangan ini sudah pernah diterima sebelumnya.';
    END IF;

    IF v_invitation.status = 'revoked' THEN
        RAISE EXCEPTION 'Undangan ini telah dibatalkan oleh pengundang.';
    END IF;

    IF v_invitation.expires_at < now() THEN
        UPDATE public.invitations SET status = 'expired' WHERE id = v_invitation.id;
        RAISE EXCEPTION 'Undangan ini telah kedaluwarsa.';
    END IF;

    IF LOWER(TRIM(v_invitation.email)) != LOWER(TRIM(v_caller_email)) THEN
        RAISE EXCEPTION 'Undangan ini ditujukan untuk email %, sedangkan Anda masuk sebagai %. Silakan masuk dengan akun yang sesuai.',
            v_invitation.email, v_caller_email;
    END IF;

    SELECT name INTO v_business_name FROM public.businesses WHERE id = v_invitation.business_id;

    INSERT INTO public.business_members (business_id, user_id, role, joined_at)
    VALUES (v_invitation.business_id, v_caller_id, v_invitation.role, now())
    ON CONFLICT (business_id, user_id)
    DO UPDATE SET role = EXCLUDED.role;

    UPDATE public.invitations
    SET status = 'accepted'
    WHERE id = v_invitation.id;

    INSERT INTO public.activity_logs (
        business_id, user_id, action, entity_name, entity_id, details
    )
    VALUES (
        v_invitation.business_id, v_caller_id, 'JOIN', 'MEMBER', v_caller_id,
        jsonb_build_object('role', v_invitation.role, 'email', v_caller_email)
    );

    RETURN jsonb_build_object(
        'success', true,
        'business_id', v_invitation.business_id,
        'business_name', v_business_name,
        'role', v_invitation.role
    );
END;
$$;

-- ====================================================================
-- 8. PROSEDUR ATOMIK: PENGUBAHAN ROLE ANGGOTA TIM
-- ====================================================================
CREATE OR REPLACE FUNCTION public.update_team_member_role(
    p_business_id UUID,
    p_member_id UUID,
    p_new_role VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_role VARCHAR;
    v_target_member RECORD;
BEGIN
    v_caller_role := public.get_user_business_role(p_business_id);
    IF v_caller_role != 'owner' THEN
        RAISE EXCEPTION 'Akses ditolak: Hanya Pemilik Usaha (Owner) yang berhak mengubah role anggota tim.';
    END IF;

    IF p_new_role NOT IN ('admin', 'cashier', 'staff') THEN
        RAISE EXCEPTION 'Role tujuan tidak valid. Role yang diizinkan: admin, cashier, staff.';
    END IF;

    SELECT * INTO v_target_member
    FROM public.business_members
    WHERE id = p_member_id AND business_id = p_business_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Data anggota tim tidak ditemukan.';
    END IF;

    IF v_target_member.role = 'owner' THEN
        RAISE EXCEPTION 'Role Pemilik Usaha (Owner) tidak dapat diubah atau diturunkan.';
    END IF;

    IF v_target_member.user_id = auth.uid() THEN
        RAISE EXCEPTION 'Anda tidak dapat mengubah role akun Anda sendiri.';
    END IF;

    UPDATE public.business_members
    SET role = p_new_role
    WHERE id = p_member_id;

    INSERT INTO public.activity_logs (
        business_id, user_id, action, entity_name, entity_id, details
    )
    VALUES (
        p_business_id, auth.uid(), 'UPDATE_ROLE', 'MEMBER', v_target_member.user_id,
        jsonb_build_object('old_role', v_target_member.role, 'new_role', p_new_role)
    );

    RETURN jsonb_build_object(
        'success', true,
        'member_id', p_member_id,
        'new_role', p_new_role
    );
END;
$$;

-- ====================================================================
-- 9. PROSEDUR ATOMIK: PEMBATALAN UNDANGAN (REVOKE INVITATION)
-- ====================================================================
CREATE OR REPLACE FUNCTION public.revoke_team_invitation(
    p_business_id UUID,
    p_invitation_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_role VARCHAR;
    v_invitation RECORD;
BEGIN
    v_caller_role := public.get_user_business_role(p_business_id);
    IF v_caller_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Akses ditolak: Hanya Owner atau Admin yang dapat membatalkan undangan.';
    END IF;

    SELECT * INTO v_invitation
    FROM public.invitations
    WHERE id = p_invitation_id AND business_id = p_business_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Undangan tidak ditemukan.';
    END IF;

    IF v_invitation.status != 'pending' THEN
        RAISE EXCEPTION 'Hanya undangan dengan status pending yang dapat dibatalkan.';
    END IF;

    UPDATE public.invitations
    SET status = 'revoked'
    WHERE id = p_invitation_id;

    INSERT INTO public.activity_logs (
        business_id, user_id, action, entity_name, entity_id, details
    )
    VALUES (
        p_business_id, auth.uid(), 'REVOKE_INVITATION', 'INVITATION', p_invitation_id,
        jsonb_build_object('email', v_invitation.email, 'role', v_invitation.role)
    );

    RETURN jsonb_build_object('success', true, 'invitation_id', p_invitation_id);
END;
$$;
