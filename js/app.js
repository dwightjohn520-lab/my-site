// ---------- helpers ----------
var tok=null,me=null,cfg={},lk={},cache={},cur='dashboard',year=2026,editing=null,authMode='login';
var hasSavedYear=false;
try{var savedYear=Number(localStorage.getItem('mch-pms-year'));if(savedYear>=2026&&savedYear<=2040){year=savedYear;hasSavedYear=true}}catch(e){}
try{tok=sessionStorage.getItem('t')}catch(e){}
var $=function(s){return document.querySelector(s)};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var money=function(v){return (cfg.currency||'Le')+' '+Number(v||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})};
var MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
function setYear(value){year=Number(value);hasSavedYear=true;try{localStorage.setItem('mch-pms-year',String(year))}catch(e){}if($('#yr'))$('#yr').value=String(year)}
function avatarContent(user){return user&&user.profilePhoto?'<img src="'+esc(user.profilePhoto)+'" alt="">':esc((user&&user.fullName||'U').charAt(0).toUpperCase())}
var pending=0;function bar(d){pending=Math.max(0,pending+d);$('#bar').className=pending?'on':''}
function toast(m,bad){var t=$('#toast');t.innerHTML='<span class="toast-mark" aria-hidden="true">'+(bad?'!':'✓')+'</span><span class="toast-message">'+esc(m)+'</span><button type="button" class="toast-close" aria-label="Close notification">×</button>';t.className='toast-notice'+(bad?' bad':'');t.setAttribute('role',bad?'alert':'status');t.setAttribute('aria-live',bad?'assertive':'polite');t.style.display='flex';clearTimeout(t._h);var hide=function(){t.style.display='none'};t.querySelector('.toast-close').onclick=hide;t._h=setTimeout(hide,bad?5000:3000)}
var connectionRetrying=false;
function hideConnectionDialog(){var root=$('#connection-dialog-root');if(root)root.innerHTML=''}
function showConnectionDialog(){
 var root=$('#connection-dialog-root');
 if(!root)return;
 if($('#connection-dialog'))return;
 root.innerHTML='<div class="connection-overlay"><section class="connection-dialog" id="connection-dialog" role="alertdialog" aria-modal="true" aria-labelledby="connection-title" aria-describedby="connection-message"><div class="connection-mark" aria-hidden="true">!</div><span class="eyebrow">CONNECTION ISSUE</span><h2 id="connection-title">System temporarily unavailable</h2><p id="connection-message" role="status" aria-live="polite">The system cannot reach its server. Check your internet connection or system address, then try again.</p><div class="connection-actions"><button type="button" class="btn" id="connection-retry">Try again</button><button type="button" class="btn ghost" id="connection-dismiss">Dismiss</button></div></section></div>';
 $('#connection-retry').onclick=retryConnection;
 $('#connection-dismiss').onclick=hideConnectionDialog;
 $('#connection-retry').focus();
}
function retryConnection(){
 if(connectionRetrying)return;
 if(navigator.onLine===false){$('#connection-message').textContent='Your device is offline. Reconnect to the internet, then try again.';return}
 var button=$('#connection-retry');if(!button)return;
 connectionRetrying=true;button.disabled=true;button.textContent='Checking…';
 api('bootstrap').then(function(nextCfg){
  cfg=nextCfg;
  hideConnectionDialog();
  if(me)go(cur);
  toast('Connection restored.');
 }).catch(function(e){
  if(isConnectionFailure(e))showConnectionDialog();
  else fail(e);
 }).then(function(){
  connectionRetrying=false;
  var retry=$('#connection-retry');if(retry){retry.disabled=false;retry.textContent='Try again'}
 });
}
function isConnectionFailure(e){
 var message=String(e&&e.error||e||'');
 return navigator.onLine===false||/cannot reach|connection|network|failed to fetch|load failed|timed out|timeout|api_url|server returned http 5\d\d|(?:internal|service|system|backend) server error|server unavailable|service unavailable|temporarily unavailable/i.test(message);
}
function fail(e){if(isConnectionFailure(e)){showConnectionDialog();return}toast(e&&e.error||'Something went wrong. Try again.',true)}
window.apiConnectionRestored=hideConnectionDialog;
window.addEventListener('offline',showConnectionDialog);
window.addEventListener('online',function(){if($('#connection-dialog'))retryConnection()});
function today(){var d=new Date(),m=d.getMonth()+1,y=Number(year)||d.getFullYear(),day=Math.min(d.getDate(),new Date(Date.UTC(y,m,0)).getUTCDate());return String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(day).padStart(2,'0')}
function startSlideshow(selector){
 var active=0;window.clearInterval(window._mchSlideTimer);
 window._mchSlideTimer=window.setInterval(function(){var slides=document.querySelectorAll(selector);if(!slides.length){window.clearInterval(window._mchSlideTimer);return}slides[active].classList.remove('active');active=(active+1)%slides.length;slides[active].classList.add('active')},5000);
}
var pharmacyBackgrounds=['magbenteh-community-hospital.jpg','pharmacy-drugstore-01.jpg','pharmacy-drugstore-02.jpg','pharmacy-drugstore-03.jpg','pharmacy-drugstore-04.jpg','pharmacy-drugstore-05.jpg','pharmacy-drugstore-06.jpg','pharmacy-drugstore-07.jpg','pharmacy-drugstore-08.jpg','pharmacy-drugstore-09.jpg'];
function backgroundSlides(className){
 return pharmacyBackgrounds.map(function(file,i){return'<div class="'+className+(i===0?' active':'')+'" style="background-image:url(assets/backgrounds/'+file+')"></div>'}).join('');
}

// ---------- modules ----------
var MOD={
 consumables:{t:'Consumables',f:[['RefNo','Reference No.'],['Ward','Ward','text','wards'],['Item','Item','text','items'],['Quantity','Quantity','number'],['UnitCost','Unit cost','number'],['Receiver','Receiver']],
   c:[['RefNo','Reference No.'],['Date','Date'],['Month','Month'],['Year','Year'],['Ward','Ward'],['Item','Item'],['Quantity','Quantity'],['UnitCost','Unit cost'],['Total','Total amount'],['Receiver','Receiver'],['CreatedByName','Recorded by']],m:['UnitCost','Total'],amt:'Total',qty:'Quantity',filter:'wards'},
 mou:{t:'MOU',f:[['MouId','MOU ID No.'],['Organization','Organization','text','orgs'],['Patient','Patient'],['Amount','Bill amount','number']],
   c:[['Date','Date'],['Month','Month'],['Year','Year'],['MouId','MOU ID No.'],['Organization','Organization'],['Patient','Patient'],['Amount','Bill amount'],['CreatedByName','Recorded by']],m:['Amount'],amt:'Amount',filter:'orgs'},
 medical:{t:'Staff Medical',f:[['StaffName','Staff name','text','staff'],['Dependent','Dependent (optional)'],['Amount','Amount','number']],
   c:[['Date','Date'],['Month','Month'],['Year','Year'],['StaffId','Staff ID'],['StaffName','Staff name'],['Dependent','Dependent'],['Type','Type'],['Amount','Amount'],['CreatedByName','Recorded by']],m:['Amount'],amt:'Amount',filter:'staff'},
 undertaking:{t:'Undertaking',f:[['StaffName','Staff name','text','staff'],['Dependent','Dependent (optional)'],['Amount','Amount','number']],
   c:[['Date','Date'],['Month','Month'],['Year','Year'],['StaffId','Staff ID'],['StaffName','Staff name'],['Dependent','Dependent'],['Type','Type'],['Amount','Amount'],['CreatedByName','Recorded by']],m:['Amount'],amt:'Amount',filter:'staff'},
 sales:{t:'Sales',f:[],c:[['Date','Date'],['Month','Month'],['Year','Year'],['PatientType','Patient type'],['Amount','Amount'],['CreatedByName','Recorded by']],m:['Amount'],amt:'Amount'}};

// ---------- auth ----------
function landingView(){
 var slides=backgroundSlides('hero-slide');
 $('#app').innerHTML='<main class="landing"><div class="hero-background" aria-hidden="true">'+slides+'</div><div class="landing-shade" aria-hidden="true"></div><header class="landing-nav"><div class="brand"><img src="assets/hospital-logo-transparent.png" alt=""><b>Magbenteh Community Hospital</b></div><nav class="landing-links" aria-label="Account actions"><button type="button" class="open-login">Login</button><button type="button" class="open-register">Register</button></nav></header>'
 +'<section class="landing-hero"><img class="landing-emblem" src="assets/hospital-logo-transparent.png" alt="Magbenteh Community Hospital emblem"><h1>Magbenteh Community Hospital</h1><h2>Pharmacy Management System (MCH-PMS)</h2><p>Welcome. MCH-PMS manages consumable distribution to wards, MOU bills, staff medical expenses and undertakings, with secure user control, financial reports and records.</p><div class="hero-actions"><button class="btn login-cta open-login">↪ &nbsp; Login</button><button class="btn register-cta open-register">♙ &nbsp; Register</button></div></section>'
 +'<footer class="landing-foot">© '+new Date().getFullYear()+' Magbenteh Community Hospital • MCH-PMS • Magbenteh, Sierra Leone</footer><div id="auth-modal-root"></div></main>';
 document.querySelectorAll('.open-login').forEach(function(b){b.onclick=function(){authMode='login';authView()}});
 document.querySelectorAll('.open-register').forEach(function(b){b.onclick=function(){authMode='register';authView()}});
 startSlideshow('.hero-slide');
}
function authView(){
 var reg=authMode==='register';
 $('#auth-modal-root').innerHTML='<div class="auth-overlay" id="auth-overlay"><section class="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button type="button" class="modal-close" id="modal-close" aria-label="Close dialog">×</button><img class="modal-emblem" src="icons/icon-192.png" alt=""><h2 id="auth-title">'+(reg?'Create account':'Sign in')+'</h2><p class="modal-subtitle">'+(reg?(cfg.noSuperAdmin?'The first account is assigned Super Admin access.':'New Pharmacist and Admin accounts need Super Admin approval.'):'MCH-PMS')+'</p><form id="af" class="auth-form">'
 +(reg?'<label>Full name<input name="fullName" autocomplete="name" placeholder="Your full name" required minlength="3"></label><label>Email address<input name="email" type="email" autocomplete="email" placeholder="name@hospital.org" required></label><label>Username<input name="username" autocomplete="username" placeholder="Choose a username" required></label><label>Password<span class="password-wrap"><input id="auth-password" name="password" type="password" autocomplete="new-password" placeholder="At least 8 characters" minlength="8" required><button type="button" class="password-toggle" id="pw-toggle" aria-label="Show password">◉</button></span></label><label>Role<select name="role">'+(cfg.noSuperAdmin?'<option>Super Admin</option>':'')+'<option>Pharmacist</option><option>Admin</option></select><small>'+(cfg.noSuperAdmin?'The server assigns the first registration as Super Admin.':'A Super Admin must approve new accounts.')+'</small></label>':'<label>Username<input name="username" autocomplete="username" required></label><label>Password<span class="password-wrap"><input id="auth-password" name="password" type="password" autocomplete="current-password" required><button type="button" class="password-toggle" id="pw-toggle" aria-label="Show password">◉</button></span></label><label>Role<select name="role"><option>Pharmacist</option><option>Admin</option><option>Super Admin</option></select></label>')
 +'<button class="btn auth-submit '+(reg?'register-cta':'login-cta')+'" id="ab">'+(reg?'♙ &nbsp; Register':'↪ &nbsp; Login')+'</button></form><p class="auth-switch">'+(reg?'Have an account?':'No account?')+' <a href="#" id="sw">'+(reg?'Login':'Register')+'</a></p></section></div>';
 $('#modal-close').onclick=closeAuth;
 $('#auth-overlay').onclick=function(e){if(e.target.id==='auth-overlay')closeAuth()};
 document.onkeydown=function(e){if(e.key==='Escape')closeAuth()};
 $('#af').elements[reg?'fullName':'username'].focus();
 $('#pw-toggle').onclick=function(){var input=$('#auth-password'),show=input.type==='password';input.type=show?'text':'password';this.textContent=show?'Hide':'◉';this.setAttribute('aria-label',show?'Hide password':'Show password')};
 $('#sw').onclick=function(e){e.preventDefault();authMode=reg?'login':'register';authView()};
 $('#af').onsubmit=function(e){e.preventDefault();var b=$('#ab'),p=Object.fromEntries(new FormData(e.target)),t=b.textContent;b.disabled=true;b.textContent='Please wait…';
  api(reg?'register':'login',p).then(function(r){
    if(reg){closeAuth();toast(r.message+(r.warning?' '+r.warning:''),!!r.warning);authMode='login'}else{tok=r.token;try{sessionStorage.setItem('t',tok)}catch(x){}me=r.user;window.clearInterval(window._mchSlideTimer);document.onkeydown=null;shell();toast('Welcome, '+me.fullName)}
  }).catch(fail).then(function(){b.disabled=false;b.textContent=t})}
}
function closeAuth(){var root=$('#auth-modal-root');if(root)root.innerHTML='';document.onkeydown=null}
function signOut(quiet){if(tok&&!quiet)api('logout').catch(function(){});window.clearInterval(window._mchAutoRefresh);window._mchRefresh=null;tok=null;me=null;try{sessionStorage.removeItem('t')}catch(e){}landingView();if(!quiet)toast('Signed out successfully.')}

