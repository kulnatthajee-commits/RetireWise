// รันเทสต์ทุกไฟล์ในโฟลเดอร์นี้:  npm test  (หรือ node tests/run_all.cjs)
// บางเทสต์โหลดแอปทั้งตัวตามลำดับ <script> ใน index.html (ดู load-app.cjs)
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const files = fs.readdirSync(__dirname).filter(name => name.endsWith('.test.cjs'));
let failed = 0;

for (const name of files) {
  try {
    execFileSync(process.execPath, [path.join(__dirname, name)], { stdio: 'pipe' });
    console.log('ผ่าน   ' + name);
  } catch (error) {
    failed++;
    console.log('ไม่ผ่าน ' + name);
    console.log(String(error.stderr).split('\n').slice(0, 8).join('\n'));
  }
}

console.log(`\nรวม ${files.length} ไฟล์ ผ่าน ${files.length - failed} ไม่ผ่าน ${failed}`);
process.exit(failed ? 1 : 0);
