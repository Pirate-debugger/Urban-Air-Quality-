/**
 * Extracts a safe display error message while falling back when non-Error values are thrown.
 */
export function getErrorMessage(error: unknown, fallbackMessage: string): string {
  return error instanceof Error && error.message.length > 0 ? error.message : fallbackMessage;
}
