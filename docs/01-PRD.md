# PRODUCT REQUIREMENTS DOCUMENT (PRD)
## CashFlow UMKM — Aplikasi Pengelolaan Arus Kas Berbasis Progressive Web App (PWA)

---

| Dokumen ID | PRD-CFU-001 | Versi | 1.0.0 |
| :--- | :--- | :--- | :--- |
| **Status** | Approved for Architecture Planning | **Tanggal** | 18 November 2026 |
| **Penyusun** | Lead System Analyst & Software Architect | **Referensi Utama** | Proposal Proyek Universitas Nurul Jadid (2026) |

---

## 1. Deskripsi Produk

**CashFlow UMKM** adalah aplikasi pengelolaan arus kas (*cash flow management*) modern berbasis *Progressive Web App* (PWA) yang dirancang khusus untuk memfasilitasi Usaha Mikro, Kecil, dan Menengah (UMKM) dalam mencatat, mengontrol, dan menganalisis kesehatan keuangan bisnisnya secara *real-time*.

Aplikasi ini mengadopsi model *multi-tenant* terisolasi per entitas bisnis (*business-centric architecture*), memungkinkan pemilik usaha (*Owner*) mengelola satu atau beberapa usaha bersama tim operasionalnya (*Admin*, *Cashier*, *Staff*) dengan kontrol hak akses (*Role-Based Access Control* / RBAC) yang ketat. 

Dengan memanfaatkan teknologi PWA, CashFlow UMKM memberikan pengalaman aplikasi *mobile* native (*Add to Home Screen*, pemuatan instan berbasis *service worker cache*, UI responsif dan hemat sumber daya) tanpa beban instalasi dari App Store/Play Store serta mengeliminasi biaya infrastruktur awal (*Rp0 cloud free tier architecture*).

---

## 2. Latar Belakang Masalah

Berdasarkan studi empiris dan proposal proyek pada sektor UMKM:
1. **Tingginya Angka Kegagalan Bisnis Akibat Tata Kelola Kas Buruk**: Mayoritas bisnis rintisan mikro gulung tikar bukan karena defisit omset/penjualan, melainkan karena ketiadaan pemisahan antara uang pribadi dan operasional, ketiadaan pencatatan kas harian, serta penumpukan piutang macet yang tidak terkontrol.
2. **Keterbatasan Pembukuan Manual (Buku Tulis)**: 
   - Risiko fisik: buku basah, hilang, robek, atau terbakar.
   - Risiko akurasi: *human error* dalam perhitungan akumulasi kas.
   - Ketiadaan akses jarak jauh: pemilik tidak bisa memantau kas toko saat berada di luar lokasi.
3. **Resistensi Terhadap Aplikasi Akuntansi Konvensional / Native Mobile**:
   - Ukuran aplikasi native (.apk) besar dan membebani memori internal (RAM/ROM) ponsel berspesifikasi pemula (*entry-level smartphones*).
   - Antarmuka (*UI*) aplikasi akuntansi korporat terlalu rumit, penuh istilah teknis akuntansi yang mengintimidasi pelaku usaha mikro.
   - Banyak aplikasi gratis dipenuhi iklan pop-up yang mengganggu operasional kasir atau mengunci fitur krusial di balik skema langganan mahal (*paywall*).

---

## 3. Tujuan Aplikasi

1. **Digitalisasi Arus Kas Cepat & Presisi**: Menyediakan antarmuka pencatatan kas masuk (*cash in*) dan kas keluar (*cash out*) dalam kurang dari 5 detik per transaksi.
2. **Visibilitas Likuiditas & Piutang Real-time**: Memberikan dashboard visual performa arus kas harian dan bulanan serta pelacakan utang-piutang jatuh tempo.
3. **Aksesibilitas Tanpa Beban Perangkat (PWA)**: Memungkinkan aplikasi diinstal langsung ke *Home Screen* smartphone tanpa unduh file besar dari Play Store dan memuat cepat dengan *caching asset*.
4. **Kolaborasi Tim Aman & Terisolasi**: Menerapkan hierarki izin peran operasional (*Owner*, *Admin*, *Cashier*, *Staff*) yang menjaga kerahasiaan data laba/rugi dan aset sensitif antarpengguna maupun antarbisnis.
5. **Nol Biaya Operasional Awal**: Berjalan sepenuhnya di atas arsitektur *Free Tier* (Cloudflare Pages, Supabase PostgreSQL, GitHub) dengan standar keamanan perbankan (*Row Level Security*).

