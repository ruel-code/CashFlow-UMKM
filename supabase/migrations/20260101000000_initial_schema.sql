-- ====================================================================
-- MIGRATION: 20260101000000_initial_schema.sql
-- DESCRIPTION: Skema Basis Data Lengkap CashFlow UMKM Multi-Tenant
-- ENGINE: PostgreSQL 15+ (Supabase)
-- STANDAR: Row Level Security (RLS), RBAC, Atomic Stored Functions
-- ====================================================================

-- 1. Inisialisasi Ekstensi Kriptografi & UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ====================================================================
-- 2. TABEL PENGGUNA & MULTI-TENANCY
-- ====================================================================

-- 2.1 Profiles (Terkoneksi 1:1 dengan auth.users Supabase)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name VARCHAR(150) NOT NULL,
    phone_number VARCHAR(30),
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.2 Businesses (Entitas Usaha UMKM)
CREATE TABLE IF NOT EXISTS public.businesses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    name VARCHAR(150) NOT NULL,
    business_type VARCHAR(50) DEFAULT 'Retail',
    currency VARCHAR(10) NOT NULL DEFAULT 'IDR',
    address TEXT,
    phone VARCHAR(30),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.3 Business Members (Keanggotaan Tim & Role-Based Access Control)
CREATE TABLE IF NOT EXISTS public.business_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'admin', 'cashier', 'staff')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT unique_business_user UNIQUE (business_id, user_id)
);

-- 2.4 Invitations (Sistem Undangan Anggota Tim)
CREATE TABLE IF NOT EXISTS public.invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'cashier', 'staff')),
    token VARCHAR(100) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
    invited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '7 days'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ====================================================================
-- 3. TABEL KEUANGAN & TRANSAKSI
-- ====================================================================

-- 3.1 Cash Accounts (Rekening Kas & Dompet)
CREATE TABLE IF NOT EXISTS public.cash_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    account_type VARCHAR(30) NOT NULL DEFAULT 'cash' CHECK (account_type IN ('cash', 'bank', 'ewallet', 'other')),
    account_number VARCHAR(100),
    balance NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.2 Categories (Kategori Transaksi Arus Kas)
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    type VARCHAR(20) NOT NULL CHECK (type IN ('income', 'expense')),
    color VARCHAR(20) NOT NULL DEFAULT '#10B981',
    icon VARCHAR(50) NOT NULL DEFAULT 'Tag',
    is_default BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.3 Transactions (Pencatatan Arus Kas Masuk & Keluar)
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES public.cash_accounts(id) ON DELETE RESTRICT,
    category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    type VARCHAR(20) NOT NULL CHECK (type IN ('income', 'expense', 'transfer')),
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    transaction_date TIMESTAMPTZ NOT NULL DEFAULT now(),
    notes TEXT,
    proof_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ====================================================================
-- 4. TABEL UTANG & PIUTANG
-- ====================================================================

-- 4.1 Debts (Utang Usaha / Kewajiban ke Pihak Ketiga)
CREATE TABLE IF NOT EXISTS public.debts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    contact_name VARCHAR(150) NOT NULL,
    contact_phone VARCHAR(30),
    total_amount NUMERIC(15, 2) NOT NULL CHECK (total_amount > 0),
    remaining_amount NUMERIC(15, 2) NOT NULL CHECK (remaining_amount >= 0),
    due_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'partially_paid', 'paid')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4.2 Receivables (Piutang Usaha / Tagihan ke Pelanggan)
CREATE TABLE IF NOT EXISTS public.receivables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    contact_name VARCHAR(150) NOT NULL,
    contact_phone VARCHAR(30),
    total_amount NUMERIC(15, 2) NOT NULL CHECK (total_amount > 0),
    remaining_amount NUMERIC(15, 2) NOT NULL CHECK (remaining_amount >= 0),
    due_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'partially_paid', 'paid')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4.3 Debt Payments (Riwayat Pembayaran Cicilan / Pelunasan Utang & Piutang)
