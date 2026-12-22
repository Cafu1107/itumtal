// End-to-end check against a running Worker (default: local `npm run dev`).
//   ADMIN_PASSWORD=... STAFF_PASSWORD=... node test/api.integration.mjs [baseUrl]
// Creates real rows: run it against the local database, not production.
import assert from 'node:assert/strict';

const B = process.argv[2] || 'http://127.0.0.1:8787';
// Accepted by Cloudflare's always-pass Turnstile test secret; ignored when the Worker has no secret.
const TS = 'XXXX.DUMMY.TOKEN.XXXX';
const ADMIN_PW = process.env.ADMIN_PASSWORD;
const STAFF_PW = process.env.STAFF_PASSWORD;
if (!ADMIN_PW || !STAFF_PW) { console.error('ADMIN_PASSWORD ve STAFF_PASSWORD gerekli.'); process.exit(1); }

async function call(method, path, body, token) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  for (;;) {
    res = await fetch(B + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (res.status !== 429 || path === '/api/auth/login') break;
    console.log('  (istek sınırı — 30 sn bekleniyor)');
    await new Promise((ok) => setTimeout(ok, 30000));
  }
  const type = res.headers.get('Content-Type') || '';
  return { status: res.status, data: type.includes('json') ? await res.json() : await res.text(), headers: res.headers };
}

const step = (name) => console.log('•', name);

const admin = (await call('POST', '/api/auth/login', { username: 'admin', password: ADMIN_PW, turnstile: TS })).data.token;
assert.ok(admin, 'admin login');
await call('PUT', '/api/admin/settings', { daily_capacity: 120, booking_open: true, notice: 'Kasım ayı yoğun geçiyor, erken başvurun.', weekdays: [1, 2, 3, 4, 5], week_interval: 1, start_date: '' }, admin);

step('config lists open days with remaining seats');
let cfg = (await call('GET', '/api/config')).data;
const days = Object.keys(cfg.days);
assert.ok(days.length > 20);
assert.equal(cfg.notice, 'Kasım ayı yoğun geçiyor, erken başvurun.');
const [d1, d2, d3] = days.slice(-3); // far-future days are least likely to hold earlier test rows
for (const d of [d1, d2]) await call('DELETE', `/api/admin/closed-days/${d}`, undefined, admin);
// Start clean: remove rows left behind by earlier runs of this script.
for (const a of (await call('GET', '/api/admin/applications', undefined, admin)).data.applications) {
  if (a.school_name === 'Levent Ortaokulu') await call('DELETE', `/api/admin/applications/${a.id}`, undefined, admin);
}

step('validation errors come back per field');
let r = await call('POST', '/api/applications', { school_name: 'a', kvkk: false, started_at: Date.now() - 10000, turnstile: TS });
assert.equal(r.status, 422);
assert.ok(r.data.fields.school_name && r.data.fields.phone && r.data.fields.kvkk);

const base = {
  school_name: 'Levent Ortaokulu', district: 'Beşiktaş', teacher_name: 'Ayşe Yılmaz', teacher_role: 'Rehber öğretmen',
  phone: '0532 123 45 67', email: 'ayse@okul.k12.tr', student_count: 80, escort_count: 3, grade: '8. sınıf',
  time_pref: 'Sabah', preferred_dates: [d1, d2], note: 'Bir öğrencimiz tekerlekli sandalye kullanıyor.', kvkk: true,
  started_at: Date.now() - 10000, turnstile: TS,
};

if (process.env.TURNSTILE_ENFORCED) {
  step('bots: missing Turnstile token is rejected');
  assert.equal((await call('POST', '/api/applications', { ...base, turnstile: undefined })).status, 400);
}

step('bots: missing fill time is rejected');
assert.equal((await call('POST', '/api/applications', { ...base, started_at: undefined })).status, 400);

step('honeypot is rejected');
assert.equal((await call('POST', '/api/applications', { ...base, website: 'x' })).status, 400);

step('valid application returns code + token');
r = await call('POST', '/api/applications', base);
assert.equal(r.status, 201, JSON.stringify(r.data));
const { token, code } = r.data;
assert.match(code, /^[A-Z2-9]{6}$/);

