# SISTEM DESAIN UI/UX (DESIGN SYSTEM & VISUAL SPECIFICATION)
## CashFlow UMKM — Desain Antarmuka Finansial Modern, Minimalis, & Mobile-First

---

| Dokumen ID | UIUX-CFU-005 | Versi | 1.0.0 |
| :--- | :--- | :--- | :--- |
| **Status** | Approved Design Foundation | **Tanggal** | 18 November 2026 |
| **Karakter Visual** | Minimalis, Elegan, Bersih, Mobile-First | **Referensi** | Dokumen PRD-CFU-001 & Arahan Desain |

---

## 1. Filosofi & Arah Desain

Aplikasi **CashFlow UMKM** secara eksplisit menolak pola umum SaaS generik yang sarat kartu warna-warni (*card fatigue*), gradient mencolok (*over-saturated gradients*), dan navigasi desktop yang menyita ruang layar. 

Sebaliknya, sistem desain ini mengadopsi standar **Aplikasi Finansial Modern & Mobile Banking Kelas Dunia**:
1. **Kejelasan Nilai Moneter (Financial Legibility)**: Angka uang, status mutasi (hijau untuk masuk, merah untuk keluar), dan tanggal harus dapat dibaca dalam sekejap tanpa distraksi ornamen.
2. **Ketenangan Visual (*Visual Calm*)**: Penggunaan whitespace yang luas dan terukur, garis pemisah halus (*subtle 1px border* `#E2E8F0`), dan penekanan kontras berbasis tipografi ketimbang kotak kartu berlebihan.
3. **Ergonomi Jempol Mobile (*Thumb-Zone Ergonomics*)**: Aksi utama (tombol "+ Catat Kas Masuk / Keluar") diletakkan pada area jangkauan jempol bawah layar pada perangkat mobile.
4. **Navigasi Proporsional Dual-Mode**:
   - **Mobile View ($\le 768px$)**: Bottom Navigation Bar melayang yang elegan (4 menu utama) + Floating Quick Action Button.
   - **Desktop View ($> 768px$)**: Slim Clean Sidebar berdesain minimalis atau Top Bar terpadu yang menyatu dengan kanvas kerja.

---

## 2. Design Tokens & Palet Warna