---

## 4. Target Pengguna & Segmen Pasar

1. **Pedagang Ritel & Toko Kelontong**: Membutuhkan pencatatan omzet harian cepat, pemantauan stok uang di laci kasir, dan pencatatan utang belanjaan pelanggan.
2. **Usaha Kuliner (F&B / Kafe / Warung)**: Membutuhkan pencatatan modal belanja bahan baku pagi hari, operasional harian, dan setoran kasir pergantian *shift*.
3. **Jasa & Kreatif (Bengkel, Salon, Laundry, Freelance)**: Membutuhkan pencatatan uang muka (*down payment*), pelunasan jasa, dan pembayaran operasional/gaji karyawan.
4. **Distributor Kecil & Reseller**: Membutuhkan pelacakan ketat atas utang ke *supplier* dan piutang tagihan pelanggan tempo.

---

## 5. User Persona

### Persona 1: Pak Hendra (Owner — Toko Grosir Sembako Berkah)
- **Usia**: 46 tahun.
- **Karakteristik**: Mengoperasikan bisnis bersama istri dan 2 karyawan. Tidak menyukai aplikasi rumit; ponsel sering kehabisan memori.
- **Goals**: Ingin melihat total kas bersih hari ini tanpa harus menghitung nota fisik satu per satu; ingin tahu total piutang pelanggan yang belum dibayar.
- **Pain Points**: Nota kertas sering hilang; karyawan sering salah catat; takut data keuangan toko dilihat pihak yang tidak berhak.

### Persona 2: Rina (Cashier / Kasir — Kedai Kopi Karsa)
- **Usia**: 22 tahun.
- **Karakteristik**: Mahasiswi merangkap kasir paruh waktu; bekerja dengan smartphone entry-level Android.
- **Goals**: Ingin mencatat pesanan pelanggan dan kas masuk dalam hitungan detik tanpa sistem loading lama; ingin menghitung rekonsiliasi kas saat tutup shift.
- **Pain Points**: Antrean kasir panjang jika input formulir berbelit-belit; tidak boleh melihat saldo rekening tabungan utama milik *owner*.

### Persona 3: Doni (Admin Operasional — Konveksi Baju Mandiri)
- **Usia**: 30 tahun.
- **Karakteristik**: Terbiasa menggunakan laptop dan smartphone; bertugas membeli bahan baku, menginput nota pembelian, dan membuat laporan mingguan untuk pemilik.
- **Goals**: Ekspor laporan keuangan ke format PDF untuk rapat mingguan atau Excel untuk arsip; mengelola kategori pengeluaran bahan dan operasional.
- **Pain Points**: Rekap manual di spreadsheet memakan waktu berjam-jam setiap akhir pekan.

---

## 6. User Stories

| ID | Sebagai (*As a*) | Saya ingin (*I want to*) | Sehingga (*So that*) |
| :--- | :--- | :--- | :--- |
| **US-01** | Pengguna Baru | Mendaftar dan membuat entitas bisnis baru | Saya dapat mulai mencatat pembukuan keuangan bisnis saya secara terpisah. |
| **US-02** | Owner Bisnis | Mengundang anggota tim dengan role tertentu (Admin, Cashier, Staff) | Tim saya dapat membantu pencatatan sesuai wewenang tugasnya. |
| **US-03** | Cashier / Kasir | Mencatat transaksi pemasukan dan pengeluaran secara kilat | Antrean pelanggan tidak terganggu dan kas tercatat *real-time*. |
| **US-04** | Owner / Admin | Mengkategorisasikan transaksi ke dalam pos anggaran kustom | Arus kas dapat dianalisis berdasarkan pos biaya dan sumber pendapatan. |
| **US-05** | Owner / Admin | Mencatat utang usaha ke supplier dan piutang pelanggan beserta tanggal jatuh tempo | Bisnis tidak terkena denda penalti dan kas tidak tersendat karena piutang lupa ditagih. |
| **US-06** | Cashier / Admin | Mencatat cicilan atau pelunasan utang/piutang secara parsial | Saldo sisa utang/piutang dan riwayat mutasi kas otomatis terupdate. |
| **US-07** | Owner | Memantau ringkasan saldo, grafik arus kas bulanan, dan perbandingan kas masuk/keluar di dashboard | Saya memiliki visibilitas penuh atas kesehatan likuiditas bisnis kapan saja. |
| **US-08** | Admin / Owner | Mengekspor rekap transaksi ke file PDF yang rapi atau file Excel (XLSX/CSV) | Saya dapat mencetak dokumen fisik untuk arsip atau analisis akuntansi lebih lanjut. |
| **US-09** | Seluruh Pengguna | Memasang aplikasi di layar utama (*Add to Home Screen*) | Aplikasi dapat diakses 1-klik tanpa membuka browser dan URL secara berulang. |
| **US-10** | Owner | Memeriksa log aktivitas (*audit log*) | Saya dapat mengaudit siapa yang menambah, mengubah, atau menghapus transaksi sensitif. |