// ---------- shell ----------
function shell(){
 window.clearInterval(window._mchAutoRefresh);
 if(!cfg.years){cfg.years=[];for(var fallbackYear=2026;fallbackYear<=2040;fallbackYear++)cfg.years.push(fallbackYear)}
 var tabs=[['dashboard','Home']].concat(me.perms.view?Object.keys(MOD).map(function(k){return[k,MOD[k].t]}):[]);
 if(me.perms.delete)tabs.push(['recycle','Recycle bin']);
 if(me.perms.financial)tabs.push(['reports','Reports']);
 if(me.role==='Super Admin')tabs.push(['users','Admin control']);
 var appSlides=backgroundSlides('app-bg-slide');
 $('#app').innerHTML='<div class="app-shell"><div class="app-background" aria-hidden="true">'+appSlides+'</div><aside class="sidebar" id="sidebar"><div class="sidebar-head"><a class="side-brand" href="#" id="side-home"><img src="icons/icon-192.png" alt=""><span><b>MCH-PMS</b><small>Hospital Pharmacy</small></span></a><button type="button" class="sidebar-close" id="sidebar-close" aria-label="Close navigation">×</button></div><div class="side-label">WORKSPACE</div><nav id="side-nav">'+tabs.map(function(t){return'<button data-v="'+t[0]+'"><span class="nav-icon" aria-hidden="true">'+({dashboard:'⌂',consumables:'▤',mou:'▧',medical:'＋',undertaking:'◷',sales:'$',recycle:'♲',reports:'▥',users:'⚙'})[t[0]]+'</span>'+t[1]+'</button>'}).join('')+'</nav><div class="side-bottom"><button type="button" class="side-profile" id="profile-go"><span class="avatar">'+avatarContent(me)+'</span><span class="profile-info"><b>'+esc(me.fullName)+'</b><small>Profile settings</small></span><span class="profile-chevron">›</span></button><button class="signout-link" id="lo"><span aria-hidden="true">↪</span> Sign out</button></div></aside><button class="drawer-shade" id="drawer-shade" aria-label="Close navigation"></button><section class="app-main"><header class="topbar"><button class="menu-toggle" id="menu-toggle" aria-label="Toggle navigation" aria-expanded="true">☰</button><div class="topbar-brand"><img src="icons/icon-192.png" alt=""><div class="topbar-title"><span>MAGBENTEH COMMUNITY HOSPITAL</span><b>'+esc(cfg.hospital||'Pharmacy Management System')+'</b></div></div><div class="topbar-tools"><label class="year-select"><span>Financial year</span><select id="yr">'+cfg.years.map(function(y){return'<option'+(y==year?' selected':'')+'>'+y+'</option>'}).join('')+'</select></label><button type="button" class="top-user" id="top-profile" aria-label="Open profile settings"><span class="avatar">'+avatarContent(me)+'</span><span><b>'+esc(me.fullName)+'</b><small>'+esc(me.role)+'</small></span></button></div></header><main class="content-area"><div id="view"></div></main></section></div>';
 startSlideshow('.app-bg-slide');
 $('#lo').onclick=function(){signOut()};
 $('#profile-go').onclick=function(){go('profile');closeDrawer()};
 $('#top-profile').onclick=function(){go('profile')};
 $('#side-home').onclick=function(e){e.preventDefault();go('dashboard');closeDrawer()};
 $('#yr').onchange=function(e){setYear(e.target.value);go(cur)};
 $('#side-nav').onclick=function(e){var b=e.target.closest('button[data-v]');if(b){go(b.dataset.v);closeDrawer()}};
 $('#menu-toggle').onclick=toggleDrawer;
 $('#sidebar-close').onclick=function(){if(window.matchMedia('(max-width:680px)').matches)closeDrawer();else{$('.app-shell').classList.add('sidebar-collapsed');$('#menu-toggle').setAttribute('aria-expanded','false')}};
 $('#drawer-shade').onclick=closeDrawer;
 function toggleDrawer(){
  var mobile=window.matchMedia('(max-width:680px)').matches,side=$('#sidebar'),app=$('.app-shell');
  if(mobile){app.classList.remove('sidebar-collapsed');var open=side.classList.toggle('open');$('#drawer-shade').classList.toggle('show',open);$('#menu-toggle').setAttribute('aria-expanded',String(open))}
  else{var closed=app.classList.toggle('sidebar-collapsed');$('#menu-toggle').setAttribute('aria-expanded',String(!closed))}
 }
 function closeDrawer(){
  if(!window.matchMedia('(max-width:680px)').matches)return;
  var side=$('#sidebar');side.classList.remove('open');$('#drawer-shade').classList.remove('show');$('#menu-toggle').setAttribute('aria-expanded','false');
 }
 api('lookups').then(function(l){lk=l;if(MOD[cur])fillLists()}).catch(fail);
 go(cur);
 window._mchAutoRefresh=window.setInterval(function(){if(document.visibilityState==='visible'&&!$('#connection-dialog')&&typeof window._mchRefresh==='function')window._mchRefresh()},30000)}
function go(v){cur=v;editing=null;window._mchRefresh=null;[].forEach.call(document.querySelectorAll('#side-nav button'),function(b){b.classList.toggle('on',b.dataset.v===v)});
 if(v==='dashboard')dashView();else if(v==='users')usersView();else if(v==='reports')reportsView();else if(v==='recycle')recycleBinView();else if(v==='profile')profileView();else if(v==='sales')salesView();else if(MOD[v])modView()}

// ---------- dashboard (old numbers stay visible while refreshing) ----------
function dashView(){
 var cards=[['Consumables','consumables','Issued items'],['MOU','mou','MOU bills'],['Staff Medical','medical','Staff medical'],['Undertaking','undertaking','Undertaking'],['Sales','sales','Sales records']];
 var draw=function(d){var snapshot=me.perms.financial?'<div class="section-heading"><div><h2>Financial snapshot</h2><p>All-time totals across active records</p></div><span class="live-pill"><i></i> Live data</span></div><div class="stats">'+cards.map(function(x,i){return'<article class="stat stat-'+i+'"><div class="stat-top"><span>'+x[0]+'</span><span class="stat-icon">'+['▤','▧','＋','◷','$'][i]+'</span></div><b>'+money(d.totals[x[1]])+'</b><span>'+Number(d.counts[x[1]]||0).toLocaleString()+' '+x[2]+'</span></article>'}).join('')+'<article class="stat stat-total"><div class="stat-top"><span>Total managed</span><span class="stat-icon">↗</span></div><b>'+money(d.overall)+'</b><span>Across all pharmacy modules</span></article></div>':'';$('#view').innerHTML='<section class="welcome-panel"><div><span class="eyebrow"><i></i> PHARMACY OVERVIEW</span><h1>Welcome, '+esc(me.fullName.split(' ')[0])+'</h1><p>Keep track of pharmacy activity and financial records across your hospital.</p></div><div class="welcome-mark"><img src="icons/icon-192.png" alt=""></div></section>'+snapshot+'<div class="section-heading quick-heading"><div><h2>Workspace</h2><p>Jump into a module to continue your work.</p></div></div><div class="quick-grid">'+cards.map(function(x){return'<button class="quick-card" data-go="'+x[1]+'"><span class="quick-icon">'+x[0].charAt(0)+'</span><span><b>'+x[0]+'</b><small>Open records and manage entries</small></span><span class="quick-arrow">→</span></button>'}).join('')+'</div>'};
 if(cache.dash)draw(cache.dash);else $('#view').innerHTML='<section class="welcome-panel"><div><span class="eyebrow"><i></i> PHARMACY OVERVIEW</span><h1>Welcome, '+esc(me.fullName.split(' ')[0])+'</h1><p>Loading your workspace…</p></div></section>';
 $('#view').onclick=function(e){var b=e.target.closest('[data-go]');if(b)go(b.dataset.go)};
 var load=function(){return api('dashboard').then(function(d){cache.dash=d;if(cur==='dashboard')draw(d)}).catch(fail)};
 window._mchRefresh=load;load()}

