-- ====================================================================
-- MIGRATION: 20260106000000_categories_accounts.sql
-- DESCRIPTION: Pengelolaan kategori dan rekening kas melalui RPC aman,
--              soft-delete kategori, transfer antar rekening, dan audit.
-- ====================================================================

-- 1. Cegah nama kategori aktif duplikat dalam tipe yang sama
CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_biz_type_active_name
    ON public.categories (business_id, type, LOWER(name))
    WHERE is_active = true;

-- 2. Tabel transfer antar rekening kas
CREATE TABLE IF NOT EXISTS public.cash_transfers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    from_account_id UUID NOT NULL REFERENCES public.cash_accounts(id) ON DELETE RESTRICT,
    to_account_id UUID NOT NULL REFERENCES public.cash_accounts(id) ON DELETE RESTRICT,
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    transfer_date TIMESTAMPTZ NOT NULL DEFAULT now(),
    notes TEXT,
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    idempotency_key UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT check_transfer_accounts_differ CHECK (from_account_id <> to_account_id)
);

ALTER TABLE public.cash_transfers ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_transfers_biz_idempotency
    ON public.cash_transfers (business_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cash_transfers_biz_date
    ON public.cash_transfers (business_id, transfer_date DESC);

CREATE INDEX IF NOT EXISTS idx_cash_transfers_from
    ON public.cash_transfers (from_account_id);

CREATE INDEX IF NOT EXISTS idx_cash_transfers_to
    ON public.cash_transfers (to_account_id);

CREATE POLICY "Members can view cash transfers of their business"
ON public.cash_transfers FOR SELECT TO authenticated
USING (public.is_business_member(business_id));

-- 3. Kategori dengan jumlah pemakaian
CREATE OR REPLACE FUNCTION public.get_categories_with_usage(p_business_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_result JSONB;
BEGIN
    IF NOT public.is_business_member(p_business_id) THEN
        RAISE EXCEPTION 'Akses ditolak: Anda bukan anggota bisnis ini';
    END IF;

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', c.id,
                'name', c.name,
                'type', c.type,
                'color', c.color,
                'icon', c.icon,
                'is_default', c.is_default,
                'is_active', c.is_active,
                'transaction_count', COALESCE(u.transaction_count, 0),
                'last_used_at', u.last_used_at,
                'created_at', c.created_at
            )
            ORDER BY c.type, c.is_active DESC, c.is_default DESC, c.name
        ),
        '[]'::jsonb
    )
    INTO v_result
    FROM public.categories c
    LEFT JOIN (
        SELECT
            category_id,
            COUNT(*) AS transaction_count,
            MAX(transaction_date) AS last_used_at
        FROM public.transactions
        WHERE business_id = p_business_id
        GROUP BY category_id
    ) AS u ON u.category_id = c.id
    WHERE c.business_id = p_business_id;

    RETURN v_result;
END;
$$;

