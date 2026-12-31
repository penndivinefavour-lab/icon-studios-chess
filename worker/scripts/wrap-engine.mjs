// Generates src/.generated/engine-esm.js from the byte-identical engine.js
// without modifying engine.js and without using eval / new Function.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workerRoot = path.resolve(__dirname, '..');
const srcEngine = path.join(workerRoot, 'engine.js');
const outDir = path.join(workerRoot, 'src', '.generated');
const outFile = path.join(outDir, 'engine-esm.js');

const EXPECTED_SHA256 = 'fc2d7b0328c10b6b1f455ec853e8c76f60afc89cd61af64a4ce18a4d7b813107';
const raw = fs.readFileSync(srcEngine);
const actual = crypto.createHash('sha256').update(raw).digest('hex');

if (actual !== EXPECTED_SHA256) {
  throw new Error(`engine.js SHA-256 mismatch! expected=${EXPECTED_SHA256} actual=${actual}`);
}

fs.mkdirSync(outDir, { recursive: true });
const wrapped = `// AUTO-GENERATED FROM BYTE-IDENTICAL engine.js (${actual})
const __scope = {};
const __run = function(window) {
${raw.toString('utf8')}
};
__run(__scope);
export const IconChessEngine = __scope.IconChessEngine;
export const ICON_CHESS_CONST = __scope.ICON_CHESS_CONST;
`;
fs.writeFileSync(outFile, wrapped, 'utf8');
console.log(`Wrapped engine.js (${actual.slice(0, 12)}...) -> ${outFile}`);
