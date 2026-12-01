export interface StoreConfig {
  brandName: string;
  siteName: string;
  domain: string;
  defaultSiteUrl: string;
  description: string;
  whatsappNumber: string;
  whatsappWelcomeText: string;
  categories: string[];
}

export const STORE_CONFIG: StoreConfig = {
  brandName: "MOEMA",
  siteName: "Koleksi MOEMA",
  domain: "www.moemacollection.com",
  defaultSiteUrl: "https://www.moemacollection.com",
  description: "Temukan koleksi tas MOEMA untuk aktivitas sehari-hari. Pilih model dan warna yang sesuai dengan gaya Anda.",
  whatsappNumber: "6285156482279",
  whatsappWelcomeText: "Halo MOEMA, saya ingin konfirmasi pesanan:",
  categories: ["Totes", "Shoulder Bags", "Crossbody", "Mini Bags", "Clutches", "Backpacks"],
};
