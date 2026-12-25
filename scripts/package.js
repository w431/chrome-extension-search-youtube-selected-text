import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';
import metadata from '../package.json' with { type: 'json' };

const files = {};
for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const path = join(entry.parentPath, entry.name);
    files[relative('dist', path).replaceAll('\\', '/')] = readFileSync(path);
}
const archive = `${metadata.name}-${metadata.version}.zip`;
writeFileSync(archive, zipSync(files));
console.log(`Created ${archive}`);
