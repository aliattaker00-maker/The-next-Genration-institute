const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');

const dir = path.join(app.getPath('documents'), 'TNGI-Fees');
const file = path.join(dir, 'data.json');
const bk = path.join(dir, 'backups');
fs.mkdirSync(bk, { recursive: true });

function findGoogleDriveDir() {
  const home = app.getPath('home');
  const candidates = [
    path.join(home, 'Google Drive'),
    path.join(home, 'My Drive'),
    'G:\\My Drive',
    'D:\\Google Drive'
  ];
  for (const c of candidates) {
    try { if (fs.existsSync(c)) return c; } catch {}
  }
  return null;
}

ipcMain.on('load', (e) => {
  try { e.returnValue = fs.readFileSync(file, 'utf8'); }
  catch { e.returnValue = null; }
});

ipcMain.on('save', (e, json) => {
  try {
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, json, 'utf8');
    fs.renameSync(tmp, file);
    fs.writeFileSync(path.join(bk, 'backup-' + new Date().toISOString().slice(0, 10) + '.json'), json, 'utf8');
    fs.readdirSync(bk).sort().slice(0, -30).forEach((x) => fs.unlinkSync(path.join(bk, x)));
    e.returnValue = true;
  } catch {
    e.returnValue = false;
  }
});

ipcMain.on('syncDrive', (e, json, folderName) => {
  try {
    const gdir = findGoogleDriveDir();
    if (!gdir) { e.returnValue = { ok: false, reason: 'Google Drive folder not found' }; return; }
    const targetDir = path.join(gdir, folderName || 'TNGI-Fees-Backup');
    fs.mkdirSync(targetDir, { recursive: true });
    const targetFile = path.join(targetDir, 'tngi-live-backup.json');
    fs.writeFileSync(targetFile + '.tmp', json, 'utf8');
    fs.renameSync(targetFile + '.tmp', targetFile);
    e.returnValue = { ok: true, path: targetFile };
  } catch (err) {
    e.returnValue = { ok: false, reason: String(err) };
  }
});

try {
  http.createServer((req, res) => {
    let summary = { todayCollected: 0, todayReceiptsCount: 0, totalOutstanding: 0, updatedAt: 'No data yet', recentToday: [] };
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (raw.ownerSummary) summary = raw.ownerSummary;
    } catch {}
    if (req.url === '/api/summary') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(summary));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>TNGI Owner Summary</title>
    <style>body{font-family:system-ui;background:#fffbeb;color:#1f1616;padding:18px;max-width:480px;margin:auto}
    .card{background:#fff;border:1px solid #f3d59b;border-radius:12px;padding:16px;margin-bottom:14px}
    h2{margin:0 0 6px;color:#7f1d1d}.big{font-size:28px;font-weight:800;color:#15803d;margin:6px 0}
    .row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px dashed #fde68a}</style></head>
    <body><div class="card"><h2>The Next Generation Institute</h2><div>Today's Collection (${summary.date || ''})</div>
    <div class="big">PKR ${Number(summary.todayCollected || 0).toLocaleString()}</div>
    <small>Receipts: ${summary.todayReceiptsCount || 0} | Total Outstanding: PKR ${Number(summary.totalOutstanding || 0).toLocaleString()}</small></div>
    <div class="card"><b>Today's Entries</b>${(summary.recentToday || []).map(x => `<div class="row"><span>${x.studentName} (${x.className} - ${x.month})</span><b>PKR ${Number(x.amount).toLocaleString()}</b></div>`).join('') || '<p>No entries recorded today.</p>'}</div></body></html>`);
  }).listen(4545, '0.0.0.0');
} catch {}

app.whenReady().then(() => {
  const w = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  w.loadFile('index.html');
});

app.on('window-all-closed', () => app.quit());
