import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { unzipSync } from 'fflate';
import metadata from '../package.json' with { type: 'json' };

export function unpack(root) {
    const path = join(root, 'extension');
    const archive = readFileSync(`${metadata.name}-${metadata.version}.zip`);
    const entries = [];
    const files = unzipSync(archive, {
        filter: ({ name }) => {
            entries.push(name);
            return true;
        },
    });
    assert.deepEqual(entries.sort(), [
        '_locales/ar/messages.json',
        '_locales/en/messages.json',
        'background.js',
        'icon-128.png',
        'icon-16.png',
        'icon-32.png',
        'icon-48.png',
        'manifest.json',
        'options.html',
        'options.js',
    ]);
    for (const [name, bytes] of Object.entries(files)) {
        assert.deepEqual(Buffer.from(bytes), readFileSync(join('dist', name)), name);
        const file = join(path, name);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, bytes);
    }
    return path;
}