step('tracking link shows pending');
r = await call('GET', `/api/track/${token}`);
assert.equal(r.data.status, 'pending');
assert.equal(r.data.school_name, 'Levent Ortaokulu');
assert.equal(r.data.visit_date, null);

step('panel rejects missing / bad tokens');
assert.equal((await call('GET', '/api/admin/applications')).status, 401);
assert.equal((await call('GET', '/api/admin/applications', undefined, 'x'.repeat(43))).status, 401);
assert.equal((await call('POST', '/api/auth/login', { username: 'admin', password: 'yanlis', turnstile: TS })).status, 401);

const list = (await call('GET', '/api/admin/applications', undefined, admin)).data.applications;
const app = list.find((a) => a.code === code);
assert.ok(app);
assert.equal(app.phone, '05321234567');

step('approve fills the day');
r = await call('PATCH', `/api/admin/applications/${app.id}`, { action: 'approve', visit_date: d1, visit_time: '10:30', admin_message: 'Ana girişte buluşalım.' }, admin);
assert.equal(r.status, 200, JSON.stringify(r.data));
assert.equal(r.data.application.status, 'approved');
assert.equal((await call('GET', '/api/config')).data.days[d1], 40);

step('a group that no longer fits is refused for that day');
r = await call('POST', '/api/applications', { ...base, phone: '0533 000 00 00', student_count: 60, preferred_dates: [d1] });
assert.equal(r.status, 422);
assert.match(r.data.fields.preferred_dates, /40 kişilik yer kaldı/);

step('approving over capacity needs force');
r = await call('POST', '/api/applications', { ...base, phone: '0533 000 00 01', student_count: 60, preferred_dates: [d2] });
assert.equal(r.status, 201);
const second = (await call('GET', '/api/admin/applications', undefined, admin)).data.applications.find((a) => a.code === r.data.code);
r = await call('PATCH', `/api/admin/applications/${second.id}`, { action: 'approve', visit_date: d1, visit_time: '13:30' }, admin);
assert.equal(r.status, 409);
assert.equal(r.data.code, 'capacity');
assert.equal(r.data.used, 80);
r = await call('PATCH', `/api/admin/applications/${second.id}`, { action: 'approve', visit_date: d1, visit_time: '13:30', force: true }, admin);
assert.equal(r.status, 200);
assert.equal((await call('GET', '/api/config')).data.days[d1], 0);
r = await call('PATCH', `/api/admin/applications/${second.id}`, { action: 'reject', admin_message: 'Bu dönem kontenjan doldu.' }, admin);
assert.equal(r.data.application.status, 'rejected');
assert.equal(r.data.events.at(-1).action, 'rejected');

step('teacher sees the approved date and message, then cancels');
r = await call('GET', `/api/track/${token}`);
assert.equal(r.data.status, 'approved');
assert.equal(r.data.visit_time, '10:30');
assert.equal(r.data.message, 'Ana girişte buluşalım.');
assert.equal((await call('POST', `/api/track/${token}/cancel`)).status, 200);
assert.equal((await call('GET', `/api/track/${token}`)).data.status, 'cancelled');
assert.equal((await call('GET', '/api/config')).data.days[d1], 120);

step('KVKK: cancelling erases the teacher\'s personal data, the visit facts stay');
r = (await call('GET', '/api/admin/applications', undefined, admin)).data.applications.find((a) => a.token === token);
assert.equal(r.teacher_name, '[silindi]');
assert.equal(r.phone, '');
assert.equal(r.email, '');
assert.equal(r.note, '');
assert.equal(r.admin_message, '');
assert.ok(r.erased_at, 'erased_at is set');
assert.ok(r.school_name && r.district && r.student_count, 'school, district and count are kept');
r = (await call('GET', `/api/admin/applications/${r.id}`, undefined, admin)).data;
assert.ok(r.events.every((e) => e.detail === ''), 'event details are blanked');

