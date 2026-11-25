// อ่านรายการ <script src> ใน index.html แล้วคืนโค้ดของแต่ละไฟล์ตามลำดับ
// ใช้รันแอปทั้งตัวในเทสต์ด้วย node:vm (ข้ามสคริปต์ที่โหลดจากอินเทอร์เน็ต ถ้ามี)
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const files = [...index.matchAll(/<script src="([^"]+)"><\/script>/g)]
  .map(m => m[1])
  .filter(src => !/^https?:/.test(src));
const scripts = files.map(f => fs.readFileSync(path.join(root, f), 'utf8'));

module.exports = { index, files, scripts, html: index + '\n' + scripts.join('\n') };
