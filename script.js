window.expSort = window.expSort || {key:"date", dir:-1};
/* Public home page: single-view navigation, same behaviour as the Support site */
  function hpMore(btn){
    var card=btn.closest('.hp-tier');
    var open=card.classList.toggle('hp-open');
    btn.innerHTML=open?'Show less &#9652;':'Show '+btn.getAttribute('data-n')+' more features &#9662;';
  }
  function hpBillingToggle(){
    var yearly=document.getElementById('hpBilling').checked;
    document.querySelectorAll('#homePage .hp-amt').forEach(function(el){
      var p=yearly?+el.getAttribute('data-year'):+el.getAttribute('data-month');
      el.textContent='KES '+p.toLocaleString('en-US');
      var per=el.parentElement.querySelector('.hp-per');
      if(per) per.textContent=yearly?'/yr':'/mo';
    });
  }
(function(){
  var root=document.getElementById('homePage');
  var slides=root.querySelectorAll('.hp-slide'),si=0;
  setInterval(function(){
    if(root.style.display!=='block'||slides.length<2) return;
    slides[si].classList.remove('active'); si=(si+1)%slides.length; slides[si].classList.add('active');
  },5000);
  var nav=document.getElementById('hpNav'),burger=document.getElementById('hpBurger');
  burger.addEventListener('click',function(){
    var open=nav.classList.toggle('open');
    burger.setAttribute('aria-expanded',open?'true':'false');
  });
  var pages=root.querySelectorAll('.hp-page');
  var valid={top:1,about:1,features:1,process:1,pricing:1,faq:1,contact:1};
  function show(id){
    if(!valid[id]) id='top';
    pages.forEach(function(p){p.classList.toggle('hp-active',p.getAttribute('data-page')===id);});
    root.querySelectorAll('.hp-nav a').forEach(function(a){a.classList.toggle('hp-current',a.getAttribute('href')==='#'+id);});
    nav.classList.remove('open'); burger.setAttribute('aria-expanded','false');
    root.scrollTop=0;
  }
  root.querySelectorAll('a[data-scroll]').forEach(function(a){
    a.addEventListener('click',function(e){ e.preventDefault(); show(a.getAttribute('href').slice(1)); });
  });
  var y=document.getElementById('footerYear'); if(y) y.textContent=new Date().getFullYear();
  show('top');
  window.hpShowPage=show;
})();
function hpShowHome(){
  document.getElementById('authScreen').style.display='none';
  document.getElementById('homePage').style.display='block';
  window.hpShowPage&&window.hpShowPage('top');
}
function hpHideHome(){ document.getElementById('homePage').style.display='none'; }
function hpShowLogin(tab){
  hpHideHome();
  document.getElementById('authScreen').style.display='flex';
  switchAuthTab(tab||'login');
}
function hpTheme(){
  var r=document.getElementById('homePage'); var d=r.classList.toggle('hp-dark');
  try{ localStorage.setItem('acacia_home_theme', d?'dark':'light'); }catch(e){}
}
try{ if(localStorage.getItem('acacia_home_theme')==='dark') document.getElementById('homePage').classList.add('hp-dark'); }catch(e){}
function hpContact(e){
  e.preventDefault();
  var n=document.getElementById('hpName').value.trim(), m=document.getElementById('hpEmail').value.trim(), t=document.getElementById('hpMsg').value.trim();
  var body='From: '+n+' <'+m+'>\n\n'+t;
  window.location.href='mailto:hello@example.com?subject='+encodeURIComponent('Acacia Expenses enquiry')+'&body='+encodeURIComponent(body);
  document.getElementById('contactConfirm').classList.remove('hidden');
  return false;
}
;
/* ===== acacia-cloud: shared Supabase layer for the Acacia apps (same project as Books) =====
   - Sign in / sign up against the same accounts Books uses (table app_accounts)
   - New companies + users show up in Support (acacia_company_status, app_accounts, acacia_app_usage)
   - Each app's data is saved per company in acacia_app_data and loaded on any device
   Needs acacia_apps_cloud.sql to be run once in Supabase. Offline: falls back to this browser's copy. */
