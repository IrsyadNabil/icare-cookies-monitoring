## Ringkasan
| Permintaan Pengembangan Aplikasi/Website Monitoring – Produksi Cookies Jagung | Unnamed: 1 |
| --- | --- |
| Project ICARE BRMP Yogyakarta (KREATIF 2026) · Mitra: Koperasi Jagung Jaya Abadi - KWT Dahlia Indah, Kab. Pasuruan | NaN |
| NaN | NaN |
| Status dokumen | Draft permintaan (v0.1) untuk didiskusikan dengan tim IT. Tanggal: 23 November 2026. |
| Pemohon | Tim ICARE BRMP Yogyakarta  [Vitra Maya Indriyanto] |
| Latar belakang | Program ICARE mendukung hilirisasi jagung menjadi cookies jagung. Peralatan pengolahan (mesin penepung, mixer, oven, continuous sealer) telah diserahterimakan kepada koperasi pada 20 November 2026. Agar produksi terkelola dan dapat dimonitor, dibutuhkan digitalisasi pencatatan stok bahan baku, kemasan, label, perlengkapan produksi, dan produk. |
| Tujuan | Menyediakan aplikasi untuk memonitor\n(1) stok bahan baku (tepung jagung, gula, margarin, telur, dan topping choco chips),\n(2) kemasan kosong terpakai/belum,\n(3) label terpakai/belum,\n(4) perlengkapan habis pakai (masker, baking paper, handglove, headcap), dan\n(5) produk per batch beserta jumlah dan tanggal kedaluwarsanya. |
| Ruang lingkup | Modul A: Bahan baku (tepung jagung, gula, margarin, telur, topping choco chips)\nModul B: Kemasan kosong\nModul C: Label\nModul D: Batch produksi & stok produk (jumlah dan expired per batch)\nModul E: Fitur umum (login, dashboard, laporan, notifikasi)\nModul F: Perlengkapan habis pakai (masker, baking paper, handglove, headcap) |
| Pengguna utama | Operator produksi (anggota KWT), pengurus koperasi, dan tim pendamping dari BRMP. Pengguna umumnya non-teknis, sehingga tampilan harus sederhana dan mudah dipakai dari HP. |
| Konteks penting | Produk cookies direncanakan didaftarkan PIRT; Dinkes menyampaikan produk perlu daya simpan minimal 7 hari pada suhu ruang. Masa simpan produk karenanya harus dapat diatur per produk (bukan angka tetap). |
| Cara membaca file | Prioritas: Must = wajib ada di versi pertama · Should = penting, bila waktu cukup · Could = tambahan.\nIsi bertanda "Usulan" adalah rancangan awal yang perlu dikonfirmasi bersama. Pertanyaan yang belum terjawab ada di sheet "Pertanyaan Terbuka". |
| NaN | NaN |
| Isi file | NaN |
| Kebutuhan Fungsional | Daftar fitur per modul beserta prioritas |
| Struktur Data | Usulan tabel dan kolom data yang dicatat |
| Aturan Bisnis | Perhitungan stok, expired, status, dan peringatan |
| Dashboard & Laporan | Tampilan ringkasan dan laporan yang dibutuhkan |
| Hak Akses | Usulan peran pengguna |
| Contoh Data | Ilustrasi tampilan monitoring dengan data fiktif |
| Usulan Tambahan | Ide fitur lain di luar permintaan awal, untuk dipilih bersama |
| Pertanyaan Terbuka | Hal yang perlu diputuskan bersama |

