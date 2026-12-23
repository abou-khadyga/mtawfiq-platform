/* منصة محمد توفيق — واجهة المدرس وولي الأمر (PWA أوفلاين) */

const API = 'https://script.google.com/macros/s/AKfycby7-O3_TAvID_0zAapv2ST4fWvd09xNXv88mJ3zZc1sme8mSa4S5pE8GSKKTEbt3V9c/exec';

const S = {
  token: localStorage.getItem('tp_token') || '',
  user: JSON.parse(localStorage.getItem('tp_user') || 'null'),
  data: JSON.parse(localStorage.getItem('tp_data') || 'null'),
  queue: JSON.parse(localStorage.getItem('tp_queue') || '[]'),
  view: 'today',
  group: '',
  exam: ''
};

const $ = (id) => document.getElementById(id);
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

function toast(msg, ms = 2200) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), ms);
}

function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $(id).classList.add('active');
  window.scrollTo(0, 0);
}

/* ---------- الشبكة ---------- */

async function api(action, data = {}, useToken = true) {
  const body = { action, data };
  if (useToken && S.token) body.token = S.token;
  const res = await fetch(API, {
    method: 'POST',
    body: JSON.stringify(body),
    redirect: 'follow'
  });
  const json = await res.json();
  if (json.error === 'الجلسة انتهت، سجل دخول تاني' || json.error === 'جلسة غير صالحة') {
    logout();
  }
  return json;
}

function online() { return navigator.onLine; }

function setSync(text, cls) {
  const el = $('sync');
  el.textContent = text;
  el.className = 'sync ' + (cls || '');
}

async function refresh() {
  if (!online()) { setSync('أوفلاين — الشغل محفوظ على الجهاز', 'off'); return; }
  setSync('بيحدّث…');
  try {
    const r = await api('bootstrap');
    if (r.ok) {
      S.data = r;
      save('tp_data', r);
      setSync('متزامن', 'on');
      render();
    } else {
      setSync(r.error || 'مشكلة في التحديث', 'off');
    }
  } catch (e) {
    setSync('أوفلاين — الشغل محفوظ على الجهاز', 'off');
  }
}

/* ---------- طابور المزامنة ---------- */

function enqueue(action, data) {
  S.queue.push({ action, data, at: Date.now() });
  save('tp_queue', S.queue);
  setSync('فيه ' + S.queue.length + ' عملية مستنية النت', 'off');
}

async function flush() {
  if (!online() || !S.queue.length) return;
  const items = S.queue.slice();
  let done = 0;
  for (const it of items) {
    try {
      const r = await api(it.action, it.data);
      if (r.ok) {
        done++;
        S.queue = S.queue.filter((q) => q !== it);
        save('tp_queue', S.queue);
      } else if (r.error && r.error.indexOf('صلاحية') > -1) {
        S.queue = S.queue.filter((q) => q !== it);
        save('tp_queue', S.queue);
        toast(r.error);
      }
    } catch (e) {
      break;
    }
  }
  if (done) { toast('اتزامن ' + done + ' عملية'); refresh(); }
  if (!S.queue.length) setSync('متزامن', 'on');
}

window.addEventListener('online', () => { flush(); });
setInterval(() => { if (online() && S.queue.length) flush(); }, 20000);

/* ---------- الدخول ---------- */

async function login() {
  const code = $('in-code').value.trim();
  const pin = $('in-pin').value.trim();
  if (!code) return ($('login-msg').textContent = 'اكتب كود الدخول');
  $('login-msg').textContent = '';
  try {
    const r = await api('login', { code, pin }, false);
    if (r.ok) {
      S.token = r.token; S.user = r.user;
      localStorage.setItem('tp_token', r.token);
      save('tp_user', r.user);
      enterApp();
    } else if (r.needPin) {
      S.pendingCode = code;
      show('screen-pin');
    } else {
      $('login-msg').textContent = r.error || 'مش عارف أدخلك';
    }
  } catch (e) {
    $('login-msg').textContent = 'محتاج نت للدخول أول مرة';
  }
}

