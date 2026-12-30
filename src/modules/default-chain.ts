import { general } from '../configs/general';

export function createChainfile(includeSuccess = true): string {
  const now = new Date();
  return JSON.stringify({
    version: general.version,
    createdAt: now,
    updatedAt: now,
    chain: includeSuccess ? { chainsuccess: true } : {},
  });
}
