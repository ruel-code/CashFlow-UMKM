# RANCANGAN ARSITEKTUR SISTEM (SYSTEM ARCHITECTURE PLAN)
## CashFlow UMKM — Arsitektur Client-Server, Keamanan Multi-Tenant & Komunikasi Data

---

| Dokumen ID | ARCH-CFU-003 | Versi | 1.0.0 |
| :--- | :--- | :--- | :--- |
| **Status** | Approved | **Tanggal** | 18 November 2026 |
| **Fokus** | High Availability, Strong Isolation, Clean Architecture | **Referensi** | PRD-CFU-001 & TECH-CFU-002 |

---

## 1. Gambaran Umum Arsitektur Sistem

CashFlow UMKM menggunakan arsitektur **Client-Server Modern Berbasis Cloud** dengan pemisahan tegas antara penyajian antarmuka pengguna di sisi klien (*Client-Side PWA*) dan lapisan penyimpanan serta otorisasi di sisi server (*Serverless BaaS with Supabase*).

Seluruh logika keamanan data beroperasi di bawah prinsip **Zero Trust Multi-Tenancy**: klien tidak dipercaya untuk melakukan filter data secara mandiri; sebaliknya, mesin database PostgreSQL secara otomatis menyaring seluruh rekaman menggunakan *Row Level Security (RLS)* berdasarkan identitas terotentikasi (`auth.uid()`) dan keanggotaan bisnis yang valid.

```mermaid
flowchart TD
    subgraph ClientDevice ["Perangkat Klien (HP / Laptop / Tablet)"]
        Browser["Mobile / Desktop Browser"]
        PWA["PWA Service Worker & App Cache"]
        ReactApp["React 18 SPA (Vite + Tailwind)"]
        subgraph StateManagement ["State & Context Layer"]
            AuthCtx["Auth Context (User Session)"]
            BizCtx["Business Context (Active Business)"]
        end
        subgraph ServiceLayer ["Service Layer"]
            SupabaseClient["Supabase JS Client (Anon Key)"]
            DocExport["Client-side PDF & Excel Generator"]
        end
    end

    subgraph CDN ["Edge Distribution"]
        CF["Cloudflare Pages Edge Network (HTTPS)"]
    end

    subgraph CloudBackend ["Supabase Cloud Platform (Singapore Region)"]
        AuthServer["Supabase Auth Engine (GoTrue)"]
        PostgREST["PostgREST API Engine"]
        subgraph PostgresEngine ["PostgreSQL 15 Database Engine"]
            RLS["Row Level Security (RLS Policy Enforcement)"]
            Tables["Relational Tables (11 Multi-tenant Tables)"]
            Functions["Stored Functions & Triggers (ACID Cash Calculations)"]
        end
    end

    Browser <--> PWA
    PWA <--> ReactApp
    ReactApp --> StateManagement
    StateManagement --> ServiceLayer
    CF -.->|Serve Assets & Cache| PWA
    SupabaseClient <==>|HTTPS / WSS (JWT Token)| AuthServer
    SupabaseClient <==>|PostgREST JSON Queries| PostgREST
    PostgREST <--> RLS
    RLS <--> Tables
    Tables <--> Functions
```

---

## 2. Alur Autentikasi & Otorisasi Multi-Tenant

### 2.1 Alur Autentikasi Pengguna (Authentication Flow)

Autentikasi menggunakan standar industri **OAuth2 / OpenID Connect berbasis JSON Web Tokens (JWT)** yang dikelola oleh Supabase Auth (GoTrue).

```mermaid
sequenceDiagram
    autonumber
    actor User as Pengguna (Owner / Anggota)
    participant Client as React PWA Client
    participant AuthContext as AuthContext (React)
    participant SupaAuth as Supabase Auth (GoTrue)
    participant PG as PostgreSQL (auth.users & profiles)

    User->>Client: Input Email & Password di Form Login
    Client->>SupaAuth: signInWithPassword({ email, password })
    SupaAuth->>PG: Verifikasi Kredensial (Bcrypt hash check)
    
    alt Kredensial Valid
        PG-->>SupaAuth: Data Pengguna Terverifikasi
        SupaAuth-->>Client: Return Session { access_token (JWT), refresh_token, user }
        Client->>AuthContext: Set User State & Simpan Token ke LocalStorage (Secure)
        Client->>PG: Query Profiles & Bisnis Terdaftar (via Supabase Client)
        PG-->>Client: Profil & Daftar Bisnis Tersedia
        Client-->>User: Arahkan ke Dashboard Bisnis Aktif
    else Kredensial Salah
        SupaAuth-->>Client: Error 400 (Invalid login credentials)
        Client-->>User: Tampilkan Notifikasi Toast Error
    end
```