(function (w) {
  'use strict';
  var URL_ = 'https://xglsampckermarjpczdf.supabase.co';
  var KEY_ = 'sb_publishable_x-dPR7pzhvJgag9soW0I8w_yfKTmi6A';
  var H = { apikey: KEY_, Authorization: 'Bearer ' + KEY_, 'Content-Type': 'application/json' };
  var cfg = null, ctx = null, timer = 0, hbTimer = 0;
  var rawSet = Storage.prototype.setItem;
  var low = function (v) { return String(v == null ? '' : v).trim().toLowerCase(); };
  var enc = encodeURIComponent;
  var isCloudId = function (id) { return /^(ACC-\d+|company_[A-Za-z0-9_]+)$/i.test(String(id || '')); };
  function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }

  async function req(path, opt) {
    var ctl = w.AbortController ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, 12000) : null;
    try {
      var r = await fetch(URL_ + '/rest/v1/' + path, Object.assign({ headers: H, signal: ctl ? ctl.signal : undefined }, opt || {}));
      if (t) clearTimeout(t);
      return r;
    } catch (e) { if (t) clearTimeout(t); throw err('offline', 'Cannot reach the Acacia cloud. Check your internet connection.'); }
  }
  async function rpc(name, args) {
    var r = await req('rpc/' + name, { method: 'POST', body: JSON.stringify(args || {}) });
    var j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok) {
      var m = (j && (j.message || j.hint)) || ('HTTP ' + r.status);
      var e = err(/already exists|exists/i.test(m) ? 'exists' : (r.status === 404 ? 'missing' : 'rpc'), m); e.status = r.status; throw e;
    }
    return j;
  }

  /* same hashing as Books: SHA-256 of "salt:password" */
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function newSalt() { var a = new Uint8Array(16); crypto.getRandomValues(a); return hex(a); }
  async function hash(pass, salt) { return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pass))); }
  async function verify(d, pass) {
    d = d || {};
    if (d.passwordHash && d.passwordSalt) return (await hash(pass, d.passwordSalt)) === d.passwordHash;
    return typeof d.password === 'string' && d.password === pass;
  }
  function mapRole(r, d) { return cfg && cfg.mapRole ? cfg.mapRole(r, d) : (/^admin/i.test(String(r || '')) ? 'Administrator' : (r || 'Administrator')); }

  /* deleted / suspended companies are blocked (fails open if the cloud can't be reached) */
  async function gate(cid, login) {
    try { if ((await rpc('acx_account_state', { p_company: low(cid), p_login: low(login) })) === 'deleted') return 'This account was removed by Acacia support.'; } catch (e) {}
    try {
      var r = await req('acacia_company_status?select=status&company_id=eq.' + enc(cid));
      if (r.ok) { var j = await r.json(); var s = j[0] && j[0].status; if (s === 'pending') return 'Your company is waiting for approval by Acacia support. You will be able to sign in as soon as it is approved.'; if (s && s !== 'active') return 'Your company account is "' + s + '". Please contact Acacia support.'; }
    } catch (e) {}
    /* paid add-on apps: the company's subscription must include this app (fails open if the status row can't be read) */
    try {
      var ADDON = { crm: 'Acacia CRM', projects: 'Acacia Projects', payroll: 'Acacia Payroll', sell: 'Acacia Sell' };
      var appKey = low(cfg && cfg.app), appName = ADDON[appKey];
      if (appName) {
        var r2 = await req('acacia_company_status?select=*&company_id=eq.' + enc(cid));
        if (r2.ok) {
          var row = (await r2.json())[0];
          if (row) {
            var plan = low(row.plan), apps = String(row.apps || '').split(',').map(function (x) { return low(x); }).filter(Boolean);
            var lapsed = row.paid_until && !isNaN(new Date(row.paid_until)) && new Date(row.paid_until) < new Date();
            if (lapsed || (row.downgraded_at && plan === 'free' && !row.paid_until)) return 'Your Acacia subscription has expired, so ' + appName + ' is locked. Renew it in Books (Subscription) to continue.';
            var legacy = row.all_apps === null || row.all_apps === undefined;      /* companies created before apps were recorded stay open */
            var all = row.all_apps === true || low(row.all_apps) === 'true' || plan === 'all access' || apps.indexOf('*') > -1 || apps.indexOf('all') > -1;
            if (!legacy && !all && apps.indexOf(appKey) < 0) return appName + " is not part of your company's subscription. Ask your company admin to add it under Subscription in Books, or upgrade to All Access.";
          }
        }
      }
    } catch (e) {}
    return null;
  }

  async function signIn(email, pass, company) {
    email = low(email);
    var r = await req('app_accounts?select=login_id,username,company_id,data&login_id=eq.' + enc(email));
    if (!r.ok) throw err('offline', 'Could not read accounts (' + r.status + '). Run acacia_apps_cloud.sql in Supabase.');
    var rows = await r.json(), ok = [], cn = low(company);
    if (cn) rows = rows.filter(function (x) { var d = x.data || {}; return low(d.companyName) === cn || low(x.company_id) === cn || (d.previousCompanyNames || []).map(low).indexOf(cn) > -1; });
    for (var i = 0; i < rows.length; i++) if (await verify(rows[i].data, pass)) ok.push(rows[i]);
    if (!ok.length) return null;
    var row = ok[0];
    if (ok.length > 1) {
      var pick = w.prompt('This login belongs to more than one company:\n' + ok.map(function (x, n) { return (n + 1) + '. ' + ((x.data && x.data.companyName) || x.company_id) + ' (' + x.company_id + ')'; }).join('\n') + '\n\nType the number to open:', '1');
      row = ok[(parseInt(pick, 10) || 1) - 1] || ok[0];
    }
    var msg = await gate(row.company_id, email); if (msg) throw err('blocked', msg);
    try { if (w.AcxSession) await w.AcxSession.start(email, pass, row.company_id); } catch (e) {}
    var d = row.data || {};
    return { companyId: row.company_id, company: d.companyName || '', name: d.fullName || d.username || email.split('@')[0], email: email, role: mapRole(d.role, d), passwordHash: d.passwordHash, passwordSalt: d.passwordSalt };
  }

  async function register(o) {
    var salt = newSalt(), h = await hash(o.password, salt);
    var id = await rpc('acx_register_company', { p_company: o.company, p_name: o.name, p_email: low(o.email), p_hash: h, p_salt: salt, p_app: cfg.app, p_plan: o.plan || '', p_billing: o.billing || 'monthly' });
    try { if (w.AcxSession) await w.AcxSession.start(o.email, o.password, id); } catch (e) {}
    var blocked = await gate(id, o.email);
    return { companyId: id, passwordHash: h, passwordSalt: salt, blocked: blocked };
  }

  /* teammates added inside an app (CRM Users & Roles). The app's own role is kept per app; Books sees admin/user */
  var booksRole = function (r) { return /^admin/i.test(String(r || '')) ? 'admin' : 'user'; };
  async function addUser(o) {
    var salt = newSalt(), h = await hash(o.password, salt);
    await rpc('acx_add_user', { p_company: o.companyId, p_name: o.name, p_email: low(o.email), p_role: booksRole(o.role), p_hash: h, p_salt: salt, p_app: cfg.app, p_app_role: o.role || '' });
    return { passwordHash: h, passwordSalt: salt };
  }
  function setRole(companyId, email, role) { return rpc('acx_set_user_role', { p_company: companyId, p_email: low(email), p_role: booksRole(role), p_app: cfg.app, p_app_role: role || '' }); }
  function removeUser(companyId, email) { return rpc('acx_remove_user', { p_company: companyId, p_email: low(email) }); }

  /* keep a copy of cloud users in this browser so the app's own session code keeps working (and offline sign-in) */
  function cacheUser(usersKey, u) {
    try {
      var list = JSON.parse(localStorage.getItem(usersKey) || '[]');
      var rec = { companyId: u.companyId, company: u.company, name: u.name, email: low(u.email), role: u.role, passwordHash: u.passwordHash, passwordSalt: u.passwordSalt };
      var i = list.findIndex(function (x) { return low(x.email) === rec.email && x.companyId === rec.companyId; });
      if (i > -1) { list[i] = Object.assign({}, list[i], rec); delete list[i].password; } else list.push(rec);
      rawSet.call(localStorage, usersKey, JSON.stringify(list));
    } catch (e) {}
  }
  function verifyLocal(u, pass) { return verify(u, pass); }

  /* accounts that only ever existed in this browser get a cloud company; their data and teammates move with them.
     'all' is the local users array: it is updated in place (caller saves it). Returns the signed-in user's new record. */
  async function migrate(u, pass, all) {
    var oldId = u.companyId, same = (all || [u]).filter(function (x) { return x.companyId === oldId; });
    var owner = same.find(function (x) { return /^admin/i.test(String(x.role || 'Administrator')) && x.password; }) || u;
    var ownerPass = owner === u ? pass : owner.password;
    var r = await register({ company: owner.company, name: owner.name, email: owner.email, password: ownerPass });
    for (var i = 0; i < same.length; i++) {
      var x = same[i];
      if (x === owner) { x.passwordHash = r.passwordHash; x.passwordSalt = r.passwordSalt; }
      else {
        var pw = x === u ? pass : x.password;
        if (pw) { try { var h = await addUser({ companyId: r.companyId, name: x.name, email: x.email, password: pw, role: x.role || 'Administrator' }); x.passwordHash = h.passwordHash; x.passwordSalt = h.passwordSalt; } catch (e) { continue; } }
        else continue;
      }
      delete x.password; x.companyId = r.companyId;
    }
    var o = cfg.dataKey(oldId), n = cfg.dataKey(r.companyId), v = localStorage.getItem(o);
    if (v != null) { rawSet.call(localStorage, n, v); localStorage.removeItem(o); rawSet.call(localStorage, dirtyKey(r.companyId), '1'); }
    return same.find(function (x) { return low(x.email) === low(u.email) && x.companyId === r.companyId; }) || null;
  }

  /* ---- data sync (one JSON blob per company per app) ----
     Record-level three-way merge + compare-and-swap push, so several people editing the same company at once do not overwrite each other.
       base = the copy last agreed with the cloud (acx_base_*), local = this browser's copy, remote = the cloud's copy.
     - records (arrays of objects that have an id) are merged one by one; a record edited on one side and deleted on the other is kept
     - a field changed on both sides keeps this browser's value; counters (next..., ...number) keep the larger value
     - a push only succeeds if the cloud copy is still the one we merged with (updated_at must match); otherwise we merge again */
  var syncTimer = 0, syncBusy = false, pendingRender = false, hookReload = null, hookRender = null;
  function tsKey(c) { return 'acx_ts_' + cfg.app + '_' + (c || ctx.companyId); }
  function dirtyKey(c) { return 'acx_dirty_' + cfg.app + '_' + (c || ctx.companyId); }
  function baseKey(c) { return 'acx_base_' + cfg.app + '_' + (c || ctx.companyId); }

  /*MERGE-START*/
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
    return JSON.stringify(v);
  }
  function same(a, b) { return canon(a) === canon(b); }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function idKeyFor(arrs) {
    var cands = ['id', '_id', 'uid'];
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i];
      var ok = arrs.every(function (a) {
        var seen = {};
        return a.every(function (x) {
          if (!isObj(x) || x[c] == null || x[c] === '') return false;
          var k = String(x[c]); if (seen[k]) return false; seen[k] = 1; return true;
        });
      });
      if (ok) return c;
    }
    return null;
  }
  function mergeArr(b, l, r) {
    var k = idKeyFor([b, l, r]), out = [], seen = {};
    if (k) {
      var mb = {}, ml = {}, mr = {};
      b.forEach(function (x) { mb[x[k]] = x; }); l.forEach(function (x) { ml[x[k]] = x; }); r.forEach(function (x) { mr[x[k]] = x; });
      var take = function (id) {
        if (seen[id]) return; seen[id] = 1;
        var inB = id in mb, inL = id in ml, inR = id in mr;
        if (inL && inR) out.push(merge3(mb[id], ml[id], mr[id]));
        else if (inL) { if (!inB || !same(mb[id], ml[id])) out.push(ml[id]); }
        else if (inR) { if (!inB || !same(mb[id], mr[id])) out.push(mr[id]); }
      };
      r.forEach(function (x) { take(x[k]); }); l.forEach(function (x) { take(x[k]); });
      return out;
    }
    /* no ids: treat the array as a set of values */
    var sb = {}, sl = {}, sr = {};
    b.forEach(function (x) { sb[canon(x)] = 1; }); l.forEach(function (x) { sl[canon(x)] = 1; }); r.forEach(function (x) { sr[canon(x)] = 1; });
    var add = function (x) {
      var c = canon(x); if (seen[c]) return; seen[c] = 1;
      var inB = c in sb, inL = c in sl, inR = c in sr;
      if ((inL && inR) || (inL && !inB) || (inR && !inB)) out.push(x);
    };
    r.forEach(add); l.forEach(add);
    return out;
  }
  function merge3(b, l, r, name) {
    if (same(l, r)) return l;
    if (same(b, l)) return r;
    if (same(b, r)) return l;
    if (Array.isArray(l) && Array.isArray(r)) return mergeArr(Array.isArray(b) ? b : [], l, r);
    if (isObj(l) && isObj(r)) {
      var bb = isObj(b) ? b : {}, out = {}, keys = {};
      [l, r, bb].forEach(function (o) { Object.keys(o).forEach(function (k) { keys[k] = 1; }); });
      Object.keys(keys).forEach(function (k) {
        var inB = k in bb, inL = k in l, inR = k in r;
        if (inL && inR) out[k] = merge3(bb[k], l[k], r[k], k);
        else if (inL) { if (!inB || !same(bb[k], l[k])) out[k] = l[k]; }
        else if (inR) { if (!inB || !same(bb[k], r[k])) out[k] = r[k]; }
      });
      return out;
    }
    if (typeof l === 'number' && typeof r === 'number' && /^(next|counter|seq)|(number|counter|seq)$/i.test(name || '')) return Math.max(l, r);
    return l;
  }
  function mergeValue(baseStr, localStr, remoteStr) {
    var p = function (s) { try { return JSON.parse(s); } catch (e) { return undefined; } };
    var l = p(localStr), r = p(remoteStr);
    if (l === undefined) return remoteStr;
    if (r === undefined) return localStr;
    return JSON.stringify(merge3(baseStr == null ? undefined : p(baseStr), l, r));
  }
  /*MERGE-END*/

  async function getRow() {
    var r = await req('acacia_app_data?select=value,updated_at&key=eq.data&company_id=eq.' + enc(ctx.companyId) + '&app=eq.' + enc(cfg.app));
    if (!r.ok) throw err('offline', 'Could not read data (' + r.status + ')');
    var j = await r.json(), row = j[0] || null;
    if (row && typeof row.value !== 'string') row.value = JSON.stringify(row.value);
    return row;
  }
  /* compare-and-swap write: succeeds only if the cloud copy still has updated_at = prevTs (or does not exist yet when prevTs is empty) */
  async function casPush(v, prevTs) {
    var now = new Date().toISOString(), r, j;
    try {
      if (!prevTs) {
        r = await req('acacia_app_data', { method: 'POST', headers: Object.assign({}, H, { Prefer: 'return=representation' }), body: JSON.stringify({ company_id: ctx.companyId, app: cfg.app, key: 'data', value: v, updated_at: now }) });
        if (r.status === 409) return 'conflict';
      } else {
        r = await req('acacia_app_data?key=eq.data&company_id=eq.' + enc(ctx.companyId) + '&app=eq.' + enc(cfg.app) + '&updated_at=eq.' + enc(prevTs), { method: 'PATCH', headers: Object.assign({}, H, { Prefer: 'return=representation' }), body: JSON.stringify({ value: v, updated_at: now }) });
      }
      if (!r.ok) return 'error';
      j = await r.json();
      if (!j[0]) return 'conflict';
      return { ts: j[0].updated_at };
    } catch (e) { return 'error'; }
  }
  function commit(v, ts) {
    rawSet.call(localStorage, tsKey(), ts || '');
    rawSet.call(localStorage, baseKey(), v);
    localStorage.removeItem(dirtyKey());
  }
  async function syncNow() {
    if (!ctx || !isCloudId(ctx.companyId) || syncBusy) return false;
    syncBusy = true;
    var changed = false;
    try {
      for (var n = 0; n < 4; n++) {
        var dk = cfg.dataKey(ctx.companyId), local = localStorage.getItem(dk), res, row = await getRow();
        var last = localStorage.getItem(tsKey()), dirty = localStorage.getItem(dirtyKey()) === '1';
        if (!row) {
          if (local == null) break;
          res = await casPush(local, null);
          if (res === 'conflict') continue;
          if (res === 'error') break;
          if (localStorage.getItem(dk) === local) commit(local, res.ts);
          break;
        }
        if (row.updated_at === last) {                       /* cloud unchanged since our last sync */
          if (!dirty || local == null) break;
          if (local === row.value) { commit(local, row.updated_at); break; }
          res = await casPush(local, row.updated_at);
          if (res === 'conflict') continue;
          if (res === 'error') break;
          if (localStorage.getItem(dk) === local) commit(local, res.ts);
          break;
        }
        if (!dirty || local == null) {                       /* cloud moved on, nothing of ours to keep: take the cloud copy */
          rawSet.call(localStorage, dk, row.value); commit(row.value, row.updated_at); changed = true; break;
        }
        var merged = mergeValue(localStorage.getItem(baseKey()), local, row.value);
        if (merged === row.value) {
          if (localStorage.getItem(dk) === local) { rawSet.call(localStorage, dk, merged); commit(merged, row.updated_at); changed = true; }
          break;
        }
        res = await casPush(merged, row.updated_at);
        if (res === 'conflict') continue;
        if (localStorage.getItem(dk) !== local) break;       /* edited while we were saving: leave it, the next sync merges it in */
        rawSet.call(localStorage, dk, merged); changed = true;
        if (res === 'error') { rawSet.call(localStorage, baseKey(), row.value); break; }
        commit(merged, res.ts);
        break;
      }
    } catch (e) {}
    syncBusy = false;
    if (changed) applyRemote();
    return changed;
  }
  function schedule() {
    if (!ctx || !isCloudId(ctx.companyId)) return;
    rawSet.call(localStorage, dirtyKey(), '1');
    clearTimeout(timer); timer = setTimeout(function () { syncNow(); }, 2500);
  }
  /* page closing: one last compare-and-swap write; it only goes through if nobody else saved since our last sync (otherwise it stays unsaved and is merged next time) */
  function flush() {
    if (!ctx || !isCloudId(ctx.companyId) || localStorage.getItem(dirtyKey()) !== '1') return;
    clearTimeout(timer);
    var v = localStorage.getItem(cfg.dataKey(ctx.companyId)), last = localStorage.getItem(tsKey());
    if (v == null || !last) return;
    var dk = dirtyKey();
    try {
      fetch(URL_ + '/rest/v1/acacia_app_data?key=eq.data&company_id=eq.' + enc(ctx.companyId) + '&app=eq.' + enc(cfg.app) + '&updated_at=eq.' + enc(last), { method: 'PATCH', keepalive: v.length < 60000, headers: Object.assign({}, H, { Prefer: 'return=representation' }), body: JSON.stringify({ value: v, updated_at: new Date().toISOString() }) })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { if (j && j.length) localStorage.removeItem(dk); })
        .catch(function () {});
    } catch (e) {}
  }
  async function pullData() { await syncNow(); }

  /* the app registers two callbacks: reload (re-read its in-memory data from storage) and render (redraw the current screen) */
  function onRemote(reload, render) { hookReload = reload; hookRender = render; }
  function typing() {
    var a = document.activeElement;
    return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable) && a.type !== 'button' && a.type !== 'checkbox' && a.type !== 'radio';
  }
  function paint() {
    if (!pendingRender || typing()) return;
    pendingRender = false;
    try { if (hookRender) hookRender(); } catch (e) { console.error(e); }
  }
  function applyRemote() {
    try { if (hookReload) hookReload(); } catch (e) { console.error(e); }
    pendingRender = true; paint();
  }
  function startPoll() { clearInterval(syncTimer); syncTimer = setInterval(function () { if (document.hidden) return; paint(); syncNow(); }, 30000); }
  function stopPoll() { clearInterval(syncTimer); syncTimer = 0; }

  /* read-only copies of another app's data (e.g. Expenses reads Payroll) */
  async function pullExtras() {
    var ex = cfg.readFrom || [];
    for (var i = 0; i < ex.length; i++) { try { var row = await pullRow(ex[i].app); if (row) rawSet.call(localStorage, ex[i].dataKey(ctx.companyId), row.value); } catch (e) {} }
  }

  function heartbeat() {
    if (!ctx || !isCloudId(ctx.companyId) || !ctx.email) return;
    var k = 'acx_hb_' + ctx.companyId + '_' + cfg.app + '_' + ctx.email;
    if (Date.now() - Number(localStorage.getItem(k) || 0) < 3e5) return;
    rawSet.call(localStorage, k, String(Date.now()));
    try { fetch(URL_ + '/rest/v1/rpc/acx_heartbeat', { method: 'POST', headers: H, keepalive: true, body: JSON.stringify({ p_company: ctx.companyId, p_app: cfg.app, p_user: ctx.email, p_role: String(ctx.role || '') }) }).catch(function () {}); } catch (e) {}
  }

  /* called when a user enters the app: returns 'ok' | 'local' | 'blocked:<message>' */
  async function start(user) {
    ctx = { companyId: user.companyId, email: low(user.email), role: user.role || '' };
    if (!isCloudId(ctx.companyId)) return 'local';
    var msg = await gate(ctx.companyId, ctx.email); if (msg) return 'blocked:' + msg;
    try { await pullData(); await pullExtras(); } catch (e) {}
    startPoll(); heartbeat(); clearInterval(hbTimer); hbTimer = setInterval(function () { heartbeat(); }, 3e5);
    return 'ok';
  }
  function stop() { flush(); stopPoll(); clearInterval(hbTimer); ctx = null; }

  function init(c) {
    cfg = c;
    Storage.prototype.setItem = function (k, v) {
      rawSet.apply(this, arguments);
      try { if (this === w.localStorage && ctx && k === cfg.dataKey(ctx.companyId)) schedule(); } catch (e) {}
    };
    w.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); else syncNow(); });
  }

  /* sign-up plan note: reads #regPlan / #regBilling and shows what the company will pay */
  w.acxPlanChanged = function () {
    var s = document.getElementById('regPlan'), b = document.getElementById('regBilling'), n = document.getElementById('regPlanNote');
    if (!s || !n) return;
    var o = s.options[s.selectedIndex], p = Number((o && o.getAttribute('data-price')) || 0), y = !!b && b.value === 'yearly';
    var f = function (x) { return 'KES ' + x.toLocaleString('en-US'); };
    n.textContent = y ? f(p * 10) + ' for the year (2 months free). Billed after Acacia support approves your account.' : f(p) + ' per month. Billed after Acacia support approves your account.';
  };
  setTimeout(function () { try { if (w.acxPlanChanged) w.acxPlanChanged(); } catch (e) {} }, 0);

  w.AcaciaCloud = { onRemote: onRemote, sync: syncNow, init: init, signIn: signIn, register: register, addUser: addUser, setRole: setRole, removeUser: removeUser, cacheUser: cacheUser, verifyLocal: verifyLocal, migrate: migrate, start: start, stop: stop, flush: flush, isCloudId: isCloudId, gate: gate, URL: URL_, KEY: KEY_, rpc: rpc, req: req };
})(window);
;
/* ================= DATA LAYER ================= */
const USERS_KEY = 'acacia-payroll-users';
const SESSION_KEY = 'acacia-payroll-session';
function dataKeyFor(companyId){ return 'acacia_expenses_db_v1_' + companyId; }
function initials(name){ return (name||'').split(' ').filter(Boolean).slice(0,2).map(s=>s[0].toUpperCase()).join(''); }
function uid(prefix){ return prefix + '-' + Math.random().toString(36).slice(2,9); }

