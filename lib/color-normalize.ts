export const COLOR_ALIASES: Record<string, string> = {
  coffe: "Coffee",
  grey: "Gray",
  anggola: "Angola",
  cappucino: "Cappuccino",
  ligth: "Light",
  chocolate: "Chocolate",
};

export function normalizeColor(_raw: string): string {
  throw new Error("not implemented");
}

export function colorFromFolder(_folderName: string, _modelFirstWord: string): string {
  throw new Error("not implemented");
}