### 2.2 Alur Otorisasi & Penegakan Row Level Security (RLS Flow)

Setiap request HTTP yang dikirimkan oleh `supabase-js` secara otomatis menyertakan header:
`Authorization: Bearer <JWT_ACCESS_TOKEN>`.

Di tingkat database:
1. PostgreSQL mengekstrak `auth.uid()` dari klaim JWT.
2. Kebijakan RLS memverifikasi apakah `auth.uid()` terdaftar di tabel `business_members` untuk `business_id` target dengan role yang sesuai.
3. Hanya baris yang memenuhi kondisi `USING` atau `WITH CHECK` yang akan dibaca atau dimodifikasi.

```mermaid
flowchart LR
    Req["Request Transaksi (GET / POST)"] --> TokenCheck{"Valid JWT Token?"}
    TokenCheck -- Tidak --> Deny401["HTTP 401 Unauthorized"]
    TokenCheck -- Ya --> PostgREST["PostgREST Layer"]
    PostgREST --> ExtractUID["PostgreSQL: auth.uid()"]
    ExtractUID --> MemberCheck{"Tergabung dalam business_members?"}
    MemberCheck -- Tidak --> EmptyOrDenied["Return Data Kosong / 403 Forbidden"]
    MemberCheck -- Ya --> RoleEval{"Role Memiliki Hak Operasi? (Owner/Admin/Cashier)"}
    RoleEval -- Tidak --> DenyAction["Operasi Ditolak oleh RLS"]
    RoleEval -- Ya --> AllowAction["Query / Mutasi Data Berhasil Dieksekusi"]
```

---

## 3. Data Flow Diagram (DFD)

### 3.1 DFD Level 0 (Context Diagram)

```mermaid
flowchart TD
    User["Pelaku UMKM (Owner, Admin, Kasir, Staff)"]
    System["Sistem CashFlow UMKM (PWA Client & Serverless DB)"]
    ExternalExport["File Hasil Ekspor (PDF & Excel)"]

    User -->|Kredensial Login, Data Bisnis, Transaksi Kas, Utang/Piutang| System
    System -->|Visualisasi Dashboard, Saldo Real-time, Riwayat Transaksi| User
    System -->|Dokumen Rekapitulasi Keuangan Terformat| ExternalExport
```

### 3.2 DFD Level 1 (Alur Proses Bisnis Inti)

```mermaid
flowchart TD
    User["Pengguna"] --> P1["1.0 Autentikasi & Profil"]
    P1 <--> D1[("profiles & auth.users")]

    User --> P2["2.0 Manajemen Bisnis & Tim"]
    P2 <--> D2[("businesses & business_members")]

    User --> P3["3.0 Rekening Kas & Kategori"]
    P3 <--> D3[("cash_accounts & categories")]

    User --> P4["4.0 Pencatatan Transaksi Kas"]
    P4 <--> D4[("transactions")]
    P4 -->|Trigger Update Saldo| D3

    User --> P5["5.0 Pencatatan Utang & Piutang"]
    P5 <--> D5[("debts & receivables")]

    User --> P6["6.0 Pembayaran Cicilan / Pelunasan"]
    P6 <--> D6[("debt_payments")]
    P6 -->|Otomatis Catat Arus Kas| D4
    P6 -->|Update Status Pelunasan| D5

    User --> P7["7.0 Laporan & Dashboard"]
    D3 & D4 & D5 --> P7
    P7 --> Visual["Grafik Recharts & Ringkasan Metrik"]
    P7 --> Export["Dokumen PDF & Excel"]
```

---

## 4. Struktur Folder Frontend yang Modular & Bersih

Struktur direktori diorganisir menggunakan paradigma **Feature & Layer Separation** untuk memastikan kemudahan navigasi kode, isolasi komponen, dan skalabilitas jangka panjang:

