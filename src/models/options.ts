export interface Options {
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
