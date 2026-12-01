import { STORE_CONFIG } from "./store-config";
export const STORE_CONTACT = {
  address: process.env.NEXT_PUBLIC_STORE_ADDRESS || "",
  email: process.env.NEXT_PUBLIC_STORE_EMAIL || "",
  hours: process.env.NEXT_PUBLIC_STORE_HOURS || "",
  whatsappLabel: "+62 851-5648-2279",
  whatsappUrl: `https://wa.me/${STORE_CONFIG.whatsappNumber}`,
};
