const labels: Record<string, string> = {
  "New Arrivals": "Koleksi Baru", "Totes": "Tas Jinjing", "Shoulder Bags": "Tas Bahu", "Crossbody": "Tas Selempang", "Mini Bags": "Tas Mini", "Clutches": "Tas Genggam", "Backpacks": "Ransel", "Sale": "Promo",
  "Black": "Hitam", "Brown": "Cokelat", "Cream": "Krem", "Olive": "Hijau Zaitun", "White": "Putih", "Gray": "Abu-abu",
  "The MOEMA Collection": "Koleksi MOEMA", "MOEMA / NEW COLLECTION": "MOEMA / KOLEKSI BARU", "Everyday Totes": "Tas Jinjing Harian", "Small Essentials": "Tas Mini Pilihan", "Designed for your everyday": "Untuk aktivitas sehari-hari", "Explore the mini collection": "Temukan koleksi tas mini",
};
export function displayLabel(value: string | null | undefined) {
  if (!value) return "";
  const clean = value.replace(/\s*[—–-]\s*demo\b/gi, "");
  return labels[clean] ?? clean;
}
