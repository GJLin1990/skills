// Build a capture copy of the game page: local three.js, a module-scope eval hook, nothing else changed.
import fs from 'node:fs';
const src = process.argv[2], dst = process.argv[3];
let h = fs.readFileSync(src, 'utf8');
const a = 'https://cdn.jsdelivr.net/npm/three@0.183.0/build/three.module.js';
if (!h.includes(a)) throw new Error('importmap url not found');
h = h.replace(a, '/node_modules/three/build/three.module.js');
const tail = '\nI1();\n</script>';
const i = h.lastIndexOf(tail);
if (i < 0) throw new Error('boot call not found');
h = h.slice(0, i) + '\nwindow.__ev = (s) => eval(s);\nwindow.__THREE = z;' + h.slice(i);
fs.writeFileSync(dst, h);
console.log('wrote', dst, h.length);
