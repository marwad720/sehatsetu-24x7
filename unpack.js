'use strict';
const fs = require('node:fs');
const path = require('node:path');
const bundle = JSON.parse(fs.readFileSync(path.join(__dirname, 'public-bundle.json'), 'utf8'));
const pub = path.join(__dirname, 'public');
fs.mkdirSync(pub, { recursive: true });
for (const [name, b64] of Object.entries(bundle)) {
  fs.writeFileSync(path.join(pub, name), Buffer.from(b64, 'base64'));
}
console.log('Unpacked public assets:', Object.keys(bundle).length);