-- 4. Simpan / ubah kategori
CREATE OR REPLACE FUNCTION public.save_category(
    p_business_id UUID,
    p_name VARCHAR,
    p_type VARCHAR,
    p_color VARCHAR DEFAULT '#10B981',
    p_icon VARCHAR DEFAULT 'Tag',
    p_is_active BOOLEAN DEFAULT TRUE,
    p_category_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role VARCHAR;
    v_name VARCHAR;
    v_category public.categories%ROWTYPE;
    v_other_active INTEGER;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Hanya Pemilik dan Admin yang dapat mengelola kategori';
    END IF;

    IF p_type IS NULL OR p_type NOT IN ('income', 'expense') THEN
        RAISE EXCEPTION 'Tipe kategori tidak valid';
    END IF;

    v_name := NULLIF(BTRIM(p_name), '');
    IF v_name IS NULL OR LENGTH(v_name) < 2 THEN
        RAISE EXCEPTION 'Nama kategori minimal 2 karakter';
    END IF;
    IF LENGTH(v_name) > 100 THEN
        RAISE EXCEPTION 'Nama kategori maksimal 100 karakter';
    END IF;

    IF p_color IS NULL OR p_color !~ '^#[0-9A-Fa-f]{6}$' THEN
        RAISE EXCEPTION 'Warna kategori tidak valid';
    END IF;

    IF p_icon IS NULL OR LENGTH(BTRIM(p_icon)) = 0 THEN
        RAISE EXCEPTION 'Ikon kategori wajib dipilih';
    END IF;

    IF p_category_id IS NULL THEN
        IF NOT p_is_active THEN
            RAISE EXCEPTION 'Kategori baru harus aktif';
        END IF;

        INSERT INTO public.categories (business_id, name, type, color, icon, is_active)
        VALUES (p_business_id, v_name, p_type, LOWER(p_color), BTRIM(p_icon), true)
        RETURNING * INTO v_category;
    ELSE
        SELECT * INTO v_category
        FROM public.categories
        WHERE id = p_category_id AND business_id = p_business_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Kategori tidak ditemukan';
        END IF;

        IF p_type <> v_category.type THEN
            RAISE EXCEPTION 'Tipe kategori tidak dapat diubah. Buat kategori baru pada tipe yang diinginkan';
        END IF;

        IF v_category.is_active AND NOT p_is_active THEN
            SELECT COUNT(*) INTO v_other_active
            FROM public.categories
            WHERE business_id = p_business_id
              AND type = v_category.type
              AND is_active = true
              AND id <> p_category_id;

            IF v_other_active = 0 THEN
                RAISE EXCEPTION 'Minimal satu kategori aktif harus tersedia untuk tipe ini';
            END IF;
        END IF;

        UPDATE public.categories
        SET name = v_name,
            type = p_type,
            color = LOWER(p_color),
            icon = BTRIM(p_icon),
            is_active = p_is_active
        WHERE id = p_category_id AND business_id = p_business_id
        RETURNING * INTO v_category;
    END IF;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, CASE WHEN p_category_id IS NULL THEN 'CREATE' ELSE 'UPDATE' END,
        'CATEGORY', v_category.id,
        jsonb_build_object(
            'name', v_category.name,
            'type', v_category.type,
            'is_active', v_category.is_active
        )
    );

    RETURN v_category.id;
END;
$$;

-- 5. Rekening kas dengan statistik pemakaian
CREATE OR REPLACE FUNCTION public.get_cash_accounts(p_business_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_result JSONB;
BEGIN
    IF NOT public.is_business_member(p_business_id) THEN
        RAISE EXCEPTION 'Akses ditolak: Anda bukan anggota bisnis ini';
    END IF;

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', a.id,
                'name', a.name,
                'account_type', a.account_type,
                'account_number', a.account_number,
                'balance', a.balance,
                'is_active', a.is_active,
                'transaction_count', COALESCE(t.transaction_count, 0),
                'last_activity_at', t.last_activity_at,
                'created_at', a.created_at
            )
            ORDER BY a.is_active DESC, a.name
        ),
        '[]'::jsonb
    )
    INTO v_result
    FROM public.cash_accounts a
    LEFT JOIN (
        SELECT
            account_id,
            COUNT(*) AS transaction_count,
            MAX(transaction_date) AS last_activity_at
        FROM public.transactions
        WHERE business_id = p_business_id
        GROUP BY account_id
    ) AS t ON t.account_id = a.id
    WHERE a.business_id = p_business_id;

    RETURN v_result;
END;
$$;

