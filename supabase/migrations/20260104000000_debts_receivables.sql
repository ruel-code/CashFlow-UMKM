-- ====================================================================
-- MIGRATION: 20260104000000_debts_receivables.sql
-- DESCRIPTION: Modul Utang & Piutang dengan RPC atomik, idempotensi,
--              validasi lintas bisnis, dan penguatan RLS/grants.
-- ====================================================================

-- 1. Kolom tanggal transaksi dan idempotensi
ALTER TABLE public.debts
    ADD COLUMN IF NOT EXISTS transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
    ADD COLUMN IF NOT EXISTS idempotency_key UUID;

ALTER TABLE public.receivables
    ADD COLUMN IF NOT EXISTS transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
    ADD COLUMN IF NOT EXISTS idempotency_key UUID;

ALTER TABLE public.debt_payments
    ADD COLUMN IF NOT EXISTS idempotency_key UUID;

-- Sinkronkan data lama tanpa tanggal transaksi
UPDATE public.debts
SET transaction_date = created_at::date
WHERE transaction_date IS NULL;

UPDATE public.receivables
SET transaction_date = created_at::date
WHERE transaction_date IS NULL;

-- 2. Indeks unik idempotensi (partial, aman untuk data lama)
CREATE UNIQUE INDEX IF NOT EXISTS idx_debts_biz_idempotency
    ON public.debts (business_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_receivables_biz_idempotency
    ON public.receivables (business_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_debt_payments_biz_idempotency
    ON public.debt_payments (business_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_debts_biz_due
    ON public.debts (business_id, due_date, status);

CREATE INDEX IF NOT EXISTS idx_receivables_biz_due
    ON public.receivables (business_id, due_date, status);

CREATE INDEX IF NOT EXISTS idx_debt_payments_target
    ON public.debt_payments (business_id, COALESCE(debt_id, receivable_id), payment_date DESC);

-- 3. RPC membuat utang / piutang
CREATE OR REPLACE FUNCTION public.create_debt_record(
    p_business_id UUID,
    p_kind VARCHAR,
    p_contact_name VARCHAR,
    p_contact_phone VARCHAR,
    p_total_amount NUMERIC,
    p_transaction_date DATE,
    p_due_date DATE,
    p_notes TEXT DEFAULT NULL,
    p_idempotency_key UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role VARCHAR;
    v_record_id UUID;
    v_clean_name VARCHAR;
    v_existing_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Hanya Pemilik dan Admin yang dapat mengelola utang atau piutang';
    END IF;

    IF p_kind IS NULL OR p_kind NOT IN ('debt', 'receivable') THEN
        RAISE EXCEPTION 'Jenis catatan tidak valid. Gunakan debt atau receivable';
    END IF;

    v_clean_name := NULLIF(BTRIM(p_contact_name), '');
    IF v_clean_name IS NULL THEN
        RAISE EXCEPTION 'Nama kontak wajib diisi';
    END IF;

    IF p_total_amount IS NULL OR p_total_amount <= 0 OR p_total_amount > 9999999999999.99 THEN
        RAISE EXCEPTION 'Nominal total harus lebih besar dari 0 dan tidak melebihi batas';
    END IF;

    IF p_due_date IS NOT NULL AND p_due_date < COALESCE(p_transaction_date, CURRENT_DATE) THEN
        RAISE EXCEPTION 'Tanggal jatuh tempo tidak boleh lebih awal dari tanggal transaksi';
    END IF;

    IF LENGTH(COALESCE(p_notes, '')) > 1000 THEN
        RAISE EXCEPTION 'Catatan maksimal 1000 karakter';
    END IF;

    IF p_idempotency_key IS NOT NULL THEN
        IF p_kind = 'debt' THEN
            SELECT id INTO v_existing_id
            FROM public.debts
            WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key;
        ELSE
            SELECT id INTO v_existing_id
            FROM public.receivables
            WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key;
        END IF;

        IF v_existing_id IS NOT NULL THEN
            RETURN jsonb_build_object('id', v_existing_id, 'kind', p_kind, 'idempotent', true);
        END IF;
    END IF;

    IF p_kind = 'debt' THEN
        INSERT INTO public.debts (
            business_id, contact_name, contact_phone, total_amount,
            remaining_amount, transaction_date, due_date, status, notes, idempotency_key
        )
        VALUES (
            p_business_id, v_clean_name, NULLIF(BTRIM(p_contact_phone), ''),
            p_total_amount, p_total_amount, COALESCE(p_transaction_date, CURRENT_DATE),
            p_due_date, 'unpaid', NULLIF(BTRIM(p_notes), ''), p_idempotency_key
        )
        RETURNING id INTO v_record_id;
    ELSE
        INSERT INTO public.receivables (
            business_id, contact_name, contact_phone, total_amount,
            remaining_amount, transaction_date, due_date, status, notes, idempotency_key
        )
        VALUES (
            p_business_id, v_clean_name, NULLIF(BTRIM(p_contact_phone), ''),
            p_total_amount, p_total_amount, COALESCE(p_transaction_date, CURRENT_DATE),
            p_due_date, 'unpaid', NULLIF(BTRIM(p_notes), ''), p_idempotency_key
        )
        RETURNING id INTO v_record_id;
    END IF;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, 'CREATE', UPPER(p_kind), v_record_id,
        jsonb_build_object(
            'contact_name', v_clean_name,
            'total_amount', p_total_amount,
            'transaction_date', COALESCE(p_transaction_date, CURRENT_DATE),
            'due_date', p_due_date
        )
    );

    RETURN jsonb_build_object(
        'id', v_record_id,
        'kind', p_kind,
        'status', 'unpaid',
        'remaining_amount', p_total_amount,
        'idempotent', false
    );
EXCEPTION
    WHEN unique_violation THEN
        IF p_idempotency_key IS NOT NULL THEN
            IF p_kind = 'debt' THEN
                SELECT id INTO v_existing_id
                FROM public.debts
                WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key;
            ELSE
                SELECT id INTO v_existing_id
                FROM public.receivables
                WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key;
            END IF;
            IF v_existing_id IS NOT NULL THEN
                RETURN jsonb_build_object('id', v_existing_id, 'kind', p_kind, 'idempotent', true);
            END IF;
        END IF;
        RAISE;
END;
$$;

-- 4. RPC memperbarui utang / piutang
CREATE OR REPLACE FUNCTION public.update_debt_record(
    p_business_id UUID,
    p_kind VARCHAR,
    p_record_id UUID,
    p_contact_name VARCHAR,
    p_contact_phone VARCHAR,
    p_total_amount NUMERIC,
    p_transaction_date DATE,
    p_due_date DATE,
    p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role VARCHAR;
    v_old_total NUMERIC;
    v_old_remaining NUMERIC;
    v_paid NUMERIC;
    v_new_remaining NUMERIC;
    v_new_status VARCHAR;
    v_clean_name VARCHAR;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Hanya Pemilik dan Admin yang dapat mengubah utang atau piutang';
    END IF;

    IF p_kind IS NULL OR p_kind NOT IN ('debt', 'receivable') THEN
        RAISE EXCEPTION 'Jenis catatan tidak valid';
    END IF;

    v_clean_name := NULLIF(BTRIM(p_contact_name), '');
    IF v_clean_name IS NULL THEN
        RAISE EXCEPTION 'Nama kontak wajib diisi';
    END IF;

    IF p_total_amount IS NULL OR p_total_amount <= 0 OR p_total_amount > 9999999999999.99 THEN
        RAISE EXCEPTION 'Nominal total harus lebih besar dari 0 dan tidak melebihi batas';
    END IF;

    IF p_due_date IS NOT NULL AND p_due_date < COALESCE(p_transaction_date, CURRENT_DATE) THEN
        RAISE EXCEPTION 'Tanggal jatuh tempo tidak boleh lebih awal dari tanggal transaksi';
    END IF;

    IF p_kind = 'debt' THEN
        SELECT total_amount, remaining_amount INTO v_old_total, v_old_remaining
        FROM public.debts
        WHERE id = p_record_id AND business_id = p_business_id
        FOR UPDATE;
    ELSE
        SELECT total_amount, remaining_amount INTO v_old_total, v_old_remaining
        FROM public.receivables
        WHERE id = p_record_id AND business_id = p_business_id
        FOR UPDATE;
    END IF;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Data utang atau piutang tidak ditemukan';
    END IF;

    v_paid := v_old_total - v_old_remaining;
    IF p_total_amount < v_paid THEN
        RAISE EXCEPTION 'Total baru tidak boleh lebih kecil dari nominal yang sudah dibayar';
    END IF;

    v_new_remaining := p_total_amount - v_paid;
    IF v_new_remaining = 0 THEN
        v_new_status := 'paid';
    ELSIF v_paid > 0 THEN
        v_new_status := 'partially_paid';
    ELSE
        v_new_status := 'unpaid';
    END IF;

    IF p_kind = 'debt' THEN
        UPDATE public.debts
        SET contact_name = v_clean_name,
            contact_phone = NULLIF(BTRIM(p_contact_phone), ''),
            total_amount = p_total_amount,
            remaining_amount = v_new_remaining,
            transaction_date = COALESCE(p_transaction_date, transaction_date),
            due_date = p_due_date,
            status = v_new_status,
            notes = NULLIF(BTRIM(p_notes), '')
        WHERE id = p_record_id AND business_id = p_business_id;
    ELSE
        UPDATE public.receivables
        SET contact_name = v_clean_name,
            contact_phone = NULLIF(BTRIM(p_contact_phone), ''),
            total_amount = p_total_amount,
            remaining_amount = v_new_remaining,
            transaction_date = COALESCE(p_transaction_date, transaction_date),
            due_date = p_due_date,
            status = v_new_status,
            notes = NULLIF(BTRIM(p_notes), '')
        WHERE id = p_record_id AND business_id = p_business_id;
    END IF;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, 'UPDATE', UPPER(p_kind), p_record_id,
        jsonb_build_object(
            'old_total', v_old_total,
            'new_total', p_total_amount,
            'old_remaining', v_old_remaining,
            'new_remaining', v_new_remaining,
            'new_status', v_new_status
        )
    );

    RETURN jsonb_build_object(
        'id', p_record_id,
        'status', v_new_status,
        'remaining_amount', v_new_remaining
    );
END;
$$;

-- 5. RPC menghapus utang / piutang tanpa riwayat pembayaran
CREATE OR REPLACE FUNCTION public.delete_debt_record(
    p_business_id UUID,
    p_kind VARCHAR,
    p_record_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role VARCHAR;
    v_has_payments BOOLEAN;
    v_contact_name VARCHAR;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Hanya Pemilik dan Admin yang dapat menghapus utang atau piutang';
    END IF;

    IF p_kind IS NULL OR p_kind NOT IN ('debt', 'receivable') THEN
        RAISE EXCEPTION 'Jenis catatan tidak valid';
    END IF;

    IF p_kind = 'debt' THEN
        SELECT contact_name INTO v_contact_name
        FROM public.debts
        WHERE id = p_record_id AND business_id = p_business_id
        FOR UPDATE;
    ELSE
        SELECT contact_name INTO v_contact_name
        FROM public.receivables
        WHERE id = p_record_id AND business_id = p_business_id
        FOR UPDATE;
    END IF;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Data utang atau piutang tidak ditemukan';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.debt_payments
        WHERE business_id = p_business_id
          AND (
              (p_kind = 'debt' AND debt_id = p_record_id) OR
              (p_kind = 'receivable' AND receivable_id = p_record_id)
          )
    ) INTO v_has_payments;

    IF v_has_payments THEN
        RAISE EXCEPTION 'Catatan yang sudah memiliki pembayaran tidak dapat dihapus';
    END IF;

    IF p_kind = 'debt' THEN
        DELETE FROM public.debts WHERE id = p_record_id AND business_id = p_business_id;
    ELSE
        DELETE FROM public.receivables WHERE id = p_record_id AND business_id = p_business_id;
    END IF;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, 'DELETE', UPPER(p_kind), p_record_id,
        jsonb_build_object('contact_name', v_contact_name)
    );

    RETURN true;
END;
$$;

-- 6. Hapus versi lama record_debt_payment sebelum membuat signature baru
DROP FUNCTION IF EXISTS public.record_debt_payment(
    UUID, VARCHAR, UUID, UUID, NUMERIC, TIMESTAMPTZ, TEXT
);

CREATE OR REPLACE FUNCTION public.record_debt_payment(
    p_business_id UUID,
    p_payment_type VARCHAR,
    p_target_id UUID,
    p_account_id UUID,
    p_amount NUMERIC,
    p_payment_date TIMESTAMPTZ,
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
    v_remaining NUMERIC;
    v_new_remaining NUMERIC;
    v_new_status VARCHAR;
    v_tx_id UUID;
    v_category_id UUID;
    v_payment_id UUID;
    v_contact_name VARCHAR;
    v_account public.cash_accounts%ROWTYPE;
    v_existing_payment UUID;
    v_effective_date TIMESTAMPTZ;
    v_notes TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin', 'cashier') THEN
        RAISE EXCEPTION 'Akses ditolak: role tidak memiliki izin mencatat pembayaran';
    END IF;

    IF p_payment_type IS NULL OR p_payment_type NOT IN ('debt', 'receivable') THEN
        RAISE EXCEPTION 'Tipe pembayaran tidak valid. Harus debt atau receivable';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 9999999999999.99 THEN
        RAISE EXCEPTION 'Nominal pembayaran harus lebih besar dari 0 dan tidak melebihi batas';
    END IF;

    IF LENGTH(COALESCE(p_notes, '')) > 500 THEN
        RAISE EXCEPTION 'Catatan pembayaran maksimal 500 karakter';
    END IF;

    v_effective_date := COALESCE(p_payment_date, now());

    IF p_idempotency_key IS NOT NULL THEN
        SELECT id INTO v_existing_payment
        FROM public.debt_payments
        WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key;

        IF v_existing_payment IS NOT NULL THEN
            RETURN v_existing_payment;
        END IF;
    END IF;

    SELECT * INTO v_account
    FROM public.cash_accounts
    WHERE id = p_account_id AND business_id = p_business_id AND is_active = true
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rekening kas tidak ditemukan atau tidak aktif';
    END IF;

    IF p_payment_type = 'debt' THEN
        SELECT remaining_amount, contact_name INTO v_remaining, v_contact_name
        FROM public.debts
        WHERE id = p_target_id AND business_id = p_business_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Data utang tidak ditemukan';
        END IF;

        IF v_remaining <= 0 THEN
            RAISE EXCEPTION 'Utang ini sudah lunas';
        END IF;

        IF p_amount > v_remaining THEN
            RAISE EXCEPTION 'Nominal bayar melebihi sisa utang';
        END IF;

        v_new_remaining := v_remaining - p_amount;
        v_new_status := CASE WHEN v_new_remaining = 0 THEN 'paid' ELSE 'partially_paid' END;

        SELECT id INTO v_category_id
        FROM public.categories
        WHERE business_id = p_business_id AND type = 'expense' AND is_active = true
        ORDER BY (name = 'Pembayaran Utang Usaha') DESC, is_default DESC, created_at ASC
        LIMIT 1;

        IF v_category_id IS NULL THEN
            RAISE EXCEPTION 'Kategori pengeluaran belum tersedia. Buat kategori terlebih dahulu';
        END IF;

        v_notes := CONCAT(
            'Pembayaran utang kepada: ', v_contact_name,
            CASE WHEN NULLIF(BTRIM(p_notes), '') IS NOT NULL THEN '. Catatan: ' || BTRIM(p_notes) ELSE '' END
        );

        INSERT INTO public.transactions (
            business_id, account_id, category_id, user_id,
            type, amount, transaction_date, notes
        )
        VALUES (
            p_business_id, p_account_id, v_category_id, v_user_id,
            'expense', p_amount, v_effective_date, v_notes
        )
        RETURNING id INTO v_tx_id;

        UPDATE public.cash_accounts
        SET balance = balance - p_amount
        WHERE id = p_account_id AND business_id = p_business_id;

        UPDATE public.debts
        SET remaining_amount = v_new_remaining, status = v_new_status
        WHERE id = p_target_id AND business_id = p_business_id;

        INSERT INTO public.debt_payments (
            business_id, debt_id, account_id, transaction_id, recorded_by,
            amount, payment_date, notes, idempotency_key
        )
        VALUES (
            p_business_id, p_target_id, p_account_id, v_tx_id, v_user_id,
            p_amount, v_effective_date, NULLIF(BTRIM(p_notes), ''), p_idempotency_key
        )
        RETURNING id INTO v_payment_id;
    ELSE
        SELECT remaining_amount, contact_name INTO v_remaining, v_contact_name
        FROM public.receivables
        WHERE id = p_target_id AND business_id = p_business_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Data piutang tidak ditemukan';
        END IF;

        IF v_remaining <= 0 THEN
            RAISE EXCEPTION 'Piutang ini sudah lunas';
        END IF;

        IF p_amount > v_remaining THEN
            RAISE EXCEPTION 'Nominal terima melebihi sisa piutang';
        END IF;

        v_new_remaining := v_remaining - p_amount;
        v_new_status := CASE WHEN v_new_remaining = 0 THEN 'paid' ELSE 'partially_paid' END;

        SELECT id INTO v_category_id
        FROM public.categories
        WHERE business_id = p_business_id AND type = 'income' AND is_active = true
        ORDER BY (name = 'Piutang Diterima') DESC, is_default DESC, created_at ASC
        LIMIT 1;

        IF v_category_id IS NULL THEN
            RAISE EXCEPTION 'Kategori pemasukan belum tersedia. Buat kategori terlebih dahulu';
        END IF;

        v_notes := CONCAT(
            'Penerimaan piutang dari: ', v_contact_name,
            CASE WHEN NULLIF(BTRIM(p_notes), '') IS NOT NULL THEN '. Catatan: ' || BTRIM(p_notes) ELSE '' END
        );

        INSERT INTO public.transactions (
            business_id, account_id, category_id, user_id,
            type, amount, transaction_date, notes
        )
        VALUES (
            p_business_id, p_account_id, v_category_id, v_user_id,
            'income', p_amount, v_effective_date, v_notes
        )
        RETURNING id INTO v_tx_id;

        UPDATE public.cash_accounts
        SET balance = balance + p_amount
        WHERE id = p_account_id AND business_id = p_business_id;

        UPDATE public.receivables
        SET remaining_amount = v_new_remaining, status = v_new_status
        WHERE id = p_target_id AND business_id = p_business_id;

        INSERT INTO public.debt_payments (
            business_id, receivable_id, account_id, transaction_id, recorded_by,
            amount, payment_date, notes, idempotency_key
        )
        VALUES (
            p_business_id, p_target_id, p_account_id, v_tx_id, v_user_id,
            p_amount, v_effective_date, NULLIF(BTRIM(p_notes), ''), p_idempotency_key
        )
        RETURNING id INTO v_payment_id;
    END IF;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, 'PAYMENT', UPPER(p_payment_type), p_target_id,
        jsonb_build_object(
            'payment_id', v_payment_id,
            'transaction_id', v_tx_id,
            'amount', p_amount,
            'account_id', p_account_id,
            'remaining_amount', v_new_remaining,
            'status', v_new_status
        )
    );

    RETURN v_payment_id;
EXCEPTION
    WHEN unique_violation THEN
        IF p_idempotency_key IS NOT NULL THEN
            SELECT id INTO v_existing_payment
            FROM public.debt_payments
            WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key;
            IF v_existing_payment IS NOT NULL THEN
                RETURN v_existing_payment;
            END IF;
        END IF;
        RAISE;
END;
$$;

-- 7. Ringkasan utang/piutang untuk halaman modul
CREATE OR REPLACE FUNCTION public.get_debt_summary(p_business_id UUID)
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

    SELECT jsonb_build_object(
        'debt', jsonb_build_object(
            'active_count', COUNT(*) FILTER (WHERE kind = 'debt' AND status <> 'paid'),
            'active_total', COALESCE(SUM(remaining_amount) FILTER (WHERE kind = 'debt' AND status <> 'paid'), 0),
            'overdue_count', COUNT(*) FILTER (WHERE kind = 'debt' AND status <> 'paid' AND due_date < CURRENT_DATE),
            'overdue_total', COALESCE(SUM(remaining_amount) FILTER (WHERE kind = 'debt' AND status <> 'paid' AND due_date < CURRENT_DATE), 0),
            'paid_count', COUNT(*) FILTER (WHERE kind = 'debt' AND status = 'paid')
        ),
        'receivable', jsonb_build_object(
            'active_count', COUNT(*) FILTER (WHERE kind = 'receivable' AND status <> 'paid'),
            'active_total', COALESCE(SUM(remaining_amount) FILTER (WHERE kind = 'receivable' AND status <> 'paid'), 0),
            'overdue_count', COUNT(*) FILTER (WHERE kind = 'receivable' AND status <> 'paid' AND due_date < CURRENT_DATE),
            'overdue_total', COALESCE(SUM(remaining_amount) FILTER (WHERE kind = 'receivable' AND status <> 'paid' AND due_date < CURRENT_DATE), 0),
            'paid_count', COUNT(*) FILTER (WHERE kind = 'receivable' AND status = 'paid')
        )
    ) INTO v_result
    FROM (
        SELECT status, due_date, remaining_amount, 'debt'::text AS kind
        FROM public.debts WHERE business_id = p_business_id
        UNION ALL
        SELECT status, due_date, remaining_amount, 'receivable'::text AS kind
        FROM public.receivables WHERE business_id = p_business_id
    ) AS combined;

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_debt_summary(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_debt_summary(UUID) TO authenticated, service_role;

-- 8. RLS: hapus kebijakan tulis langsung yang dapat melewati RPC
DROP POLICY IF EXISTS "Owners and Admins can manage debts" ON public.debts;
DROP POLICY IF EXISTS "Owners and Admins can manage receivables" ON public.receivables;
DROP POLICY IF EXISTS "Authorized roles can record payments" ON public.debt_payments;

REVOKE INSERT, UPDATE, DELETE ON public.debts FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.receivables FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.debt_payments FROM anon, authenticated;

-- 9. Hak eksekusi RPC
REVOKE ALL ON FUNCTION public.create_debt_record(UUID, VARCHAR, VARCHAR, VARCHAR, NUMERIC, DATE, DATE, TEXT, UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_debt_record(UUID, VARCHAR, VARCHAR, VARCHAR, NUMERIC, DATE, DATE, TEXT, UUID)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.update_debt_record(UUID, VARCHAR, UUID, VARCHAR, VARCHAR, NUMERIC, DATE, DATE, TEXT)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_debt_record(UUID, VARCHAR, UUID, VARCHAR, VARCHAR, NUMERIC, DATE, DATE, TEXT)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.delete_debt_record(UUID, VARCHAR, UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_debt_record(UUID, VARCHAR, UUID)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.record_debt_payment(UUID, VARCHAR, UUID, UUID, NUMERIC, TIMESTAMPTZ, TEXT, UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_debt_payment(UUID, VARCHAR, UUID, UUID, NUMERIC, TIMESTAMPTZ, TEXT, UUID)
TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
