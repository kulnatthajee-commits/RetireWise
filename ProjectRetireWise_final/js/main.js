// เริ่มต้นแอป: แสดงหน้าแรกตามลิงก์ (#plans, #form, ...)
'use strict';

window.addEventListener('hashchange', () => {
  const page = location.hash.slice(1) === 'data' ? 'method' : location.hash.slice(1);
  if (ROUTES.some(x => x[0] === page)) go(page);
});

if (location.hash === '#data') {
  state.page = 'method';
  history.replaceState(null, '', '#method');
} else if (ROUTES.some(x => x[0] === location.hash.slice(1))) state.page = location.hash.slice(1);

render();

if (startupNotice)
  notice(
    startupNotice,
    startupNoticeType || (rawBackup ? 'error' : 'info'),
    rawBackup
      ? '<button class="button small" data-action="download-raw-backup">ดาวน์โหลดสำเนาข้อมูลเดิม</button>'
      : ''
  );
