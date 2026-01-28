import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { LsmTree } from './engine';

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'lsm-engine-'));
}

function cleanup(dir: string) {
  fs.rmSync(dir, { recursive: true, force: true });
}

test('put/get round trip survives flush', () => {
  const dir = tempDir();
  const engine = new LsmTree({ dataDir: dir, memtableFlushBytes: 64 });
  engine.put('alpha', '1');
  engine.put('beta', '2');
  assert.strictEqual(engine.get('alpha'), '1');
  engine.flush();
  assert.strictEqual(engine.get('beta'), '2');
  cleanup(dir);
});

test('tombstones hide deleted keys', () => {
  const dir = tempDir();
  const engine = new LsmTree({ dataDir: dir });
  engine.put('session', 'live');
  engine.delete('session');
  assert.strictEqual(engine.get('session'), null);
  cleanup(dir);
});

test('wal replay restores unflushed writes', () => {
  const dir = tempDir();
  let engine = new LsmTree({ dataDir: dir });
  engine.put('user:1', 'alice');
  // simulate restart before flush
  engine = new LsmTree({ dataDir: dir });
  assert.strictEqual(engine.get('user:1'), 'alice');
  cleanup(dir);
});

test('compaction keeps newest versions and drops tombstones', () => {
  const dir = tempDir();
  const engine = new LsmTree({ dataDir: dir, memtableFlushBytes: 64, bloomBits: 128 });

  engine.put('a', 'v1');
  engine.put('b', 'v1');
  engine.flush();

  engine.put('a', 'v2');
  engine.delete('b');
  engine.flush();

  engine.compact();

  assert.strictEqual(engine.get('a'), 'v2');
  assert.strictEqual(engine.get('b'), null);
  const status = engine.status();
  assert.strictEqual(status.sstables.length, 1);
  cleanup(dir);
});
