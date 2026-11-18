-- ====================================================================
-- MIGRATION: 20260107000000_reports.sql
-- DESCRIPTION: RPC laporan keuangan (ringkasan & detail) dengan filter
--              periode, rekening, kategori, tipe, dan zona waktu.
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. Ringkasan laporan
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_report_summary(
    p_business_id UUID,
    p_start_date DATE,
    p_end_date DATE,
    p_timezone TEXT DEFAULT 'Asia/Jakarta',
    p_account_id UUID DEFAULT NULL,
    p_category_id UUID DEFAULT NULL,
    p_type VARCHAR DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role VARCHAR;
    v_timezone TEXT;
    v_start_ts TIMESTAMPTZ;
    v_end_ts TIMESTAMPTZ;
    v_type VARCHAR;

    v_income NUMERIC;
    v_expense NUMERIC;
    v_transaction_count INTEGER;

    v_current_balance NUMERIC;
    v_tx_after_start NUMERIC;
    v_tx_after_end NUMERIC;
    v_transfer_after_start NUMERIC;
    v_transfer_after_end NUMERIC;
    v_opening_balance NUMERIC;
    v_closing_balance NUMERIC;

    v_transfer_count INTEGER;
    v_transfer_total NUMERIC;

    v_by_category JSONB;
    v_by_account JSONB;
    v_daily JSONB;
BEGIN
    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Akses ditolak: laporan hanya tersedia untuk Pemilik atau Admin';
    END IF;

    IF p_start_date IS NULL OR p_end_date IS NULL OR p_start_date > p_end_date THEN
        RAISE EXCEPTION 'Rentang tanggal laporan tidak valid';
    END IF;

    IF (p_end_date - p_start_date) + 1 > 3660 THEN
        RAISE EXCEPTION 'Rentang laporan maksimal 3660 hari';
    END IF;

    v_timezone := COALESCE(NULLIF(BTRIM(p_timezone), ''), 'Asia/Jakarta');
    IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = v_timezone) THEN
        RAISE EXCEPTION 'Zona waktu tidak valid';
    END IF;

    v_type := NULLIF(BTRIM(COALESCE(p_type, '')), '');
    IF v_type IS NOT NULL AND v_type NOT IN ('income', 'expense') THEN
        RAISE EXCEPTION 'Tipe laporan tidak valid';
    END IF;

    IF p_account_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.cash_accounts
        WHERE id = p_account_id AND business_id = p_business_id
    ) THEN
        RAISE EXCEPTION 'Rekening kas tidak ditemukan pada bisnis ini';
    END IF;

    IF p_category_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.categories
        WHERE id = p_category_id AND business_id = p_business_id
    ) THEN
        RAISE EXCEPTION 'Kategori tidak ditemukan pada bisnis ini';
    END IF;

    v_start_ts := p_start_date::timestamp AT TIME ZONE v_timezone;
    v_end_ts := (p_end_date + 1)::timestamp AT TIME ZONE v_timezone;

    -- Total arus kas sesuai filter (kategori/tipe memengaruhi angka ini)
    SELECT
        COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0),
        COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0),
        COUNT(*)
    INTO v_income, v_expense, v_transaction_count
    FROM public.transactions t
    WHERE t.business_id = p_business_id
      AND t.type IN ('income', 'expense')
      AND t.transaction_date >= v_start_ts
      AND t.transaction_date < v_end_ts
      AND (p_account_id IS NULL OR t.account_id = p_account_id)
      AND (p_category_id IS NULL OR t.category_id = p_category_id)
      AND (v_type IS NULL OR t.type = v_type);

    -- Saldo awal/akhir dihitung dari seluruh mutasi rekening pada periode,
    -- tidak terpengaruh filter kategori/tipe.
    IF p_account_id IS NOT NULL THEN
        SELECT balance INTO v_current_balance
        FROM public.cash_accounts
        WHERE id = p_account_id AND business_id = p_business_id;
    ELSE
        SELECT COALESCE(SUM(balance), 0) INTO v_current_balance
        FROM public.cash_accounts
        WHERE business_id = p_business_id;
    END IF;

    SELECT COALESCE(SUM(
        CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END
    ), 0)
    INTO v_tx_after_start
    FROM public.transactions t
    WHERE t.business_id = p_business_id
      AND t.type IN ('income', 'expense')
      AND t.transaction_date >= v_start_ts
      AND (p_account_id IS NULL OR t.account_id = p_account_id);

    SELECT COALESCE(SUM(
        CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END
    ), 0)
    INTO v_tx_after_end
    FROM public.transactions t
    WHERE t.business_id = p_business_id
      AND t.type IN ('income', 'expense')
      AND t.transaction_date >= v_end_ts
      AND (p_account_id IS NULL OR t.account_id = p_account_id);

    IF p_account_id IS NOT NULL THEN
        SELECT COALESCE(SUM(
            CASE
                WHEN ct.to_account_id = p_account_id THEN ct.amount
                WHEN ct.from_account_id = p_account_id THEN -ct.amount
                ELSE 0
            END
        ), 0)
        INTO v_transfer_after_start
        FROM public.cash_transfers ct
        WHERE ct.business_id = p_business_id
          AND ct.transfer_date >= v_start_ts
          AND (ct.from_account_id = p_account_id OR ct.to_account_id = p_account_id);

        SELECT COALESCE(SUM(
            CASE
                WHEN ct.to_account_id = p_account_id THEN ct.amount
                WHEN ct.from_account_id = p_account_id THEN -ct.amount
                ELSE 0
            END
        ), 0)
        INTO v_transfer_after_end
        FROM public.cash_transfers ct
        WHERE ct.business_id = p_business_id
          AND ct.transfer_date >= v_end_ts
          AND (ct.from_account_id = p_account_id OR ct.to_account_id = p_account_id);
    ELSE
        v_transfer_after_start := 0;
        v_transfer_after_end := 0;
    END IF;

    v_opening_balance := v_current_balance - v_tx_after_start - v_transfer_after_start;
    v_closing_balance := v_current_balance - v_tx_after_end - v_transfer_after_end;

    SELECT COUNT(*), COALESCE(SUM(ct.amount), 0)
    INTO v_transfer_count, v_transfer_total
    FROM public.cash_transfers ct
    WHERE ct.business_id = p_business_id
      AND ct.transfer_date >= v_start_ts
      AND ct.transfer_date < v_end_ts
      AND (
          p_account_id IS NULL
          OR ct.from_account_id = p_account_id
          OR ct.to_account_id = p_account_id
      );

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'category_id', x.category_id,
            'category_name', x.category_name,
            'category_color', x.category_color,
            'type', x.category_type,
            'total', x.total,
            'transaction_count', x.transaction_count
        )
        ORDER BY x.total DESC
    ), '[]'::jsonb)
    INTO v_by_category
    FROM (
        SELECT
            t.category_id,
            COALESCE(c.name, 'Tanpa Kategori') AS category_name,
            COALESCE(c.color, '#64748B') AS category_color,
            c.type AS category_type,
            COALESCE(SUM(t.amount), 0) AS total,
            COUNT(*) AS transaction_count
        FROM public.transactions t
        LEFT JOIN public.categories c ON c.id = t.category_id
        WHERE t.business_id = p_business_id
          AND t.type IN ('income', 'expense')
          AND t.transaction_date >= v_start_ts
          AND t.transaction_date < v_end_ts
          AND (p_account_id IS NULL OR t.account_id = p_account_id)
          AND (p_category_id IS NULL OR t.category_id = p_category_id)
          AND (v_type IS NULL OR t.type = v_type)
        GROUP BY t.category_id, c.name, c.color, c.type
    ) x;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'account_id', x.account_id,
            'account_name', x.account_name,
            'account_type', x.account_type,
            'income', x.income,
            'expense', x.expense,
            'net', x.income - x.expense,
            'transaction_count', x.transaction_count
        )
        ORDER BY x.account_name
    ), '[]'::jsonb)
    INTO v_by_account
    FROM (
        SELECT
            t.account_id,
            COALESCE(a.name, 'Tanpa Rekening') AS account_name,
            a.account_type,
            COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS income,
            COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS expense,
            COUNT(*) AS transaction_count
        FROM public.transactions t
        LEFT JOIN public.cash_accounts a ON a.id = t.account_id
        WHERE t.business_id = p_business_id
          AND t.type IN ('income', 'expense')
          AND t.transaction_date >= v_start_ts
          AND t.transaction_date < v_end_ts
          AND (p_account_id IS NULL OR t.account_id = p_account_id)
          AND (p_category_id IS NULL OR t.category_id = p_category_id)
          AND (v_type IS NULL OR t.type = v_type)
        GROUP BY t.account_id, a.name, a.account_type
    ) x;

    WITH day_series AS (
        SELECT generate_series(
            p_start_date::timestamp,
            p_end_date::timestamp,
            INTERVAL '1 day'
        )::date AS report_date
    ), daily AS (
        SELECT
            d.report_date,
            COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS income,
            COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS expense,
            COUNT(t.id) AS transaction_count
        FROM day_series d
        LEFT JOIN public.transactions t
            ON t.business_id = p_business_id
           AND t.type IN ('income', 'expense')
           AND t.transaction_date >= v_start_ts
           AND t.transaction_date < v_end_ts
           AND (t.transaction_date AT TIME ZONE v_timezone)::date = d.report_date
           AND (p_account_id IS NULL OR t.account_id = p_account_id)
           AND (p_category_id IS NULL OR t.category_id = p_category_id)
           AND (v_type IS NULL OR t.type = v_type)
        GROUP BY d.report_date
    )
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'date', report_date,
            'income', income,
            'expense', expense,
            'transaction_count', transaction_count
        )
        ORDER BY report_date
    ), '[]'::jsonb)
    INTO v_daily
    FROM daily;

    RETURN jsonb_build_object(
        'period', jsonb_build_object(
            'start_date', p_start_date,
            'end_date', p_end_date,
            'timezone', v_timezone
        ),
        'filters', jsonb_build_object(
            'account_id', p_account_id,
            'category_id', p_category_id,
            'type', v_type
        ),
        'totals', jsonb_build_object(
            'income', v_income,
            'expense', v_expense,
            'net', v_income - v_expense,
            'transaction_count', v_transaction_count,
            'opening_balance', v_opening_balance,
            'closing_balance', v_closing_balance,
            'current_balance', v_current_balance
        ),
        'transfers', jsonb_build_object(
            'count', v_transfer_count,
            'total', v_transfer_total
        ),
        'by_category', v_by_category,
        'by_account', v_by_account,
        'daily', v_daily
    );
