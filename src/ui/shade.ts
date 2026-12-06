function mix(hex: string, target: number, amount: number): string {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const channel = (shift: number): number => {
    const base = (value >> shift) & 255;
    return Math.round(base + (target - base) * amount);
  };
  return `#${[channel(16), channel(8), channel(0)].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

export const darken = (hex: string, amount: number): string => mix(hex, 0, amount);

export const lighten = (hex: string, amount: number): string => mix(hex, 255, amount);

export function isDark(hex: string): boolean {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.3;
}