---

## 7. Functional Requirements (Kebutuhan Fungsional)

### 7.1 Modul Autentikasi & Akun Pengguna (FR-AUTH)
- **FR-AUTH-01**: Pendaftaran pengguna baru menggunakan email dan password yang aman.
- **FR-AUTH-02**: Login, logout, dan manajemen sesi berbasis token JWT (*JSON Web Token*) yang aman via Supabase Auth.
- **FR-AUTH-03**: Manajemen profil dasar: nama lengkap, nomor telepon (WhatsApp), foto profil/avatar, dan ubah kata sandi.
- **FR-AUTH-04**: *Password reset* via pengiriman tautan ke email terdaftar.

### 7.2 Modul Manajemen Bisnis & Multi-Tenancy (FR-BIZ)
- **FR-BIZ-01**: Satu pengguna dapat memiliki atau menjadi anggota di lebih dari satu bisnis (*Multi-business switching*).
- **FR-BIZ-02**: Formulir pengaturan bisnis: nama bisnis, jenis usaha/sektor, mata uang dasar (default: IDR - Rupiah), nomor kontak bisnis, dan alamat.
- **FR-BIZ-03**: Seluruh data transaksi, kategori, kas, utang, dan log wajib terisolasi ketat berdasarkan atribut `business_id`.
- **FR-BIZ-04**: Pengalihan konteks bisnis (*active business context*) dilakukan secara instan tanpa perlu re-login.

### 7.3 Modul Manajemen Tim & Hak Akses (FR-TEAM)
- **FR-TEAM-01**: Sistem Role-Based Access Control (RBAC) dengan 4 tingkatan:
  - **Owner**: Kontrol mutlak (hapus bisnis, ubah langganan/pengaturan, kelola anggota & peran, akses semua laporan dan transaksi).
  - **Admin**: Operasional penuh (kelola transaksi, kategori, rekening kas, utang-piutang, ekspor laporan, undang kasir/staff). Tidak dapat menghapus bisnis atau mencopot Owner.
  - **Cashier**: Pencatatan harian (catat kas masuk/keluar, catat pelunasan utang/piutang, lihat daftar transaksi hari berjalan). Tidak dapat melihat laporan keuangan global, tidak dapat mengubah pengaturan bisnis.
  - **Staff**: Akses pencatatan terbatas sesuai izin yang didelegasikan atau akses *read-only* operasional tertentu.
- **FR-TEAM-02**: Sistem undangan tim via email dengan token verifikasi kedaluwarsa (7 hari).
- **FR-TEAM-03**: Owner dan Admin dapat mencabut akses (*revoke*) anggota tim kapan saja.

### 7.4 Modul Rekening Kas & Dompet (FR-ACC)
- **FR-ACC-01**: Pengelolaan multi-rekening kas (contoh: *Kas Kasir / Tunai di Tangan*, *BCA Operasional*, *QRIS Merchant*, *Bank Mandiri*).
- **FR-ACC-02**: Pelacakan saldo berjalan (*running balance*) otomatis untuk setiap akun kas.
- **FR-ACC-03**: Fitur transfer internal antarakun kas (contoh: Setoran kasir tunai ke rekening bank operasional).