const DEFAULT_CATEGORIES = {
  "Operating Expenses": [
    "Rent Expense","Electricity Expense","Water Expense","Internet Expense",
    "Telephone Expense","Fuel Expense","Transport Expense","Office Supplies",
    "Repairs & Maintenance","Advertising","Insurance","Bank Charges",
    "Professional Fees","Software & Subscriptions","Miscellaneous Expense"
  ]
};

function defaultDB(){
  return {
    expenses: [],
    suppliers: [],
    categories: DEFAULT_CATEGORIES,
    nextExpNo: 1,
    bills: [],
    recurringBills: [],
    nextBillNo: 1,
    nextRecNo: 1
  };
}

function loadDB(companyId){
  try{
    const raw = localStorage.getItem(dataKeyFor(companyId));
    if(!raw) throw new Error('none');
    const parsed = JSON.parse(raw);
    if(!parsed.categories) parsed.categories = DEFAULT_CATEGORIES;
    if(!Array.isArray(parsed.bills)) parsed.bills = [];
    if(!Array.isArray(parsed.recurringBills)) parsed.recurringBills = [];
    if(!parsed.nextBillNo) parsed.nextBillNo = 1;
    if(!parsed.nextRecNo) parsed.nextRecNo = 1;
    return parsed;
  }catch(e){
    const blank = defaultDB();
    try{ localStorage.setItem(dataKeyFor(companyId), JSON.stringify(blank)); }catch(e2){ console.error('init save failed', e2); }
    return blank;
  }
}
function saveDB(){ if(!CURRENT_USER) return; localStorage.setItem(dataKeyFor(CURRENT_USER.companyId), JSON.stringify(db)); }

/* ---------------------------- Auth ---------------------------- */
var db = null;
let CURRENT_USER = null;
let currentDetailId = null;
let editingId = null;

AcaciaCloud.init({app:'Expenses', dataKey:dataKeyFor, readFrom:[{app:'Payroll', dataKey:function(c){ return 'acacia-payroll-state_' + c; }}]});
AcaciaCloud.onRemote(function(){ if(!CURRENT_USER) return; db = loadDB(CURRENT_USER.companyId); }, function(){ if(!CURRENT_USER) return; renderDashboard(); renderExpenseTable(); renderSuppliers(); renderCategories(); renderReports(); });
function getUsers(){ try{ return JSON.parse(localStorage.getItem(USERS_KEY) || '[]'); }catch(e){ return []; } }
function saveUsers(list){ try{ localStorage.setItem(USERS_KEY, JSON.stringify(list)); }catch(e){ console.error(e); } }
function getSession(){ try{ return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }catch(e){ return null; } }
function setSession(user){ try{ localStorage.setItem(SESSION_KEY, JSON.stringify({companyId:user.companyId, company:user.company, name:user.name, email:user.email})); }catch(e){ console.error(e); } }
function clearSession(){ try{ localStorage.removeItem(SESSION_KEY); }catch(e){ /* nothing to clear */ } }

function switchAuthTab(which){
  document.getElementById('tabLoginBtn').classList.toggle('active', which==='login');
  document.getElementById('tabRegisterBtn').classList.toggle('active', which==='register');
  document.getElementById('loginPane').style.display = which==='login' ? 'block' : 'none';
  document.getElementById('registerPane').style.display = which==='register' ? 'block' : 'none';
  document.getElementById('loginError').classList.remove('show');
  document.getElementById('registerError').classList.remove('show');
}
function showAuthError(id, msg){
  const el = document.getElementById(id);
  el.textContent = msg;
  el.classList.add('show');
}
async function handleRegister(){
  const company = document.getElementById('regCompany').value.trim();
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim().toLowerCase();
  const password = document.getElementById('regPassword').value;
  if(!company || !name || !email || !password){ showAuthError('registerError','Please fill in every field.'); return; }
  if(password.length < 6){ showAuthError('registerError','Password must be at least 6 characters.'); return; }
  const users = getUsers();
  let user, viaCloud = false;
  try{
    const c = await AcaciaCloud.register({company, name, email, password, plan:(document.getElementById('regPlan')||{}).value||'', billing:(document.getElementById('regBilling')||{}).value||'monthly'});
    if(c.blocked){ showAuthError('registerError','Account created. ' + c.blocked); return; }
    user = {companyId:c.companyId, company, name, email, role:'Administrator', passwordHash:c.passwordHash, passwordSalt:c.passwordSalt};
    viaCloud = true;
  }catch(e){
    if(e.code === 'exists'){ showAuthError('registerError','This company already has an account with that email. Please sign in instead.'); return; }
    if(e.code !== 'offline'){ showAuthError('registerError', e.message || 'Could not create the account. Please try again.'); return; }
    if(users.some(u=>u.email===email)){ showAuthError('registerError','An account with that email already exists.'); return; }
    user = {companyId:uid('co'), company, name, email, password, role:'Administrator'};   // offline: uploaded the next time you sign in online
  }
  if(viaCloud) AcaciaCloud.cacheUser(USERS_KEY, user); else { users.push(user); saveUsers(users); }
  setSession(user);
  await enterApp(user);
}
async function handleLogin(){
  const email = document.getElementById('loginEmail').value.trim().toLowerCase();
  const password = document.getElementById('loginPassword').value;
  const company = (document.getElementById('loginCompany').value || '').trim();
  if(!company || !email || !password){ showAuthError('loginError','Please enter your company name, email and password.'); return; }
  let user = null;
  try{
    user = await AcaciaCloud.signIn(email, password, company);
    if(user) AcaciaCloud.cacheUser(USERS_KEY, user);
  }catch(e){
    if(e.code === 'blocked'){ showAuthError('loginError', e.message); return; }
  }
  if(!user){
    const users = getUsers();
    for(const u of users){ if(u.email === email && String(u.company||'').trim().toLowerCase() === company.toLowerCase() && await AcaciaCloud.verifyLocal(u, password)){ user = u; break; } }
    if(!user){ showAuthError('loginError','That email and password combination was not found.'); return; }
    if(!AcaciaCloud.isCloudId(user.companyId)){
      try{ const moved = await AcaciaCloud.migrate(user, password, users); if(moved){ saveUsers(users); user = moved; } }catch(e){ /* offline: stays on this device for now */ }
    }
  }
  setSession(user);
  await enterApp(user);
}
function handleLogout(){
  AcaciaCloud.stop();
  clearSession();
  CURRENT_USER = null;
  db = null;
  document.querySelector('.shell').classList.remove('ready');
  document.getElementById('authScreen').style.display = 'flex';
  document.getElementById('loginEmail').value = '';
  document.getElementById('loginPassword').value = '';
  switchAuthTab('login');
}
function toggleUserMenu(e){
  e.stopPropagation();
  document.getElementById('userMenuPanel').classList.toggle('open');
}
document.addEventListener('click', ()=>{ const m=document.getElementById('userMenuPanel'); if(m) m.classList.remove('open'); });

async function enterApp(user){
  let res = 'local';
  try{ res = await AcaciaCloud.start(user); }catch(e){}
  if(String(res).indexOf('blocked:') === 0){
    try{ clearSession(); }catch(e){}
    AcaciaCloud.stop();
    alert(String(res).slice(8));
    location.reload();
    return;
  }
  return __enterAppLocal(user);
}
function __enterAppLocal(user){
  CURRENT_USER = user;
  db = loadDB(user.companyId);
  document.getElementById('authScreen').style.display = 'none'; hpHideHome();
  document.querySelector('.shell').classList.add('ready');
  initUser();
  renderDashboard();
  renderExpenseTable();
  renderSuppliers();
  renderCategories();
  renderReports();
}
function boot(){
  const session = getSession();
  if(session && session.companyId){
    enterApp(session);
  }else{
    hpShowHome();
  }
}

/* ================= HELPERS ================= */
function fmt(n){
  n = Number(n)||0;
  return "KES " + n.toLocaleString('en-KE', {minimumFractionDigits:0, maximumFractionDigits:0});
}
function fmtPlain(n){
  n = Number(n)||0;
  return n.toLocaleString('en-KE', {minimumFractionDigits:2, maximumFractionDigits:2});
}
function fmtDate(iso){
  if(!iso) return "";
  const d = new Date(iso+"T00:00:00");
  return d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
}
function todayISO(){ return new Date().toISOString().slice(0,10); }
function showToast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 2200);
}
function allCategoryNames(){
  let out = [];
  Object.values(db.categories).forEach(list => out = out.concat(list));
  return out;
}
function statusClass(s){
  return 'status-' + s.toLowerCase().replace(' approval','').replace(' ','-');
}

/* ================= NAV ================= */
document.querySelectorAll('.nav-item[data-view]').forEach(item=>{
  item.addEventListener('click', ()=>{
    document.querySelectorAll('.nav-item[data-view]').forEach(i=>i.classList.remove('active'));
    item.classList.add('active');
    const v = item.dataset.view;
    document.querySelectorAll('.view').forEach(sec=>sec.classList.remove('active'));
    document.getElementById('view-'+v).classList.add('active');
    if(v==='expenses') renderExpenseTable();
    if(v==='dashboard') renderDashboard();
    if(v==='reports') renderReports();
    if(v==='categories') renderCategories();
    if(v==='connect') renderConnectStatus();
    if(v==='suppliers') renderSuppliers();
  });
});

document.getElementById('globalSearch').addEventListener('input', (e)=>{
  const v = e.target.value.trim();
  if(v.length===0) return;
  document.querySelector('.nav-item[data-view="expenses"]').click();
  document.getElementById('expFilterText').value = v;
  renderExpenseTable();
});

/* ================= INIT USER ================= */
function initUser(){
  if(!CURRENT_USER) return;
  document.getElementById('userName').textContent = CURRENT_USER.name;
  document.getElementById('userBadge').textContent = initials(CURRENT_USER.name) || CURRENT_USER.name.slice(0,1).toUpperCase();
  document.getElementById('userMenuCompany').textContent = CURRENT_USER.company;
}

/* ================= DASHBOARD ================= */
/* Operational Costs + Bills (incl. Bulk and Recurring bills) - one list for the Dashboard, Reports and Categories */
function costRows(){
  let bills = [];
  try{ if(typeof window.acxBillRows==='function') bills = window.acxBillRows(); }catch(e){ console.warn('bills', e); }
  return db.expenses.concat(bills);
}

