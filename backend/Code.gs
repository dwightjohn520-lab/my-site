/*****************************************************************
 * MCH-PMS | Magbenteh Community Hospital Pharmacy Management System
 * Code.gs  -  the ONLY Apps Script file (API backend, Google Sheets database)
 * Open the target spreadsheet, then use Extensions > Apps Script.
 * Run setup() once in that bound project, then deploy as a web app.
 *    Execute as: Me  |  Who has access: Anyone   3) Copy the /exec URL into config.js
 *****************************************************************/
var CFG = { SESSION: 21600, ROUNDS: 1000, MAX_FAILS: 5, YMIN: 2026, YMAX: 2040 };
var RECYCLE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
var SUPER = 'Super Admin', ADMIN = 'Admin', PHARMACIST = 'Pharmacist';
var PERMS = ['view', 'add', 'edit', 'delete', 'pdf', 'financial', 'charts'];
var DEF = { view: true, add: true, edit: true, delete: false, pdf: true, financial: true, charts: true };
var COMMON = ['CreatedBy', 'CreatedByName', 'CreatedAt', 'DeletedAt'];
var SCHEMA = {
  Users: ['ID', 'FullName', 'Email', 'Username', 'PasswordHash', 'Salt', 'Role', 'Status', 'Permissions', 'RegisteredAt', 'LastLogin', 'ProfilePhoto'],
  Consumables: ['ID', 'RefNo', 'Date', 'Month', 'Year', 'Ward', 'Item', 'Quantity', 'UnitCost', 'Total', 'Receiver'].concat(COMMON),
  MOU: ['ID', 'MouId', 'Date', 'Month', 'Year', 'Organization', 'Patient', 'Amount'].concat(COMMON),
  Staff_Medical: ['ID', 'Date', 'Month', 'Year', 'StaffId', 'StaffName', 'Dependent', 'Type', 'Amount'].concat(COMMON),
  Undertaking: ['ID', 'Date', 'Month', 'Year', 'StaffId', 'StaffName', 'Dependent', 'Type', 'Amount'].concat(COMMON),
  Sales: ['ID', 'Date', 'Month', 'Year', 'PatientType', 'Amount'].concat(COMMON),
  Staff_Register: ['ID', 'Name', 'Department', 'Status', 'CreatedAt'],
  Wards: ['ID', 'Name', 'Department', 'Status', 'CreatedAt'],
  Departments: ['ID', 'Name', 'Status', 'CreatedAt'],
  Organizations: ['ID', 'Name', 'Status', 'CreatedAt'],
  Audit_Logs: ['ID', 'Timestamp', 'UserId', 'UserName', 'Action', 'Details'],
  Notifications: ['ID', 'Timestamp', 'UserId', 'Message', 'Read'],
  Settings: ['Key', 'Value'],
  System_Transactions: ['ID', 'Module', 'RecordId', 'Amount', 'Date', 'Type', 'CreatedAt']
};
var TEXT = ['ID', 'RefNo', 'MouId', 'Date', 'StaffId', 'UserId', 'RecordId', 'Username', 'Timestamp', 'CreatedAt', 'DeletedAt'];
var MODS = {
  consumables: { sheet: 'Consumables', amt: 'Total' }, mou: { sheet: 'MOU', amt: 'Amount' },
  medical: { sheet: 'Staff_Medical', amt: 'Amount' }, undertaking: { sheet: 'Undertaking', amt: 'Amount' },
  sales: { sheet: 'Sales', amt: 'Amount' }
};
var REPORT_MODS = ['consumables', 'mou', 'medical', 'undertaking'];
var LOOKUPS = { Wards: 1, Departments: 1, Organizations: 1, Staff_Register: 1 };
var BLOCKED = { Pending: 'Your account is awaiting Super Admin approval.', Rejected: 'Your registration was rejected.',
  Suspended: 'Your account is suspended. Contact the Super Admin.', Deactivated: 'Your account is deactivated. Contact the Super Admin.',
  Deleted: 'This account has been deleted.' };

