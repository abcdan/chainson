export interface Options {
  undoLimit?: number;
  autoRestore?: boolean | 'merge';
  repair?: boolean;
  history?: 'change' | number;
  initializeEmpty?: boolean;
  includeSuccess?: boolean;
}