Sistem warna dikonfigurasikan secara presisi untuk integrasi ke dalam `tailwind.config.js`:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        PALET WARNA RESMI                               │
├───────────────────┬──────────────┬─────────────┬───────────────────────┤
│ Token             │ Hex Code     │ Tailwind    │ Peruntukan            │
├───────────────────┼──────────────┼─────────────┼───────────────────────┤
│ Background Canvas │ #F8FAFC      │ slate-50    │ Latar belakang utama  │
│ Surface / Card    │ #FFFFFF      │ white       │ Kontainer konten      │
│ Primary Brand     │ #059669      │ emerald-600 │ Aksi utama, CTA       │
│ Primary Light     │ #ECFDF5      │ emerald-50  │ Highlight & badge pos │
│ Secondary / Navy  │ #0F172A      │ slate-900   │ Heading & badge role  │
│ Text Primary      │ #0F172A      │ slate-900   │ Judul & angka nominal │
│ Text Secondary    │ #475569      │ slate-600   │ Label & deskripsi     │
│ Text Muted        │ #94A3B8      │ slate-400   │ Placeholder & tanggal │
│ Border Neutral    │ #E2E8F0      │ slate-200   │ Garis pemisah halus   │
│ Success / Inflow  │ #16A34A      │ green-600   │ Kas Masuk (+ Rp)      │
│ Success Light     │ #F0FDF4      │ green-50    │ Badge Lunas / Masuk   │
│ Danger / Outflow  │ #DC2626      │ red-600     │ Kas Keluar (- Rp)     │
│ Danger Light      │ #FEF2F2      │ red-50      │ Badge Utang / Keluar  │
│ Warning / Alert   │ #D97706      │ amber-600   │ Jatuh tempo dekat     │
│ Warning Light     │ #FFFBEB      │ amber-50    │ Badge Parsial         │
└───────────────────┴──────────────┴─────────────┴───────────────────────┘
```

### 2.1 Skala Tipografi (Typography Hierarchy)
Font antarmuka standar: **Inter** atau sistem font sans-serif native (`system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`).

| Level | Ukuran (px / rem) | Weight | Line Height | Contoh Penggunaan |
| :--- | :--- | :--- | :--- | :--- |
| **Display / Saldo Utama** | 32px / 2.0rem | Bold (700) | 1.2 | Total Kas Saldo Dashboard (`Rp 48.250.000`) |
| **Heading 1 (H1)** | 24px / 1.5rem | SemiBold (600) | 1.25 | Judul Halaman Transaksi, Laporan |
| **Heading 2 (H2)** | 18px / 1.125rem | SemiBold (600) | 1.3 | Subjudul Bagian, Judul Modal Form |
| **Body Large / Nominal Tabel**| 15px / 0.9375rem | Medium (500) | 1.4 | Baris Nominal Transaksi pada Daftar Mutasi |
| **Body Regular** | 14px / 0.875rem | Normal (400) | 1.5 | Deskripsi Catatan, Input Text, Paragraf |
| **Caption / Label Muted** | 12px / 0.75rem | Medium (500) | 1.4 | Tanggal Transaksi, Label Kolom, Badges |

### 2.2 Elevasi & Radius (Elevation & Border Radius)
- **Radius Input & Tombol**: `rounded-xl` (12px) — Memberikan rasa modern, ramah, dan ergonomis saat disentuh jari.
- **Radius Kontainer Konten**: `rounded-2xl` (16px) — Lembut dan elegan.
- **Bayangan (Box Shadow)**:
  - `shadow-sm`: `0 1px 2px 0 rgb(0 0 0 / 0.05)` (Default elemen permukaan).
  - `shadow-subtle`: `0 4px 12px -2px rgb(15 23 42 / 0.06)` (Untuk kartu melayang & bottom bar).
  - Dilarang menggunakan bayangan pekat gelap yang membuat UI terlihat kusam dan ketinggalan zaman.

---

## 3. Komponen Antarmuka Inti (UI Components)

### 3.1 Tombol Aksi (Buttons)
- **Primary Button**: `bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.98] transition-all font-medium rounded-xl px-4 py-2.5 shadow-sm`.
- **Secondary Button**: `bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 font-medium rounded-xl px-4 py-2.5`.
- **Ghost / Subtle Button**: `text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg p-2`.
- **Floating Action Button (FAB) Mobile**: Tombol bulat di pojok kanan bawah atau terintegrasi di tengah bottom navigation bar untuk membuka modal input cepat transaksi.

### 3.2 Field Formulir & Input (Form Inputs)
- Input nominal uang Rupiah menggunakan *live currency formatting* dengan awalan `Rp` permanen berwarna muted, teks nominal tebal rata kiri/kanan yang nyaman diketik.
- State Focus: Border halus `border-emerald-500` dengan efek ring luar `ring-2 ring-emerald-100`.

### 3.3 Indikator Badge & Status
- **Badge Kas Masuk**: `bg-emerald-50 text-emerald-700 border border-emerald-200/60 rounded-full px-2.5 py-0.5 text-xs font-medium`.
- **Badge Kas Keluar**: `bg-red-50 text-red-700 border border-red-200/60 rounded-full px-2.5 py-0.5 text-xs font-medium`.
- **Badge Status Lunas**: `bg-green-50 text-green-700 rounded-md px-2 py-0.5 text-xs font-medium`.
- **Badge Belum Lunas**: `bg-amber-50 text-amber-700 rounded-md px-2 py-0.5 text-xs font-medium`.

---

## 4. Pola Navigasi Dual-Mode

### 4.1 Mode Mobile (Smartphone Viewport)
```
┌─────────────────────────────────────────────────────────┐
│ [Top Bar]  (Toko Grosir Berkah ▼)        (🔔) (Avatar) │
├─────────────────────────────────────────────────────────┤
│                                                         │
│                     AREA KONTEN                         │
│             (Scrollable - Padding Bottom 80px)          │
│                                                         │
├─────────────────────────────────────────────────────────┤
│ [Bottom Bar Melayang]                                   │
│  [📊 Dashboard]  [📝 Transaksi]  [➕ Catat]  [💳 Utang] [⚙️]│
└─────────────────────────────────────────────────────────┘
```
- Aksi `[➕ Catat]` tampil menonjol di tengah bottom bar dengan ikon kontras tinggi untuk memicu form entri kilat kapan saja.

### 4.2 Mode Desktop (Laptop / Layar Lebar)
```
┌──────────────┬──────────────────────────────────────────┐
│ [Logo CFU]   │ [Top Header]  Bisnis Aktif: Toko Berkah  │
│ ──────────── │                               (User Profil)│
│ • Dashboard  ├──────────────────────────────────────────┤
│ • Transaksi  │                                          │
│ • Utang-Piu  │                                          │
│ • Kategori   │                KONTEN UTAMA              │
│ • Rekening   │                                          │
│ • Laporan    │                                          │
│ • Tim & Akses│                                          │
│ • Pengaturan │                                          │
└──────────────┴──────────────────────────────────────────┘
```

---

## 5. Rancangan Visual Halaman Utama (Dashboard Wireframe)

Berikut adalah struktur tata letak halaman Dashboard yang berfokus pada informasi esensial:

```
┌───────────────────────────────────────────────────────────────────────────┐
│ HALAMAN DASHBOARD                                                         │
├───────────────────────────────────────────────────────────────────────────┤
│ 1. HEADER RINGKAS                                                         │
│    Halo, Pak Hendra 👋                    [ Filter Periode: Bulan Ini ▼ ] │
│    Toko Sembako Berkah (Owner)                                            │
├───────────────────────────────────────────────────────────────────────────┤
│ 2. KARTU SALDO BERSIH & ARUS KAS (Highlight Finansial Utama)              │
│ ┌───────────────────────────────────────────────────────────────────────┐ │
│ │  TOTAL KAS TERSEDIA                                                   │ │
│ │  Rp 28.450.000                                                        │ │
│ │  ───────────────────────────────────────────────────────────────────  │ │
│ │  ▲ Kas Masuk: Rp 42.100.000       ▼ Kas Keluar: Rp 13.650.000         │ │
│ │  Surplus Arus Kas Bersih: + Rp 28.450.000 (Sehat)                     │ │
│ └───────────────────────────────────────────────────────────────────────┘ │
├───────────────────────────────────────────────────────────────────────────┤
│ 3. PERINGATAN JATUH TEMPO UTANG & PIUTANG (Actionable Insight)             │
│    ⚠️ 2 Piutang Pelanggan Jatuh Tempo Minggu Ini: Rp 2.400.000 (Tinjau ➔)  │
├───────────────────────────────────────────────────────────────────────────┤
│ 4. VISUALISASI ARUS KAS (Recharts Area / Bar Chart)                       │
│    Tren Arus Kas 30 Hari Terakhir                                         │
│    [Visual Grafik Area Hijau (Inflow) vs Merah Lembut (Outflow)]          │
├───────────────────────────────────────────────────────────────────────────┤
│ 5. TRANSAKSI TERAKHIR (5 Transaksi Paling Baru)             [Lihat Semua] │
│    • Penjualan Beras 25kg      Kasir Tunai    + Rp 350.000    10:45       │
│    • Pembelian Bahan Minyak    Bank BCA       - Rp 1.200.000  09:15       │
│    • Pembayaran Piutang Bpk B  Kasir Tunai    + Rp 500.000    Kemarin     │
└───────────────────────────────────────────────────────────────────────────┘
```

---

## 6. Rancangan Visual Halaman Transaksi & Form Entri Kilat

### 6.1 Daftar Transaksi (Transactions Feed View)
```
┌───────────────────────────────────────────────────────────────────────────┐
│ HALAMAN TRANSAKSI                                                         │
├───────────────────────────────────────────────────────────────────────────┤
│ [Cari transaksi / catatan...]    [Semua Akun ▼]  [Semua Kategori ▼] [Tgl] │
├───────────────────────────────────────────────────────────────────────────┤
│ TAB FILTER CEPAT:  ( Semua )   ( Kas Masuk )   ( Kas Keluar )             │
├───────────────────────────────────────────────────────────────────────────┤
│ HARI INI - 18 November 2026                                               │
│ ┌───────────────────────────────────────────────────────────────────────┐ │
│ │ [↗] Penjualan Grosir Warung Bu Siti                    + Rp 1.850.000 │ │
│ │     Kategori: Penjualan Produk • Akun: Kasir Tunai • Oleh: Rina (Kasir) │ │
│ ├───────────────────────────────────────────────────────────────────────┤ │
│ │ [↘] Pembelian Gas LPG 3kg (10 Tabung)                    - Rp 190.000 │ │
│ │     Kategori: Operasional Toko • Akun: Kasir Tunai • Oleh: Rina (Kasir)│ │
│ └───────────────────────────────────────────────────────────────────────┘ │
│ KEMARIN - 17 November 2026                                                │
│ ┌───────────────────────────────────────────────────────────────────────┐ │
│ │ [↗] Pelunasan Piutang Toko Lancar                        + Rp 750.000 │ │
│ │     Kategori: Piutang Diterima • Akun: Bank BCA • Oleh: Hendra (Owner) │ │
│ └───────────────────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Modal Entri Kilat Transaksi (Quick Entry Bottom Sheet / Modal)
Formulir dirancang agar kasir dapat menginput dalam waktu **< 5 detik**:
```
┌─────────────────────────────────────────────────────────┐
│ CATAT TRANSAKSI BARU                                [X] │
├─────────────────────────────────────────────────────────┤
│ [  ( + ) Kas Masuk  ]        [  ( - ) Kas Keluar  ]     │
│ (Toggle Switch Modern)                                  │
├─────────────────────────────────────────────────────────┤
│ NOMINAL TRANSAKSI                                       │
│ Rp [ 250.000                                          ] │
│ (Auto-formatted IDR font 24px bold)                     │
├─────────────────────────────────────────────────────────┤
│ PILIH KATEGORI                                          │
│ [ 🛍️ Penjualan ]  [ 💼 Jasa ]  [ 📦 Stok ]  [ ⚡ Listrik ]│
│ (Grid tombol ikon kategori yang mudah ditekan jempol)   │
├─────────────────────────────────────────────────────────┤
│ REKENING KAS                                            │
│ [ Kas Tunai Kasir                                   ▼ ] │
├─────────────────────────────────────────────────────────┤
│ TANGGAL & WAKTU                                         │
│ [ 18 Nov 2026, 14:30                                  ] │
├─────────────────────────────────────────────────────────┤
│ CATATAN / KETERANGAN (OPSIONAL)                         │
│ [ Pembelian plastik kresek dan nota                   ] │
├─────────────────────────────────────────────────────────┤
│ [   SIMPAN TRANSAKSI (Enter / Tap)                    ] │
│ (Tombol Full-width Hijau Emerald Mantap)                │
└─────────────────────────────────────────────────────────┘
```

