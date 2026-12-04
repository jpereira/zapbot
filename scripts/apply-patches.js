/*
 * Dependency patches: applies once and refuses incompatible files.
 * Git is already part of the installation environment, including in the Docker image.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function applyPatches(root = path.resolve(__dirname, '..')) {
    const folder = path.join(root, 'patches');
    const patches = fs.readdirSync(folder).filter(name => name.endsWith('.patch')).sort();
    const run = (args) => {
        const result = spawnSync('git', ['apply', '--whitespace=nowarn', ...args], {
            cwd: root, encoding: 'utf8', timeout: 30000
        });
        if (result.error) throw result.error;
        return result;
    };

    for (const name of patches) {
        const file = path.join(folder, name);
        const check = run(['--check', file]);
        if (check.status !== 0) {
            if (run(['--reverse', '--check', file]).status === 0) {
                console.log(`✅ Patch already applied: ${name}`);
                continue;
            }
            throw new Error(`Patch incompatível: ${name}\n${check.stderr.trim()}`);
        }
        const result = run([file]);
        if (result.status !== 0) {
            throw new Error(`Falha ao aplicar ${name}: ${result.stderr.trim()}`);
        }
        console.log(`✅ Patch applied: ${name}`);
    }
}

if (require.main === module) applyPatches();

module.exports = { applyPatches };