### 7.5 Modul Kategori Transaksi (FR-CAT)
- **FR-CAT-01**: Manajemen kategori terpisah untuk Kas Masuk (*Income*) dan Kas Keluar (*Expense*).
- **FR-CAT-02**: Kategori default otomatis saat inisialisasi bisnis (Pemasukan: Penjualan Produk, Pendapatan Jasa, Piutang Diterima, Modal; Pengeluaran: Bahan Baku, Operasional Toko, Gaji Karyawan, Listrik/Air/Internet, Sewa Tempat, Pajak).
- **FR-CAT-03**: Kustomisasi warna (*color badge*) dan ikon representatif untuk setiap kategori.
- **FR-CAT-04**: Kategori yang sudah memiliki relasi transaksi tidak boleh dihapus secara *hard delete* (harus *soft delete* / dinonaktifkan agar rekam jejak historis tetap valid).

### 7.6 Modul Pencatatan Transaksi Kas Masuk & Keluar (FR-TX)
- **FR-TX-01**: Input kilat transaksi dengan field: Tipe (Masuk/Keluar), Nilai Nominal (Rp), Tanggal & Waktu, Rekening Kas, Kategori, Catatan/Deskripsi, dan Lampiran Nota (opsional via URL/storage).
- **FR-TX-02**: Validasi input ketat (nominal harus bilangan positif, rekening kas dan kategori wajib dipilih).
- **FR-TX-03**: Daftar transaksi dengan paginasi, pencarian teks bebas (catatan/nama), dan filter mutakhir (rentang tanggal, tipe transaksi, akun kas, dan kategori).
- **FR-TX-04**: Hak edit dan hapus transaksi dilindungi wewenang (Owner & Admin bebas; Cashier hanya dapat mengedit transaksi buatannya sendiri dalam batas waktu 24 jam).

### 7.7 Modul Pencatatan Utang & Piutang (FR-DEBT)
- **FR-DEBT-01**: Pencatatan Utang (*Accounts Payable* — kewajiban kita ke pihak ketiga) dan Piutang (*Accounts Receivable* — hak tagih kita ke pihak ketiga).
- **FR-DEBT-02**: Atribut utang/piutang: Nama Kontak/Entitas, Nilai Pokok, Tanggal Pinjam, Tanggal Jatuh Tempo (*Due Date*), Status (*Belum Lunas / Parsial / Lunas*), dan Catatan.
- **FR-DEBT-03**: Riwayat pembayaran/cicilan bertahap (*debt_payments*): setiap pembayaran mencatat tanggal bayar, nominal, rekening kas sumber/tujuan, dan otomatis membuat jurnal transaksi kas terkait.
- **FR-DEBT-04**: Indikator visual status jatuh tempo (*Warning: Mendekati Tempo*, *Danger: Lewat Tempo / Overdue*).

### 7.8 Modul Dashboard & Analisis Visual (FR-DASH)
- **FR-DASH-01**: Kartu metrik ringkas: Total Saldo Kas Tersedia, Total Kas Masuk Periode Terpilih, Total Kas Keluar Periode Terpilih, Arus Kas Bersih (*Net Cash Flow = Masuk - Keluar*).
- **FR-DASH-02**: Kartu peringatan utang & piutang aktif yang membutuhkan tindak lanjut segera.
- **FR-DASH-03**: Grafik tren arus kas harian dan bulanan menggunakan *Recharts* (area/bar chart interaktif dengan tooltip nominal Rupiah).
- **FR-DASH-04**: Grafik komposisi pengeluaran terbesar berdasarkan kategori (*Donut/Pie chart*).
- **FR-DASH-05**: Filter periode waktu cepat: *Hari Ini*, *7 Hari Terakhir*, *Bulan Ini*, *Bulan Lalu*, dan *Kustom Rentang Tanggal*.

### 7.9 Modul Laporan & Ekspor Dokumen (FR-REP)
- **FR-REP-01**: Laporan Arus Kas Ringkas dan Terperinci sesuai standar akuntansi UMKM sederhana.
- **FR-REP-02**: Ekspor ke format **PDF**: tata letak bersih berstandar dokumen resmi, kop nama bisnis UMKM, tabel mutasi terstruktur, dan tanda tangan digital/kolom pengesahan.
- **FR-REP-03**: Ekspor ke format **Excel (XLSX / CSV)**: data mentah terformat rapi untuk keperluan rekonsiliasi akuntan eksternal.

