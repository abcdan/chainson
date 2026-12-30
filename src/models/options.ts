export interface Options {
  autoRestore?: boolean | 'merge';
  repair?: boolean;
  history?: 'change' | number;
  initializeEmpty?: boolean;
  includeSuccess?: boolean;
}
