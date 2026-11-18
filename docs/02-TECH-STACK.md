# DOKUMENTASI PEMILIHAN TEKNOLOGI (TECH STACK)
## CashFlow UMKM — Arsitektur Berkelanjutan Bebas Biaya (Rp0 Infrastructure)

---

| Dokumen ID | TECH-CFU-002 | Versi | 1.0.0 |
| :--- | :--- | :--- | :--- |
| **Status** | Approved | **Tanggal** | 18 November 2026 |
| **Fokus** | High Performance, Zero Cost, Scalability | **Referensi** | Dokumen PRD-CFU-001 |

---

## 1. Ringkasan Eksekutif Tech Stack

Arsitektur teknologi **CashFlow UMKM** dirancang dengan prinsip utama:
1. **Kecepatan & Responsivitas Maksimal**: Memanfaatkan arsitektur SPA modern berbasis Vite + React dengan caching agresif PWA.
2. **Keamanan Data Perbankan**: Menegakkan isolasi data antar-bisnis secara langsung di tingkat basis data dengan PostgreSQL Row Level Security (RLS).
3. **Nol Biaya Awal (Rp0 Budget)**: 100% menggunakan platform tier gratis (*generous free tier*) tanpa kartu kredit, tanpa ketergantungan VPS sewa, dan tanpa domain berbayar sebagai prasyarat wajib.

```
┌─────────────────────────────────────────────────────────────┐
│                       CLIENT LAYER                          │
│   React 18/19 + Vite 6 + Tailwind CSS + Lucide + Recharts   │
│             PWA Service Worker (Vite-PWA)                   │
└──────────────┬──────────────────────────────▲───────────────┘
               │ HTTPS / JSON                 │ Static Assets
               ▼                              │
┌──────────────────────────────┐ ┌────────────┴───────────────┐
│     BACKEND & DATABASE       │ │          HOSTING           │
│       Supabase Cloud         │ │      Cloudflare Pages      │
│  - Supabase Auth (JWT)       │ │  - Global Edge CDN         │
│  - PostgREST (Auto API)      │ │  - Unlimited Bandwidth     │
│  - PostgreSQL 15+ with RLS   │ │  - Automated Git CI/CD     │
└──────────────────────────────┘ └────────────────────────────┘
```

---

## 2. Rincian Pemilihan Komponen Teknologi

### 2.1 Frontend Stack

| Komponen | Pilihan Teknologi | Versi Target | Alasan & Justifikasi Teknis |
| :--- | :--- | :--- | :--- |
| **Core Framework** | **React.js** | `^18.3` / `^19.0` | Standar industri untuk UI interaktif, ekosistem sangat luas, reusability berbasis komponen, kemudahan state management via Context API & React Hooks. |
| **Build Tool & Bundler** | **Vite** | `^6.0` | Waktu cold-start server sangat instan (< 300ms) berkat ES modules native; proses bundling produksi super cepat dan optimasi pemecahan bundle (*code splitting*) otomatis. |
| **Bahasa Pemrograman** | **JavaScript (ES Modules)** | ES2022+ | Menjamin kemudahan pemeliharaan (*low barrier to entry*) untuk kolaborasi tim pengembang UMKM tanpa overhead kompilasi tipe yang rumit, namun tetap terstruktur dengan pola JSDoc & modular architecture. |
| **CSS Framework** | **Tailwind CSS** | `^3.4` | Desain antarmuka *utility-first* yang cepat, konsisten, ukuran CSS produksi sangat kecil (PurgeCSS bawaan hanya mengekstrak kelas yang terpakai), serta mendukung tema responsif kustom secara presisi. |
| **Routing** | **React Router DOM** | `^6.28` / `^7.x` | Manajemen navigasi Single Page Application (SPA) yang matang, mendukung route guarding (proteksi role auth & active business context), serta lazy loading halaman. |
| **Icon System** | **Lucide React** | `^0.460+` | Set ikon modern, bersih, konsisten, berukuran ringan, dan tree-shakeable (hanya membundel ikon yang diimpor). |
| **Data Visualization** | **Recharts** | `^2.13+` | Library grafik berbasis SVG dan React yang sangat fleksibel, responsif, elegan, dan ringan untuk visualisasi arus kas bulanan dan donat kategori. |
| **Format & Manipulasi Waktu**| **date-fns** | `^4.1+` | Alternatif modern dan ringan pengganti Moment.js. Sangat hemat memori dan mendukung lokalisasi tanggal Indonesia (`id`). |
| **Generasi Dokumen Laporan**| **jspdf + jspdf-autotable & xlsx** | Modern npm | Pembuatan file PDF berstandar cetak dan file spreadsheet Excel (.xlsx/.csv) dilakukan langsung di sisi client (*client-side generation*) tanpa beban komputasi server. |