CREATE TABLE IF NOT EXISTS public.debt_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    debt_id UUID REFERENCES public.debts(id) ON DELETE CASCADE,
    receivable_id UUID REFERENCES public.receivables(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES public.cash_accounts(id) ON DELETE RESTRICT,
    transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
    recorded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    payment_date TIMESTAMPTZ NOT NULL DEFAULT now(),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT check_debt_or_receivable CHECK (
        (debt_id IS NOT NULL AND receivable_id IS NULL) OR
        (debt_id IS NULL AND receivable_id IS NOT NULL)
    )
);

-- ====================================================================
-- 5. TABEL AUDIT LOG (ACTIVITY LOGS)
-- ====================================================================
CREATE TABLE IF NOT EXISTS public.activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action VARCHAR(50) NOT NULL,
    entity_name VARCHAR(50) NOT NULL,
    entity_id UUID,
    details JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ====================================================================
-- 6. PENGINDEKSAN PERFORMA TINGGI (INDEXES)
-- ====================================================================
CREATE INDEX IF NOT EXISTS idx_business_members_user_id ON public.business_members(user_id);
CREATE INDEX IF NOT EXISTS idx_business_members_business_id ON public.business_members(business_id);
CREATE INDEX IF NOT EXISTS idx_invitations_token ON public.invitations(token);
CREATE INDEX IF NOT EXISTS idx_cash_accounts_biz ON public.cash_accounts(business_id);
CREATE INDEX IF NOT EXISTS idx_categories_biz_type ON public.categories(business_id, type);

CREATE INDEX IF NOT EXISTS idx_transactions_biz_date ON public.transactions(business_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_account ON public.transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category ON public.transactions(category_id);

CREATE INDEX IF NOT EXISTS idx_debts_biz_status ON public.debts(business_id, status);
CREATE INDEX IF NOT EXISTS idx_debts_due_date ON public.debts(due_date);

CREATE INDEX IF NOT EXISTS idx_receivables_biz_status ON public.receivables(business_id, status);
CREATE INDEX IF NOT EXISTS idx_receivables_due_date ON public.receivables(due_date);

CREATE INDEX IF NOT EXISTS idx_debt_payments_biz ON public.debt_payments(business_id);
CREATE INDEX IF NOT EXISTS idx_debt_payments_debt_id ON public.debt_payments(debt_id);
CREATE INDEX IF NOT EXISTS idx_debt_payments_receivable_id ON public.debt_payments(receivable_id);

CREATE INDEX IF NOT EXISTS idx_activity_logs_biz_created ON public.activity_logs(business_id, created_at DESC);

-- ====================================================================
-- 7. FUNGSI PEMBANTU KEAMANAN & OTORISASI (SECURITY DEFINERS)
-- ====================================================================

-- Cek apakah user saat ini merupakan anggota dari bisnis tertentu
CREATE OR REPLACE FUNCTION public.is_business_member(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.business_members
        WHERE business_id = p_business_id
        AND user_id = auth.uid()
    );
$$;

-- Ambil wewenang peran pengguna dalam suatu bisnis
CREATE OR REPLACE FUNCTION public.get_user_business_role(p_business_id UUID)
RETURNS VARCHAR
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.business_members
    WHERE business_id = p_business_id
    AND user_id = auth.uid()
    LIMIT 1;
$$;

-- Trigger untuk memperbarui kolom updated_at secara otomatis
CREATE OR REPLACE FUNCTION public.trigger_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER set_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.trigger_set_updated_at();

CREATE OR REPLACE TRIGGER set_businesses_updated_at
BEFORE UPDATE ON public.businesses
FOR EACH ROW EXECUTE FUNCTION public.trigger_set_updated_at();

CREATE OR REPLACE TRIGGER set_cash_accounts_updated_at
BEFORE UPDATE ON public.cash_accounts
FOR EACH ROW EXECUTE FUNCTION public.trigger_set_updated_at();

CREATE OR REPLACE TRIGGER set_transactions_updated_at
BEFORE UPDATE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.trigger_set_updated_at();

CREATE OR REPLACE TRIGGER set_debts_updated_at
BEFORE UPDATE ON public.debts
FOR EACH ROW EXECUTE FUNCTION public.trigger_set_updated_at();

CREATE OR REPLACE TRIGGER set_receivables_updated_at
BEFORE UPDATE ON public.receivables
FOR EACH ROW EXECUTE FUNCTION public.trigger_set_updated_at();

-- ====================================================================
-- 8. TRIGGER REKAM PROFIL OTOMATIS SAAT USER BARU MENDAFTAR
-- ====================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, avatar_url)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'avatar_url', '')
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ====================================================================
-- 9. STORED PROCEDURES & ATOMIC BUSINESS TRANSACTIONS
-- ====================================================================

