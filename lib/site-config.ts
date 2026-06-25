import { STORE_CONFIG } from "./store-config";

export const siteConfig = {
  name: STORE_CONFIG.brandName,
  siteName: STORE_CONFIG.siteName,
  url: (process.env.NEXT_PUBLIC_APP_URL || STORE_CONFIG.defaultSiteUrl).replace(/\/$/, ""),
  description: STORE_CONFIG.description,
};
