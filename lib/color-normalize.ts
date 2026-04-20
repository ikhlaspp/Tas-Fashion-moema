export const COLOR_ALIASES: Record<string, string> = {
  coffe: "Coffee",
  grey: "Gray",
  anggola: "Angola",
  cappucino: "Cappuccino",
  ligth: "Light",
  chocolate: "Chocolate",
};

function titleCaseWord(word: string): string {
  if (!word) return word;
  return word[0].toUpperCase() + word.slice(1).toLowerCase();
}

function applyAlias(word: string): string {
  const lower = word.toLowerCase();
  return COLOR_ALIASES[lower] ?? titleCaseWord(word);
}

export function normalizeColor(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "";
  return cleaned
    .split(" ")
    .map(applyAlias)
    .join(" ");
}

export function colorFromFolder(folderName: string, modelFirstWord: string): string {
  // Normalize hyphens/underscores to spaces to handle both "Hazel Gold" and "hazel-gold" formats
  const cleaned = folderName.trim().replace(/[-_]/g, " ").replace(/\s+/g, " ");
  const lowerFolder = cleaned.toLowerCase();
  const lowerModel = modelFirstWord.trim().toLowerCase();
  const stripped = lowerFolder.startsWith(lowerModel + " ")
    ? cleaned.slice(lowerModel.length).trim()
    : cleaned;
  return normalizeColor(stripped);
}