step('attendance confirmation: closed until the window, then the teacher confirms');
r = await call('POST', '/api/applications', { ...base, phone: '0533 000 00 02', student_count: 30, preferred_dates: [d2] });
assert.equal(r.status, 201, JSON.stringify(r.data));
const third = { code: r.data.code, token: r.data.token };
const thirdId = (await call('GET', '/api/admin/applications', undefined, admin)).data.applications.find((a) => a.code === third.code).id;
await call('PATCH', `/api/admin/applications/${thirdId}`, { action: 'approve', visit_date: d2, visit_time: '10:00' }, admin);
r = await call('GET', `/api/track/${third.token}`);
assert.equal(r.data.confirm_open, false, 'far-away visit: window closed');
assert.equal((await call('POST', `/api/track/${third.token}/confirm`, { student_count: 30 })).status, 409);
const soon = (await call('GET', '/api/config')).data.today;
const inTwo = new Date(Date.parse(soon + 'T00:00:00Z') + 2 * 86400000).toISOString().slice(0, 10);
r = await call('PATCH', `/api/admin/applications/${thirdId}`, { action: 'approve', visit_date: inTwo, visit_time: '10:00', force: true }, admin);
assert.equal(r.status, 200);
assert.equal((await call('GET', `/api/track/${third.token}`)).data.confirm_open, true);
assert.equal((await call('POST', `/api/track/${third.token}/confirm`, { student_count: 31 })).status, 422, 'cannot grow the group');
r = await call('POST', `/api/track/${third.token}/confirm`, { student_count: 26 });
assert.equal(r.status, 200, JSON.stringify(r.data));
assert.equal(r.data.confirm_status, 'confirmed');
assert.equal(r.data.student_count, 26);

step('attendance can only be marked on or after the visit day');
assert.equal((await call('PATCH', `/api/admin/applications/${thirdId}`, { action: 'attendance', attendance: 'came' }, admin)).status, 409);
r = await call('PATCH', `/api/admin/applications/${thirdId}`, { action: 'approve', visit_date: soon, visit_time: '10:00', force: true }, admin);
assert.equal(r.data.application.confirm_status, '', 'a new date needs a new confirmation');
r = await call('PATCH', `/api/admin/applications/${thirdId}`, { action: 'attendance', attendance: 'came' }, admin);
assert.equal(r.data.application.attendance, 'came');
r = await call('PATCH', `/api/admin/applications/${thirdId}`, { action: 'confirm', student_count: 20 }, admin);
assert.equal(r.data.application.confirm_status, 'confirmed');
assert.equal(r.data.application.confirmed_by, 'admin');
await call('DELETE', `/api/admin/applications/${thirdId}`, undefined, admin);

step('every-other-week rhythm needs a matching start date');
assert.equal((await call('PUT', '/api/admin/settings', { week_interval: 2, start_date: '' }, admin)).status, 422);
r = await call('PUT', '/api/admin/settings', { weekdays: [2], week_interval: 2, start_date: '2026-12-02' }, admin);
assert.equal(r.status, 422, 'Wednesday start with Tuesday visits');
r = await call('PUT', '/api/admin/settings', { weekdays: [2], week_interval: 2, start_date: '2026-12-01' }, admin);
assert.equal(r.status, 200);
cfg = (await call('GET', '/api/config')).data;
assert.ok(Object.keys(cfg.days).every((d) => d >= '2026-12-01' && new Date(d + 'T00:00:00Z').getUTCDay() === 2));
assert.ok(!('2026-12-08' in cfg.days), 'off week is closed');
await call('PUT', '/api/admin/settings', { weekdays: [1, 2, 3, 4, 5], week_interval: 1, start_date: '' }, admin);

step('settings and closed days');
r = await call('PUT', '/api/admin/settings', { daily_capacity: 0 }, admin);
assert.equal(r.status, 422);
r = await call('POST', '/api/admin/closed-days', { date: d3, reason: 'Sınav haftası' }, admin);
assert.ok(r.data.closed_days.some((c) => c.date === d3 && c.reason === 'Sınav haftası'));
assert.ok(!((await call('GET', '/api/config')).data.days[d3] >= 0));
await call('DELETE', `/api/admin/closed-days/${d3}`, undefined, admin);