## Struktur Data
| Usulan Struktur Data | Unnamed: 1 | Unnamed: 2 | Unnamed: 3 | Unnamed: 4 |
| --- | --- | --- | --- | --- |
| Rancangan awal dari tim untuk memperjelas data yang dicatat; tim IT bebas menyesuaikan desain database. | NaN | NaN | NaN | NaN |
| NaN | NaN | NaN | NaN | NaN |
| Tabel / Data | Kolom | Tipe | Wajib | Keterangan / contoh |
| Master Bahan | kode\_bahan, nama\_bahan, satuan, stok\_minimum | Teks, teks, teks, angka | Ya | Contoh: TPG-01, Tepung jagung, kg, 10. Bahan lain memakai tabel yang sama: gula, margarin, telur, topping choco chips (satuan & stok minimum: Pertanyaan Terbuka no. 13) |
| Bahan Masuk | id, tanggal, kode\_bahan, jumlah, sumber, no\_lot, tgl\_sangrai, tgl\_kedaluwarsa, catatan, dicatat\_oleh | … | Sebagian | sumber: hasil penepungan / pembelian. tgl\_sangrai opsional (Could). tgl\_kedaluwarsa untuk bahan mudah rusak (telur, margarin, choco chips), opsional (Should) |
| Master Kemasan | kode\_kemasan, nama/ukuran, satuan, stok\_minimum | … | Ya | Contoh: KMS-01, Standing pouch 250 g, pcs, 100 |
| Kemasan Masuk | id, tanggal, kode\_kemasan, jumlah, catatan, dicatat\_oleh | … | Ya | NaN |
| Master Label | kode\_label, nama/varian, ukuran, stok\_minimum | … | Ya | Contoh: LBL-01, Label cookies jagung original |
| Label Masuk | id, tanggal, kode\_label, jumlah, catatan, dicatat\_oleh | … | Ya | NaN |
| Master Perlengkapan | kode\_perlengkapan, nama\_perlengkapan, kategori, satuan, stok\_minimum | … | Ya | kategori: APD/higiene atau pendukung produksi. Contoh: MSK-01, Masker, APD/higiene, pcs · BKP-01, Baking paper, pendukung produksi, lembar · HGL-01, Handglove · HDC-01, Headcap |
| Perlengkapan Masuk | id, tanggal, kode\_perlengkapan, jumlah, catatan, dicatat\_oleh | … | Ya | NaN |
| Master Produk | kode\_produk, nama\_produk, masa\_simpan\_hari | … | Ya | masa\_simpan\_hari diatur per produk (nilai belum ditetapkan) |
| Batch Produksi | kode\_batch, tanggal\_produksi, kode\_produk, jumlah\_diproduksi, jumlah\_reject, tanggal\_expired, status, pelaksana, catatan | … | Ya | tanggal\_expired = tanggal\_produksi + masa\_simpan\_hari (otomatis); status otomatis |
| Pemakaian Material Batch | id, kode\_batch, jenis (bahan/kemasan/label/perlengkapan), kode\_material, jumlah\_terpakai, jumlah\_rusak | … | Ya | Satu batch dapat memiliki banyak baris; mengurangi stok otomatis |
| Produk Keluar | id, tanggal, kode\_batch, jumlah, tujuan, keterangan, dicatat\_oleh | … | Ya | tujuan: penjualan / sampel / hibah / rusak |
| Penyesuaian Stok | id, tanggal, jenis\_item, kode\_item, selisih, alasan, dicatat\_oleh | … | Ya | Untuk koreksi hasil opname; alasan wajib diisi |
| Pengguna | id, nama, username, peran, status\_aktif | … | Ya | Lihat sheet Hak Akses |
| Log Aktivitas | id, waktu, pengguna, aksi, data\_lama, data\_baru | … | Ya | Untuk riwayat perubahan (E-04) |

