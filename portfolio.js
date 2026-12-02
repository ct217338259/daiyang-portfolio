
'use strict';
(() => {
  const data = window.DY_PORTFOLIO;
  const root = document.getElementById('portfolio');
  if (!root || !data || !Array.isArray(data.items)) return;
  const items = data.items;
  const itemById = new Map(items.map(item => [item.id, item]));
  const categories = [
    { id:'anime', name:'动漫', note:'角色与故事', cover:'anime-07' },
    { id:'realistic', name:'仿真人', note:'人物与品牌画面', cover:'realistic-04' },
    { id:'interactive', name:'游戏选关', note:'互动视频与可玩作品', cover:'interactive-04' },
    { id:'live', name:'真人结合实拍', note:'实拍与视觉合成', cover:'live-01' },
    { id:'vertical-drama', name:'竖屏海外短剧', note:'系列短剧', cover:'yiyebianlao-ep80' }
  ];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover:hover) and (pointer:fine)');
  const archive = document.getElementById('archive-dialog');
  const playerDialog = document.getElementById('player-dialog');
  const aboutDialog = document.getElementById('about-dialog');
  const folderDialog = document.getElementById('folder-dialog');
  const caseDialog = document.getElementById('case-dialog');
  const player = document.getElementById('work-player');
  const grid = document.getElementById('archive-work-grid');
  const playButton = document.getElementById('player-play');
  const muteButton = document.getElementById('player-mute');
  const progress = document.getElementById('player-progress');
  const volume = document.getElementById('player-volume');
  const status = document.getElementById('player-status');
  const qualityButton = document.getElementById('player-quality');
  const originalLink = document.getElementById('player-original');
  const mobileLayout = window.DYMobileLayout;
  const mobile = mobileLayout.matches;
  let savedMobileView = null;
  const preferOriginal = !mobile && document.documentElement.dataset.videoDelivery !== 'pages';
  let useOriginal = preferOriginal, startupTimer = 0, bufferNotice = 0, tryingToPlay = false;
  const times = new Map();
  let activeItem = null, pendingTime = 0, playerToken = 0;
  let category = '', savedScroll = null, returnFocus = null, fullReturnFocus = null;
  let scrubbing = false, scrubWasPlaying = false;
  const timeLabel = seconds => `${String(Math.floor(Math.max(0,seconds)/60)).padStart(2,'0')}:${String(Math.floor(Math.max(0,seconds)%60)).padStart(2,'0')}`;
  const escape = value => String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  function canPlay(item) { return !window.DY_SHELL_ONLY || item?.localPlayback===true; }
  function hasQualityChoice(item) { return Boolean(item.mobileSource) || !item.full.startsWith('media/mobile/'); }
  let hoverPreview=null;
  function stopHoverPreview(button) {
    if(!hoverPreview||(button&&hoverPreview.button!==button))return;
    const {video,label}=hoverPreview;
    hoverPreview=null;
    video.pause();
    video.classList.remove('is-playing');
    if(video.readyState>0&&video.currentTime!==0)video.currentTime=0;
    if(label)label.textContent='作品封面';
  }
  function bindHoverPreview(button,media,item) {
    if(!canPlay(item)||!item.preview)return;
    let video,attempted=false,hoverTimer=0;
    const label=button.querySelector('.spread-preview-state');
    button.addEventListener('pointermove',event=>{
      if(attempted||event.pointerType!=='mouse'||reduce.matches||document.hidden)return;
      attempted=true;
      hoverTimer=window.setTimeout(startPreview,100);
    },{passive:true});
    function startPreview(){
      hoverTimer=0;
      if(!button.isConnected||!fine.matches||reduce.matches||document.hidden)return;
      stopHoverPreview();
      if(!video){
        video=document.createElement('video');
        video.className='work-hover-preview';
        video.preload='none';
        video.muted=true;
        video.defaultMuted=true;
        video.playsInline=true;
        video.setAttribute('aria-hidden','true');
        video.addEventListener('playing',()=>{
          if(hoverPreview?.video!==video||video.paused)return;
          video.classList.add('is-playing');
          if(label)label.textContent='静音预览';
        });
        video.addEventListener('ended',()=>{if(video.ended)stopHoverPreview(button);});
        video.addEventListener('error',()=>stopHoverPreview(button));
        media.prepend(video);
        video.src=item.preview;
      }else if(video.error){
        video.load();
      }
      const preview={button,video,label};
      hoverPreview=preview;
      video.play().catch(()=>{if(hoverPreview===preview)stopHoverPreview(button);});
    }
    for(const event of ['pointerleave','pointercancel','click']){
      button.addEventListener(event,()=>{
        clearTimeout(hoverTimer);hoverTimer=0;
        if(event!=='click')attempted=false;
        stopHoverPreview(button);
      });
    }
  }
  let pointerGeometry=0,resetPointerMotion=null;
  const invalidatePointerGeometry=()=>pointerGeometry++;
  window.addEventListener('scroll',invalidatePointerGeometry,{capture:true,passive:true});
  window.addEventListener('resize',invalidatePointerGeometry,{passive:true});
  function bindPointerMotion(button,motion){
    let frame=0,x,y,rect,measured=-1;
    function reset(){
      if(frame)cancelAnimationFrame(frame);
      frame=0;measured=-1;
      button.classList.remove('is-pointer-moving');
      if(button.style.transform)button.style.transform='';
      if(resetPointerMotion===reset)resetPointerMotion=null;
    }
    button.addEventListener('pointermove',event=>{
      if(!fine.matches||reduce.matches||event.pointerType==='touch')return;
      x=event.clientX;y=event.clientY;
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        if(!button.isConnected||!fine.matches||reduce.matches){reset();return;}
        if(resetPointerMotion!==reset){resetPointerMotion?.();resetPointerMotion=reset;}
        if(measured!==pointerGeometry){rect=button.getBoundingClientRect();measured=pointerGeometry;}
        if(!rect.width||!rect.height)return;
        const transform=motion(x-rect.left-rect.width/2,y-rect.top-rect.height/2,rect);
        button.classList.add('is-pointer-moving');
        if(button.style.transform!==transform)button.style.transform=transform;
      });
    },{passive:true});
    button.addEventListener('pointerleave',reset);
    button.addEventListener('pointercancel',reset);
  }
  function makeWork(item) {
    const article=document.createElement('article');
    article.className='work-card';
    // Public data includes a portrait flag independently of original source paths.
    if(item.portrait) article.classList.add('is-portrait');
    if(item.series) article.classList.add('is-series-episode');
    article.dataset.workId=item.id;
    article.innerHTML=`<button type="button" class="work-open" aria-label="查看 ${escape(item.title)} 的作品看板"><div class="work-media"><img src="${escape(item.poster)}" alt="" loading="lazy" decoding="async"><span class="work-action">查看作品</span><span class="work-duration">${timeLabel(item.duration)}</span></div><div class="work-caption"><span class="work-title">${escape(item.title)}</span><span class="work-arrow" aria-hidden="true">↗</span></div><span class="work-meta">${escape(item.categoryLabel)}</span></button>`;
    const button=article.querySelector('.work-open');
    bindHoverPreview(button,article.querySelector('.work-media'),item);
    button.addEventListener('click',()=>window.DYFilmBoard.open(item));
    bindPointerMotion(button,(x,y,rect)=>'perspective(900px) rotateX('+(-y/rect.height*4)+'deg) rotateY('+(x/rect.width*4)+'deg)');
    const project=(window.DY_CASES||[]).find(entry=>entry.workId===item.id);
    {
      const caseLink=document.createElement('button');caseLink.type='button';caseLink.className='work-case-link';
      caseLink.innerHTML=`查看作品看板 ↗ <span>${project?'客户项目 · 独立制作':'作品简介 · 关键画面'}</span>`;caseLink.addEventListener('click',()=>window.DYFilmBoard.open(item));article.append(caseLink);
    }
    return article;
  }
  function lockPage() {
    if(savedScroll!==null)return;
    savedScroll=window.scrollY;
    if(mobile)savedMobileView={landscape:mobileLayout.orientation.matches,time:window.DYGalleryTimeline.state.mediaTime};
    document.body.dataset.overlay='open';
    document.body.style.position='fixed';
    document.body.style.top=`-${savedScroll}px`;
    document.body.style.width='100%';
  }
  function unlockPage() {
    if(document.getElementById('film-board')?.open||document.getElementById('design-detail')?.open||document.getElementById('design-zoom')?.open||folderDialog.open||archive.open||playerDialog.open||aboutDialog.open||caseDialog?.open||savedScroll===null)return;
    const top=!window.DYMobilePage&&savedMobileView&&savedMobileView.landscape!==mobileLayout.orientation.matches
      ? mobileLayout.positionForTime(savedMobileView.time) : savedScroll;
    savedScroll=null;savedMobileView=null;
    delete document.body.dataset.overlay;
    document.body.style.position='';document.body.style.top='';document.body.style.width='';
    window.scrollTo({top,behavior:'instant'});
    window.DYMobilePage?.sync();
  }
  function selectCategory(id) {
    const selected=categories.find(entry=>entry.id===id);
    if(!selected)return;
    category=id;
    stopHoverPreview();
    grid.replaceChildren();
    const selectedItems=items.filter(item=>item.category===id);
    const countUnit=id==='vertical-drama'?'集成片':'部视频';
    document.getElementById('archive-title').textContent=selected.name;
    document.getElementById('archive-description').textContent=`${selectedItems.length} ${countUnit} · 点击查看作品看板`;
    document.querySelectorAll('[data-category-tab]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.categoryTab===id)));
    document.getElementById('game-card').hidden=id!=='interactive';
    const series=document.getElementById('archive-series');
    series.hidden=id!=='vertical-drama';
    if(!series.hidden){
      const cover=series.querySelector('.archive-series-cover');
      if(!cover.hasAttribute('src'))cover.src=data.seriesCover;
    }
    selectedItems.forEach(item=>grid.append(makeWork(item)));
    document.getElementById('archive-scroll').scrollTop=0;
  }
  function openArchive(id) {
    returnFocus=document.activeElement;
    lockPage();
    selectCategory(id);
    archive.showModal();
    document.getElementById('archive-close').focus();
  }
  function setStatus(message,error=false) {
    status.textContent=message;status.hidden=!message;status.classList.toggle('error',error);
  }
  function stopStartupTimer() {
    clearTimeout(startupTimer);
    clearTimeout(bufferNotice);
    startupTimer = 0;
    bufferNotice = 0;
  }
  function watchStartup() {
    if (startupTimer || !tryingToPlay || !playerDialog.open) return;
    startupTimer = setTimeout(() => {
      startupTimer = 0;
      if (document.hidden || !activeItem || !playerDialog.open || !tryingToPlay) return;
      const message = !hasQualityChoice(activeItem) ? '加载较慢，可点「重试视频」。'
        : useOriginal ? '加载较慢，可切换流畅版。' : '加载较慢，可点「重试视频」或切换画质。';
      setStatus(message, true);
    }, 6000);
  }
  function playActive() {
    tryingToPlay = true;
    watchStartup();
    const token = playerToken;
    player.play().catch(error => {
      if (token !== playerToken || !playerDialog.open || error.name === 'AbortError') return;
      tryingToPlay = false;
      stopStartupTimer();
      setStatus(error.name === 'NotAllowedError' ? '点击播放开始观看。' : '视频暂未开始，请点击重试视频。', true);
      playButton.textContent = '播放';
    });
  }
  function setVideoSource() {
    playerToken++;
    stopStartupTimer();
    tryingToPlay = false;
    player.pause();
    const hasAlternate = hasQualityChoice(activeItem);
    qualityButton.hidden = !hasAlternate;
    qualityButton.textContent = useOriginal ? '切换流畅版' : activeItem.mobileSource ? '切换 1080p' : '切换原画';
    if (activeItem.originalDownload) originalLink.href = activeItem.originalDownload;
    else originalLink.removeAttribute('href');
    originalLink.hidden = !activeItem.originalDownload;
    const qualityLabel = activeItem.mobileSource ? (useOriginal ? ' · 1080p' : ' · 720p 流畅')
      : hasAlternate ? (useOriginal ? ' · 原画' : ' · 流畅') : '';
    document.getElementById('player-description').textContent = `${activeItem.categoryLabel} · 完整成片${qualityLabel}`;
    const file = activeItem.full.split('/').pop();
    player.src = !hasAlternate || useOriginal ? activeItem.full : activeItem.mobileSource || 'media/mobile/' + file;
    progress.disabled = true;
    progress.value = String(pendingTime);
    playButton.textContent = '播放';
    setStatus(useOriginal ? (activeItem.mobileSource ? '正在加载 1080p…' : '正在加载原画…') : '正在加载视频…');
  }
  function openPlayer(item,startTime) {
    if(!item)return;
    stopHoverPreview();
    const playable=canPlay(item);
    playerDialog.querySelector('.player-controls').style.display=playable?'':'none';
    if(!playable){
      fullReturnFocus=document.activeElement;
      lockPage();
      player.poster=item.poster;
      player.classList.toggle('is-portrait',Boolean(item.portrait));
      document.getElementById('player-title').textContent=item.title;
      document.getElementById('player-description').textContent='作品封面';
      setStatus('作品视频已独立存放，此展示包保留封面和制作看板。');
      playerDialog.showModal();
      document.getElementById('player-close').focus();
      return;
    }
    fullReturnFocus=document.activeElement;
    activeItem=item;
    pendingTime=Number.isFinite(startTime)?startTime:times.get(item.id)??0;
    lockPage();
    player.pause();
    document.getElementById('player-title').textContent=item.title;
    document.getElementById('player-description').textContent=`${item.categoryLabel} · 完整成片`;
    player.classList.toggle('is-portrait',Boolean(item.portrait));
    player.poster=item.poster;
    player.muted=false;player.defaultMuted=false;player.loop=false;player.volume=Number(volume.value);
    useOriginal=item.mobileSource ? !mobile : hasQualityChoice(item) && preferOriginal;
    progress.max=String(item.duration);
    setVideoSource();
    document.getElementById('player-current').textContent=timeLabel(pendingTime);
    document.getElementById('player-duration').textContent=timeLabel(item.duration);
    playerDialog.showModal();
    document.getElementById('player-close').focus();
    playActive();
  }
  archive.addEventListener('close',()=>{
    if(playerDialog.open)playerDialog.close();
    stopHoverPreview();
    grid.replaceChildren();
    unlockPage();
    if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
  });
  playerDialog.addEventListener('close',()=>{
    playerToken++;
    tryingToPlay=false;stopStartupTimer();
    if(activeItem&&player.readyState>=1)times.set(activeItem.id,player.currentTime);
    player.pause();player.removeAttribute('src');player.load();setStatus('');
    activeItem=null;pendingTime=0;scrubbing=false;
    unlockPage();
    if(fullReturnFocus?.isConnected)fullReturnFocus.focus({preventScroll:true});
  });
  document.getElementById('archive-close').addEventListener('click',()=>archive.close());
  document.getElementById('player-close').addEventListener('click',()=>playerDialog.close());
  [archive,playerDialog].forEach(dialog=>dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const rect=dialog.getBoundingClientRect();
    if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();
  }));
  player.addEventListener('loadedmetadata',()=>{
    if(!activeItem||!playerDialog.open)return;
    const target=Math.max(0,Math.min(pendingTime,player.duration-.08));
    if (target > .05) player.currentTime=target;
    progress.disabled=false;progress.max=String(player.duration);progress.value=String(target);
    document.getElementById('player-duration').textContent=timeLabel(player.duration);
  });
  player.addEventListener('playing',()=>{stopStartupTimer();setStatus('');playButton.textContent='暂停';});
  player.addEventListener('pause',()=>{playButton.textContent='播放';});
  player.addEventListener('waiting',()=>{
    if(!playerDialog.open||!tryingToPlay||scrubbing)return;
    if(!bufferNotice) bufferNotice=setTimeout(()=>{
      bufferNotice=0;
      if (playerDialog.open && tryingToPlay && player.readyState < 3) setStatus('正在缓冲…');
    },450);
    watchStartup();
  });
  player.addEventListener('canplay',()=>{if(playerDialog.open&&!tryingToPlay)setStatus('');});
  player.addEventListener('error',()=>{
    if(!activeItem||!playerDialog.open||!player.error)return;
    tryingToPlay=false;
    stopStartupTimer();
    const message = !hasQualityChoice(activeItem) ? '视频无法加载，请点击重试视频。'
      : useOriginal ? '视频无法加载，可切换流畅版。' : '视频无法加载，可重试或切换画质。';
    setStatus(message,true);
  });
  player.addEventListener('volumechange',()=>{muteButton.textContent=player.muted||player.volume===0?'开启声音':'静音';muteButton.setAttribute('aria-pressed',String(player.muted));});
  player.addEventListener('timeupdate',()=>{
    if(!playerDialog.open)return;
    if(!scrubbing)progress.value=String(player.currentTime);
    document.getElementById('player-current').textContent=timeLabel(player.currentTime);
    progress.setAttribute('aria-valuetext',`${timeLabel(player.currentTime)} / ${timeLabel(player.duration||0)}`);
  });
  playButton.addEventListener('click',()=>{
    if(player.paused)playActive();
    else {tryingToPlay=false;stopStartupTimer();setStatus('');player.pause();}
  });
  muteButton.addEventListener('click',()=>{player.muted=!player.muted;});
  volume.addEventListener('input',()=>{player.volume=Number(volume.value);player.muted=player.volume===0;});
  progress.addEventListener('pointerdown',()=>{scrubbing=true;scrubWasPlaying=!player.paused;player.pause();});
  progress.addEventListener('input',()=>{
    pendingTime=Number(progress.value);
    if(player.readyState>=1)player.currentTime=pendingTime;
    document.getElementById('player-current').textContent=timeLabel(pendingTime);
  });
  function finishScrub(){if(!scrubbing)return;scrubbing=false;if(scrubWasPlaying&&playerDialog.open)playActive();}
  progress.addEventListener('change',finishScrub);progress.addEventListener('pointerup',finishScrub);progress.addEventListener('pointercancel',finishScrub);
  document.getElementById('player-retry').addEventListener('click',()=>{
    if(!activeItem)return;
    pendingTime=player.currentTime||pendingTime;
    setVideoSource();
    playActive();
  });
  qualityButton.addEventListener('click',()=>{
    if(!activeItem||!hasQualityChoice(activeItem))return;
    const resume = tryingToPlay && !player.ended;
    if(player.readyState>=1)pendingTime=player.currentTime;
    useOriginal=!useOriginal;
    setVideoSource();
    if(resume)playActive();
  });
  document.getElementById('player-fullscreen').addEventListener('click',()=>{
    if(document.fullscreenElement){document.exitFullscreen().catch(()=>{});return;}
    if(playerDialog.requestFullscreen)playerDialog.requestFullscreen().catch(()=>setStatus('当前浏览器不支持全屏，仍可在大窗观看。'));
    else if(player.webkitEnterFullscreen)player.webkitEnterFullscreen();
  });
  document.getElementById('game-link').href=data.gameUrl;
  const tabs=document.getElementById('category-tabs');
  categories.forEach(entry=>{
    const tab=document.createElement('button');tab.type='button';tab.dataset.categoryTab=entry.id;tab.textContent=entry.name;tab.setAttribute('aria-pressed','false');tab.addEventListener('click',()=>selectCategory(entry.id));tabs.append(tab);
  });
  window.DYPortfolio = Object.freeze({categories, openArchive, openPlayer, canPlay, lockPage, unlockPage, bindHoverPreview, stopHoverPreview});
  if(new URLSearchParams(location.search).get('view')==='yiyebianlao'){
    requestAnimationFrame(()=>{if(!mobileLayout.portrait)openArchive('vertical-drama');});
  }
  document.getElementById('archive-total').textContent=`${items.length} 部影像 · ${categories.length} 个分类 · 1 个可玩作品`;
  document.querySelectorAll('[data-open-about]').forEach(button=>button.addEventListener('click',()=>{
    returnFocus=document.activeElement;lockPage();aboutDialog.showModal();document.getElementById('about-close').focus();
  }));
  document.getElementById('about-close').addEventListener('click',()=>aboutDialog.close());
  aboutDialog.addEventListener('close',()=>{unlockPage();if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});});
  document.querySelectorAll('.cta,.game-link').forEach(button=>bindPointerMotion(button,(x,y)=>'translate('+(x*.1)+'px,'+(y*.1)+'px)'));
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){stopHoverPreview();resetPointerMotion?.();player.pause();}
  });
  reduce.addEventListener('change',()=>{stopHoverPreview();resetPointerMotion?.();});
  fine.addEventListener('change',()=>{if(!fine.matches)resetPointerMotion?.();});
})();