/* ---------- 1. DATABASE (uses the spreadsheet this project is bound to) ---------- */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No active spreadsheet found. Open the target Google Sheet, then run setup() from Extensions > Apps Script.');
  PropertiesService.getScriptProperties().setProperty('DB_ID', ss.getId());
  _ss = ss;
  ss = ensureDb_();
  ensureRecycleBinTrigger_();
  Logger.log('Database ready in the active spreadsheet: ' + ss.getUrl());
  return ss.getUrl();
}
function authorizeEmailNotifications() {
  var remaining = MailApp.getRemainingDailyQuota();
  Logger.log('Email notifications are authorized. Remaining daily recipient quota: ' + remaining);
  return remaining;
}
var _ss = null;
function db_() {
  if (_ss) return _ss;
  var id = PropertiesService.getScriptProperties().getProperty('DB_ID');
  if (id) {
    try { _ss = SpreadsheetApp.openById(id); }
    catch (e) { throw new Error('Cannot open the configured database spreadsheet. Run setup() from its bound Apps Script project.'); }
  }
  if (!_ss) return ensureDb_();
  var c = CacheService.getScriptCache();
  if (!c.get('SCHEMA_OK_V5')) { ensureDb_(); c.put('SCHEMA_OK_V5', '1', 600); }
  return _ss;
}
function ensureDb_() {
  var P = PropertiesService.getScriptProperties(), id = P.getProperty('DB_ID'), ss = null;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); }
    catch (e) { throw new Error('Cannot open the configured database spreadsheet. Run setup() from its bound Apps Script project.'); }
  } else {
    ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) throw new Error('No active spreadsheet found. Open the target Google Sheet, then run setup() from Extensions > Apps Script.');
    P.setProperty('DB_ID', ss.getId());
  }
  _ss = ss;
  Object.keys(SCHEMA).forEach(function (n) {
    var sh = ss.getSheetByName(n) || ss.insertSheet(n), want = SCHEMA[n], cur = [];
    if (sh.getLastRow() > 0) {
      cur = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(String);
      while (cur.length && cur[cur.length - 1] === '') cur.pop();
    }
    var miss = want.filter(function (c) { return cur.indexOf(c) < 0; });
    if (miss.length) { sh.getRange(1, cur.length + 1, 1, miss.length).setValues([miss]); cur = cur.concat(miss); }
    sh.getRange(1, 1, 1, cur.length).setBackground('#0b2a5b').setFontColor('#ffffff').setFontWeight('bold');
    sh.setFrozenRows(1);
    cur.forEach(function (c, i) { if (TEXT.indexOf(c) >= 0) sh.getRange(2, i + 1, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('@'); });
  });
  migrateLegacyArchives_();
  migrateLegacyRoles_();
  var d = ss.getSheetByName('Sheet1');
  if (d && d.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(d);
  var st = ss.getSheetByName('Settings');
  if (st.getLastRow() < 2) st.getRange(2, 1, 3, 2).setValues([['hospitalName', 'Magbenteh Community Hospital'], ['currency', 'Le'], ['address', 'Magbenteh, Sierra Leone']]);
  return ss;
}
function migrateLegacyRoles_() {
  var properties = PropertiesService.getScriptProperties();
  if (properties.getProperty('ROLE_MIGRATION_V1')) return;
  table_('Users').filter(function (u) { return u.Role === ADMIN; }).forEach(function (u) {
    update_('Users', u._row, { Role: PHARMACIST });
  });
  properties.setProperty('ROLE_MIGRATION_V1', '1');
}
function migrateLegacyArchives_() {
  Object.keys(MODS).forEach(function (k) {
    var sh = _ss.getSheetByName(MODS[k].sheet), last = sh.getLastRow(), headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    var oldIndex = headers.indexOf('Archived'), deletedIndex = headers.indexOf('DeletedAt');
    if (oldIndex < 0) return;
    if (deletedIndex < 0) throw new Error('DeletedAt column is missing from ' + MODS[k].sheet + '.');
    if (last > 1) {
      var oldValues = sh.getRange(2, oldIndex + 1, last - 1, 1).getValues();
      var deletedValues = sh.getRange(2, deletedIndex + 1, last - 1, 1).getValues(), migratedAt = deletionStamp_();
      for (var i = 0; i < oldValues.length; i++) {
        if (String(oldValues[i][0] || '').trim().toLowerCase() === 'yes' && !deletedValues[i][0]) deletedValues[i][0] = migratedAt;
      }
      sh.getRange(2, deletedIndex + 1, deletedValues.length, 1).setValues(deletedValues);
    }
    sh.deleteColumn(oldIndex + 1);
  });
}
function ensureRecycleBinTrigger_() {
  var matches = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'cleanupRecycleBin_'; });
  if (!matches.length) ScriptApp.newTrigger('cleanupRecycleBin_').timeBased().everyDays(1).atHour(3).create();
  for (var i = 1; i < matches.length; i++) ScriptApp.deleteTrigger(matches[i]);
}
function sheet_(n) { var s = db_().getSheetByName(n); if (!s) { ensureDb_(); s = db_().getSheetByName(n); } return s; }
function uid_() { return Utilities.getUuid(); }
function now_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss"); }
function deletionStamp_() { return new Date().toISOString().slice(0, 19) + 'Z'; }
function round2_(n) { return Math.round(n * 100) / 100; }
function norm_(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function clean_(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
function yr_() { return Math.min(CFG.YMAX, Math.max(CFG.YMIN, new Date().getFullYear())); }
function years_() { var a = []; for (var y = CFG.YMIN; y <= CFG.YMAX; y++) a.push(y); return a; }
function table_(name) {
  var s = sheet_(name), last = s.getLastRow(), lc = s.getLastColumn(), out = [];
  if (last < 2) return out;
  var hdr = s.getRange(1, 1, 1, lc).getValues()[0], data = s.getRange(2, 1, last - 1, lc).getValues(), tz = Session.getScriptTimeZone();
  data.forEach(function (row, i) {
    if (row[0] === '' || row[0] === null) return;
    var o = { _row: i + 2 };
    hdr.forEach(function (h, j) { var v = row[j]; if (v instanceof Date) v = Utilities.formatDate(v, tz, h === 'Date' ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm:ss"); o[h] = v; });
    out.push(o);
  });
  return out;
}
function append_(name, objs) {
  if (!objs.length) return;
  var s = sheet_(name), lc = s.getLastColumn(), hdr = s.getRange(1, 1, 1, lc).getValues()[0];
  s.getRange(s.getLastRow() + 1, 1, objs.length, lc).setValues(objs.map(function (o) { return hdr.map(function (h) { return o[h] === undefined ? '' : o[h]; }); }));
}
function update_(name, row, obj) {
  var s = sheet_(name), lc = s.getLastColumn(), hdr = s.getRange(1, 1, 1, lc).getValues()[0], cur = s.getRange(row, 1, 1, lc).getValues()[0];
  s.getRange(row, 1, 1, lc).setValues([hdr.map(function (h, i) { return obj[h] !== undefined ? obj[h] : cur[i]; })]);
}
function find_(name, id) { return table_(name).filter(function (r) { return r.ID === id; })[0]; }
function strip_(r) { var o = {}; for (var k in r) if (k !== '_row') o[k] = r[k]; return o; }
function setting_(k) { var r = table_('Settings').filter(function (x) { return x.Key === k; })[0]; return r ? r.Value : ''; }
function log_(u, action, details) { append_('Audit_Logs', [{ ID: uid_(), Timestamp: now_(), UserId: u ? u.ID : '', UserName: u ? u.FullName : 'System', Action: action, Details: typeof details === 'string' ? details : JSON.stringify(details || {}) }]); }
function notify_(to, msg) { append_('Notifications', [{ ID: uid_(), Timestamp: now_(), UserId: to, Message: msg, Read: '' }]); }

/* ---------- 2. HTTP API ENTRY (front end calls this URL) ---------- */
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return json_(api(null, 'bootstrap', {})); }     // health check: open the /exec URL in a browser
function doPost(e) {
  var b = {}; try { b = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, error: 'Bad request.' }); }
  return json_(api(b.token, b.action, b.params));
}
function api(token, action, p) {
  try {
    p = p || {}; var out;
    if (action === 'bootstrap') out = bootstrap_();
    else if (action === 'register') out = register_(p);
    else if (action === 'login') out = login_(p);
    else out = route_(auth_(token), token, action, p);
    return { ok: true, data: out };
  } catch (e) {
    var m = String(e && e.message || e);
    return { ok: false, error: m === 'SESSION_EXPIRED' ? 'Your session has expired. Please sign in again.' : m, expired: m === 'SESSION_EXPIRED' };
  }
}
function route_(u, token, a, p) {
  switch (a) {
    case 'me': return pub_(u, true);
    case 'logout': CacheService.getScriptCache().remove('S_' + token); log_(u, 'LOGOUT', ''); return true;
    case 'changePassword': return changePassword_(u, p);
    case 'updateProfile': return updateProfile_(u, p);
    case 'transferOwnership': return transferOwnership_(u, p);
    case 'dashboard': need_(u, 'view'); return dashboard_(u);
    case 'reports': need_(u, 'financial'); return reports_(p);
    case 'list': need_(u, 'view'); return list_(p);
    case 'save': return save_(u, p);
    case 'update': return updateRec_(u, p);
    case 'remove': return removeRec_(u, p);
    case 'recycleBin': need_(u, 'delete'); cleanupRecycleBin_(); return recycleBin_(u);
    case 'restoreRecord': need_(u, 'delete'); return restoreRec_(u, p);
    case 'deletePermanently': need_(u, 'delete'); return deleteRecPermanently_(u, p);
    case 'lookups': need_(u, 'view'); return lookups_();
    case 'notifications': return notifications_(u);
  }
  if (u.Role !== SUPER) throw new Error('Only a Super Admin can do this.');
  switch (a) {
    case 'users': return table_('Users').map(function (x) { return pub_(x); });
    case 'userAction': return userAction_(u, p);
    case 'setUserRole': return setUserRole_(u, p);
    case 'deleteUser': return deleteUser_(u, p);
    case 'setPerms': return setPerms_(u, p);
    case 'resetPassword': return resetPassword_(u, p);
    case 'lookupList': if (!LOOKUPS[p.table]) throw new Error('Unknown list.'); return table_(p.table).map(strip_);
    case 'lookupSave': return lookupSave_(u, p);
    case 'lookupToggle': return lookupToggle_(u, p);
    case 'settingsSave': return settingsSave_(u, p);
    case 'audit': return table_('Audit_Logs').sort(function (x, y) { return x.Timestamp < y.Timestamp ? 1 : -1; }).slice(0, 300).map(strip_);
  }
  throw new Error('Unknown action.');
}

/* ---------- 3. AUTH, SESSIONS, PERMISSIONS ---------- */
function hash_(pw, salt) { var d = pw; for (var i = 0; i < CFG.ROUNDS; i++) d = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + d + pw)); return d; }
function perms_(u) {
  var all = {}; PERMS.forEach(function (k) { all[k] = true; });
  if (u.Role === SUPER) return all;
  if (u.Role === PHARMACIST) return { view: true, add: true, edit: true, delete: true, pdf: false, financial: false, charts: false };
  if (u.Role === ADMIN) return { view: true, add: false, edit: false, delete: false, pdf: true, financial: true, charts: true };
  var s = {}; try { s = JSON.parse(u.Permissions || '{}'); } catch (e) { }
  var o = {}; PERMS.forEach(function (k) { o[k] = s[k] === undefined ? DEF[k] : !!s[k]; }); return o;
}
function pub_(u, includePhoto) {
  var out = { id: u.ID, fullName: u.FullName, email: u.Email, username: u.Username, role: u.Role, status: u.Status, perms: perms_(u), registeredAt: u.RegisteredAt, lastLogin: u.LastLogin };
  if (includePhoto) out.profilePhoto = u.ProfilePhoto || '';
  return out;
}
function need_(u, perm) { if (!perms_(u)[perm]) throw new Error('You do not have permission for this action (' + perm + ').'); }
function supers_() { return table_('Users').filter(function (x) { return x.Role === SUPER; }); }
function newSession_(u) {
  var t = uid_() + uid_(), c = CacheService.getScriptCache(); c.put('S_' + t, u.ID, CFG.SESSION);
  var arr = JSON.parse(c.get('UT_' + u.ID) || '[]'); arr.push(t); c.put('UT_' + u.ID, JSON.stringify(arr.slice(-8)), CFG.SESSION); return t;
}
function killSessions_(id) { var c = CacheService.getScriptCache(); JSON.parse(c.get('UT_' + id) || '[]').forEach(function (t) { c.remove('S_' + t); }); c.remove('UT_' + id); }
function auth_(token) {
  var id = token && CacheService.getScriptCache().get('S_' + token); if (!id) throw new Error('SESSION_EXPIRED');
  var u = find_('Users', id); if (!u || u.Status !== 'Active') throw new Error('SESSION_EXPIRED'); return u;
}
function bootstrap_() {
  return { hospital: setting_('hospitalName'), currency: setting_('currency') || 'Le', address: setting_('address'), years: years_(), defaultYear: yr_(), noSuperAdmin: table_('Users').length === 0 };
}
function login_(p) {
  var un = String(p.username || '').trim().toLowerCase(), pw = String(p.password || '');
  if (!un || !pw) throw new Error('Enter your username and password.');
  var c = CacheService.getScriptCache(), fk = 'F_' + un, fails = Number(c.get(fk) || 0);
  if (fails >= CFG.MAX_FAILS) throw new Error('Too many failed attempts. Try again in 10 minutes.');
  var u = table_('Users').filter(function (x) { return String(x.Username).toLowerCase() === un; })[0];
  if (!u || hash_(pw, u.Salt) !== u.PasswordHash || u.Role !== p.role) { c.put(fk, String(fails + 1), 600); log_(null, 'LOGIN_FAILED', un); throw new Error('Invalid username, password or role.'); }
  c.remove(fk);
  if (u.Status !== 'Active') throw new Error(BLOCKED[u.Status] || 'Account not active.');
  update_('Users', u._row, { LastLogin: now_() }); log_(u, 'LOGIN', '');
  return { token: newSession_(u), user: pub_(find_('Users', u.ID), true) };
}
function register_(p) {
  var fn = clean_(p.fullName), em = String(p.email || '').trim(), un = String(p.username || '').trim(), pw = String(p.password || '');
  if (fn.length < 3) throw new Error('Enter your full name.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) throw new Error('Enter a valid email address.');
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(un)) throw new Error('Username: 3-30 letters, numbers, dot, dash or underscore.');
  if (pw.length < 8) throw new Error('Password must be at least 8 characters.');
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var users = table_('Users');
    if (users.some(function (x) { return String(x.Username).toLowerCase() === un.toLowerCase(); })) throw new Error('That username is already taken.');
    if (users.some(function (x) { return String(x.Email).toLowerCase() === em.toLowerCase(); })) throw new Error('That email is already registered.');
    var first = users.length === 0, activeSupers = supers_().filter(function (x) { return x.Status === 'Active'; });
    if (!first && !activeSupers.length) throw new Error('No active Super Admin is available to approve registrations. Contact the system owner.');
      var requestedRole = first ? SUPER : String(p.role || PHARMACIST);
      if (!first && requestedRole !== PHARMACIST && requestedRole !== ADMIN) throw new Error('Choose Pharmacist or Admin.');
    var salt = uid_();
      var rec = { ID: uid_(), FullName: fn, Email: em, Username: un, PasswordHash: hash_(pw, salt), Salt: salt, Role: first ? SUPER : requestedRole, Status: first ? 'Active' : 'Pending', Permissions: JSON.stringify(DEF), RegisteredAt: now_(), LastLogin: '' };
      append_('Users', [rec]); log_(rec, first ? 'REGISTER_SUPER_ADMIN' : 'REGISTER_PENDING', { username: un, role: rec.Role });
    if (first) return { role: SUPER, status: 'Active', message: 'Registered as Super Admin. You can sign in now.' };
      notify_('SUPER', 'New ' + requestedRole + ' registration pending approval: ' + fn);
    var mailWarning = '';
    var recipients = activeSupers.map(function (x) { return String(x.Email || '').trim(); }).filter(function (x) { return x; });
    if (!recipients.length) mailWarning = 'No Super Admin email address is available for the registration alert.';
    else {
      try {
        var mail = {
          to: recipients[0],
          subject: 'MCH-PMS: registration awaiting approval',
          body: 'A new MCH-PMS account is awaiting approval.\n\nName: ' + fn + '\nEmail: ' + em + '\nUsername: ' + un + '\nRequested role: ' + requestedRole + '\n\nSign in to MCH-PMS, open Admin control on your phone or computer, then approve or reject the pending account.'
        };
        if (recipients.length > 1) mail.bcc = recipients.slice(1).join(',');
        MailApp.sendEmail(mail);
      } catch (mailError) {
        mailWarning = 'The account is pending, but the email alert could not be sent: ' + String(mailError && mailError.message || mailError);
        log_(rec, 'REGISTRATION_EMAIL_FAILED', { error: mailWarning });
      }
    }
    return { role: requestedRole, status: 'Pending', message: 'Registration received. A Super Admin must approve your account before you can sign in.', warning: mailWarning };
  } finally { lock.releaseLock(); }
}
function changePassword_(u, p) {
  if (hash_(String(p.oldPassword || ''), u.Salt) !== u.PasswordHash) throw new Error('Current password is incorrect.');
  if (String(p.newPassword || '').length < 8 || String(p.newPassword || '').length > 128) throw new Error('New password must be 8-128 characters.');
  var salt = uid_(); update_('Users', u._row, { Salt: salt, PasswordHash: hash_(p.newPassword, salt) }); log_(u, 'PASSWORD_CHANGED', ''); return true;
}
function updateProfile_(u, p) {
  var fullName = clean_(p.fullName), email = String(p.email || '').trim(), username = String(p.username || '').trim();
  if (fullName.length < 3 || fullName.length > 100) throw new Error('Full name must be 3-100 characters.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) throw new Error('Enter a valid email address.');
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(username)) throw new Error('Username: 3-30 letters, numbers, dot, dash or underscore.');
  var photo = p.profilePhoto === undefined ? (u.ProfilePhoto || '') : String(p.profilePhoto);
  if (photo && (photo.length > 40000 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(photo))) {
    throw new Error('Profile photo must be a JPEG, PNG or WebP image smaller than 30 KB after resizing.');
  }
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var users = table_('Users');
    if (users.some(function (x) { return x.ID !== u.ID && String(x.Username).toLowerCase() === username.toLowerCase(); })) throw new Error('That username is already taken.');
    if (users.some(function (x) { return x.ID !== u.ID && String(x.Email).toLowerCase() === email.toLowerCase(); })) throw new Error('That email is already registered.');
    update_('Users', u._row, { FullName: fullName, Email: email, Username: username, ProfilePhoto: photo });
    log_(u, 'PROFILE_UPDATED', { username: username });
    return pub_(find_('Users', u.ID), true);
  } finally { lock.releaseLock(); }
}
function transferOwnership_(u, p) {
  if (u.Role !== SUPER) throw new Error('Only a Super Admin can do this.');
  if (hash_(String(p.password || ''), u.Salt) !== u.PasswordHash) throw new Error('Password confirmation failed.');
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var t = find_('Users', p.successorId);
    if (!t || t.ID === u.ID || [ADMIN, PHARMACIST].indexOf(t.Role) < 0 || t.Status !== 'Active') throw new Error('The successor must be an existing, active Admin or Pharmacist.');
    update_('Users', t._row, { Role: SUPER }); update_('Users', u._row, { Role: ADMIN });   // successor first: never zero Super Admins
    log_(u, 'OWNERSHIP_TRANSFER', { from: u.FullName, to: t.FullName }); notify_(t.ID, 'You are now a Super Admin.'); return true;
  } finally { lock.releaseLock(); }
}

