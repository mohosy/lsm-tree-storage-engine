import fs from 'fs';
import path from 'path';
import { BloomFilter } from './bloom';
import { Entry, SSTableMeta } from './types';

export class SSTable {
  private readonly dataPath: string;
  private readonly index: Map<string, number>;
  private readonly bloom: BloomFilter;
  private cache?: string;

  private constructor(rootDir: string, meta: SSTableMeta, index: Map<string, number>) {
    this.dataPath = path.join(rootDir, 'sstables', `${meta.id}.data`);
    this.index = index;
    this.bloom = BloomFilter.fromSnapshot(meta.bloom);
    this.meta = meta;
  }

  readonly meta: SSTableMeta;

  static create(rootDir: string, id: string, entries: Entry[], bloomBits: number): SSTable {
    const sstableDir = path.join(rootDir, 'sstables');
    fs.mkdirSync(sstableDir, { recursive: true });

    const dataPath = path.join(sstableDir, `${id}.data`);
    const indexPath = path.join(sstableDir, `${id}.index.json`);
    const metaPath = path.join(sstableDir, `${id}.meta.json`);

    const sorted = [...entries].sort((a, b) => a.key.localeCompare(b.key));
    const bloom = new BloomFilter(bloomBits);
    const index: Record<string, number> = {};

    const fd = fs.openSync(dataPath, 'w');
    let offset = 0;
    for (const entry of sorted) {
      const line = JSON.stringify(entry) + '\n';
      const bytes = Buffer.byteLength(line, 'utf8');
      fs.writeSync(fd, line, undefined, 'utf8');
      index[entry.key] = offset;
      offset += bytes;
      bloom.add(entry.key);
    }
    fs.closeSync(fd);

    const meta: SSTableMeta = {
      id,
      createdAt: new Date().toISOString(),
      count: sorted.length,
      minKey: sorted[0]?.key ?? '',
      maxKey: sorted[sorted.length - 1]?.key ?? '',
      bloom: bloom.snapshot()
    };

    fs.writeFileSync(indexPath, JSON.stringify(index), 'utf8');
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf8');

    return SSTable.load(rootDir, meta);
  }

  static load(rootDir: string, meta: SSTableMeta): SSTable {
    const indexPath = path.join(rootDir, 'sstables', `${meta.id}.index.json`);
    const indexContent = fs.readFileSync(indexPath, 'utf8');
    const indexObj = JSON.parse(indexContent) as Record<string, number>;
    const index = new Map<string, number>(Object.entries(indexObj));
    return new SSTable(rootDir, meta, index);
  }

  get(key: string): Entry | null {
    if (!this.bloom.mightContain(key)) return null;
    const offset = this.index.get(key);
    if (offset === undefined) return null;
    const line = this.readLine(offset);
    return line ? (JSON.parse(line) as Entry) : null;
  }

  entries(): Entry[] {
    const content = fs.readFileSync(this.dataPath, 'utf8');
    return content
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Entry);
  }

  private readLine(offset: number): string | null {
    if (!this.cache) {
      this.cache = fs.readFileSync(this.dataPath, 'utf8');
    }
    const newlineIndex = this.cache.indexOf('\n', offset);
    if (newlineIndex === -1) {
      return this.cache.slice(offset);
    }
    return this.cache.slice(offset, newlineIndex);
  }
}