// ---------- record modules ----------
function fillLists(){var m=MOD[cur];if(!m)return;m.f.forEach(function(f){if(f[3]&&$('#dl_'+f[0])){$('#dl_'+f[0]).innerHTML=(lk[f[3]]||[]).map(function(x){return'<option value="'+esc(x)+'">'}).join('')}})}
function modView(){
 var m=MOD[cur],key=cur+year;
 var options=(lk[m.filter]||[]).map(function(x){return'<option value="'+esc(x)+'">'+esc(x)+'</option>'}).join('');
 $('#view').innerHTML='<div class="module-heading"><div><span class="eyebrow">RECORD MANAGEMENT</span><h1>'+m.t+'</h1><p>Review and manage '+m.t.toLowerCase()+' for '+year+'.</p></div><div class="module-actions">'+(me.perms.pdf?'<button class="btn ghost" id="print-records">Print / PDF</button>':'')+(me.perms.add?'<button class="btn" id="add-record">＋ Add '+m.t.replace(/s$/,'')+'</button>':'')+'</div></div>'
 +'<div class="card filter-card"><div class="filter-grid"><label>Search<input id="record-search" type="search" placeholder="Search '+(cur==='consumables'?'item, reference or ward':cur==='mou'?'organization, patient or ID':'staff or dependent')+'"></label><label>Month<select id="record-month"><option value="">All months</option>'+MONTHS.map(function(x,i){return'<option value="'+(i+1)+'">'+x+'</option>'}).join('')+'</select></label><label>'+m.t+' filter<select id="record-entity"><option value="">All '+m.t+'</option>'+options+'</select></label><span class="year-badge">Financial year <b>'+year+'</b></span></div></div>'
 +'<div class="card table-card"><div class="table-caption"><div><h2>'+m.t+' register</h2><p id="record-count">Loading records…</p></div><span class="table-year">'+year+'</span></div><div class="tw"><table><thead><tr>'+m.c.map(function(c){return'<th class="'+(m.m.indexOf(c[0])>=0||c[0]==='Quantity'?'n':'')+'">'+c[1]+'</th>'}).join('')+'<th>Actions</th></tr></thead><tbody id="tb"></tbody><tfoot id="tf"></tfoot></table></div><div class="table-pagination"><span id="page-label"></span><div><button type="button" class="btn sm ghost" id="page-prev">Previous</button><button type="button" class="btn sm ghost" id="page-next">Next</button></div></div></div><div id="record-modal-root"></div>';
 var page=0,pageSize=10;
 function filtered(){
  var q=($('#record-search').value||'').trim().toLowerCase(),mo=Number($('#record-month').value||0),entity=$('#record-entity').value||'';
  return(cache[key]||[]).filter(function(r){
   if(mo&&Number(r.Month)!==mo)return false;
   var field=cur==='consumables'?'Ward':cur==='mou'?'Organization':'StaffName';
   if(entity&&String(r[field]||'')!==entity)return false;
   return !q||m.c.some(function(c){return String(r[c[0]]==null?'':r[c[0]]).toLowerCase().indexOf(q)>=0});
  });
 }
 function cell(r,c){
  var k=c[0],v=r[k];
  if(k==='Month')v=MONTHS[Number(v)-1]||v;
  if(k==='Year')v=r.Year||String(r.Date||'').slice(0,4);
  if(m.m.indexOf(k)>=0)v=money(v);
  if(k==='Quantity'&&v!==undefined)v=Number(v).toLocaleString();
  return '<td class="'+(m.m.indexOf(k)>=0||k==='Quantity'?'n':'')+'">'+esc(v)+'</td>';
 }
 function draw(){
  var all=filtered(),pages=Math.max(1,Math.ceil(all.length/pageSize));page=Math.min(page,pages-1);
  var start=page*pageSize,shown=all.slice(start,start+pageSize);
  $('#record-count').textContent=all.length+' record'+(all.length===1?'':'s')+(me.perms.financial?' · '+money(all.reduce(function(a,r){return a+Number(r[m.amt]||0)},0))+' total':'');
  $('#tb').innerHTML=shown.length?shown.map(function(r){var canChange=me.perms.edit&&(me.role!=='Pharmacist'||r.CreatedBy===me.id);var canDelete=me.perms.delete&&(me.role!=='Pharmacist'||r.CreatedBy===me.id);return'<tr>'+m.c.map(function(c){return cell(r,c)}).join('')+'<td class="row-actions"><button class="btn sm ghost" data-action="view" data-id="'+esc(r.ID)+'">View</button> '+(canChange?'<button class="btn sm ghost" data-action="edit" data-id="'+esc(r.ID)+'">Edit</button> ':'')+(canDelete?'<button class="btn sm bad" data-action="delete" data-id="'+esc(r.ID)+'">Delete</button>':'')+'</td></tr>'}).join(''):'<tr><td colspan="'+(m.c.length+1)+'" class="empty-records">No records found for the selected filters.</td></tr>';
  var totals={};m.c.forEach(function(c){if(c[0]==='Quantity')totals[c[0]]=all.reduce(function(a,r){return a+Number(r.Quantity||0)},0);if(c[0]===m.amt)totals[c[0]]=money(all.reduce(function(a,r){return a+Number(r[m.amt]||0)},0))});
  $('#tf').innerHTML=me.perms.financial?'<tr><th colspan="'+(m.c.length-Object.keys(totals).length+1)+'">Total ('+all.length+' record'+(all.length===1?'':'s')+')</th>'+Object.keys(totals).map(function(k){return'<th class="n">'+esc(totals[k])+'</th>'}).join('')+'</tr>':'';
  $('#page-label').textContent=all.length?'Page '+(page+1)+' of '+pages:'';
  $('#page-prev').disabled=page===0;$('#page-next').disabled=page>=pages-1;
 }
 function load(){return api('list',{mod:cur,year:year}).then(function(r){cache[key]=r;if(cur+year===key)draw()}).catch(fail)}
 window._mchRefresh=load;
 function closeRecordModal(){var root=$('#record-modal-root');if(root)root.innerHTML='';document.onkeydown=null}
 function openConsumablesBatchModal(){
  var batchDate=today(),items=[{Item:'',Quantity:'',UnitCost:'',Receiver:''}],step=0;
  var wardOptions=(lk.wards||[]).map(function(x){return'<option value="'+esc(x)+'">'}).join('');
  var itemOptions=(lk.items||[]).map(function(x){return'<option value="'+esc(x)+'">'}).join('');
  $('#record-modal-root').innerHTML='<div class="record-overlay" id="record-overlay"><section class="record-modal batch-modal" role="dialog" aria-modal="true" aria-labelledby="record-modal-title"><button type="button" class="modal-close" id="record-close" aria-label="Close dialog">×</button><div class="record-modal-heading"><span class="eyebrow">MULTI-ITEM ISSUE</span><h2 id="record-modal-title">Add consumables</h2><p>Enter shared issue details once, then add an item for every supply in this reference.</p></div><form id="batch-form" novalidate><div class="batch-shared-fields"><label>Reference number <span class="required-mark">*</span><input name="RefNo" required maxlength="100" placeholder="Reference number"></label><label>Ward <span class="required-mark">*</span><input name="Ward" list="batch-wards" required autocomplete="off" placeholder="Choose or enter a ward"><datalist id="batch-wards">'+wardOptions+'</datalist></label></div><div class="form-date-grid batch-date-grid"><label>Date<input id="batch-date" name="Date" type="date" min="2026-01-01" max="2040-12-31" value="'+esc(batchDate)+'" required></label><label>Month<input id="batch-month" value="'+esc(MONTHS[Number(batchDate.slice(5,7))-1])+'" readonly></label><label>Year<input id="batch-year" value="'+esc(batchDate.slice(0,4))+'" readonly></label></div><div class="batch-wizard-head"><div><span class="eyebrow">ITEM ENTRY</span><h3 id="batch-step-label"></h3></div><button type="button" class="btn sm ghost" id="batch-add">＋ Add item</button></div><div class="record-fields batch-item-fields" id="batch-item-fields"></div><div class="batch-step-actions"><button type="button" class="btn sm ghost" id="batch-back">← Back</button><span id="batch-step-count"></span><button type="button" class="btn sm ghost" id="batch-next">Next →</button><button type="button" class="btn sm bad" id="batch-remove">Remove item</button></div><div class="batch-total" id="batch-total"></div><div class="form-actions"><button class="btn" id="batch-save">Save 1 item</button><button type="button" class="btn ghost" id="record-cancel">Cancel</button></div></form></section></div>';
  function captureStep(){
   var fields=$('#batch-item-fields'),entry={};
   ['Item','Quantity','UnitCost','Receiver'].forEach(function(k){var input=fields.querySelector('[name="'+k+'"]');entry[k]=input?input.value:''});
   items[step]=entry;
  }
  function renderStep(){
   var item=items[step],fields=$('#batch-item-fields');
   $('#batch-step-label').textContent='Item '+(step+1);
   $('#batch-step-count').textContent=(step+1)+' of '+items.length;
   $('#batch-back').disabled=step===0;
   $('#batch-next').hidden=step===items.length-1;
   $('#batch-remove').disabled=items.length===1;
   $('#batch-save').textContent='Save '+items.length+' item'+(items.length===1?'':'s');
   fields.innerHTML='<label>Item <span class="required-mark">*</span><input name="Item" list="batch-items" required autocomplete="off" value="'+esc(item.Item)+'" placeholder="Choose or enter an item"><datalist id="batch-items">'+itemOptions+'</datalist></label><label>Quantity <span class="required-mark">*</span><input name="Quantity" type="number" step="any" min="0.01" required value="'+esc(item.Quantity)+'"></label><label>Unit cost<input name="UnitCost" type="number" step="any" min="0" required value="'+esc(item.UnitCost)+'"></label><label>Received by <span class="required-mark">*</span><input name="Receiver" required value="'+esc(item.Receiver)+'"></label>';
   function updateTotal(){var qty=Number(fields.querySelector('[name="Quantity"]').value||0),cost=Number(fields.querySelector('[name="UnitCost"]').value||0);$('#batch-total').textContent='This item total: '+money(qty*cost)}
   fields.querySelector('[name="Quantity"]').oninput=updateTotal;fields.querySelector('[name="UnitCost"]').oninput=updateTotal;updateTotal();
  }
  function close(){closeRecordModal()}
  $('#record-close').onclick=close;$('#record-cancel').onclick=close;
  $('#record-overlay').onclick=function(e){if(e.target.id==='record-overlay')close()};
  document.onkeydown=function(e){if(e.key==='Escape')close()};
  $('#batch-date').onchange=function(){var d=this.value;$('#batch-month').value=d?MONTHS[Number(d.slice(5,7))-1]:'';$('#batch-year').value=d?d.slice(0,4):''};
  $('#batch-back').onclick=function(){captureStep();if(step>0){step--;renderStep()}};
  $('#batch-next').onclick=function(){if(!$('#batch-form').reportValidity())return;captureStep();if(step<items.length-1){step++;renderStep()}};
  $('#batch-add').onclick=function(){if(items.length>=200){toast('A single issue can contain at most 200 items.',true);return}if(!$('#batch-form').reportValidity())return;captureStep();items.push({Item:'',Quantity:'',UnitCost:'',Receiver:''});step=items.length-1;renderStep()};
  $('#batch-remove').onclick=function(){if(items.length<=1)return;items.splice(step,1);step=Math.min(step,items.length-1);renderStep()};
  renderStep();
  var first=$('#batch-form').elements.RefNo;first.focus();
  $('#batch-form').onsubmit=function(e){
   e.preventDefault();captureStep();
   if(!$('#batch-form').reportValidity())return;
   var common={RefNo:$('#batch-form').elements.RefNo.value.trim(),Ward:$('#batch-form').elements.Ward.value.trim(),Date:$('#batch-date').value};
   for(var i=0;i<items.length;i++){
    var entry=items[i],qty=Number(entry.Quantity),cost=Number(entry.UnitCost);
    if(!entry.Item.trim()||!isFinite(qty)||qty<=0||!isFinite(cost)||cost<0||!entry.Receiver.trim()){
     step=i;renderStep();toast('Complete item '+(i+1)+': item, positive quantity, valid unit cost and receiver are required.',true);return;
    }
   }
   var entries=items.map(function(item){return Object.assign({},common,item,{Year:Number(common.Date.slice(0,4)),Month:Number(common.Date.slice(5,7))})});
   var button=$('#batch-save'),savedYear=Number(common.Date.slice(0,4));button.disabled=true;button.textContent='Saving…';
   api('save',{mod:'consumables',batchId:Math.random().toString(36).slice(2)+Date.now(),entries:entries}).then(function(result){
    closeRecordModal();toast('Consumables records saved successfully ('+result.saved+' items).');editing=null;delete cache.dash;delete cache[key];
    api('lookups').then(function(l){lk=l}).catch(fail);
    if(savedYear!==year){setYear(savedYear);go(cur)}else load();
   }).catch(fail).then(function(){if(button.isConnected){button.disabled=false;button.textContent='Save '+items.length+' items'}});
  };
 }
 function openRecordModal(mode,row){
  if(cur==='consumables'&&mode==='add'){openConsumablesBatchModal();return}
  var readonly=mode==='view',date=row&&row.Date||today(),mo=Number(date.slice(5,7)),yr=date.slice(0,4);
  var formFields=m.f.map(function(f){
   var value=row&&row[f[0]]!=null?row[f[0]]:'',type=f[2]||'text';
   return'<label>'+f[1]+(f[0]==='RefNo'||f[0]==='MouId'?' <span class="required-mark">*</span>':'')
    +'<input name="'+f[0]+'" type="'+type+'" value="'+esc(value)+'" '+(type==='number'?'step="any" min="'+(f[0]==='Quantity'||f[0]==='Amount'?'0.01':'0')+'"':'')+(f[3]?' list="dl_'+f[0]+'"':'')+(type==='number'||['RefNo','MouId','Ward','Item','Organization','Patient','StaffName','Receiver'].indexOf(f[0])>=0?' required':'')+(readonly?' disabled':'')+'>'+ (f[3]?'<datalist id="dl_'+f[0]+'">'+(lk[f[3]]||[]).map(function(x){return'<option value="'+esc(x)+'">'}).join('')+'</datalist>':'')+'</label>';
  }).join('');
  var facts='<div class="form-date-grid"><label>Date<input id="record-date" name="Date" type="date" min="2026-01-01" max="2040-12-31" value="'+esc(date)+'" required '+(readonly?'disabled':'')+'></label><label>Month<input id="record-month-name" value="'+esc(MONTHS[mo-1]||'')+'" readonly></label><label>Year<input id="record-year" value="'+esc(yr)+'" readonly></label></div>';
  var computed=cur==='consumables'?'<label>Total amount<input id="record-total" value="'+esc(money(row&&row.Total||0))+'" readonly></label>':'';
  $('#record-modal-root').innerHTML='<div class="record-overlay" id="record-overlay"><section class="record-modal" role="dialog" aria-modal="true" aria-labelledby="record-modal-title"><button type="button" class="modal-close" id="record-close" aria-label="Close dialog">×</button><div class="record-modal-heading"><span class="eyebrow">'+(readonly?'RECORD DETAILS':editing?'UPDATE REGISTER':'NEW ENTRY')+'</span><h2 id="record-modal-title">'+(readonly?'View ':editing?'Edit ':'Add ')+m.t.replace(/s$/,'')+'</h2><p>Fields match the '+m.t+' register; month and year follow the selected date.</p></div><form id="record-form"><div class="form-date-grid">'+facts.replace(/^<div class="form-date-grid">|<\/div>$/g,'')+'</div><div class="record-fields">'+formFields+computed+'</div>'+(readonly?'':'<div class="form-actions"><button class="btn" id="record-save">'+(editing?'Update record':'Save record')+'</button><button type="button" class="btn ghost" id="record-cancel">Cancel</button></div>')+'</form></section></div>';
  $('#record-close').onclick=closeRecordModal;$('#record-overlay').onclick=function(e){if(e.target.id==='record-overlay')closeRecordModal()};
  document.onkeydown=function(e){if(e.key==='Escape')closeRecordModal()};
  function updateDerived(){
   var d=$('#record-date').value;$('#record-month-name').value=d?MONTHS[Number(d.slice(5,7))-1]:'';$('#record-year').value=d?d.slice(0,4):'';
   if(cur==='consumables')$('#record-total').value=money(Number($('#record-form').elements.Quantity.value||0)*Number($('#record-form').elements.UnitCost.value||0));
  }
  if(!readonly){$('#record-date').onchange=updateDerived;['Quantity','UnitCost'].forEach(function(k){if($('#record-form').elements[k])$('#record-form').elements[k].oninput=updateDerived});$('#record-cancel').onclick=closeRecordModal}
  if(readonly){var submit=$('#record-save');if(submit)submit.hidden=true;return}
  var focus=$('#record-form').querySelector('input:not([readonly])');if(focus)focus.focus();
  $('#record-form').onsubmit=function(e){
   e.preventDefault();var button=$('#record-save'),record=Object.fromEntries(new FormData(e.target)),recordId=editing;
   record.Year=Number(record.Date.slice(0,4));record.Month=Number(record.Date.slice(5,7));button.disabled=true;button.textContent='Saving…';
   var request=recordId?api('update',{mod:cur,id:recordId,rec:record}):api('save',{mod:cur,batchId:Math.random().toString(36).slice(2)+Date.now(),entries:[record]});
   request.then(function(){
    toast(m.t+' record '+(recordId?'updated':'saved')+' successfully.');editing=null;closeRecordModal();delete cache.dash;delete cache[key];
    api('lookups').then(function(l){lk=l}).catch(fail);
    if(record.Year!==year){setYear(record.Year);go(cur)}else load();
   }).catch(fail).then(function(){if(button.isConnected){button.disabled=false;button.textContent=recordId?'Update record':'Save record'}});
  };
 }
 if($('#add-record'))$('#add-record').onclick=function(){editing=null;openRecordModal('add',null)};
 if($('#print-records'))$('#print-records').onclick=function(){window.print()};
 ['record-search','record-month','record-entity'].forEach(function(id){$('#'+id).addEventListener('input',function(){page=0;draw()});$('#'+id).addEventListener('change',function(){page=0;draw()})});
 $('#page-prev').onclick=function(){if(page>0){page--;draw()}};
 $('#page-next').onclick=function(){page++;draw()};
 $('#tb').onclick=function(e){
  var b=e.target.closest('button[data-action]');if(!b)return;
  var r=(cache[key]||[]).filter(function(x){return x.ID===b.dataset.id})[0];if(!r)return;
  if(b.dataset.action==='delete'){
   if(!confirm('Move this record to the Recycle bin? It can be restored for 30 days.'))return;
   api('remove',{mod:cur,id:r.ID}).then(function(){toast(m.t+' record moved to the Recycle bin.');delete cache[key];delete cache.dash;return load()}).catch(fail);return;
  }
  editing=b.dataset.action==='edit'?r.ID:null;openRecordModal(b.dataset.action,r);
 };
 if(cache[key])draw();else $('#tb').innerHTML='<tr><td colspan="'+(m.c.length+1)+'" class="empty-records">Loading records…</td></tr>';
 load();
}

