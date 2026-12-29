/**
 * The backend formats every task key as `T-%03d`. Matching only that shape keeps words such as
 * `SHA-256` in a comment from being shown as a task.
 */
const TASK_KEY_REGEX = /\bT-\d{3,}\b/;

/** First task key mentioned in the given texts, in order. */
export function extractTaskKey(...texts: (string | null | undefined)[]): string | null {
  for (const text of texts) {
    const match = text ? TASK_KEY_REGEX.exec(text) : null;
    if (match) {
      return match[0];
    }
  }
  return null;
}