## Kebutuhan Fungsional
| Kebutuhan Fungsional | Unnamed: 1 | Unnamed: 2 | Unnamed: 3 | Unnamed: 4 | Unnamed: 5 | Unnamed: 6 |
| --- | --- | --- | --- | --- | --- | --- |
| Satu baris = satu fitur. Kolom Prioritas dapat diubah saat review bersama | NaN | NaN | NaN | NaN | NaN | NaN |
| NaN | NaN | NaN | NaN | NaN | NaN | NaN |
| ID | Modul | Kebutuhan | Deskripsi | Pengguna | Prioritas | Catatan |
| A-01 | A. Bahan baku | Catat tepung masuk | Mencatat tanggal, jumlah (kg), sumber (hasil penepungan sendiri / pembelian), dan nomor batch/rak tepung yang masuk ke ruang simpan. | Operator | Must | NaN |
| A-02 | A. Bahan baku | Catat pemakaian tepung | Pemakaian tepung dicatat per batch produksi (kg) dan otomatis mengurangi stok. | Operator | Must | Terhubung ke D-02 |
| A-03 | A. Bahan baku | Stok tepung otomatis | Sisa stok tepung (kg) dihitung otomatis dari total masuk dikurangi terpakai dan penyesuaian. | Semua | Must | NaN |
| A-04 | A. Bahan baku | Peringatan stok minimum | Tanda/notifikasi bila stok tepung di bawah batas minimum yang diatur. | Semua | Should | Batas minimum 3 kg |
| A-05 | A. Bahan baku | Penyesuaian stok (opname) | Koreksi stok setelah penghitungan fisik, wajib mengisi alasan. | Pengurus | Should | NaN |
| A-06 | A. Bahan baku | Catat tanggal sangrai/penepungan | Menyimpan tanggal sangrai dan penepungan batch tepung untuk ketertelusuran. | Operator | Could | Berasal dari catatan pelatihan: tepung disangrai agar awet |
| A-07 | A. Bahan baku | Master bahan baku | Daftar bahan baku beserta satuan: tepung jagung, gula, margarin, telur, dan topping choco chips. | Admin | Must | Dibuat terpisah untuk tampilan, satuan dalam Kg |
| A-08 | A. Bahan baku | Catat bahan baku masuk (gula, margarin, telur, choco chips) | Mencatat tanggal, jumlah, sumber/tempat pembelian, dan tanggal kedaluwarsa bahan yang diterima. Pencatatan tepung mengikuti A-01. | Operator | Must | NaN |
| A-09 | A. Bahan baku | Catat pemakaian bahan baku | Pemakaian gula, margarin, telur, dan choco chips dicatat per batch produksi dan otomatis mengurangi stok. | Operator | Must | Terhubung ke D-02 |
| A-10 | A. Bahan baku | Monitoring stok bahan baku | Menampilkan jumlah masuk, terpakai, dan sisa untuk tiap bahan baku (tepung, gula, margarin, telur, choco chips). | Semua | Must | Kebutuhan inti dari pemohon |
| A-11 | A. Bahan baku | Peringatan stok minimum bahan baku | Tanda/notifikasi bila stok gula, margarin, telur, atau choco chips di bawah batas minimum yang diatur per bahan. | Semua | Should | Batas minimum per bahan1 Kg |
| A-12 | A. Bahan baku | Peringatan kedaluwarsa bahan | Tanggal kedaluwarsa bahan mudah rusak (telur, margarin, choco chips) dicatat saat masuk; muncul peringatan bila mendekati kedaluwarsa, dan bahan yang kedaluwarsanya lebih dekat dipakai lebih dulu. | Semua | Should | Aturan: R-11 |
| B-01 | B. Kemasan kosong | Master jenis kemasan | Daftar jenis/ukuran kemasan (mis. nama, ukuran, satuan pcs). | Admin | Must | NaN |
| B-02 | B. Kemasan kosong | Catat kemasan masuk | Mencatat tanggal dan jumlah kemasan kosong yang diterima. | Operator | Must | NaN |
| B-03 | B. Kemasan kosong | Catat kemasan terpakai | Jumlah kemasan terpakai dicatat per batch; terdapat kolom kemasan rusak/gagal. | Operator | Must | Terhubung ke D-02 |
| B-04 | B. Kemasan kosong | Monitoring kemasan terpakai/belum | Menampilkan jumlah kemasan belum terpakai (sisa), terpakai, dan rusak per jenis kemasan. | Semua | Must | Kebutuhan inti dari pemohon |
| B-05 | B. Kemasan kosong | Peringatan stok kemasan minimum | Tanda bila sisa kemasan di bawah batas minimum. | Semua | Should | Batas minimum 100 pcs |
| C-01 | C. Label | Master jenis label | Daftar label (nama/varian produk, ukuran). | Admin | Must | NaN |
| C-02 | C. Label | Catat label masuk | Mencatat tanggal dan jumlah label yang diterima/dicetak. | Operator | Must | NaN |
| C-03 | C. Label | Catat label terpakai | Jumlah label terpakai dicatat per batch; terdapat kolom label rusak/gagal cetak. | Operator | Must | Terhubung ke D-02 |
| C-04 | C. Label | Monitoring label terpakai/belum | Menampilkan jumlah label belum terpakai (sisa), terpakai, dan rusak per jenis label. | Semua | Must | Kebutuhan inti dari pemohon |
| C-05 | C. Label | Pengecekan selisih label vs kemasan | Membandingkan label terpakai dengan kemasan terisi pada batch yang sama dan menandai bila selisih. | Pengurus | Should | NaN |
| C-06 | C. Label | Peringatan label kemasan minimum | Tanda bila sisa label di bawah batas minimum. | Semua | Should | Batas minimum 100 pcs |
| D-01 | D. Batch & produk | Buat batch produksi | Membuat batch baru: kode batch otomatis, tanggal produksi, varian produk, pelaksana, catatan. | Operator | Must | Format kode batch: lihat Aturan R-06 |
| D-02 | D. Batch & produk | Catat bahan & material per batch | Dalam satu form batch, input bahan baku (tepung, gula, margarin, telur, choco chips), kemasan, label, dan perlengkapan yang dipakai; stok A, B, C, dan F berkurang otomatis. | Operator | Must | Menyatukan modul A, B, C, F |
| D-03 | D. Batch & produk | Catat hasil produksi | Jumlah produk jadi dan jumlah reject per batch. | Operator | Must | NaN |
| D-04 | D. Batch & produk | Tanggal expired per batch | Tanggal kedaluwarsa dihitung otomatis dari tanggal produksi + masa simpan produk (dapat diatur). | Sistem | Must | Masa simpan belum ditentukan (dalam tahap pemantauan) |
| D-05 | D. Batch & produk | Stok produk per batch | Menampilkan jumlah diproduksi, keluar, dan sisa stok per kemasan untuk tiap batch. | Semua | Must | Kebutuhan inti dari pemohon |
| D-06 | D. Batch & produk | Catat produk keluar | Mencatat produk keluar per batch (penjualan, sampel/promosi, hibah, rusak) beserta tanggal dan keterangan. | Operator | Must | NaN |
| D-07 | D. Batch & produk | Status batch otomatis | Status Aman / Mendekati expired / Expired / Habis dengan penanda warna. | Sistem | Must | Aturan: R-04 |
| D-08 | D. Batch & produk | Peringatan mendekati expired | Notifikasi untuk batch yang sisa masa simpannya kurang dari batas yang diatur. | Sistem | Should | NaN |
| D-09 | D. Batch & produk | Ketertelusuran batch | Dari satu batch dapat dilihat batch tepung dan bahan baku lain, jumlah kemasan, label, dan perlengkapan yang dipakai. | Pengurus | Should | Berguna untuk PIRT/keamanan pangan |
| E-01 | E. Umum | Login & peran pengguna | Login dengan akun; menu dan hak akses dibedakan per peran. | Semua | Must | Lihat sheet Hak Akses |
| E-02 | E. Umum | Dashboard ringkasan | Satu halaman berisi stok bahan baku, kemasan, label, perlengkapan, jumlah batch aktif, dan batch yang mendekati expired. | Semua | Must | Lihat sheet Dashboard & Laporan |
| E-03 | E. Umum | Laporan & ekspor | Laporan per periode yang dapat diunduh ke Excel/PDF. | Pengurus, Pembina | Must | NaN |
| E-04 | E. Umum | Riwayat perubahan | Mencatat siapa mengubah apa dan kapan; data tidak dihapus permanen. | Sistem | Should | NaN |
| E-05 | E. Umum | Notifikasi | Notifikasi dalam aplikasi; opsional WhatsApp/email untuk stok menipis dan expired. | Sistem | Could | Saluran notifikasi belum diputuskan |
| E-06 | E. Umum | Akses dari HP | Tampilan responsif/nyaman di HP karena pengguna lapangan memakai ponsel. | Semua | Must | NaN |
| F-01 | F. Perlengkapan habis pakai | Master jenis perlengkapan | Daftar perlengkapan habis pakai: masker, baking paper, handglove, headcap (nama, kategori, satuan). | Admin | Must | Satuan pcs, khusus baking paper meter |
| F-02 | F. Perlengkapan habis pakai | Catat perlengkapan masuk | Mencatat tanggal dan jumlah perlengkapan yang dibeli/diterima. | Operator | Must | NaN |
| F-03 | F. Perlengkapan habis pakai | Catat perlengkapan terpakai | Jumlah perlengkapan terpakai dicatat per batch produksi; terdapat kolom rusak/terbuang. | Operator | Must | Terhubung ke D-02; cara pencatatan: Pertanyaan Terbuka no. 14 |
| F-04 | F. Perlengkapan habis pakai | Monitoring perlengkapan terpakai/belum | Menampilkan jumlah perlengkapan belum terpakai (sisa), terpakai, dan rusak per jenis perlengkapan. | Semua | Must | NaN |
| F-05 | F. Perlengkapan habis pakai | Peringatan stok perlengkapan minimum | Tanda bila sisa perlengkapan di bawah batas minimum. | Semua | Should | Batas minimum 50 pcs, baking paper 10 Meter |
| N-01 | Non-fungsional | Kemudahan penggunaan | Bahasa Indonesia, istilah sederhana, input minimal agar mudah dipakai anggota KWT. | Semua | Must | NaN |
| N-02 | Non-fungsional | Keamanan & backup | Akses ber-login, backup data berkala, data hanya dapat diakses pihak berwenang. | Sistem | Must | Lokasi hosting perlu diputuskan |
| N-03 | Non-fungsional | Koneksi internet terbatas | Aplikasi tetap ringan; bila memungkinkan input dapat dilakukan saat sinyal lemah/offline lalu tersinkron. | Sistem | Could | NaN |

