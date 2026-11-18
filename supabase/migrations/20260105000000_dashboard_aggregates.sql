-- ====================================================================
-- MIGRATION: 20260105000000_dashboard_aggregates.sql
-- DESCRIPTION: RPC agregat dashboard dengan filter periode dan zona waktu.
-- ====================================================================

CREATE OR REPLACE FUNCTION public.get_dashboard_summary(
    p_business_id UUID,
    p_start_date DATE DEFAULT (CURRENT_DATE - 29),
    p_end_date DATE DEFAULT CURRENT_DATE,
    p_timezone TEXT DEFAULT 'Asia/Jakarta'
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_timezone TEXT;
    v_start_ts TIMESTAMPTZ;
    v_end_ts TIMESTAMPTZ;
    v_prev_start DATE;
    v_prev_end DATE;
    v_prev_start_ts TIMESTAMPTZ;
    v_prev_end_ts TIMESTAMPTZ;
    v_days INTEGER;

    v_income NUMERIC;
    v_expense NUMERIC;
    v_tx_count INTEGER;
    v_prev_income NUMERIC;
    v_prev_expense NUMERIC;
    v_prev_tx_count INTEGER;

    v_total_balance NUMERIC;
    v_account_count INTEGER;

    v_debt_outstanding NUMERIC;
    v_debt_count INTEGER;
    v_debt_overdue NUMERIC;
    v_debt_overdue_count INTEGER;
    v_debt_due_soon NUMERIC;
    v_debt_due_soon_count INTEGER;

    v_receivable_outstanding NUMERIC;
    v_receivable_count INTEGER;
    v_receivable_overdue NUMERIC;
    v_receivable_overdue_count INTEGER;
    v_receivable_due_soon NUMERIC;
    v_receivable_due_soon_count INTEGER;

    v_daily JSONB;
    v_expense_categories JSONB;
    v_income_categories JSONB;
    v_recent_transactions JSONB;
    v_accounts JSONB;
BEGIN
    IF NOT public.is_business_member(p_business_id) THEN
        RAISE EXCEPTION 'Akses ditolak: Anda bukan anggota bisnis ini';
    END IF;

    IF p_start_date IS NULL OR p_end_date IS NULL OR p_start_date > p_end_date THEN
        RAISE EXCEPTION 'Rentang tanggal tidak valid';
    END IF;

    v_days := (p_end_date - p_start_date) + 1;
    IF v_days > 366 THEN
        RAISE EXCEPTION 'Rentang dashboard maksimal 366 hari';
    END IF;

    v_timezone := COALESCE(NULLIF(BTRIM(p_timezone), ''), 'Asia/Jakarta');
    IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = v_timezone) THEN
        RAISE EXCEPTION 'Zona waktu tidak valid';
    END IF;

    v_start_ts := p_start_date::timestamp AT TIME ZONE v_timezone;
    v_end_ts := (p_end_date + 1)::timestamp AT TIME ZONE v_timezone;

    v_prev_end := p_start_date - 1;
    v_prev_start := p_start_date - v_days;
    v_prev_start_ts := v_prev_start::timestamp AT TIME ZONE v_timezone;
    v_prev_end_ts := (v_prev_end + 1)::timestamp AT TIME ZONE v_timezone;

    SELECT
        COALESCE(SUM(amount) FILTER (WHERE type = 'income'), 0),
        COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0),
        COUNT(*) FILTER (WHERE type IN ('income', 'expense'))
    INTO v_income, v_expense, v_tx_count
    FROM public.transactions
    WHERE business_id = p_business_id
      AND transaction_date >= v_start_ts
      AND transaction_date < v_end_ts;

    SELECT
        COALESCE(SUM(amount) FILTER (WHERE type = 'income'), 0),
        COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0),
        COUNT(*) FILTER (WHERE type IN ('income', 'expense'))
    INTO v_prev_income, v_prev_expense, v_prev_tx_count
    FROM public.transactions
    WHERE business_id = p_business_id
      AND transaction_date >= v_prev_start_ts
      AND transaction_date < v_prev_end_ts;

    SELECT COALESCE(SUM(balance), 0), COUNT(*)
    INTO v_total_balance, v_account_count
    FROM public.cash_accounts
    WHERE business_id = p_business_id AND is_active = true;

    SELECT COALESCE(SUM(remaining_amount), 0), COUNT(*)
    INTO v_debt_outstanding, v_debt_count
    FROM public.debts
    WHERE business_id = p_business_id AND status <> 'paid';

    SELECT COALESCE(SUM(remaining_amount), 0), COUNT(*)
    INTO v_debt_overdue, v_debt_overdue_count
    FROM public.debts
    WHERE business_id = p_business_id
      AND status <> 'paid'
      AND due_date < CURRENT_DATE;

    SELECT COALESCE(SUM(remaining_amount), 0), COUNT(*)
    INTO v_debt_due_soon, v_debt_due_soon_count
    FROM public.debts
    WHERE business_id = p_business_id
      AND status <> 'paid'
      AND due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 7;

    SELECT COALESCE(SUM(remaining_amount), 0), COUNT(*)
    INTO v_receivable_outstanding, v_receivable_count
    FROM public.receivables
    WHERE business_id = p_business_id AND status <> 'paid';

    SELECT COALESCE(SUM(remaining_amount), 0), COUNT(*)
    INTO v_receivable_overdue, v_receivable_overdue_count
    FROM public.receivables
    WHERE business_id = p_business_id
      AND status <> 'paid'
      AND due_date < CURRENT_DATE;

    SELECT COALESCE(SUM(remaining_amount), 0), COUNT(*)
    INTO v_receivable_due_soon, v_receivable_due_soon_count
    FROM public.receivables
    WHERE business_id = p_business_id
      AND status <> 'paid'
      AND due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 7;

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'date', days.day::date,
                'income', COALESCE(daily.income, 0),
                'expense', COALESCE(daily.expense, 0)
            )
            ORDER BY days.day
        ),
        '[]'::jsonb
    )
    INTO v_daily
    FROM generate_series(p_start_date::timestamp, p_end_date::timestamp, INTERVAL '1 day') AS days(day)
    LEFT JOIN (
        SELECT
            (transaction_date AT TIME ZONE v_timezone)::date AS tx_date,
            COALESCE(SUM(amount) FILTER (WHERE type = 'income'), 0) AS income,
            COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0) AS expense
        FROM public.transactions
        WHERE business_id = p_business_id
          AND type IN ('income', 'expense')
          AND transaction_date >= v_start_ts
          AND transaction_date < v_end_ts
        GROUP BY 1
    ) AS daily ON daily.tx_date = days.day::date;

    SELECT COALESCE(jsonb_agg(to_jsonb(category_totals) ORDER BY category_totals.total DESC), '[]'::jsonb)
    INTO v_expense_categories
    FROM (
        SELECT c.id, c.name, c.color, SUM(t.amount) AS total
        FROM public.transactions t
        JOIN public.categories c ON c.id = t.category_id
        WHERE t.business_id = p_business_id
          AND t.type = 'expense'
          AND t.transaction_date >= v_start_ts
          AND t.transaction_date < v_end_ts
        GROUP BY c.id, c.name, c.color
        ORDER BY SUM(t.amount) DESC
        LIMIT 6
    ) AS category_totals;

    SELECT COALESCE(jsonb_agg(to_jsonb(category_totals) ORDER BY category_totals.total DESC), '[]'::jsonb)
    INTO v_income_categories
    FROM (
        SELECT c.id, c.name, c.color, SUM(t.amount) AS total
        FROM public.transactions t
        JOIN public.categories c ON c.id = t.category_id
        WHERE t.business_id = p_business_id
          AND t.type = 'income'
          AND t.transaction_date >= v_start_ts
          AND t.transaction_date < v_end_ts
        GROUP BY c.id, c.name, c.color
        ORDER BY SUM(t.amount) DESC
        LIMIT 6
    ) AS category_totals;

    SELECT COALESCE(jsonb_agg(to_jsonb(recent) ORDER BY recent.transaction_date DESC), '[]'::jsonb)
    INTO v_recent_transactions
    FROM (
        SELECT
            t.id,
            t.type,
            t.amount,
            t.transaction_date,
            t.notes,
            c.name AS category_name,
            c.color AS category_color,
            a.name AS account_name,
            p.full_name AS recorded_by
        FROM public.transactions t
        JOIN public.categories c ON c.id = t.category_id
        JOIN public.cash_accounts a ON a.id = t.account_id
        LEFT JOIN public.profiles p ON p.id = t.user_id
        WHERE t.business_id = p_business_id
          AND t.transaction_date >= v_start_ts
          AND t.transaction_date < v_end_ts
        ORDER BY t.transaction_date DESC
        LIMIT 5
    ) AS recent;

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', a.id,
                'name', a.name,
                'type', a.account_type,
                'balance', a.balance
            )
            ORDER BY a.balance DESC
        ),
        '[]'::jsonb
    )
    INTO v_accounts
    FROM public.cash_accounts a
    WHERE a.business_id = p_business_id AND a.is_active = true;

    RETURN jsonb_build_object(
        'period', jsonb_build_object(
            'start', p_start_date,
            'end', p_end_date,
            'days', v_days,
            'timezone', v_timezone,
            'previous_start', v_prev_start,
            'previous_end', v_prev_end
        ),
        'totals', jsonb_build_object(
            'income', v_income,
            'expense', v_expense,
            'net', v_income - v_expense,
            'transaction_count', v_tx_count,
            'previous_income', v_prev_income,
            'previous_expense', v_prev_expense,
            'previous_net', v_prev_income - v_prev_expense,
            'previous_transaction_count', v_prev_tx_count
        ),
        'balance', jsonb_build_object(
            'total', v_total_balance,
            'account_count', v_account_count
        ),
        'debts', jsonb_build_object(
            'outstanding', v_debt_outstanding,
            'active_count', v_debt_count,
            'overdue_total', v_debt_overdue,
            'overdue_count', v_debt_overdue_count,
            'due_soon_total', v_debt_due_soon,
            'due_soon_count', v_debt_due_soon_count
        ),
        'receivables', jsonb_build_object(
            'outstanding', v_receivable_outstanding,
            'active_count', v_receivable_count,
            'overdue_total', v_receivable_overdue,
            'overdue_count', v_receivable_overdue_count,
            'due_soon_total', v_receivable_due_soon,
            'due_soon_count', v_receivable_due_soon_count
        ),
        'daily', v_daily,
        'expense_categories', v_expense_categories,
        'income_categories', v_income_categories,
        'recent_transactions', v_recent_transactions,
        'accounts', v_accounts
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_dashboard_summary(UUID, DATE, DATE, TEXT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_dashboard_summary(UUID, DATE, DATE, TEXT)
TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
