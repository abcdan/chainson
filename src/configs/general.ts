// Change only when the on-disk format changes. Patch releases must keep
// creating databases readable by earlier clients of the same format.
export const general = { version: '2.0.0' } as const;