## Aturan Bisnis
| Aturan Bisnis & Perhitungan | Unnamed: 1 | Unnamed: 2 | Unnamed: 3 |
| --- | --- | --- | --- |
| NaN | NaN | NaN | NaN |
| NaN | NaN | NaN | NaN |
| ID | Aturan | Rumus / ketentuan | Status |
| R-01 | Sisa stok bahan, kemasan, label, dan perlengkapan | Sisa = total masuk − total terpakai − rusak ± penyesuaian stok. Berlaku untuk bahan baku, kemasan, label, dan perlengkapan. | Usulan |
| R-02 | Stok tidak boleh negatif | Sistem menolak pencatatan pemakaian yang melebihi sisa stok. | Usulan |
| R-03 | Tanggal expired batch | Tanggal expired = tanggal produksi + masa simpan produk (hari). Masa simpan diatur per produk, nilainya belum ditetapkan. | Perlu konfirmasi |
| R-04 | Status batch | Habis bila sisa stok = 0; Expired bila tanggal expired sudah lewat; Mendekati expired bila sisa hari ≤ batas peringatan; selain itu Aman. Batas peringatan belum ditentukan | Perlu konfirmasi |
| R-05 | Status ketersediaan stok | Bila sisa stok = 0, tampil status "Habis". Bila sisa stok > 0 dan ≤ stok minimum item + 10 unit (bahan baku, kemasan, label, atau perlengkapan), tampil status "Stok menipis"; selebihnya "Aman". Stok minimum diatur per item. | Ditetapkan pemohon |
| R-06 | Kode batch | Format usulan: CKJ-YYMMDD-NN (CKJ = cookies jagung; NN = urutan batch pada hari itu). Contoh: CKJ-261128-01. | Usulan |
| R-07 | Setiap pemakaian wajib terkait batch | Pemakaian bahan baku, kemasan, label, dan perlengkapan hanya dapat dicatat melalui batch produksi (kecuali penyesuaian stok). | Usulan |
| R-08 | Prinsip FEFO | Pada daftar stok produk, batch dengan expired terdekat ditampilkan paling atas agar dikeluarkan lebih dulu. | Usulan |
| R-09 | Selisih label vs kemasan | Per batch, label terpakai seharusnya sama dengan kemasan terisi (setelah dikurangi yang rusak). Bila berbeda, tandai untuk dicek. | Usulan |
| R-10 | Penghapusan data CRUD | Master, catatan stok masuk, penyesuaian, dan batch dapat dihapus dengan konfirmasi. Penghapusan ditolak bila data masih memiliki relasi atau bila saldo stok menjadi negatif; alasan penolakan ditampilkan dan log aktivitas yang ada tidak ikut dihapus. | Ditetapkan pemohon |
| R-11 | Kedaluwarsa bahan baku | Untuk bahan yang punya tanggal kedaluwarsa (telur, margarin, topping choco chips), tanggal kedaluwarsa dicatat saat bahan masuk. Bahan dengan kedaluwarsa terdekat dipakai lebih dulu (FEFO) dan diberi peringatan bila sisa harinya ≤ batas yang diatur. Batas peringatan belum ditentukan. | Usulan |
| R-12 | Satuan baku per item | Setiap item memiliki satu satuan baku dan pemakaian dicatat dengan satuan yang sama | Perlu konfirmasi |

