import { constants } from 'fs';
import { NoReadPermissions } from '../errors/file/no-read-permissions';
import { NoWritePermissions } from '../errors/file/no-write-permissions';
import { access, read, optionalStat } from './io';

function* checkAccess(file: string, mode: number, PermissionError: new () => Error) {
  try {
    yield* access(file, mode);
  } catch {
    throw new PermissionError();
  }
}

export function* readDatabase(file: string) {
  const stats = yield* optionalStat(file);
  if (!stats) return undefined;
  if (!stats.isFile()) throw new Error('Expected a regular chainfile');
  yield* checkAccess(file, constants.R_OK, NoReadPermissions);
  yield* checkAccess(file, constants.W_OK, NoWritePermissions);
  return yield* read(file);
}