function salesView(){
 var users=lk.salesUsers||[],rows=[],editingSale=null;
 function userOptions(){return'<option value="">All users</option>'+users.map(function(u){return'<option value="'+esc(u.id)+'">'+esc(u.fullName)+'</option>'}).join('')}
 $('#view').innerHTML='<div class="module-heading"><div><span class="eyebrow">SALES REGISTER</span><h1>Sales</h1><p>Review and record inpatient and outpatient sales for '+year+'.</p></div><div class="module-actions">'+(me.perms.pdf?'<button type="button" class="btn ghost" id="print-sales">Print / PDF</button>':'')+(me.perms.add?'<button type="button" class="btn" id="add-sale">＋ Add sale</button>':'')+'</div></div>'
  +'<div class="card filter-card sales-controls"><div class="filter-grid"><label>Patient type<select id="sales-type"><option value="">All patients</option><option>Inpatient</option><option>Outpatient</option></select></label><label>Recorded by<select id="sales-user">'+userOptions()+'</select></label><label>Period<select id="sales-period"><option value="year">Year</option><option value="half">Half-year</option><option value="quarter">Quarter</option><option value="month">Month</option><option value="day">Day</option></select></label><label class="sales-month-filter">Month<select id="sales-month"><option value="">Select month</option>'+MONTHS.map(function(m,i){return'<option value="'+(i+1)+'">'+m+'</option>'}).join('')+'</select></label><label class="sales-day-filter">Day<select id="sales-day"><option value="">Select day</option>'+Array.from({length:31},function(_,i){return'<option value="'+(i+1)+'">'+(i+1)+'</option>'}).join('')+'</select></label><label class="sales-quarter-filter">Quarter<select id="sales-quarter"><option value="">Select quarter</option><option value="1">Q1 · Jan–Mar</option><option value="2">Q2 · Apr–Jun</option><option value="3">Q3 · Jul–Sep</option><option value="4">Q4 · Oct–Dec</option></select></label><label class="sales-half-filter">Half-year<select id="sales-half"><option value="">Select half-year</option><option value="1">First half · Jan–Jun</option><option value="2">Second half · Jul–Dec</option></select></label><span class="year-badge">Financial year <b>'+year+'</b></span></div></div>'
  +(me.perms.charts?'<div class="stats sales-stats" id="sales-stats"></div><section class="card chart-card sales-chart-card"><div class="chart-heading"><div><h2 id="sales-breakdown-title">Sales totals</h2><p id="sales-breakdown-caption">Inpatient, outpatient and combined totals for the selected period</p></div><div class="sales-chart-legend"><span><i class="sales-inpatient"></i>Inpatient</span><span><i class="sales-outpatient"></i>Outpatient</span></div></div><div class="sales-chart" id="sales-chart"></div><div class="tw sales-breakdown-wrap"><table class="sales-breakdown"><thead><tr><th>Period</th><th class="n">Inpatient</th><th class="n">Outpatient</th><th class="n">Total</th></tr></thead><tbody id="sales-breakdown"></tbody></table></div></section>':'')
  +'<div class="card table-card sales-table-card"><div class="table-caption"><div><h2>Sales records</h2><p id="sales-count">Loading sales…</p></div><span class="table-year">'+year+'</span></div><div class="tw"><table><thead><tr><th>Date</th><th>Month</th><th>Year</th><th>Patient type</th><th class="n">Amount</th><th>Recorded by</th><th>Actions</th></tr></thead><tbody id="sales-rows"></tbody><tfoot id="sales-foot"></tfoot></table></div></div><div id="sales-modal-root"></div>';
 var $id=function(id){return document.getElementById(id)};
 function syncPeriodControls(){
  var type=$id('sales-period').value,monthVisible=type==='month'||type==='day';
  document.querySelector('.sales-month-filter').hidden=!monthVisible;
  document.querySelector('.sales-day-filter').hidden=type!=='day';
  document.querySelector('.sales-quarter-filter').hidden=type!=='quarter';
  document.querySelector('.sales-half-filter').hidden=type!=='half';
  $id('sales-day').disabled=type==='day'&&!$id('sales-month').value;
  if(type==='day'&&$id('sales-month').value){
   var days=new Date(Number(year),Number($id('sales-month').value),0).getDate(),selected=Number($id('sales-day').value||0);
   $id('sales-day').innerHTML='<option value="">Select day</option>'+Array.from({length:days},function(_,i){var d=i+1;return'<option value="'+d+'">'+d+'</option>'}).join('');
   if(selected&&selected<=days)$id('sales-day').value=String(selected);
  }
 }
 function selectedRows(source){
  var type=$id('sales-type').value, user=$id('sales-user').value, period=$id('sales-period').value;
  var month=Number($id('sales-month').value||0),day=Number($id('sales-day').value||0),quarter=Number($id('sales-quarter').value||0),half=Number($id('sales-half').value||0);
  return source.filter(function(r){
   var m=Number(r.Month),d=Number(String(r.Date||'').slice(8,10));
   if(type&&r.PatientType!==type)return false;if(user&&r.CreatedBy!==user)return false;
   if(period==='half'&&(!half||(half===1?m>6:m<7)))return false;
   if(period==='quarter'&&(!quarter||Math.floor((m-1)/3)+1!==quarter))return false;
   if((period==='month'||period==='day')&&(!month||m!==month))return false;
   if(period==='day'&&(!day||d!==day))return false;
   return true;
  });
 }
 function grouped(data){
  var type=$id('sales-period').value,groups={};
  data.forEach(function(r){
   var m=Number(r.Month),day=Number(String(r.Date||'').slice(8,10));
   var key=type==='day'?r.Date:type==='month'?r.Date.slice(0,10):String(m).padStart(2,'0');
   var label=type==='day'?r.Date:type==='month'?String(day):MONTHS[m-1];
   if(!groups[key])groups[key]={label:label,inpatient:0,outpatient:0,total:0};
   groups[key][r.PatientType==='Inpatient'?'inpatient':'outpatient']+=Number(r.Amount||0);
   groups[key].total+=Number(r.Amount||0);
  });
  return Object.keys(groups).sort().map(function(k){var x=groups[k];x.inpatient=Number(x.inpatient.toFixed(2));x.outpatient=Number(x.outpatient.toFixed(2));x.total=Number(x.total.toFixed(2));return x});
 }
 function draw(){
  var result=selectedRows(rows),groups=grouped(result),totals=result.reduce(function(a,r){var inpatient=r.PatientType==='Inpatient',amount=Number(r.Amount||0);a[inpatient?'inpatient':'outpatient']+=amount;a[inpatient?'inpatientCount':'outpatientCount']++;a.count++;return a},{inpatient:0,outpatient:0,inpatientCount:0,outpatientCount:0,count:0}),overall=totals.inpatient+totals.outpatient;
  if($id('sales-stats'))$id('sales-stats').innerHTML=[['Inpatient',totals.inpatient,totals.inpatientCount,'stat-0'],['Outpatient',totals.outpatient,totals.outpatientCount,'stat-1'],['All sales',overall,totals.count,'stat-total']].map(function(x){return'<article class="stat '+x[3]+'"><div class="stat-top"><span>'+x[0]+'</span><span class="stat-icon">$</span></div><b>'+money(x[1])+'</b><span>'+x[2].toLocaleString()+' record'+(x[2]===1?'':'s')+'</span></article>'}).join('');
  var max=Math.max.apply(null,groups.map(function(x){return x.total}))||1;
  if($id('sales-chart')){
   $id('sales-chart').innerHTML=groups.length?groups.map(function(x){var inPct=Math.max(x.inpatient?2:0,Math.round(x.inpatient/max*100)),outPct=Math.max(x.outpatient?2:0,Math.round(x.outpatient/max*100));return'<div class="sales-chart-bar"><span class="sales-chart-value">'+(x.total?esc(money(x.total)):'')+'</span><div class="sales-chart-track"><i class="sales-inpatient" style="height:'+inPct+'%"></i><b class="sales-outpatient" style="height:'+outPct+'%"></b></div><span class="sales-chart-label">'+esc(x.label)+'</span></div>'}).join(''):'<p class="empty-records">No sales for this period.</p>';
   $id('sales-breakdown-title').textContent=({year:'Monthly sales totals',half:'Half-year monthly sales',quarter:'Quarterly monthly sales',month:'Daily sales totals',day:'Selected-day total'})[$id('sales-period').value];
   $id('sales-breakdown').innerHTML=groups.length?groups.map(function(x){return'<tr><td>'+esc(x.label)+'</td><td class="n">'+money(x.inpatient)+'</td><td class="n">'+money(x.outpatient)+'</td><td class="n">'+money(x.total)+'</td></tr>'}).join(''):'<tr><td colspan="4" class="empty-records">No sales recorded for this selection.</td></tr>';
  }
  $id('sales-count').textContent=result.length+' record'+(result.length===1?'':'s')+(me.perms.financial?' · '+money(overall)+' total':'');
  $id('sales-rows').innerHTML=result.length?result.map(function(r){var canChange=me.perms.edit&&(me.role!=='Pharmacist'||r.CreatedBy===me.id),canDelete=me.perms.delete&&(me.role!=='Pharmacist'||r.CreatedBy===me.id);return'<tr><td>'+esc(r.Date)+'</td><td>'+esc(MONTHS[Number(r.Month)-1]||'')+'</td><td>'+esc(r.Year)+'</td><td>'+esc(r.PatientType)+'</td><td class="n">'+money(r.Amount)+'</td><td>'+esc(r.CreatedByName)+'</td><td class="row-actions"><button class="btn sm ghost" data-sale-action="view" data-id="'+esc(r.ID)+'">View</button> '+(canChange?'<button class="btn sm ghost" data-sale-action="edit" data-id="'+esc(r.ID)+'">Edit</button> ':'')+(canDelete?'<button class="btn sm bad" data-sale-action="delete" data-id="'+esc(r.ID)+'">Delete</button>':'')+'</td></tr>'}).join(''):'<tr><td colspan="7" class="empty-records">No sales found for the selected filters.</td></tr>';
  $id('sales-foot').innerHTML=me.perms.financial?'<tr><th colspan="4">Filtered total</th><th class="n">'+money(overall)+'</th><th colspan="2"></th></tr>':'';
 }
 function load(){return api('list',{mod:'sales',year:year}).then(function(data){rows=data||[];if(cur==='sales')draw()}).catch(fail)}
 window._mchRefresh=load;
 function closeSaleModal(){var root=$id('sales-modal-root');if(root)root.innerHTML='';document.onkeydown=null}
 function openSaleModal(mode,row){
  var readonly=mode==='view',date=row&&row.Date||today();
  $id('sales-modal-root').innerHTML='<div class="record-overlay" id="sales-overlay"><section class="record-modal" role="dialog" aria-modal="true" aria-labelledby="sale-modal-title"><button type="button" class="modal-close" id="sale-close" aria-label="Close dialog">×</button><div class="record-modal-heading"><span class="eyebrow">'+(readonly?'RECORD DETAILS':editingSale?'UPDATE SALES REGISTER':'NEW ENTRY')+'</span><h2 id="sale-modal-title">'+(readonly?'View sale':editingSale?'Edit sale':'Add sale')+'</h2><p>Every sales entry is attributed to your account and full name.</p></div><form id="sale-form"><div class="record-fields"><label>Date<input name="Date" type="date" min="2026-01-01" max="2040-12-31" required value="'+esc(date)+'" '+(readonly?'disabled':'')+'></label><label>Amount<input name="Amount" type="number" step="0.01" min="0.01" required value="'+esc(row&&row.Amount||'')+'" '+(readonly?'disabled':'')+'></label><label>Patient type<select name="PatientType" required '+(readonly?'disabled':'')+'><option value="">Choose patient type</option><option'+(row&&row.PatientType==='Inpatient'?' selected':'')+'>Inpatient</option><option'+(row&&row.PatientType==='Outpatient'?' selected':'')+'>Outpatient</option></select></label></div>'+(readonly?'':'<div class="form-actions"><button class="btn" id="sale-save">'+(editingSale?'Update sale':'Save sale')+'</button><button type="button" class="btn ghost" id="sale-cancel">Cancel</button></div>')+'</form></section></div>';
  $id('sale-close').onclick=closeSaleModal;$id('sales-overlay').onclick=function(e){if(e.target.id==='sales-overlay')closeSaleModal()};document.onkeydown=function(e){if(e.key==='Escape')closeSaleModal()};
  if(readonly)return;
  $id('sale-cancel').onclick=closeSaleModal;
  $id('sale-form').onsubmit=function(e){e.preventDefault();var b=$id('sale-save'),record=Object.fromEntries(new FormData(e.target)),saleYear=Number(record.Date.slice(0,4));record.Year=saleYear;record.Month=Number(record.Date.slice(5,7));b.disabled=true;b.textContent='Saving…';
   var request=editingSale?api('update',{mod:'sales',id:editingSale,rec:record}):api('save',{mod:'sales',batchId:Math.random().toString(36).slice(2)+Date.now(),entries:[record]});
   request.then(function(){closeSaleModal();editingSale=null;delete cache.dash;toast('Sales record '+(row?'updated':'saved')+' successfully.');if(saleYear!==year){setYear(saleYear);go('sales')}else load()}).catch(fail).then(function(){if(b.isConnected){b.disabled=false;b.textContent=editingSale?'Update sale':'Save sale'}});
  };
 }
 function refreshUsers(){return api('lookups').then(function(data){users=data.salesUsers||[];$id('sales-user').innerHTML=userOptions()}).catch(fail)}
 $id('sales-period').onchange=function(){syncPeriodControls();draw()};
 ['sales-type','sales-user','sales-month','sales-day','sales-quarter','sales-half'].forEach(function(id){$id(id).onchange=function(){if(id==='sales-month')syncPeriodControls();draw()}});
 $id('print-sales')&&($id('print-sales').onclick=function(){window.print()});
 $id('add-sale')&&($id('add-sale').onclick=function(){editingSale=null;openSaleModal('add',null)});
 $id('sales-rows').onclick=function(e){var b=e.target.closest('button[data-sale-action]');if(!b)return;var row=rows.filter(function(r){return r.ID===b.dataset.id})[0];if(!row)return;
  if(b.dataset.saleAction==='delete'){if(!confirm('Move this sales record to the Recycle bin?'))return;api('remove',{mod:'sales',id:row.ID}).then(function(){delete cache.dash;toast('Sales record moved to the Recycle bin.');load()}).catch(fail);return}
  editingSale=b.dataset.saleAction==='edit'?row.ID:null;openSaleModal(b.dataset.saleAction,row);
 };
 syncPeriodControls();refreshUsers().then(load);
}