-- 6. Simpan / ubah rekening kas tanpa menyentuh saldo
CREATE OR REPLACE FUNCTION public.save_cash_account(
    p_business_id UUID,
    p_name VARCHAR,
    p_account_type VARCHAR,
    p_account_number VARCHAR DEFAULT NULL,
    p_is_active BOOLEAN DEFAULT TRUE,
    p_account_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role VARCHAR;
    v_name VARCHAR;
    v_account public.cash_accounts%ROWTYPE;
    v_other_active INTEGER;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Hanya Pemilik dan Admin yang dapat mengelola rekening kas';
    END IF;

    v_name := NULLIF(BTRIM(p_name), '');
    IF v_name IS NULL OR LENGTH(v_name) < 2 THEN
        RAISE EXCEPTION 'Nama rekening minimal 2 karakter';
    END IF;
    IF LENGTH(v_name) > 100 THEN
        RAISE EXCEPTION 'Nama rekening maksimal 100 karakter';
    END IF;

    IF p_account_type IS NULL OR p_account_type NOT IN ('cash', 'bank', 'ewallet', 'other') THEN
        RAISE EXCEPTION 'Tipe rekening tidak valid';
    END IF;

    IF LENGTH(COALESCE(p_account_number, '')) > 100 THEN
        RAISE EXCEPTION 'Nomor rekening maksimal 100 karakter';
    END IF;

    IF p_account_id IS NULL THEN
        IF NOT p_is_active THEN
            RAISE EXCEPTION 'Rekening baru harus aktif';
        END IF;

        INSERT INTO public.cash_accounts (
            business_id, name, account_type, account_number, balance, is_active
        )
        VALUES (
            p_business_id, v_name, p_account_type,
            NULLIF(BTRIM(p_account_number), ''), 0, true
        )
        RETURNING * INTO v_account;
    ELSE
        SELECT * INTO v_account
        FROM public.cash_accounts
        WHERE id = p_account_id AND business_id = p_business_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Rekening kas tidak ditemukan';
        END IF;

        IF v_account.is_active AND NOT p_is_active THEN
            IF v_account.balance <> 0 THEN
                RAISE EXCEPTION 'Rekening dengan saldo tidak nol tidak dapat dinonaktifkan. Pindahkan saldo terlebih dahulu';
            END IF;

            SELECT COUNT(*) INTO v_other_active
            FROM public.cash_accounts
            WHERE business_id = p_business_id
              AND is_active = true
              AND id <> p_account_id;

            IF v_other_active = 0 THEN
                RAISE EXCEPTION 'Minimal satu rekening kas aktif harus tersedia';
            END IF;
        END IF;

        UPDATE public.cash_accounts
        SET name = v_name,
            account_type = p_account_type,
            account_number = NULLIF(BTRIM(p_account_number), ''),
            is_active = p_is_active
        WHERE id = p_account_id AND business_id = p_business_id
        RETURNING * INTO v_account;
    END IF;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, CASE WHEN p_account_id IS NULL THEN 'CREATE' ELSE 'UPDATE' END,
        'CASH_ACCOUNT', v_account.id,
        jsonb_build_object(
            'name', v_account.name,
            'account_type', v_account.account_type,
            'is_active', v_account.is_active
        )
    );

    RETURN v_account.id;
END;
$$;

-- 7. Hapus rekening kas yang belum pernah dipakai
CREATE OR REPLACE FUNCTION public.delete_cash_account(
    p_business_id UUID,
    p_account_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role VARCHAR;
    v_account public.cash_accounts%ROWTYPE;
    v_usage INTEGER;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role <> 'owner' THEN
        RAISE EXCEPTION 'Hanya Pemilik yang dapat menghapus rekening kas';
    END IF;

    SELECT * INTO v_account
    FROM public.cash_accounts
    WHERE id = p_account_id AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rekening kas tidak ditemukan';
    END IF;

    IF v_account.balance <> 0 THEN
        RAISE EXCEPTION 'Rekening dengan saldo tidak nol tidak dapat dihapus';
    END IF;

    SELECT COUNT(*) INTO v_usage
    FROM (
        SELECT 1 FROM public.transactions
        WHERE business_id = p_business_id AND account_id = p_account_id
        UNION ALL
        SELECT 1 FROM public.debt_payments
        WHERE business_id = p_business_id AND account_id = p_account_id
        UNION ALL
        SELECT 1 FROM public.cash_transfers
        WHERE business_id = p_business_id
          AND (from_account_id = p_account_id OR to_account_id = p_account_id)
    ) AS usage_rows;

    IF v_usage > 0 THEN
        RAISE EXCEPTION 'Rekening yang sudah memiliki riwayat transaksi tidak dapat dihapus. Nonaktifkan saja';
    END IF;

    DELETE FROM public.cash_accounts
    WHERE id = p_account_id AND business_id = p_business_id;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, 'DELETE', 'CASH_ACCOUNT', p_account_id,
        jsonb_build_object('name', v_account.name, 'account_type', v_account.account_type)
    );

    RETURN true;
