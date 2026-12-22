/** Splits text into words on runs of whitespace, ignoring leading/trailing space. */
export function splitWords(text: string): string[] {
  return text.split(/\s+/).filter((word) => word.length > 0);
}
