/* The Next Generation Institute — Fee Management System */
const App = (() => {
  const KEY = 'tngi_fees_v4', SESSION = 'tngi_session', FLASH = 'tngi_flash';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTH_FULL = {
    Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June',
    Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December'
  };
  const LIMIT = 3; // > 3 unpaid active months => Overdue alert

  const ymNum = (yr, i) => Number(yr) * 12 + i;
  const nowNum = () => { const d = new Date(); return d.getFullYear() * 12 + d.getMonth(); };
  const currentYM = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };
  const startNum = (s) => {
    if (!s || !s.start) return -Infinity;
    const [y, m] = String(s.start).split('-').map(Number);
    if (!y || !m) return -Infinity;
    return y * 12 + (m - 1);
  };

  // 'na' = before joining month (not charged), 'future' = upcoming month, 'on' = active month
  const monthState = (s, m, yr) => {
    const n = ymNum(yr, MONTHS.indexOf(m));
    if (n < startNum(s)) return 'na';
    if (n > nowNum()) return 'future';
    return 'on';
  };
  const isActive = (s, m, yr) => monthState(s, m, yr) === 'on';

  const todayISO = () => new Date().toISOString().slice(0, 10);
  const nowStamp = () => new Date().toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true
  });

  const mkYear = (paidList = null, stamp = nowStamp(), yr = null, fee = 0, startYM = null) => {
    const obj = {};
    const Y = yr ?? String(new Date().getFullYear());
    const sNum = startYM ? (() => { const [y, m] = startYM.split('-').map(Number); return y * 12 + (m - 1); })() : -Infinity;
    MONTHS.forEach((m, i) => {
      const mNum = ymNum(Y, i);
      const active = mNum >= sNum && mNum <= nowNum();
      const isPaid = paidList ? paidList.includes(m) : false;
      const f = Number(fee) || 0;
      obj[m] = {
        paid: active && isPaid,
        paidAmount: active && isPaid ? f : 0,
        paidAt: active && isPaid ? stamp : null,
        fee: f
      };
    });
    return obj;
  };

  const ensureStudentYears = (stu, activeYear) => {
    if (!stu.start) stu.start = `${activeYear}-01`;
    if (!stu.years || typeof stu.years !== 'object') {
      stu.years = { [activeYear]: mkYear([], null, activeYear, stu.monthlyFee, stu.start) };
    }
    if (!stu.years[activeYear]) {
      stu.years[activeYear] = mkYear([], null, activeYear, stu.monthlyFee, stu.start);
    }
    MONTHS.forEach((m) => {
      let cur = stu.years[activeYear][m];
      if (typeof cur === 'boolean') {
        cur = { paid: cur, paidAmount: cur ? stu.monthlyFee : 0, paidAt: cur ? nowStamp() : null, fee: stu.monthlyFee };
      } else if (!cur) {
        cur = { paid: false, paidAmount: 0, paidAt: null, fee: stu.monthlyFee };
      }
      if (cur.fee == null) cur.fee = Number(stu.monthlyFee) || 0;
      if (cur.paidAmount == null) cur.paidAmount = cur.paid ? cur.fee : 0;
      if (monthState(stu, m, activeYear) === 'na') {
        cur.paid = false;
        cur.paidAmount = 0;
        cur.paidAt = null;
      } else {
        cur.paid = cur.fee > 0 && Number(cur.paidAmount) >= Number(cur.fee);
      }
      stu.years[activeYear][m] = cur;
    });
    return stu.years[activeYear];
  };

  const defaults = () => {
    const cy = String(new Date().getFullYear());
    const ny = String(Number(cy) + 1);
    const stamp = nowStamp();
    return {
      isOnline: true,
      activeYear: cy,
      years: [cy, ny],
      admin: { username: 'admin', passwordHash: btoa('admin123'), phone: '+923001234567', email: 'ali456shakeel8@gmail.com' },
      cloud: { syncUrl: '', driveFolder: 'TNGI-Fees-Backup', lastSyncAt: null, lastSyncStatus: 'Ready' },
      pendingOtp: null,
      payments: [],
      students: [
        {
          id: 1, name: 'Hamza Tariq', className: 'Class 9', phone: '+923009876543', monthlyFee: 5000,
          channel: 'WhatsApp', start: `${cy}-01`,
          years: { [cy]: mkYear(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'], stamp, cy, 5000, `${cy}-01`) }
        },
        {
          id: 2, name: 'Ayesha Siddiqui', className: 'Class 7', phone: '+923215554433', monthlyFee: 4000,
          channel: 'WhatsApp', start: `${cy}-01`,
          years: { [cy]: mkYear(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'], stamp, cy, 4000, `${cy}-01`) }
        },
        {
          id: 3, name: 'Ali Raza', className: 'Class 4', phone: '+923334445566', monthlyFee: 2000,
          channel: 'WhatsApp', start: `${cy}-11`,
          years: { [cy]: mkYear([], null, cy, 2000, `${cy}-11`) }
        }
      ],
      queue: [], sent: [], notified: []
    };
  };

  let state = load();
  normalizeState();

  function normalizeState() {
    const def = defaults();
    if (!state.activeYear) state.activeYear = def.activeYear;
    if (!Array.isArray(state.years) || !state.years.length) state.years = [state.activeYear];
    if (!state.years.includes(state.activeYear)) state.years.push(state.activeYear);
    state.years.sort();
    if (!Array.isArray(state.payments)) state.payments = [];
    if (!state.cloud || typeof state.cloud !== 'object') state.cloud = def.cloud;
    (state.students || []).forEach((s) => ensureStudentYears(s, state.activeYear));
  }

  function load() {
    try {
      const r = (window.desktop && window.desktop.load()) || localStorage.getItem(KEY);
      return r ? { ...defaults(), ...JSON.parse(r) } : defaults();
    } catch {
      return defaults();
    }
  }

  const buildOwnerSummary = () => {
    const today = todayISO();
    const todayPayments = (state.payments || []).filter((p) => (p.date || '').slice(0, 10) === today);
    const todayCollected = todayPayments.reduce((a, p) => a + (Number(p.amount) || 0), 0);
    const totalOutstanding = (state.students || []).reduce((a, s) => a + dues(s, state.activeYear), 0);
    return {
      institute: 'The Next Generation Institute',
      updatedAt: nowStamp(),
      date: today,
      activeYear: state.activeYear,
      todayCollected,
      todayReceiptsCount: todayPayments.length,
      totalStudents: (state.students || []).length,
      totalOutstanding,
      recentToday: todayPayments.slice(-20).reverse()
    };
  };

  const save = (triggerSync = true) => {
    normalizeState();
    try {
      const payload = { ...state, ownerSummary: buildOwnerSummary() };
      const j = JSON.stringify(payload);
      if (window.desktop) window.desktop.save(j);
      localStorage.setItem(KEY, j);
      if (triggerSync && state.isOnline) scheduleAutoSync(j);
    } catch {}
  };

  let syncTimer = null;
  function scheduleAutoSync(jsonStr) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncNow(jsonStr, true), 1200);
  }

  async function syncNow(jsonStr = null, silent = false) {
    if (!state.isOnline) {
      if (!silent) toast('Offline: Backup will sync automatically when internet returns.');
      return false;
    }
    const payload = jsonStr || JSON.stringify({ ...state, ownerSummary: buildOwnerSummary() });
    let done = false;
    if (window.desktop && typeof window.desktop.syncDrive === 'function') {
      try {
        const res = window.desktop.syncDrive(payload, state.cloud?.driveFolder || 'TNGI-Fees-Backup');
        if (res && res.ok) done = true;
      } catch {}
    }
    if (state.cloud?.syncUrl) {
      try {
        const r = await fetch(state.cloud.syncUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload
        });
        if (r.ok) done = true;
      } catch {}
    }
    state.cloud.lastSyncAt = nowStamp();
    state.cloud.lastSyncStatus = done ? 'Synced to Cloud / Drive' : 'Saved Locally (Online)';
    try {
      const j = JSON.stringify({ ...state, ownerSummary: buildOwnerSummary() });
      if (window.desktop) window.desktop.save(j);
      localStorage.setItem(KEY, j);
    } catch {}
    if (!silent) toast(done ? 'Cloud & Drive backup synced!' : 'Local backup updated.');
    return done;
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => 'PKR ' + Number(n || 0).toLocaleString();

  const getYearMonths = (s, yr = state.activeYear) => ensureStudentYears(s, yr);
  const monthEntry = (s, m, yr = state.activeYear) => {
    const e = getYearMonths(s, yr)[m];
    const st = monthState(s, m, yr);
    if (st === 'na') return { paid: false, paidAmount: 0, dueAmount: 0, paidAt: null, fee: 0, state: 'na' };
    const fee = Number(e?.fee ?? s.monthlyFee) || 0;
    const paidAmount = Math.max(0, Math.min(fee, Number(e?.paidAmount ?? (e?.paid ? fee : 0)) || 0));
    const dueAmount = Math.max(0, fee - paidAmount);
    return { ...e, fee, paidAmount, dueAmount, paid: fee > 0 && dueAmount === 0, state: st };
  };
  const isPaid = (s, m, yr = state.activeYear) => monthEntry(s, m, yr).paid;
  const paidAt = (s, m, yr = state.activeYear) => getYearMonths(s, yr)[m]?.paidAt || '';

  const unpaid = (s, yr = state.activeYear) => MONTHS.filter((m) => isActive(s, m, yr) && !isPaid(s, m, yr));
  const dues = (s, yr = state.activeYear) => unpaid(s, yr).reduce((t, m) => t + monthEntry(s, m, yr).dueAmount, 0);
  const isOverdue = (s, yr = state.activeYear) => unpaid(s, yr).length > LIMIT;
  const validPhone = (p) => /^\+?\d{10,14}$/.test(String(p || '').replace(/[\s-]/g, ''));

  const whatsappUrl = (phone, text) => {
    let digits = String(phone || '').replace(/\D/g, '');
    if (digits.startsWith('0') && digits.length === 11) digits = '92' + digits.slice(1);
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  };

  const setYear = (yr) => {
    const y = String(yr).trim();
    if (!/^\d{4}$/.test(y)) return false;
    if (!state.years.includes(y)) state.years.push(y);
    state.years.sort();
    state.activeYear = y;
    state.students.forEach((s) => ensureStudentYears(s, y));
    save();
    return true;
  };

  const addNextYear = () => {
    const next = String(Math.max(...state.years.map(Number)) + 1);
    setYear(next);
    return next;
  };

  /* ---- session ---- */
  const loggedIn = () => sessionStorage.getItem(SESSION) === '1';
  const login = (u, p) => {
    if (u === state.admin.username && btoa(p) === state.admin.passwordHash) { sessionStorage.setItem(SESSION, '1'); return true; }
    return false;
  };
  const logout = () => { sessionStorage.removeItem(SESSION); location.href = 'index.html'; };

  /* ---- toast / flash ---- */
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 3000);
  }
  const flash = (msg) => sessionStorage.setItem(FLASH, msg);

  /* ---- messaging ---- */
  function flush() {
    if (!state.isOnline || !state.queue.length) return 0;
    const n = state.queue.length;
    state.sent.push(...state.queue.map((m) => ({ ...m, sentAt: Date.now() })));
    state.queue = []; save(); return n;
  }
  function checkOverdue() {
    let created = 0;
    state.students.filter((s) => isOverdue(s, state.activeYear)).forEach((s) => {
      const key = `${state.activeYear}:${s.id}`;
      if (state.notified.includes(key)) return;
      const list = unpaid(s, state.activeYear);
      const msg = {
        id: Date.now() + Math.random(), studentId: s.id, year: state.activeYear, phone: s.phone, channel: 'WhatsApp', at: Date.now(),
        text: `The Next Generation Institute (${state.activeYear}): Fee reminder for ${s.name} (${s.className}). Unpaid months (${list.length}): ${list.join(', ')}. Total Due: PKR ${dues(s, state.activeYear)}.`
      };
      state.notified.push(key); state.queue.push(msg); created++;
    });
    const sentNow = flush(); save();
    return { created, sentNow };
  }

  /* ---- fee payment & auto date/time ---- */
  function recordFeePayment(studentId, month, amountPaid, yr = state.activeYear) {
    const s = state.students.find((x) => x.id === Number(studentId));
    if (!s) return null;
    if (monthState(s, month, yr) === 'na') return null;
    const ym = getYearMonths(s, yr);
    const cur = monthEntry(s, month, yr);
    const amt = Math.max(0, Number(amountPaid) || 0);
    if (amt <= 0) return null;
    const newPaidTotal = Math.min(cur.fee, cur.paidAmount + amt);
    const stamp = nowStamp();
    ym[month] = {
      paid: newPaidTotal >= cur.fee,
      paidAmount: newPaidTotal,
      paidAt: stamp,
      fee: cur.fee
    };
    const updated = monthEntry(s, month, yr);
    const receipt = {
      receiptNo: 'VCH-' + String(Date.now()).slice(-6),
      date: todayISO(),
      stamp,
      studentId: s.id,
      studentName: s.name,
      className: s.className,
      phone: s.phone,
      year: yr,
      month,
      monthFull: MONTH_FULL[month] || month,
      monthlyFee: updated.fee,
      amountReceivedNow: amt,
      totalPaidForMonth: updated.paidAmount,
      monthDue: updated.dueAmount,
      totalStudentDue: dues(s, yr)
    };
    state.payments.push({
      id: receipt.receiptNo,
      date: receipt.date,
      stamp: receipt.stamp,
      studentId: s.id,
      studentName: s.name,
      className: s.className,
      month,
      year: yr,
      amount: amt,
      monthDue: updated.dueAmount
    });
    if (!isOverdue(s, yr)) {
      state.notified = state.notified.filter((x) => x !== `${yr}:${s.id}` && x !== s.id);
    }
    save();
    return receipt;
  }

  function toggleMonth(id, m, yr = state.activeYear) {
    const s = state.students.find((x) => x.id === Number(id));
    if (!s) return null;
    if (monthState(s, m, yr) === 'na') return null;
    const ym = getYearMonths(s, yr);
    const cur = monthEntry(s, m, yr);
    const nextPaid = !cur.paid;
    const stamp = nextPaid ? nowStamp() : null;
    ym[m] = {
      paid: nextPaid,
      paidAmount: nextPaid ? cur.fee : 0,
      paidAt: stamp,
      fee: cur.fee
    };
    if (nextPaid) {
      state.payments.push({
        id: 'VCH-' + String(Date.now()).slice(-6),
        date: todayISO(),
        stamp,
        studentId: s.id,
        studentName: s.name,
        className: s.className,
        month: m,
        year: yr,
        amount: cur.dueAmount || cur.fee,
        monthDue: 0
      });
    }
    if (!isOverdue(s, yr)) {
      state.notified = state.notified.filter((x) => x !== `${yr}:${s.id}` && x !== s.id);
    }
    save();
    return ym[m];
  }

  /* ---- page shell ---- */
  const NAV = [
    ['fees.html', 'fees', '💰', 'Fee Collection'],
    ['dashboard.html', 'dashboard', '📊', 'Dashboard & Owner'],
    ['students.html', 'students', '🎓', 'Students'],
    ['reminders.html', 'reminders', '🔔', 'Due List & Alerts'],
    ['settings.html', 'settings', '⚙️', 'Settings & Backup']
  ];
  function page(active, title, subtitle) {
    if (!loggedIn()) { location.replace('index.html'); return false; }
    normalizeState();
    document.title = title + ' | The Next Generation Institute';
    document.getElementById('sidebar').innerHTML = `
      <div class="sb-brand"><b>The Next Generation Institute</b><span>Fee Management System (${esc(state.activeYear)})</span></div>
      <nav class="sb-nav">${NAV.map((n) => `<a href="${n[0]}" class="${n[1] === active ? 'active' : ''}">${n[2]} ${n[3]}</a>`).join('')}</nav>
      <div class="sb-foot"><button class="btn ghost" style="width:100%;justify-content:center" id="logoutBtn">Logout</button></div>`;
    document.getElementById('topbar').innerHTML = `
      <button class="menu-btn" id="menuBtn" aria-label="Menu">☰</button>
      <div><h1>${esc(title)}</h1><p>${esc(subtitle || '')}</p></div>
      <div class="tb-right">
        <select id="topYearSel" aria-label="Active Year" style="width:auto;margin:0;padding:6px 10px;font-weight:700">
          ${state.years.map((y) => `<option value="${esc(y)}" ${y === state.activeYear ? 'selected' : ''}>Year ${esc(y)}</option>`).join('')}
        </select>
        <button class="btn sm ghost" id="topAddYearBtn" type="button" title="Add Next Year">+ Year</button>
        <button class="badge-conn" id="connBtn" title="Internet status & auto-backup"></button>
      </div>`;
    document.getElementById('logoutBtn').onclick = logout;
    document.getElementById('menuBtn').onclick = () => document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('topYearSel').onchange = (e) => {
      setYear(e.target.value);
      toast(`Switched to Year ${state.activeYear}`);
      if (App.onChange) App.onChange(); else location.reload();
    };
    document.getElementById('topAddYearBtn').onclick = () => {
      const y = addNextYear();
      toast(`Year ${y} added and selected`);
      if (App.onChange) App.onChange(); else location.reload();
    };
    document.getElementById('connBtn').onclick = () => {
      state.isOnline = navigator.onLine;
      flush(); save(); connBadge();
      if (state.isOnline) syncNow(null, false);
      else toast('Offline mode: Data saved safely on computer.');
      if (App.onChange) App.onChange();
    };
    connBadge();
    const f = sessionStorage.getItem(FLASH);
    if (f) { sessionStorage.removeItem(FLASH); toast(f); }
    return true;
  }
  function connBadge() {
    const b = document.getElementById('connBtn'); if (!b) return;
    b.className = 'badge-conn ' + (state.isOnline ? 'on' : 'off');
    b.textContent = state.isOnline ? '● Online' : '● Offline';
  }

  return {
    MONTHS, MONTH_FULL, LIMIT, monthState, isActive, startNum, nowNum, ymNum, currentYM, mkYear,
    ensureStudentYears, getYearMonths, monthEntry, isPaid, paidAt, nowStamp, todayISO, buildOwnerSummary,
    get state() { return state; }, save, syncNow, esc, money, unpaid, dues, isOverdue, validPhone, whatsappUrl,
    setYear, addNextYear, recordFeePayment, toggleMonth, loggedIn, login, logout, toast, flash, flush, checkOverdue, page, connBadge, onChange: null,
    resetData() { state = defaults(); save(); },
    replaceState(s) { state = { ...defaults(), ...s }; normalizeState(); save(); },
    monthPills(s, clickable, yr = state.activeYear) {
      return `<div class="months">${MONTHS.map((m) => {
        const st = monthState(s, m, yr), e = monthEntry(s, m, yr);
        if (st === 'na') return `<span class="m na static" title="Not enrolled yet (Joined ${esc(s.start)})">${m}</span>`;
        const isPartial = !e.paid && e.paidAmount > 0;
        const cls = e.paid ? 'paid' : isPartial ? 'partial' : st === 'future' ? 'future' : 'due';
        const tip = e.paid
          ? `Paid on ${e.paidAt || 'N/A'} | PKR ${e.paidAmount}`
          : isPartial
            ? `Paid PKR ${e.paidAmount}, Due PKR ${e.dueAmount} (${e.paidAt || ''})`
            : st === 'future'
              ? `Upcoming Month | Fee: PKR ${e.fee}`
              : `Unpaid | Fee: PKR ${e.fee}`;
        const sub = e.paid
          ? (e.paidAt ? e.paidAt.split(',')[0] : 'Paid')
          : isPartial
            ? `${e.paidAmount}/${e.fee}`
            : '';
        return `<span class="m ${cls} ${clickable ? '' : 'static'}" title="${esc(tip)}" ${clickable ? `data-id="${s.id}" data-m="${m}"` : ''}>${m}${sub ? `<small>${esc(sub)}</small>` : ''}</span>`;
      }).join('')}</div>`;
    }
  };
})();
window.addEventListener('beforeunload', () => App.save(false));
window.addEventListener('online', () => { App.state.isOnline = true; App.flush(); App.syncNow(null, true); App.connBadge(); App.onChange && App.onChange(); });
window.addEventListener('offline', () => { App.state.isOnline = false; App.connBadge(); App.onChange && App.onChange(); });
App.state.isOnline = navigator.onLine;
{
  const cy = String(new Date().getFullYear());
  if (!App.state.years.includes(cy)) { App.state.years.push(cy); App.state.years.sort(); App.save(false); }
}
