import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Lanjut Pemesanan",
  description: "Lengkapi pesanan MOEMA dan alamat pengiriman Anda.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function CheckoutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