```
d:/CashFlow UMKM/
├── docs/                                  # Dokumentasi teknis & arsitektur proyek
│   ├── 01-PRD.md
│   ├── 02-TECH-STACK.md
│   ├── 03-ARCHITECTURE.md
│   ├── 04-DATABASE.md
│   └── 05-UI-UX-DESIGN-SYSTEM.md
├── supabase/                              # Konfigurasi & skrip database Supabase
│   └── migrations/
│       └── 20260101000000_initial_schema.sql
├── public/                                # Aset statis publik
│   ├── favicon.ico
│   ├── pwa-192x192.png
│   ├── pwa-512x512.png
│   ├── apple-touch-icon.png
│   └── robots.txt
├── src/
│   ├── assets/                            # Logo, ilustrasi SVG lokal
│   ├── components/                        # Komponen visual reusable
│   │   ├── ui/                            # Atomic UI primitives
│   │   │   ├── Button.jsx
│   │   │   ├── Input.jsx
│   │   │   ├── Select.jsx
│   │   │   ├── Modal.jsx
│   │   │   ├── Badge.jsx
│   │   │   ├── Card.jsx
│   │   │   ├── Table.jsx
│   │   │   └── Toast.jsx
│   │   ├── layout/                        # Kerangka layout aplikasi
│   │   │   ├── AppLayout.jsx              # Shell utama (Sidebar desktop + Bottom nav mobile)
│   │   │   ├── Navbar.jsx                 # Top bar (Pilih bisnis, avatar, notifikasi)
│   │   │   ├── Sidebar.jsx                # Navigasi desktop minimalis
│   │   │   ├── MobileNav.jsx              # Tab bar navigasi mobile responsif
│   │   │   └── ProtectedRoute.jsx         # Guard autentikasi & wewenang role
│   │   └── forms/                         # Formulir transaksi & bisnis
│   │       ├── TransactionFormModal.jsx
│   │       ├── DebtFormModal.jsx
│   │       ├── CategoryFormModal.jsx
│   │       ├── AccountFormModal.jsx
│   │       └── InviteMemberModal.jsx
│   ├── pages/                             # Komponen tampilan halaman (Views)
│   │   ├── auth/
│   │   │   ├── LoginPage.jsx
│   │   │   ├── RegisterPage.jsx
│   │   │   └── ForgotPasswordPage.jsx
│   │   ├── onboarding/
│   │   │   └── BusinessSetupPage.jsx      # Setup awal nama bisnis & rekening
│   │   ├── dashboard/
│   │   │   └── DashboardPage.jsx          # Metrik ringkas & grafik arus kas
│   │   ├── transactions/
│   │   │   └── TransactionsPage.jsx       # Daftar mutasi, filter & aksi transaksi
│   │   ├── categories/
│   │   │   └── CategoriesPage.jsx         # Kelola kategori masuk/keluar
│   │   ├── accounts/
│   │   │   └── CashAccountsPage.jsx       # Kelola dompet kas & mutasi internal
│   │   ├── debts/
│   │   │   └── DebtsReceivablesPage.jsx   # Tab utang supplier & piutang pelanggan
│   │   ├── reports/
│   │   │   └── ReportsPage.jsx            # Laporan pembukuan & ekspor PDF/Excel
│   │   ├── team/
│   │   │   └── TeamManagementPage.jsx     # Kelola anggota, peran, & undangan
│   │   └── settings/
│   │       └── SettingsPage.jsx           # Profil pengguna & pengaturan profil bisnis
│   ├── contexts/                          # Global React Context Provider
│   │   ├── AuthContext.jsx                # Sesi login, user profile, logout
│   │   └── BusinessContext.jsx            # Bisnis aktif, role aktif, daftar bisnis user
│   ├── services/                          # Supabase API abstraction layer
│   │   ├── authService.js
│   │   ├── businessService.js
│   │   ├── transactionService.js
│   │   ├── accountService.js
│   │   ├── categoryService.js
│   │   ├── debtService.js
│   │   └── reportService.js
│   ├── lib/                               # Konfigurasi library eksternal
│   │   └── supabase.js                    # Inisialisasi Supabase client singleton
│   ├── utils/                             # Fungsi helper murni (Pure Utilities)
│   │   ├── formatCurrency.js              # Pemformat Rupiah (e.g., IDR 1.250.000)
│   │   ├── formatDate.js                  # Pemformat tanggal lokal Indonesia
│   │   ├── exportPdf.js                   # Generator PDF via jsPDF & autoTable
│   │   └── exportExcel.js                 # Generator Excel via SheetJS
│   ├── hooks/                             # Custom React Hooks
│   │   ├── useTransactions.js
│   │   ├── useDebts.js
│   │   └── usePwaInstall.js               # Handler prompt install PWA
│   ├── App.jsx                            # Definisi rute aplikasi
│   ├── index.css                          # Tailwind directives & global font style
│   └── main.jsx                           # Entry point React
├── .env.example                           # Contoh konfigurasi environment variables
├── index.html                             # File HTML dasar dengan meta tags PWA
├── package.json                           # Dependensi & script aplikasi
├── postcss.config.js                      # Konfigurasi PostCSS untuk Tailwind
├── tailwind.config.js                     # Konfigurasi tema, palet warna, tipografi
└── vite.config.js                         # Konfigurasi Vite & vite-plugin-pwa
```

---

