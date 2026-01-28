import fs from 'fs';
import path from 'path';
import { Entry } from './types';

export class WriteAheadLog {
  constructor(private readonly logPath: string) {
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    if (!fs.existsSync(logPath)) {
      fs.writeFileSync(logPath, '', 'utf8');
    }
  }

  append(entry: Entry): void {
    fs.appendFileSync(this.logPath, JSON.stringify(entry) + '\n', 'utf8');
  }

  replay(): Entry[] {
    if (!fs.existsSync(this.logPath)) return [];
    const lines = fs.readFileSync(this.logPath, 'utf8').split('\n').filter(Boolean);
    return lines.map((line) => JSON.parse(line) as Entry);
  }

  reset(): void {
    fs.writeFileSync(this.logPath, '', 'utf8');
  }
}
