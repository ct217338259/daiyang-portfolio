
'use strict';
(() => {
  const scene=document.getElementById('portfolio');
  const heading=scene.querySelector('.folder-scene-heading');
  const video=document.getElementById('main-video');
  const chapterNumber=scene.querySelector('.folder-scene-number');
  const chapterSlash=scene.querySelector('.folder-scene-slash');
  let markLayout='';
  const dialog=document.getElementById('folder-dialog');
  const mover=document.getElementById('folder-mover');
  const trigger=document.getElementById('folder-trigger');
  const home=document.getElementById('folder-home');
  const portal=document.getElementById('folder-portal');
  const closeButton=document.getElementById('folder-close');
  const categoryGrid=document.getElementById('folder-categories');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const model=window.DY_SCROLL,portfolio=window.DYPortfolio,data=window.DY_PORTFOLIO;
  const stories=[...document.querySelectorAll('.story')];
  const categories=[
    {id:'anime',title:'动漫',english:'ANIME',note:'CHARACTER / NARRATIVE',subtitle:'角色、情绪与镜头叙事',cover:'anime-04'},
    {id:'realistic',title:'仿真人',english:'HUMAN',note:'PORTRAIT / BRAND FILM',subtitle:'人物表现与品牌影像',cover:'realistic-01'},
    {id:'interactive',title:'游戏选关',english:'PLAY',note:'STORY / INTERACTION',subtitle:'选择你的故事 · 可直接游玩',cover:'interactive-05'},
    {id:'live',title:'实拍合成',english:'HYBRID',note:'LIVE ACTION / VFX',subtitle:'让现实与想象同框',cover:'live-01'},
    {id:'vertical-drama',title:'竖屏海外短剧',english:'DRAMA',note:'VERTICAL SERIES',subtitle:'《一夜变老》 · 精选分集',coverImage:data.seriesCover}
  ];
  let lastStory='',currentProgress=0,closing=false,closeTimer=0,openingFrame=0,restoredFocus=null,folderOrigin=null;
  categories.forEach((entry,index)=>{
    const cover=entry.coverImage||data.items.find(work=>work.id===entry.cover).poster;
    const count=data.items.filter(work=>work.category===entry.id).length;
    const unit=entry.id==='vertical-drama'?'集成片':'部作品';
    const button=document.createElement('button');
    button.type='button';button.className='folder-category';button.dataset.folderCategory=entry.id;
    button.style.setProperty('--card-order',index);button.style.setProperty('--card-angle',`${[-5,-2,0,2,5][index]}deg`);
    button.setAttribute('aria-label',`${entry.title}，${count} ${unit}${entry.id==='interactive'?'及可玩游戏':''}`);
    const img=document.createElement('img');img.dataset.cover=cover;img.alt='';img.decoding='async';img.width=720;img.height=720;
    const picture=document.createElement('span');picture.className='folder-card-picture';picture.append(img);
    const caption=document.createElement('span');caption.className='folder-card-caption';
    const title=document.createElement('strong');title.textContent=entry.title;
    title.className='folder-card-title';
    const headline=document.createElement('span');headline.className='folder-card-type';headline.setAttribute('aria-hidden','true');
    const number=document.createElement('span');number.className='folder-card-index';number.textContent=String(index+1).padStart(2,'0');
    const english=document.createElement('span');english.className='folder-card-english';english.textContent=entry.english;
    headline.append(number,english);
    const note=document.createElement('span');note.className='folder-card-note';note.textContent=entry.note;
    const subtitle=document.createElement('span');subtitle.textContent=entry.subtitle;
    const meta=document.createElement('small');meta.textContent=`${count} ${unit}${entry.id==='interactive'?' + 可玩游戏':''}  ↗`;
    subtitle.className='folder-card-description';
    caption.append(title,headline,note,subtitle,meta);button.append(picture,caption);
    button.addEventListener('click',()=>portfolio.openArchive(entry.id));categoryGrid.append(button);
  });
  function layoutArchiveMark(w,h,headerBottom,mobile,videoTop,videoHeight) {
    if(!chapterNumber||!chapterSlash)return;
    const layout=[w,h,headerBottom,videoTop,videoHeight].join(':');
    if(layout===markLayout)return;
    markLayout=layout;
    const originalWidth=mobile?w*.38:Math.min(w*.401,h*.72);
    const topLimit=headerBottom+8;
    // Align the number's lower edge just above the seated pose in the video.
    const numberBottom=videoTop+videoHeight*.395-12;
    const width=Math.min(originalWidth,Math.max(0,numberBottom-topLimit)*670/318);
    const scale=width/670;
    const top=numberBottom-318*scale;
    const rightEdge=w*(mobile?.92:.929)-(originalWidth-width)/2;
    chapterNumber.setAttribute('x',rightEdge-width);
    chapterNumber.setAttribute('y',top);
    chapterNumber.setAttribute('width',width);
    chapterNumber.setAttribute('height',318*scale);

    const edge=w+1;
    const slashTop=top+94*scale;
    const slashBottom=slashTop+244*scale;
    const maxExtension=Math.max(0,(slashTop+128*scale-headerBottom-10)*136/116);
    const slashLeft=Math.max(rightEdge-148*scale,edge-268*scale-maxExtension);
    const extension=edge-(slashLeft+268*scale);
    const upperEdge=slashTop-extension*244/268;
    const lowerEdge=slashTop+128*scale-extension*116/136;
    chapterSlash.setAttribute('d',width>0
      ? 'M'+slashLeft+' '+slashBottom+'L'+edge+' '+upperEdge+'V'+lowerEdge+'L'+(slashLeft+132*scale)+' '+slashBottom+'Z'
      : '');
  }
  const header=document.querySelector('.header'),footer=document.querySelector('.footer');
  let folderGeometry,placementKey;
  const placementObserver=new ResizeObserver(()=>{folderGeometry=null;});
  [mover,header,footer,heading].forEach(element=>placementObserver.observe(element));
  function setFolderStyle(element,key,value){
    if(element.style.getPropertyValue(key)!==value)element.style.setProperty(key,value);
  }
  function placeFolder(open) {
    if(window.DYMobileLayout?.matches){
      if(!open)setFolderStyle(scene,'--folder-copy-opacity','1');
      return;
    }
    const w=window.innerWidth,h=window.innerHeight;
    const isInDialog=dialog.open,stage=document.body.dataset.workStage;
    const key=[w,h,open,isInDialog,stage,document.body.dataset.storyPhase,document.body.hasAttribute('data-folder-video-right')].join(':');
    if(!folderGeometry||placementKey!==key){
      placementKey=key;
      const width=mover.offsetWidth||Math.min(340,w*.72);
      folderGeometry={width,height:mover.offsetHeight||width*.68,
        gutter:parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gutter'))||24,
        header:header.getBoundingClientRect().bottom,footer:footer.getBoundingClientRect().top,
        heading:heading.getBoundingClientRect().bottom,video:video.getBoundingClientRect().left};
    }
    const {width:boxW,height:boxH,gutter}=folderGeometry;
    const mobile=w<=700,docked=['shen','dryer','effects'].includes(stage);
    const mainStory=document.body.classList.contains('main3-story');
    let x=open?(w-boxW)/2:docked?w-boxW-gutter:mobile?(w-boxW)/2:w*.10;
    const lift=dialog.open&&!open?model.sceneAt(currentProgress,reduce.matches).lift:0;
    let y=(open?h*(mobile?.81:.79)-boxH/2:docked?folderGeometry.header+20:h*(mobile?.72:mainStory?.70:.62)-boxH/2)+lift;
    if(!open&&!dialog.open){
      const footerTop=folderGeometry.footer;
      const edge=(boxH*Math.cos(Math.PI/36)+boxW*Math.sin(Math.PI/36)-boxH)/2;
      if(mobile&&!docked&&document.body.dataset.workStage==='folder'){
        y=Math.max(y,folderGeometry.heading+edge+8);
      }
      y=Math.min(y,footerTop-boxH-edge-12);
    }
    let safeScale=1;
    if(!open&&!dialog.open&&mainStory&&!docked){
      const bottom=folderGeometry.footer-16;
      const top=folderGeometry.heading+18;
      const footprint=boxH*Math.cos(Math.PI/36)+boxW*Math.sin(Math.PI/36);
      safeScale=Math.max(.25,Math.min(1,(bottom-top)/footprint));
      const half=footprint*safeScale/2;
      const center=Math.max(top+half,Math.min(bottom-half,y+boxH/2));
      y=center-boxH/2;
    }
    let scale=open?(mobile?.80:.86):safeScale,rotation=open?0:-5;
    if(!open&&!dialog.open&&mainStory){
      const vw=video.videoWidth||1920,vh=video.videoHeight||1104;
      const fit=Math.min(w/vw,h/vh);
      const originX=folderGeometry.video+(w-vw*fit)*.5,originY=(h-vh*fit)*.5;
      const startX=originX+vw*fit*.235,startY=originY+vh*fit*.815;
      const decodedTime=window.DYGalleryTimeline.state.decodedTime;
      const markReady=!docked&&decodedTime>=window.DYGalleryTimeline.folderStopTime-.025;
      scene.toggleAttribute('data-folder-mark-ready',markReady);
      if(markReady){
        layoutArchiveMark(w,h,folderGeometry.header,mobile,originY,vh*fit);
      }
      const amount=Math.max(0,Math.min(1,(decodedTime-9.8)/.8)),blend=amount*amount*(3-2*amount);
      const startScale=Math.max(.2,Math.min(1.1,vw*fit*.21/boxW));
      x=(startX-boxW/2)*(1-blend)+x*blend;y=(startY-boxH/2)*(1-blend)+y*blend;
      scale=startScale+(safeScale-startScale)*blend;rotation=-5*blend;
      setFolderStyle(scene,'--folder-copy-opacity',String(Math.max(0,Math.min(1,(decodedTime-9.8)/.5))));
    }
    setFolderStyle(mover,'--folder-x',`${Math.round(x)}px`);setFolderStyle(mover,'--folder-y',`${Math.round(y)}px`);
    setFolderStyle(mover,'--folder-scale',String(scale));setFolderStyle(mover,'--folder-rotation',`${rotation}deg`);
  }
  const introStory=document.getElementById('intro-story');
  let lastFolderFrame,lastReveal,lastLift,lastIntro;
  function updateScene(p) {
    if(document.body.dataset.overlay)return;
    currentProgress=p;
    const state=window.DYGalleryTimeline.sceneAt?.(p,reduce.matches)||model.sceneAt(p,reduce.matches);
    if(window.DYGalleryTimeline?.state.active&&!window.DYGalleryTimeline.sceneAt){state.phase='gallery';state.visible=false;state.reveal=0;state.story=null;state.intro=0;}
    const previousStage=document.body.dataset.workStage;
    window.DYSiteChapters?.update(p,state);
    // Restore the landscape footer before measuring the folder's safe bounds.
    // The preceding resume chapter hides it on short screens.
    if(document.body.dataset.storyPhase!==state.phase)document.body.dataset.storyPhase=state.phase;
    const folderFrame=window.DYGalleryTimeline.state.decodedTime;
    if(previousStage!==document.body.dataset.workStage||(state.phase==='folder'&&folderFrame!==lastFolderFrame))placeFolder(false);
    lastFolderFrame=folderFrame;
    window.DYResumeScene?.update(p);
    if(lastIntro!==state.intro){lastIntro=state.intro;introStory.style.opacity=String(state.intro);}
    if(lastReveal!==state.reveal){lastReveal=state.reveal;scene.style.opacity=String(state.reveal);}
    if(lastLift!==state.lift){lastLift=state.lift;scene.style.setProperty('--scene-lift',state.lift+'px');}
    if(scene.inert===state.visible){scene.inert=!state.visible;scene.setAttribute('aria-hidden',String(!state.visible));}
    if(state.story!==lastStory) {
      lastStory=state.story;
      stories.forEach(story=>{const active=story.id===state.story;story.classList.toggle('is-active',active);story.inert=!active;story.setAttribute('aria-hidden',String(!active));});
      document.querySelectorAll('[data-beat]').forEach(button=>{
        const chapter=state.phase==='folder'?1:p>=.86?2:state.phase==='resume'?0:-1;
        button.setAttribute('aria-current',String(Number(button.dataset.beat)===chapter));
      });
    }
  }
  function openFolder() {
    if(dialog.open||closing)return;
    categoryGrid.querySelectorAll('img[data-cover]:not([src])').forEach(img=>{img.src=img.dataset.cover;});
    const origin=mover.getBoundingClientRect();
    folderOrigin={x:(origin.left+origin.right)/2,y:(origin.top+origin.bottom)/2,width:mover.offsetWidth*(parseFloat(mover.style.getPropertyValue('--folder-scale'))||1),rotation:mover.style.getPropertyValue('--folder-rotation')||'-5deg'};
    mover.style.transition='none';
    restoredFocus=document.activeElement;portfolio.lockPage();portal.append(mover);scene.inert=true;dialog.showModal();
    trigger.setAttribute('aria-expanded','true');trigger.setAttribute('aria-label','收起作品文件夹');
    if(window.DYMobileLayout?.matches)portal.inert=true;
    document.body.classList.remove('folder-closing');document.body.classList.add('folder-focus');returnToOrigin();mover.getBoundingClientRect();mover.style.removeProperty('transition');
    openingFrame=requestAnimationFrame(()=>{openingFrame=0;if(!dialog.open||closing)return;dialog.classList.add('is-open');placeFolder(true);closeButton.focus({preventScroll:true});});
  }
  function returnToOrigin(){
    if(!folderOrigin){placeFolder(false);return;}
    // Keep the small docked folder's visual bounds while changing its layout size in the dialog.
    const width=mover.offsetWidth,height=mover.offsetHeight;
    mover.style.setProperty('--folder-x',`${folderOrigin.x-width/2}px`);mover.style.setProperty('--folder-y',`${folderOrigin.y-height/2}px`);
    mover.style.setProperty('--folder-scale',String(folderOrigin.width/width));mover.style.setProperty('--folder-rotation',folderOrigin.rotation);
  }
  function restoreFolder() {
    clearTimeout(closeTimer);cancelAnimationFrame(openingFrame);openingFrame=0;
    dialog.classList.remove('is-open');document.body.classList.remove('folder-focus','folder-closing');home.append(mover);portal.inert=false;
    trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-label','展开作品文件夹');
    closing=false;folderOrigin=null;placeFolder(false);portfolio.unlockPage();updateScene(currentProgress);
    if(restoredFocus?.isConnected)restoredFocus.focus({preventScroll:true});
  }
  function closeFolder() {
    if(!dialog.open||closing)return;
    closing=true;cancelAnimationFrame(openingFrame);openingFrame=0;categoryGrid.inert=true;
    dialog.classList.remove('is-open');document.body.classList.add('folder-closing');returnToOrigin();
    closeTimer=setTimeout(()=>dialog.close(),reduce.matches||window.DYMobileLayout?.matches?0:620);
  }
  trigger.addEventListener('click',()=>dialog.open?closeFolder():openFolder());closeButton.addEventListener('click',closeFolder);
  document.getElementById('folder-guide').addEventListener('click',openFolder);
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeFolder();});
  dialog.addEventListener('close',()=>{categoryGrid.inert=false;restoreFolder();});
  window.addEventListener('resize',()=>placeFolder(dialog.open&&!closing));
  reduce.addEventListener('change',()=>{placeFolder(dialog.open&&!closing);if(!dialog.open)updateScene(currentProgress);if(closing){clearTimeout(closeTimer);dialog.close();}});
  window.DYScrollScene={update:updateScene};placeFolder(false);
  const track=document.getElementById('scroll-track');updateScene(window.DYGalleryTimeline.read(window.scrollY-track.offsetTop));
})();