/* ---------- 4. USER MANAGEMENT (Super Admin) ---------- */
function userAction_(u, p) {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var t = find_('Users', p.id); if (!t) throw new Error('User not found.');
    if (t.ID === u.ID) throw new Error('You cannot change your own status here.');
    if (t.Status === 'Deleted') throw new Error('Deleted accounts cannot be changed.');
    var op = p.op, map = { approve: 'Active', reject: 'Rejected', suspend: 'Suspended', deactivate: 'Deactivated', reactivate: 'Active' };
    if (op === 'promote') { if (t.Role !== ADMIN || t.Status !== 'Active') throw new Error('Only active Admins can be promoted.'); update_('Users', t._row, { Role: SUPER }); killSessions_(t.ID); }
    else if (op === 'demote') {
      if (t.Role !== SUPER) throw new Error('User is not a Super Admin.');
      var activeSuperCount = supers_().filter(function (x) { return x.Status === 'Active'; }).length;
      if (t.Status === 'Active' && activeSuperCount < 2) throw new Error('At least one active Super Admin must remain.');
      update_('Users', t._row, { Role: ADMIN }); killSessions_(t.ID);
    }
    else {
      if (!map[op]) throw new Error('Unknown operation.');
      if (t.Role === SUPER) throw new Error('Demote a Super Admin before changing their status.');
      if (op === 'approve' && t.Status !== 'Pending') throw new Error('Only pending users can be approved.');
      update_('Users', t._row, { Status: map[op] }); if (map[op] !== 'Active') killSessions_(t.ID);
    }
    log_(u, 'USER_' + op.toUpperCase(), { id: t.ID, name: t.FullName }); notify_(t.ID, 'Your account was updated: ' + op + '.'); return true;
  } finally { lock.releaseLock(); }
}
function deleteUser_(u, p) {
  if (u.Role !== SUPER) throw new Error('Only a Super Admin can delete accounts.');
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var target = find_('Users', p.id);
    if (!target || target.Status === 'Deleted') throw new Error('User account not found.');
    var deletingSelf = target.ID === u.ID;
    if (deletingSelf && hash_(String(p.password || ''), target.Salt) !== target.PasswordHash) throw new Error('Enter your current password to delete your account.');
    var activeSupers = supers_().filter(function (x) { return x.Status === 'Active'; });
    var requiresTransfer = target.Role === SUPER && target.Status === 'Active' && activeSupers.length <= 1;
    if (requiresTransfer) {
      var successor = find_('Users', p.successorId);
      if (!successor || successor.ID === target.ID || [ADMIN, PHARMACIST].indexOf(successor.Role) < 0 || successor.Status !== 'Active') {
        throw new Error('Transfer ownership to an active Admin or Pharmacist before deleting the last active Super Admin.');
      }
      update_('Users', successor._row, { Role: SUPER });
      log_(u, 'OWNERSHIP_TRANSFER_BEFORE_DELETE', { from: target.FullName, to: successor.FullName });
      notify_(successor.ID, 'You are now a Super Admin. The previous owner account was deleted.');
    }
    update_('Users', target._row, { Status: 'Deleted' });
    killSessions_(target.ID);
    log_(u, 'USER_DELETED', { id: target.ID, name: target.FullName, bySelf: deletingSelf });
    return { selfDeleted: deletingSelf };
  } finally { lock.releaseLock(); }
}
function setPerms_(u, p) {
  var t = find_('Users', p.id); if (!t) throw new Error('User not found.');
  if (t.Role === SUPER) throw new Error('Super Admins always have full access.');
  var o = {}; PERMS.forEach(function (k) { o[k] = !!(p.perms || {})[k]; });
  update_('Users', t._row, { Permissions: JSON.stringify(o) }); killSessions_(t.ID); log_(u, 'PERMISSIONS_CHANGED', { id: t.ID, perms: o }); return true;
}
function setUserRole_(u, p) {
  if (u.Role !== SUPER) throw new Error('Only a Super Admin can change user roles.');
  var t = find_('Users', p.id), role = String(p.role || '');
  if (!t || t.Status !== 'Active') throw new Error('Choose an active user.');
  if (t.ID === u.ID || t.Role === SUPER) throw new Error('Super Admin roles cannot be changed here.');
  if ([ADMIN, PHARMACIST].indexOf(role) < 0) throw new Error('Choose Admin or Pharmacist.');
  if (t.Role === role) return true;
  update_('Users', t._row, { Role: role }); killSessions_(t.ID);
  log_(u, 'USER_ROLE_CHANGED', { id: t.ID, name: t.FullName, role: role }); return true;
}
function resetPassword_(u, p) {
  var t = find_('Users', p.id); if (!t) throw new Error('User not found.');
  if (String(p.newPassword || '').length < 8) throw new Error('Password must be at least 8 characters.');
  var salt = uid_(); update_('Users', t._row, { Salt: salt, PasswordHash: hash_(p.newPassword, salt) }); killSessions_(t.ID); log_(u, 'PASSWORD_RESET', { id: t.ID }); return true;
}