async function setPin() {
  const p1 = $('in-newpin').value.trim();
  const p2 = $('in-newpin2').value.trim();
  if (p1.length < 4) return ($('pin-msg').textContent = '٤ أرقام على الأقل');
  if (p1 !== p2) return ($('pin-msg').textContent = 'الرقمين مش زي بعض');
  try {
    const r = await api('pin.claim', { code: S.pendingCode, pin: p1 }, false);
    if (r.ok) {
      S.token = r.token; S.user = r.user;
      localStorage.setItem('tp_token', r.token);
      save('tp_user', r.user);
      enterApp();
    } else {
      $('pin-msg').textContent = r.error || 'مش عارف أحفظ';
    }
  } catch (e) {
    $('pin-msg').textContent = 'محتاج نت لتحديد الرقم السري';
  }
}

function logout() {
  S.token = ''; S.user = null;
  localStorage.removeItem('tp_token');
  localStorage.removeItem('tp_user');
  show('screen-login');
}

function enterApp() {
  $('who').textContent = S.user.name + ' — ' + (S.user.role === 'أدمن' ? 'أدمن' : 'مساعد');
  show('screen-app');
  render();
  refresh();
}

/* ---------- أدوات ---------- */

function groups() { return (S.data && S.data.groups) || []; }
function students() { return (S.data && S.data.students) || []; }
function groupName(code) {
  const g = groups().find((x) => String(x.code) === String(code));
  return g ? g.name : '';
}
function studentsOf(code) { return students().filter((s) => String(s.group) === String(code)); }

/* ---------- واتساب: صيغة دولية + رسالة النتيجة ---------- */

function intlPhone(v) {
  let d = String(v || '').replace(/[^0-9]/g, '');
  if (!d) return '';
  if (d.indexOf('00') === 0) d = d.slice(2);
  if (d.indexOf('20') === 0) return d;
  if (d.length === 11 && d.charAt(0) === '0') return '20' + d.slice(1);
  if (d.length === 10 && d.charAt(0) === '1') return '20' + d;
  return d;
}

