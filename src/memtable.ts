import { Entry } from './types';

export class MemTable {
  private table = new Map<string, Entry>();
  private bytes = 0;

  constructor(private readonly maxBytes: number) {}

  get(key: string): Entry | undefined {
    return this.table.get(key);
  }

  set(key: string, value: string, seq: number): void {
    const next: Entry = { key, value, seq, tombstone: false };
    const delta = this.deltaSize(next, this.table.get(key));
    this.bytes += delta;
    this.table.set(key, next);
  }

  delete(key: string, seq: number): void {
    const next: Entry = { key, value: null, seq, tombstone: true };
    const delta = this.deltaSize(next, this.table.get(key));
    this.bytes += delta;
    this.table.set(key, next);
  }

  isFull(): boolean {
    return this.bytes >= this.maxBytes;
  }

  entriesSorted(): Entry[] {
    return Array.from(this.table.values()).sort((a, b) => a.key.localeCompare(b.key));
  }

  clear(): void {
    this.table.clear();
    this.bytes = 0;
  }

  private deltaSize(next: Entry, current?: Entry): number {
    const nextSize = this.entrySize(next);
    const currentSize = current ? this.entrySize(current) : 0;
    return nextSize - currentSize;
  }

  private entrySize(entry: Entry): number {
    const keyBytes = Buffer.byteLength(entry.key, 'utf8');
    const valueBytes = entry.value ? Buffer.byteLength(entry.value, 'utf8') : 0;
    // add small overhead to approximate object metadata
    return keyBytes + valueBytes + 16;
  }
}