---

### 2.2 Progressive Web App (PWA) Stack

| Komponen | Pilihan Teknologi | Alasan & Justifikasi Teknis |
| :--- | :--- | :--- |
| **PWA Engine** | **vite-plugin-pwa** | Integrasi tanpa hambatan ke Vite, pembuatan otomatis Service Worker via Google Workbox, dan injeksi Web App Manifest. |
| **Manifest Spec** | `manifest.webmanifest` | Menentukan identitas aplikasi: `name: "CashFlow UMKM"`, `short_name: "CashFlow"`, `display: "standalone"`, `theme_color: "#059669"`, `background_color: "#F8FAFC"`, serta ikon maskable resolusi 192px dan 512px. |
| **Caching Strategy** | **Workbox Cache-First & Stale-While-Revalidate** | Aset statis (HTML, JS, CSS, Font, Logo) dicache di browser storage. Saat pengguna membuka aplikasi, antarmuka muncul seketika tanpa jeda putih (*white screen*). |
| **Installability** | Native `beforeinstallprompt` Handler | Memberikan banner atau tombol "Pasang Aplikasi" di navigasi untuk memudahkan pemilik UMKM memasang ke Home Screen HP layaknya aplikasi Android/iOS. |

---

### 2.3 Backend & Database Stack

| Komponen | Pilihan Teknologi | Alasan & Justifikasi Teknis |
| :--- | :--- | :--- |
| **Platform Backend** | **Supabase Cloud** | Solusi Backend-as-a-Service (BaaS) berbasis open source terkemuka yang menyediakan infrastruktur lengkap (Auth, Database, REST API, Storage) tanpa perlu mengelola server manual (*serverless*). |
| **Database Engine** | **PostgreSQL 15+** | Database relasional paling tangguh di dunia, mendukung integritas data ACID mutlak, tipe data numerik presisi tinggi (`NUMERIC`), indeks performa tinggi, dan fungsi trigger/stored procedure. |
| **API Architecture** | **PostgREST (Supabase REST API)** | Secara otomatis menyediakan RESTful API berbasis skema database PostgreSQL. Sangat cepat, hemat sumber daya, dan langsung mematuhi aturan otorisasi database. |
| **Autentikasi** | **Supabase Auth** | Menyediakan manajemen pengguna terverifikasi, hashing kata sandi aman (bcrypt), penanganan sesi JWT (*JSON Web Tokens*), serta *refresh token rotation* otomatis. |
| **Security Layer** | **PostgreSQL Row Level Security (RLS)** | Keamanan tingkat baris data. Setiap kueri `SELECT`, `INSERT`, `UPDATE`, `DELETE` secara otomatis difilter oleh PostgreSQL berdasarkan `auth.uid()` dan `business_id`. Data bisnis A tidak akan pernah bocor ke bisnis B. |

---

### 2.4 Hosting & Infrastruktur Deployment

| Komponen | Pilihan Layanan | Alasan & Justifikasi Teknis |
| :--- | :--- | :--- |
| **Source Code Repository**| **GitHub** | Version control kolaboratif berstandar dunia, gratis untuk repository private/public, terintegrasi otomatis dengan pipeline CI/CD. |
| **Frontend Static Hosting**| **Cloudflare Pages** | Layanan hosting global edge terkemuka di dunia. Menyediakan bandwidth gratis tanpa batas, sertifikat SSL/TLS otomatis gratis, kecepatan DNS tercepat di Indonesia/dunia, dan 500 deployment per bulan. |
| **Database Hosting** | **Supabase Cloud Free Tier** | Menampung hingga 500 MB data (cukup untuk ratusan ribu transaksi UMKM), backup otomatis, dan latensi rendah ke kawasan Asia Tenggara (Region: Singapore `ap-southeast-1`). |

---

## 3. Analisis Biaya & Skema Free Tier (Rp0 Budget Guarantee)

CashFlow UMKM dirancang dengan kepatuhan mutlak terhadap arsitektur tanpa biaya sewa:

| Layanan | Batasan Paket Gratis (*Free Tier Quota*) | Estimasi Konsumsi CashFlow UMKM | Status Biaya |
| :--- | :--- | :--- | :---: |
| **Cloudflare Pages** | - Bandwidth tidak terbatas (*Unlimited*)<br>- 500 build per bulan<br>- 100 domain kustom + subdomain `pages.dev` gratis | ~30-50 build/bulan, bandwidth ~5-10 GB | **Rp 0 / Bulan** |
| **Supabase Free Tier** | - Database storage 500 MB<br>- 50.000 Monthly Active Users (MAU)<br>- 500 MB File Storage<br>- Unlimited API Requests (Fair Use) | ~10 MB untuk 50.000 transaksi awal UMKM | **Rp 0 / Bulan** |
| **GitHub** | - Repositori publik/privat gratis<br>- 2.000 menit GitHub Actions per bulan | Digunakan untuk push code & trigger Cloudflare | **Rp 0 / Bulan** |
| **Domain** | Menggunakan subdomain Cloudflare Pages (`*.pages.dev`) yang sudah bersertifikat SSL/HTTPS gratis | Cukup untuk operasional PWA UMKM | **Rp 0 / Bulan** |

---

## 4. Kelebihan, Keterbatasan, dan Strategi Mitigasi

### 4.1 Cloudflare Pages
- **Kelebihan**: Sangat cepat (jaringan anycast global di ratusan kota termasuk Jakarta), deployment instan setiap kali `git push`, rollback 1-klik jika terjadi galat.
- **Keterbatasan**: Tidak memiliki server runtime Node.js jangka panjang (hanya static hosting + edge functions).
- **Mitigasi**: Seluruh komputasi logika data didelegasikan ke Supabase dan ekspor dokumen ditangani di client browser.

### 4.2 Supabase Free Tier
- **Kelebihan**: Menyediakan PostgreSQL penuh dengan RLS, dashboard administrasi GUI intuitif, dan API instan tanpa perlu coding Express/NestJS backend manual.
- **Keterbatasan**: Proyek free tier akan masuk ke mode *pause* (tidur) jika tidak ada aktivitas kueri selama 7 hari berturut-turut.
- **Mitigasi**: 
  1. Operasional harian UMKM aktif menjaga database tetap aktif.
  2. Implementasi skrip healthcheck/ping otomatis terjadwal (menggunakan GitHub Actions terjadwal setiap 5 hari sekali) jika bisnis sedang libur panjang.

### 4.3 Client-Side Export (PDF & Excel)
- **Kelebihan**: Nol biaya server komputasi, tidak memerlukan server headless Chrome (Puppeteer) yang rakus memori RAM.
- **Keterbatasan**: Kecepatan generasi tergantung pada spesifikasi ponsel pengguna jika mengekspor jutaan baris data sekaligus.
- **Mitigasi**: Membatasi rentang filter ekspor maksimal 1 tahun atau 5.000 transaksi per file ekspor, serta menampilkan indikator loading progress yang informatif.

---

## 5. Alternatif Teknologi Gratis yang Dipertimbangkan

| Kategori | Opsi Terpilih | Alternatif yang Dievaluasi | Alasan Tidak Memilih Alternatif |
| :--- | :--- | :--- | :--- |
| **Frontend Hosting** | **Cloudflare Pages** | Vercel / Netlify | Vercel membatasi batas bandwidth komersial pada tier Hobby dan sering mengenakan biaya tak terduga (*overage billing*) jika trafik melonjak. Cloudflare Pages menawarkan *unlimited bandwidth*. |
| **Backend & DB** | **Supabase** | Firebase Firestore | Firestore adalah database NoSQL Document-based. Arus kas membutuhkan integritas relasional, agregasi matematika (`SUM`, `AVG`), dan transaksi ACID yang kaku, yang sangat rumit dan mahal diatur di NoSQL. |
| **Database Engine** | **PostgreSQL (Supabase)** | MySQL / SQLite | PostgreSQL memiliki dukungan **Row Level Security (RLS)** bawaan paling canggih, memungkinkan penegakan otorisasi multi-tenant tanpa middleware server tambahan. |
| **Styling** | **Tailwind CSS** | Bootstrap / Ant Design | Bootstrap dan Ant Design menghasilkan ukuran bundle yang besar dan memiliki gaya visual korporat yang kaku. Tailwind CSS memberikan kebebasan penuh membuat antarmuka modern, elegan, dan ringan. |

---

## 6. Protokol Kunci Keamanan (*Security Key Protocol*)

Sesuai instruksi dan prinsip keamanan aplikasi modern:
- `VITE_SUPABASE_URL`: Disimpan di `.env` frontend (Aman/Publik).
- `VITE_SUPABASE_ANON_KEY`: Disimpan di `.env` frontend (Aman/Publik, terikat aturan PostgreSQL RLS).
- `SUPABASE_SERVICE_ROLE_KEY`: **DILARANG KERAS** disimpan di frontend, git commit, atau variabel lingkungan client. Kunci ini hanya digunakan untuk administrasi backend tertutup di lingkungan terisolasi.