/* ---------- 5. LOOKUPS, SETTINGS, NOTIFICATIONS ---------- */
function lookupSave_(u, p) {
  var tb = p.table; if (!LOOKUPS[tb]) throw new Error('Unknown list.');
  var name = clean_(p.name); if (!name) throw new Error('Name is required.');
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    if (table_(tb).some(function (r) { return r.ID !== p.id && norm_(r.Name) === norm_(name); })) throw new Error('"' + name + '" already exists.');
    if (p.id) { var r = find_(tb, p.id); if (!r) throw new Error('Record not found.'); update_(tb, r._row, { Name: name }); }
    else append_(tb, [{ ID: uid_(), Name: name, Department: clean_(p.department), Status: 'Active', CreatedAt: now_() }]);
    log_(u, 'LOOKUP_SAVE', { table: tb, name: name }); return true;
  } finally { lock.releaseLock(); }
}
function lookupToggle_(u, p) {
  var r = LOOKUPS[p.table] && find_(p.table, p.id); if (!r) throw new Error('Record not found.');
  var s = r.Status === 'Active' ? 'Inactive' : 'Active'; update_(p.table, r._row, { Status: s }); log_(u, 'LOOKUP_' + s.toUpperCase(), { table: p.table, name: r.Name }); return s;
}
function settingsSave_(u, p) {
  ['hospitalName', 'currency', 'address'].forEach(function (k) {
    if (p[k] === undefined) return; var v = clean_(p[k]); if (!v) throw new Error(k + ' cannot be empty.');
    var r = table_('Settings').filter(function (x) { return x.Key === k; })[0];
    if (r) update_('Settings', r._row, { Value: v }); else append_('Settings', [{ Key: k, Value: v }]);
  });
  log_(u, 'SETTINGS_CHANGED', p); return true;
}
function lookups_() {
  function act(t) { return table_(t).filter(function (r) { return r.Status === 'Active'; }).map(function (r) { return r.Name; }).sort(); }
  var items = {}; table_('Consumables').forEach(function (r) { if (!r.DeletedAt && r.Archived !== 'Yes') items[r.Item] = 1; });
  var salesUsers = table_('Users').filter(function (u) { return u.Status === 'Active' && u.Role !== ADMIN; })
    .map(function (u) { return { id: u.ID, fullName: u.FullName }; }).sort(function (a, b) { return a.fullName.localeCompare(b.fullName); });
  return { wards: act('Wards'), departments: act('Departments'), orgs: act('Organizations'), staff: act('Staff_Register'), items: Object.keys(items).sort(), salesUsers: salesUsers };
}
function notifications_(u) {
  var all = table_('Notifications').filter(function (n) { return n.UserId === u.ID || (u.Role === SUPER && n.UserId === 'SUPER'); }).sort(function (a, b) { return a.Timestamp < b.Timestamp ? 1 : -1; });
  return { unread: all.filter(function (n) { return !n.Read; }).length, items: all.slice(0, 40).map(strip_) };
}

