import crypto from 'crypto';
import { BloomSnapshot } from './types';

export class BloomFilter {
  private readonly bits: Uint8Array;
  private readonly size: number;

  constructor(size: number) {
    this.size = size;
    this.bits = new Uint8Array(Math.ceil(size / 8));
  }

  static fromSnapshot(snapshot: BloomSnapshot): BloomFilter {
    const filter = new BloomFilter(snapshot.size);
    filter.bits.set(Buffer.from(snapshot.bits, 'base64'));
    return filter;
  }

  add(key: string): void {
    for (const pos of this.positions(key)) {
      this.setBit(pos);
    }
  }

  mightContain(key: string): boolean {
    for (const pos of this.positions(key)) {
      if (!this.getBit(pos)) {
        return false;
      }
    }
    return true;
  }

  snapshot(): BloomSnapshot {
    return {
      size: this.size,
      bits: Buffer.from(this.bits).toString('base64')
    };
  }

  private positions(key: string): number[] {
    const digest = crypto.createHash('sha256').update(key).digest();
    const p1 = digest.readUInt32BE(0) % this.size;
    const p2 = digest.readUInt32BE(4) % this.size;
    const p3 = digest.readUInt32BE(8) % this.size;
    const p4 = digest.readUInt32BE(12) % this.size;
    return [p1, p2, p3, p4];
  }

  private setBit(pos: number): void {
    const byteIndex = pos >> 3;
    const bitIndex = pos & 7;
    this.bits[byteIndex] |= 1 << bitIndex;
  }

  private getBit(pos: number): boolean {
    const byteIndex = pos >> 3;
    const bitIndex = pos & 7;
    return (this.bits[byteIndex] & (1 << bitIndex)) !== 0;
  }
}
