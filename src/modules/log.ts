import { LogEntry, Options } from '../models/options';

export function log(options: Options, file: string, event: LogEntry['event'], error?: unknown) {
  if (!options.logger) return;
  const code = error instanceof Error ? (error as NodeJS.ErrnoException).code || error.name : undefined;
  try {
    const result = options.logger({
      timestamp: new Date().toISOString(),
      level: error ? 'error' : 'info',
      event,
      file,
      code,
    });
    Promise.resolve(result).catch(() => undefined);
  } catch {
    // Observers cannot change the outcome of a transaction.
  }
}
