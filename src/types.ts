export type Operation = 'put' | 'del';

export interface Entry {
  key: string;
  value: string | null;
  seq: number;
  tombstone: boolean;
}

export interface LsmOptions {
  dataDir?: string;
  memtableFlushBytes?: number;
  bloomBits?: number;
  walFile?: string;
}

export interface BloomSnapshot {
  size: number;
  bits: string; // base64-encoded bitset
}

export interface SSTableMeta {
  id: string;
  createdAt: string;
  count: number;
  minKey: string;
  maxKey: string;
  bloom: BloomSnapshot;
}

export interface ManifestData {
  nextSeq: number;
  sstables: SSTableMeta[];
}