function studentSummary(s) {
  const att = ((S.data && S.data.attendance) || []).filter((a) => String(a.student) === String(s.code));
  const present = att.filter((a) => a.status === 'حاضر' || a.status === 'متأخر').length;
  const absent = att.filter((a) => a.status === 'غايب').length;
  const pct = att.length ? Math.round((present / att.length) * 100) : 0;
  const exams = (S.data && S.data.exams) || [];
  const rows = ((S.data && S.data.scores) || [])
    .filter((x) => String(x.student) === String(s.code))
    .map((x) => {
      const e = exams.filter((y) => String(y.code) === String(x.exam))[0] || {};
      return { title: e.title || '', score: Number(x.score || 0), max: Number(e.max || 0), date: e.date || '' };
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 3);
  const pcts = rows.filter((r) => r.max > 0).map((r) => (r.score / r.max) * 100);
  const avg = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
  const cfg = (S.data && S.data.settings) || {};
  let level = '';
  if (pcts.length) {
    if (avg >= Number(cfg['حد الممتاز'] || 85)) level = 'ممتاز';
    else if (avg >= Number(cfg['حد جيد جدا'] || 75)) level = 'جيد جدًا';
    else if (avg >= Number(cfg['حد جيد'] || 60)) level = 'جيد';
    else level = 'يحتاج متابعة';
  }
  return { present: present, absent: absent, pct: pct, rows: rows, avg: avg, level: level };
}

function resultMessage(s) {
  const sum = studentSummary(s);
  const cfg = (S.data && S.data.settings) || {};
  const teacher = cfg['اسم المدرس'] || '';
  const platform = cfg['اسم المنصة'] || '';
  const out = [];
  out.push((platform || teacher) ? ((platform ? platform + ' — ' : '') + 'متابعة ' + s.name) : 'متابعة ' + s.name);
  if (s.parent) out.push('أهلاً أستاذ ' + s.parent + '،');
  out.push('الطالب: ' + s.name + ' — كود ' + s.code);
  if (s.group) out.push('المجموعة: ' + groupName(s.group));
  if (sum.present + sum.absent) out.push('الحضور: ' + sum.pct + '% (حضر ' + sum.present + ' · غاب ' + sum.absent + ')');
  if (sum.rows.length) {
    out.push('آخر الدرجات:');
    sum.rows.forEach((r) => out.push('- ' + r.title + ': ' + r.score + ' من ' + r.max));
    out.push('المتوسط: ' + sum.avg + '%' + (sum.level ? ' — ' + sum.level : ''));
  }
  out.push('');
  out.push('صفحة المتابعة: ' + location.origin + location.pathname);
  out.push('كود الطالب: ' + s.code);
  if (teacher) out.push(teacher);
  return out.join('\n');
}

function waLink(s) {
  const phone = intlPhone(s.phone);
  const txt = encodeURIComponent(resultMessage(s));
  return phone ? 'https://wa.me/' + phone + '?text=' + txt : 'https://wa.me/?text=' + txt;
}
function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function can(what) {
  if (!S.user) return false;
  if (S.user.role === 'أدمن') return true;
  if (Array.isArray(S.user.permsList)) return S.user.permsList.indexOf(what) >= 0;
  const raw = String(S.user.perms || '').trim();
  if (!raw) return false;
  if (raw === 'الاتنين') return what === 'attendance' || what === 'scores';
  const map = { 'غياب': 'attendance', 'درجات': 'scores', 'طلبة': 'students', 'الطلبة': 'students' };
  return raw.split(/[,\s|]+/).map((x) => map[x] || x).indexOf(what) >= 0;
}

/* ---------- العرض ---------- */

function render() {
  const v = S.view;
  document.querySelectorAll('.bottom button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  const el = $('view');
  if (v === 'today') el.innerHTML = viewToday();
  if (v === 'attendance') el.innerHTML = viewAttendance();
  if (v === 'scores') el.innerHTML = viewScores();
  if (v === 'students') el.innerHTML = viewStudents();
  if (v === 'users') el.innerHTML = viewUsers();
  bindView();
}

function viewToday() {
  const gs = groups();
  const att = (S.data && S.data.attendance) || [];
  const todayStr = today();
  const sessions = (S.data && S.data.sessions) || [];
  const todaySessions = sessions.filter((s) => s.date === todayStr);
  let h = '<h2 class="sec">النهارده</h2>';
  h += '<div class="stat"><div><b>' + students().length + '</b><span>طالب</span></div>' +
       '<div><b>' + gs.length + '</b><span>مجموعة</span></div></div>';
  if (!gs.length) return h + '<div class="empty">مفيش مجموعات لسه. ضيف مجموعة من «الطلبة».</div>';
  h += '<h2 class="sec">حصص النهارده</h2>';
  if (!todaySessions.length) h += '<div class="empty">مفيش حصة مسجّلة النهارده — اختار مجموعة وابدأ الغياب.</div>';
  todaySessions.forEach((s) => {
    const n = att.filter((a) => a.session === s.code).length;
    h += '<div class="item"><div class="t">' + groupName(s.group) + '</div><div class="s">' + (s.topic || '') +
         ' · اتسجل ' + n + ' طالب</div></div>';
  });
  if (S.queue.length) {
    h += '<div class="item"><div class="t">فيه ' + S.queue.length + ' عملية مستنية المزامنة</div>' +
         '<div class="s">هتترفع لوحدها أول ما النت يرجع.</div>' +
         '<button class="btn ghost" id="btn-flush">زامن دلوقتي</button></div>';
  }
  return h;
}

function viewAttendance() {
  if (!can('attendance')) return '<div class="empty">مالكش صلاحية الغياب.</div>';
  const gs = groups();
  if (!gs.length) return '<div class="empty">مفيش مجموعات لسه.</div>';
  if (!S.group) S.group = gs[0].code;
  let h = '<h2 class="sec">الحضور</h2>';
  h += '<select class="sel" id="sel-group">' + gs.map((g) =>
    '<option value="' + g.code + '"' + (String(g.code) === String(S.group) ? ' selected' : '') + '>' + g.name + '</option>').join('') + '</select>';
  const list = studentsOf(S.group);
  const sessionCode = 'S-' + S.group + '-' + today();
  const att = ((S.data && S.data.attendance) || []).filter((a) => a.session === sessionCode);
  const local = S.queue.filter((q) => q.action === 'attendance.save');
  if (!list.length) return h + '<div class="empty">المجموعة دي مفيهاش طلبة.</div>';
  h += '<div class="item"><div class="t">' + groupName(S.group) + ' — ' + today() + '</div>' +
       '<div class="s">دوس على حالة كل طالب، والغياب هيتحفظ في الآخر.</div></div>';
  list.forEach((s) => {
    let st = 'حاضر';
    const a = att.find((x) => String(x.student) === String(s.code));
    if (a) st = a.status;
    local.forEach((q) => {
      const r = (q.data.records || []).find((x) => String(x.student) === String(s.code));
      if (r && q.data.session === sessionCode) st = r.status;
    });
    h += '<div class="stu" data-student="' + s.code + '"><div><div class="nm">' + s.name +
         '</div><div class="cd">' + s.code + '</div></div><div class="seg">' +
         ['حاضر', 'غايب', 'متأخر'].map((v) =>
           '<button data-v="' + v + '" class="' + (st === v ? 'on' : '') + '">' + v + '</button>').join('') +
         '</div></div>';
  });
  h += '<button class="btn primary" id="btn-save-att">حفظ غياب ' + groupName(S.group) + '</button>';
  return h;
}

function viewScores() {
  if (!can('scores')) return '<div class="empty">مالكش صلاحية الدرجات.</div>';
  const exams = (S.data && S.data.exams) || [];
  let h = '<h2 class="sec">الدرجات</h2>';
  h += '<div class="item"><div class="t">امتحان جديد</div>' +
       '<div class="s">اختار المجموعة واكتب العنوان والدرجة الكاملة.</div>' +
       '<input id="ex-title" placeholder="عنوان الامتحان" style="margin-top:10px">' +
       '<input id="ex-max" placeholder="الدرجة الكاملة" inputmode="numeric" style="margin-top:8px">' +
       '<select class="sel" id="ex-group" style="margin-top:8px">' + groups().map((g) =>
         '<option value="' + g.code + '">' + g.name + '</option>').join('') + '</select>' +
       '<button class="btn ghost" id="btn-new-exam">إنشاء الامتحان</button></div>';
  if (!exams.length) return h + '<div class="empty">مفيش امتحانات لسه.</div>';
  if (!S.exam) S.exam = exams[exams.length - 1].code;
  h += '<select class="sel" id="sel-exam">' + exams.slice().reverse().map((e) =>
    '<option value="' + e.code + '"' + (e.code === S.exam ? ' selected' : '') + '>' +
    e.title + ' — ' + groupName(e.group) + ' (' + e.max + ')</option>').join('') + '</select>';
  const ex = exams.find((e) => e.code === S.exam);
  if (!ex) return h;
  const list = studentsOf(ex.group);
  const sc = ((S.data && S.data.scores) || []).filter((s) => s.exam === ex.code);
  h += '<div class="item"><div class="t">' + ex.title + '</div><div class="s">من ' + ex.max + '</div></div>';
  if (!list.length) return h + '<div class="empty">المجموعة دي مفيهاش طلبة.</div>';
  list.forEach((s) => {
    const cur = sc.find((x) => String(x.student) === String(s.code));
    h += '<div class="stu" data-score="' + s.code + '"><div><div class="nm">' + s.name +
         '</div><div class="cd">' + s.code + '</div></div>' +
         '<input class="score-in" inputmode="numeric" style="width:90px;text-align:center" value="' +
         (cur ? cur.score : '') + '" placeholder="—"></div>';
  });
  h += '<button class="btn primary" id="btn-save-scores">حفظ الدرجات</button>';
  return h;
}

function viewStudents() {
  const canAdd = can('students');
  let h = '<h2 class="sec">الطلبة</h2>';
  if (canAdd) {
    h += '<div class="item"><div class="t">طالب جديد</div>' +
      '<input id="st-name" placeholder="اسم الطالب" style="margin-top:10px">' +
      '<input id="st-phone" placeholder="رقم واتساب ولي الأمر" inputmode="tel" style="margin-top:8px">' +
      '<input id="st-parent" placeholder="اسم ولي الأمر" style="margin-top:8px">' +
      '<select class="sel" id="st-group" style="margin-top:8px">' + groups().map((g) =>
        '<option value="' + g.code + '">' + g.name + '</option>').join('') + '</select>' +
      '<button class="btn ghost" id="btn-add-student">إضافة الطالب</button></div>';
    h += '<div class="item"><div class="t">مجموعة جديدة</div>' +
      '<input id="gr-name" placeholder="اسم المجموعة" style="margin-top:10px">' +
      '<input id="gr-day" placeholder="اليوم (مثال: السبت)" style="margin-top:8px">' +
      '<input id="gr-time" placeholder="الوقت (مثال: 4 م)" style="margin-top:8px">' +
      '<button class="btn ghost" id="btn-add-group">إضافة المجموعة</button></div>';
  }
  const list = students();
  if (!list.length) return h + '<div class="empty">مفيش طلبة لسه.</div>';
  list.forEach((s) => {
    const sum = studentSummary(s);
    h += '<div class="item"><div class="row between"><div><div class="t">' + s.name +
         '</div><div class="s">' + groupName(s.group) + ' · كود ' + s.code + '</div></div>' +
         '<span class="pill">' + (s.phone || 'مفيش رقم') + '</span></div>' +
         '<div class="s" style="margin-top:6px">حضور ' + sum.pct + '%' +
         (sum.rows.length ? ' · متوسط ' + sum.avg + '%' : '') + '</div>' +
         '<a class="btn primary" style="display:block;text-align:center;text-decoration:none;margin-top:8px" ' +
         'target="_blank" rel="noopener" href="' + waLink(s) + '">ابعت النتيجة على واتساب</a></div>';
  });
  return h;
}

function viewUsers() {
  if (S.user.role !== 'أدمن') return '<div class="empty">الحسابات للأدمن بس.</div>';
  let h = '<h2 class="sec">الحسابات والصلاحيات</h2>';
  h += '<div class="item"><div class="t">بيانات دخولي</div>' +
    '<div class="s">كودك الحالي: ' + S.user.code + ' — غيّره لكود صعب التخمين.</div>' +
    '<input id="me-code" placeholder="كود دخول جديد (اختياري)" style="margin-top:10px">' +
    '<input id="me-oldpin" placeholder="رقمك السري الحالي" inputmode="numeric" style="margin-top:8px">' +
    '<input id="me-newpin" placeholder="رقم سري جديد (اختياري)" inputmode="numeric" style="margin-top:8px">' +
    '<button class="btn ghost" id="btn-save-me">حفظ بياناتي</button></div>';
  h += '<div class="item"><div class="t">مساعد جديد</div>' +
    '<input id="u-name" placeholder="اسم المساعد" style="margin-top:10px">' +
    '<input id="u-code" placeholder="كود الدخول (مثال: AHMED)" style="margin-top:8px">' +
    '<input id="u-pin" placeholder="رقم سري مبدئي" inputmode="numeric" style="margin-top:8px">' +
    '<div class="s" style="margin-top:10px">الصلاحيات (اللي المساعد يقدر يعمله):</div>' +
    '<label style="display:flex;flex-direction:row;align-items:center;gap:10px;margin-top:8px;font-size:14px;color:var(--text)"><input type="checkbox" class="u-perm" value="students" style="width:auto;flex:0 0 auto;margin:0"><span style="flex:1 1 auto">الطلبة (إضافة وتعديل طالب ومجموعة)</span></label>' +
    '<label style="display:flex;flex-direction:row;align-items:center;gap:10px;margin-top:6px;font-size:14px;color:var(--text)"><input type="checkbox" class="u-perm" value="attendance" checked style="width:auto;flex:0 0 auto;margin:0"><span style="flex:1 1 auto">الغياب</span></label>' +
    '<label style="display:flex;flex-direction:row;align-items:center;gap:10px;margin-top:6px;font-size:14px;color:var(--text)"><input type="checkbox" class="u-perm" value="scores" style="width:auto;flex:0 0 auto;margin:0"><span style="flex:1 1 auto">الدرجات</span></label>' +
    '<button class="btn ghost" id="btn-add-user">إضافة المساعد</button></div>';
  ((S.data && S.data.users) || []).forEach((u) => {
    h += '<div class="item"><div class="row between"><div><div class="t">' + u.name +
      '</div><div class="s">' + u.code + ' · ' + (u.role === 'أدمن' ? 'أدمن' : permsLabel(u.perms)) + '</div></div>' +
      '<span class="pill ' + (u.status === 'مفعّل' ? 'ok' : 'bad') + '">' + u.status + '</span></div>' +
      (u.role === 'أدمن' ? '' : '<button class="btn ghost" data-toggle="' + u.code + '" data-status="' +
        (u.status === 'مفعّل' ? 'موقوف' : 'مفعّل') + '">' +
        (u.status === 'مفعّل' ? 'إيقاف' : 'تفعيل') + '</button>') + '</div>';
  });
  return h;
}

function permsLabel(p) {
  const raw = String(p || '').trim();
  if (!raw) return '';
  if (raw === 'الاتنين') return 'غياب ودرجات';
  const map = { attendance: 'غياب', scores: 'درجات', students: 'الطلبة', 'غياب': 'غياب', 'درجات': 'درجات', 'طلبة': 'الطلبة' };
  const names = raw.split(/[,\s|]+/).map((x) => map[x] || x).filter(Boolean);
  return names.join(' + ');
}

/* ---------- ربط الأحداث ---------- */

function bindView() {
  const g = $('sel-group');
  if (g) g.onchange = () => { S.group = g.value; render(); };
  const ex = $('sel-exam');
  if (ex) ex.onchange = () => { S.exam = ex.value; render(); };

  document.querySelectorAll('.seg').forEach((seg) => {
    seg.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        seg.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
      };
    });
  });

  const saveAtt = $('btn-save-att');
  if (saveAtt) saveAtt.onclick = async () => {
    const session = 'S-' + S.group + '-' + today();
    const records = [];
    document.querySelectorAll('.stu[data-student]').forEach((row) => {
      const on = row.querySelector('.seg button.on');
      records.push({ student: row.dataset.student, status: on ? on.dataset.v : 'حاضر' });
    });
    const payload = { session, records };
    if (online()) {
      try {
        const r = await api('attendance.save', payload);
        if (r.ok) {
          toast('اتحفظ ' + r.saved + ' طالب');
          if (r.conflicts && r.conflicts.length) toast('فيه ' + r.conflicts.length + ' تعارض — اتساب زي ما كان', 3000);
          refresh();
          return;
        }
        toast(r.error || 'مشكلة');
      } catch (e) { enqueue('attendance.save', payload); toast('النت قطع — اتحفظ على الجهاز'); }
    } else {
      enqueue('attendance.save', payload);
      toast('أوفلاين — اتحفظ على الجهاز وهيتزامن لوحده');
    }
  };

  const saveSc = $('btn-save-scores');
  if (saveSc) saveSc.onclick = async () => {
    const records = [];
    document.querySelectorAll('.stu[data-score]').forEach((row) => {
      const v = row.querySelector('.score-in').value.trim();
      if (v !== '') records.push({ student: row.dataset.score, score: Number(v) });
    });
    const payload = { exam: S.exam, records };
    if (online()) {
      try {
        const r = await api('scores.save', payload);
        if (r.ok) { toast('اتحفظ ' + r.saved + ' درجة'); refresh(); return; }
        toast(r.error || 'مشكلة');
      } catch (e) { enqueue('scores.save', payload); toast('النت قطع — اتحفظ على الجهاز'); }
    } else {
      enqueue('scores.save', payload);
      toast('أوفلاين — اتحفظ على الجهاز');
    }
  };

  const newExam = $('btn-new-exam');
  if (newExam) newExam.onclick = async () => {
    const payload = {
      title: $('ex-title').value.trim(),
      max: Number($('ex-max').value || 0),
      group: $('ex-group').value,
      date: today()
    };
    if (!payload.title) return toast('اكتب عنوان الامتحان');
    try {
      const r = await api('exam.create', payload);
      if (r.ok) { toast('اتعمل الامتحان'); S.exam = r.code; refresh(); }
      else toast(r.error || 'مشكلة');
    } catch (e) { toast('محتاج نت لإنشاء امتحان'); }
  };

  const addSt = $('btn-add-student');
  if (addSt) addSt.onclick = async () => {
    const payload = {
      name: $('st-name').value.trim(),
      phone: $('st-phone').value.trim(),
      parent: $('st-parent').value.trim(),
      group: $('st-group').value
    };
    if (!payload.name) return toast('اكتب اسم الطالب');
    try {
      const r = await api('student.save', payload);
      if (r.ok) { toast('اتضاف — كوده ' + r.code); refresh(); }
      else toast(r.error || 'مشكلة');
    } catch (e) { toast('محتاج نت لإضافة طالب'); }
  };

  const addGr = $('btn-add-group');
  if (addGr) addGr.onclick = async () => {
    const payload = { name: $('gr-name').value.trim(), day: $('gr-day').value.trim(), time: $('gr-time').value.trim() };
    if (!payload.name) return toast('اكتب اسم المجموعة');
    try {
      const r = await api('group.save', payload);
      if (r.ok) { toast('اتضافت المجموعة'); refresh(); }
      else toast(r.error || 'مشكلة');
    } catch (e) { toast('محتاج نت'); }
  };

  const saveMe = $('btn-save-me');
  if (saveMe) saveMe.onclick = async () => {
    const payload = {
      newCode: $('me-code').value.trim().toUpperCase(),
      oldPin: $('me-oldpin').value.trim(),
      newPin: $('me-newpin').value.trim()
    };
    if (!payload.newCode && !payload.newPin) return toast('مفيش تغيير');
    try {
      const r = await api('account.update', payload);
      if (r.ok) {
        S.token = r.token; S.user = r.user;
        localStorage.setItem('tp_token', r.token);
        save('tp_user', r.user);
        $('who').textContent = S.user.name + ' — أدمن';
        toast('اتحفظت بياناتك — كودك بقى ' + r.user.code);
        refresh();
      } else toast(r.error || 'مشكلة');
    } catch (e) { toast('محتاج نت'); }
  };

  const addUser = $('btn-add-user');
  if (addUser) addUser.onclick = async () => {
    const payload = {
      name: $('u-name').value.trim(),
      code: $('u-code').value.trim().toUpperCase(),
      pin: $('u-pin').value.trim(),
      perms: Array.from(document.querySelectorAll('.u-perm')).filter((c) => c.checked).map((c) => c.value)
    };
    if (!payload.name || !payload.code || !payload.pin) return toast('كمّل البيانات');
    if (!payload.perms.length) return toast('اختار صلاحية واحدة على الأقل');
    try {
      const r = await api('user.save', payload);
      if (r.ok) { toast('اتضاف المساعد'); refresh(); }
      else toast(r.error || 'مشكلة');
    } catch (e) { toast('محتاج نت'); }
  };

  document.querySelectorAll('[data-toggle]').forEach((b) => {
    b.onclick = async () => {
      const u = ((S.data && S.data.users) || []).find((x) => String(x.code) === b.dataset.toggle);
      if (!u) return;
      try {
        const r = await api('user.save', { code: u.code, name: u.name, perms: u.perms, status: b.dataset.status });
        if (r.ok) refresh(); else toast(r.error || 'مشكلة');
      } catch (e) { toast('محتاج نت'); }
    };
  });

  const flushBtn = $('btn-flush');
  if (flushBtn) flushBtn.onclick = flush;
}

