import { redirect } from 'next/navigation';

export default function ProdukKeluarRedirectPage() {
  redirect('/produk?tab=keluar');
}