/* ======================= Expenses dashboard (same look as Acacia CRM) ======================= */
const DZ = (function(){
  var P = { key: '30', from: '', to: '' };
  var num = function(v){ var n = parseFloat(v); return isNaN(n) ? 0 : n; };
  var iso = function(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  var kfmt = function(n){ n = num(n); var a = Math.abs(n); if (a >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'; if (a >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K'; return String(Math.round(n)); };
  var E = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var inR = function(d, a, b){ d = String(d || '').slice(0, 10); return !!d && d >= a && d <= b; };
  var pct = function(a, b){ if (!b) return a ? 100 : null; return Math.round((a - b) / b * 100); };
  var sum = function(a, f){ return a.reduce(function(s, x){ return s + num(f(x)); }, 0); };
  var PERIODS = [['fy', 'This financial year'], ['lfy', 'Last financial year'], ['ytd', 'Year to date'], ['month', 'This month'], ['lmonth', 'Last month'], ['qtr', 'This quarter'], ['lqtr', 'Last quarter'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 12 months'], ['week', 'This week'], ['today', 'Today'], ['all', 'All time'], ['custom', 'Custom range...']];
  function pLabel(k) { for (var i = 0; i < PERIODS.length; i++) if (PERIODS[i][0] === k) return PERIODS[i][1]; return 'Last 30 days'; }
  /* first month of the financial year: a settings value (1-12 or a month name) if present, otherwise October */
  function fyMonth() {
    var o = null; try { o = db.settings; } catch (e) {} o = o || {};
    var v = (typeof window !== 'undefined' && window.ACX_FISCAL_START_MONTH) || o.fiscalStartMonth || o.fiscalYear || '';
    var n = parseInt(v, 10); if (n >= 1 && n <= 12) return n - 1;
    var names = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], m = String(v).toLowerCase().match(/jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/);
    return m ? names.indexOf(m[0]) : 9;
  }
  function earliest() {
    var m = '', today = iso(new Date());
    function walk(o, dp) { if (!o || dp > 5 || seen > 60000) return; seen++; if (typeof o === 'string') { if (/^\d{4}-\d{2}-\d{2}/.test(o)) { var x = o.slice(0, 10); if (x >= '2000-01-01' && x <= today && (!m || x < m)) m = x; } return; } if (typeof o !== 'object') return; if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) walk(o[i], dp + 1); } else { for (var k in o) { if (dp === 0 && /^(settings|company|profile|users?|org)/i.test(k)) continue; walk(o[k], dp + 1); } } }
    var seen = 0; try { walk((typeof db !== 'undefined' && db) || null, 0); } catch (e) {}
    return m || iso(new Date(new Date().getFullYear(), 0, 1));
  }
  function range() {
    var t = new Date(); t.setHours(0, 0, 0, 0); var k = P.key, s, e, fm = fyMonth(), Y = t.getFullYear(), M = t.getMonth();
    if (!PERIODS.some(function (x) { return x[0] === k; })) k = P.key = '30';
    var fyS = new Date(M >= fm ? Y : Y - 1, fm, 1), fyE = function (st) { return new Date(st.getFullYear() + 1, st.getMonth(), 0); };
    if (k === 'custom' && P.from && P.to && P.from <= P.to) { s = new Date(P.from + 'T00:00:00'); e = new Date(P.to + 'T00:00:00'); }
    else if (k === 'fy') { s = fyS; e = fyE(fyS); }
    else if (k === 'lfy') { s = new Date(fyS.getFullYear() - 1, fm, 1); e = fyE(s); }
    else if (k === 'ytd') { s = fyS; e = new Date(t); }
    else if (k === 'month') { s = new Date(Y, M, 1); e = new Date(Y, M + 1, 0); }
    else if (k === 'lmonth') { s = new Date(Y, M - 1, 1); e = new Date(Y, M, 0); }
    else if (k === 'qtr' || k === 'lqtr') { var qs = new Date(Y, M - ((M - fm + 12) % 12 % 3), 1); if (k === 'lqtr') qs = new Date(qs.getFullYear(), qs.getMonth() - 3, 1); s = qs; e = new Date(qs.getFullYear(), qs.getMonth() + 3, 0); }
    else if (k === 'week') { var dow = (t.getDay() + 6) % 7; s = new Date(Y, M, t.getDate() - dow); e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6); }
    else if (k === 'today') { s = new Date(t); e = new Date(t); }
    else if (k === 'all') { s = new Date(earliest() + 'T00:00:00'); e = new Date(t); }
    else if (k === '365') { s = new Date(Y - 1, M, t.getDate() + 1); e = new Date(t); }
    else { var d = k === '90' ? 90 : 30; s = new Date(t); s.setDate(t.getDate() - d + 1); e = new Date(t); }
    var n = Math.round((e - s) / 864e5) + 1, pe = new Date(s); pe.setDate(s.getDate() - 1); var ps = new Date(pe); ps.setDate(pe.getDate() - n + 1);
    return { s: iso(s), e: iso(e), ps: iso(ps), pe: iso(pe), n: n, sd: s, psd: ps, key: k };
  }

  function series(items, valFn, from, n, B){
    var a = new Array(B).fill(0), span = n / B;
    items.forEach(function(it){ var d = String(it.date || '').slice(0, 10); if (!d) return; var k = Math.round((new Date(d + 'T00:00:00') - from) / 864e5); if (k < 0 || k >= n) return; a[Math.min(B - 1, Math.floor(k / span))] += valFn(it); });
    return a;
  }
  var ffmt = function(n){ return Math.round(num(n)).toLocaleString("en-US"); };
  function smooth(p){ var d = 'M' + p[0][0].toFixed(1) + ',' + p[0][1].toFixed(1); for (var i = 1; i < p.length; i++) { var cx = (p[i - 1][0] + p[i][0]) / 2; d += ' C' + cx.toFixed(1) + ',' + p[i - 1][1].toFixed(1) + ' ' + cx.toFixed(1) + ',' + p[i][1].toFixed(1) + ' ' + p[i][0].toFixed(1) + ',' + p[i][1].toFixed(1); } return d; }
  function spark(items, valFn, R, color){
    var B = Math.max(2, Math.min(10, R.n)), a = series(items, valFn, R.sd, R.n, B), mx = Math.max.apply(null, a.concat([1]));
    var p = a.map(function(v, i){ return [i * 100 / (B - 1), 28 - v / mx * 24]; });
    return '<svg class="dz-spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><path d="' + smooth(p) + '" fill="none" stroke="' + color + '" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg>';
  }
  function chip(a, b){
    var p = pct(a, b);
    if (p === null) return '<span class="dz-chip flat"><i class="dz-i">–</i> 0%</span>';
    return '<span class="dz-chip ' + (p < 0 ? 'down' : 'up') + '"><i class="dz-i">' + (p < 0 ? '▼' : '▲') + '</i> ' + (p > 0 ? '+' : '') + p + '%</span>';
  }
  function chart(items, valFn, R){
    var B = Math.max(2, Math.min(12, R.n)), span = R.n / B;
    var cu = series(items, valFn, R.sd, R.n, B), pv = series(items, valFn, R.psd, R.n, B);
    var raw = Math.max.apply(null, cu.concat(pv, [1])), step = Math.pow(10, Math.floor(Math.log10(raw / 4 || 1))), mx = Math.ceil(raw / 4 / step) * step * 4;
    var W = 640, H = 250, L = 48, Bm = 28, T = 14, RR = 14, pw = W - L - RR, ph = H - Bm - T, g = '', lab = '', hit = '';
    for (var t = 0; t <= 4; t++) { var y = T + ph - ph * t / 4; g += '<line x1="' + L + '" x2="' + (W - RR) + '" y1="' + y + '" y2="' + y + '" class="dz-gl"/><text x="' + (L - 8) + '" y="' + (y + 4) + '" text-anchor="end" class="dz-ax">' + kfmt(mx * t / 4) + '</text>'; }
    var X = function(i){ return L + i * pw / (B - 1); }, Y = function(v){ return T + ph - ph * v / mx; };
    var pc = cu.map(function(v, i){ return [X(i), Y(v)]; }), pp = pv.map(function(v, i){ return [X(i), Y(v)]; }), every = Math.ceil(B / 6);
    for (var i = 0; i < B; i++) {
      var d0 = new Date(R.sd); d0.setDate(d0.getDate() + Math.floor(i * span));
      var l = R.n <= 62 ? d0.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : d0.toLocaleDateString('en-GB', { month: 'short' });
      if (i % every === 0) lab += '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="middle" class="dz-ax">' + l + '</text>';
      hit += '<circle cx="' + pc[i][0].toFixed(1) + '" cy="' + pc[i][1].toFixed(1) + '" r="11" fill="transparent"><title>' + l + ': KES ' + ffmt(cu[i]) + '</title></circle>';
    }
    var last = pc[B - 1], base = T + ph, curve = smooth(pc);
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="dz-chart" role="img" aria-label="Sales invoiced, this period against the previous one"><defs><linearGradient id="dzg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8f135" stop-opacity=".7"/><stop offset="1" stop-color="#c8f135" stop-opacity="0"/></linearGradient></defs>' + g + lab +
      '<path d="' + smooth(pp) + '" fill="none" class="dz-prev" stroke-width="2" stroke-dasharray="5 5" stroke-linecap="round"/>' +
      '<path d="' + curve + ' L' + last[0].toFixed(1) + ',' + base + ' L' + pc[0][0].toFixed(1) + ',' + base + ' Z" fill="url(#dzg)"/>' +
      '<path d="' + curve + '" fill="none" class="dz-cur" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="6" fill="#c8f135" class="dz-dot" stroke-width="2.5"/>' + hit + '</svg>';
  }
  function rb(go){ return 'onclick="' + go + '" role="button" tabindex="0" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.click()}"'; }
  function nav(v){ return "document.querySelector('.nav-item[data-view=\\'" + v + "\\']').click()"; }
  function card(title, sub, link, body, cls){
    return '<section class="dz-card ' + (cls || '') + '"><header class="dz-ch"><div><h3>' + title + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (link ? '<button class="dz-go" aria-label="' + link[1] + '" title="' + link[1] + '" onclick="' + nav(link[0]) + '"><i class="dz-i">↗</i></button>' : '') + '</header>' + body + '</section>';
  }
  function css(){
    if (document.getElementById('dzStyle')) return;
    var l = document.createElement('link'); l.id = 'dzFonts'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Instrument+Serif:ital@1&display=swap'; document.head.appendChild(l);
    var s = document.createElement('style'); s.id = 'dzStyle'; s.textContent = ":root{--dz-lime:#c8f135;--dz-lime2:#b4e61d;--dz-ink:#111312;--dz-mut:#6d716a;--dz-card:#fff;--dz-bd:#e6e6e1;--dz-bg:#f3f3f0;--dz-chip:#f1f1ed}\nhtml[data-theme=dark]{--dz-ink:#f1f3ec;--dz-mut:#9ba293;--dz-card:#1b2520;--dz-bd:#2c3a33;--dz-bg:#121b17;--dz-chip:#26332c}\n.view.active:has(.dz){background:var(--dz-bg)}\n.dz{font-family:Inter,system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif;color:var(--dz-ink);max-width:1500px;margin:0 auto}.dz *{box-sizing:border-box}.dz h1,.dz h2,.dz h3,.dz p,.dz b,.dz small,.dz span,.dz button,.dz input,.dz div{font-family:inherit}.dz button{cursor:pointer}.dz-head h1 em{font-family:\"Instrument Serif\",Georgia,serif}\n.dz-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin:4px 0 22px}\n.dz-eye{display:flex;align-items:center;gap:8px;font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--dz-mut);margin-bottom:10px}.dz-eye i{width:7px;height:7px;border-radius:50%;background:#2fb344;box-shadow:0 0 0 3px rgba(47,179,68,.2)}\n.dz-head h1{margin:0;font-size:clamp(30px,4.2vw,46px);font-weight:600;letter-spacing:-.035em;line-height:1.05}.dz-head h1 em{font-family:\"Instrument Serif\",Georgia,serif;font-style:italic;font-weight:400;letter-spacing:-.01em;font-size:1.08em}\n.dz-head p{margin:10px 0 0;font-size:14px;color:var(--dz-mut)}\n.dz-hr{display:flex;align-items:center;gap:10px;flex-wrap:wrap}\n.dz-range{display:flex;align-items:center;gap:2px}.dz-range button{border:0;background:transparent;color:var(--dz-mut);font-size:12.5px;font-weight:600;padding:8px 13px;border-radius:999px;transition:background .15s,color .15s}.dz-range button:hover{color:var(--dz-ink)}.dz-range button.on{background:var(--dz-ink);color:var(--dz-card)}\n.dz-btn{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--dz-bd);background:var(--dz-card);color:var(--dz-ink);font-size:13px;font-weight:600;padding:10px 16px;border-radius:999px;transition:filter .15s,transform .15s}.dz-btn:hover{filter:brightness(.97)}.dz-btn.lime{background:var(--dz-lime);border-color:var(--dz-lime);color:#111312}.dz-btn.lime:hover{background:var(--dz-lime2);filter:none}\n.dz-sel{border:1px solid var(--dz-bd);background:var(--dz-card);color:var(--dz-ink);font-size:13px;font-weight:600;padding:9px 34px 9px 14px;border-radius:999px;cursor:pointer;max-width:100%}.dz-dates{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:var(--dz-mut);margin-left:8px}.dz-dates input{padding:7px 10px;border:1px solid var(--dz-bd);border-radius:10px;background:var(--dz-card);color:var(--dz-ink)}\n.dz-cust{display:flex;gap:8px;align-items:center;margin:-10px 0 18px;font-size:13px;color:var(--dz-mut)}.dz-cust input{padding:7px 10px;border:1px solid var(--dz-bd);border-radius:10px;background:var(--dz-card);color:var(--dz-ink)}\n.dz-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}\n.dz-kpi,.dz-card{background:var(--dz-card);border:1px solid var(--dz-bd);border-radius:24px;min-width:0}\n.dz-kpi{position:relative;overflow:hidden;padding:18px 20px 16px;min-height:170px;display:flex;flex-direction:column}\n.dz-kpi.lime{background:linear-gradient(150deg,#d9fa56,#bdea22);border-color:transparent;color:#111312}\n.dz-kh{display:flex;align-items:center;gap:10px}.dz-ic{width:34px;height:34px;border-radius:50%;background:var(--dz-chip);display:inline-flex;align-items:center;justify-content:center;font-size:14px;flex:none}.dz-kpi.lime .dz-ic{background:#111312;color:var(--dz-lime)}\n.dz-kl{font-size:13px;font-weight:500;color:var(--dz-mut);flex:1}.dz-kpi.lime .dz-kl{color:rgba(17,19,18,.7)}\n.dz-go{width:30px;height:30px;border-radius:50%;border:0;background:var(--dz-chip);color:var(--dz-ink);display:inline-flex;align-items:center;justify-content:center;font-size:12px;flex:none;transition:transform .15s}.dz-go i{transform:none}.dz-go:hover{transform:scale(1.08)}.dz-kpi.lime .dz-go{background:rgba(17,19,18,.1);color:#111312}\n.dz-kv{font-size:clamp(21px,2vw,29px);font-weight:700;letter-spacing:-.035em;margin:18px 0 10px;line-height:1.05;position:relative;z-index:1}.dz-cu{font-size:.46em;font-weight:600;letter-spacing:0;margin-right:5px;opacity:.65;vertical-align:.5em}\n.dz-kf{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:auto;position:relative;z-index:1}.dz-kf small{font-size:12px;color:var(--dz-mut)}.dz-kpi.lime .dz-kf small{color:rgba(17,19,18,.65)}.dz-kf small .dz-cu{font-size:1em;vertical-align:0;margin-right:3px}\n.dz-spark{position:absolute;right:18px;top:60px;width:30%;height:34px;opacity:.28;pointer-events:none;z-index:0}\n.dz-chip{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700;padding:3px 9px;border-radius:999px;white-space:nowrap}.dz-chip.up{background:#e3f6c5;color:#2c6b0f}.dz-chip.down{background:#fde5e2;color:#b4301f}.dz-chip.flat{background:var(--dz-chip);color:var(--dz-mut)}.dz-kpi.lime .dz-chip{background:rgba(17,19,18,.12);color:#111312}\nhtml[data-theme=dark] .dz-chip.up{background:#26401a;color:#b6ea85}html[data-theme=dark] .dz-chip.down{background:#4a2420;color:#f1a79c}\n.dz-g{display:grid;gap:16px;margin-top:16px}.dz-g.a{grid-template-columns:2fr 1fr}.dz-g.b{grid-template-columns:repeat(3,1fr)}.dz-g.c{grid-template-columns:1.2fr 1fr}\n.dz-card{padding:20px 22px}.dz-ch{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:14px}.dz-ch h3{margin:0;font-size:16px;font-weight:600;letter-spacing:-.01em}.dz-ch p{margin:5px 0 0;font-size:12.5px;color:var(--dz-mut);display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n.dz-big{font-size:22px;font-weight:700;letter-spacing:-.03em;color:var(--dz-ink)}.dz-big .dz-cu{font-size:.55em}\n.dz-key{display:inline-flex;align-items:center;gap:6px;font-size:12px;margin-left:6px}.dz-key i{width:14px;height:3px;border-radius:2px;background:var(--dz-ink);display:inline-block;margin-left:8px}.dz-key i:first-child{margin-left:0}.dz-key i.prev{background:repeating-linear-gradient(90deg,#b9bcb3 0 4px,transparent 4px 8px)}\n.dz-chart{width:100%;height:auto;display:block}.dz-gl{stroke:var(--dz-bd)}.dz-ax{font-size:10.5px;fill:var(--dz-mut);font-family:Inter,system-ui,sans-serif}.dz-cur{stroke:var(--dz-ink)}.dz-prev{stroke:#b9bcb3}.dz-dot{stroke:var(--dz-ink)}\n.dz-card.dark{background:#111413;border-color:#111413;color:#f4f5ef}.dz-card.dark .dz-ch p{color:#9da398}.dz-card.dark .dz-go{background:rgba(255,255,255,.12);color:#fff}\nhtml[data-theme=dark] .dz-card.dark{background:#0b100e;border-color:#2c3a33}\n.dz-stg{display:flex;flex-direction:column;gap:14px}.dz-st{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;margin-bottom:6px;color:#c9cdc2}.dz-st b{color:#fff;font-size:14px;font-weight:600}.dz-st small{font-weight:400;font-size:11.5px;color:#9da398;margin-left:8px}\n.dz-bar{height:8px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}.dz-bar i{display:block;height:100%;border-radius:99px;background:var(--dz-lime)}.dz-bar.sm{height:6px;margin-top:7px;background:var(--dz-chip)}.dz-bar.sm i{background:var(--dz-ink)}\n.dz-conv{display:flex;align-items:baseline;gap:10px;margin-top:20px;padding-top:16px;border-top:1px solid rgba(255,255,255,.12);font-size:13px;color:#c9cdc2}.dz-conv b{font-size:24px;font-weight:700;color:var(--dz-lime);letter-spacing:-.03em}.dz-conv small{margin-left:auto;font-size:12px;color:#9da398}\n.dz-row{display:flex;align-items:center;gap:12px;padding:11px 0;border-top:1px solid var(--dz-bd);min-width:0}.dz-ch+.dz-row{border-top:0;padding-top:0}.dz-row[role=button]{cursor:pointer;border-radius:10px}.dz-row[role=button]:hover{background:var(--dz-chip)}\n.dz-ri{width:36px;height:36px;border-radius:50%;background:var(--dz-chip);display:inline-flex;align-items:center;justify-content:center;font-size:14px;flex:none}\n.dz-rm{flex:1;min-width:0}.dz-rm b{display:block;font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dz-rm small{display:block;font-size:12px;color:var(--dz-mut);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.dz-rr{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex:none}.dz-rr b{font-size:13px;font-weight:700}\n.dz-date{width:44px;height:44px;border-radius:12px;background:var(--dz-chip);text-align:center;flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1}.dz-date small{font-size:10px;font-weight:600;color:var(--dz-mut);text-transform:uppercase;letter-spacing:.05em}.dz-date b{font-size:17px;font-weight:700}\n.dz-av{width:38px;height:38px;border-radius:50%;background:var(--dz-lime);color:#111312;font-size:13px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex:none}\n.dz-tag,.dz-card .dx-pill{font-size:11.5px;padding:3px 10px;border-radius:999px;font-weight:600;white-space:nowrap}.dz-tag{background:#e3f6c5;color:#2c6b0f}.dz-tag.kCall,.dz-tag.kEmail,.dz-tag.soon{background:#e3f0fd;color:#1565c0}.dz-tag.kTask{background:#fff1d6;color:#9a5b00}.dz-tag.over{background:#fde5e2;color:#b4301f}.dz-tag.today{background:#fff1d6;color:#9a5b00}\n.dz-card .dx-pill.p{background:#fff1d6;color:#9a5b00}.dz-card .dx-pill.n{background:#efe4f8;color:#7b3fa0}.dz-card .dx-pill.q{background:#e3f0fd;color:#1565c0}.dz-card .dx-pill.w{background:#e3f6c5;color:#2c6b0f}.dz-card .dx-pill.l{background:#fde5e2;color:#b4301f}\nhtml[data-theme=dark] .dz-tag,html[data-theme=dark] .dz-card .dx-pill{filter:brightness(.92)}\n.dz-empty{color:var(--dz-mut);font-size:13px;padding:10px 0}\n.dz-ai{display:flex;align-items:center;gap:16px}.dz-ai>div{flex:1;min-width:0}.dz-ai h3{margin:0 0 6px;font-size:18px;font-weight:600;letter-spacing:-.02em}.dz-ai p{margin:0;font-size:13px;line-height:1.5;color:var(--dz-mut)}.dz-bot{width:56px;height:56px;border-radius:18px;background:var(--dz-ink);color:var(--dz-lime);font-size:22px;display:flex;align-items:center;justify-content:center;flex:none}\n.dz :focus-visible{outline:2px solid var(--dz-ink);outline-offset:2px}html[data-theme=dark] .dz :focus-visible{outline-color:var(--dz-lime)}\n@media(max-width:1180px){.dz-kpis{grid-template-columns:repeat(2,1fr)}.dz-g.b{grid-template-columns:1fr 1fr}.dz-g.b>:last-child{grid-column:1/-1}}\n@media(max-width:1000px){.dz-g.a,.dz-g.c{grid-template-columns:1fr}}\n@media(max-width:720px){.dz-kpis,.dz-g.b{grid-template-columns:1fr}.dz-hr{width:100%}.dz-range{width:100%;flex-wrap:wrap;gap:8px}.dz-dates{margin-left:0;flex-wrap:wrap}.dz-card{padding:16px}.dz-ai{flex-wrap:wrap}.dz-btn.lime[onclick^=dxAI]{width:100%;justify-content:center}.dz-spark{position:absolute;right:18px;top:60px;width:30%;height:34px;opacity:.28;pointer-events:none;z-index:0}}\n.dz-i{font-style:normal;font-weight:700;line-height:1}.dz-ic .dz-i{font-size:15px}.dz-chip .dz-i{font-size:9px}.dz-go .dz-i{font-size:14px}.dz-btn .dz-i{font-size:15px}"; document.head.appendChild(s);
  }

  function render(host){
    css();
    var R = range();
    var exps = costRows();
    var u = CURRENT_USER || {};
    var first = String(u.name || '').trim().split(/\s+/)[0] || 'there', co = u.company || 'your company';
    var money = function(n){ return '<span class="dz-cu">KES</span>' + ffmt(n); };
    var tot = function(e){ return num(e.total); };
    var isPaid = function(e){ return e.status === 'Paid' || e.paymentStatus === 'Paid'; };
    var inP = exps.filter(function(e){ return inR(e.date, R.s, R.e); }), prevP = exps.filter(function(e){ return inR(e.date, R.ps, R.pe); });
    var sIn = sum(inP, tot), sPrev = sum(prevP, tot);
    var paidIn = inP.filter(isPaid), paidPrev = prevP.filter(isPaid);
    var pdIn = sum(paidIn, tot), pdPrev = sum(paidPrev, tot);
    var unpaid = exps.filter(function(e){ return e.paymentStatus === 'Unpaid' || (!e.paymentStatus && e.status !== 'Paid'); });
    var owed = sum(unpaid, tot);
    var pend = exps.filter(function(e){ return e.status === 'Pending Approval'; });
    var appr = exps.filter(function(e){ return e.status === 'Approved'; });
    var lbR = range(); var label = P.key === 'custom' && P.from && P.to ? 'from ' + P.from + ' to ' + P.to : P.key === 'all' ? 'across all time' : '(' + pLabel(P.key).toLowerCase() + ': ' + lbR.s + ' to ' + lbR.e + ')';
    var hr = new Date().getHours(), greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    var dstr = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    var dated = function(rows){ return rows.map(function(e){ return { date: e.date, v: tot(e) }; }); };

    var kpi = function(o){
      return '<div class="dz-kpi' + (o.lime ? ' lime' : '') + '"><div class="dz-kh"><span class="dz-ic"><i class="dz-i">' + o.icon + '</i></span><span class="dz-kl">' + o.label + '</span><button class="dz-go" aria-label="Open ' + o.label + '" onclick="' + nav(o.go) + '"><i class="dz-i">↗</i></button></div><div class="dz-kv">' + o.value + '</div><div class="dz-kf">' + o.chip + '<small>' + o.sub + '</small></div>' + (o.spark || '') + '</div>';
    };
    var kpis = '<div class="dz-kpis">' +
      kpi({ lime: 1, icon: '$', label: 'Total spend', go: 'expenses', value: money(sIn), chip: chip(sIn, sPrev), sub: inP.length + ' expense' + (inP.length === 1 ? '' : 's'), spark: spark(dated(exps), function(x){ return x.v; }, R, '#111') }) +
      kpi({ icon: '✓', label: 'Payments made', go: 'expenses', value: money(pdIn), chip: chip(pdIn, pdPrev), sub: paidIn.length + ' paid', spark: spark(dated(exps.filter(isPaid)), function(x){ return x.v; }, R, '#2e9e47') }) +
      kpi({ icon: '!', label: 'Outstanding', go: 'expenses', value: money(owed), chip: pend.length ? '<span class="dz-chip down"><i class="dz-i">▼</i> ' + pend.length + ' to approve</span>' : '<span class="dz-chip up"><i class="dz-i">✓</i> None waiting</span>', sub: unpaid.length + ' unpaid or pending' }) +
      kpi({ icon: '#', label: 'Expense records', go: 'expenses', value: String(inP.length), chip: chip(inP.length, prevP.length), sub: appr.length + ' approved overall', spark: spark(dated(exps), function(){ return 1; }, R, '#2f80ed') }) + '</div>';

    var rev = card('Total spend', '<b class="dz-big">' + money(sIn) + '</b> ' + chip(sIn, sPrev) + ' <span class="dz-key"><i class="cur"></i>This period <i class="prev"></i>Previous</span>', ['expenses', 'Open expenses'], chart(dated(exps), function(x){ return x.v; }, R), 'rev');

    var byCat = {}; inP.forEach(function(e){ var k = e.category || 'Uncategorised'; byCat[k] = byCat[k] || { v: 0, n: 0 }; byCat[k].v += tot(e); byCat[k].n += 1; });
    var cats = Object.keys(byCat).map(function(k){ return { n: k, v: byCat[k].v, c: byCat[k].n }; }).sort(function(a, b){ return b.v - a.v; }).slice(0, 5);
    var cmax = Math.max.apply(null, cats.map(function(x){ return x.v; }).concat([1]));
    var share = sIn ? Math.round(pdIn / sIn * 100) : 0;
    var catPanel = card('Spend by category', cats.length ? 'Top ' + cats.length + ' in this period' : 'Nothing spent in this period', ['categories', 'View categories'],
      '<div class="dz-stg">' + (cats.length ? cats.map(function(x){ return '<div class="dz-sr"><div class="dz-st"><span>' + E(x.n) + '</span><b>' + x.c + '<small>KES ' + ffmt(x.v) + '</small></b></div><div class="dz-bar"><i style="width:' + Math.max(4, Math.round(x.v / cmax * 100)) + '%"></i></div></div>'; }).join('') : '<div class="dz-empty" style="color:#9da398">Record an expense to see categories here.</div>') + '</div>' +
      '<div class="dz-conv"><span>Paid so far</span><b>' + share + '%</b><small>of spend in this period</small></div>', 'dark');

    var tagOf = function(e){ var s = e.status || ''; return s === 'Paid' || e.paymentStatus === 'Paid' ? ['Paid', ''] : s === 'Approved' ? ['Approved', 'soon'] : s === 'Pending Approval' ? ['Pending', 'today'] : s === 'Rejected' ? ['Rejected', 'over'] : [s || 'Draft', 'soon']; };
    var recent = exps.slice().sort(function(a, b){ return String(b.date || '').localeCompare(String(a.date || '')) || String(b.expNo || '').localeCompare(String(a.expNo || '')); }).slice(0, 5);
    var ra = card('Recent expenses', 'Latest costs and bills', ['expenses', 'View all'], recent.length ? recent.map(function(e){
      var t = tagOf(e);
      return '<div class="dz-row"><span class="dz-av">' + E(String(e.description || '?').trim().slice(0, 2).toUpperCase()) + '</span><div class="dz-rm"><b>' + E(e.description || 'Expense') + '</b><small>' + E(e.expNo || e.category || '') + ' · ' + E(String(e.date || '').slice(0, 10)) + '</small></div><div class="dz-rr"><b>KES ' + ffmt(tot(e)) + '</b><span class="dz-tag ' + t[1] + '">' + E(t[0]) + '</span></div></div>';
    }).join('') : '<div class="dz-empty">No expenses recorded yet.</div>');

    var pa = card('Pending approvals', pend.length + ' waiting · KES ' + ffmt(sum(pend, tot)), ['expenses', 'Review expenses'], pend.length ? pend.slice(0, 5).map(function(e){
      return '<div class="dz-row" ' + rb(nav('expenses')) + '><div class="dz-rm"><b>' + E(e.description || 'Expense') + '</b><small>' + E(e.supplierName || e.category || '') + ' · ' + E(String(e.date || '').slice(0, 10)) + '</small></div><div class="dz-rr"><b>KES ' + ffmt(tot(e)) + '</b></div></div>';
    }).join('') : '<div class="dz-empty">Nothing is waiting for approval.</div>');

    var bySup = {}; exps.forEach(function(e){ if (!e.supplierName) return; bySup[e.supplierName] = (bySup[e.supplierName] || 0) + tot(e); });
    var sups = Object.keys(bySup).map(function(k){ return { n: k, v: bySup[k] }; }).sort(function(a, b){ return b.v - a.v; }).slice(0, 5);
    var smax = Math.max.apply(null, sups.map(function(x){ return x.v; }).concat([1]));
    var sa = card('Top suppliers', 'By total spend', ['suppliers', 'View suppliers'], sups.length ? sups.map(function(x){
      return '<div class="dz-row"><span class="dz-av">' + E(x.n.trim().slice(0, 2).toUpperCase()) + '</span><div class="dz-rm"><b>' + E(x.n) + '</b><div class="dz-bar sm"><i style="width:' + Math.round(x.v / smax * 100) + '%"></i></div></div><div class="dz-rr"><b>KES ' + ffmt(x.v) + '</b></div></div>';
    }).join('') : '<div class="dz-empty">Add a supplier to your expenses to see them here.</div>');

    var cats_n = Object.keys(exps.reduce(function(m, e){ if (e.category) m[e.category] = 1; return m; }, {})).length;
    var oa = card('Overview', 'Everything in one glance', null, [['categories', 'Categories in use', cats_n], ['suppliers', 'Suppliers', (db.suppliers || []).length], ['expenses', 'Expense records', exps.length], ['expenses', 'Supplier bills', (db.bills || []).length]].map(function(o){
      return '<div class="dz-row" ' + rb(nav(o[0])) + '><div class="dz-rm"><b>' + o[1] + '</b></div><div class="dz-rr"><b>' + o[2] + '</b></div></div>';
    }).join(''));
    var qa = card('Quick actions', 'Jump straight to the job', null, [['openNewExpense()', 'New expense'], ["document.getElementById('csvImport').click()", 'Import costs from CSV'], [nav('reports'), 'Open reports'], [nav('categories'), 'Manage categories']].map(function(o){
      return '<div class="dz-row" ' + rb(o[0]) + '><div class="dz-rm"><b>' + o[1] + '</b></div><span class="dz-go"><i class="dz-i">↗</i></span></div>';
    }).join(''));

    var pr = range();
    var pills = '<select class="dz-sel" id="dzSel" aria-label="Period" onchange="DZ.p(this.value)">' + PERIODS.map(function (x) { return '<option value="' + x[0] + '"' + (P.key === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' +
      '<span class="dz-dates"><input type="date" id="dzFrom" aria-label="From date" value="' + pr.s + '" onchange="DZ.c()"><span>to</span><input type="date" id="dzTo" aria-label="To date" value="' + pr.e + '" onchange="DZ.c()"></span>';
    var cust = '';
    host.innerHTML = '<div class="dz"><div class="dz-head"><div class="dz-hl"><div class="dz-eye"><i></i>' + E(dstr) + ' · ' + exps.length + ' expenses</div><h1>' + greet + ', <em>' + E(first) + '</em></h1><p>Here\'s how spending is moving at ' + E(co) + ' ' + label + '.</p></div>' +
      '<div class="dz-hr"><div class="dz-range" role="group" aria-label="Period">' + pills + '</div><button class="dz-btn" onclick="document.getElementById(\'csvImport\').click()">Import CSV</button><button class="dz-btn lime" onclick="openNewExpense()"><i class="dz-i">+</i> New expense</button></div></div>' + cust + kpis +
      '<div class="dz-g a">' + rev + catPanel + '</div><div class="dz-g b">' + ra + pa + sa + '</div><div class="dz-g c">' + oa + qa + '</div></div>';
  }
  return { render: render,
    p: function(k){ if (k === 'custom') { var r = range(); P.from = r.s; P.to = r.e; } else { P.from = P.to = ''; } P.key = k; renderDashboard(); },
    c: function(){ var f = (document.getElementById('dzFrom') || {}).value || '', t = (document.getElementById('dzTo') || {}).value || ''; if (f && t && f <= t) { P.key = 'custom'; P.from = f; P.to = t; renderDashboard(); } }};
})();
function renderDashboard(){ var host = document.getElementById('adxDash'); if(!host) return; DZ.render(host); }


/* ================= EXPENSES TABLE ================= */
function populateCategoryFilter(){
  const sel = document.getElementById('expFilterCategory');
  const current = sel.value;
  sel.innerHTML = '<option value="">All categories</option>' + allCategoryNames().map(c=>`<option value="${c}">${c}</option>`).join('');
  sel.value = current;
}

function renderExpenseTable(){
  populateCategoryFilter();
  const textF = document.getElementById('expFilterText').value.trim().toLowerCase();
  const statusF = document.getElementById('expFilterStatus').value;
  const catF = document.getElementById('expFilterCategory').value;

  let list = [...db.expenses];
  if(textF) list = list.filter(e =>
    e.description.toLowerCase().includes(textF) ||
    (e.supplierName||'').toLowerCase().includes(textF) ||
    e.expNo.toLowerCase().includes(textF));
  if(statusF) list = list.filter(e=>e.status===statusF);
  if(catF) list = list.filter(e=>e.category===catF);
  const k=window.expSort.key, d=window.expSort.dir;
  list.sort((a,b)=>{ let x=a[k], y=b[k]; if(k==='total'){ x=Number(x);y=Number(y); return d*(x-y); }
    const c=String(x||'').localeCompare(String(y||'')); return d*(c || b.expNo.localeCompare(a.expNo)); });

  document.getElementById('expCountLine').textContent = `${db.expenses.length} expense${db.expenses.length===1?'':'s'}`;

  const host = document.getElementById('expenseTableHost');
  if(db.expenses.length===0){
    host.innerHTML = `<div class="empty-state">
      <div class="title">No expenses recorded</div>
      <div class="hint">Everything you record will feed straight into the dashboard, reports, and accounting entries.</div>
      <button class="btn btn-primary btn-sm" onclick="openNewExpense()">＋ Record your first expense</button>
    </div>`;
    return;
  }
  if(list.length===0){
    host.innerHTML = `<div class="empty-state"><div class="hint">No expenses match this filter.</div></div>`;
    return;
  }

  host.innerHTML = `<table>
    <thead><tr>
      ${[['date','Date'],['expNo','Cost #'],['description','Description'],['supplierName','Vendor'],['category','Category'],['taxRate','VAT / Tax'],['total','Amount'],['status','Status']].map(([k,l])=>`<th style="cursor:pointer;${k==='total'?'text-align:right;':''}" onclick="sortCosts('${k}')">${l}${window.expSort.key===k?(window.expSort.dir>0?' ▲':' ▼'):''}</th>`).join('')}<th class="acx-cell"></th>
    </tr></thead>
    <tbody>
      ${list.map(e=>`
        <tr onclick="openDetail('${e.id}')">
          <td>${fmtDate(e.date)}</td>
          <td>${e.expNo}</td>
          <td class="desc-cell"><div class="title">${escapeHtml(e.description)}</div>${e.reference?`<div class="sub">Ref: ${escapeHtml(e.reference)}</div>`:''}</td>
          <td>${e.supplierName ? escapeHtml(e.supplierName) : '—'}</td>
          <td>${e.category}</td>
          <td>${e.taxRate>0 ? 'VAT '+e.taxRate+'%' : '—'}</td>
          <td class="num">${fmtPlain(e.total)}</td>
          <td><span class="status-pill ${statusClass(e.status)}">${e.status}</span></td>
          <td class="acx-cell">${ACX_ACT({view:`openDetail('${e.id}')`, edit:`openEditExpense('${e.id}')`, clone:`rowCloneExpense('${e.id}')`, del:`rowDeleteExpense('${e.id}')`})}</td>
        </tr>`).join('')}
    </tbody>
  </table>`;
}

function escapeHtml(s){
  const d = document.createElement('div'); d.textContent = s||''; return d.innerHTML;
}

/* ================= SUPPLIERS ================= */
function renderSuppliers(){
  const host = document.getElementById('supplierHost');
  if(db.suppliers.length===0){
    host.innerHTML = `<div class="empty-state">
      <div class="title">No suppliers yet</div>
      <div class="hint">Add the vendors you pay so you can attach them to expenses.</div>
      <button class="btn btn-primary btn-sm" onclick="openNewSupplier()">＋ New Supplier</button>
    </div>`;
    return;
  }
  host.innerHTML = `<div class="table-wrap"><table>
    <thead><tr><th>Name</th><th>Contact</th><th style="text-align:right;">Expenses recorded</th><th class="acx-cell"></th></tr></thead>
    <tbody>${db.suppliers.map(s=>{
      const count = db.expenses.filter(e=>e.supplierId===s.id).length;
      return `<tr><td>${escapeHtml(s.name)}</td><td>${escapeHtml(s.contact||'—')}</td><td class="num">${count}</td><td class="acx-cell">${ACX_ACT({view:`previewSupplier('${s.id}')`, edit:`openEditSupplier('${s.id}')`, clone:`cloneSupplier('${s.id}')`, del:`deleteSupplier('${s.id}')`})}</td></tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

let editingSupplierId = null;
function setSupplierPanel(title, sub, readOnly){
  const p = document.getElementById('supplierPanel');
  p.querySelector('.det-title').textContent = title;
  p.querySelector('.det-sub').textContent = sub;
  ['s_name','s_contact','s_notes'].forEach(id=>{ document.getElementById(id).disabled = !!readOnly; });
  p.querySelector('.side-foot').style.display = readOnly ? 'none' : '';
}
function fillSupplierPanel(s){
  document.getElementById('s_name').value = s ? s.name : '';
  document.getElementById('s_contact').value = s ? (s.contact||'') : '';
  document.getElementById('s_notes').value = s ? (s.notes||'') : '';
}
function openNewSupplier(){
  editingSupplierId = null;
  fillSupplierPanel(null);
  setSupplierPanel('New Supplier', 'Add a vendor', false);
  openPanel('supplierPanel');
}
function openEditSupplier(id){
  const s = db.suppliers.find(x=>x.id===id); if(!s) return;
  editingSupplierId = id;
  fillSupplierPanel(s);
  setSupplierPanel('Edit Supplier', s.name, false);
  openPanel('supplierPanel');
}
function previewSupplier(id){
  const s = db.suppliers.find(x=>x.id===id); if(!s) return;
  editingSupplierId = null;
  fillSupplierPanel(s);
  setSupplierPanel(s.name, 'Supplier details', true);
  openPanel('supplierPanel');
}
function cloneSupplier(id){
  const s = db.suppliers.find(x=>x.id===id); if(!s) return;
  db.suppliers.push({id:'sup_'+Date.now(), name:s.name+' (Copy)', contact:s.contact||'', notes:s.notes||''});
  saveDB(); renderSuppliers(); populateSupplierSelect();
  showToast('Supplier cloned');
}
function deleteSupplier(id){
  const s = db.suppliers.find(x=>x.id===id); if(!s) return;
  const used = db.expenses.filter(e=>e.supplierId===id).length + (db.bills||[]).filter(b=>b.supplierId===id).length + (db.recurringBills||[]).filter(r=>r.supplierId===id).length;
  if(used){ showToast('Cannot delete: ' + used + ' expense' + (used===1?'':'s') + ', bill' + (used===1?'':'s') + ' or recurring bill' + (used===1?'':'s') + ' use this supplier'); return; }
  if(!confirm('Delete supplier "' + s.name + '"? This cannot be undone.')) return;
  db.suppliers = db.suppliers.filter(x=>x.id!==id);
  saveDB(); renderSuppliers(); populateSupplierSelect();
  showToast('Supplier deleted');
}
function saveSupplier(){
  const name = document.getElementById('s_name').value.trim();
  if(!name){ showToast('Supplier name is required'); return; }
  const contact = document.getElementById('s_contact').value.trim(), notes = document.getElementById('s_notes').value.trim();
  const wasEdit = !!editingSupplierId;
  if(wasEdit){
    const s = db.suppliers.find(x=>x.id===editingSupplierId);
    if(s){
      Object.assign(s, {name, contact, notes});
      db.expenses.forEach(e=>{ if(e.supplierId===s.id) e.supplierName = name; });
    }
  } else {
    db.suppliers.push({id:'sup_'+Date.now(), name, contact, notes});
  }
  editingSupplierId = null;
  saveDB();
  closeAllPanels();
  renderSuppliers();
  populateSupplierSelect();
  if(typeof renderExpenseTable==='function') renderExpenseTable();
  showToast(wasEdit ? 'Supplier updated' : 'Supplier added');
}

/* ================= CATEGORIES ================= */
function renderCategories(){
  const host = document.getElementById('categoryTree');
  host.innerHTML = Object.entries(db.categories).map(([parent, children])=>{
    return `<div class="tree-parent">${parent}</div>` + children.map(c=>{
      const count = costRows().filter(e=>e.category===c).length;
      return `<div class="tree-child"><span>${c}</span><span class="cnt">${count} expense${count===1?'':'s'}</span></div>`;
    }).join('');
  }).join('');
}

/* ================= CONNECT WITH BOOKS ================= */
function getBooksState(){
  if(!CURRENT_USER) return null;
  try{
    const raw = localStorage.getItem('acacia-payroll-state_' + CURRENT_USER.companyId);
    if(!raw) return null;
    return JSON.parse(raw);
  }catch(e){ return null; }
}
function refreshBooksConnection(){
  renderConnectStatus();
  showToast('Connection refreshed');
}
function renderConnectStatus(){
  const host = document.getElementById('connectStatusCard');
  const books = getBooksState();
  if(!books){
    host.innerHTML = `<div class="empty-state">
      <div class="title">Not connected yet</div>
      <div class="hint">This account (${CURRENT_USER.company}) hasn't set up Acacia Payroll / Books. Log in to Acacia Payroll with the same email, then come back here.</div>
      <button class="btn btn-primary" onclick="refreshBooksConnection()">Connect</button>
    </div>`;
    return;
  }
  const c = books.company || {};
  const acc = books.payAccounts || {};
  const empCount = (books.employees||[]).length;
  const runCount = (books.payRuns||[]).length;
  host.innerHTML = `
    <div class="panel-box" style="margin-bottom:16px;">
      <h3 style="display:flex;align-items:center;gap:8px;">
        <span class="status-pill status-paid">Connected</span> ${c.name || CURRENT_USER.company}
      </h3>
      <div class="det-grid">
        <div><div class="k">KRA PIN</div><div class="v">${c.kraPin || '—'}</div></div>
        <div><div class="k">Currency</div><div class="v">${c.currency || '—'}</div></div>
        <div><div class="k">Employees</div><div class="v">${empCount}</div></div>
        <div><div class="k">Pay Runs</div><div class="v">${runCount}</div></div>
      </div>
    </div>
    <div class="panel-box">
      <h3>Chart of Accounts (from Books)</h3>
      <table class="acct-table">
        <tr><td>Salary Expense</td><td>${acc.salaryExpense || '—'}</td></tr>
        <tr><td>Statutory Expense</td><td>${acc.statutoryExpense || '—'}</td></tr>
        <tr><td>PAYE Payable</td><td>${acc.payePayable || '—'}</td></tr>
        <tr><td>NSSF Payable</td><td>${acc.nssfPayable || '—'}</td></tr>
        <tr><td>SHIF Payable</td><td>${acc.shifPayable || '—'}</td></tr>
        <tr><td>Net Salaries Payable</td><td>${acc.netPayable || '—'}</td></tr>
        <tr><td>Bank</td><td>${acc.bank || '—'}</td></tr>
      </table>
      <div class="view-sub" style="margin-top:12px;">Read-only, pulled directly from your Acacia Payroll company settings.</div>
    </div>
  `;
}

/* ================= REPORTS ================= */
function renderReports(){
  const exps = costRows();
  const wrap = (rows, emptyMsg) => rows.length ? rows.join('') : `<div class="hint" style="color:var(--ink-soft);font-size:13px;">${emptyMsg}</div>`;

  // by category
  const byCat = {};
  exps.forEach(e=> byCat[e.category] = (byCat[e.category]||0)+e.total);
  document.getElementById('repByCategory').innerHTML = wrap(
    Object.entries(byCat).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="report-row"><span>${k}</span><span class="amt">${fmt(v)}</span></div>`),
    'No data yet.'
  );

  // by supplier
  const bySup = {};
  exps.forEach(e=>{ const k = e.supplierName || 'No supplier'; bySup[k] = (bySup[k]||0)+e.total; });
  document.getElementById('repBySupplier').innerHTML = wrap(
    Object.entries(bySup).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="report-row"><span>${k}</span><span class="amt">${fmt(v)}</span></div>`),
    'No data yet.'
  );

  // paid vs unpaid
  const paid = exps.filter(e=>e.paymentStatus==='Paid').reduce((s,e)=>s+e.total,0);
  const unpaid = exps.filter(e=>e.paymentStatus==='Unpaid').reduce((s,e)=>s+e.total,0);
  document.getElementById('repPaidUnpaid').innerHTML = exps.length ? `
    <div class="report-row"><span>Paid</span><span class="amt">${fmt(paid)}</span></div>
    <div class="report-row"><span>Unpaid</span><span class="amt">${fmt(unpaid)}</span></div>
  ` : `<div class="hint" style="color:var(--ink-soft);font-size:13px;">No data yet.</div>`;

  // vat
  const vatByRate = {};
  exps.forEach(e=>{ if(e.taxAmount>0){ const k='VAT '+e.taxRate+'%'; vatByRate[k]=(vatByRate[k]||0)+e.taxAmount; } });
  document.getElementById('repVat').innerHTML = wrap(
    Object.entries(vatByRate).map(([k,v])=>`<div class="report-row"><span>${k}</span><span class="amt">${fmt(v)}</span></div>`),
    'No taxable expenses recorded yet.'
  );
}

/* ================= FORM (NEW / EDIT) ================= */
function populateAccountSelect(){
  const sel = document.getElementById('f_account');
  sel.innerHTML = '<option value="">Select account...</option>' + allCategoryNames().map(c=>`<option value="${c}">${c}</option>`).join('');
}
function populateSupplierSelect(){
  const sel = document.getElementById('f_supplier');
  sel.innerHTML = '<option value="">Select supplier...</option>' + db.suppliers.map(s=>`<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
}

function openNewExpense(){
  editingId = null;
  document.getElementById('formTitle').textContent = 'New Expense';
  populateAccountSelect();
  populateSupplierSelect();
  document.getElementById('expenseForm').reset();
  document.getElementById('f_date').value = todayISO();
  document.getElementById('f_expno').value = 'EXP-' + String(db.nextExpNo).padStart(5,'0') + ' (auto)';
  document.getElementById('f_tax').value = '16';
  document.getElementById('uploadBox').textContent = 'Click to attach a receipt (filename only, stored locally)';
  document.getElementById('uploadBox').classList.remove('has-file');
  document.getElementById('uploadBox').dataset.filename = '';
  recalcTotals();
  openPanel('formPanel');
}

function openEditExpense(id){
  const e = db.expenses.find(x=>x.id===id);
  if(!e) return;
  editingId = id;
  document.getElementById('formTitle').textContent = 'Edit Expense';
  populateAccountSelect();
  populateSupplierSelect();
  document.getElementById('f_date').value = e.date;
  document.getElementById('f_expno').value = e.expNo;
  document.getElementById('f_supplier').value = e.supplierId || '';
  document.getElementById('f_account').value = e.category;
  document.getElementById('f_desc').value = e.description;
  document.getElementById('f_ref').value = e.reference || '';
  document.getElementById('f_currency').value = e.currency || 'KES';
  document.getElementById('f_amount').value = e.amount;
  document.getElementById('f_tax').value = String(e.taxRate);
  document.getElementById('f_payaccount').value = e.paymentAccount;
  document.getElementById('f_paystatus').value = e.paymentStatus;
  document.getElementById('f_notes').value = e.notes || '';
  const ub = document.getElementById('uploadBox');
  if(e.attachmentName){ ub.textContent = '📎 ' + e.attachmentName; ub.classList.add('has-file'); ub.dataset.filename = e.attachmentName; }
  else { ub.textContent = 'Click to attach a receipt (filename only, stored locally)'; ub.classList.remove('has-file'); ub.dataset.filename=''; }
  recalcTotals();
  openPanel('formPanel');
}

function onAttachChange(){
  const f = document.getElementById('f_attachment').files[0];
  const ub = document.getElementById('uploadBox');
  if(f){ ub.textContent = '📎 ' + f.name; ub.classList.add('has-file'); ub.dataset.filename = f.name; }
}

['f_amount','f_tax'].forEach(id=>{
  document.getElementById(id).addEventListener('input', recalcTotals);
});
function recalcTotals(){
  let amount = parseFloat(document.getElementById('f_amount').value) || 0;
  const rate = parseFloat(document.getElementById('f_tax').value) || 0;
  if(document.getElementById('f_vatincl').checked && rate>0) amount = amount/(1+rate/100);
  const taxAmt = amount * rate / 100;
  document.getElementById('f_taxamt').value = fmtPlain(taxAmt);
  document.getElementById('f_total').value = fmtPlain(amount + taxAmt);
}

function saveExpense(statusIfNew){
  const date = document.getElementById('f_date').value;
  const account = document.getElementById('f_account').value;
  const desc = document.getElementById('f_desc').value.trim();
  let amount = parseFloat(document.getElementById('f_amount').value);

  if(!date || !account || !desc || isNaN(amount)){
    showToast('Please fill in date, account, description and amount');
    return;
  }

  const rate = parseFloat(document.getElementById('f_tax').value) || 0;
  if(document.getElementById('f_vatincl').checked && rate>0) amount = Math.round(amount/(1+rate/100)*100)/100;
  const taxAmount = Math.round((amount * rate / 100) * 100) / 100;
  const total = Math.round((amount + taxAmount) * 100) / 100;
  const supplierId = document.getElementById('f_supplier').value;
  const supplier = db.suppliers.find(s=>s.id===supplierId);

  if(editingId){
    const e = db.expenses.find(x=>x.id===editingId);
    Object.assign(e, {
      date, category:account, description:desc,
      reference: document.getElementById('f_ref').value.trim(),
      currency: document.getElementById('f_currency').value,
      amount, taxRate:rate, taxAmount, total,
      supplierId: supplierId||null, supplierName: supplier?supplier.name:'',
      paymentAccount: document.getElementById('f_payaccount').value,
      paymentStatus: document.getElementById('f_paystatus').value,
      notes: document.getElementById('f_notes').value.trim(),
      attachmentName: document.getElementById('uploadBox').dataset.filename || ''
    });
    if(e.paymentStatus==='Paid') e.status='Paid';
    showToast('Expense updated');
  } else {
    const expNo = 'EXP-' + String(db.nextExpNo).padStart(5,'0');
    db.nextExpNo++;
    const paymentStatus = document.getElementById('f_paystatus').value;
    db.expenses.push({
      id: 'exp_'+Date.now(),
      expNo, date, category:account, description:desc,
      reference: document.getElementById('f_ref').value.trim(),
      currency: document.getElementById('f_currency').value,
      amount, taxRate:rate, taxAmount, total,
      supplierId: supplierId||null, supplierName: supplier?supplier.name:'',
      paymentAccount: document.getElementById('f_payaccount').value,
      paymentStatus,
      status: paymentStatus==='Paid' ? 'Paid' : statusIfNew,
      notes: document.getElementById('f_notes').value.trim(),
      attachmentName: document.getElementById('uploadBox').dataset.filename || ''
    });
    showToast(statusIfNew==='Draft' ? 'Draft saved' : 'Expense submitted');
  }

  saveDB();
  closeAllPanels();
  renderExpenseTable();
  renderDashboard();
  renderCategories();
}

/* ================= DETAIL PANEL ================= */
const STATUS_FLOW = ['Draft','Submitted','Pending Approval','Approved','Posted','Paid'];

function openDetail(id){
  currentDetailId = id;
  const e = db.expenses.find(x=>x.id===id);
  if(!e) return;

  document.getElementById('detStatusPill').className = 'status-pill ' + statusClass(e.status);
  document.getElementById('detStatusPill').textContent = e.status;
  document.getElementById('detExpNo').textContent = e.expNo;
  document.getElementById('detExpDesc').textContent = e.supplierName || 'No supplier';
  document.getElementById('detAmount').textContent = fmt(e.total);

  document.getElementById('detGrid').innerHTML = `
    <div><div class="k">Date</div><div class="v">${fmtDate(e.date)}</div></div>
    <div><div class="k">Account</div><div class="v">${e.category}</div></div>
    <div><div class="k">Supplier</div><div class="v">${e.supplierName||'—'}</div></div>
    <div><div class="k">Payment Account</div><div class="v">${e.paymentAccount}</div></div>
    <div><div class="k">Tax</div><div class="v">${e.taxRate>0?'VAT '+e.taxRate+'%':'No tax'}</div></div>
    <div><div class="k">Tax Amount</div><div class="v">${fmt(e.taxAmount)}</div></div>
    <div><div class="k">Payment Status</div><div class="v">${e.paymentStatus}</div></div>
    <div><div class="k">Reference</div><div class="v">${e.reference||'—'}</div></div>
  `;

  const net = e.amount;
  document.getElementById('acctTable').innerHTML = `
    <tr><td>Debit</td><td>${e.category}</td><td class="num">${fmtPlain(net)}</td></tr>
    ${e.taxAmount>0?`<tr><td>Debit</td><td>VAT Input</td><td class="num">${fmtPlain(e.taxAmount)}</td></tr>`:''}
    <tr><td>Credit</td><td>${e.paymentStatus==='Paid'?e.paymentAccount:'Accounts Payable'}</td><td class="num">${fmtPlain(e.total)}</td></tr>
  `;

  document.getElementById('detAttachment').textContent = e.attachmentName ? '📎 '+e.attachmentName : 'No attachment';
  document.getElementById('detNotes').textContent = e.notes || 'No notes added.';

  const nextIdx = STATUS_FLOW.indexOf(e.status);
  const advBtn = document.getElementById('advanceBtn');
  if(e.status==='Rejected' || nextIdx===-1 || nextIdx===STATUS_FLOW.length-1){
    advBtn.style.display='none';
  } else {
    advBtn.style.display='inline-flex';
    advBtn.textContent = 'Mark as ' + STATUS_FLOW[nextIdx+1];
  }

  openPanel('detailPanel');
}

function advanceStatus(){
  const e = db.expenses.find(x=>x.id===currentDetailId);
  if(!e) return;
  const idx = STATUS_FLOW.indexOf(e.status);
  if(idx>-1 && idx<STATUS_FLOW.length-1){
    e.status = STATUS_FLOW[idx+1];
    if(e.status==='Paid') e.paymentStatus='Paid';
    saveDB();
    openDetail(e.id);
    renderExpenseTable();
    renderDashboard();
    showToast('Status updated to ' + e.status);
  }
}

function editCurrentExpense(){ closeAllPanels(); openEditExpense(currentDetailId); }

/* row buttons: same logic as the detail panel, but for the row's own expense */
function rowCloneExpense(id){ currentDetailId = id; duplicateCurrentExpense(); }
function rowDeleteExpense(id){ currentDetailId = id; deleteCurrentExpense(); }

function duplicateCurrentExpense(){
  const e = db.expenses.find(x=>x.id===currentDetailId);
  if(!e) return;
  const expNo = 'EXP-' + String(db.nextExpNo).padStart(5,'0');
  db.nextExpNo++;
  const copy = {...e, id:'exp_'+Date.now(), expNo, status:'Draft', paymentStatus:'Unpaid', date: todayISO()};
  db.expenses.push(copy);
  saveDB();
  closeAllPanels();
  renderExpenseTable();
  renderDashboard();
  showToast('Expense duplicated as ' + expNo);
}

function deleteCurrentExpense(){
  if(!confirm('Delete this expense? This cannot be undone.')) return;
  db.expenses = db.expenses.filter(x=>x.id!==currentDetailId);
  saveDB();
  closeAllPanels();
  renderExpenseTable();
  renderDashboard();
  renderCategories();
  showToast('Expense deleted');
}

/* ================= PANELS ================= */
function openPanel(id){
  document.getElementById('overlay').classList.add('show');
  document.getElementById(id).classList.add('show');
}
function closeAllPanels(){
  document.getElementById('overlay').classList.remove('show');
  ['detailPanel','formPanel','supplierPanel'].forEach(id=>document.getElementById(id).classList.remove('show'));
}

/* ================= EXPORT ================= */
function exportCSV(){
  if(db.expenses.length===0){ showToast('Nothing to export yet'); return; }
  const headers = ['Date','Expense #','Description','Supplier','Category','Tax Rate','Amount','Tax Amount','Total','Status','Payment Status'];
  const rows = db.expenses.map(e=>[e.date,e.expNo,e.description,e.supplierName,e.category,e.taxRate+'%',e.amount,e.taxAmount,e.total,e.status,e.paymentStatus]);
  const csv = [headers, ...rows].map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\\n');
  const blob = new Blob([csv], {type:'text/csv'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'acacia-expenses.csv'; a.click();
  URL.revokeObjectURL(url);
}

/* ================= INIT ================= */
boot();


/* ===== Operational Costs: sort, bulk entry, CSV import (mirrors Books Operational Costs tab) ===== */
window.expSort={key:'date',dir:-1};
function sortCosts(k){ window.expSort = {key:k, dir: window.expSort.key===k ? -window.expSort.dir : (k==='date'||k==='total'?-1:1)}; renderExpenseTable(); }
function newCostRecord(r){
  const rate=Number(r.taxRate)||0, amount=Number(r.amount)||0, taxAmount=Math.round(amount*rate)/100, total=Math.round((amount+taxAmount)*100)/100;
  const expNo='EXP-'+String(db.nextExpNo).padStart(5,'0'); db.nextExpNo++;
  return {id:'exp_'+Date.now()+'_'+db.nextExpNo,expNo,date:r.date||todayISO(),category:r.category,description:r.description,reference:'',currency:'KES',amount,taxRate:rate,taxAmount,total,supplierId:null,supplierName:r.vendor||'',paymentAccount:'',paymentStatus:'Unpaid',status:'Draft',notes:r.notes||'',attachmentName:''};
}
function openBulkCosts(){
  window.bulkRows=window.bulkRows||0; closeBulkCosts();
  const d=document.createElement('div'); d.id='bulkCosts';
  d.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
  d.innerHTML=`<div style="background:var(--card,#fff);color:inherit;border-radius:12px;max-width:980px;width:100%;max-height:90vh;overflow:auto;padding:20px">
    <h3 style="margin:0 0 12px">Bulk Operational Costs</h3>
    <table style="width:100%"><thead><tr><th>Date</th><th>Description</th><th>Vendor</th><th>Category</th><th>Amount (excl.)</th><th>VAT %</th><th></th></tr></thead><tbody id="bulkBody"></tbody></table>
    <div style="margin-top:12px;display:flex;gap:8px"><button class="btn" onclick="addBulkCostRow()">+ Add Row</button><span style="flex:1"></span><button class="btn" onclick="closeBulkCosts()">Cancel</button><button class="btn btn-primary" onclick="saveBulkCosts()">Save All</button></div></div>`;
  document.body.appendChild(d); for(let i=0;i<3;i++) addBulkCostRow();
}
function closeBulkCosts(){ document.getElementById('bulkCosts')?.remove(); }
function addBulkCostRow(){
  const tr=document.createElement('tr');
  tr.innerHTML=`<td><input type="date" class="bc-date" value="${todayISO()}"></td><td><input class="bc-desc"></td><td><input class="bc-vendor"></td>
  <td><select class="bc-cat">${allCategoryNames().map(c=>`<option>${escapeHtml(c)}</option>`).join('')}</select></td>
  <td><input type="number" min="0" step="0.01" class="bc-amt" style="width:110px"></td>
  <td><select class="bc-vat"><option value="0">0</option><option value="16" selected>16</option><option value="8">8</option></select></td>
  <td><button class="btn btn-sm" onclick="this.closest('tr').remove()">✕</button></td>`;
  document.getElementById('bulkBody').appendChild(tr);
}
function saveBulkCosts(){
  const rows=[...document.querySelectorAll('#bulkBody tr')].map(tr=>({date:tr.querySelector('.bc-date').value,description:tr.querySelector('.bc-desc').value.trim(),vendor:tr.querySelector('.bc-vendor').value.trim(),category:tr.querySelector('.bc-cat').value,amount:parseFloat(tr.querySelector('.bc-amt').value),taxRate:tr.querySelector('.bc-vat').value}))
    .filter(r=>r.description&&!isNaN(r.amount));
  if(!rows.length){ showToast('Enter at least one row with a description and amount'); return; }
  rows.forEach(r=>db.expenses.push(newCostRecord(r))); saveDB(); closeBulkCosts(); renderExpenseTable(); if(typeof renderDashboard==='function') renderDashboard(); showToast(rows.length+' cost(s) saved');
}
function importCostsCSV(ev){
  const f=ev.target.files[0]; if(!f) return; const rd=new FileReader();
  rd.onload=()=>{
    const lines=String(rd.result).split(/\r?\n/).filter(l=>l.trim()); if(lines.length<2){ showToast('CSV has no data rows'); return; }
    const split=l=>(l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)||[]).map(c=>c.replace(/,$/,'').replace(/^"|"$/g,'').replace(/""/g,'"').trim());
    const head=split(lines[0]).map(x=>x.toLowerCase()); const ix=n=>head.findIndex(h=>h.includes(n));
    let n=0;
    lines.slice(1).forEach(l=>{ const c=split(l); const amount=parseFloat(c[ix('amount')]); const description=c[ix('description')];
      if(!description||isNaN(amount)) return;
      db.expenses.push(newCostRecord({date:c[ix('date')]||todayISO(),description,vendor:c[ix('vendor')]||c[ix('supplier')],category:c[ix('category')]||allCategoryNames()[0],amount,taxRate:parseFloat(c[ix('vat')])||parseFloat(c[ix('tax')])||0})); n++; });
    saveDB(); renderExpenseTable(); showToast(n+' cost(s) imported'); ev.target.value='';
  };
  rd.readAsText(f);
}
/* installable app */
if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
/* install button: appears only when the browser says this app can be installed (Chrome / Edge / Android) */
(function () {
  var dp = null, btn = null;
  function standalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; }
  function hide() { if (btn && btn.parentNode) btn.parentNode.removeChild(btn); btn = null; }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); dp = e;
    if (standalone() || btn) return;
    try { if (sessionStorage.getItem('acx_install_hidden')) return; } catch (x) {}
    btn = document.createElement('div');
    btn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483000;display:flex;align-items:center;gap:6px;background:#1b5e20;color:#fff;border-radius:999px;padding:9px 8px 9px 16px;font:600 13px system-ui,Segoe UI,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.28);cursor:pointer';
    btn.innerHTML = '<span>Install app</span><span data-x="1" style="padding:0 8px;opacity:.85;font-size:16px;line-height:1">&times;</span>';
    btn.addEventListener('click', function (ev) {
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-x')) { try { sessionStorage.setItem('acx_install_hidden', '1'); } catch (x) {} hide(); return; }
      if (!dp) return; dp.prompt(); dp.userChoice.then(function () { dp = null; hide(); }, function () {});
    });
    (document.body || document.documentElement).appendChild(btn);
  });
  window.addEventListener('appinstalled', hide);
})();
