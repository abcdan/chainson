import * as fs from 'fs';
import { NoReadPermissions } from '../errors/file/no-read-permissions';
import { NoWritePermissions } from '../errors/file/no-write-permissions';
import { Options } from '../models/options';
import { createChainfile } from './default-chain';

export class FileValidator {
  constructor(private readonly file: string, private readonly options: Options) {}

  public prepare() {
    if (!fs.existsSync(this.file)) {
      this.initialize('wx');
      return;
    }
    this.checkAccess(fs.constants.R_OK, NoReadPermissions);
    this.checkAccess(fs.constants.W_OK, NoWritePermissions);
    const stats = fs.statSync(this.file);
    if (!stats.isFile()) throw new Error('Expected a regular chainfile');
    if (!stats.size && !this.options.autoRestore) {
      if (this.options.initializeEmpty === false) throw new Error('Empty chainfile');
      this.initialize('w');
    }
  }

  private initialize(flag: string) {
    fs.writeFileSync(this.file, createChainfile(this.options.includeSuccess), { flag, mode: 0o600 });
  }

  private checkAccess(mode: number, PermissionError: new () => Error) {
    try {
      fs.accessSync(this.file, mode);
    } catch {
      throw new PermissionError();
    }
  }
}
