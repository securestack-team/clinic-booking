// Validation documentaire ; dépendances temporaires, aucune modification du package web.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

if (!process.argv[2]) throw new Error('Usage : node check.mjs /chemin/outils-temporaires');
const modules = path.resolve(process.argv[2], 'node_modules');
const {JSDOM} = await import(pathToFileURL(path.join(modules, 'jsdom/lib/api.js')));
const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window;
globalThis.document = dom.window.document;
const {default: mermaid} = await import(pathToFileURL(path.join(modules, 'mermaid/dist/mermaid.esm.mjs')));
mermaid.initialize({startOnLoad: false, securityLevel: 'strict'});
const directory = path.dirname(fileURLToPath(import.meta.url));
const files = (await fs.readdir(directory)).filter(name => name.endsWith('.mmd')).sort();
if (files.length !== 8) throw new Error(`Huit DFD attendus, ${files.length} trouvés`);
for (const file of files) {
  await mermaid.parse(await fs.readFile(path.join(directory, file), 'utf8'));
  console.log(`PASS Mermaid : ${file}`);
}