END;
$$;

-- 8. Transfer antar rekening kas
CREATE OR REPLACE FUNCTION public.transfer_between_accounts(
    p_business_id UUID,
    p_from_account_id UUID,
    p_to_account_id UUID,
    p_amount NUMERIC,
    p_transfer_date TIMESTAMPTZ DEFAULT now(),
    p_notes TEXT DEFAULT NULL,
    p_idempotency_key UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role VARCHAR;
    v_from public.cash_accounts%ROWTYPE;
    v_to public.cash_accounts%ROWTYPE;
    v_transfer_id UUID;
    v_existing_id UUID;
    v_effective_date TIMESTAMPTZ;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Hanya Pemilik dan Admin yang dapat melakukan transfer antar rekening';
    END IF;

    IF p_from_account_id IS NULL OR p_to_account_id IS NULL THEN
        RAISE EXCEPTION 'Rekening sumber dan tujuan wajib dipilih';
    END IF;

    IF p_from_account_id = p_to_account_id THEN
        RAISE EXCEPTION 'Rekening sumber dan tujuan harus berbeda';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 9999999999999.99 THEN
        RAISE EXCEPTION 'Nominal transfer harus lebih besar dari 0 dan tidak melebihi batas';
    END IF;

    IF LENGTH(COALESCE(p_notes, '')) > 500 THEN
        RAISE EXCEPTION 'Catatan transfer maksimal 500 karakter';
    END IF;

    v_effective_date := COALESCE(p_transfer_date, now());

    IF p_idempotency_key IS NOT NULL THEN
        SELECT id INTO v_existing_id
        FROM public.cash_transfers
        WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key;

        IF v_existing_id IS NOT NULL THEN
            RETURN v_existing_id;
        END IF;
    END IF;

    PERFORM 1
    FROM public.cash_accounts
    WHERE business_id = p_business_id
      AND id IN (p_from_account_id, p_to_account_id)
    ORDER BY id
    FOR UPDATE;

    SELECT * INTO v_from
    FROM public.cash_accounts
    WHERE id = p_from_account_id AND business_id = p_business_id;

    SELECT * INTO v_to
    FROM public.cash_accounts
    WHERE id = p_to_account_id AND business_id = p_business_id;

    IF v_from.id IS NULL OR NOT v_from.is_active THEN
        RAISE EXCEPTION 'Rekening sumber tidak ditemukan atau tidak aktif';
    END IF;

    IF v_to.id IS NULL OR NOT v_to.is_active THEN
        RAISE EXCEPTION 'Rekening tujuan tidak ditemukan atau tidak aktif';
    END IF;

    IF v_from.balance < p_amount THEN
        RAISE EXCEPTION 'Saldo rekening sumber tidak mencukupi';
    END IF;

    UPDATE public.cash_accounts
    SET balance = balance - p_amount
    WHERE id = p_from_account_id AND business_id = p_business_id;

    UPDATE public.cash_accounts
    SET balance = balance + p_amount
    WHERE id = p_to_account_id AND business_id = p_business_id;

    INSERT INTO public.cash_transfers (
        business_id, from_account_id, to_account_id, amount,
        transfer_date, notes, created_by, idempotency_key
    )
    VALUES (
        p_business_id, p_from_account_id, p_to_account_id, p_amount,
        v_effective_date, NULLIF(BTRIM(p_notes), ''), v_user_id, p_idempotency_key
    )
    RETURNING id INTO v_transfer_id;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, 'TRANSFER', 'CASH_ACCOUNT', v_transfer_id,
        jsonb_build_object(
            'from_account_id', p_from_account_id,
            'to_account_id', p_to_account_id,
            'amount', p_amount,
            'transfer_date', v_effective_date
        )
    );

    RETURN v_transfer_id;
