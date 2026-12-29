import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const modules = join(root, 'node_modules');
const target = join(root, 'public/vendor/tesseract');
const core = join(modules, 'tesseract.js-core');

const files = [
    [join(modules, 'tesseract.js/dist/worker.min.js'), target],
    ...readdirSync(core).filter((name) => name.endsWith('-lstm.wasm.js')).map((name) => [join(core, name), target]),
    ...['eng', 'msa'].map((lang) => [
        join(modules, `@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`),
        join(target, 'lang'),
    ]),
];

mkdirSync(join(target, 'lang'), { recursive: true });
for (const [from, to] of files) copyFileSync(from, join(to, basename(from)));
console.log(`Copied ${files.length} Tesseract files to public/vendor/tesseract`);
