/** The Discovery wire contract counts Unicode code points and spaces between segments. */
export function codePoints(text: string): number {
  let count = 0;
  for (const _point of text) count++;
  return count;
}

export function transcriptLength(
  text: string | null,
  segments: ReadonlyArray<{ text: string }>,
): number {
  if (text !== null) return codePoints(text);
  return segments.reduce(
    (sum, segment) => sum + codePoints(segment.text),
    Math.max(0, segments.length - 1),
  );
}
