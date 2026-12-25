import { execFileSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

rmSync('dist', { recursive: true, force: true });
const tsc = fileURLToPath(import.meta.resolve('typescript/bin/tsc'));
execFileSync(process.execPath, [tsc], { stdio: 'inherit' });
cpSync('src/static', 'dist', { recursive: true });
cpSync('src/_locales', 'dist/_locales', { recursive: true });