## Dashboard & Laporan
| Dashboard & Laporan yang Dibutuhkan | Unnamed: 1 | Unnamed: 2 | Unnamed: 3 | Unnamed: 4 | Unnamed: 5 |
| --- | --- | --- | --- | --- | --- |
| NaN | NaN | NaN | NaN | NaN | NaN |
| ID | Jenis | Nama | Isi / indikator | Filter | Prioritas |
| V-01 | Dashboard | Stok bahan baku | Sisa tepung jagung, gula, margarin, telur, dan topping choco chips (sesuai satuan) + penanda stok menipis | Periode | Must |
| V-02 | Dashboard | Kemasan kosong | Belum terpakai, terpakai, dan rusak per jenis kemasan | Jenis kemasan | Must |
| V-03 | Dashboard | Label | Belum terpakai, terpakai, dan rusak per jenis label | Jenis label | Must |
| V-04 | Dashboard | Produk per batch | Daftar batch: jumlah diproduksi, keluar, sisa, tanggal expired, status berwarna | Status, produk | Must |
| V-05 | Dashboard | Peringatan | Daftar batch mendekati expired, item stok menipis (bahan, kemasan, label, perlengkapan), dan bahan mendekati kedaluwarsa | – | Should |
| V-06 | Dashboard | Perlengkapan habis pakai | Belum terpakai (sisa), terpakai, dan rusak per jenis perlengkapan (masker, baking paper, handglove, headcap) + penanda stok menipis | Jenis perlengkapan | Must |
| R-A | Laporan | Kartu stok bahan/kemasan/label/perlengkapan | Riwayat masuk, terpakai, dan sisa per item per periode | Periode, item | Must |
| R-B | Laporan | Rekap produksi per batch | Tanggal produksi, jumlah produksi, reject, material terpakai | Periode, produk | Must |
| R-C | Laporan | Stok & expired produk | Sisa produk per batch dan tanggal expired | Status | Must |
| R-D | Laporan | Rekap produk keluar | Produk keluar per tujuan (penjualan/sampel/hibah/rusak) | Periode, tujuan | Should |
| R-E | Laporan | Ketertelusuran batch | Detail satu batch: bahan, kemasan, label, perlengkapan, dan produk keluar | Kode batch | Should |