function recycleBinView(){
 $('#view').innerHTML='<div class="module-heading"><div><span class="eyebrow">RECOVER DELETED RECORDS</span><h1>Recycle bin</h1><p>Deleted records remain here for 30 days. Restore them or delete them permanently.</p></div></div><div class="card filter-card"><div class="filter-grid"><label>Search<input id="recycle-search" type="search" placeholder="Search record details"></label><label>Module<select id="recycle-module"><option value="">All modules</option>'+Object.keys(MOD).map(function(k){return'<option value="'+k+'">'+esc(MOD[k].t)+'</option>'}).join('')+'</select></label></div></div><div class="card table-card"><div class="table-caption"><div><h2>Deleted records</h2><p id="recycle-count">Loading recycle bin…</p></div><span class="table-year">30-day retention</span></div><div class="tw"><table><thead><tr><th>Module</th><th>Record details</th><th>Deleted on</th><th>Days remaining</th><th>Actions</th></tr></thead><tbody id="recycle-tb"><tr><td class="empty-records" colspan="5">Loading recycle bin…</td></tr></tbody></table></div></div>';
 var rows=[];
 function details(r){
  var parts=[];
  if(r.mod==='consumables')parts=[r.Item,r.Ward,r.Quantity?Number(r.Quantity).toLocaleString()+' units':'',r.RefNo?'Ref '+r.RefNo:''];
  else if(r.mod==='mou')parts=[r.Organization,r.Patient,r.MouId?'MOU '+r.MouId:''];
  else if(r.mod==='sales')parts=[r.PatientType,r.Amount?money(r.Amount):'',r.Date,r.CreatedByName];
  else parts=[r.StaffName,r.Dependent?'Dependent: '+r.Dependent:'Staff only'];
  return parts.filter(Boolean).map(esc).join(' · ');
 }
 function remaining(r){
  var deletedAt=new Date(String(r.DeletedAt||'').replace(' ','T')).getTime();
  return isFinite(deletedAt)?Math.max(0,Math.ceil((deletedAt+30*24*60*60*1000-Date.now())/86400000)):'—';
 }
 function draw(){
  var q=($('#recycle-search').value||'').trim().toLowerCase(),module=$('#recycle-module').value||'';
  var shown=rows.filter(function(r){return(!module||r.mod===module)&&(!q||[r.moduleLabel,details(r),r.DeletedAt].join(' ').toLowerCase().indexOf(q)>=0)});
  $('#recycle-count').textContent=shown.length+' record'+(shown.length===1?'':'s')+(shown.length!==rows.length?' shown':'');
  $('#recycle-tb').innerHTML=shown.length?shown.map(function(r){return'<tr><td>'+esc(r.moduleLabel)+'</td><td>'+details(r)+'</td><td>'+esc(String(r.DeletedAt||'').replace('T',' ').slice(0,16))+'</td><td>'+remaining(r)+'</td><td class="row-actions"><button class="btn sm ghost" data-action="restore" data-mod="'+esc(r.mod)+'" data-id="'+esc(r.ID)+'">Restore</button><button class="btn sm bad" data-action="purge" data-mod="'+esc(r.mod)+'" data-id="'+esc(r.ID)+'">Delete permanently</button></td></tr>'}).join(''):'<tr><td class="empty-records" colspan="5">'+(rows.length?'No recycle-bin records match the selected filters.':'The Recycle bin is empty.')+'</td></tr>';
 }
 function load(){return api('recycleBin').then(function(data){rows=data||[];if(cur==='recycle')draw()}).catch(fail)}
 window._mchRefresh=load;
 ['recycle-search','recycle-module'].forEach(function(id){$('#'+id).addEventListener('input',draw);$('#'+id).addEventListener('change',draw)});
 $('#recycle-tb').onclick=function(e){
  var b=e.target.closest('button[data-action]');if(!b)return;
  var mod=b.dataset.mod,id=b.dataset.id;
  if(b.dataset.action==='restore'){
   api('restoreRecord',{mod:mod,id:id}).then(function(){delete cache.dash;delete cache[mod+year];toast('Record restored successfully.');load()}).catch(fail);return;
  }
  if(!confirm('Permanently delete this record? This cannot be undone.'))return;
  api('deletePermanently',{mod:mod,id:id}).then(function(){delete cache.dash;delete cache[mod+year];toast('Record permanently deleted.');load()}).catch(fail);
 };
 load();
}