step('blocked IPs cannot apply; unblocking restores access');
const myIp = (await call('GET', '/api/admin/applications', undefined, admin)).data.applications.find((a) => a.code === code).ip;
assert.ok(myIp, 'application stores the IP');
assert.equal((await call('POST', '/api/admin/blocked-ips', { ip: 'not-an-ip' }, admin)).status, 422);
r = await call('POST', '/api/admin/blocked-ips', { ip: myIp, reason: 'test' }, admin);
assert.ok(r.data.blocked.some((b) => b.ip === myIp));
r = await call('POST', '/api/applications', { ...base, phone: '0533 000 00 09', student_count: 1, preferred_dates: [d2] });
assert.equal(r.status, 403);
r = await call('DELETE', `/api/admin/blocked-ips/${encodeURIComponent(myIp)}`, undefined, admin);
assert.ok(!r.data.blocked.some((b) => b.ip === myIp));

step('staff can work applications but not manage users');
const staff = (await call('POST', '/api/auth/login', { username: 'gulnihal', password: STAFF_PW, turnstile: TS })).data.token;
assert.ok(staff);
assert.equal((await call('GET', '/api/admin/applications', undefined, staff)).status, 200);
assert.equal((await call('GET', '/api/admin/users', undefined, staff)).status, 403);
assert.equal((await call('GET', '/api/admin/users', undefined, admin)).status, 200);

step('KVKK: staff can erase personal data on request, once');
r = await call('POST', '/api/applications', { ...base, phone: '0533 000 00 09', student_count: 12, preferred_dates: [d3] });
assert.equal(r.status, 201, JSON.stringify(r.data));
const eraseId = (await call('GET', '/api/admin/applications', undefined, staff)).data.applications.find((a) => a.code === r.data.code).id;
r = await call('PATCH', `/api/admin/applications/${eraseId}`, { action: 'erase' }, staff);
assert.equal(r.status, 200);
assert.equal(r.data.application.phone, '');
assert.equal(r.data.application.ip, null);
assert.equal(r.data.application.status, 'pending', 'erasing does not change the status');
assert.equal(r.data.events.at(-1).action, 'erased');
assert.equal((await call('PATCH', `/api/admin/applications/${eraseId}`, { action: 'erase' }, staff)).status, 409);
await call('DELETE', `/api/admin/applications/${eraseId}`, undefined, admin);

step('a new account must choose its own password before anything else');
await call('POST', '/api/admin/users', { username: 'gecici.test', display_name: 'Geçici Test', role: 'staff', password: 'Gecici-sifre-42' }, admin);
const tmp = (await call('POST', '/api/auth/login', { username: 'gecici.test', password: 'Gecici-sifre-42', turnstile: TS })).data;
assert.equal(tmp.user.must_change_password, true);
r = await call('GET', '/api/admin/applications', undefined, tmp.token);
assert.equal(r.status, 403);
assert.equal(r.data.code, 'must_change_password');
assert.equal((await call('POST', '/api/auth/password', { current: 'Gecici-sifre-42', next: '12345678' }, tmp.token)).status, 422);
assert.equal((await call('POST', '/api/auth/password', { current: 'Gecici-sifre-42', next: 'Gecici-sifre-42' }, tmp.token)).status, 422);
assert.equal((await call('POST', '/api/auth/password', { current: 'Gecici-sifre-42', next: 'Kendi-sifrem-olsun-7' }, tmp.token)).status, 200);
assert.equal((await call('GET', '/api/admin/applications', undefined, tmp.token)).status, 200);
const tmpId = (await call('GET', '/api/admin/users', undefined, admin)).data.users.find((u) => u.username === 'gecici.test').id;
await call('DELETE', `/api/admin/users/${tmpId}`, undefined, admin);

step('CSV export keeps Turkish text');
r = await call('GET', '/api/admin/export.csv', undefined, admin);
assert.ok(r.data.includes('Levent Ortaokulu') && r.data.includes('Beşiktaş'));

step('CORS only for allowed origins');
let res = await fetch(B + '/api/config', { headers: { Origin: 'http://localhost:5500' } });
assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'http://localhost:5500');
res = await fetch(B + '/api/config', { headers: { Origin: 'https://evil.example' } });
assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);

step('logout ends the session');
await call('POST', '/api/auth/logout', undefined, staff);
assert.equal((await call('GET', '/api/auth/me', undefined, staff)).status, 401);

console.log('\nTüm API kontrolleri geçti.');
