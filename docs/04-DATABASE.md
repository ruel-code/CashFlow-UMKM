# RANCANGAN BASIS DATA POSTGRESQL (DATABASE DESIGN SPECIFICATION)
## CashFlow UMKM — Skema Relasional Multi-Tenant & Kebijakan Row Level Security (RLS)

---

| Dokumen ID | DB-CFU-004 | Versi | 1.0.0 |
| :--- | :--- | :--- | :--- |
| **Status** | Approved | **Tanggal** | 18 November 2026 |
| **Engine** | PostgreSQL 15+ (Supabase) | **Fokus** | Multi-Tenancy, Data Integrity, RBAC, RLS |

---

## 1. Entity Relationship Diagram (ERD)

Berikut adalah diagram relasi antarentitas dalam sistem CashFlow UMKM. Seluruh data keuangan terikat secara langsung pada `business_id` untuk menjamin partisi dan isolasi data mutlak.

```mermaid
erDiagram
    PROFILES ||--o{ BUSINESS_MEMBERS : "has"
    PROFILES ||--o{ INVITATIONS : "invited_by"
    PROFILES ||--o{ ACTIVITY_LOGS : "performed_by"

    BUSINESSES ||--|{ BUSINESS_MEMBERS : "contains"
    BUSINESSES ||--o{ INVITATIONS : "sends"
    BUSINESSES ||--|{ CASH_ACCOUNTS : "owns"
    BUSINESSES ||--|{ CATEGORIES : "defines"
    BUSINESSES ||--o{ TRANSACTIONS : "records"
    BUSINESSES ||--o{ DEBTS : "incurs"
    BUSINESSES ||--o{ RECEIVABLES : "issues"
    BUSINESSES ||--o{ ACTIVITY_LOGS : "logs"

    CASH_ACCOUNTS ||--o{ TRANSACTIONS : "holds"
    CASH_ACCOUNTS ||--o{ DEBT_PAYMENTS : "sources/receives"

    CATEGORIES ||--o{ TRANSACTIONS : "classifies"

    DEBTS ||--o{ DEBT_PAYMENTS : "settled_via"
    RECEIVABLES ||--o{ DEBT_PAYMENTS : "settled_via"

    TRANSACTIONS ||--o| DEBT_PAYMENTS : "linked_to"

    PROFILES {
        uuid id PK
        string full_name
        string phone_number
        string avatar_url
        timestamp created_at
        timestamp updated_at
    }

    BUSINESSES {
        uuid id PK
        uuid owner_id FK
        string name
        string business_type
        string currency
        string address
        string phone
        timestamp created_at
        timestamp updated_at
    }

    BUSINESS_MEMBERS {
        uuid id PK
        uuid business_id FK
        uuid user_id FK
        string role "owner | admin | cashier | staff"
        timestamp joined_at
    }

    INVITATIONS {
        uuid id PK
        uuid business_id FK
        string email
        string role
        string token
        string status "pending | accepted | expired"
        uuid invited_by FK
        timestamp expires_at
        timestamp created_at
    }

    CASH_ACCOUNTS {
        uuid id PK
        uuid business_id FK
        string name
        string account_type "cash | bank | ewallet"
        numeric balance
        string account_number
        boolean is_active
        timestamp created_at
    }

    CATEGORIES {
        uuid id PK
        uuid business_id FK
        string name
        string type "income | expense"
        string color
        string icon
        boolean is_default
        boolean is_active
        timestamp created_at
    }

    TRANSACTIONS {
        uuid id PK
        uuid business_id FK
        uuid account_id FK
        uuid category_id FK
        uuid user_id FK
        string type "income | expense | transfer"
        numeric amount
        timestamp transaction_date
        string notes
        string proof_url
        timestamp created_at
    }

    DEBTS {
        uuid id PK
        uuid business_id FK
        string contact_name
        string contact_phone
        numeric total_amount
        numeric remaining_amount
        timestamp due_date
        string status "unpaid | partially_paid | paid"
        string notes
        timestamp created_at
    }

    RECEIVABLES {
        uuid id PK
        uuid business_id FK
        string contact_name
        string contact_phone
        numeric total_amount
        numeric remaining_amount
        timestamp due_date
        string status "unpaid | partially_paid | paid"
        string notes
        timestamp created_at
    }

    DEBT_PAYMENTS {
        uuid id PK
        uuid business_id FK
        uuid debt_id FK "nullable"
        uuid receivable_id FK "nullable"
        uuid account_id FK
        uuid transaction_id FK
        uuid recorded_by FK
        numeric amount
        timestamp payment_date
        string notes
        timestamp created_at
    }

    ACTIVITY_LOGS {
        uuid id PK
        uuid business_id FK
        uuid user_id FK
        string action "CREATE | UPDATE | DELETE | LOGIN"
        string entity_name
        uuid entity_id
        jsonb details
        timestamp created_at
    }
```