// ---------- reports ----------
function reportsView(){
 var months=[{v:'',t:'Any month'}].concat(MONTHS.map(function(x,i){return{v:i+1,t:x}}));
 $('#view').innerHTML='<div class="module-heading"><div><span class="eyebrow">FINANCIAL INSIGHTS</span><h1>Reports & analytics</h1><p>Review pharmacy spending and activity across departments, wards, organizations and staff.</p></div><div class="module-actions"><button class="btn ghost" id="generate-report-text">Generate written report</button><button class="btn ghost" id="print-report">Print / PDF</button></div></div>'
  +'<form id="report-filters" class="card report-filters"><label>Year<select name="year">'+cfg.years.map(function(y){return'<option value="'+y+'"'+(y===year?' selected':'')+'>'+y+'</option>'}).join('')+'</select></label>'
  +'<label>Month<select name="month">'+months.map(function(o){return'<option value="'+o.v+'">'+o.t+'</option>'}).join('')+'</select></label>'
  +'<label>Quarter<select name="quarter"><option value="">Any quarter</option><option value="1">Q1 · Jan–Mar</option><option value="2">Q2 · Apr–Jun</option><option value="3">Q3 · Jul–Sep</option><option value="4">Q4 · Oct–Dec</option></select></label>'
  +'<label>Half-year<select name="half"><option value="">Any half-year</option><option value="1">First half · Jan–Jun</option><option value="2">Second half · Jul–Dec</option></select></label>'
  +'<p class="report-filter-help">Choose one period filter, or leave all three empty for the full year.</p><div class="report-filter-actions"><button class="btn" id="run-report">Run report</button><button type="reset" class="btn ghost" id="reset-report">Reset</button></div></form><div id="report-results"><div class="card mute">Loading report…</div></div>';
 var form=$('#report-filters'),latestReport=null,writtenText='';
 form.elements.year.value=String(year);
 form.elements.year.onchange=function(){setYear(this.value)};
 function percentage(amount,total){return total?((Number(amount||0)/Number(total))*100).toFixed(1)+'%':'0.0%'}
 function withShare(rows,total){return rows.map(function(r){return Object.assign({},r,{share:percentage(r.amount===undefined?r.total:r.amount,total)})})}
 function renderTable(title,rows,columns,emptyNote,summary){
  return'<section class="card report-table-card"><div class="table-caption"><div><h2>'+title+'</h2><p>'+rows.length.toLocaleString()+' group'+(rows.length===1?'':'s')+'</p></div>'+(summary?'<b class="report-total-badge">'+esc(summary)+'</b>':'')+'</div><div class="tw"><table><thead><tr>'+columns.map(function(c){return'<th'+(c.money?' class="n"':'')+'>'+c.label+'</th>'}).join('')+'</tr></thead><tbody>'
   +(rows.length?rows.map(function(r){return'<tr>'+columns.map(function(c){var v=r[c.key];if(c.money)v=money(v);else if(c.number&&v!==undefined)v=Number(v).toLocaleString();return'<td'+(c.money?' class="n"':'')+'>'+esc(v==null?'—':v)+'</td>'}).join('')+'</tr>'}).join(''):'<tr><td class="empty-records" colspan="'+columns.length+'">'+(emptyNote||'No records for this period.')+'</td></tr>')
   +'</tbody></table></div></section>';
 }
 function render(data){
  var chartMonths=data.monthly.filter(function(x){if(data.month)return x.month===data.month;if(data.quarter)return Math.floor((x.month-1)/3)+1===data.quarter;if(data.half)return data.half===1?x.month<=6:x.month>=7;return true});
  var max=Math.max.apply(null,chartMonths.map(function(x){return x.total}))||1;
  latestReport=data;
  var periodLabel=data.month?MONTHS[data.month-1]+' '+data.year:data.quarter?'Q'+data.quarter+' '+data.year:data.half?(data.half===1?'First half ':'Second half ')+data.year:'Full year '+data.year;
  var cards=[['Consumables','consumables'],['MOU','mou'],['Staff Medical','medical'],['Undertaking','undertaking']];
  var palette=['#138b87','#3979c5','#e3a343','#805bb5'];
  var monthlyChart='<section class="card trend-card"><div class="table-caption"><div><h2>Monthly expenditure bar chart</h2><p>Monthly totals within the selected period</p></div><b>'+money(data.overall)+'</b></div><div class="trend-chart" role="img" aria-label="Monthly spending bar chart for '+data.year+'" style="grid-template-columns:repeat('+chartMonths.length+',minmax(30px,1fr))">'+chartMonths.map(function(x){var pct=Math.max(2,Math.round(Number(x.total||0)/max*100));return'<div class="trend-month"><span class="trend-value">'+(x.total?esc(money(x.total)):'')+'</span><div class="trend-track"><i style="height:'+pct+'%;background:'+palette[(x.month-1)%palette.length]+'"></i></div><span class="trend-label">'+MONTHS[x.month-1].slice(0,3)+'</span></div>'}).join('')+'</div></section>';
  var pieCursor=0,pieStops=cards.map(function(c,i){var amount=Number(data.totals[c[1]]||0),start=pieCursor;pieCursor+=data.overall?amount/data.overall*100:0;return palette[i]+' '+start.toFixed(2)+'% '+pieCursor.toFixed(2)+'%'}).join(',');
  var moduleChart='<section class="card chart-card"><div class="chart-heading"><div><h2>Spending by register</h2><p>Amount and percentage of total</p></div></div><div class="module-bars">'+cards.map(function(c,i){var amount=Number(data.totals[c[1]]||0),pct=data.overall?amount/data.overall*100:0;return'<div class="module-bar-row"><div><b>'+c[0]+'</b><span>'+money(amount)+' · '+percentage(amount,data.overall)+'</span></div><div class="module-bar-track"><i style="width:'+pct.toFixed(1)+'%;background:'+palette[i]+'"></i></div></div>'}).join('')+'</div></section>';
  var pieChart='<section class="card chart-card"><div class="chart-heading"><div><h2>Register share</h2><p>Expenditure percentage by module</p></div></div><div class="pie-layout"><div class="report-donut" role="img" aria-label="Register expenditure share" style="background:'+(data.overall?'conic-gradient('+pieStops+')':'conic-gradient(#e6edf2 0 100%)')+'"><span><b>'+money(data.overall)+'</b><small>Total</small></span></div><div class="pie-legend">'+cards.map(function(c,i){return'<div><i style="background:'+palette[i]+'"></i><span>'+c[0]+'</span><b>'+percentage(data.totals[c[1]],data.overall)+'</b></div>'}).join('')+'</div></div></section>';
  var totalUnits=data.consumablesByItem.reduce(function(sum,r){return sum+Number(r.quantity||0)},0);
  var histogramRows=data.consumablesByItem.slice().sort(function(a,b){return Number(b.quantity||0)-Number(a.quantity||0)}).slice(0,10),maxUnits=Math.max.apply(null,histogramRows.map(function(r){return Number(r.quantity||0)}))||1;
  var histogram='<section class="card chart-card histogram-card"><div class="chart-heading"><div><h2>Item supply histogram</h2><p>Top items by total units supplied · '+totalUnits.toLocaleString()+' units overall</p></div></div><div class="item-histogram" role="img" aria-label="Histogram of units supplied by item">'+(histogramRows.length?histogramRows.map(function(r){return'<div class="histogram-row"><span title="'+esc(r.name)+'">'+esc(r.name)+'</span><div class="histogram-track"><i style="width:'+(Number(r.quantity||0)/maxUnits*100).toFixed(1)+'%"></i></div><b>'+Number(r.quantity||0).toLocaleString()+'</b></div>'}).join(''):'<p class="empty-records">No consumable quantities recorded.</p>')+'</div></section>';
  var statHtml='<div class="stats report-stats">'+cards.map(function(c,i){var count=Number(data.counts[c[1]]||0);return'<article class="stat stat-'+i+'"><div class="stat-top"><span>'+c[0]+'</span><span class="stat-icon">'+['▤','▧','＋','◷'][i]+'</span></div><b>'+money(data.totals[c[1]])+'</b><span>'+count.toLocaleString()+' record'+(count===1?'':'s')+' · '+percentage(data.totals[c[1]],data.overall)+' of total</span></article>'}).join('')+'<article class="stat stat-total"><div class="stat-top"><span>Overall expenditure</span><span class="stat-icon">↗</span></div><b>'+money(data.overall)+'</b><span>'+periodLabel+'</span></article></div>';
  var topDepartment=data.byDepartment[0],topWard=data.consumablesByWard[0],topItem=data.consumablesByItem.slice().sort(function(a,b){return Number(b.quantity||0)-Number(a.quantity||0)})[0],topOrganization=data.mouByOrganization[0],topMedical=data.medicalByStaff[0],topUndertaking=data.undertakingByStaff[0];
  function insight(label,row,amount,total,detail){return'<article class="insight-card"><span>'+label+'</span><b>'+esc(row?row.name:'No records')+'</b><small>'+esc(detail|| (row?money(amount)+' · '+percentage(amount,total):'Nothing recorded for this period'))+'</small></article>'}
  var insights='<section class="insight-grid" aria-label="Period highlights">'+insight('Highest-spend department',topDepartment,topDepartment&&topDepartment.total,data.overall,topDepartment?money(topDepartment.total)+' · '+percentage(topDepartment.total,data.overall)+' of total':'No department-linked records')+insight('Highest-spend ward',topWard,topWard&&topWard.amount,data.totals.consumables,topWard?money(topWard.amount)+' · '+percentage(topWard.amount,data.totals.consumables)+' of consumables':'No ward records')+insight('Most supplied item',topItem,topItem&&topItem.quantity,totalUnits,topItem?Number(topItem.quantity||0).toLocaleString()+' units · '+percentage(topItem.quantity,totalUnits)+' of units':'No item quantities')+insight('Top MOU organization',topOrganization,topOrganization&&topOrganization.amount,data.totals.mou,topOrganization?money(topOrganization.amount)+' · '+percentage(topOrganization.amount,data.totals.mou)+' of MOU':'No MOU bills')+insight('Top staff medical',topMedical,topMedical&&topMedical.amount,data.totals.medical,topMedical?money(topMedical.amount)+' · '+percentage(topMedical.amount,data.totals.medical)+' of staff medical':'No staff medical records')+insight('Top undertaking staff',topUndertaking,topUndertaking&&topUndertaking.amount,data.totals.undertaking,topUndertaking?money(topUndertaking.amount)+' · '+percentage(topUndertaking.amount,data.totals.undertaking)+' of undertaking':'No undertaking records')+'</section>';
  var dept=renderTable('Department totals',data.byDepartment.map(function(r){return Object.assign({},r,{share:percentage(r.total,data.overall)})}),[
   {key:'name',label:'Department'},{key:'transactions',label:'Transactions',number:true},{key:'consumables',label:'Consumables',money:true},{key:'medical',label:'Staff medical',money:true},{key:'undertaking',label:'Undertaking',money:true},{key:'total',label:'Department total',money:true},{key:'share',label:'Spend share'}
  ]);
  var ward=renderTable('Consumables spending by ward',withShare(data.consumablesByWard,data.totals.consumables),[{key:'name',label:'Ward'},{key:'transactions',label:'Entries',number:true},{key:'quantity',label:'Units supplied',number:true},{key:'amount',label:'Amount used',money:true},{key:'share',label:'Spend share'}],null,'All wards · '+money(data.totals.consumables));
  var items=renderTable('Consumables totals by item',data.consumablesByItem.map(function(r){return Object.assign({},r,{share:percentage(r.amount,data.totals.consumables),unitShare:percentage(r.quantity,totalUnits)})}),[{key:'name',label:'Item'},{key:'transactions',label:'Entries',number:true},{key:'quantity',label:'Units across all wards',number:true},{key:'unitShare',label:'Share of units'},{key:'amount',label:'Total amount',money:true},{key:'share',label:'Spend share'}],null,'All items · '+totalUnits.toLocaleString()+' units');
  var wardItems=renderTable('Item totals by ward',data.consumablesByWardItem.map(function(r){return Object.assign({},r,{share:percentage(r.amount,data.totals.consumables)})}),[{key:'ward',label:'Ward'},{key:'item',label:'Item'},{key:'transactions',label:'Entries',number:true},{key:'quantity',label:'Units',number:true},{key:'amount',label:'Amount used',money:true},{key:'share',label:'Spend share'}],null,'All ward-item rows · '+money(data.totals.consumables));
  var org=renderTable('MOU total by organization',withShare(data.mouByOrganization,data.totals.mou),[{key:'name',label:'Organization'},{key:'transactions',label:'Bills',number:true},{key:'patientCount',label:'Unique patients',number:true},{key:'amount',label:'Total billed',money:true},{key:'share',label:'MOU share'}],null,'All organizations · '+money(data.totals.mou));
  var medical=renderTable('Staff medical total by staff member',withShare(data.medicalByStaff,data.totals.medical),[{key:'name',label:'Staff member'},{key:'transactions',label:'Entries',number:true},{key:'staffOnly',label:'Staff-only',number:true},{key:'dependents',label:'Dependent entries',number:true},{key:'amount',label:'Total amount',money:true},{key:'share',label:'Medical share'}],null,'All staff · '+money(data.totals.medical));
  var undertaking=renderTable('Undertaking total by staff member',withShare(data.undertakingByStaff,data.totals.undertaking),[{key:'name',label:'Staff member'},{key:'transactions',label:'Entries',number:true},{key:'staffOnly',label:'Staff-only',number:true},{key:'dependents',label:'Dependent entries',number:true},{key:'amount',label:'Total amount',money:true},{key:'share',label:'Undertaking share'}],null,'All staff · '+money(data.totals.undertaking));
  $('#report-results').innerHTML=statHtml+monthlyChart+'<div class="report-chart-grid">'+moduleChart+pieChart+histogram+'</div>'+insights+'<p class="report-note">Department totals use the department assigned to the ward or staff register. MOU totals are grouped by organization because MOU records have no department link. The selected month, quarter, half-year or full-year period applies consistently to every total and table.</p>'+dept+'<div class="report-grid">'+ward+items+'</div>'+wardItems+'<div class="report-grid">'+org+medical+'</div>'+undertaking+'<section id="written-report" class="card written-report" hidden><div class="written-report-head"><div><span class="eyebrow">GENERATED SUMMARY</span><h2>Written financial analysis</h2></div><button type="button" class="btn ghost" id="download-report">Download .txt</button></div><div id="written-report-content"></div></section>';
 }
 function buildWrittenReport(data){
  function quantityLabel(value,singular,plural){return Number(value)===1?'1 '+singular:Number(value||0).toLocaleString()+' '+plural}
  var period='the full financial year '+data.year;
  if(data.quarter)period='Q'+data.quarter+' '+data.year;
  else if(data.half)period=(data.half===1?'the first':'the second')+' half of '+data.year;
  else if(data.month)period=MONTHS[data.month-1]+' '+data.year;
  var modules=[['Consumables',data.totals.consumables],['MOU',data.totals.mou],['Staff medical',data.totals.medical],['Undertaking',data.totals.undertaking]];
  var largest=modules.slice().sort(function(a,b){return Number(b[1])-Number(a[1])})[0];
  var monthlyPeak=data.monthly.slice().sort(function(a,b){return b.total-a.total})[0];
  var topDepartment=data.byDepartment[0],topWard=data.consumablesByWard[0],topItem=data.consumablesByItem.slice().sort(function(a,b){return Number(b.quantity||0)-Number(a.quantity||0)})[0],topOrg=data.mouByOrganization[0],topStaff=data.medicalByStaff[0],topUndertaking=data.undertakingByStaff[0];
  var transactions=Object.keys(data.counts).reduce(function(sum,k){return sum+Number(data.counts[k]||0)},0);
  var totalUnits=data.consumablesByItem.reduce(function(sum,r){return sum+Number(r.quantity||0)},0);
  var paragraphs=[
   'Financial report for '+period+'. The registers contain '+transactions.toLocaleString()+' active transactions with total recorded expenditure of '+money(data.overall)+'.',
   data.overall?'By module, '+modules.map(function(x){return x[0]+' accounts for '+money(x[1])+' ('+percentage(x[1],data.overall)+')'}).join('; ')+'. The largest expenditure category is '+largest[0]+' at '+percentage(largest[1],data.overall)+' of the overall total.':'No expenditure was recorded in the selected report period, so percentage shares are zero.',
   monthlyPeak&&monthlyPeak.total?'Within the selected report data, the highest-spend month is '+MONTHS[monthlyPeak.month-1]+' at '+money(monthlyPeak.total)+'. This is not a comparison with a prior year.':'No monthly expenditure was recorded in this report period.',
   topDepartment?'Department analysis: '+topDepartment.name+' has the largest linked department total at '+money(topDepartment.total)+' ('+percentage(topDepartment.total,data.overall)+'). Department totals include linked consumables, medical and undertaking transactions; MOU is summarized separately.':'No department-linked transactions were recorded in this period.',
   topWard?'Consumables analysis: '+topWard.name+' was the highest-spend ward at '+money(topWard.amount)+' across '+quantityLabel(topWard.transactions,'entry','entries')+'. Across all wards, the most supplied item was '+(topItem?topItem.name+' with '+Number(topItem.quantity||0).toLocaleString()+' units ('+percentage(topItem.quantity,totalUnits)+' of units)':'not available')+'.':'No consumables were recorded in this period.',
   topOrg?'MOU analysis: '+topOrg.name+' leads with '+quantityLabel(topOrg.transactions,'bill','bills')+' totaling '+money(topOrg.amount)+' ('+percentage(topOrg.amount,data.totals.mou)+' of all MOU spend) and '+quantityLabel(topOrg.patientCount,'distinct patient name','distinct patient names')+'. All organizations together account for '+money(data.totals.mou)+'.':'No MOU bills were recorded in this period.',
   topStaff?'Staff medical analysis: '+topStaff.name+' has the largest staff medical total at '+money(topStaff.amount)+' ('+percentage(topStaff.amount,data.totals.medical)+'). All staff medical entries together total '+money(data.totals.medical)+'.':'No staff medical transactions were recorded in this period.',
   topUndertaking?'Undertaking analysis: '+topUndertaking.name+' has the largest undertaking total at '+money(topUndertaking.amount)+' ('+percentage(topUndertaking.amount,data.totals.undertaking)+'). All undertaking entries together total '+money(data.totals.undertaking)+'.':'No undertaking transactions were recorded in this period.',
   'Percentages are shares of the overall expenditure unless a table labels a module-specific share. Dependent and patient figures count names/entries as described; they are not clinical outcome measures.'
  ];
  return paragraphs.join('\n\n');
 }
 $('#generate-report-text').onclick=function(){
  if(!latestReport){toast('Wait for the report data to load before generating the written analysis.',true);return}
  writtenText=buildWrittenReport(latestReport);
  $('#written-report-content').innerHTML=writtenText.split('\n\n').map(function(p){return'<p>'+esc(p)+'</p>'}).join('');
  $('#written-report').hidden=false;
  $('#download-report').onclick=function(){
   var blob=new Blob([writtenText],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download='MCH-PMS-report-'+latestReport.year+'.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},1000);
  };
 };
 function run(){
  var p=Object.fromEntries(new FormData(form));p.year=Number(p.year);
  api('reports',p).then(function(d){if(cur==='reports')render(d)}).catch(fail);
 }
 window._mchRefresh=run;
 ['month','quarter','half'].forEach(function(n){form.elements[n].addEventListener('change',function(){
  if(!this.value)return;
  ['month','quarter','half'].forEach(function(k){if(k!==n)form.elements[k].value=''});
 })});
 form.onsubmit=function(e){e.preventDefault();run()};
 form.onreset=function(){setTimeout(function(){form.elements.year.value=year;run()},0)};
 $('#print-report').onclick=function(){window.print()};
 run();
}

// ---------- profile ----------
function profileView(){
 $('#view').innerHTML='<div class="module-heading"><div><span class="eyebrow">ACCOUNT SETTINGS</span><h1>My profile</h1><p>Manage your personal information, profile picture and password.</p></div></div><div class="profile-layout"><section class="card profile-card"><div class="profile-card-heading"><span class="eyebrow">PERSONAL DETAILS</span><h2>Profile information</h2><p>These details are shown in your workspace account menu.</p></div><form id="profile-form" class="profile-form"><div class="profile-photo-row"><span class="profile-preview" id="profile-preview">'+avatarContent(me)+'</span><div><b>Profile photo</b><p>JPEG, PNG or WebP. Images are resized before saving.</p><div class="profile-photo-actions"><label class="btn sm ghost photo-pick">Choose photo<input id="profile-file" type="file" accept="image/jpeg,image/png,image/webp"></label><button type="button" class="btn sm ghost" id="remove-photo">Remove</button></div></div></div><label>Full name<input name="fullName" required minlength="3" maxlength="100" value="'+esc(me.fullName)+'"></label><label>Email address<input name="email" type="email" required maxlength="254" value="'+esc(me.email)+'"></label><label>Username<input name="username" required minlength="3" maxlength="30" pattern="[A-Za-z0-9._\\x2D]{3,30}" value="'+esc(me.username)+'"></label><div class="profile-submit"><button class="btn" id="profile-save">Save profile</button></div></form></section><section class="card profile-card password-card"><div class="profile-card-heading"><span class="eyebrow">SECURITY</span><h2>Change password</h2><p>Use a strong password that you do not use elsewhere.</p></div><form id="password-form" class="profile-form"><label>Current password<input name="oldPassword" type="password" autocomplete="current-password" required></label><label>New password<input name="newPassword" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><label>Confirm new password<input name="confirmPassword" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><div class="profile-submit"><button class="btn" id="password-save">Update password</button></div></form></section></div>';
 var photo=me.profilePhoto||'',file=$('#profile-file'),preview=$('#profile-preview');
 function setPhoto(value){photo=value;preview.innerHTML=value?'<img src="'+esc(value)+'" alt="Profile photo preview">':esc((me.fullName||'U').charAt(0).toUpperCase())}
 function resizePhoto(blob){
  return new Promise(function(resolve,reject){
   var url=URL.createObjectURL(blob),img=new Image();
   img.onload=function(){
    URL.revokeObjectURL(url);
    if(img.width*img.height>40000000){reject(new Error('Choose a smaller image file.'));return}
    var canvas=document.createElement('canvas'),scale=Math.min(1,256/Math.max(img.width,img.height));
    canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
    var ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);
    for(var q=.84;q>=.48;q-=.08){var data=canvas.toDataURL('image/jpeg',q);if(data.length<=39000){resolve(data);return}}
    reject(new Error('This image could not be resized small enough. Choose another image.'));
   };
   img.onerror=function(){URL.revokeObjectURL(url);reject(new Error('The selected image could not be read.'))};
   img.src=url;
  });
 }
 file.onchange=function(){
  var f=file.files&&file.files[0];if(!f)return;
  if(!/^image\/(jpeg|png|webp)$/.test(f.type)){toast('Choose a JPEG, PNG or WebP image.',true);file.value='';return}
  if(f.size>10000000){toast('Choose an image smaller than 10 MB.',true);file.value='';return}
  resizePhoto(f).then(setPhoto).catch(function(e){toast(e.message,true)}).then(function(){file.value=''});
 };
 $('#remove-photo').onclick=function(){setPhoto('')};
 $('#profile-form').onsubmit=function(e){
  e.preventDefault();var b=$('#profile-save'),p=Object.fromEntries(new FormData(e.target));p.profilePhoto=photo;b.disabled=true;b.textContent='Saving…';
  api('updateProfile',p).then(function(u){me=u;cache.dash=null;toast('Profile updated successfully.');shell()}).catch(fail).then(function(){if(b.isConnected){b.disabled=false;b.textContent='Save profile'}});
 };
 $('#password-form').onsubmit=function(e){
  e.preventDefault();var f=e.target,p=Object.fromEntries(new FormData(f)),b=$('#password-save');
  if(p.newPassword!==p.confirmPassword){toast('The new passwords do not match.',true);return}
  delete p.confirmPassword;b.disabled=true;b.textContent='Updating…';
  api('changePassword',p).then(function(){f.reset();toast('Password changed successfully.')}).catch(fail).then(function(){if(b.isConnected){b.disabled=false;b.textContent='Update password'}});
 };
 api('me').then(function(u){if(cur!=='profile')return;me=u;setPhoto(u.profilePhoto||'')}).catch(fail);
}

