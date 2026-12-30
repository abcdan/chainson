import { constants } from 'fs';
import { NoReadPermissions } from '../errors/file/no-read-permissions';
import { NoWritePermissions } from '../errors/file/no-write-permissions';
import { Options } from '../models/options';
import { createChainfile } from './default-chain';
import { access, create, read, stat } from './io';
import { locked } from './lock';
import { storeToDisk } from './storage';

export class FileValidator {
  constructor(
    private readonly file: string,
    private readonly options: Options,
  ) {}

  public *prepare() {
    const file = this.file;
    let stats;
    try {
      stats = yield* stat(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const fresh = createChainfile(this.options.includeSuccess);
      yield* locked(file, () => create(file, fresh));
      return fresh;
    }
    if (!stats.isFile()) throw new Error('Expected a regular chainfile');
    yield* this.checkAccess(constants.R_OK, NoReadPermissions);
    yield* this.checkAccess(constants.W_OK, NoWritePermissions);
    const text = yield* read(file);
    if (text || this.options.autoRestore) return text;
    if (this.options.initializeEmpty === false) throw new Error('Empty chainfile');
    const initial = createChainfile(this.options.includeSuccess);
    yield* storeToDisk(file, initial, text, this.options, true);
    return initial;
  }

  private *checkAccess(mode: number, PermissionError: new () => Error) {
    try {
      yield* access(this.file, mode);
    } catch {
      throw new PermissionError();
    }
  }
}