## Hak Akses
| Usulan Peran & Hak Akses | Unnamed: 1 | Unnamed: 2 | Unnamed: 3 |
| --- | --- | --- | --- |
| Peran dan siapa yang memegangnya perlu dikonfirmasi bersama koperasi dan tim BRMP. | NaN | NaN | NaN |
| NaN | NaN | NaN | NaN |
| Peran | Contoh pemegang | Dapat melakukan | Tidak dapat melakukan |
| Admin | Tim IT / PIC aplikasi | Kelola pengguna, master data (bahan baku, kemasan, label, perlengkapan, produk), parameter (masa simpan, batas stok) | – |
| Operator produksi | Anggota KWT | Input stok masuk (bahan baku, kemasan, label, perlengkapan), batch, pemakaian material, hasil produksi, dan produk keluar; lihat dashboard | Mengubah master data, menghapus data |
| Pengurus | Ketua/pengurus koperasi | Semua fitur operator, penyesuaian stok, serta unduh laporan | Mengelola pengguna |
| Pembina (hanya lihat) | Tim ICARE BRMP Yogyakarta | Melihat dashboard dan laporan, unduh laporan | Mengubah data |

## Contoh Data
| Contoh Tampilan Monitoring (DATA FIKTIF) | Unnamed: 1 | Unnamed: 2 | Unnamed: 3 | Unnamed: 4 | Unnamed: 5 | Unnamed: 6 | Unnamed: 7 | Unnamed: 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN |
| NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN |
| Tanggal acuan | 2026-11-23 00:00:00 | NaN | NaN | NaN | NaN | NaN | NaN | NaN |
| Batas peringatan expired (hari) | 10 | Contoh angka; belum ditetapkan | NaN | NaN | NaN | NaN | NaN | NaN |
| Masa simpan produk (hari) | 30 | Contoh angka; belum ditetapkan | NaN | NaN | NaN | NaN | NaN | NaN |
| NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN |
| 1. Stok bahan baku, kemasan, label, dan perlengkapan | NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN |
| Material | Satuan | Total masuk | Terpakai | Rusak | Sisa (belum terpakai) | Stok minimum | Status | NaN |
| Tepung jagung | kg | 50 | 32.5 | 0 | 17.5 | 10 | Aman | NaN |
| Gula | kg | 25 | 14 | 0 | 11 | 5 | Aman | NaN |
| Margarin | kg | 20 | 12.5 | 0 | 7.5 | 5 | Aman | NaN |
| Telur | kg | 20 | 10 | 0 | 10 | 5 | Aman | NaN |
| Topping choco chips | kg | 10 | 6.5 | 0 | 3.5 | 2 | Aman | NaN |
| Kemasan 250 g (ukuran kemasan menyesuaikan) | pcs | 500 | 320 | 5 | 175 | 100 | Aman | NaN |
| Label cookies jagung | pcs | 600 | 320 | 10 | 270 | 100 | Aman | NaN |
| Kemasan 500 g | pcs | 120 | 45 | 0 | 75 | 100 | Stok menipis | NaN |
| Masker | pcs | 100 | 60 | 0 | 40 | 20 | Aman | NaN |
| Baking paper | meter | 200 | 120 | 5 | 75 | 50 | Aman | NaN |
| Handglove | pcs | 100 | 85 | 0 | 15 | 20 | Stok menipis | NaN |
| Headcap | pcs | 100 | 60 | 0 | 40 | 20 | Aman | NaN |
| Rumus sisa: total masuk − terpakai − rusak (aturan R-01). Satuan: kg (tepung, gula, margarin, choco chips, butir), meter (baking paper), pcs (lainnya). Angka fiktif; satuan dan stok minimum final menunggu konfirmasi. | NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN |
| NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN |
| 2. Produk per batch | NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN |
| Kode batch | Tanggal produksi | Produk | Diproduksi (pcs) | Keluar (pcs) | Sisa stok (pcs) | Tanggal expired | Sisa hari | Status |
| CKJ-261015-01 | 2026-10-15 00:00:00 | Cookies jagung 250 g | 120 | 95 | 25 | 2026-11-14 00:00:00 | -9 | Expired |
| CKJ-261101-01 | 2026-11-01 00:00:00 | Cookies jagung 250 g | 150 | 60 | 90 | 2026-12-01 00:00:00 | 8 | Mendekati expired |
| CKJ-261116-01 | 2026-11-16 00:00:00 | Cookies jagung 250 g | 100 | 0 | 100 | 2026-12-16 00:00:00 | 23 | Aman |
| CKJ-261120-01 | 2026-11-20 00:00:00 | Cookies jagung 500 g | 45 | 45 | 0 | 2026-12-20 00:00:00 | 27 | Habis |
| Total | NaN | NaN | 415 | 200 | 215 | NaN | NaN | NaN |
| Tanggal expired = tanggal produksi + masa simpan (R-03). Status mengikuti R-04. | NaN | NaN | NaN | NaN | NaN | NaN | NaN | NaN |

