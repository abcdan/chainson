import { readFileSync } from 'fs';
import { Options } from './models/options';
import { join } from 'path';
import { Operations } from './modules/operations';
import { ChainQueue } from './modules/queue';
import { deserialize } from './modules/storage';
import { FileValidator } from './modules/validate-file';

class Chainson extends Operations {
  constructor(chainLocation = 'chainfile', output: string | Options = 'NORMAL') {
    const file = join(chainLocation + '.json');
    new FileValidator(file, typeof output === 'string' ? {} : output).prepare();
    const text = readFileSync(file, 'utf8');
    super(deserialize(text), new ChainQueue(file, text));
  }
}

export = Chainson;
