import fs from 'fs';
import path from 'path';
import { ManifestData, SSTableMeta } from './types';

export class Manifest {
  private data: ManifestData;

  constructor(private readonly manifestPath: string) {
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    if (fs.existsSync(manifestPath)) {
      const raw = fs.readFileSync(manifestPath, 'utf8');
      this.data = JSON.parse(raw) as ManifestData;
    } else {
      this.data = { nextSeq: 1, sstables: [] };
      this.persist();
    }
  }

  allocateSeq(): number {
    const seq = this.data.nextSeq;
    this.data.nextSeq += 1;
    this.persist();
    return seq;
  }

  addSSTable(meta: SSTableMeta): void {
    // newest first
    this.data.sstables = [meta, ...this.data.sstables];
    this.persist();
  }

  replaceSSTables(metas: SSTableMeta[]): void {
    this.data.sstables = metas;
    this.persist();
  }

  dropSSTables(ids: Set<string>): void {
    this.data.sstables = this.data.sstables.filter((m) => !ids.has(m.id));
    this.persist();
  }

  list(): SSTableMeta[] {
    return [...this.data.sstables];
  }

  persist(): void {
    fs.writeFileSync(this.manifestPath, JSON.stringify(this.data, null, 2), 'utf8');
  }
}