### 7.10 Modul Progressive Web App (FR-PWA)
- **FR-PWA-01**: Konfigurasi file `manifest.webmanifest` lengkap (nama aplikasi, nama pendek "CashFlow", warna tema `#059669`, background `#F8FAFC`, icon maskable 192x192 & 512x512).
- **FR-PWA-02**: Service Worker otomatis via `vite-plugin-pwa` dengan strategi caching aset statis (*Cache-First* untuk CSS, JS, Fonts, dan SVG Icons) agar aplikasi instan dimuat dalam hitungan milidetik (*sub-second load*).
- **FR-PWA-03**: Komponen UI *Install Prompt Banner* yang ramah pengguna saat aplikasi diakses lewat mobile browser (Chrome/Edge/Safari).
- **FR-PWA-04**: Deteksi status koneksi internet (*online/offline indicator*) yang memberi peringatan informatif saat internet terputus.

### 7.11 Modul Audit Log / Riwayat Aktivitas (FR-LOG)
- **FR-LOG-01**: Pencatatan otomatis setiap aksi krusial: pembuatan transaksi bernilai besar, penghapusan transaksi, perubahan status utang/piutang, penambahan/penghapusan anggota tim.
- **FR-LOG-02**: Informasi log mencakup: Timestamp, User ID, Aktor Nama, Jenis Aksi (CREATE/UPDATE/DELETE), Entitas Target, dan Snapshot Nilai.

---

## 8. Non-Functional Requirements (Kebutuhan Non-Fungsional)

### 8.1 Keamanan (Security)
- **NFR-SEC-01**: Seluruh komunikasi data wajib menggunakan protokol terenkripsi HTTPS / TLS 1.3.
- **NFR-SEC-02**: Isolasi data bisnis 100% ditegakkan di level database engine menggunakan **PostgreSQL Row Level Security (RLS)**. Kueri dari frontend tanpa otorisasi `business_id` yang sah akan langsung ditolak oleh PostgreSQL.
- **NFR-SEC-03**: Supabase `anon_key` (kunci publik) hanya boleh digunakan di frontend dengan pengawalan ketat kebijakan RLS. `service_role_key` **dilarang keras** dimasukkan ke kode client-side.
- **NFR-SEC-04**: Validasi input ganda (*client-side validation* untuk UX responsif, *database constraint validation* untuk integritas data).
- **NFR-SEC-05**: Sanitasi input teks bebas untuk mencegah serangan Cross-Site Scripting (XSS) dan SQL Injection.

### 8.2 Performa & Kecepatan (Performance)
- **NFR-PERF-01**: Waktu muat awal (*First Contentful Paint* / FCP) di jaringan 4G standar $\le 1.5$ detik.
- **NFR-PERF-02**: Waktu respon navigasi antarhalaman setelah aset tercache $\le 200$ ms.
- **NFR-PERF-03**: Ukuran berkas bundel JavaScript awal (*gzipped initial bundle*) $\le 200$ KB dengan teknik *code-splitting / lazy loading*.
- **NFR-PERF-04**: Database query terindeks secara optimal pada kolom `business_id`, `created_at`, `transaction_date`, dan `account_id`.

### 8.3 Keandalan & Integritas Data (Reliability)
- **NFR-REL-01**: Semua operasi yang mengubah lebih dari satu tabel (contoh: pelunasan utang yang memotong kas dan mengupdate saldo sisa utang) harus dibungkus dalam **PostgreSQL Stored Function / Database Transaction** untuk mencegah data *inconsistent / race conditions*.
- **NFR-REL-02**: Kalkulasi numerik keuangan menggunakan tipe data `NUMERIC(15, 2)` pada PostgreSQL untuk menghindari galat pembulatan *floating-point arithmetic*.

