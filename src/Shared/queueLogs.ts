export const QUEUE_LOG_LIMIT = 120;
export const QUEUE_LOG_ENTRY_LIMIT = 2048;
export const QUEUE_LOG_CHAR_LIMIT = 32 * 1024;

export function limitQueueText(text: string, limit = QUEUE_LOG_ENTRY_LIMIT): string {
  return text.length > limit ? `…${text.slice(-(limit - 1))}` : text;
}

// Bound entries AND text size: one process message may contain thousands of lines.
export function boundQueueLogs(log: readonly string[]): string[] {
  const result: string[] = [];
  let remaining = QUEUE_LOG_CHAR_LIMIT;
  for (let i = log.length - 1; i >= Math.max(0, log.length - QUEUE_LOG_LIMIT) && remaining > 1; i--) {
    const line = limitQueueText(String(log[i]), Math.min(QUEUE_LOG_ENTRY_LIMIT, remaining - 1));
    result.push(line);
    remaining -= line.length + 1;
  }
  return result.reverse();
}
