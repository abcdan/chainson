export interface Options {
  /** Optional for compatibility with 1.2 callers. All databases use JSON Lines. */
  format?: 'jsonl';
  /** Interpret dotted strings as paths. Existing literal keys always win. */
  paths?: boolean;
  logger?: (entry: LogEntry) => void;
  undoLimit?: number;
  autoRestore?: boolean;
  repair?: boolean;
  history?: 'change' | number;
  includeSuccess?: boolean;
}

export interface LogEntry {
  timestamp: string;
  level: 'info' | 'error';
  event: 'open' | 'migrate' | 'write' | 'restore';
  file: string;
  code?: string;
}