EXCEPTION
    WHEN unique_violation THEN
        IF p_idempotency_key IS NOT NULL THEN
            SELECT id INTO v_existing_id
            FROM public.cash_transfers
            WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key;

            IF v_existing_id IS NOT NULL THEN
                RETURN v_existing_id;
            END IF;
        END IF;
        RAISE;
END;
$$;

-- 9. Riwayat transfer
CREATE OR REPLACE FUNCTION public.get_cash_transfers(
    p_business_id UUID,
    p_limit INTEGER DEFAULT 10
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_result JSONB;
    v_limit INTEGER;
BEGIN
    IF NOT public.is_business_member(p_business_id) THEN
        RAISE EXCEPTION 'Akses ditolak: Anda bukan anggota bisnis ini';
    END IF;

    v_limit := LEAST(GREATEST(COALESCE(p_limit, 10), 1), 50);

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', x.id,
                'from_account_id', x.from_account_id,
                'to_account_id', x.to_account_id,
                'from_account_name', x.from_account_name,
                'to_account_name', x.to_account_name,
                'amount', x.amount,
                'transfer_date', x.transfer_date,
                'notes', x.notes,
                'created_by_name', x.created_by_name
            )
            ORDER BY x.transfer_date DESC
        ),
        '[]'::jsonb
    )
    INTO v_result
    FROM (
        SELECT
            t.id,
            t.from_account_id,
            t.to_account_id,
            fa.name AS from_account_name,
            ta.name AS to_account_name,
            t.amount,
            t.transfer_date,
            t.notes,
            p.full_name AS created_by_name
        FROM public.cash_transfers t
        JOIN public.cash_accounts fa ON fa.id = t.from_account_id
        JOIN public.cash_accounts ta ON ta.id = t.to_account_id
        LEFT JOIN public.profiles p ON p.id = t.created_by
        WHERE t.business_id = p_business_id
        ORDER BY t.transfer_date DESC
        LIMIT v_limit
    ) AS x;

    RETURN v_result;
END;
$$;

-- 10. Kunci akses tulis langsung; semua perubahan melalui RPC
DROP POLICY IF EXISTS "Owners and Admins can insert cash accounts" ON public.cash_accounts;
DROP POLICY IF EXISTS "Owners and Admins can update cash accounts" ON public.cash_accounts;
DROP POLICY IF EXISTS "Owners can delete cash accounts" ON public.cash_accounts;
DROP POLICY IF EXISTS "Owners and Admins can create categories" ON public.categories;
DROP POLICY IF EXISTS "Owners and Admins can update categories" ON public.categories;
DROP POLICY IF EXISTS "Owners and Admins can delete custom categories" ON public.categories;

REVOKE INSERT, UPDATE, DELETE ON public.cash_accounts FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.categories FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.cash_transfers FROM anon, authenticated;

REVOKE ALL ON FUNCTION public.get_categories_with_usage(UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_categories_with_usage(UUID)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.save_category(UUID, VARCHAR, VARCHAR, VARCHAR, VARCHAR, BOOLEAN, UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_category(UUID, VARCHAR, VARCHAR, VARCHAR, VARCHAR, BOOLEAN, UUID)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_cash_accounts(UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_cash_accounts(UUID)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.save_cash_account(UUID, VARCHAR, VARCHAR, VARCHAR, BOOLEAN, UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_cash_account(UUID, VARCHAR, VARCHAR, VARCHAR, BOOLEAN, UUID)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.delete_cash_account(UUID, UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_cash_account(UUID, UUID)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.transfer_between_accounts(UUID, UUID, UUID, NUMERIC, TIMESTAMPTZ, TEXT, UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_between_accounts(UUID, UUID, UUID, NUMERIC, TIMESTAMPTZ, TEXT, UUID)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_cash_transfers(UUID, INTEGER)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_cash_transfers(UUID, INTEGER)
TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
