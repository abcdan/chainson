export interface Chainfile {
  // Snapshot format, independent of the installed package patch version.
  version: string;
  paths?: boolean;
  encoding?: 'maps-v1';
  // The chain itself, containing all data
  chain: Map<string, any>;
  // The timestamp the chain got created
  createdAt?: Date;
  //  The timestamp the chain was last updated
  updatedAt: Date;
  // The transactions that happened within the chain for undoing
  history?: string[];
}

export type ChainDocument = Omit<Chainfile, 'chain'> & { chain: Record<string, unknown> };
