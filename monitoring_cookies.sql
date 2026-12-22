-- CREATE DATABASE monitoring_cookies;

BEGIN;

-- 1. PENGGUNA
CREATE TABLE pengguna (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    peran VARCHAR(50) NOT NULL,
    status_aktif BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. MASTER BAHAN
CREATE TABLE master_bahan (
    kode_bahan VARCHAR(20) PRIMARY KEY,
    nama_bahan VARCHAR(100) NOT NULL,
    satuan VARCHAR(20) NOT NULL,
    stok_minimum NUMERIC(12,3) NOT NULL DEFAULT 0,
    CONSTRAINT chk_bahan_stok_minimum CHECK (stok_minimum >= 0)
);

-- 3. BAHAN MASUK
CREATE TABLE bahan_masuk (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
    kode_bahan VARCHAR(20) NOT NULL,
    jumlah NUMERIC(12,3) NOT NULL,
    sumber VARCHAR(30) NOT NULL,
    no_lot VARCHAR(50),
    tgl_sangrai DATE,
    tgl_kedaluwarsa DATE,
    catatan TEXT,
    dicatat_oleh BIGINT NOT NULL,
    CONSTRAINT fk_bahan_masuk_master FOREIGN KEY (kode_bahan)
        REFERENCES master_bahan(kode_bahan) ON DELETE RESTRICT,
    CONSTRAINT fk_bahan_masuk_pengguna FOREIGN KEY (dicatat_oleh)
        REFERENCES pengguna(id) ON DELETE RESTRICT,
    CONSTRAINT chk_bahan_masuk_jumlah CHECK (jumlah > 0),
    CONSTRAINT chk_bahan_masuk_sumber
        CHECK (sumber IN ('hasil penepungan', 'pembelian'))
);

-- 4. MASTER KEMASAN
CREATE TABLE master_kemasan (
    kode_kemasan VARCHAR(20) PRIMARY KEY,
    nama_ukuran VARCHAR(100) NOT NULL,
    satuan VARCHAR(20) NOT NULL,
    stok_minimum NUMERIC(12,3) NOT NULL DEFAULT 0,
    CONSTRAINT chk_kemasan_stok_minimum CHECK (stok_minimum >= 0)
);

-- 5. KEMASAN MASUK
CREATE TABLE kemasan_masuk (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
    kode_kemasan VARCHAR(20) NOT NULL,
    jumlah NUMERIC(12,3) NOT NULL,
    catatan TEXT,
    dicatat_oleh BIGINT NOT NULL,
    FOREIGN KEY (kode_kemasan)
        REFERENCES master_kemasan(kode_kemasan) ON DELETE RESTRICT,
    FOREIGN KEY (dicatat_oleh)
        REFERENCES pengguna(id) ON DELETE RESTRICT,
    CONSTRAINT chk_kemasan_masuk_jumlah CHECK (jumlah > 0)
);

-- 6. MASTER LABEL
CREATE TABLE master_label (
    kode_label VARCHAR(20) PRIMARY KEY,
    nama_varian VARCHAR(100) NOT NULL,
    ukuran VARCHAR(50),
    stok_minimum NUMERIC(12,3) NOT NULL DEFAULT 0,
    CONSTRAINT chk_label_stok_minimum CHECK (stok_minimum >= 0)
);

-- 7. LABEL MASUK
CREATE TABLE label_masuk (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
    kode_label VARCHAR(20) NOT NULL,
    jumlah NUMERIC(12,3) NOT NULL,
    catatan TEXT,
    dicatat_oleh BIGINT NOT NULL,
    FOREIGN KEY (kode_label)
        REFERENCES master_label(kode_label) ON DELETE RESTRICT,
    FOREIGN KEY (dicatat_oleh)
        REFERENCES pengguna(id) ON DELETE RESTRICT,
    CONSTRAINT chk_label_masuk_jumlah CHECK (jumlah > 0)
);

-- 8. MASTER PERLENGKAPAN
CREATE TABLE master_perlengkapan (
    kode_perlengkapan VARCHAR(20) PRIMARY KEY,
    nama_perlengkapan VARCHAR(100) NOT NULL,
    kategori VARCHAR(50) NOT NULL,
    satuan VARCHAR(20) NOT NULL,
    stok_minimum NUMERIC(12,3) NOT NULL DEFAULT 0,
    CONSTRAINT chk_perlengkapan_kategori
        CHECK (kategori IN ('APD/higiene', 'pendukung produksi')),
    CONSTRAINT chk_perlengkapan_stok_minimum CHECK (stok_minimum >= 0)
);

-- 9. PERLENGKAPAN MASUK
CREATE TABLE perlengkapan_masuk (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
    kode_perlengkapan VARCHAR(20) NOT NULL,
    jumlah NUMERIC(12,3) NOT NULL,
    catatan TEXT,
    dicatat_oleh BIGINT NOT NULL,
    FOREIGN KEY (kode_perlengkapan)
        REFERENCES master_perlengkapan(kode_perlengkapan) ON DELETE RESTRICT,
    FOREIGN KEY (dicatat_oleh)
        REFERENCES pengguna(id) ON DELETE RESTRICT,
    CONSTRAINT chk_perlengkapan_masuk_jumlah CHECK (jumlah > 0)
);

-- 10. MASTER PRODUK
CREATE TABLE master_produk (
    kode_produk VARCHAR(20) PRIMARY KEY,
    nama_produk VARCHAR(100) NOT NULL,
    masa_simpan_hari INTEGER NOT NULL,
    CONSTRAINT chk_produk_masa_simpan CHECK (masa_simpan_hari > 0)
);

-- 11. BATCH PRODUKSI
CREATE TABLE batch_produksi (
    kode_batch VARCHAR(30) PRIMARY KEY,
    tanggal_produksi DATE NOT NULL,
    kode_produk VARCHAR(20) NOT NULL,
    jumlah_diproduksi NUMERIC(12,3) NOT NULL,
    jumlah_reject NUMERIC(12,3) NOT NULL DEFAULT 0,
    tanggal_expired DATE,
    status VARCHAR(30) NOT NULL DEFAULT 'selesai',
    pelaksana BIGINT NOT NULL,
    catatan TEXT,
    FOREIGN KEY (kode_produk)
        REFERENCES master_produk(kode_produk) ON DELETE RESTRICT,
    FOREIGN KEY (pelaksana)
        REFERENCES pengguna(id) ON DELETE RESTRICT,
    CONSTRAINT chk_batch_jumlah CHECK (jumlah_diproduksi > 0),
    CONSTRAINT chk_batch_reject
        CHECK (jumlah_reject >= 0 AND jumlah_reject <= jumlah_diproduksi)
);

-- 12. PEMAKAIAN MATERIAL BATCH
-- Tepat satu dari empat kode material harus diisi pada setiap baris.
CREATE TABLE pemakaian_material_batch (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kode_batch VARCHAR(30) NOT NULL,
    kode_bahan VARCHAR(20),
    kode_kemasan VARCHAR(20),
    kode_label VARCHAR(20),
    kode_perlengkapan VARCHAR(20),
    jumlah_terpakai NUMERIC(12,3) NOT NULL DEFAULT 0,
    jumlah_rusak NUMERIC(12,3) NOT NULL DEFAULT 0,
    FOREIGN KEY (kode_batch)
        REFERENCES batch_produksi(kode_batch) ON DELETE RESTRICT,
    FOREIGN KEY (kode_bahan)
        REFERENCES master_bahan(kode_bahan) ON DELETE RESTRICT,
    FOREIGN KEY (kode_kemasan)
        REFERENCES master_kemasan(kode_kemasan) ON DELETE RESTRICT,
    FOREIGN KEY (kode_label)
        REFERENCES master_label(kode_label) ON DELETE RESTRICT,
    FOREIGN KEY (kode_perlengkapan)
        REFERENCES master_perlengkapan(kode_perlengkapan) ON DELETE RESTRICT,
    CONSTRAINT chk_pemakaian_satu_material CHECK (
        num_nonnulls(kode_bahan, kode_kemasan, kode_label, kode_perlengkapan) = 1
    ),
    CONSTRAINT chk_pemakaian_jumlah CHECK (
        jumlah_terpakai >= 0 AND jumlah_rusak >= 0
        AND (jumlah_terpakai + jumlah_rusak) > 0
    )
);

-- 13. PRODUK KELUAR
CREATE TABLE produk_keluar (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
    kode_batch VARCHAR(30) NOT NULL,
    jumlah NUMERIC(12,3) NOT NULL,
    tujuan VARCHAR(30) NOT NULL,
    keterangan TEXT,
    dicatat_oleh BIGINT NOT NULL,
    FOREIGN KEY (kode_batch)
        REFERENCES batch_produksi(kode_batch) ON DELETE RESTRICT,
    FOREIGN KEY (dicatat_oleh)
        REFERENCES pengguna(id) ON DELETE RESTRICT,
    CONSTRAINT chk_produk_keluar_jumlah CHECK (jumlah > 0),
    CONSTRAINT chk_produk_keluar_tujuan
        CHECK (tujuan IN ('penjualan', 'sampel', 'hibah', 'rusak'))
);

-- 14. PENYESUAIAN STOK
CREATE TABLE penyesuaian_stok (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
    kode_bahan VARCHAR(20),
    kode_kemasan VARCHAR(20),
    kode_label VARCHAR(20),
    kode_perlengkapan VARCHAR(20),
    selisih NUMERIC(12,3) NOT NULL,
    alasan TEXT NOT NULL,
    dicatat_oleh BIGINT NOT NULL,
    FOREIGN KEY (kode_bahan)
        REFERENCES master_bahan(kode_bahan) ON DELETE RESTRICT,
    FOREIGN KEY (kode_kemasan)
        REFERENCES master_kemasan(kode_kemasan) ON DELETE RESTRICT,
    FOREIGN KEY (kode_label)
        REFERENCES master_label(kode_label) ON DELETE RESTRICT,
    FOREIGN KEY (kode_perlengkapan)
        REFERENCES master_perlengkapan(kode_perlengkapan) ON DELETE RESTRICT,
    FOREIGN KEY (dicatat_oleh)
        REFERENCES pengguna(id) ON DELETE RESTRICT,
    CONSTRAINT chk_penyesuaian_satu_item CHECK (
        num_nonnulls(kode_bahan, kode_kemasan, kode_label, kode_perlengkapan) = 1
    ),
    CONSTRAINT chk_penyesuaian_selisih CHECK (selisih <> 0),
    CONSTRAINT chk_penyesuaian_alasan CHECK (LENGTH(TRIM(alasan)) > 0)
);

-- 15. LOG AKTIVITAS
CREATE TABLE log_aktivitas (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    waktu TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    pengguna BIGINT,
    aksi VARCHAR(100) NOT NULL,
    data_lama JSONB,
    data_baru JSONB,
    FOREIGN KEY (pengguna)
        REFERENCES pengguna(id) ON DELETE SET NULL
);

-- ============================================================
-- OTOMATIS MENGHITUNG TANGGAL EXPIRED BATCH
-- tanggal_expired = tanggal_produksi + masa_simpan_hari
-- ============================================================
CREATE OR REPLACE FUNCTION hitung_expired_batch()
RETURNS TRIGGER AS $$
BEGIN
    SELECT NEW.tanggal_produksi + mp.masa_simpan_hari
      INTO NEW.tanggal_expired
      FROM master_produk AS mp
     WHERE mp.kode_produk = NEW.kode_produk;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_hitung_expired_batch
BEFORE INSERT OR UPDATE OF tanggal_produksi, kode_produk
ON batch_produksi
FOR EACH ROW
EXECUTE FUNCTION hitung_expired_batch();

-- ============================================================
-- VIEW STOK BAHAN
-- Stok = bahan masuk - pemakaian - rusak + penyesuaian.
-- ============================================================
CREATE VIEW v_stok_bahan AS
SELECT
    mb.kode_bahan,
    mb.nama_bahan,
    mb.satuan,
    mb.stok_minimum,
    COALESCE(masuk.total_masuk, 0)
      - COALESCE(pakai.total_pakai, 0)
      - COALESCE(pakai.total_rusak, 0)
      + COALESCE(selisih.total_penyesuaian, 0) AS stok_sekarang
FROM master_bahan AS mb
LEFT JOIN (
    SELECT kode_bahan, SUM(jumlah) AS total_masuk
    FROM bahan_masuk
    GROUP BY kode_bahan
) AS masuk ON masuk.kode_bahan = mb.kode_bahan
LEFT JOIN (
    SELECT kode_bahan,
           SUM(jumlah_terpakai) AS total_pakai,
           SUM(jumlah_rusak) AS total_rusak
    FROM pemakaian_material_batch
    WHERE kode_bahan IS NOT NULL
    GROUP BY kode_bahan
) AS pakai ON pakai.kode_bahan = mb.kode_bahan
LEFT JOIN (
    SELECT kode_bahan, SUM(selisih) AS total_penyesuaian
    FROM penyesuaian_stok
    WHERE kode_bahan IS NOT NULL
    GROUP BY kode_bahan
) AS selisih ON selisih.kode_bahan = mb.kode_bahan;

-- ============================================================
-- INDEX UNTUK PENCARIAN DAN FILTER DATA
-- ============================================================
CREATE INDEX idx_bahan_masuk_tanggal ON bahan_masuk(tanggal);
CREATE INDEX idx_kemasan_masuk_tanggal ON kemasan_masuk(tanggal);
CREATE INDEX idx_label_masuk_tanggal ON label_masuk(tanggal);
CREATE INDEX idx_perlengkapan_masuk_tanggal ON perlengkapan_masuk(tanggal);
CREATE INDEX idx_batch_tanggal ON batch_produksi(tanggal_produksi);
CREATE INDEX idx_batch_produk ON batch_produksi(kode_produk);
CREATE INDEX idx_pemakaian_batch ON pemakaian_material_batch(kode_batch);
CREATE INDEX idx_produk_keluar_batch ON produk_keluar(kode_batch);
CREATE INDEX idx_produk_keluar_tanggal ON produk_keluar(tanggal);
CREATE INDEX idx_log_waktu ON log_aktivitas(waktu);
CREATE INDEX idx_log_pengguna ON log_aktivitas(pengguna);

COMMIT;
