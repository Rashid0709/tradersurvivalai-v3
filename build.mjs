import fs from 'node:fs'; import path from 'node:path'; import { build } from 'esbuild';
const walk = (d, b = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name), b + '/' + e.name) : [[b + '/' + e.name, fs.readFileSync(path.join(d, e.name), 'utf8')]]);
fs.writeFileSync('src/assets.js', 'export default ' + JSON.stringify(Object.fromEntries(walk('public'))) + ';\n');
await build({ entryPoints: ['src/index.js'], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', external: ['cloudflare:workers'], outfile: 'worker.js', legalComments: 'none' });
console.log('worker.js built', fs.statSync('worker.js').size, 'bytes');