### 8.4 Kegunaan & Aksesibilitas (Usability & Accessibility)
- **NFR-USE-01**: Antarmuka *Mobile-First* yang nyaman dioperasikan satu tangan (*thumb-zone friendly*), terutama tombol aksi utama (+ Catat Transaksi).
- **NFR-USE-02**: Kontras warna teks memenuhi standar WCAG 2.1 Level AA (minimal 4.5:1 terhadap background).
- **NFR-USE-03**: Format angka uang Rupiah otomatis terformat rapi (contoh: `Rp 1.500.000`) saat pengguna mengetik nominal.

### 8.5 Efisiensi Biaya (Cost & Scalability)
- **NFR-COST-01**: 100% dapat dioperasikan pada batas kuota gratis (*Free Tier*):
  - Cloudflare Pages: Bebas bandwidth, 500 build/bulan.
  - Supabase Free Tier: 500 MB database storage, 50,000 monthly active users (MAU), 500 MB file storage.
  - GitHub: Repository & Git version control gratis.

---

## 9. Matriks Hak Akses Pengguna (Role-Based Access Control)

| Modul / Tindakan | Owner | Admin | Cashier | Staff |
| :--- | :---: | :---: | :---: | :---: |
| **Kelola Profil Pribadi** | Ya | Ya | Ya | Ya |
| **Ubah Informasi Bisnis** | Ya | Tidak | Tidak | Tidak |
| **Hapus Entitas Bisnis** | Ya | Tidak | Tidak | Tidak |
| **Undang & Kelola Anggota Tim** | Ya | Ya (Kasir/Staff) | Tidak | Tidak |
| **Ubah Peran Anggota Tim** | Ya | Tidak | Tidak | Tidak |
| **Kelola Rekening Kas (Akun)** | Ya | Ya | Hanya Lihat Terbatas | Hanya Lihat Terbatas |
| **Kelola Kategori Transaksi** | Ya | Ya | Hanya Lihat | Hanya Lihat |
| **Input Transaksi Kas Masuk/Keluar** | Ya | Ya | Ya | Sesuai Izin |
| **Edit/Hapus Transaksi Sendiri (< 24 Jam)** | Ya | Ya | Ya | Tidak |
| **Edit/Hapus Transaksi Orang Lain** | Ya | Ya | Tidak | Tidak |
| **Lihat Dashboard Keuangan Global** | Ya | Ya | Ringkasan Hari Ini | Ringkasan Hari Ini |
| **Kelola Utang & Piutang** | Ya | Ya | Catat Pembayaran | Tidak |
| **Ekspor Laporan (PDF / Excel)** | Ya | Ya | Tidak | Tidak |
| **Lihat Audit Log Aktivitas** | Ya | Ya | Tidak | Tidak |

---

## 10. User Flow Utama

### 10.1 Alur Registrasi, Pembuatan Bisnis, dan Onboarding
```
[User Masuk Landing Page]
         │
         ▼
[Daftar / Registrasi Akun (Email & Password)]
         │
         ▼
[Verifikasi Email & Login Otomatis]
         │
         ▼
[Cek Apakah User Sudah Memiliki Bisnis?]
    ├─── (Sudah) ───► [Muat Konteks Bisnis Terakhir] ───► [Masuk Dashboard]
    └─── (Belum) ───► [Layar Onboarding: Nama Bisnis, Bidang, Rekening Kas Awal]
                             │
                             ▼
                      [Inisialisasi Kategori Default]
                             │
                             ▼
                      [Masuk Dashboard Bisnis Baru]
```

### 10.2 Alur Pencatatan Transaksi Cepat
```
[Dashboard / Halaman Transaksi]
         │
         ▼
[Klik Tombol Cepat: "+ Kas Masuk" atau "- Kas Keluar"]
         │
         ▼
[Form Modal / Sheet Terbuka]
   - Masukkan Nominal (Format IDR otomatis)
   - Pilih Kategori (Iconik & berwarna)
   - Pilih Rekening Kas (Tunai, Bank, e-Wallet)
   - Catatan singkat & Tanggal (Default: Sekarang)
         │
         ▼
[Klik "Simpan Transaksi"]
         │
         ▼
[Validasi Client ➔ Supabase RPC/REST API dengan RLS]
         │
         ├─── (Gagal) ───► [Tampilkan Pesan Error Spesifik]
         └─── (Sukses) ──► [Update Saldo Akun Kas Otomatis]
                              │
                              ▼
                       [Refresh State Transaksi & Tampilkan Notifikasi Toast Sukses]
```