## 5. Struktur Service Layer & Komunikasi React dengan Supabase

Komponen React dilarang melakukan kueri mentah langsung ke database. Seluruh interaksi data wajib melalui **Service Layer**.

### 5.1 Karakteristik Service Layer
1. **Abstraksi Bersih**: Komponen UI hanya memanggil method seperti `transactionService.createTransaction(payload)`.
2. **Penanganan Error Terpusat**: Seluruh error dari PostgREST diterjemahkan menjadi pesan berbahasa Indonesia yang mudah dimengerti pengguna awam.
3. **Injeksi `business_id` Otomatis**: Setiap kueri data keuangan secara eksplisit menyertakan `business_id` aktif untuk mempercepat *query planner* PostgreSQL (sekaligus diverifikasi ganda oleh RLS).

### 5.2 Contoh Pola Komunikasi Service
```javascript
// src/services/transactionService.js
import { supabase } from '../lib/supabase';

export const transactionService = {
  async getTransactions({ businessId, startDate, endDate, type, categoryId, limit = 50 }) {
    let query = supabase
      .from('transactions')
      .select(`
        *,
        categories (id, name, color, icon),
        cash_accounts (id, name)
      `)
      .eq('business_id', businessId)
      .order('transaction_date', { ascending: false })
      .limit(limit);

    if (startDate) query = query.gte('transaction_date', startDate);
    if (endDate) query = query.lte('transaction_date', endDate);
    if (type) query = query.eq('type', type);
    if (categoryId) query = query.eq('category_id', categoryId);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data;
  },

  async createTransaction(transactionPayload) {
    // Memanggil Supabase RPC untuk memastikan update saldo rekening berjalan atomik
    const { data, error } = await supabase.rpc('record_cash_transaction', {
      p_business_id: transactionPayload.business_id,
      p_account_id: transactionPayload.account_id,
      p_category_id: transactionPayload.category_id,
      p_type: transactionPayload.type,
      p_amount: transactionPayload.amount,
      p_transaction_date: transactionPayload.transaction_date,
      p_notes: transactionPayload.notes
    });

    if (error) throw new Error(error.message);
    return data;
  }
};
```

---

## 6. Strategi Keamanan Aplikasi (Defense in Depth)

1. **Prinsip Least Privilege**: Pengguna kasir (*Cashier*) hanya memiliki wewenang `INSERT` transaksi dan `SELECT` transaksi yang dibuat pada hari ini. Kasir tidak memiliki akses `UPDATE` saldo rekening secara manual.
2. **Kekebalan dari SQL Injection**: Supabase PostgREST memvalidasi seluruh input dan menggunakan *parameterized queries* bawaan PostgreSQL.
3. **Proteksi Cross-Site Scripting (XSS)**: React secara bawaan melakukan *auto-escaping* pada rendering string teks. Tidak menggunakan `dangerouslySetInnerHTML`.
4. **Isolasi Anon Key**: Frontend hanya memiliki akses ke public anon key. Anon key tidak memiliki wewenang administratif apapun tanpa melalui verifikasi token RLS.
5. **Enkripsi Transit & Istirahat**: Data saat transit dienkripsi dengan TLS 1.3; data tersimpan dienkripsi dengan standar AES-256 bawaan infrastruktur AWS/Supabase.

---

## 7. Strategi Deployment & CI/CD (Zero Cost Automated Pipeline)

```mermaid
flowchart LR
    Dev["Developer (Local Machine)"] -->|Git Commit & Push| GitHub["GitHub Repository (main branch)"]
    GitHub -->|Webhook Trigger| CFBuild["Cloudflare Pages CI/CD"]
    CFBuild -->|Run: npm run build| Artifact["Vite Static Output (/dist)"]
    Artifact -->|Instant Global Deploy| EdgeCDN["Cloudflare Global Edge CDN"]
    EdgeCDN -->|HTTPS Request| EndUser["Aplikasi Diakses Pelaku UMKM"]
```

1. **Otomatisasi Penuh**: Setiap kali kode di-merge ke branch `main`, Cloudflare Pages secara otomatis menjalankan `npm run build` dan mendistribusikan berkas produksi ke ratusan data center di seluruh dunia dalam waktu < 2 menit.
2. **Environment Variables Terisolasi**: Konfigurasi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` disuntikkan secara aman melalui dashboard pengaturan Cloudflare Pages Environment Variables, mencegah kebocoran konfigurasi pada repositori publik.
3. **Rollback 1-Klik**: Jika terjadi kesalahan fungsional pada rilis baru di lapangan, versi stabil sebelumnya dapat dikembalikan (*instant rollback*) dalam hitungan detik via dashboard Cloudflare Pages.
