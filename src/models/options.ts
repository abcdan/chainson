export interface Options {
  /** JSONL holds an exclusive writer lock until close. JSON remains the default. */
  format?: 'json' | 'jsonl';
  /** Interpret dotted strings as paths. Existing literal keys always win. */
  paths?: boolean;
  logger?: (entry: LogEntry) => void;
  undoLimit?: number;
  autoRestore?: boolean | 'merge';
  repair?: boolean;
  history?: 'change' | number;
  initializeEmpty?: boolean;
  includeSuccess?: boolean;
}

export interface LogEntry {
  timestamp: string;
  level: 'info' | 'error';
  event: 'open' | 'repair' | 'write' | 'restore';
  file: string;
  code?: string;
}
