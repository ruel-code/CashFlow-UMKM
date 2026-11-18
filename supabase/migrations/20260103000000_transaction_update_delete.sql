CREATE OR REPLACE FUNCTION public.record_cash_transaction(
    p_business_id UUID,
    p_account_id UUID,
    p_category_id UUID,
    p_type VARCHAR,
    p_amount NUMERIC,
    p_transaction_date TIMESTAMPTZ,
    p_notes TEXT DEFAULT NULL,
    p_proof_url TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role VARCHAR;
    v_tx_id UUID;
    v_account public.cash_accounts%ROWTYPE;
    v_category public.categories%ROWTYPE;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin', 'cashier') THEN
        RAISE EXCEPTION 'Anda tidak memiliki wewenang untuk mencatat transaksi pada bisnis ini';
    END IF;

    IF p_type IS NULL OR p_type NOT IN ('income', 'expense') THEN
        RAISE EXCEPTION 'Tipe transaksi tidak valid';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Nominal transaksi harus lebih besar dari 0';
    END IF;

    SELECT * INTO v_account
    FROM public.cash_accounts
    WHERE id = p_account_id
      AND business_id = p_business_id
      AND is_active = true
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rekening kas tidak ditemukan atau tidak aktif';
    END IF;

    SELECT * INTO v_category
    FROM public.categories
    WHERE id = p_category_id
      AND business_id = p_business_id
      AND is_active = true
      AND type = p_type;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Kategori tidak ditemukan, tidak aktif, atau tidak sesuai dengan tipe transaksi';
    END IF;

    INSERT INTO public.transactions (
        business_id, account_id, category_id, user_id,
        type, amount, transaction_date, notes, proof_url
    )
    VALUES (
        p_business_id, p_account_id, p_category_id, v_user_id,
        p_type, p_amount, COALESCE(p_transaction_date, now()), p_notes, p_proof_url
    )
    RETURNING id INTO v_tx_id;

    UPDATE public.cash_accounts
    SET balance = balance + CASE WHEN p_type = 'income' THEN p_amount ELSE -p_amount END
    WHERE id = v_account.id AND business_id = p_business_id;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, 'CREATE', 'TRANSACTION', v_tx_id,
        jsonb_build_object(
            'amount', p_amount,
            'type', p_type,
            'account_id', p_account_id,
            'category_id', p_category_id
        )
    );

    RETURN v_tx_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_cash_transaction(
    p_business_id UUID,
    p_transaction_id UUID,
    p_account_id UUID,
    p_category_id UUID,
    p_type VARCHAR,
    p_amount NUMERIC,
    p_transaction_date TIMESTAMPTZ,
    p_notes TEXT DEFAULT NULL,
    p_proof_url TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role VARCHAR;
    v_tx public.transactions%ROWTYPE;
    v_old_account public.cash_accounts%ROWTYPE;
    v_new_account public.cash_accounts%ROWTYPE;
    v_category public.categories%ROWTYPE;
    v_is_linked BOOLEAN;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin', 'cashier') THEN
        RAISE EXCEPTION 'Anda tidak memiliki wewenang untuk mengubah transaksi pada bisnis ini';
    END IF;

    SELECT * INTO v_tx
    FROM public.transactions
    WHERE id = p_transaction_id AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaksi tidak ditemukan pada bisnis ini';
    END IF;

    IF v_role = 'cashier' AND (
        v_tx.user_id <> v_user_id OR
        v_tx.created_at < (now() - INTERVAL '24 hours')
    ) THEN
        RAISE EXCEPTION 'Kasir hanya dapat mengubah transaksinya sendiri dalam batas 24 jam';
    END IF;

    IF v_tx.type NOT IN ('income', 'expense') THEN
        RAISE EXCEPTION 'Transaksi transfer tidak dapat diubah dari modul ini';
    END IF;

    IF p_type IS NULL OR p_type NOT IN ('income', 'expense') THEN
        RAISE EXCEPTION 'Tipe transaksi tidak valid';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Nominal transaksi harus lebih besar dari 0';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.debt_payments
        WHERE transaction_id = p_transaction_id
          AND business_id = p_business_id
    ) INTO v_is_linked;

    IF v_is_linked THEN
        RAISE EXCEPTION 'Transaksi ini terhubung dengan pembayaran utang atau piutang sehingga tidak dapat diubah';
    END IF;

    PERFORM 1
    FROM public.cash_accounts
    WHERE business_id = p_business_id
      AND id IN (v_tx.account_id, p_account_id)
    ORDER BY id
    FOR UPDATE;

    SELECT * INTO v_old_account
    FROM public.cash_accounts
    WHERE id = v_tx.account_id AND business_id = p_business_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rekening kas transaksi tidak ditemukan pada bisnis ini';
    END IF;

    SELECT * INTO v_new_account
    FROM public.cash_accounts
    WHERE id = p_account_id AND business_id = p_business_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rekening kas tidak ditemukan pada bisnis ini';
    END IF;

    IF p_account_id <> v_tx.account_id AND v_new_account.is_active = false THEN
        RAISE EXCEPTION 'Rekening kas yang dipilih tidak aktif';
    END IF;

    SELECT * INTO v_category
    FROM public.categories
    WHERE id = p_category_id AND business_id = p_business_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Kategori tidak ditemukan pada bisnis ini';
    END IF;

    IF v_category.type <> p_type THEN
        RAISE EXCEPTION 'Kategori tidak sesuai dengan tipe transaksi';
    END IF;

    IF p_category_id <> v_tx.category_id AND v_category.is_active = false THEN
        RAISE EXCEPTION 'Kategori yang dipilih tidak aktif';
    END IF;

    IF v_tx.type = 'income' THEN
        UPDATE public.cash_accounts
        SET balance = balance - v_tx.amount
        WHERE id = v_tx.account_id AND business_id = p_business_id;
    ELSE
        UPDATE public.cash_accounts
        SET balance = balance + v_tx.amount
        WHERE id = v_tx.account_id AND business_id = p_business_id;
    END IF;

    IF p_type = 'income' THEN
        UPDATE public.cash_accounts
        SET balance = balance + p_amount
        WHERE id = p_account_id AND business_id = p_business_id;
    ELSE
        UPDATE public.cash_accounts
        SET balance = balance - p_amount
        WHERE id = p_account_id AND business_id = p_business_id;
    END IF;

    UPDATE public.transactions
    SET account_id = p_account_id,
        category_id = p_category_id,
        type = p_type,
        amount = p_amount,
        transaction_date = COALESCE(p_transaction_date, v_tx.transaction_date),
        notes = p_notes,
        proof_url = p_proof_url,
        updated_at = now()
    WHERE id = v_tx.id AND business_id = p_business_id;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, 'UPDATE', 'TRANSACTION', v_tx.id,
        jsonb_build_object(
            'old_amount', v_tx.amount,
            'new_amount', p_amount,
            'old_type', v_tx.type,
            'new_type', p_type,
            'old_account_id', v_tx.account_id,
            'new_account_id', p_account_id,
            'old_category_id', v_tx.category_id,
            'new_category_id', p_category_id
        )
    );

    RETURN v_tx.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_cash_transaction(
    p_business_id UUID,
    p_transaction_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role VARCHAR;
    v_tx public.transactions%ROWTYPE;
    v_account public.cash_accounts%ROWTYPE;
    v_is_linked BOOLEAN;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin', 'cashier') THEN
        RAISE EXCEPTION 'Anda tidak memiliki wewenang untuk menghapus transaksi pada bisnis ini';
    END IF;

    SELECT * INTO v_tx
    FROM public.transactions
    WHERE id = p_transaction_id AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaksi tidak ditemukan pada bisnis ini';
    END IF;

    IF v_role = 'cashier' AND (
        v_tx.user_id <> v_user_id OR
        v_tx.created_at < (now() - INTERVAL '24 hours')
    ) THEN
        RAISE EXCEPTION 'Kasir hanya dapat menghapus transaksinya sendiri dalam batas 24 jam';
    END IF;

    IF v_tx.type NOT IN ('income', 'expense') THEN
        RAISE EXCEPTION 'Transaksi transfer tidak dapat dihapus dari modul ini';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.debt_payments
        WHERE transaction_id = p_transaction_id
          AND business_id = p_business_id
    ) INTO v_is_linked;

    IF v_is_linked THEN
        RAISE EXCEPTION 'Transaksi ini terhubung dengan pembayaran utang atau piutang sehingga tidak dapat dihapus';
    END IF;

    SELECT * INTO v_account
    FROM public.cash_accounts
    WHERE id = v_tx.account_id AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rekening kas transaksi tidak ditemukan pada bisnis ini';
    END IF;

    IF v_tx.type = 'income' THEN
        UPDATE public.cash_accounts
        SET balance = balance - v_tx.amount
        WHERE id = v_account.id AND business_id = p_business_id;
    ELSE
        UPDATE public.cash_accounts
        SET balance = balance + v_tx.amount
        WHERE id = v_account.id AND business_id = p_business_id;
    END IF;

    DELETE FROM public.transactions
    WHERE id = v_tx.id AND business_id = p_business_id;

    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, 'DELETE', 'TRANSACTION', v_tx.id,
        jsonb_build_object(
            'amount', v_tx.amount,
            'type', v_tx.type,
            'account_id', v_tx.account_id,
            'category_id', v_tx.category_id,
            'transaction_date', v_tx.transaction_date
        )
    );

    RETURN v_tx.id;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_transactions_biz_user_created
ON public.transactions(business_id, user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_biz_type_date
ON public.transactions(business_id, type, transaction_date DESC);

REVOKE INSERT, UPDATE, DELETE ON public.transactions FROM anon, authenticated;
REVOKE UPDATE ON public.cash_accounts FROM anon, authenticated;
GRANT UPDATE (name, account_type, account_number, is_active, updated_at)
ON public.cash_accounts TO authenticated;

REVOKE ALL ON FUNCTION public.record_cash_transaction(UUID, UUID, UUID, VARCHAR, NUMERIC, TIMESTAMPTZ, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_cash_transaction(UUID, UUID, UUID, VARCHAR, NUMERIC, TIMESTAMPTZ, TEXT, TEXT)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.update_cash_transaction(UUID, UUID, UUID, UUID, VARCHAR, NUMERIC, TIMESTAMPTZ, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_cash_transaction(UUID, UUID, UUID, UUID, VARCHAR, NUMERIC, TIMESTAMPTZ, TEXT, TEXT)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.delete_cash_transaction(UUID, UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_cash_transaction(UUID, UUID)
TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