/* ---------- 6. RECORD MODULES ---------- */
function mod_(k) { if (!MODS[k]) throw new Error('Unknown module.'); return MODS[k]; }
function deleted_(r) { return !!r.DeletedAt || r.Archived === 'Yes'; }
function assertRecordOwner_(u, r) {
  if (u.Role === PHARMACIST && r.CreatedBy !== u.ID) throw new Error('Pharmacists can only change records they entered.');
}
function live_(k) { return table_(mod_(k).sheet).filter(function (r) { return !deleted_(r); }); }
function req_(v, label) { if (!clean_(v)) throw new Error(label + ' is required.'); return clean_(v); }
function num_(v, label, positive) { var n = Number(v); if (v === '' || v === null || !isFinite(n) || n < 0 || (positive && n === 0)) throw new Error(label + ' must be a ' + (positive ? 'positive ' : '') + 'number.'); return n; }
function named_(tb, name) {     // finds a ward/organization/staff member, or registers it automatically
  var k = norm_(name), f = table_(tb).filter(function (x) { return norm_(x.Name) === k; })[0];
  if (!f) { f = { ID: uid_(), Name: clean_(name), Department: '', Status: 'Active', CreatedAt: now_() }; append_(tb, [f]); }
  else if (f.Status !== 'Active') throw new Error('"' + f.Name + '" is inactive in ' + tb.replace('_', ' ') + '.');
  return f;
}
function build_(mod, e, u) {
  var d = String(e.Date || ''), dt = new Date(d + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(dt) || dt.toISOString().slice(0, 10) !== d) throw new Error('Enter a valid date.');
  var y = Number(d.slice(0, 4)); if (y < CFG.YMIN || y > CFG.YMAX) throw new Error('Date must be between ' + CFG.YMIN + ' and ' + CFG.YMAX + '.');
  var r = { ID: uid_(), CreatedBy: u.ID, CreatedByName: u.FullName, CreatedAt: now_(), DeletedAt: '', Date: d, Month: Number(d.slice(5, 7)), Year: y };
  if (mod === 'consumables') {
    r.RefNo = req_(e.RefNo, 'Reference No.'); r.Ward = named_('Wards', req_(e.Ward, 'Ward')).Name; r.Item = req_(e.Item, 'Item');
    r.Quantity = num_(e.Quantity, 'Quantity', true); r.UnitCost = num_(e.UnitCost, 'Unit cost'); r.Total = round2_(r.Quantity * r.UnitCost); r.Receiver = req_(e.Receiver, 'Receiver');
  } else if (mod === 'mou') {
    r.MouId = req_(e.MouId, 'MOU ID No.'); r.Organization = named_('Organizations', req_(e.Organization, 'Organization')).Name; r.Patient = req_(e.Patient, 'Patient');
    r.Amount = round2_(num_(e.Amount, 'Bill amount', true));
  } else if (mod === 'sales') {
    var patientType = String(e.PatientType || '');
    if (patientType !== 'Inpatient' && patientType !== 'Outpatient') throw new Error('Choose Inpatient or Outpatient.');
    r.PatientType = patientType; r.Amount = round2_(num_(e.Amount, 'Amount', true));
  } else {
    var s = named_('Staff_Register', req_(e.StaffName, 'Staff name')); r.StaffId = s.ID; r.StaffName = s.Name;
    r.Dependent = clean_(e.Dependent); r.Type = r.Dependent ? 'Dependent' : 'Staff Only'; r.Amount = round2_(num_(e.Amount, 'Amount', true));
  }
  return r;
}
function txn_(mod, id, amt, date, type) { append_('System_Transactions', [{ ID: uid_(), Module: mod, RecordId: id, Amount: amt, Date: date, Type: type, CreatedAt: now_() }]); }
function save_(u, p) {
  need_(u, 'add'); var m = mod_(p.mod), es = p.entries;
  if (!Array.isArray(es) || !es.length || es.length > 200) throw new Error('Provide 1-200 entries.');
  var c = CacheService.getScriptCache(), bk = 'B_' + p.batchId, dup = 'This submission was already saved (duplicate blocked).';
  if (p.batchId && c.get(bk)) throw new Error(dup);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    if (p.batchId && c.get(bk)) throw new Error(dup);
    var recs = es.map(function (e, i) { try { return build_(p.mod, e, u); } catch (err) { throw new Error('Entry ' + (i + 1) + ': ' + err.message); } });
    append_(m.sheet, recs); recs.forEach(function (r) { txn_(p.mod, r.ID, r[m.amt], r.Date, 'CREATE'); });
    log_(u, 'CREATE_' + p.mod.toUpperCase(), { count: recs.length }); if (p.batchId) c.put(bk, '1', 600);
    return { saved: recs.length };
  } finally { lock.releaseLock(); }
}
function updateRec_(u, p) {
  need_(u, 'edit'); var m = mod_(p.mod), lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var old = find_(m.sheet, p.id); if (!old || deleted_(old)) throw new Error('Record not found.');
    assertRecordOwner_(u, old);
    var r = build_(p.mod, p.rec, u); r.ID = old.ID; r.CreatedBy = old.CreatedBy; r.CreatedAt = old.CreatedAt;
    r.CreatedByName = old.CreatedByName || (find_('Users', old.CreatedBy) || {}).FullName || '';
    update_(m.sheet, old._row, r); txn_(p.mod, old.ID, round2_(r[m.amt] - old[m.amt]), r.Date, 'CORRECTION');
    log_(u, 'EDIT_' + p.mod.toUpperCase(), { id: old.ID }); return true;
  } finally { lock.releaseLock(); }
}
function removeRec_(u, p) {
  need_(u, 'delete'); var m = mod_(p.mod), lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var old = find_(m.sheet, p.id); if (!old || deleted_(old)) throw new Error('Record not found.');
    assertRecordOwner_(u, old);
    var deletedAt = deletionStamp_(); update_(m.sheet, old._row, { DeletedAt: deletedAt });
    txn_(p.mod, old.ID, -old[m.amt], old.Date, 'DELETE'); log_(u, 'DELETE_' + p.mod.toUpperCase(), { id: old.ID, deletedAt: deletedAt });
    return { deletedAt: deletedAt };
  } finally { lock.releaseLock(); }
}
function deletionTime_(value) {
  var d = value instanceof Date ? value : new Date(String(value || ''));
  return isNaN(d.getTime()) ? 0 : d.getTime();
}
function expiredDeletion_(record, nowMs) {
  var deletedMs = deletionTime_(record.DeletedAt);
  return deletedMs > 0 && deletedMs <= nowMs - RECYCLE_RETENTION_MS;
}
function deleteRecordTransactions_(mod, id) {
  var sh = sheet_('System_Transactions'), rows = table_('System_Transactions').filter(function (t) { return t.Module === mod && t.RecordId === id; });
  rows.sort(function (a, b) { return b._row - a._row; }).forEach(function (t) { sh.deleteRow(t._row); });
}
function cleanupRecycleBin_() {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var nowMs = Date.now(), expired = {}, count = 0;
    Object.keys(MODS).forEach(function (k) {
      var sh = sheet_(MODS[k].sheet), rows = table_(MODS[k].sheet).filter(function (r) { return deleted_(r) && expiredDeletion_(r, nowMs); });
      rows.sort(function (a, b) { return b._row - a._row; }).forEach(function (r) {
        sh.deleteRow(r._row); expired[k + '|' + r.ID] = true; count++;
      });
    });
    var txnSheet = sheet_('System_Transactions');
    table_('System_Transactions').filter(function (t) { return expired[t.Module + '|' + t.RecordId]; })
      .sort(function (a, b) { return b._row - a._row; }).forEach(function (t) { txnSheet.deleteRow(t._row); });
    if (count) log_(null, 'RECYCLE_BIN_EXPIRED', { records: count });
    return count;
  } finally { lock.releaseLock(); }
}
function recycleBin_(u) {
  var labels = { consumables: 'Consumables', mou: 'MOU', medical: 'Staff Medical', undertaking: 'Undertaking', sales: 'Sales' }, rows = [];
  var names = {}; table_('Users').forEach(function (user) { names[user.ID] = user.FullName; });
  Object.keys(MODS).forEach(function (k) {
    table_(MODS[k].sheet).filter(function (r) { return deleted_(r) && (u.Role !== PHARMACIST || r.CreatedBy === u.ID); }).forEach(function (r) {
      var item = strip_(r); item.CreatedByName = item.CreatedByName || names[item.CreatedBy] || ''; item.mod = k; item.moduleLabel = labels[k]; rows.push(item);
    });
  });
  return rows.sort(function (a, b) { return deletionTime_(b.DeletedAt) - deletionTime_(a.DeletedAt); });
}
function restoreRec_(u, p) {
  need_(u, 'delete'); cleanupRecycleBin_();
  var m = mod_(p.mod), lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var old = find_(m.sheet, p.id); if (!old || !deleted_(old)) throw new Error('Recycle-bin record not found or retention period has expired.');
    assertRecordOwner_(u, old);
    update_(m.sheet, old._row, { DeletedAt: '', Archived: '' });
    txn_(p.mod, old.ID, Number(old[m.amt] || 0), old.Date, 'RESTORE');
    log_(u, 'RESTORE_' + p.mod.toUpperCase(), { id: old.ID }); return true;
  } finally { lock.releaseLock(); }
}
function deleteRecPermanently_(u, p) {
  need_(u, 'delete'); var m = mod_(p.mod), lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var old = find_(m.sheet, p.id); if (!old || !deleted_(old)) throw new Error('Recycle-bin record not found.');
    assertRecordOwner_(u, old);
    sheet_(m.sheet).deleteRow(old._row); deleteRecordTransactions_(p.mod, old.ID);
    log_(u, 'PERMANENT_DELETE_' + p.mod.toUpperCase(), { id: old.ID }); return true;
  } finally { lock.releaseLock(); }
}
function list_(p) {
  var rows = live_(p.mod); if (p.year) rows = rows.filter(function (r) { return Number(r.Year) === Number(p.year); });
  var names = {}; table_('Users').forEach(function (u) { names[u.ID] = u.FullName; });
  rows.forEach(function (r) { if (!r.CreatedByName) r.CreatedByName = names[r.CreatedBy] || ''; });
  return rows.sort(function (a, b) { return a.Date < b.Date ? 1 : a.Date > b.Date ? -1 : (a.CreatedAt < b.CreatedAt ? 1 : -1); }).map(strip_);
}
function dashboard_(u) {
  if (u.Role === PHARMACIST) return { totals: {}, counts: {}, overall: 0 };
  var t = {}, c = {}, all = 0;
  Object.keys(MODS).forEach(function (k) { var r = live_(k); t[k] = round2_(r.reduce(function (a, x) { return a + Number(x[MODS[k].amt] || 0); }, 0)); c[k] = r.length; all += t[k]; });
  return { totals: t, counts: c, overall: round2_(all) };
}
function reportRows_(rows, keyFn, amountFn, extraFn) {
  var groups = {};
  rows.forEach(function (r) {
    var key = clean_(keyFn(r)) || 'Unassigned';
    if (!groups[key]) groups[key] = { name: key, transactions: 0, dependents: 0, staffOnly: 0, quantity: 0, amount: 0, patients: {} };
    var g = groups[key]; g.transactions++; g.amount += Number(amountFn(r) || 0); g.quantity += Number(r.Quantity || 0);
    if (extraFn) extraFn(g, r);
  });
  return Object.keys(groups).map(function (k) {
    var g = groups[k]; g.amount = round2_(g.amount); g.patientCount = Object.keys(g.patients).length; delete g.patients; return g;
  }).sort(function (a, b) { return b.amount - a.amount || a.name.localeCompare(b.name); });
}
function reports_(p) {
  var y = Number(p.year || yr_());
  if (!isFinite(y) || y < CFG.YMIN || y > CFG.YMAX) throw new Error('Choose a valid reporting year.');
  if (p.weekOf || p.from || p.to) throw new Error('Reports support full year, month, quarter, and half-year periods only.');
  var month = Number(p.month || 0), quarter = Number(p.quarter || 0), half = Number(p.half || 0);
  if (p.month && (!isFinite(month) || month < 1 || month > 12 || Math.floor(month) !== month)) throw new Error('Choose a valid reporting month.');
  if (p.quarter && (!isFinite(quarter) || quarter < 1 || quarter > 4 || Math.floor(quarter) !== quarter)) throw new Error('Choose a valid quarter.');
  if (p.half && (!isFinite(half) || half < 1 || half > 2 || Math.floor(half) !== half)) throw new Error('Choose a valid half-year period.');
  if ((month > 0) + (quarter > 0) + (half > 0) > 1) throw new Error('Choose only one report period: month, quarter, or half-year.');
  function selected(r) {
    var d = String(r.Date || ''), m = Number(d.slice(5, 7));
    if (Number(r.Year) !== y || (month && m !== month)) return false;
    if (quarter && Math.floor((m - 1) / 3) + 1 !== quarter) return false;
    if (half && (half === 1 ? m > 6 : m < 7)) return false;
    return true;
  }
  var rows = {}, totals = {}, counts = {}, overall = 0, monthly = [];
  REPORT_MODS.forEach(function (k) {
    rows[k] = live_(k).filter(selected);
    totals[k] = round2_(rows[k].reduce(function (a, r) { return a + Number(r[MODS[k].amt] || 0); }, 0));
    counts[k] = rows[k].length; overall += totals[k];
  });
  for (var m = 1; m <= 12; m++) {
    var entry = { month: m, consumables: 0, mou: 0, medical: 0, undertaking: 0, total: 0 };
    REPORT_MODS.forEach(function (k) {
      entry[k] = round2_(rows[k].filter(function (r) { return Number(r.Month) === m; }).reduce(function (a, r) { return a + Number(r[MODS[k].amt] || 0); }, 0));
      entry.total += entry[k];
    });
    entry.total = round2_(entry.total); monthly.push(entry);
  }
  var wardDepartment = {}, staffDepartment = {};
  table_('Wards').forEach(function (r) { wardDepartment[norm_(r.Name)] = clean_(r.Department) || 'Unassigned department'; });
  table_('Staff_Register').forEach(function (r) {
    var dep = clean_(r.Department) || 'Unassigned department';
    staffDepartment[String(r.ID)] = dep; staffDepartment[norm_(r.Name)] = dep;
  });
  var departments = {};
  function addDepartment(name, mod, amount) {
    name = clean_(name) || 'Unassigned department';
    if (!departments[name]) departments[name] = { name: name, consumables: 0, mou: 0, medical: 0, undertaking: 0, total: 0, transactions: 0 };
    departments[name][mod] += Number(amount || 0); departments[name].total += Number(amount || 0); departments[name].transactions++;
  }
  rows.consumables.forEach(function (r) { addDepartment(wardDepartment[norm_(r.Ward)], 'consumables', r.Total); });
  rows.medical.forEach(function (r) { addDepartment(staffDepartment[String(r.StaffId)] || staffDepartment[norm_(r.StaffName)], 'medical', r.Amount); });
  rows.undertaking.forEach(function (r) { addDepartment(staffDepartment[String(r.StaffId)] || staffDepartment[norm_(r.StaffName)], 'undertaking', r.Amount); });
  Object.keys(departments).forEach(function (k) {
    REPORT_MODS.forEach(function (mod) { departments[k][mod] = round2_(departments[k][mod]); });
    departments[k].total = round2_(departments[k].total);
  });
  return {
    year: y, month: month || null, quarter: quarter || null, half: half || null,
    periodType: month ? 'month' : quarter ? 'quarter' : half ? 'half' : 'year',
    totals: totals, counts: counts, overall: round2_(overall), monthly: monthly,
    byDepartment: Object.keys(departments).map(function (k) { return departments[k]; }).sort(function (a, b) { return b.total - a.total; }),
    consumablesByWard: reportRows_(rows.consumables, function (r) { return r.Ward; }, function (r) { return r.Total; }),
    consumablesByItem: reportRows_(rows.consumables, function (r) { return r.Item; }, function (r) { return r.Total; }),
    consumablesByWardItem: reportRows_(rows.consumables, function (r) { return norm_(r.Ward) + '|' + norm_(r.Item); }, function (r) { return r.Total; }, function (g, r) { g.ward = clean_(r.Ward) || 'Unassigned'; g.item = clean_(r.Item) || 'Unassigned'; }),
    mouByOrganization: reportRows_(rows.mou, function (r) { return r.Organization; }, function (r) { return r.Amount; }, function (g, r) { var patient = norm_(r.Patient); if (patient) g.patients[patient] = true; }),
    medicalByStaff: reportRows_(rows.medical, function (r) { return r.StaffName; }, function (r) { return r.Amount; }, function (g, r) { if (clean_(r.Dependent)) g.dependents++; else g.staffOnly++; }),
    undertakingByStaff: reportRows_(rows.undertaking, function (r) { return r.StaffName; }, function (r) { return r.Amount; }, function (g, r) { if (clean_(r.Dependent)) g.dependents++; else g.staffOnly++; })
  };
}
 