// ---------- users (Super Admin) ----------
function usersView(){
 function openAccountDialog(users,target,action,activeSuperCount){
  var self=target.id===me.id,transferOnly=action==='transfer',needsTransfer=!transferOnly&&target.role==='Super Admin'&&target.status==='Active'&&activeSuperCount<=1;
  var candidates=users.filter(function(x){return x.id!==target.id&&['Admin','Pharmacist'].indexOf(x.role)>=0&&x.status==='Active'});
  if((needsTransfer||transferOnly)&&!candidates.length){toast('An active Admin or Pharmacist is required before ownership can be transferred.',true);return}
  var root=$('#user-action-root'),title=transferOnly?'Transfer ownership':'Delete account';
  root.innerHTML='<div class="record-overlay" id="user-action-overlay"><section class="record-modal user-action-modal" role="dialog" aria-modal="true" aria-labelledby="user-action-title"><button type="button" class="modal-close" id="user-action-close" aria-label="Close dialog">×</button><div class="record-modal-heading"><span class="eyebrow">SUPER ADMIN CONTROL</span><h2 id="user-action-title">'+title+'</h2><p>'+(transferOnly?'Select an active Admin or Pharmacist. They will become the new Super Admin.':self?'Confirm your password to delete your account. This action signs you out.'+(activeSuperCount>1?' Another active Super Admin will retain ownership.':''):'Delete '+esc(target.fullName)+'? Their account will be disabled and retained in the audit trail.')+'</p></div><form id="user-action-form" class="profile-form">'
   +(self||transferOnly?'<label>Current password<input name="password" type="password" autocomplete="current-password" required></label>':'')
   +(needsTransfer||transferOnly?'<label>Transfer ownership to<select name="successorId" required><option value="">Select an active Admin</option>'+candidates.map(function(x){return'<option value="'+esc(x.id)+'">'+esc(x.fullName)+' · '+esc(x.username)+'</option>'}).join('')+'</select></label>':'')
   +(needsTransfer?'<p class="report-note">You are the last active Super Admin. Ownership must be transferred before this account can be deleted.</p>':'')
   +'<div class="form-actions"><button class="btn'+(transferOnly?'':' bad')+'" id="user-action-submit">'+(transferOnly?'Transfer ownership':'Delete account')+'</button><button type="button" class="btn ghost" id="user-action-cancel">Cancel</button></div></form></section></div>';
  function close(){root.innerHTML='';document.onkeydown=null}
  $('#user-action-close').onclick=close;$('#user-action-cancel').onclick=close;
  $('#user-action-overlay').onclick=function(e){if(e.target.id==='user-action-overlay')close()};
  document.onkeydown=function(e){if(e.key==='Escape')close()};
  $('#user-action-form').onsubmit=function(e){
   e.preventDefault();var b=$('#user-action-submit'),params=Object.fromEntries(new FormData(e.target));params.id=target.id;b.disabled=true;b.textContent='Please wait…';
   api(transferOnly?'transferOwnership':'deleteUser',params).then(function(result){
    close();
    if(transferOnly){toast('Ownership transferred successfully.');return api('me').then(function(user){me=user;cache.users=null;cur='dashboard';shell()})}
    toast(self?'Your account was deleted.':'User account deleted successfully.');
    if(result&&result.selfDeleted){signOut(true);toast('Your account was deleted successfully.');return}
    cache.users=null;return load();
   }).catch(fail).then(function(){if(b.isConnected){b.disabled=false;b.textContent=transferOnly?'Transfer ownership':'Delete account'}});
  };
 }
 var draw=function(u){
  var activeSuperCount=u.filter(function(x){return x.role==='Super Admin'&&x.status==='Active'}).length;
  var pendingCount=u.filter(function(x){return x.status==='Pending'}).length;
  $('#view').innerHTML='<div class="module-heading"><div><span class="eyebrow">SECURITY & ACCESS</span><h1>Admin control</h1><p>Approve registrations, manage user access, and safely transfer ownership.</p></div></div><div class="admin-summary"><div><b>'+pendingCount+'</b><span>Pending approval'+(pendingCount===1?'':'s')+'</span></div><div><b>'+activeSuperCount+'</b><span>Active Super Admin'+(activeSuperCount===1?'':'s')+'</span></div><button class="btn ghost" id="transfer-owner">Transfer ownership</button></div><div class="card admin-users-card"><div class="table-caption"><div><h2>User accounts</h2><p>Registration approvals are also emailed to active Super Admins.</p></div></div><div class="tw"><table><thead><tr><th>Name</th><th>Email</th><th>Username</th><th>Role</th><th>Status</th><th>Last login</th><th>Actions</th></tr></thead><tbody>'
   +u.map(function(x){
    var statusActions=x.status==='Pending'?['approve','reject']:x.status==='Active'&&['Admin','Pharmacist'].indexOf(x.role)>=0?['suspend','deactivate'].concat(x.role==='Admin'?['promote']:[]):x.status==='Active'&&x.role==='Super Admin'&&x.id!==me.id?['demote']:x.status==='Deleted'?[]:x.status==='Active'?[]:['reactivate'];
    var actions=statusActions.map(function(op){return'<button class="btn sm ghost" data-action="status" data-u="'+esc(x.id)+'" data-o="'+op+'">'+op[0].toUpperCase()+op.slice(1)+'</button>'}).join(' ');
    if(x.status==='Active'&&['Admin','Pharmacist'].indexOf(x.role)>=0)actions+='<select aria-label="Role for '+esc(x.fullName)+'" data-role-id="'+esc(x.id)+'"><option'+(x.role==='Pharmacist'?' selected':'')+'>Pharmacist</option><option'+(x.role==='Admin'?' selected':'')+'>Admin</option></select>';
    if(x.status!=='Deleted')actions+=(x.id===me.id?'<button class="btn sm bad" data-action="delete" data-u="'+esc(x.id)+'">Delete my account</button>':'<button class="btn sm bad" data-action="delete" data-u="'+esc(x.id)+'">Delete</button>');
    return'<tr><td>'+esc(x.fullName)+(x.id===me.id?' <small>(you)</small>':'')+'</td><td>'+esc(x.email)+'</td><td>'+esc(x.username)+'</td><td>'+esc(x.role)+'</td><td><span class="status-pill status-'+esc(String(x.status).toLowerCase())+'">'+esc(x.status)+'</span></td><td>'+esc((x.lastLogin||'').replace('T',' '))+'</td><td class="row-actions">'+actions+'</td></tr>';
   }).join('')+'</tbody></table></div></div><div id="user-action-root"></div>';
  $('#transfer-owner').onclick=function(){openAccountDialog(u,u.filter(function(x){return x.id===me.id})[0]||me,'transfer',activeSuperCount)};
  $('#view').onclick=function(e){
   var b=e.target.closest('button[data-action]');if(!b)return;
   var target=u.filter(function(x){return x.id===b.dataset.u})[0];if(!target)return;
   if(b.dataset.action==='delete'){openAccountDialog(u,target,'delete',activeSuperCount);return}
   var labels={approve:'approved',reject:'rejected',suspend:'suspended',deactivate:'deactivated',reactivate:'reactivated',promote:'promoted',demote:'demoted'};
   api('userAction',{id:target.id,op:b.dataset.o}).then(function(){toast('User account '+labels[b.dataset.o]+' successfully.');cache.users=null;return load()}).catch(fail);
  };
  $('#view').onchange=function(e){
   var select=e.target.closest('select[data-role-id]');if(!select)return;
   select.disabled=true;api('setUserRole',{id:select.dataset.roleId,role:select.value}).then(function(){toast('User role updated.');cache.users=null;return load()}).catch(function(error){fail(error);select.disabled=false});
  };
 };
 function load(){return api('users').then(function(u){cache.users=u;if(cur==='users')draw(u)}).catch(fail)}
 if(cache.users)draw(cache.users);else $('#view').innerHTML='<div class="card mute">Loading users…</div>';load()}

// ---------- start ----------
landingView();
if(navigator.onLine===false)showConnectionDialog();
api('bootstrap').then(function(c){cfg=c;var previousYear=year,preferredYear=hasSavedYear&&c.years.indexOf(Number(year))>=0?Number(year):c.defaultYear;setYear(preferredYear);if(me&&previousYear!==year)go(cur)})
 .catch(fail);
