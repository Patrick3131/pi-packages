export function successResult<T extends object>({ text, details }: { text: string; details: T }) {
  return { text, details, isError: false };
}