## Usulan Tambahan
| Usulan Tambahan (di luar permintaan awal) | Unnamed: 1 | Unnamed: 2 | Unnamed: 3 | Unnamed: 4 |
| --- | --- | --- | --- | --- |
| NaN | NaN | NaN | NaN | NaN |
| NaN | NaN | NaN | NaN | NaN |
| No | Ide | Manfaat | Perkiraan kerja | Keputusan |
| 1 | Stok awal & migrasi data | Mengisi sisa tepung, kemasan, label, dan produk yang sudah ada saat aplikasi mulai dipakai, supaya angka monitoring sejak awal sesuai kondisi nyata. | Rendah | NaN |
| 2 | Kontrol mutu per batch | Checklist singkat per batch (mis. tampilan, rasa, berat, suhu/waktu oven, kondisi tepung) dengan hasil lolos/tidak. Mendukung keamanan pangan dan persyaratan PIRT. | Sedang | NaN |
| 3 | Biaya produksi (HPP) & harga jual | Mencatat harga bahan baku, kemasan, label, dan perlengkapan untuk menghitung biaya per batch dan per pcs, serta margin. Membantu koperasi menetapkan harga. | Sedang | NaN |
| 4 | Pencatatan penjualan sederhana | Catat penjualan per batch (pembeli, jumlah, harga) dan omzet per bulan; melengkapi data produk keluar. | Sedang | NaN |
| 5 | Jadwal perawatan & pembersihan mesin | Pengingat dan catatan pembersihan/perawatan mesin penepung, mixer, oven, dan sealer; juga riwayat penggantian saringan. | Rendah | NaN |
| 6 | Data PIRT & dokumen legalitas | Menyimpan nomor PIRT, tanggal terbit/berlaku, dan pengingat perpanjangan, serta dokumen label dan pelatihan keamanan pangan. | Rendah | NaN |
| 7 | Foto dokumentasi per batch | Melampirkan foto produk/kegiatan produksi pada batch untuk bukti dan bahan publikasi. | Rendah | NaN |
| 8 | Resep standar per produk | Menyimpan takaran bahan baku per produk/batch (tepung, gula, margarin, telur, choco chips) sehingga pemakaian bahan pada form batch terisi otomatis dan hanya dikoreksi bila berbeda. Membantu juga menghitung kebutuhan bahan sebelum produksi. | Sedang | NaN |