---

## 2. Kamus Data Rinci (Data Dictionary)

### 2.1 Tabel `profiles`
Menyimpan informasi identitas profil publik pengguna, terhubung langsung secara 1:1 dengan `auth.users` Supabase.
- `id` (UUID, PK, References `auth.users(id)` ON DELETE CASCADE): ID unik pengguna.
- `full_name` (VARCHAR(150), NOT NULL): Nama lengkap pengguna.
- `phone_number` (VARCHAR(30)): Nomor WhatsApp / ponsel aktif.
- `avatar_url` (TEXT): Tautan foto profil.
- `created_at` (TIMESTAMPTZ, DEFAULT now()): Waktu pembuatan akun.
- `updated_at` (TIMESTAMPTZ, DEFAULT now()): Waktu pembaruan profil terakhir.

### 2.2 Tabel `businesses`
Menyimpan entitas bisnis / usaha mikro yang didaftarkan.
- `id` (UUID, PK, DEFAULT gen_random_uuid()): ID unik bisnis.
- `owner_id` (UUID, NOT NULL, References `profiles(id)` ON DELETE RESTRICT): Pemilik utama bisnis.
- `name` (VARCHAR(150), NOT NULL): Nama usaha/toko (misal: "Kedai Kopi Karsa").
- `business_type` (VARCHAR(50)): Kategori industri (misal: "F&B", "Retail", "Jasa").
- `currency` (VARCHAR(10), DEFAULT 'IDR'): Mata uang acuan (default Rupiah).
- `address` (TEXT): Alamat fisik tempat usaha.
- `phone` (VARCHAR(30)): Nomor kontak operasional bisnis.
- `created_at` (TIMESTAMPTZ, DEFAULT now()): Waktu inisialisasi bisnis.
- `updated_at` (TIMESTAMPTZ, DEFAULT now()): Waktu perubahan metadata bisnis.

### 2.3 Tabel `business_members`
Tabel relasi many-to-many antara bisnis dan pengguna dengan penentuan hak peran (*RBAC*).
- `id` (UUID, PK, DEFAULT gen_random_uuid()): ID unik keanggotaan.
- `business_id` (UUID, NOT NULL, References `businesses(id)` ON DELETE CASCADE).
- `user_id` (UUID, NOT NULL, References `profiles(id)` ON DELETE CASCADE).
- `role` (VARCHAR(20), NOT NULL, CHECK in ('owner', 'admin', 'cashier', 'staff')): Tingkat hak akses.
- `joined_at` (TIMESTAMPTZ, DEFAULT now()): Waktu pengguna bergabung ke bisnis.
- **Unique Constraint**: `UNIQUE(business_id, user_id)` (Satu pengguna hanya memiliki satu role per bisnis).

### 2.4 Tabel `invitations`
Menangani alur undangan anggota tim baru via tautan email.
- `id` (UUID, PK, DEFAULT gen_random_uuid()): ID unik undangan.
- `business_id` (UUID, NOT NULL, References `businesses(id)` ON DELETE CASCADE).
- `email` (VARCHAR(255), NOT NULL): Alamat email calon anggota yang diundang.
- `role` (VARCHAR(20), NOT NULL, CHECK in ('admin', 'cashier', 'staff')): Role yang akan diberikan.
- `token` (VARCHAR(100), NOT NULL, UNIQUE): Token acak pengaman verifikasi.
- `status` (VARCHAR(20), DEFAULT 'pending', CHECK in ('pending', 'accepted', 'expired', 'revoked')).
- `invited_by` (UUID, NOT NULL, References `profiles(id)`).
- `expires_at` (TIMESTAMPTZ, NOT NULL): Batas waktu kedaluwarsa (7 hari).
- `created_at` (TIMESTAMPTZ, DEFAULT now()).