-- 9.1 Prosedur Inisialisasi Bisnis Baru Beserta Kategori Default
CREATE OR REPLACE FUNCTION public.create_business_with_defaults(
    p_name VARCHAR,
    p_business_type VARCHAR,
    p_address TEXT DEFAULT NULL,
    p_phone VARCHAR DEFAULT NULL,
    p_initial_cash_name VARCHAR DEFAULT 'Kas Tunai Utama'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_business_id UUID;
    v_user_id UUID;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    -- 1. Buat record bisnis
    INSERT INTO public.businesses (owner_id, name, business_type, address, phone)
    VALUES (v_user_id, p_name, p_business_type, p_address, p_phone)
    RETURNING id INTO v_business_id;

    -- 2. Jadikan pembuat sebagai 'owner' di business_members
    INSERT INTO public.business_members (business_id, user_id, role)
    VALUES (v_business_id, v_user_id, 'owner');

    -- 3. Inisialisasi Rekening Kas Utama
    INSERT INTO public.cash_accounts (business_id, name, account_type, balance)
    VALUES (v_business_id, p_initial_cash_name, 'cash', 0.00);

    -- 4. Inisialisasi Kategori Default Pemasukan
    INSERT INTO public.categories (business_id, name, type, color, icon, is_default)
    VALUES
        (v_business_id, 'Penjualan Produk', 'income', '#10B981', 'ShoppingBag', true),
        (v_business_id, 'Pendapatan Jasa', 'income', '#059669', 'Briefcase', true),
        (v_business_id, 'Piutang Diterima', 'income', '#047857', 'ArrowDownLeft', true),
        (v_business_id, 'Modal Tambahan', 'income', '#0D9488', 'Coins', true);

    -- 5. Inisialisasi Kategori Default Pengeluaran
    INSERT INTO public.categories (business_id, name, type, color, icon, is_default)
    VALUES
        (v_business_id, 'Bahan Baku & Stok', 'expense', '#EF4444', 'Package', true),
        (v_business_id, 'Operasional Toko', 'expense', '#DC2626', 'Store', true),
        (v_business_id, 'Gaji Karyawan', 'expense', '#F59E0B', 'Users', true),
        (v_business_id, 'Listrik, Air & Internet', 'expense', '#6366F1', 'Zap', true),
        (v_business_id, 'Sewa Tempat Usaha', 'expense', '#8B5CF6', 'Home', true),
        (v_business_id, 'Pembayaran Utang Usaha', 'expense', '#B91C1C', 'ArrowUpRight', true);

    -- 6. Log aktivitas inisialisasi
    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (v_business_id, v_user_id, 'CREATE', 'BUSINESS', v_business_id, jsonb_build_object('name', p_name));

    RETURN v_business_id;
END;
$$;

-- 9.2 Prosedur Atomik Pencatatan Transaksi Kas & Penyesuaian Saldo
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
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    -- Validasi wewenang peran
    v_role := public.get_user_business_role(p_business_id);
    IF v_role NOT IN ('owner', 'admin', 'cashier') THEN
        RAISE EXCEPTION 'Anda tidak memiliki wewenang untuk mencatat transaksi pada bisnis ini';
    END IF;

    -- 1. Masukkan rekaman transaksi
    INSERT INTO public.transactions (
        business_id, account_id, category_id, user_id,
        type, amount, transaction_date, notes, proof_url
    )
    VALUES (
        p_business_id, p_account_id, p_category_id, v_user_id,
        p_type, p_amount, COALESCE(p_transaction_date, now()), p_notes, p_proof_url
    )
    RETURNING id INTO v_tx_id;

    -- 2. Sesuaikan saldo rekening kas secara atomik
    IF p_type = 'income' THEN
        UPDATE public.cash_accounts
        SET balance = balance + p_amount
        WHERE id = p_account_id AND business_id = p_business_id;
    ELSIF p_type = 'expense' THEN
        UPDATE public.cash_accounts
        SET balance = balance - p_amount
        WHERE id = p_account_id AND business_id = p_business_id;
    END IF;

    -- 3. Catat ke audit log
    INSERT INTO public.activity_logs (business_id, user_id, action, entity_name, entity_id, details)
    VALUES (
        p_business_id, v_user_id, 'CREATE', 'TRANSACTION', v_tx_id,
        jsonb_build_object('amount', p_amount, 'type', p_type, 'account_id', p_account_id)
    );

    RETURN v_tx_id;
END;
$$;

-- 9.3 Prosedur Atomik Pembayaran Utang / Pelunasan Piutang
CREATE OR REPLACE FUNCTION public.record_debt_payment(
    p_business_id UUID,
    p_payment_type VARCHAR, -- 'debt' atau 'receivable'
    p_target_id UUID,       -- debt_id atau receivable_id
    p_account_id UUID,
    p_amount NUMERIC,
    p_payment_date TIMESTAMPTZ,
    p_notes TEXT DEFAULT NULL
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
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Pengguna belum terotentikasi';
    END IF;

    v_role := public.get_user_business_role(p_business_id);
    IF v_role NOT IN ('owner', 'admin', 'cashier') THEN
        RAISE EXCEPTION 'Akses ditolak: role tidak memiliki izin mencatat pembayaran';
    END IF;

    IF p_amount <= 0 THEN
        RAISE EXCEPTION 'Nominal pembayaran harus lebih besar dari 0';
    END IF;

    -- Proses Kasus Pembayaran Utang (Uang Keluar)
    IF p_payment_type = 'debt' THEN
        SELECT remaining_amount, contact_name INTO v_remaining, v_contact_name
        FROM public.debts
        WHERE id = p_target_id AND business_id = p_business_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Data utang tidak ditemukan';
        END IF;

        IF p_amount > v_remaining THEN
            RAISE EXCEPTION 'Nominal bayar (Rp %) melebihi sisa utang (Rp %)', p_amount, v_remaining;
        END IF;

        v_new_remaining := v_remaining - p_amount;
        IF v_new_remaining = 0 THEN
            v_new_status := 'paid';
        ELSE
            v_new_status := 'partially_paid';
        END IF;

        -- Ambil kategori pengeluaran utang
        SELECT id INTO v_category_id FROM public.categories
        WHERE business_id = p_business_id AND type = 'expense'
        ORDER BY is_default DESC, created_at ASC LIMIT 1;

        -- Buat transaksi kas keluar
        INSERT INTO public.transactions (
            business_id, account_id, category_id, user_id,
            type, amount, transaction_date, notes
        )
        VALUES (
            p_business_id, p_account_id, v_category_id, v_user_id,
            'expense', p_amount, COALESCE(p_payment_date, now()),
            CONCAT('Pembayaran utang kepada: ', v_contact_name, '. Catatan: ', COALESCE(p_notes, '-'))
        )
        RETURNING id INTO v_tx_id;

        -- Potong saldo kas
        UPDATE public.cash_accounts
        SET balance = balance - p_amount
        WHERE id = p_account_id AND business_id = p_business_id;

        -- Update tabel debts
        UPDATE public.debts
        SET remaining_amount = v_new_remaining, status = v_new_status
        WHERE id = p_target_id;

        -- Rekam ke debt_payments
        INSERT INTO public.debt_payments (
            business_id, debt_id, account_id, transaction_id, recorded_by, amount, payment_date, notes
        )
        VALUES (
            p_business_id, p_target_id, p_account_id, v_tx_id, v_user_id, p_amount, COALESCE(p_payment_date, now()), p_notes
        )
        RETURNING id INTO v_payment_id;

    -- Proses Kasus Pelunasan Piutang (Uang Masuk)
    ELSIF p_payment_type = 'receivable' THEN
        SELECT remaining_amount, contact_name INTO v_remaining, v_contact_name
        FROM public.receivables
        WHERE id = p_target_id AND business_id = p_business_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Data piutang tidak ditemukan';
        END IF;

        IF p_amount > v_remaining THEN
            RAISE EXCEPTION 'Nominal terima (Rp %) melebihi sisa piutang (Rp %)', p_amount, v_remaining;
        END IF;

        v_new_remaining := v_remaining - p_amount;
        IF v_new_remaining = 0 THEN
            v_new_status := 'paid';
        ELSE
            v_new_status := 'partially_paid';
        END IF;

        -- Ambil kategori pemasukan piutang
        SELECT id INTO v_category_id FROM public.categories
        WHERE business_id = p_business_id AND type = 'income'
        ORDER BY is_default DESC, created_at ASC LIMIT 1;

        -- Buat transaksi kas masuk
        INSERT INTO public.transactions (
            business_id, account_id, category_id, user_id,
            type, amount, transaction_date, notes
        )
        VALUES (
            p_business_id, p_account_id, v_category_id, v_user_id,
            'income', p_amount, COALESCE(p_payment_date, now()),
            CONCAT('Penerimaan piutang dari: ', v_contact_name, '. Catatan: ', COALESCE(p_notes, '-'))
        )
        RETURNING id INTO v_tx_id;

        -- Tambah saldo kas
        UPDATE public.cash_accounts
        SET balance = balance + p_amount
        WHERE id = p_account_id AND business_id = p_business_id;

        -- Update tabel receivables
        UPDATE public.receivables
        SET remaining_amount = v_new_remaining, status = v_new_status
        WHERE id = p_target_id;

        -- Rekam ke debt_payments
        INSERT INTO public.debt_payments (
            business_id, receivable_id, account_id, transaction_id, recorded_by, amount, payment_date, notes
        )
        VALUES (
            p_business_id, p_target_id, p_account_id, v_tx_id, v_user_id, p_amount, COALESCE(p_payment_date, now()), p_notes
        )
        RETURNING id INTO v_payment_id;

    ELSE
        RAISE EXCEPTION 'Tipe pembayaran tidak valid. Harus debt atau receivable';
    END IF;

    RETURN v_payment_id;
END;
$$;

-- ====================================================================
-- 10. AKTIVASI ROW LEVEL SECURITY (RLS) & KEBIJAKAN AKSES
-- ====================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receivables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debt_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- 10.1 Policies for PROFILES
CREATE POLICY "Profiles can be viewed by authenticated users"
ON public.profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

-- 10.2 Policies for BUSINESSES
CREATE POLICY "Users can view businesses they belong to"
ON public.businesses FOR SELECT TO authenticated
USING (public.is_business_member(id) OR owner_id = auth.uid());

CREATE POLICY "Authenticated users can create businesses"
ON public.businesses FOR INSERT TO authenticated
WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Only owners can update business details"
ON public.businesses FOR UPDATE TO authenticated
USING (public.get_user_business_role(id) = 'owner');

CREATE POLICY "Only owners can delete a business"
ON public.businesses FOR DELETE TO authenticated
USING (public.get_user_business_role(id) = 'owner');

-- 10.3 Policies for BUSINESS_MEMBERS
CREATE POLICY "Members can view other members in the same business"
ON public.business_members FOR SELECT TO authenticated
USING (public.is_business_member(business_id));

CREATE POLICY "Owners and Admins can manage members"
ON public.business_members FOR INSERT TO authenticated
WITH CHECK (public.get_user_business_role(business_id) IN ('owner', 'admin'));

CREATE POLICY "Owners can update member roles"
ON public.business_members FOR UPDATE TO authenticated
USING (public.get_user_business_role(business_id) = 'owner');

CREATE POLICY "Owners and Admins can remove members"
ON public.business_members FOR DELETE TO authenticated
USING (public.get_user_business_role(business_id) IN ('owner', 'admin') AND role != 'owner');

-- 10.4 Policies for INVITATIONS
CREATE POLICY "Members can view invitations for their business"
ON public.invitations FOR SELECT TO authenticated
USING (public.is_business_member(business_id));

CREATE POLICY "Owners and Admins can create invitations"
ON public.invitations FOR INSERT TO authenticated
WITH CHECK (public.get_user_business_role(business_id) IN ('owner', 'admin'));

CREATE POLICY "Owners and Admins can revoke invitations"
ON public.invitations FOR UPDATE TO authenticated
USING (public.get_user_business_role(business_id) IN ('owner', 'admin'));

-- 10.5 Policies for CASH_ACCOUNTS
CREATE POLICY "Members can view cash accounts of their business"
ON public.cash_accounts FOR SELECT TO authenticated
USING (public.is_business_member(business_id));

CREATE POLICY "Owners and Admins can insert cash accounts"
ON public.cash_accounts FOR INSERT TO authenticated
WITH CHECK (public.get_user_business_role(business_id) IN ('owner', 'admin'));

CREATE POLICY "Owners and Admins can update cash accounts"
ON public.cash_accounts FOR UPDATE TO authenticated
USING (public.get_user_business_role(business_id) IN ('owner', 'admin'));

CREATE POLICY "Owners can delete cash accounts"
ON public.cash_accounts FOR DELETE TO authenticated
USING (public.get_user_business_role(business_id) = 'owner');

-- 10.6 Policies for CATEGORIES
CREATE POLICY "Members can view categories of their business"
ON public.categories FOR SELECT TO authenticated
USING (public.is_business_member(business_id));

CREATE POLICY "Owners and Admins can create categories"
ON public.categories FOR INSERT TO authenticated
WITH CHECK (public.get_user_business_role(business_id) IN ('owner', 'admin'));

CREATE POLICY "Owners and Admins can update categories"
ON public.categories FOR UPDATE TO authenticated
USING (public.get_user_business_role(business_id) IN ('owner', 'admin'));

CREATE POLICY "Owners and Admins can delete custom categories"
ON public.categories FOR DELETE TO authenticated
USING (public.get_user_business_role(business_id) IN ('owner', 'admin') AND is_default = false);

-- 10.7 Policies for TRANSACTIONS
CREATE POLICY "Members can view transactions in their business"
ON public.transactions FOR SELECT TO authenticated
USING (public.is_business_member(business_id));

CREATE POLICY "Owners, Admins, and Cashiers can create transactions"
ON public.transactions FOR INSERT TO authenticated
WITH CHECK (
    public.is_business_member(business_id) AND
    public.get_user_business_role(business_id) IN ('owner', 'admin', 'cashier')
);

CREATE POLICY "Owners and Admins can update any transaction; Cashiers can update own recent tx"
ON public.transactions FOR UPDATE TO authenticated
USING (
    public.get_user_business_role(business_id) IN ('owner', 'admin') OR
    (
        public.get_user_business_role(business_id) = 'cashier' AND
        user_id = auth.uid() AND
        created_at >= (now() - INTERVAL '24 hours')
    )
);

CREATE POLICY "Owners and Admins can delete transactions"
ON public.transactions FOR DELETE TO authenticated
USING (public.get_user_business_role(business_id) IN ('owner', 'admin'));

-- 10.8 Policies for DEBTS
CREATE POLICY "Members can view debts of their business"
ON public.debts FOR SELECT TO authenticated
USING (public.is_business_member(business_id));

CREATE POLICY "Owners and Admins can manage debts"
ON public.debts FOR ALL TO authenticated
USING (public.get_user_business_role(business_id) IN ('owner', 'admin'));

-- 10.9 Policies for RECEIVABLES
CREATE POLICY "Members can view receivables of their business"
ON public.receivables FOR SELECT TO authenticated
USING (public.is_business_member(business_id));

CREATE POLICY "Owners and Admins can manage receivables"
ON public.receivables FOR ALL TO authenticated
USING (public.get_user_business_role(business_id) IN ('owner', 'admin'));

-- 10.10 Policies for DEBT_PAYMENTS
CREATE POLICY "Members can view debt payments of their business"
ON public.debt_payments FOR SELECT TO authenticated
USING (public.is_business_member(business_id));

CREATE POLICY "Authorized roles can record payments"
ON public.debt_payments FOR INSERT TO authenticated
WITH CHECK (
    public.is_business_member(business_id) AND
    public.get_user_business_role(business_id) IN ('owner', 'admin', 'cashier')
);

-- 10.11 Policies for ACTIVITY_LOGS
CREATE POLICY "Owners and Admins can view activity logs"
ON public.activity_logs FOR SELECT TO authenticated
USING (public.get_user_business_role(business_id) IN ('owner', 'admin'));

CREATE POLICY "System can record activity logs"
ON public.activity_logs FOR INSERT TO authenticated
WITH CHECK (public.is_business_member(business_id));
