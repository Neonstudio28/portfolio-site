(() => {
  if (new URLSearchParams(location.search).get('embedded') === '1') {
    document.documentElement.classList.add('embedded-os');
  }
  const P = window.PORTFOLIO || {};
  const desktop = document.getElementById('desktop');
  const safari = document.getElementById('showcase-window');
  const dragHandle = document.getElementById('drag-handle');
  const menuPopover = document.getElementById('menu-popover');
  const statusPopover = document.getElementById('status-popover');
  const contextMenu = document.getElementById('context-menu');
  const aboutDialog = document.getElementById('about-dialog');
  const launchpad = document.getElementById('launchpad');
  const spotlight = document.getElementById('spotlight');
  const dock = document.getElementById('dock');
  const toastEl = document.getElementById('app-toast');
  const sectionNames = ['home','about','experience','projects','contact'];
  let currentSection = 'home';
  let sectionHistory = ['home'];
  let historyIndex = 0;
  let previousRect = null;
  let dragState = null;
  let zCounter = 1900;
  let toastTimer = null;
  const clickSound = new Audio('./public/sounds/touchpad-click.ogg');
  let soundEnabled = localStorage.getItem('harshit-ui-sounds') !== 'off';
  clickSound.preload = 'auto';
  clickSound.volume = .42;
  // Startup resets (trail, tic-tac-toe, chess) call playSound; stay silent until setup has run.
  let booting = true;
  setTimeout(()=>{ booting = false; });
  function playSound(name, volume){
    if(!soundEnabled || booting) return;
    const a=clickSound.cloneNode();
    a.volume=typeof volume==='number'?volume:clickSound.volume;
    a.play().catch(()=>{});
  }

  // Primary icon source: zayronxio/Os-Catalina-icons (GPL-3.0), an OS Catalina SVG icon theme.
  // We deliberately use a unique icon path for every Launchpad app — no shared mountain/image placeholder.
  const CATALINA = './public/assets/catalina-icons/128x128/';
  const catApp = name => CATALINA + 'apps/' + name;
  const catPlace = name => CATALINA + 'places/' + name;
  const customIcon = name => './public/assets/custom-icons/' + name;
  const CATALINA_ICONS = {
    browser: catApp('browser.svg'),
    document: catApp('accessories-document-viewer.svg'),
    fileManager: catApp('Filemanager.svg'),
    folder: catPlace('folder.svg'),
    trash: catPlace('user-trash.svg')
  };
  const ICONS = {
    finder: CATALINA_ICONS.fileManager,
    launchpad: customIcon('launchpad.svg'),
    safari: CATALINA_ICONS.browser,
    mail: catApp('internet-mail.svg'),
    contacts: catApp('contacts.svg'),
    calendar: catApp('calendar.svg'),
    worldclock: catApp('org.gnome.clocks.svg'),
    reminders: customIcon('reminders.svg'),
    notes: catApp('Gnome-notes.svg'),
    maps: catApp('maps.svg'),
    messages: customIcon('messages.svg'),
    facetime: customIcon('facetime.svg'),
    photos: customIcon('photos.svg'),
    preview: catApp('accessories-document-viewer.svg'),
    music: catApp('deepin-music.svg'),
    podcasts: catApp('accessories-podcast.svg'),
    tv: catApp('video-player.svg'),
    books: catApp('gnome-books.svg'),
    news: catApp('gnome-news.svg'),
    stocks: customIcon('stocks.svg'),
    home: catPlace('user-home.svg'),
    voicememos: catApp('audio-recorder.svg'),
    quicktime: catApp('quicktime.svg'),
    photobooth: catApp('camera-photo.svg'),
    textedit: catApp('accessories-text-editor.svg'),
    imagecapture: catApp('scanner.svg'),
    dictionary: catApp('Dictionary.app.svg'),
    fontbook: catApp('applications-font.svg'),
    timemachine: catApp('luckybackup.svg'),
    appstore: catApp('Appstore.svg'),
    settings: catApp('preferences-system.svg'),
    terminal: catApp('terminal.svg'),
    calculator: catApp('calculator.svg'),
    siri: customIcon('siri.svg'),
    missioncontrol: catApp('workspace-overview.svg'),
    wordle: customIcon('wordle.svg'),
    trail: customIcon('trail.svg'),
    tictactoe: customIcon('tictactoe.svg'),
    chess: catApp('chess.svg'),
    trash: CATALINA_ICONS.trash
  };
  const FALLBACK_ICONS = {
    finder: CATALINA_ICONS.fileManager, launchpad: catApp('appgrid.svg'), safari: CATALINA_ICONS.browser,
    mail: catApp('Gmail-mail.google.com.svg'), contacts: catApp('addressbook.svg'), calendar: catApp('calendar.svg'),
    reminders: customIcon('reminders.svg'), notes: catApp('accessories-notes.svg'), maps: catApp('gnome-maps.svg'), worldclock: catApp('preferences-system-time.svg'),
    messages: catApp('fluffychat.svg'), facetime: catApp('camera.svg'), photos: catApp('gnome-photos.svg'),
    preview: catApp('document-viewer.svg'), music: catApp('audio-player.svg'), podcasts: catApp('podcast.svg'),
    tv: catApp('multimedia-video-player.svg'), books: catApp('accessories-ebook-reader.svg'), news: catApp('internet-news-reader.svg'),
    stocks: customIcon('stocks.svg'), home: catPlace('folder-home.svg'), voicememos: catApp('com.deepin.VoiceRecorder.svg'),
    quicktime: catApp('multimedia-vlc.svg'), photobooth: catApp('accessories-camera.svg'), textedit: catApp('text-editor.svg'),
    imagecapture: catApp('skanlite.svg'), dictionary: catApp('accessories-dictionary.svg'), fontbook: catApp('font-viewer.svg'),
    timemachine: catApp('mintbackup.svg'), appstore: catApp('software-center.svg'), settings: catApp('preferences-system-hotcorners.svg'),
    terminal: catApp('gnome-terminal.svg'), calculator: catApp('accessories-calculator.svg'), siri: catApp('qtassistant.svg'),
    missioncontrol: catApp('gnome-workspaces.svg'), trash: CATALINA_ICONS.trash
  };

  const APPS = [
    ['finder','Finder'],['launchpad','Launchpad'],['safari','Safari'],['mail','Mail'],['contacts','Contacts'],['calendar','Calendar'],['worldclock','World Clock'],['reminders','Reminders'],['notes','Notes'],['maps','Maps'],['messages','Messages'],['facetime','FaceTime'],['photos','Photos'],['preview','Preview'],['music','Music'],['podcasts','Podcasts'],['tv','TV'],['books','Books'],['news','News'],['stocks','Stocks'],['home','Home'],['voicememos','Voice Memos'],['quicktime','QuickTime Player'],['photobooth','Photo Booth'],['textedit','TextEdit'],['imagecapture','Image Capture'],['dictionary','Dictionary'],['fontbook','Font Book'],['timemachine','Time Machine'],['appstore','App Store'],['settings','System Preferences'],['terminal','Terminal'],['calculator','Calculator'],['siri','Siri'],['missioncontrol','Mission Control'],['wordle','Catalina Wordle'],['trail','Catalina Trail'],['tictactoe','Tic-Tac-Toe'],['chess','Catalina Chess']
  ];
  const DOCK_LAYOUT = [['finder','Finder'],['launchpad','Launchpad'],['safari','Safari'],['worldclock','World Clock'],['notes','Notes'],['terminal','Terminal'],['settings','System Preferences'],['sep'],['trash','Trash']];

  const escapeHTML = value => String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  function toast(message, ms=1700){ clearTimeout(toastTimer); toastEl.textContent = message; toastEl.classList.remove('hidden'); toastTimer=setTimeout(()=>toastEl.classList.add('hidden'),ms); }
  function openExternal(url, label='link'){
    if (!url || url === '#') { toast(`Add your ${label} URL in content.js`); return; }
    window.open(url,'_blank','noopener,noreferrer');
  }
  document.addEventListener('pointerdown',e=>{const hit=e.target.closest('button,a,.nav-link,.project-row,.contact-list button,.file-tile');if(!hit||hit.closest('.dock,.desktop-shortcut,.menu-popover,.context-menu')||hit.closest('.toolbar-button,.menu-trigger,[data-status],.launchpad-app')||hit.classList.contains('traffic'))return;playSound('click',.25);},{capture:true});

  // Content
  document.getElementById('showcase-year').textContent = P.year || "'26";
  document.getElementById('about-subtitle').textContent = `${P.title || 'Student Developer & Builder'} — ${P.location || 'Pune, India'}`;
  const aboutCopy = document.getElementById('about-copy');
  (P.about || []).forEach(t => { const p=document.createElement('p'); p.textContent=t; aboutCopy.appendChild(p); });
  const skillsList=document.getElementById('skills-list');
  (P.skills||[]).forEach(item=>{
    const row=document.createElement('div'); row.className='skill-row';
    row.innerHTML=`<strong>${escapeHTML(item.group)}</strong><p>${escapeHTML(item.body)}</p>`;
    skillsList.appendChild(row);
  });
  const experienceList=document.getElementById('experience-list');
  (P.experience||[]).forEach(item=>{
    const row=document.createElement('div'); row.className='experience-item';
    row.innerHTML=`<div class="experience-meta">${escapeHTML(item.period)}</div><div><strong>${escapeHTML(item.role)}</strong><div class="experience-org">${escapeHTML(item.org)}</div><p>${escapeHTML(item.body)}</p></div>`;
    experienceList.appendChild(row);
  });
  const projectList=document.getElementById('project-list');
  (P.projects||[]).forEach(project=>{
    const row=document.createElement('div'); row.className='project-row';
    const actions=[project.live&&project.live!=='#'?'<button data-link="live">Live</button>':'',project.github&&project.github!=='#'?'<button data-link="github">GitHub</button>':''].join('');
    row.innerHTML=`<div><h3>${escapeHTML(project.name)}</h3><div class="project-meta">${escapeHTML(project.meta)}</div></div><p>${escapeHTML(project.description)}</p><div class="project-actions">${actions}</div><div class="project-details">${project.stack?`<div class="project-stack"><strong>Stack</strong><span>${escapeHTML(project.stack)}</span></div>`:''}${project.image?`<img src="${escapeHTML(project.image)}" alt="${escapeHTML(project.name)} screenshot"/>`:''}</div>`;
    row.addEventListener('click',e=>{ if(e.target.closest('[data-link]')) return; row.classList.toggle('expanded'); });
    row.querySelector('[data-link="live"]')?.addEventListener('click',e=>{e.stopPropagation();openExternal(project.live,'live project');});
    row.querySelector('[data-link="github"]')?.addEventListener('click',e=>{e.stopPropagation();openExternal(project.github,'GitHub');});
    projectList.appendChild(row);
  });
  document.querySelectorAll('.resume-link,#resume-top').forEach(a=>{ if(P.resume) a.href=P.resume; });

  const contacts={
    github:[P.github,'GitHub'],linkedin:[P.linkedin,'LinkedIn'],x:[P.x,'X / Twitter'],email:[P.email?`mailto:${P.email}`:'#','email']
  };
  for (const [key,[url,label]] of Object.entries(contacts)) {
    const btn=document.getElementById(`contact-${key}`), lab=document.getElementById(`${key}-label`);
    if (lab) lab.textContent = url && url !== '#' ? url.replace(/^mailto:/,'').replace(/^https?:\/\//,'') : `Add ${label} in content.js`;
    if(btn) btn.addEventListener('click',()=>{ if(key==='email'){ if(P.email) location.href=`mailto:${P.email}`; else toast('Add your email in content.js'); } else openExternal(url,label); });
  }
  document.getElementById('favorite-github').addEventListener('click',()=>openExternal(P.github,'GitHub'));

  // Single Showcase navigation like Henry's structure, plus Safari history.
  const addressText=document.querySelector('.address-text');
  const backBtn=document.getElementById('nav-back'), forwardBtn=document.getElementById('nav-forward');
  function updateHistoryButtons(){ backBtn.classList.toggle('muted',historyIndex<=0); forwardBtn.classList.toggle('muted',historyIndex>=sectionHistory.length-1); }
  function showSection(name,{push=true}={}){
    if(!sectionNames.includes(name)) name='home';
    currentSection=name;
    document.querySelectorAll('.section-page').forEach(p=>p.classList.toggle('active',p.dataset.page===name));
    document.querySelectorAll('.nav-link').forEach(l=>l.classList.toggle('active',l.dataset.section===name));
    document.getElementById('showcase-content').scrollTop=0;
    addressText.textContent=name==='home'?'harshitverma.dev':`harshitverma.dev/${name}`;
    if(push){ sectionHistory=sectionHistory.slice(0,historyIndex+1); if(sectionHistory[historyIndex]!==name){sectionHistory.push(name);historyIndex++;} }
    updateHistoryButtons();
  }
  document.querySelectorAll('[data-section]').forEach(el=>el.addEventListener('click',e=>{e.preventDefault();showSection(el.dataset.section);}));
  backBtn.addEventListener('click',()=>{if(historyIndex>0){historyIndex--;showSection(sectionHistory[historyIndex],{push:false});}});
  forwardBtn.addEventListener('click',()=>{if(historyIndex<sectionHistory.length-1){historyIndex++;showSection(sectionHistory[historyIndex],{push:false});}});
  document.getElementById('reload').addEventListener('click',()=>{ playSound('open',.18); const content=document.getElementById('showcase-content'); content.style.opacity='.3'; setTimeout(()=>content.style.opacity='1',170); });
  document.getElementById('sidebar-toggle').addEventListener('click',()=>{ playSound('click',.22); document.getElementById('browser-page').classList.toggle('sidebar-hidden'); });
  document.getElementById('share-button').addEventListener('click',()=>{ playSound('click',.2); navigator.clipboard?.writeText(location.href).then(()=>toast('Page address copied')).catch(()=>toast('Share: harshitverma.dev')); });
  document.getElementById('new-tab-button').addEventListener('click',()=>{ playSound('open',.2); toast('New tabs are disabled in portfolio mode.'); });
  document.getElementById('tabs-button').addEventListener('click',()=>{ playSound('menu',.2); toast('1 Tab — Harshit Verma — Showcase'); });
  document.getElementById('download-button')?.addEventListener('click',()=>{ playSound('menu',.18); toast('Downloads — No active downloads'); });

  // Safari window controls / dragging
  document.getElementById('close-window').addEventListener('click',()=>{playSound('close',.42);safari.classList.add('closed');});
  document.getElementById('minimize-window').addEventListener('click',()=>{playSound('minimize',.4);safari.classList.add('minimized');});
  document.getElementById('maximize-window').addEventListener('click',()=>{playSound('click',.28);
    if(safari.classList.contains('maximized')){safari.classList.remove('maximized'); if(previousRect) Object.assign(safari.style,previousRect); previousRect=null;}
    else{previousRect={left:safari.style.left,top:safari.style.top,width:safari.style.width,height:safari.style.height,transform:safari.style.transform}; safari.classList.add('maximized');}
  });
  function enableDrag(el,handle){
    let state=null;
    handle.addEventListener('mousedown',e=>{
      if(e.target.closest('button,input,a'))return;
      if(el.classList.contains('maximized'))return;
      const r=el.getBoundingClientRect(); el.style.left=`${r.left}px`;el.style.top=`${r.top}px`;el.style.transform='none'; state={dx:e.clientX-r.left,dy:e.clientY-r.top}; bringToFront(el);
    });
    addEventListener('mousemove',e=>{if(!state)return;const maxX=innerWidth-el.offsetWidth-7,maxY=innerHeight-el.offsetHeight-7;el.style.left=`${Math.max(5,Math.min(maxX,e.clientX-state.dx))}px`;el.style.top=`${Math.max(25,Math.min(maxY,e.clientY-state.dy))}px`;});
    addEventListener('mouseup',()=>state=null);
  }
  enableDrag(safari,dragHandle);
  function bringToFront(el){zCounter++; el.style.zIndex=zCounter;}
  safari.addEventListener('mousedown',()=>bringToFront(safari));
  bringToFront(safari);
  document.querySelectorAll('.utility-window').forEach(w=>{
    enableDrag(w,w.querySelector('.app-drag-handle'));
    w.addEventListener('mousedown',()=>bringToFront(w));
    w.querySelectorAll('.utility-close').forEach(b=>b.addEventListener('click',()=>{playSound('close',.36);w.classList.add('hidden');}));
    w.querySelector('.traffic.yellow')?.addEventListener('click',()=>{playSound('minimize',.3);w.classList.add('hidden');});
    w.querySelector('.traffic.green')?.addEventListener('click',()=>{playSound('click',.22);w.classList.toggle('maximized');});
  });

  safari.addEventListener('mousedown',()=>setActiveApp('Safari'));
  document.querySelectorAll('.utility-window').forEach(w=>w.addEventListener('mousedown',()=>{const app=w.dataset.appWindow;setActiveApp(app==='demo'?document.getElementById('demo-app-title').textContent:appRecord(app)[1]);}));
  window.addEventListener('click',()=>setTimeout(updateDockRunning,0),true);

  // Dock + Launchpad
  function appRecord(id){return APPS.find(([k])=>k===id)||[id,id[0].toUpperCase()+id.slice(1)];}
  function makeDockItem(id,label){
    const btn=document.createElement('button');btn.className='dock-item';btn.dataset.dock=id;btn.setAttribute('aria-label',label);
    if(id==='downloads') btn.innerHTML=`<img src="${catPlace('folder-download.svg')}" alt=""/><span class="dock-label">Downloads</span>`;
    else btn.innerHTML=`<img src="${ICONS[id]||ICONS.finder}" alt=""/><span class="dock-label">${label}</span><span class="running-dot"${id==='safari'?'':' hidden'}></span>`;
    btn.querySelector('img')?.addEventListener('error',e=>{const img=e.currentTarget;if(!img.dataset.fallback&&FALLBACK_ICONS[id]){img.dataset.fallback='1';img.src=FALLBACK_ICONS[id];return;}img.style.display='none';btn.classList.add('icon-missing');btn.dataset.initial=(label||id).slice(0,1).toUpperCase();});
    btn.addEventListener('click',()=>{ bounce(btn); openApp(id); });
    btn.addEventListener('contextmenu',e=>{e.preventDefault();playSound('menu',.26);showDockContext(e,id,label);});
    return btn;
  }
  for(const item of DOCK_LAYOUT){ if(Array.isArray(item)&&item[0]==='sep'){const sep=document.createElement('div');sep.className='dock-separator';dock.appendChild(sep);continue;} const id=item[0],label=item[1];dock.appendChild(makeDockItem(id,label)); }
  function bounce(btn){btn.classList.remove('bounce');void btn.offsetWidth;btn.classList.add('bounce');setTimeout(()=>btn.classList.remove('bounce'),650);}
  let dockMagnification=true;
  dock.addEventListener('mousemove',e=>{
    const items=[...dock.querySelectorAll('.dock-item')];
    items.forEach(item=>{const r=item.getBoundingClientRect();const d=Math.abs(e.clientX-(r.left+r.width/2));const influence=dockMagnification?Math.max(0,1-d/92):0;item.style.setProperty('--dock-scale',(1+influence*.26).toFixed(3));item.style.setProperty('--dock-y',`${(-influence*5).toFixed(1)}px`);});
  });
  dock.addEventListener('mouseleave',()=>dock.querySelectorAll('.dock-item').forEach(i=>{i.style.setProperty('--dock-scale','1');i.style.setProperty('--dock-y','0px');}));

  const launchpadGrid=document.getElementById('launchpad-grid');
  function appIconURL(id){ return ICONS[id] || FALLBACK_ICONS[id] || ''; }
  function installIconFallback(img,id,label){
    img.addEventListener('error',()=>{
      if(!img.dataset.fallback && FALLBACK_ICONS[id] && img.src !== FALLBACK_ICONS[id]){
        img.dataset.fallback='1'; img.src=FALLBACK_ICONS[id]; return;
      }
      // Last resort is app-specific text, never a duplicated placeholder image.
      img.style.display='none';
      const tile=img.parentElement;
      if(tile && !tile.querySelector('.icon-last-resort')){
        const fallback=document.createElement('span'); fallback.className='icon-last-resort';
        fallback.textContent=(label||id).split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();
        tile.prepend(fallback);
      }
    });
  }
  APPS.forEach(([id,label])=>{
    const b=document.createElement('button'); b.className='launchpad-app'; b.dataset.app=id;
    b.innerHTML=`<span class="launchpad-icon-frame"><img src="${appIconURL(id)}" alt="${label} icon"/></span><span>${label}</span>`;
    const img=b.querySelector('img'); if(img) installIconFallback(img,id,label);
    b.addEventListener('click',()=>{launchpad.classList.add('hidden');openApp(id);}); launchpadGrid.appendChild(b);
  });
  document.getElementById('launchpad-search').addEventListener('input',e=>{const q=e.target.value.toLowerCase();launchpadGrid.querySelectorAll('.launchpad-app').forEach(b=>b.style.display=b.textContent.toLowerCase().includes(q)?'flex':'none');});
  document.getElementById('launchpad-close').addEventListener('click',()=>{playSound('close',.3);launchpad.classList.add('hidden');});
  launchpad.addEventListener('mousedown',e=>{if(e.target===launchpad||e.target.classList.contains('launchpad-blur')){playSound('close',.24);launchpad.classList.add('hidden');}});

  const appNameTrigger=document.querySelector('.app-name');
  function setActiveApp(label){if(appNameTrigger)appNameTrigger.textContent=label;}
  function updateDockRunning(){
    const visible=id=>{
      if(id==='safari')return !safari.classList.contains('closed')&&!safari.classList.contains('minimized');
      const win=document.getElementById(`${id}-window`);return Boolean(win&&!win.classList.contains('hidden'));
    };
    dock.querySelectorAll('.dock-item').forEach(item=>{const dot=item.querySelector('.running-dot');if(dot)dot.hidden=!visible(item.dataset.dock);});
  }
  function openWindow(id){const el=document.getElementById(`${id}-window`);if(!el)return false;el.classList.remove('hidden');bringToFront(el);if(['wordle','trail','tictactoe','chess'].includes(id))setTimeout(()=>el.focus({preventScroll:true}),60);return true;}
  const demoCopy={
    music:'A Catalina-era media library placeholder. The interactive portfolio content lives in Safari.',
    podcasts:'A lightweight podcasts shell. In this portfolio edition, the working content is intentionally concentrated in the Showcase.',
    tv:'A lightweight Apple TV surface included to complete the Catalina application set without pretending to stream media.',
    books:'A demo library surface representing Apple Books in the Catalina environment.',
    news:'A demo News surface. Live headlines are intentionally outside the scope of this offline portfolio Mac.',
    stocks:'A demo Stocks surface. Portfolio projects are the real market here.',
    home:'A demo Home surface representing Catalina-era HomeKit controls.',
    voicememos:'A demo Voice Memos surface. No microphone recording is captured in this portfolio environment.',
    quicktime:'A demo QuickTime Player shell. Open the balcony scene or Showcase to see the actual interactive media work.',
    photobooth:'A demo Photo Booth shell. Camera capture is deliberately disabled in this portfolio environment.',
    textedit:'A lightweight text-editing placeholder. The fully working Notes app is available from the Dock.',
    imagecapture:'A demo Image Capture surface representing device import in Catalina.',
    dictionary:'A demo Dictionary shell. Use Spotlight to search applications, documents and portfolio sections.',
    fontbook:'A demo Font Book shell showcasing Catalina system typography.',
    timemachine:'A demo Time Machine surface. No backups are modified by this portfolio environment.',
    reminders:'A demo Reminders surface. Try Notes for a working writing surface.',
    maps:'A demo Maps surface. The Tokyo balcony scene is the real place worth exploring.',
    calculator:'A working Catalina-style calculator.',
    photos:'A polished Photos demo shell. The portfolio Showcase in Safari contains the real project imagery.',
    wordle:'A polished Wordle demo shell. The portfolio Showcase in Safari is the main interactive experience.',
    trail:'A polished Catalina Trail demo shell. The portfolio Showcase in Safari is the main interactive experience.',
    tictactoe:'A polished Tic-Tac-Toe demo shell. The portfolio Showcase in Safari is the main interactive experience.',
    chess:'A polished Chess demo shell. The portfolio Showcase in Safari is the main interactive experience.'
  };
  function openDemoApp(id){
    const [,label]=appRecord(id);
    const win=document.getElementById('demo-app-window');
    document.getElementById('demo-app-title').textContent=label;
    document.getElementById('demo-app-heading').textContent=label;
    document.getElementById('demo-app-description').textContent=demoCopy[id]||`${label} is included as a polished Catalina demo app. Core portfolio actions are kept in Safari, while only essential system utilities remain interactive.`;
    const img=document.getElementById('demo-app-icon');
    img.style.display=''; img.src=ICONS[id]||FALLBACK_ICONS[id]||ICONS.finder; img.alt=`${label} icon`;
    playSound('open',.3); win.classList.remove('hidden'); bringToFront(win);
  }
  function openApp(id){
    closeTransient();
    if(id!=='launchpad'&&id!=='trash')setActiveApp(appRecord(id)[1]);
    setTimeout(updateDockRunning,0);
    if(id==='safari'){playSound('open',.3);safari.classList.remove('closed','minimized');bringToFront(safari);return;}
    if(id==='launchpad'){playSound('menu',.28);launchpad.classList.remove('hidden');document.getElementById('launchpad-search').value='';setTimeout(()=>document.getElementById('launchpad-search').focus(),70);return;}
    if(id==='finder'||id==='notes'||id==='terminal'||id==='calculator'||id==='settings'||id==='worldclock'){playSound('open',.3);openWindow(id); if(id==='terminal')setTimeout(()=>document.getElementById('terminal-input').focus(),70);return;}
    if(id==='siri'){playSound('menu',.18);showStatus('siri');return;}
    if(id==='missioncontrol'){playSound('menu',.28);document.querySelectorAll('.utility-window:not(.hidden),#showcase-window:not(.closed)').forEach((w,i)=>{w.animate([{filter:'brightness(1)'},{filter:'brightness(.83)'},{filter:'brightness(1)'}],{duration:360,delay:i*35});});toast('Mission Control');return;}
    if(id==='mail'||id==='messages'||id==='facetime'||id==='contacts'){safari.classList.remove('closed','minimized');showSection('contact');bringToFront(safari);toast(`${appRecord(id)[1]} opened Contact in Safari.`);return;}
    if(id==='preview'){safari.classList.remove('closed','minimized');showSection('about');bringToFront(safari);setTimeout(()=>document.querySelector('.portfolio-figure')?.scrollIntoView({behavior:'smooth',block:'center'}),120);toast(`${appRecord(id)[1]} opened the portfolio image.`);return;}
    if(id==='appstore'){safari.classList.remove('closed','minimized');showSection('projects');bringToFront(safari);return;}
    if(id==='calendar'){showStatus('clock');return;}
    if(id==='downloads'){playSound('menu',.18);toast('Downloads — 0 items');return;}
    if(id==='trash'){playSound('trash',.32);toast('Trash is empty.');return;}
    openDemoApp(id);
  }

  function showDockContext(e,id,label){
    contextMenu.innerHTML='';
    [['Open',()=>openApp(id)],['separator'],['Options',null],['Show in Finder',()=>openApp('finder')],['separator'],[`Quit ${label}`,()=>id==='safari'&&safari.classList.add('closed')]].forEach(item=>{if(item[0]==='separator'){const s=document.createElement('div');s.className='separator';contextMenu.appendChild(s);return;}const b=document.createElement('button');b.textContent=item[0];if(item[1])b.addEventListener('click',()=>{contextMenu.classList.add('hidden');item[1]();});contextMenu.appendChild(b);});
    contextMenu.style.left=`${Math.min(innerWidth-205,e.clientX)}px`;contextMenu.style.top=`${Math.max(28,e.clientY-145)}px`;contextMenu.classList.remove('hidden');
  }

  // Desktop portfolio shortcut
  const portfolioShortcut=document.getElementById('portfolio-shortcut');
  portfolioShortcut.addEventListener('click',e=>{e.stopPropagation();document.querySelectorAll('.desktop-shortcut').forEach(x=>x.classList.remove('selected'));portfolioShortcut.classList.add('selected');playSound('click',.24);});
  portfolioShortcut.addEventListener('dblclick',e=>{e.stopPropagation();playSound('open',.36);openApp('safari');showSection('home');});
  portfolioShortcut.addEventListener('keydown',e=>{if(e.key==='Enter'){playSound('open',.36);openApp('safari');showSection('home');}});
  portfolioShortcut.addEventListener('contextmenu',e=>{e.preventDefault();playSound('menu',.24);contextMenu.innerHTML='';[['Open',()=>{openApp('safari');showSection('home');}],['separator'],['Get Info',()=>toast('Harshit Verma — Showcase 2026')],['Show Original',()=>openApp('finder')]].forEach(item=>{if(item[0]==='separator'){const sep=document.createElement('div');sep.className='separator';contextMenu.appendChild(sep);return;}const b=document.createElement('button');b.textContent=item[0];b.addEventListener('click',()=>{contextMenu.classList.add('hidden');item[1]();});contextMenu.appendChild(b);});contextMenu.style.left=`${Math.min(innerWidth-205,e.clientX)}px`;contextMenu.style.top=`${Math.min(innerHeight-150,e.clientY)}px`;contextMenu.classList.remove('hidden');});
  document.querySelectorAll('.game-desktop-shortcut').forEach(shortcut=>{
    const game=shortcut.dataset.game;
    shortcut.addEventListener('click',e=>{e.stopPropagation();document.querySelectorAll('.desktop-shortcut').forEach(x=>x.classList.remove('selected'));shortcut.classList.add('selected');playSound('click',.24);});
    shortcut.addEventListener('dblclick',e=>{e.stopPropagation();playSound('open',.34);openApp(game);});
    shortcut.addEventListener('keydown',e=>{if(e.key==='Enter'){playSound('open',.34);openApp(game);}});
    shortcut.addEventListener('contextmenu',e=>{e.preventDefault();playSound('menu',.24);contextMenu.innerHTML='';[['Open',()=>openApp(game)],['separator'],['Get Info',()=>toast(`${appRecord(game)[1]} — demo app icon`)]].forEach(item=>{if(item[0]==='separator'){const sep=document.createElement('div');sep.className='separator';contextMenu.appendChild(sep);return;}const b=document.createElement('button');b.textContent=item[0];b.addEventListener('click',()=>{contextMenu.classList.add('hidden');item[1]();});contextMenu.appendChild(b);});contextMenu.style.left=`${Math.min(innerWidth-205,e.clientX)}px`;contextMenu.style.top=`${Math.min(innerHeight-150,e.clientY)}px`;contextMenu.classList.remove('hidden');});
  });
  desktop.addEventListener('mousedown',e=>{if(!e.target.closest('.desktop-shortcut'))document.querySelectorAll('.desktop-shortcut').forEach(x=>x.classList.remove('selected'));});

  // Finder file interactions
  document.querySelectorAll('.file-tile').forEach(tile=>tile.addEventListener('dblclick',()=>{playSound('open',.3);const f=tile.dataset.file;if(f==='showcase')openApp('safari');else if(f==='resume')window.open(P.resume||'./public/resume.pdf','_blank');else if(f==='balcony'){openApp('safari');showSection('about');}}));

  // terminal
  const termOut=document.getElementById('terminal-output'),termInput=document.getElementById('terminal-input');
  document.getElementById('terminal-login').textContent=new Date().toLocaleString();
  const commandMap={help:'Commands: help, whoami, projects, about, github, clear',whoami:'Harshit Verma — student developer, Pune, India. AI/ML, software engineering and 3D web.',projects:'PehleDekho + MUSAFIR-1\nSiteVault\nSheshat\nThe Operator\nThe Sun Is Free Here\nmacOS 26 Web Visual\nLPG Leak Detector',about:'Coding since 14. Building AI/ML tools, small language models, developer tools and 3D web experiences.',github:'Opening GitHub…'};
  termInput.addEventListener('keydown',e=>{if(e.key!=='Enter')return;playSound('click',.16);const cmd=termInput.value.trim();const line=document.createElement('div');line.textContent=`harshit@macbook ~ % ${cmd}`;termOut.appendChild(line);if(cmd==='clear')termOut.innerHTML='';else{const r=document.createElement('div');r.style.whiteSpace='pre-wrap';r.textContent=commandMap[cmd]||`zsh: command not found: ${cmd}`;termOut.appendChild(r);if(cmd==='github')openExternal(P.github,'GitHub');}termInput.value='';termOut.scrollTop=termOut.scrollHeight;});
  document.getElementById('note-date').textContent=new Date().toLocaleString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'});

  // World Clock: live-updating city times using the browser's time-zone database.
  const worldClockList=document.getElementById('worldclock-list');
  const worldClockCities=[
    ['Pune','Asia/Kolkata','Local'],
    ['London','Europe/London','United Kingdom'],
    ['New York','America/New_York','United States'],
    ['San Francisco','America/Los_Angeles','United States'],
    ['Tokyo','Asia/Tokyo','Japan'],
    ['Sydney','Australia/Sydney','Australia']
  ];
  function clockParts(timeZone,options){return new Intl.DateTimeFormat('en-US',{timeZone,...options}).format(new Date());}
  function renderWorldClock(){
    const now=new Date();
    const localTime=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true}).format(now);
    const localDate=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Kolkata',weekday:'long',month:'long',day:'numeric',year:'numeric'}).format(now);
    const localEl=document.getElementById('worldclock-local-time'),dateEl=document.getElementById('worldclock-local-date');
    if(localEl)localEl.textContent=localTime;
    if(dateEl)dateEl.textContent=localDate;
    if(!worldClockList)return;
    worldClockList.innerHTML=worldClockCities.map(([city,zone,label])=>{
      const time=clockParts(zone,{hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true});
      const date=clockParts(zone,{weekday:'short',month:'short',day:'numeric'});
      const zoneParts=new Intl.DateTimeFormat('en-US',{timeZone:zone,timeZoneName:'shortOffset',hour:'numeric'}).formatToParts(now);
      const offset=zoneParts.find(part=>part.type==='timeZoneName')?.value||'';
      return `<div class="worldclock-row"><div><strong>${city}</strong><span>${label} · ${date}</span></div><div class="worldclock-time"><b>${time}</b><small>${offset}</small></div></div>`;
    }).join('');
  }
  renderWorldClock();
  setInterval(renderWorldClock,1000);

  // Calculator: a real four-function Catalina utility.
  const calcDisplay=document.getElementById('calculator-display'),calcGrid=document.getElementById('calculator-grid');
  let calcValue='0',calcStored=null,calcOperator=null,calcFresh=true;
  function calcNumber(x){return Math.abs(x)>=1e12?x.toExponential(5):String(Math.round(x*1e10)/1e10).slice(0,12);}
  function calcRender(){calcDisplay.textContent=calcValue;}
  function calcCompute(){if(calcStored===null||!calcOperator)return;const a=calcStored,b=parseFloat(calcValue)||0;let r=0;if(calcOperator==='÷')r=b===0?NaN:a/b;if(calcOperator==='×')r=a*b;if(calcOperator==='−')r=a-b;if(calcOperator==='+')r=a+b;calcValue=Number.isNaN(r)?'Error':calcNumber(r);calcStored=null;calcOperator=null;calcFresh=true;}
  function calcPress(key){playSound('click',.13);if(/^[0-9]$/.test(key)){calcValue=(calcFresh||calcValue==='0')?key:calcValue+key;calcFresh=false;}else if(key==='.'){if(calcFresh){calcValue='0.';calcFresh=false;}else if(!calcValue.includes('.'))calcValue+='.';}else if(key==='AC'){calcValue='0';calcStored=null;calcOperator=null;calcFresh=true;}else if(key==='±'){if(calcValue!=='0'&&calcValue!=='Error')calcValue=calcValue.startsWith('-')?calcValue.slice(1):`-${calcValue}`;}else if(key==='%'){if(calcValue!=='Error')calcValue=calcNumber((parseFloat(calcValue)||0)/100);calcFresh=true;}else if(key==='='){calcCompute();}else{if(calcOperator&&!calcFresh)calcCompute();calcStored=parseFloat(calcValue)||0;calcOperator=key;calcFresh=true;}calcRender();}
  ['AC','±','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','.','='].forEach(key=>{const b=document.createElement('button');b.className=`calculator-key${'÷×−+='.includes(key)?' operator':'AC±%'.includes(key)?' function':''}${key==='0'?' zero':''}`;b.textContent=key;b.addEventListener('click',()=>calcPress(key));calcGrid.appendChild(b);});calcRender();

  document.getElementById('demo-open-showcase').addEventListener('click',()=>{openApp('safari');showSection('home');});
  document.getElementById('demo-open-launchpad').addEventListener('click',()=>openApp('launchpad'));
  const settingsGrid=document.querySelector('.settings-grid'),settingsDetail=document.getElementById('settings-detail'),settingsRows=document.getElementById('settings-detail-rows'),settingsTitle=document.getElementById('settings-detail-title'),settingsCopy=document.getElementById('settings-detail-copy'),settingsDetailIcon=document.getElementById('settings-detail-icon'),settingsShowAll=document.querySelector('.settings-showall');
  const preferencePanes={
    'General':{copy:'Appearance, accent and highlight controls for this Catalina demo.',rows:[['Appearance','segmented','Light|Dark'],['Accent color','swatches','#2d7bf2|#8e8e93|#bf5af2'],['Highlight color','segmented','Blue|Graphite']]},
    'Desktop & Screen Saver':{copy:'Desktop picture and screen-saver controls.',rows:[['Desktop picture','text','Catalina Day'],['Screen Saver','switch','off'],['Show clock','switch','on']]},
    'Dock':{copy:'Dock size and magnification controls.',rows:[['Size','range','48'],['Magnification','switch','on'],['Minimize windows into application icon','switch','off']]},
    'Mission Control':{copy:'Spaces and window-overview behavior.',rows:[['Automatically rearrange Spaces','switch','off'],['Show Dashboard','switch','off'],['Hot Corners…','text','Demo']]},
    'Security & Privacy':{copy:'Security controls represented safely for this demo.',rows:[['Require password','switch','on'],['Allow applications','segmented','App Store|Anywhere'],['FileVault','text','Off']]},
    'Network':{copy:'Network service and connection controls.',rows:[['Wi‑Fi','switch','on'],['Network','text','Portfolio Network'],['Advanced…','text','Demo']]},
    'Sound':{copy:'Output and interface sound controls.',rows:[['Output volume','range','68'],['Interface sounds','soundswitch','on'],['Output device','text','MacBook Speakers']]},
    'Keyboard':{copy:'Keyboard repeat and shortcut controls.',rows:[['Key Repeat','range','72'],['Delay Until Repeat','range','44'],['Keyboard shortcuts','text','Spotlight enabled']]}
  };
  function showPreferencePane(name){
    const pane=preferencePanes[name]||preferencePanes.General;
    playSound('click',.18);settingsGrid.classList.add('hidden');settingsDetail.classList.remove('hidden');
    settingsTitle.textContent=name;settingsCopy.textContent=pane.copy;settingsRows.innerHTML='';
    const sourceButton=[...settingsGrid.children].find(b=>b.textContent.trim()===name);
    settingsDetailIcon.className=sourceButton?.querySelector('.pref-glyph')?.className||'pref-glyph general';
    pane.rows.forEach(([label,kind,value])=>{
      const row=document.createElement('div');row.className='settings-row-control';
      let control='';
      if(kind==='switch'||kind==='soundswitch')control=`<button class="pref-switch ${value==='on'?'on':''}" aria-label="${label}"></button>`;
      else if(kind==='range')control=`<input type="range" min="0" max="100" value="${value}">`;
      else if(kind==='segmented')control=`<div class="pref-segmented">${value.split('|').map((x,i)=>`<button class="${i===0?'selected':''}">${x}</button>`).join('')}</div>`;
      else if(kind==='swatches')control=`<div class="pref-swatches">${value.split('|').map((x,i)=>`<button class="${i===0?'selected':''}" style="--swatch:${x}"></button>`).join('')}</div>`;
      else control=`<span>${value}</span>`;
      row.innerHTML=`<label>${label}</label>${control}`;settingsRows.appendChild(row);
    });
  }
  settingsGrid?.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>showPreferencePane(b.textContent.trim())));
  settingsShowAll?.addEventListener('click',()=>{playSound('click',.18);settingsDetail.classList.add('hidden');settingsGrid.classList.remove('hidden');});
  settingsRows?.addEventListener('click',e=>{
    const sw=e.target.closest('.pref-switch');if(sw){sw.classList.toggle('on');playSound('click',.14);const label=sw.closest('.settings-row-control')?.textContent||'';if(label.includes('Interface sounds')){soundEnabled=sw.classList.contains('on');localStorage.setItem('harshit-ui-sounds',soundEnabled?'on':'off');}if(label.includes('Magnification'))dockMagnification=sw.classList.contains('on');return;}
    const seg=e.target.closest('.pref-segmented button');if(seg){[...seg.parentElement.children].forEach(x=>x.classList.remove('selected'));seg.classList.add('selected');playSound('click',.14);return;}
    const swatch=e.target.closest('.pref-swatches button');if(swatch){[...swatch.parentElement.children].forEach(x=>x.classList.remove('selected'));swatch.classList.add('selected');playSound('click',.14);}
  });
  settingsRows?.addEventListener('input',e=>{
    const row=e.target.closest('.settings-row-control');
    if(row?.textContent.includes('Size')){const scale=parseInt(e.target.value,10)/48;document.documentElement.style.setProperty('--dock-icon-scale',scale.toFixed(2));document.documentElement.style.setProperty('--dock-item-width',`${Math.round(48*scale)}px`);document.documentElement.style.setProperty('--dock-item-height',`${Math.round(52*scale)}px`);}
  });

  // Original Catalina-native games inspired by the reference portfolio's playful apps.
  const wordleWords=['MACOS','APPLE','DOCKS','ICONS','PIXEL','SWIFT','CLOUD','SHELL','MOUSE','CHIME'];
  const wordleAnswers=['MACOS','APPLE','PIXEL','CLOUD','SHELL'];
  const wordleLetters='QWERTYUIOPASDFGHJKLZXCVBNM';
  let wordleAnswer=wordleAnswers[Math.floor(Math.random()*wordleAnswers.length)], wordleGuesses=[], wordleCurrent='', wordleDone=false;
  const wordleBoard=document.getElementById('wordle-board'), wordleKeyboard=document.getElementById('wordle-keyboard'), wordleStatus=document.getElementById('wordle-status');
  function wordleLetterState(letter,guess,index){if(letter===wordleAnswer[index])return 'correct';if(wordleAnswer.includes(letter))return 'present';return 'absent';}
  function renderWordle(){
    wordleBoard.innerHTML='';
    [...Array(6)].forEach((_,row)=>{const guess=row<wordleGuesses.length?wordleGuesses[row]:(row===wordleGuesses.length?wordleCurrent:'');const line=document.createElement('div');line.className='wordle-row';[...Array(5)].forEach((__,i)=>{const tile=document.createElement('span');tile.className='wordle-tile';const letter=guess[i]||'';tile.textContent=letter;if(row<wordleGuesses.length)tile.classList.add(wordleLetterState(letter,wordleGuesses[row],i));else if(letter)tile.classList.add('filled');line.appendChild(tile);});wordleBoard.appendChild(line);});
    wordleKeyboard.innerHTML='';
    [...wordleLetters].forEach(letter=>{const key=document.createElement('button');key.className='wordle-key';key.textContent=letter;const used=wordleGuesses.flatMap(x=>[...x]);if(used.includes(letter)){if(wordleGuesses.some(g=>g.includes(letter)&&g.indexOf(letter)===wordleAnswer.indexOf(letter)))key.classList.add('correct');else if(wordleGuesses.some(g=>g.includes(letter)))key.classList.add('used');}key.addEventListener('click',()=>wordleInput(letter));wordleKeyboard.appendChild(key);});
    const enter=document.createElement('button');enter.className='wordle-key wide';enter.textContent='ENTER';enter.addEventListener('click',wordleSubmit);wordleKeyboard.appendChild(enter);const del=document.createElement('button');del.className='wordle-key wide';del.textContent='DELETE';del.addEventListener('click',()=>wordleInput('DELETE'));wordleKeyboard.appendChild(del);
    wordleStatus.textContent=wordleDone?(wordleGuesses.includes(wordleAnswer)?`Solved in ${wordleGuesses.length} · ${wordleAnswer}`:`The word was ${wordleAnswer}`):`${6-wordleGuesses.length} guesses remaining`;
  }
  function wordleInput(letter){if(wordleDone)return;if(letter==='DELETE'){wordleCurrent=wordleCurrent.slice(0,-1);}else if(wordleCurrent.length<5)wordleCurrent+=letter;playSound('click',.12);renderWordle();}
  function wordleSubmit(){if(wordleDone||wordleCurrent.length!==5)return;if(!wordleWords.includes(wordleCurrent)){wordleStatus.textContent='Not in the Catalina dictionary';playSound('close',.16);return;}wordleGuesses.push(wordleCurrent);const won=wordleCurrent===wordleAnswer;wordleCurrent='';if(won||wordleGuesses.length===6){wordleDone=true;playSound(won?'open':'close',.28);}else playSound('click',.16);renderWordle();}
  function resetWordle(){wordleAnswer=wordleAnswers[Math.floor(Math.random()*wordleAnswers.length)];wordleGuesses=[];wordleCurrent='';wordleDone=false;playSound('open',.22);renderWordle();}
  document.getElementById('wordle-new').addEventListener('click',resetWordle);
  window.addEventListener('keydown',e=>{if(document.getElementById('wordle-window').classList.contains('hidden')||document.activeElement?.closest('input,textarea,#terminal-window'))return;if(e.key==='Backspace')wordleInput('DELETE');else if(e.key==='Enter')wordleSubmit();else if(/^[a-z]$/i.test(e.key))wordleInput(e.key.toUpperCase());});
  renderWordle();

  let trailState;
  const trailLog=document.getElementById('trail-log'), trailChoices=document.getElementById('trail-choices'), trailStats=document.getElementById('trail-stats');
  function resetTrail(){trailState={day:1,energy:7,signal:0,score:0,ended:false};playSound('open',.22);trailWrite('You wake beside the glowing Catalina shoreline. Reach the Observatory before energy runs out.');trailOptions([{label:'Follow the moonlit path',action:()=>trailStep(1,1,2)},{label:'Search the old Downloads folder',action:()=>trailStep(-1,2,1)}]);trailRenderStats();}
  function trailRenderStats(){trailStats.textContent=`DAY ${trailState.day}  ·  ENERGY ${trailState.energy}  ·  SIGNAL ${trailState.signal}/4  ·  SCORE ${trailState.score}`;}
  function trailWrite(text){const p=document.createElement('p');p.textContent=text;trailLog.appendChild(p);trailLog.scrollTop=trailLog.scrollHeight;}
  function trailOptions(options){trailChoices.innerHTML='';options.forEach(option=>{const b=document.createElement('button');b.className='trail-choice';b.textContent=option.label;b.addEventListener('click',()=>{playSound('click',.16);option.action();});trailChoices.appendChild(b);});}
  function trailStep(energyCost,signalGain,scoreGain){if(trailState.ended)return;trailState.day++;trailState.energy+=energyCost;trailState.signal=Math.min(4,trailState.signal+signalGain);trailState.score+=scoreGain;const event=Math.floor(Math.random()*3);if(event===0){trailWrite('A system update storm rolls over the path. You shelter under a translucent menu.');trailState.energy--; }else if(event===1){trailWrite('You find a warm battery icon humming in the grass. Energy restored.');trailState.energy+=2;}else trailWrite('The route forks beneath a violet sky. Your signal grows stronger.');if(trailState.signal>=4){trailState.ended=true;trailWrite(`The Observatory opens. Expedition complete with ${trailState.score} points.`);trailOptions([{label:'Start another expedition',action:resetTrail}]);}else if(trailState.energy<=0){trailState.ended=true;trailWrite('Your battery reaches 0%. The Mac enters safe sleep.');playSound('close',.28);trailOptions([{label:'Try again',action:resetTrail}]);}else trailOptions([{label:'Climb toward the signal',action:()=>trailStep(-2,1,3)},{label:'Rest and scan nearby',action:()=>trailStep(1,0,1)}]);trailRenderStats();}
  resetTrail();

  // Tic-Tac-Toe: human X versus a friendly, tactical Mac opponent.
  let tttBoard=Array(9).fill(''), tttOver=false;
  const tttEl=document.getElementById('ttt-board'), tttStatus=document.getElementById('ttt-status');
  const tttLines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  function tttWinner(board=tttBoard){return tttLines.find(([a,b,c])=>board[a]&&board[a]===board[b]&&board[a]===board[c]);}
  function tttRender(){tttEl.innerHTML='';tttBoard.forEach((mark,i)=>{const cell=document.createElement('button');cell.className=`ttt-cell ${mark.toLowerCase()}`;cell.textContent=mark;cell.setAttribute('aria-label',mark?`${mark} at square ${i+1}`:`Empty square ${i+1}`);cell.addEventListener('click',()=>tttPlay(i));tttEl.appendChild(cell);});}
  function tttEnd(){const line=tttWinner();if(line){tttOver=true;line.forEach(i=>tttEl.children[i].classList.add('winning'));tttStatus.textContent=`${tttBoard[line[0]]} wins the round`;playSound('open',.25);return true;}if(tttBoard.every(Boolean)){tttOver=true;tttStatus.textContent="It's a draw · perfectly balanced";playSound('close',.2);return true;}return false;}
  function tttPlay(index){if(tttOver||tttBoard[index])return;tttBoard[index]='X';playSound('click',.16);tttRender();if(tttEnd())return;tttStatus.textContent='Mac is thinking…';setTimeout(()=>{const empty=tttBoard.map((x,i)=>x?null:i).filter(i=>i!==null);const move=empty.find(i=>{const test=[...tttBoard];test[i]='O';return tttWinner(test);}) ?? empty.find(i=>{const test=[...tttBoard];test[i]='X';return tttWinner(test);}) ?? (tttBoard[4]?empty[Math.floor(Math.random()*empty.length)]:4);if(move!==undefined)tttBoard[move]='O';tttRender();if(!tttEnd())tttStatus.textContent='Your turn · X';},220);}
  function resetTtt(){tttBoard=Array(9).fill('');tttOver=false;tttStatus.textContent='Your turn · X';playSound('open',.2);tttRender();}
  document.getElementById('ttt-new').addEventListener('click',resetTtt);resetTtt();

  // Chess: approachable local two-player board with standard piece movement patterns.
  const chessEl=document.getElementById('chess-board'),chessStatus=document.getElementById('chess-status');let chessTurn='w',chessSelected=null,chessOver=false;
  const chessSymbols={w:{k:'♔',q:'♕',r:'♖',b:'♗',n:'♘',p:'♙'},b:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}};
  const chessStart=[['br','bn','bb','bq','bk','bb','bn','br'],Array(8).fill('bp'),...Array(4).fill(null).map(()=>Array(8).fill('')),Array(8).fill('wp'),['wr','wn','wb','wq','wk','wb','wn','wr']];let chessBoard=chessStart.map(row=>[...row]);
  function chessPathClear(fr,fc,tr,tc){const sr=Math.sign(tr-fr),sc=Math.sign(tc-fc);let r=fr+sr,c=fc+sc;while(r!==tr||c!==tc){if(chessBoard[r][c])return false;r+=sr;c+=sc;}return true;}
  function chessLegal(fr,fc,tr,tc){const piece=chessBoard[fr][fc],target=chessBoard[tr][tc];if(!piece||piece[0]!==chessTurn||target?.[0]===chessTurn)return false;const type=piece[1],dr=tr-fr,dc=tc-fc,adr=Math.abs(dr),adc=Math.abs(dc);if(type==='p'){const dir=chessTurn==='w'?-1:1,start=chessTurn==='w'?6:1;if(dc===0&&!target&&(dr===dir||(fr===start&&dr===2*dir&&!chessBoard[fr+dir][fc])))return true;return adr===1&&dr===dir&&Boolean(target);}if(type==='n')return(adr===2&&adc===1)||(adr===1&&adc===2);if(type==='k')return adr<=1&&adc<=1;return (type==='r'?(dr===0||dc===0):type==='b'?(adr===adc):(dr===0||dc===0||adr===adc))&&chessPathClear(fr,fc,tr,tc);}
  function chessRender(){chessEl.innerHTML='';for(let r=0;r<8;r++)for(let c=0;c<8;c++){const cell=document.createElement('button');const piece=chessBoard[r][c];cell.className=`chess-cell ${(r+c)%2?'dark':'light'}${chessSelected?.[0]===r&&chessSelected?.[1]===c?' selected':''}`;cell.textContent=piece?chessSymbols[piece[0]][piece[1]]:'';cell.setAttribute('aria-label',`${String.fromCharCode(97+c)}${8-r}${piece?' '+piece:''}`);cell.addEventListener('click',()=>chessClick(r,c));chessEl.appendChild(cell);}}
  function chessClick(r,c){if(chessOver)return;const piece=chessBoard[r][c];if(chessSelected){if(chessLegal(chessSelected[0],chessSelected[1],r,c)){const captured=chessBoard[r][c];chessBoard[r][c]=chessBoard[chessSelected[0]][chessSelected[1]];chessBoard[chessSelected[0]][chessSelected[1]]='';chessTurn=chessTurn==='w'?'b':'w';chessSelected=null;playSound(captured?.[1]==='k'?'open':'click',.2);if(captured?.[1]==='k'){chessOver=true;chessStatus.textContent=`${chessTurn==='w'?'White':'Black'} wins by capture`;}else chessStatus.textContent=`${chessTurn==='w'?'White':'Black'} to move`;chessRender();return;}if(piece?.[0]===chessTurn){chessSelected=[r,c];chessRender();return;}chessSelected=null;chessRender();return;}if(piece?.[0]===chessTurn){chessSelected=[r,c];playSound('click',.12);chessRender();}}
  function resetChess(){chessBoard=chessStart.map(row=>[...row]);chessTurn='w';chessSelected=null;chessOver=false;chessStatus.textContent='White to move';playSound('open',.2);chessRender();}
  document.getElementById('chess-new').addEventListener('click',resetChess);resetChess();

  const PHOTO_LIBRARY=[
    ...['Mossy forest','Alpine lake','Green valley','Mountain trail','Golden field','Fern canopy','Aerial island','Meadow light','Coastal forest'].map((title,i)=>({title,category:'nature',src:`./public/assets/photos/photo-${String(i+1).padStart(2,'0')}.jpg`})),
    ...['City grid','Rainy avenue','Glass skyline','Night towers','Old city rooftops','Street geometry','Blue hour city','Urban morning'].map((title,i)=>({title,category:'cities',src:`./public/assets/photos/photo-${String(i+10).padStart(2,'0')}.jpg`})),
    ...['Railway platform','Metro motion','Yellow taxi','Morning commute','Station light','Cross-town ride','Terminal lines','Road trip'].map((title,i)=>({title,category:'transit',src:`./public/assets/photos/photo-${String(i+18).padStart(2,'0')}.jpg`})),
    ...['Milky way','Aurora night','Sunset clouds','Storm front','Ocean horizon','Snow ridge','Moonlit peak','Wildlife pause','Blue haze'].map((title,i)=>({title,category:'phenomena',src:`./public/assets/photos/photo-${String(i+26).padStart(2,'0')}.jpg`}))
  ];
  const photosGrid=document.getElementById('photos-grid'),photosCount=document.getElementById('photos-count'),photosWindow=document.getElementById('photos-window');let activePhotoFilter='all',selectedPhoto=null,slideshowTimer=null;
  const photoViewer=document.createElement('div');photoViewer.className='photo-viewer hidden';photoViewer.innerHTML='<div class="photo-viewer-card"><button class="photo-viewer-close" aria-label="Close photo">×</button><img alt=""><p></p></div>';photosWindow.appendChild(photoViewer);
  function renderPhotos(filter=activePhotoFilter){activePhotoFilter=filter;const list=PHOTO_LIBRARY.filter(photo=>filter==='all'||photo.category===filter);photosGrid.innerHTML='';photosCount.textContent=`${list.length} Photo${list.length===1?'':'s'}`;list.forEach(photo=>{const card=document.createElement('figure');card.className='photo-card'+(selectedPhoto===photo?' selected':'');card.innerHTML=`<img src="${photo.src}" alt="${photo.title}"><figcaption>${photo.title}</figcaption>`;card.addEventListener('click',()=>{selectedPhoto=photo;renderPhotos(activePhotoFilter);});card.addEventListener('dblclick',()=>showPhoto(photo));photosGrid.appendChild(card);});}
  function showPhoto(photo){selectedPhoto=photo;const image=photoViewer.querySelector('img'),caption=photoViewer.querySelector('p');image.src=photo.src;image.alt=photo.title;caption.textContent=`${photo.title} · ${photo.category}`;photoViewer.classList.remove('hidden');playSound('open',.2);}
  photoViewer.querySelector('.photo-viewer-close').addEventListener('click',()=>{photoViewer.classList.add('hidden');playSound('close',.2);});photoViewer.addEventListener('click',e=>{if(e.target===photoViewer)photoViewer.classList.add('hidden');});
  document.querySelectorAll('[data-photo-filter]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('.photos-album').forEach(item=>item.classList.remove('selected'));button.classList.add('selected');renderPhotos(button.dataset.photoFilter);playSound('click',.14);}));
  document.getElementById('photos-slideshow').addEventListener('click',()=>{let index=Math.max(0,PHOTO_LIBRARY.indexOf(selectedPhoto));clearInterval(slideshowTimer);showPhoto(PHOTO_LIBRARY[index]);slideshowTimer=setInterval(()=>{index=(index+1)%PHOTO_LIBRARY.length;showPhoto(PHOTO_LIBRARY[index]);},2800);});
  renderPhotos();

  // macOS menus
  const menuData={
    apple:[['About This Mac','about'],['separator'],['System Preferences…','settings']],
    safari:[['Quit Safari','quit']],
    file:[['New Window','newwindow'],['separator'],['Close Window','closewindow']],
    edit:[],
    view:[['Show Sidebar','sidebar'],['separator'],['Enter Full Screen','fullscreen']],
    history:[['Show All History'],['separator'],['Home','home'],['About','about'],['Projects','projects']],
    bookmarks:[['Show Start Page'],['separator'],['Showcase','home'],['GitHub','github'],['Resume','resume']],
    window:[['Minimize','minimize'],['Zoom','fullscreen'],['separator'],['Bring All to Front']],
    help:[['Safari Help'],['Privacy Report'],['separator'],['About this Showcase','about']]
  };
  function closeMenus(){menuPopover.classList.add('hidden');document.querySelectorAll('.menu-trigger').forEach(b=>b.classList.remove('menu-open'));}
  document.querySelectorAll('.menu-trigger[data-menu]').forEach(btn=>btn.addEventListener('click',e=>{e.stopPropagation();playSound('menu',.22);const items=menuData[btn.dataset.menu]||[];menuPopover.innerHTML='';items.forEach(([label,action])=>{if(label==='separator'){const s=document.createElement('div');s.className='separator';menuPopover.appendChild(s);return;}const b=document.createElement('button');b.innerHTML=`<span>${label}</span><span></span>`;b.addEventListener('click',()=>{closeMenus();menuAction(action,label);});menuPopover.appendChild(b);});const r=btn.getBoundingClientRect();menuPopover.style.left=`${Math.max(2,r.left)}px`;menuPopover.classList.remove('hidden');document.querySelectorAll('.menu-trigger').forEach(b=>b.classList.remove('menu-open'));btn.classList.add('menu-open');}));
  function menuAction(action,label){if(!action){toast(label);return;}if(sectionNames.includes(action))showSection(action);else if(action==='about'){playSound('open',.24);aboutDialog.classList.remove('hidden');}else if(action==='settings')openApp('settings');else if(action==='appstore')openApp('appstore');else if(action==='github')openExternal(P.github,'GitHub');else if(action==='resume')window.open(P.resume||'./public/resume.pdf','_blank');else if(action==='sidebar'){playSound('click',.2);document.getElementById('browser-page').classList.toggle('sidebar-hidden');}else if(action==='minimize'){playSound('minimize',.35);safari.classList.add('minimized');}else if(action==='fullscreen')document.getElementById('maximize-window').click();else if(action==='newwindow')window.open(location.href,'_blank','noopener,noreferrer');else if(action==='closewindow'||action==='quit'){playSound('close',.35);safari.classList.add('closed');}}

  // Menu bar status controls
  document.querySelectorAll('[data-status]').forEach(btn=>btn.addEventListener('click',e=>{e.stopPropagation();playSound('menu',.2);showStatus(btn.dataset.status,btn);}));
  function showStatus(type,btn){
    closeMenus();statusPopover.innerHTML='';let html='';
    if(type==='wifi')html=`<h4>Wi‑Fi</h4><div class="status-row"><span>Wi‑Fi</span><span class="switch"></span></div><div class="status-row"><span>Portfolio Network</span><b>✓</b></div><div class="status-row"><span>Other Networks…</span><span>›</span></div><div class="status-row"><span>Open Network Preferences…</span></div>`;
    else if(type==='battery')html=`<h4>Battery</h4><div class="status-row"><span>Battery: 100%</span><b>Charged</b></div><div class="status-row"><span>Power Source</span><span>Power Adapter</span></div><div class="status-row"><span>Open Energy Saver Preferences…</span></div>`;
    else if(type==='volume')html=`<h4>Sound</h4><div class="status-row"><span>Volume</span><input class="slider" type="range" min="0" max="100" value="68"></div><button id="sound-toggle" class="status-row sound-toggle-row"><span>Play interface sound effects</span><b>${soundEnabled?'✓':''}</b></button><div class="status-row"><span>Output Device</span><span>MacBook Speakers</span></div>`;
    else if(type==='clock'){const d=new Date();html=`<h4>${d.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</h4><div class="status-row"><span>${d.getFullYear()}</span><span>${d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}</span></div><div class="status-row"><span>Open Date & Time Preferences…</span></div>`;}
    else if(type==='notifications')html=`<h4>Notification Center</h4><div class="status-row"><span>No New Notifications</span></div><div class="status-row"><span>Do Not Disturb</span><span class="switch"></span></div>`;
    else if(type==='siri'){toast('Siri: “What can I help you with?”');return;}
    else if(type==='spotlight'){spotlight.classList.remove('hidden');setTimeout(()=>document.getElementById('spotlight-input').focus(),50);return;}
    statusPopover.innerHTML=html;if(type==='volume'){const st=document.getElementById('sound-toggle');st?.addEventListener('click',()=>{soundEnabled=!soundEnabled;localStorage.setItem('harshit-ui-sounds',soundEnabled?'on':'off');st.querySelector('b').textContent=soundEnabled?'✓':'';if(soundEnabled)playSound('click',.3);});}const r=btn?.getBoundingClientRect();statusPopover.style.right=`${Math.max(7,innerWidth-(r?.right||innerWidth)+2)}px`;statusPopover.classList.remove('hidden');
  }

  // Spotlight
  const spotlightInput=document.getElementById('spotlight-input'),spotlightResults=document.getElementById('spotlight-results');
  const searchItems=[...APPS.map(([id,label])=>({id,label,detail:'Application',icon:ICONS[id],fallback:FALLBACK_ICONS[id],action:()=>openApp(id)})),...sectionNames.map(s=>({label:s[0].toUpperCase()+s.slice(1),detail:'Showcase',icon:ICONS.safari,action:()=>{openApp('safari');showSection(s)}})),{label:'Resume.pdf',detail:'Document',icon:ICONS.preview,action:()=>window.open(P.resume||'./public/resume.pdf','_blank')}];
  function renderSpotlight(q=''){spotlightResults.innerHTML='';searchItems.filter(x=>!q||x.label.toLowerCase().includes(q.toLowerCase())||x.detail.toLowerCase().includes(q.toLowerCase())).slice(0,8).forEach((x,i)=>{const r=document.createElement('div');r.className='spotlight-result'+(i===0?' selected':'');r.innerHTML=`<img src="${x.icon||ICONS.finder}" alt=""><div><b>${x.label}</b><br><small>${x.detail}</small></div><span>↩</span>`;const simg=r.querySelector('img');simg?.addEventListener('error',()=>{if(!simg.dataset.fallback&&x.fallback){simg.dataset.fallback='1';simg.src=x.fallback;return;}simg.style.visibility='hidden';});r.addEventListener('click',()=>{spotlight.classList.add('hidden');x.action();});spotlightResults.appendChild(r);});}
  spotlightInput.addEventListener('input',()=>renderSpotlight(spotlightInput.value));spotlightInput.addEventListener('keydown',e=>{if(e.key==='Escape')spotlight.classList.add('hidden');if(e.key==='Enter'){spotlightResults.querySelector('.spotlight-result')?.click();}});spotlight.addEventListener('mousedown',e=>{if(e.target===spotlight)spotlight.classList.add('hidden');});renderSpotlight();

  // About This Mac
  document.getElementById('dialog-close').addEventListener('click',()=>{playSound('close',.3);aboutDialog.classList.add('hidden');});aboutDialog.addEventListener('mousedown',e=>{if(e.target===aboutDialog){playSound('close',.24);aboutDialog.classList.add('hidden');}});document.getElementById('system-report').addEventListener('click',()=>{playSound('open',.18);toast('MacBook Air — Apple silicon — 16 GB memory');});

  // Clock
  function updateClock(){const d=new Date();document.getElementById('clock').innerHTML=`${d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}&nbsp;&nbsp;${d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}`;}
  updateClock();setInterval(updateClock,30000);

  // click-away, keyboard shortcuts
  function closeTransient(){statusPopover.classList.add('hidden');contextMenu.classList.add('hidden');}
  window.addEventListener('mousedown',e=>{if(!e.target.closest('.menu-popover')&&!e.target.closest('.menu-trigger'))closeMenus();if(!e.target.closest('.status-popover')&&!e.target.closest('[data-status]'))statusPopover.classList.add('hidden');if(!e.target.closest('.context-menu'))contextMenu.classList.add('hidden');});
  window.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();playSound('menu',.22);spotlight.classList.remove('hidden');spotlightInput.value='';renderSpotlight();setTimeout(()=>spotlightInput.focus(),30);}if(e.key==='Escape'){if(!launchpad.classList.contains('hidden')||!spotlight.classList.contains('hidden'))playSound('close',.24);launchpad.classList.add('hidden');spotlight.classList.add('hidden');statusPopover.classList.add('hidden');closeMenus();}});

  // iframe relay for the outer Three.js scene
  ['mousemove','mousedown','mouseup'].forEach(type=>window.addEventListener(type,e=>window.parent.postMessage({type,clientX:e.clientX,clientY:e.clientY},'*')));
  ['keydown','keyup'].forEach(type=>window.addEventListener(type,e=>window.parent.postMessage({type,key:e.key},'*')));

  showSection('home',{push:false});
})();