### 2.5 Tabel `cash_accounts`
Menyimpan dompet atau rekening kas operasional bisnis.
- `id` (UUID, PK, DEFAULT gen_random_uuid()): ID unik rekening kas.
- `business_id` (UUID, NOT NULL, References `businesses(id)` ON DELETE CASCADE).
- `name` (VARCHAR(100), NOT NULL): Nama rekening kas (e.g., "Kas Tunai di Kasir", "Bank BCA", "QRIS").
- `account_type` (VARCHAR(30), DEFAULT 'cash', CHECK in ('cash', 'bank', 'ewallet', 'other')).
- `account_number` (VARCHAR(100)): Nomor rekening / identitas akun (opsional).
- `balance` (NUMERIC(15, 2), NOT NULL, DEFAULT 0.00): Saldo berjalan (*running balance*).
- `is_active` (BOOLEAN, DEFAULT true): Status aktif akun kas.
- `created_at` (TIMESTAMPTZ, DEFAULT now()).

### 2.6 Tabel `categories`
Kategori pengelompokan transaksi arus kas masuk dan keluar.
- `id` (UUID, PK, DEFAULT gen_random_uuid()): ID unik kategori.
- `business_id` (UUID, NOT NULL, References `businesses(id)` ON DELETE CASCADE).
- `name` (VARCHAR(100), NOT NULL): Nama pos transaksi (e.g., "Penjualan Produk", "Bahan Baku").
- `type` (VARCHAR(20), NOT NULL, CHECK in ('income', 'expense')): Tipe pos kas.
- `color` (VARCHAR(20), DEFAULT '#10B981'): Kode warna HEX untuk penanda visual.
- `icon` (VARCHAR(50), DEFAULT 'Tag'): Nama ikon Lucide React yang terkait.
- `is_default` (BOOLEAN, DEFAULT false): Penanda kategori bawaan sistem.
- `is_active` (BOOLEAN, DEFAULT true): Penanda aktif / soft-delete.
- `created_at` (TIMESTAMPTZ, DEFAULT now()).

### 2.7 Tabel `transactions`
Pusat pencatatan seluruh mutasi arus kas masuk dan kas keluar.
- `id` (UUID, PK, DEFAULT gen_random_uuid()): ID unik transaksi.
- `business_id` (UUID, NOT NULL, References `businesses(id)` ON DELETE CASCADE).
- `account_id` (UUID, NOT NULL, References `cash_accounts(id)` ON DELETE RESTRICT): Rekening kas yang terlibat.
- `category_id` (UUID, NOT NULL, References `categories(id)` ON DELETE RESTRICT): Kategori pos transaksi.
- `user_id` (UUID, NOT NULL, References `profiles(id)`): Anggota tim yang mencatat.
- `type` (VARCHAR(20), NOT NULL, CHECK in ('income', 'expense', 'transfer')): Sifat mutasi kas.
- `amount` (NUMERIC(15, 2), NOT NULL, CHECK (amount > 0)): Nilai nominal uang Rupiah.
- `transaction_date` (TIMESTAMPTZ, NOT NULL, DEFAULT now()): Waktu efektif transaksi terjadi.
- `notes` (TEXT): Catatan keterangan transaksi.
- `proof_url` (TEXT): Tautan bukti pembayaran/foto nota.
- `created_at` (TIMESTAMPTZ, DEFAULT now()).
- `updated_at` (TIMESTAMPTZ, DEFAULT now()).

### 2.8 Tabel `debts`
Pencatatan utang usaha (kewajiban bisnis kepada pihak ketiga / supplier).
- `id` (UUID, PK, DEFAULT gen_random_uuid()): ID unik utang.
- `business_id` (UUID, NOT NULL, References `businesses(id)` ON DELETE CASCADE).
- `contact_name` (VARCHAR(150), NOT NULL): Nama supplier / kreditur.
- `contact_phone` (VARCHAR(30)): Kontak kreditur.
- `total_amount` (NUMERIC(15, 2), NOT NULL, CHECK (total_amount > 0)): Nilai total utang pokok.
- `remaining_amount` (NUMERIC(15, 2), NOT NULL, CHECK (remaining_amount >= 0)): Sisa utang yang belum terbayar.
- `due_date` (DATE): Tanggal tenggat pelunasan.
- `status` (VARCHAR(20), DEFAULT 'unpaid', CHECK in ('unpaid', 'partially_paid', 'paid')): Status penyelesaian.
- `notes` (TEXT): Catatan rincian utang.
- `created_at` (TIMESTAMPTZ, DEFAULT now()).

