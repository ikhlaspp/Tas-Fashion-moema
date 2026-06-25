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
  siteName: "MOEMA Collection",
  domain: "www.moemacollection.com",
  defaultSiteUrl: "https://www.moemacollection.com",
  description: "Discover premium fashion bags by MOEMA. Elegant silhouettes, refined details, and a curated collection for modern women.",
  whatsappNumber: "6285156482279",
  whatsappWelcomeText: "Halo MOEMA, saya ingin konfirmasi pesanan:",
  categories: ["Totes", "Shoulder Bags", "Crossbody", "Mini Bags", "Clutches", "Backpacks"],
};
