const COLOR_CODE_MAP: Record<string, string> = {
  black: "BLK",
  white: "WHT",
  gray: "GRY",
  grey: "GRY",
  red: "RED",
  blue: "BLU",
  green: "GRN",
  brown: "BRN",
  navy: "NVY",
  pink: "PNK",
  cream: "CRM",
  beige: "BGE",
  ivory: "IVR",
  gold: "GLD",
  silver: "SLV",
  camel: "CML",
  tan: "TAN",
  orange: "ORG",
  yellow: "YLW",
  purple: "PRP",
};

export function colorToSkuSuffix(color: string): string {
  const cleaned = color.replace(/[^a-zA-Z\s]/g, "").trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "XXX";
  if (words.length > 1) return words.map((w) => w[0]).join("").toUpperCase();
  const word = words[0];
  const mapped = COLOR_CODE_MAP[word.toLowerCase()];
  return mapped ?? word.slice(0, 3).toUpperCase();
}

export function buildVariantSku(modelSku: string, color: string): string {
  return `${modelSku}-${colorToSkuSuffix(color)}`;
}
