#!/usr/bin/env node
import path from 'path';
import { LsmTree } from './engine';

function usage(): void {
  console.log(`lsm-tree-storage-engine

Commands:
  put <key> <value>     Insert or update a key
  get <key>             Fetch latest value
  del <key>             Tombstone a key
  flush                 Force memtable flush to SSTable
  compact               Merge SSTables and drop tombstones
  status                Print engine metadata
  demo                  Run a small scenario

Options:
  --data <path>         Data directory (default: ./data)
`);
}

function resolveDataDir(args: string[]): { dataDir: string; trimmed: string[] } {
  const dataFlagIndex = args.indexOf('--data');
  if (dataFlagIndex === -1) {
    return { dataDir: path.join(process.cwd(), 'data'), trimmed: args };
  }
  if (dataFlagIndex === args.length - 1) {
    throw new Error('--data flag requires a value');
  }
  const dataDir = args[dataFlagIndex + 1];
  const trimmed = args.slice(0, dataFlagIndex).concat(args.slice(dataFlagIndex + 2));
  return { dataDir, trimmed };
}

async function main() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.length === 0 || rawArgs.includes('-h') || rawArgs.includes('--help')) {
    usage();
    return;
  }

  const { dataDir, trimmed } = resolveDataDir(rawArgs);
  const [command, ...rest] = trimmed;

  const engine = new LsmTree({ dataDir });

  switch (command) {
    case 'put': {
      const [key, ...valueParts] = rest;
      if (!key || valueParts.length === 0) {
        console.error('put requires <key> and <value>');
        process.exit(1);
      }
      const value = valueParts.join(' ');
      engine.put(key, value);
      console.log(`✔ stored ${key}`);
      break;
    }
    case 'get': {
      const [key] = rest;
      if (!key) {
        console.error('get requires <key>');
        process.exit(1);
      }
      const value = engine.get(key);
      if (value === null) {
        console.log('(nil)');
      } else {
        console.log(value);
      }
      break;
    }
    case 'del': {
      const [key] = rest;
      if (!key) {
        console.error('del requires <key>');
        process.exit(1);
      }
      engine.delete(key);
      console.log(`✖ tombstoned ${key}`);
      break;
    }
    case 'flush': {
      engine.flush();
      console.log('✔ flushed memtable to SSTable');
      break;
    }
    case 'compact': {
      engine.compact();
      console.log('✔ compaction completed');
      break;
    }
    case 'status': {
      console.log(JSON.stringify(engine.status(), null, 2));
      break;
    }
    case 'demo': {
      engine.put('user:1', 'alice');
      engine.put('user:2', 'bob');
      engine.put('user:3', 'carol');
      engine.delete('user:2');
      engine.flush();
      console.log('After flush:');
      console.log(JSON.stringify(engine.status(), null, 2));
      console.log('user:1 ->', engine.get('user:1'));
      console.log('user:2 ->', engine.get('user:2'));
      console.log('Compacting...');
      engine.compact();
      console.log(JSON.stringify(engine.status(), null, 2));
      break;
    }
    default:
      usage();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
