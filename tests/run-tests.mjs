import { build } from 'vite';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const outDir = mkdtempSync(join(tmpdir(), 'agrolink-tests-'));

try {
  await build({
    logLevel: 'error',
    ssr: {
      noExternal: true,
    },
    build: {
      ssr: resolve('tests/services.test.ts'),
      outDir,
      emptyOutDir: true,
      target: 'node22',
      rollupOptions: {
        output: {
          entryFileNames: 'services.test.mjs',
        },
      },
    },
  });

  const result = spawnSync(
    process.execPath,
    ['--test', join(outDir, 'services.test.mjs')],
    { stdio: 'inherit' }
  );
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
