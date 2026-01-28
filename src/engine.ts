import fs from 'fs';
import path from 'path';
import { MemTable } from './memtable';
import { WriteAheadLog } from './wal';
import { SSTable } from './sstable';
import { Manifest } from './manifest';
import { Entry, LsmOptions } from './types';

const DEFAULT_MEMTABLE_BYTES = 256 * 1024; // 256 KB
const DEFAULT_BLOOM_BITS = 4096;

export class LsmTree {
  private readonly dataDir: string;
  private readonly memtable: MemTable;
  private readonly wal: WriteAheadLog;
  private readonly manifest: Manifest;
  private sstables: SSTable[] = [];
  private readonly bloomBits: number;

  constructor(options: LsmOptions = {}) {
    this.dataDir = options.dataDir ?? path.join(process.cwd(), 'data');
    this.bloomBits = options.bloomBits ?? DEFAULT_BLOOM_BITS;
    const walPath = options.walFile ?? path.join(this.dataDir, 'wal.log');
    const memtableLimit = options.memtableFlushBytes ?? DEFAULT_MEMTABLE_BYTES;

    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(path.join(this.dataDir, 'sstables'), { recursive: true });

    this.memtable = new MemTable(memtableLimit);
    this.manifest = new Manifest(path.join(this.dataDir, 'manifest.json'));
    this.wal = new WriteAheadLog(walPath);
    this.loadSSTables();
    this.replayWal();
  }

  put(key: string, value: string): void {
    const seq = this.manifest.allocateSeq();
    const entry: Entry = { key, value, seq, tombstone: false };
    this.wal.append(entry);
    this.memtable.set(key, value, seq);
    if (this.memtable.isFull()) {
      this.flush();
    }
  }

  delete(key: string): void {
    const seq = this.manifest.allocateSeq();
    const entry: Entry = { key, value: null, seq, tombstone: true };
    this.wal.append(entry);
    this.memtable.delete(key, seq);
    if (this.memtable.isFull()) {
      this.flush();
    }
  }

  get(key: string): string | null {
    const inMem = this.memtable.get(key);
    if (inMem) {
      return inMem.tombstone ? null : inMem.value ?? null;
    }
    for (const table of this.sstables) {
      const entry = table.get(key);
      if (!entry) continue;
      return entry.tombstone ? null : entry.value;
    }
    return null;
  }

  flush(): void {
    const entries = this.memtable.entriesSorted();
    if (entries.length === 0) return;
    const id = `sst-${entries[entries.length - 1].seq}`;
    const table = SSTable.create(this.dataDir, id, entries, this.bloomBits);
    this.manifest.addSSTable(table.meta);
    this.sstables = [table, ...this.sstables];
    this.memtable.clear();
    this.wal.reset();
  }

  compact(): void {
    // ensure on-disk state is current
    if (this.memtable.entriesSorted().length > 0) {
      this.flush();
    }
    if (this.sstables.length < 2) return;

    const latestByKey = new Map<string, Entry>();
    for (const table of this.sstables) {
      for (const entry of table.entries()) {
        const current = latestByKey.get(entry.key);
        if (!current || entry.seq > current.seq) {
          latestByKey.set(entry.key, entry);
        }
      }
    }

    const merged = Array.from(latestByKey.values())
      .filter((e) => !e.tombstone)
      .sort((a, b) => a.key.localeCompare(b.key));

    const newId = `sst-compact-${Date.now()}`;
    const compacted = SSTable.create(this.dataDir, newId, merged, this.bloomBits);

    // remove old files
    for (const table of this.sstables) {
      const base = path.join(this.dataDir, 'sstables', table.meta.id);
      for (const ext of ['.data', '.index.json', '.meta.json']) {
        const file = `${base}${ext}`;
        if (fs.existsSync(file)) {
          fs.unlinkSync(file);
        }
      }
    }

    this.sstables = [compacted];
    this.manifest.replaceSSTables([compacted.meta]);
  }

  status() {
    return {
      memtableEntries: this.memtable.entriesSorted().length,
      sstables: this.sstables.map((s) => ({ id: s.meta.id, count: s.meta.count })),
      dataDir: this.dataDir
    };
  }

  private replayWal(): void {
    const entries = this.wal.replay();
    for (const entry of entries) {
      if (entry.tombstone) {
        this.memtable.delete(entry.key, entry.seq);
      } else if (entry.value !== null) {
        this.memtable.set(entry.key, entry.value, entry.seq);
      }
    }
  }

  private loadSSTables(): void {
    const metas = this.manifest.list();
    this.sstables = metas.map((meta) => SSTable.load(this.dataDir, meta));
  }
}
