import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function build(output) {
    const tsc = fileURLToPath(import.meta.resolve('typescript/bin/tsc'));
    execFileSync(process.execPath, [tsc, '--outDir', output], { stdio: 'inherit' });
    cpSync('src/static', output, { recursive: true });
    cpSync('src/_locales', `${output}/_locales`, { recursive: true });
}

// Keep watch rebuilds from removing files during tests and coverage reporting.
if (process.argv[2] === '--test') {
    const output = mkdtempSync('.test-build-');
    try {
        build(output);
        execFileSync(process.execPath, ['--test', ...process.argv.slice(3)], {
            stdio: 'inherit',
            env: { ...process.env, TT_TEST_BUILD: output },
        });
    } finally {
        rmSync(output, { recursive: true, force: true });
    }
} else {
    rmSync('dist', { recursive: true, force: true });
    build('dist');
}