## Pertanyaan Terbuka
| Pertanyaan Terbuka | Unnamed: 1 | Unnamed: 2 | Unnamed: 3 |
| --- | --- | --- | --- |
| diputuskan bersama sebelum pengembangan dimulai. | NaN | NaN | NaN |
| NaN | NaN | NaN | NaN |
| No | Pertanyaan | Dijawab oleh | Jawaban / keputusan |
| 1 | Platform yang diinginkan: aplikasi web yang dibuka lewat browser HP, aplikasi Android, atau keduanya? | Pemohon + IT | NaN |
| 2 | Di mana aplikasi dan datanya disimpan (server BRMP, cloud, atau lainnya) dan siapa yang memeliharanya setelah jadi? | IT | NaN |
| 3 | Berapa kira-kira jumlah pengguna dan siapa saja yang akan menginput data (KWT, koperasi, tim BRMP)? | Pemohon | NaN |
| 4 | Bagaimana kondisi sinyal internet di lokasi produksi? Apakah perlu bisa input saat offline? | Pemohon | NaN |
| 5 | Apa saja varian produk dan ukuran kemasannya (mis. 250 g, 500 g)? Berapa jenis label? | Pemohon | NaN |
| 6 | Berapa masa simpan (hari) tiap produk yang akan dipakai untuk menghitung tanggal expired? | Pemohon | NaN |
| 7 | Berapa batas stok minimum untuk bahan baku (tepung, gula, margarin, telur, choco chips), kemasan, label, dan perlengkapan, serta batas peringatan mendekati expired (hari)? | Pemohon | NaN |
| 8 | Apakah tepung perlu dibedakan per lot/tanggal sangrai, atau cukup dicatat total kg? | Pemohon | NaN |
| 9 | Notifikasi lewat apa (dalam aplikasi, WhatsApp, email)? | Pemohon + IT | NaN |
| 10 | Siapa pemilik data dan siapa yang berhak melihat laporan (koperasi saja atau juga tim BRMP)? | Pemohon | NaN |
| 11 | Target waktu selesai, anggaran/sumber daya, dan jadwal pelatihan pengguna? | Pemohon + IT | NaN |
| 12 | Pemakaian masker, handglove, headcap, dan baking paper dicatat per batch produksi (jumlah sekali produksi), atau cukup rekap pemakaian harian/mingguan? | Pemohon | NaN |
| 13 | Apakah tanggal kedaluwarsa bahan (telur, margarin, topping choco chips) perlu dicatat setiap bahan masuk, dan berapa hari sebelumnya peringatan muncul? | Pemohon | NaN |