### 10.3 Alur Pengelolaan Utang / Piutang & Pelunasan
```
[Halaman Utang & Piutang]
         │
         ▼
[Pilih Tab "Utang Usaha" atau "Piutang Pelanggan"]
         │
         ├───► Tambah Data Baru (Nama Pihak, Nominal, Jatuh Tempo)
         │
         └───► Pilih Item Tertentu ➔ Klik "Catat Pembayaran"
                     │
                     ▼
             [Input Jumlah Bayar & Rekening Kas Terkait]
                     │
                     ▼
             [Kalkulasi Sisa Tagihan di Database via Function]
                     │
                     ├── Total Bayar >= Sisa ➔ Status = 'Lunas'
                     └── Total Bayar < Sisa  ➔ Status = 'Sebagian'
                             │
                             ▼
                     [Otomatis Menciptakan Transaksi Kas Masuk/Keluar]
```

---

## 11. Batasan MVP (Minimum Viable Product) vs Fitur Masa Depan

### 11.1 Cakupan MVP (Fase Saat Ini)
- Otentikasi Email & Password via Supabase Auth.
- Multi-tenancy berbasis relasi `business_id` dengan RLS PostgreSQL.
- Manajemen 4 peran (*Owner*, *Admin*, *Cashier*, *Staff*).
- Manajemen akun rekening kas (*multi-account*).
- Manajemen kategori pemasukan dan pengeluaran.
- Pencatatan transaksi kas masuk dan keluar.
- Pencatatan utang dan piutang beserta riwayat cicilan pelunasan.
- Dashboard metrik arus kas, ringkasan saldo, dan grafik tren harian/bulanan (*Recharts*).
- Ekspor laporan pembukuan ke PDF dan Excel (CSV/XLSX).
- PWA manifest, service worker asset caching, dan Add to Home screen.
- Audit log aktivitas mendasar.

### 11.2 Batasan di Luar MVP (Post-MVP Roadmap)
- *Full Offline-First Sync with Conflict Resolution* (sinkronisasi dua arah offline lanjutan IndexedDB ➔ PostgreSQL). MVP saat ini berfokus pada mode *online-reliable* dengan caching aset UI PWA instan sesuai proposal proyek Bab 2.1.
- Integrasi Payment Gateway otomatis (Midtrans/Xendit) untuk link pembayaran piutang.
- Modul Manajemen Inventaris Stok Barang (Stock Keeping Unit / SKU) mendalam.
- Integrasi OCR / AI scan nota otomatis (akan ditambahkan pada rilis lanjutan).

---

## 12. Acceptance Criteria (Kriteria Keberhasilan)

1. **Keamanan & Privasi Multi-Tenant**: 
   - Pengguna A di Bisnis 1 tidak dapat membaca, mengedit, atau menghapus data transaksi Bisnis 2 melalui REST API langsung sekalipun memiliki JWT token valid.
2. **Kinerja PWA**:
   - Skor Google Lighthouse PWA $\ge 90$.
   - Banner instalasi PWA muncul di mobile browser dan aplikasi dapat dibuka dalam mode *standalone* tanpa navigasi browser URL bar.
3. **Akurasi Keuangan**:
   - Saldo rekening kas dan saldo total bisnis selalu seimbang (*balance*) terhadap akumulasi (Total Kas Masuk - Total Kas Keluar).
   - Pembayaran parsial utang/piutang secara matematis akurat mengurangi nilai pokok dan tercatat di arus kas.
4. **Keberhasilan Ekspor Dokumen**:
   - Dokumen PDF dapat diunduh dalam orientasi dan tata letak rapi, menampilkan kop nama bisnis yang sesuai dan rincian transaksi terpilih.
   - File Excel memuat kolom terstruktur yang dapat langsung diolah rumus SUM/AVERAGE tanpa galat parsing teks.
5. **Nol Biaya Infrastruktur**:
   - Seluruh sistem berhasil terhubung dan berjalan dengan Supabase Free Tier dan Cloudflare Pages tanpa memerlukan kartu kredit atau lisensi berbayar.
