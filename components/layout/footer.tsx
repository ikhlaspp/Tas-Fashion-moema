import Link from "next/link";
import Image from "next/image";
import { MapPin, MessageCircle, Mail, Clock3, ArrowUpRight } from "lucide-react";
import { STORE_CONTACT } from "@/lib/store-contact";
export default function Footer() {
  return <footer id="informasi-toko" className="border-t border-neutral-800 bg-primary pt-12 pb-6 text-white"><div className="container">
    <div className="grid gap-10 pb-10 md:grid-cols-2 lg:grid-cols-[1.3fr_.8fr_1.2fr]">
      <div><Image src="/MOEMA-Logo.png" alt="MOEMA" width={100} height={68} className="mb-5 h-auto w-20 brightness-0 invert" /><p className="max-w-sm text-sm leading-7 text-neutral-300">Tas pilihan untuk menemani aktivitas Anda. Temukan model, warna, dan ukuran yang sesuai dengan gaya sehari-hari.</p><Link href="/tentang" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4">Kenali MOEMA <ArrowUpRight className="h-4 w-4" /></Link></div>
      <div><h2 className="mb-4 text-xs font-semibold uppercase tracking-[.2em]">Jelajahi</h2><ul className="space-y-1 text-sm text-neutral-300">{[["Koleksi tas","/catalog"],["Pesanan saya","/orders"],["Panduan belanja","/bantuan"],["Syarat dan ketentuan","/terms"],["Kebijakan privasi","/privacy"],["Kebijakan kuki","/cookie-policy"]].map(([name,href]) => <li key={href}><Link className="inline-flex min-h-10 items-center hover:text-white" href={href}>{name}</Link></li>)}</ul></div>
      <div><h2 className="mb-5 text-xs font-semibold uppercase tracking-[.2em]">Informasi &amp; kontak</h2><address className="space-y-5 text-sm not-italic text-neutral-300">
        <div className="flex gap-3"><MapPin className="mt-1 h-4 w-4 shrink-0" /><div><p className="mb-1 font-medium text-white">Alamat toko</p>{STORE_CONTACT.address ? <p className="leading-6">{STORE_CONTACT.address}</p> : <a href={STORE_CONTACT.whatsappUrl + "?text=" + encodeURIComponent("Halo MOEMA, saya ingin mengetahui alamat toko.")} target="_blank" rel="noopener noreferrer" className="leading-6 underline underline-offset-4">Hubungi kami untuk informasi alamat.</a>}</div></div>
        <div className="flex items-center gap-3"><MessageCircle className="h-4 w-4 shrink-0" /><a href={STORE_CONTACT.whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center hover:text-white">WhatsApp {STORE_CONTACT.whatsappLabel}</a></div>
        {STORE_CONTACT.email && <div className="flex items-center gap-3"><Mail className="h-4 w-4 shrink-0" /><a className="break-all hover:text-white" href={"mailto:" + STORE_CONTACT.email}>{STORE_CONTACT.email}</a></div>}
        <div className="flex gap-3"><Clock3 className="mt-1 h-4 w-4 shrink-0" /><p className="leading-6">{STORE_CONTACT.hours || "Tanyakan jam layanan melalui WhatsApp."}</p></div>
      </address></div>
    </div><div className="flex flex-wrap justify-between gap-3 border-t border-neutral-700 pt-6 text-xs text-neutral-400"><p>© {new Date().getFullYear()} MOEMA. Hak cipta dilindungi.</p><p>Bahasa Indonesia · Rupiah (IDR)</p></div>
  </div></footer>;
}
