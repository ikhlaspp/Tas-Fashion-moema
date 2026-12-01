import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Keranjang Belanja",
  description: "Tinjau barang di keranjang sebelum melanjutkan pesanan.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function CartLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
