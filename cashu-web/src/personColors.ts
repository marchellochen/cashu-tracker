// Muted tones that sit well on the cream and forest palette. They are only ever
// used for the small dots that tell people apart, never as text or a fill.
const PERSON_COLORS = [
  "#2f4a3a",
  "#d9755f",
  "#c9a227",
  "#5b7c99",
  "#8a5a83",
  "#6b8e5a",
  "#b5651d",
  "#4a6670",
];

export function personColor(index: number): string {
  return PERSON_COLORS[index % PERSON_COLORS.length];
}
