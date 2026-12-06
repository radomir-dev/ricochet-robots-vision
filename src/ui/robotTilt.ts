const SEED = Math.random() * 360;

function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i += 1) value = Math.imul(value ^ text.charCodeAt(i), 16777619) >>> 0;
  return value;
}

/** A stable angle per robot for the life of the page, as if a hand set each piece down. */
export function tokenTiltFor(colour: string): number {
  return Math.round((hash(colour) % 360) + SEED) % 360;
}