END;
$$;

-- --------------------------------------------------------------------
-- 2. Detail transaksi laporan (paginated)
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_report_transactions(
    p_business_id UUID,
    p_start_date DATE,
    p_end_date DATE,
    p_timezone TEXT DEFAULT 'Asia/Jakarta',
    p_account_id UUID DEFAULT NULL,
    p_category_id UUID DEFAULT NULL,
    p_type VARCHAR DEFAULT NULL,
    p_page INTEGER DEFAULT 1,
    p_page_size INTEGER DEFAULT 20
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role VARCHAR;
    v_timezone TEXT;
    v_start_ts TIMESTAMPTZ;
    v_end_ts TIMESTAMPTZ;
    v_type VARCHAR;
    v_page INTEGER;
    v_page_size INTEGER;
    v_offset INTEGER;
    v_total INTEGER;
    v_total_pages INTEGER;
    v_rows JSONB;
BEGIN
    v_role := public.get_user_business_role(p_business_id);
    IF v_role IS NULL OR v_role NOT IN ('owner', 'admin') THEN
        RAISE EXCEPTION 'Akses ditolak: laporan hanya tersedia untuk Pemilik atau Admin';
    END IF;

    IF p_start_date IS NULL OR p_end_date IS NULL OR p_start_date > p_end_date THEN
        RAISE EXCEPTION 'Rentang tanggal laporan tidak valid';
    END IF;

    IF (p_end_date - p_start_date) + 1 > 3660 THEN
        RAISE EXCEPTION 'Rentang laporan maksimal 3660 hari';
    END IF;

    v_timezone := COALESCE(NULLIF(BTRIM(p_timezone), ''), 'Asia/Jakarta');
    IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = v_timezone) THEN
        RAISE EXCEPTION 'Zona waktu tidak valid';
    END IF;

    v_type := NULLIF(BTRIM(COALESCE(p_type, '')), '');
    IF v_type IS NOT NULL AND v_type NOT IN ('income', 'expense') THEN
        RAISE EXCEPTION 'Tipe laporan tidak valid';
    END IF;

    IF p_account_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.cash_accounts
        WHERE id = p_account_id AND business_id = p_business_id
    ) THEN
        RAISE EXCEPTION 'Rekening kas tidak ditemukan pada bisnis ini';
    END IF;

    IF p_category_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.categories
        WHERE id = p_category_id AND business_id = p_business_id
    ) THEN
        RAISE EXCEPTION 'Kategori tidak ditemukan pada bisnis ini';
    END IF;

    v_start_ts := p_start_date::timestamp AT TIME ZONE v_timezone;
    v_end_ts := (p_end_date + 1)::timestamp AT TIME ZONE v_timezone;

    v_page_size := GREATEST(1, LEAST(COALESCE(p_page_size, 20), 1000));
    v_page := GREATEST(COALESCE(p_page, 1), 1);
    v_offset := (v_page - 1) * v_page_size;

    SELECT COUNT(*)
    INTO v_total
    FROM public.transactions t
    WHERE t.business_id = p_business_id
      AND t.type IN ('income', 'expense')
      AND t.transaction_date >= v_start_ts
      AND t.transaction_date < v_end_ts
      AND (p_account_id IS NULL OR t.account_id = p_account_id)
      AND (p_category_id IS NULL OR t.category_id = p_category_id)
      AND (v_type IS NULL OR t.type = v_type);

    v_total_pages := GREATEST(1, CEIL(v_total::numeric / v_page_size)::integer);

    SELECT COALESCE(jsonb_agg(
        s.item
        ORDER BY s.sort_date DESC, s.sort_created DESC
    ), '[]'::jsonb)
    INTO v_rows
    FROM (
        SELECT
            jsonb_build_object(
                'id', t.id,
                'type', t.type,
                'amount', t.amount,
                'transaction_date', t.transaction_date,
                'notes', t.notes,
                'proof_url', t.proof_url,
                'category_id', t.category_id,
                'category_name', COALESCE(c.name, 'Tanpa Kategori'),
                'category_color', COALESCE(c.color, '#64748B'),
                'account_id', t.account_id,
                'account_name', COALESCE(a.name, 'Tanpa Rekening'),
                'account_type', a.account_type,
                'recorded_by_name', COALESCE(pr.full_name, 'Pengguna'),
                'created_at', t.created_at
            ) AS item,
            t.transaction_date AS sort_date,
            t.created_at AS sort_created
        FROM public.transactions t
        LEFT JOIN public.categories c ON c.id = t.category_id
        LEFT JOIN public.cash_accounts a ON a.id = t.account_id
        LEFT JOIN public.profiles pr ON pr.id = t.user_id
        WHERE t.business_id = p_business_id
          AND t.type IN ('income', 'expense')
          AND t.transaction_date >= v_start_ts
          AND t.transaction_date < v_end_ts
          AND (p_account_id IS NULL OR t.account_id = p_account_id)
          AND (p_category_id IS NULL OR t.category_id = p_category_id)
          AND (v_type IS NULL OR t.type = v_type)
        ORDER BY t.transaction_date DESC, t.created_at DESC
        LIMIT v_page_size
        OFFSET v_offset
    ) s;

    RETURN jsonb_build_object(
        'data', v_rows,
        'total', v_total,
        'page', v_page,
        'page_size', v_page_size,
        'total_pages', v_total_pages
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_report_summary(UUID, DATE, DATE, TEXT, UUID, UUID, VARCHAR)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_report_summary(UUID, DATE, DATE, TEXT, UUID, UUID, VARCHAR)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_report_transactions(UUID, DATE, DATE, TEXT, UUID, UUID, VARCHAR, INTEGER, INTEGER)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_report_transactions(UUID, DATE, DATE, TEXT, UUID, UUID, VARCHAR, INTEGER, INTEGER)
TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
