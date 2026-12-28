// Transaksi Serializable bisa ditolak kalau ada input bersamaan, jadi dicoba ulang
export async function ulangiJikaBentrok<T>(kerja: () => Promise<T>): Promise<T> {
  for (let percobaan = 1; ; percobaan++) {
    try {
      return await kerja();
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (percobaan >= 3 || (code !== 'P2034' && code !== 'P2002')) throw error;
    }
  }
}