### 2.9 Tabel `receivables`
Pencatatan piutang usaha (hak tagih bisnis kepada pelanggan / pihak ketiga).
- `id` (UUID, PK, DEFAULT gen_random_uuid()): ID unik piutang.
- `business_id` (UUID, NOT NULL, References `businesses(id)` ON DELETE CASCADE).
- `contact_name` (VARCHAR(150), NOT NULL): Nama pelanggan / debitur.
- `contact_phone` (VARCHAR(30)): Kontak debitur.
- `total_amount` (NUMERIC(15, 2), NOT NULL, CHECK (total_amount > 0)): Nilai total piutang awal.
- `remaining_amount` (NUMERIC(15, 2), NOT NULL, CHECK (remaining_amount >= 0)): Sisa tagihan piutang.
- `due_date` (DATE): Tanggal jatuh tempo penagihan.
- `status` (VARCHAR(20), DEFAULT 'unpaid', CHECK in ('unpaid', 'partially_paid', 'paid')): Status pelunasan.
- `notes` (TEXT): Keterangan piutang.
- `created_at` (TIMESTAMPTZ, DEFAULT now()).

### 2.10 Tabel `debt_payments`
Rekam jejak setiap cicilan pembayaran utang atau pelunasan piutang.
- `id` (UUID, PK, DEFAULT gen_random_uuid()): ID unik pembayaran.
- `business_id` (UUID, NOT NULL, References `businesses(id)` ON DELETE CASCADE).
- `debt_id` (UUID, References `debts(id)` ON DELETE CASCADE): Terisi jika mencatat pembayaran utang.
- `receivable_id` (UUID, References `receivables(id)` ON DELETE CASCADE): Terisi jika mencatat pelunasan piutang.
- `account_id` (UUID, NOT NULL, References `cash_accounts(id)` ON DELETE RESTRICT): Rekening kas yang digunakan.
- `transaction_id` (UUID, References `transactions(id)` ON DELETE SET NULL): Relasi otomatis ke mutasi kas.
- `recorded_by` (UUID, NOT NULL, References `profiles(id)`): Operator pencatat.
- `amount` (NUMERIC(15, 2), NOT NULL, CHECK (amount > 0)): Nominal yang disetor/dibayarkan.
- `payment_date` (TIMESTAMPTZ, NOT NULL, DEFAULT now()): Waktu setoran diterima/dikirim.
- `notes` (TEXT): Catatan bukti pembayaran.
- `created_at` (TIMESTAMPTZ, DEFAULT now()).
- **Check Constraint**: `CHECK ((debt_id IS NOT NULL AND receivable_id IS NULL) OR (debt_id IS NULL AND receivable_id IS NOT NULL))` (Mencegah ambiguitas apakah pembayaran untuk utang atau piutang).

### 2.11 Tabel `activity_logs`
Catatan jejak audit sistem (*system audit trail*) untuk transparansi operasional.
- `id` (UUID, PK, DEFAULT gen_random_uuid()): ID log.
- `business_id` (UUID, NOT NULL, References `businesses(id)` ON DELETE CASCADE).
- `user_id` (UUID, References `profiles(id)` ON DELETE SET NULL): Aktor pelaksana tindakan.
- `action` (VARCHAR(50), NOT NULL): Jenis operasi (CREATE, UPDATE, DELETE, PAYMENT).
- `entity_name` (VARCHAR(50), NOT NULL): Entitas yang diubah (e.g., 'TRANSACTION', 'DEBT', 'MEMBER').
- `entity_id` (UUID): ID rekaman yang dimodifikasi.
- `details` (JSONB): Snapshot perubahan data dalam format JSON.
- `created_at` (TIMESTAMPTZ, DEFAULT now()).

---

## 3. Strategi Pengindeksan (Indexing Strategy)

Untuk menjamin kueri pencarian, filter tanggal, dan agregasi laporan tetap instan (< 10ms) bahkan saat data mencapai jutaan baris:

