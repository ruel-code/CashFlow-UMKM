-- ====================================================================
-- MIGRATION: 20260108000000_settings_profile.sql
-- DESCRIPTION: Pengaturan profil bisnis (mata uang, zona waktu, logo)
--              dan bucket storage untuk avatar serta logo usaha.
-- ====================================================================

-- 1. Kolom pengaturan tambahan pada bisnis
ALTER TABLE public.businesses
    ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
    ADD COLUMN IF NOT EXISTS logo_url TEXT;

-- 2. Bucket storage: avatar pengguna & logo bisnis
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    (
        'avatars',
        'avatars',
        true,
        2097152,
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    ),
    (
        'business-logos',
        'business-logos',
        true,
        2097152,
        ARRAY['image/jpeg', 'image/png', 'image/webp']
    )
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 3. Kebijakan baca publik untuk file gambar
DROP POLICY IF EXISTS "Avatar images are publicly readable" ON storage.objects;
CREATE POLICY "Avatar images are publicly readable"
ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Business logos are publicly readable" ON storage.objects;
CREATE POLICY "Business logos are publicly readable"
ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id = 'business-logos');

-- 4. Unggah avatar hanya pada folder milik pengguna sendiri
DROP POLICY IF EXISTS "Users can upload own avatar" ON storage.objects;
CREATE POLICY "Users can upload own avatar"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Users can update own avatar" ON storage.objects;
CREATE POLICY "Users can update own avatar"
ON storage.objects FOR UPDATE TO authenticated
USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Users can delete own avatar" ON storage.objects;
CREATE POLICY "Users can delete own avatar"
ON storage.objects FOR DELETE TO authenticated
USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

-- 5. Logo bisnis hanya dapat dikelola Pemilik/Admin pada folder bisnisnya
DROP POLICY IF EXISTS "Business admins can upload logo" ON storage.objects;
CREATE POLICY "Business admins can upload logo"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'business-logos'
    AND EXISTS (
        SELECT 1
        FROM public.business_members bm
        WHERE bm.business_id::text = (storage.foldername(name))[1]
          AND bm.user_id = auth.uid()
          AND bm.role IN ('owner', 'admin')
    )
);

DROP POLICY IF EXISTS "Business admins can update logo" ON storage.objects;
CREATE POLICY "Business admins can update logo"
ON storage.objects FOR UPDATE TO authenticated
USING (
    bucket_id = 'business-logos'
    AND EXISTS (
        SELECT 1
        FROM public.business_members bm
        WHERE bm.business_id::text = (storage.foldername(name))[1]
          AND bm.user_id = auth.uid()
          AND bm.role IN ('owner', 'admin')
    )
)
WITH CHECK (
    bucket_id = 'business-logos'
    AND EXISTS (
        SELECT 1
        FROM public.business_members bm
        WHERE bm.business_id::text = (storage.foldername(name))[1]
          AND bm.user_id = auth.uid()
          AND bm.role IN ('owner', 'admin')
    )
);

DROP POLICY IF EXISTS "Business admins can delete logo" ON storage.objects;
CREATE POLICY "Business admins can delete logo"
ON storage.objects FOR DELETE TO authenticated
USING (
    bucket_id = 'business-logos'
    AND EXISTS (
        SELECT 1
        FROM public.business_members bm
        WHERE bm.business_id::text = (storage.foldername(name))[1]
          AND bm.user_id = auth.uid()
          AND bm.role IN ('owner', 'admin')
    )
);

-- 6. RPC pembaruan pengaturan bisnis (khusus Pemilik)
CREATE OR REPLACE FUNCTION public.update_business_settings(
    p_business_id UUID,
    p_name VARCHAR,
    p_business_type VARCHAR,
    p_address TEXT DEFAULT NULL,
    p_phone VARCHAR DEFAULT NULL,
    p_currency VARCHAR DEFAULT 'IDR',
    p_timezone TEXT DEFAULT 'Asia/Jakarta',
    p_logo_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role VARCHAR;
    v_name VARCHAR;
    v_business_type VARCHAR;
    v_address TEXT;
    v_phone VARCHAR;
    v_currency VARCHAR;
    v_timezone TEXT;
    v_logo_url TEXT;
    v_result JSONB;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role <> 'owner' THEN
        RAISE EXCEPTION 'Hanya Pemilik yang dapat mengubah pengaturan bisnis';
    END IF;

    v_name := BTRIM(COALESCE(p_name, ''));
    IF CHAR_LENGTH(v_name) < 2 OR CHAR_LENGTH(v_name) > 150 THEN
        RAISE EXCEPTION 'Nama bisnis harus terdiri dari 2–150 karakter';
    END IF;

    v_business_type := BTRIM(COALESCE(p_business_type, ''));
    IF CHAR_LENGTH(v_business_type) < 2 OR CHAR_LENGTH(v_business_type) > 50 THEN
        RAISE EXCEPTION 'Jenis usaha harus terdiri dari 2–50 karakter';
    END IF;

    v_address := NULLIF(BTRIM(COALESCE(p_address, '')), '');
    IF v_address IS NOT NULL AND CHAR_LENGTH(v_address) > 500 THEN
        RAISE EXCEPTION 'Alamat bisnis maksimal 500 karakter';
    END IF;

    v_phone := NULLIF(BTRIM(COALESCE(p_phone, '')), '');
    IF v_phone IS NOT NULL AND v_phone !~ '^[0-9+() -]{6,30}$' THEN
        RAISE EXCEPTION 'Nomor telepon bisnis tidak valid';
    END IF;

    v_currency := UPPER(BTRIM(COALESCE(p_currency, 'IDR')));
    IF v_currency NOT IN ('IDR', 'USD', 'EUR', 'SGD', 'MYR', 'AUD') THEN
        RAISE EXCEPTION 'Mata uang tidak didukung';
    END IF;

    v_timezone := COALESCE(NULLIF(BTRIM(p_timezone), ''), 'Asia/Jakarta');
    IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = v_timezone) THEN
        RAISE EXCEPTION 'Zona waktu tidak valid';
    END IF;

    v_logo_url := NULLIF(BTRIM(COALESCE(p_logo_url, '')), '');
    IF v_logo_url IS NOT NULL THEN
        IF CHAR_LENGTH(v_logo_url) > 1000 OR v_logo_url !~* '^https?://' THEN
            RAISE EXCEPTION 'URL logo bisnis tidak valid';
        END IF;
    END IF;

    UPDATE public.businesses AS b
    SET name = v_name,
        business_type = v_business_type,
        address = v_address,
        phone = v_phone,
        currency = v_currency,
        timezone = v_timezone,
        logo_url = v_logo_url,
        updated_at = now()
    WHERE b.id = p_business_id
      AND b.owner_id = v_user_id
    RETURNING to_jsonb(b) INTO v_result;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'Bisnis tidak ditemukan atau Anda bukan Pemiliknya';
    END IF;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id,
        v_user_id,
        'UPDATE',
        'BUSINESS',
        p_business_id,
        jsonb_build_object(
            'name', v_name,
            'currency', v_currency,
            'timezone', v_timezone,
            'has_logo', v_logo_url IS NOT NULL
        )
    );

    RETURN v_result || jsonb_build_object('role', 'owner');
END;
$$;

REVOKE ALL ON FUNCTION public.update_business_settings(UUID, VARCHAR, VARCHAR, TEXT, VARCHAR, VARCHAR, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.update_business_settings(UUID, VARCHAR, VARCHAR, TEXT, VARCHAR, VARCHAR, TEXT, TEXT)
TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