---

## 7. Spesifikasi 12 Halaman Aplikasi

1. **Login Page**: Form bersih email & password, tombol login dengan state loading, link "Lupa Password", dan link "Daftar Akun Baru".
2. **Register Page**: Registrasi nama lengkap, email, password, konfirmasi password dengan validasi kekuatan password real-time.
3. **Business Setup (Onboarding)**: Muncul otomatis jika user belum memiliki bisnis. Input nama bisnis, bidang industri, dan saldo awal kas.
4. **Dashboard**: Ringkasan kas, grafik Recharts arus kas bulanan/harian, peringatan utang/piutang, daftar transaksi mutakhir.
5. **Transactions Feed**: Daftar pencarian, filter akun/kategori/rentang tanggal, paginasi cepat, badge tipe mutasi kas.
6. **Add Transaction Modal / Drawer**: Form input cepat kas masuk & kas keluar dengan keypad-friendly currency input.
7. **Categories Management**: Daftar kategori masuk dan keluar, tombol tambah kategori kustom dengan pemilih warna HEX dan ikon.
8. **Cash Accounts Page**: Kartu rekening (Tunai, Bank, e-Wallet), saldo per rekening, fitur mutasi transfer internal antarrekening.
9. **Debts Page (Utang Usaha)**: Daftar utang ke supplier, sisa utang, indikator jatuh tempo, modal catat cicilan pembayaran.
10. **Receivables Page (Piutang Usaha)**: Daftar hak tagih ke pelanggan, sisa tagihan, modal penerimaan pembayaran piutang.
11. **Reports Page**: Rekapitulasi laba rugi kas sederhana, filter rentang tanggal, tombol **Unduh PDF Resmi** dan **Unduh Excel (XLSX)**.
12. **Team Management & Settings**: Daftar anggota tim, role badge (*Owner, Admin, Kasir, Staff*), form undang anggota via email, ganti profil, dan konfigurasi metadata bisnis.