/* ---------- ولي الأمر ---------- */

async function openParent() {
  const code = $('in-student').value.trim();
  if (!code) return ($('parent-msg').textContent = 'اكتب كود الطالب');
  $('parent-msg').textContent = '';
  try {
    const r = await api('parent', { code }, false);
    if (!r.ok) return ($('parent-msg').textContent = r.error || 'الكود مش موجود');
    renderCard(r.card, r.settings);
    show('screen-card');
  } catch (e) {
    $('parent-msg').textContent = 'الصفحة دي محتاجة نت';
  }
}

function renderCard(c, st) {
  $('card-sub').textContent = (st && st.teacher) ? st.teacher : '';
  let h = '<div class="card"><div class="t" style="font-size:19px;font-weight:800">' + c.name + '</div>' +
    '<div class="s" style="color:var(--muted);font-size:13px;margin-top:4px">' + c.group + ' · ' + c.grade + '</div></div>';
  h += '<div class="stat"><div><b>' + c.attendance.pct + '%</b><span>الحضور</span></div>' +
       '<div><b>' + (c.average || 0) + '%</b><span>المتوسط</span></div></div>';
  h += '<div class="card"><div class="row between"><span>المستوى</span><span class="pill ' +
       (c.level === 'ممتاز' || c.level === 'جيد جدًا' ? 'ok' : c.level === 'يحتاج متابعة' ? 'bad' : 'warn') + '">' +
       c.level + '</span></div>' +
       '<div class="row between" style="margin-top:10px"><span>الحضور والغياب</span><span>' +
       'حضر ' + c.attendance.present + ' · غاب ' + c.attendance.absent + '</span></div></div>';

  h += '<div class="card"><div class="t" style="font-weight:700;margin-bottom:8px">الدرجات</div>';
  if (!c.scores.length) h += '<div class="empty">مفيش درجات لسه</div>';
  c.scores.forEach((s) => {
    h += '<div class="row between" style="padding:7px 0;border-bottom:1px dashed var(--line)">' +
      '<span>' + s.title + '</span><span>' + s.score + ' من ' + s.max + '</span></div>';
  });
  h += '</div>';

  if (c.absences.length) {
    h += '<div class="card"><div class="t" style="font-weight:700;margin-bottom:8px">آخر الغياب</div>';
    c.absences.slice(0, 5).forEach((a) => {
      h += '<div class="row between" style="padding:6px 0"><span>' + a.date + '</span><span class="pill bad">غايب</span></div>';
    });
    h += '</div>';
  }

  if (c.notes.length) {
    h += '<div class="card"><div class="t" style="font-weight:700;margin-bottom:8px">ملاحظات المدرس</div>';
    c.notes.forEach((n) => { h += '<div class="s" style="color:var(--muted);font-size:14px;margin-bottom:6px">' + n.date + ' — ' + n.text + '</div>'; });
    h += '</div>';
  }

  if (st && st.whatsapp) {
    h += '<a class="btn primary" style="display:block;text-align:center;text-decoration:none" href="https://wa.me/' +
      st.whatsapp + '">تواصل مع المدرس على واتساب</a>';
  }
  $('card-view').innerHTML = h;
}

/* ---------- بدء التشغيل ---------- */

$('btn-login').onclick = login;
$('in-pin').addEventListener('keydown', (e) => { if (e.key === 'Enter') login(); });
$('btn-setpin').onclick = setPin;
$('btn-parent').onclick = openParent;
$('in-student').addEventListener('keydown', (e) => { if (e.key === 'Enter') openParent(); });
$('btn-logout').onclick = logout;
$('btn-back').onclick = () => show('screen-login');

document.querySelectorAll('[data-login]').forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll('[data-login]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    const staff = b.dataset.login === 'staff';
    $('login-staff').classList.toggle('hidden', !staff);
    $('login-parent').classList.toggle('hidden', staff);
  };
});

document.querySelectorAll('.bottom button').forEach((b) => {
  b.onclick = () => { S.view = b.dataset.view; render(); };
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

if (S.token && S.user) enterApp();