```sql
-- Indeks performa isolasi multi-tenant (wajib pada setiap tabel bisnis)
CREATE INDEX idx_business_members_user_id ON business_members(user_id);
CREATE INDEX idx_business_members_business_id ON business_members(business_id);
CREATE INDEX idx_cash_accounts_business_id ON cash_accounts(business_id);
CREATE INDEX idx_categories_business_id ON categories(business_id);

-- Indeks performa mutasi kas & pelaporan rentang tanggal
CREATE INDEX idx_transactions_biz_date ON transactions(business_id, transaction_date DESC);
CREATE INDEX idx_transactions_account ON transactions(account_id);
CREATE INDEX idx_transactions_category ON transactions(category_id);

-- Indeks utang dan piutang jatuh tempo
CREATE INDEX idx_debts_biz_status_date ON debts(business_id, status, due_date);
CREATE INDEX idx_receivables_biz_status_date ON receivables(business_id, status, due_date);
CREATE INDEX idx_debt_payments_business_id ON debt_payments(business_id);

-- Indeks audit log
CREATE INDEX idx_activity_logs_biz_created ON activity_logs(business_id, created_at DESC);
```

---

## 4. Fungsi Basis Data & Trigger Terotomatisasi (ACID Integrity)

### 4.1 Otomatisasi Pembuatan Profil (`handle_new_user`)
Trigger yang otomatis menyalin data pengguna dari tabel internal Supabase `auth.users` ke tabel publik `profiles` saat verifikasi email berhasil.

### 4.2 Prosedur Atomik Pencatatan Transaksi (`record_cash_transaction`)
Menjamin pembaruan saldo di `cash_accounts` dan pencatatan di `transactions` terjadi dalam satu transaksi atomik. Jika ada langkah yang gagal, seluruh mutasi dibatalkan (*automatic rollback*).

### 4.3 Prosedur Atomik Pembayaran Utang / Piutang (`record_debt_payment`)
1. Memvalidasi nominal pembayaran tidak melebihi sisa kewajiban.
2. Mengurangi `remaining_amount` pada tabel `debts` atau `receivables`.
3. Mengubah status secara otomatis menjadi `paid` jika sisa saldo 0, atau `partially_paid` jika masih bersisa.
4. Membuat mutasi arus kas di tabel `transactions`.
5. Menyesuaikan saldo di rekening kas terkait (`cash_accounts`).
6. Mencatat rekam jejak di `debt_payments`.

---

## 5. Matriks Aturan Row Level Security (RLS)

PostgreSQL RLS diaktifkan secara ketat pada seluruh tabel publik (`ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY;`).

Fungsi pembantu keamanan:
```sql
-- Cek keanggotaan pengguna dalam suatu bisnis
CREATE OR REPLACE FUNCTION is_business_member(p_business_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM business_members
    WHERE business_id = p_business_id
    AND user_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Ambil wewenang peran pengguna dalam bisnis tertentu
CREATE OR REPLACE FUNCTION get_user_business_role(p_business_id UUID)
RETURNS VARCHAR AS $$
  SELECT role FROM business_members
  WHERE business_id = p_business_id
  AND user_id = auth.uid()
  LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;
```

### Ringkasan Hak Akses Tabel via RLS
1. **`profiles`**: Pengguna dapat membaca profil rekan satu tim dalam bisnis yang sama, namun hanya dapat memodifikasi baris miliknya sendiri (`id = auth.uid()`).
2. **`businesses`**: Hanya dapat dibaca oleh anggota tim terdaftar. Hanya dapat diperbarui atau dihapus oleh `role = 'owner'`.
3. **`business_members`**: Dapat dilihat oleh semua anggota tim bisnis. Pengelolaan anggota hanya boleh oleh `owner` atau `admin`.
4. **`cash_accounts`, `categories`**: Dapat dilihat oleh seluruh anggota. Modifikasi hanya diizinkan untuk `owner` dan `admin`.
5. **`transactions`**:
   - `SELECT`: Diizinkan untuk seluruh anggota tim bisnis.
   - `INSERT`: Diizinkan untuk `owner`, `admin`, dan `cashier`.
   - `UPDATE` / `DELETE`: Diizinkan untuk `owner` dan `admin`. Untuk `cashier`, hanya boleh mengedit transaksinya sendiri (`user_id = auth.uid()`) dalam kurun waktu 24 jam sejak dibuat.
6. **`debts`, `receivables`, `debt_payments`**: Akses penuh untuk `owner` dan `admin`. `cashier` hanya diizinkan mencatat pembayaran kasir.
7. **`activity_logs`**: `SELECT` hanya untuk `owner` dan `admin`. `INSERT` ditangani oleh sistem database atau fungsi terpercaya.
