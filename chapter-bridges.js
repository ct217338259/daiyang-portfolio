
'use strict';
// Scroll intent starts a bridge; the bridge owns its progress until arrival.
(() => {
  const video=document.getElementById('main-video'),timeline=window.DYGalleryTimeline;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const body=document.body;
  const intro=document.getElementById('intro-story'),resume=document.getElementById('resume-story');
  const folder=document.getElementById('portfolio');
  const clamp=n=>Math.max(0,Math.min(1,n)),ease=n=>1-Math.pow(1-clamp(n),3);
  const state={active:false,name:'',phase:'idle',from:0,to:0,blockedInputs:0,native:false};
  const history=[];
  let phaseAt=0,anchor=0,prepared=false,pending=false,fallback=false,playAt=0;
  let lastIntent=-Infinity,previousSource=0,quietUntil=0,completed=false,lastWrite=-Infinity;
  const wheelGestureGap=125;
  let touchY=null,touchStarted=false,inputKind='',lastWheel=-Infinity,lastWheelDelta=0;
  let galleryMix=null,blockUntil=0,gestureCount=0,playAttempt=0,outgoing=NaN,incoming=NaN;
  const scrollRange=timeline.distance;
  const sourceAtScroll=()=>clamp(scrollY/scrollRange())*(video.duration||14.6);
  function paint(from,to){
    const enteringResume=state.name==='intro-resume';
    const exit=enteringResume?intro:resume,entry=enteringResume?resume:folder;
    if(outgoing!==from){
      outgoing=from;exit.style.setProperty('--bridge-outgoing-opacity',String(from));
      exit.style.setProperty('--bridge-outgoing-y',(-14*(1-from))+'px');
    }
    if(incoming!==to){
      incoming=to;entry.style.setProperty('--bridge-incoming-opacity',String(to));
      entry.style.setProperty('--bridge-incoming-y',(12*(1-to))+'px');
    }
  }
  function phase(name,now){state.phase=name;phaseAt=now;body.dataset.bridgePhase=name;}
  function follow(time){scrollTo({top:timeline.timePosition(time),behavior:'instant'});}
  function release(now,guard=0){
    playAttempt++;
    video.pause();video.playbackRate=1;
    lastIntent=-Infinity;quietUntil=now+guard;completed=true;
    state.active=false;state.phase='idle';pending=false;galleryMix=null;
    delete body.dataset.autoBridge;delete body.dataset.bridgePhase;
  }
  function finish(now,reason='played'){
    follow(state.to);
    history.push({name:state.name,from:state.from,to:state.to,native:state.native,completedAt:now,reason});
    if(history.length>6)history.shift();
    previousSource=state.to;
    release(now,160);
  }
  function start(name,now=performance.now(),fromGesture=false){
    if(state.active||body.dataset.overlay)return false;
    const time=sourceAtScroll();
    state.active=true;state.name=name;state.native=false;state.blockedInputs=0;
    gestureCount=fromGesture?1:0;blockUntil=now+1000;outgoing=incoming=NaN;
    state.from=name==='intro-resume'?0:6;
    // Land on the 2022 education panel, or the docked clickable folder.
    state.to=name==='intro-resume'?3.6:timeline.folderStopTime;
    anchor=name==='intro-resume'?0:timeline.timePosition(Math.min(5.88,Math.max(5.72,time)));
    prepared=false;pending=false;fallback=false;lastWrite=-Infinity;
    body.dataset.autoBridge=name;paint(1,0);phase('preparing',now);
    video.pause();scrollTo({top:anchor,behavior:'instant'});
    if(reduce.matches){
      try{video.currentTime=state.to;}catch(_){}
      finish(now);
    }
    return true;
  }
  function startGalleryFade(towardGallery,now=performance.now(),fromGesture=false){
    if(state.active||body.dataset.overlay||video.readyState<1)return false;
    const folder=timeline.folderStopTime,gallery=timeline.galleryTime();
    gestureCount=fromGesture?1:0;blockUntil=now+1000;
    Object.assign(state,{
      active:true,name:towardGallery?'folder-gallery':'gallery-folder',
      from:towardGallery?folder:gallery,to:towardGallery?gallery:folder,native:false,blockedInputs:0
    });
    video.pause();
    if(reduce.matches){
      video.currentTime=state.to;
      finish(now);
      return true;
    }
    galleryMix=towardGallery?0:1;
    follow(state.from);
    if(Math.abs(video.currentTime-folder)>.008)video.currentTime=folder;
    phase('gallery-priming',now);
    return true;
  }
  function play(now){
    if(pending||fallback||document.hidden)return;
    pending=true;playAt=now;
    video.playbackRate=1;
    const attempt=++playAttempt;
    const promise=video.play();
    Promise.resolve(promise).then(()=>{
      if(attempt!==playAttempt)return;
      pending=false;
      if(!state.active||state.phase!=='playing'||body.dataset.overlay||document.hidden)video.pause();
      else state.native=true;
    }).catch(()=>{if(attempt!==playAttempt)return;pending=false;fallback=true;playAt=performance.now();});
  }
  function arrive(now){
    video.pause();
    if(Math.abs(video.currentTime-state.to)>.012){try{video.currentTime=state.to;}catch(_){}}
    follow(state.to);phase('arriving',now);paint(0,0);
    window.DYTextMotion?.enter(state.name==='intro-resume'?'resume-education':'folder');
  }
  function update(now){
    if(!state.active){
      const time=sourceAtScroll();
      if(inputKind==='scrollbar'&&now-lastIntent<3000&&!body.dataset.overlay){
        if(previousSource<.08&&time>.02){start('intro-resume',now);return;}
        if(previousSource>=3&&previousSource<6&&time>=6){start('resume-folder',now);return;}
      }
      previousSource=time;return;
    }
    if(body.dataset.overlay||document.hidden){video.pause();return;}
    if(state.phase==='gallery-priming'){
      follow(state.from);
      const frame=window.DYVideoSync?.snapshot();
      // At the seek boundary the decoder may present the preceding 60 fps frame.
      const dockedFrame=frame?.hasFrame&&Math.abs(frame.presentedTime-timeline.folderStopTime)<=1/60+.002;
      if(dockedFrame&&!video.seeking){
        phase('gallery-fading',now);
      }else if(video.error||now-phaseAt>1000){
        finish(now);
      }
      return;
    }
    if(state.phase==='gallery-fading'){
      follow(state.from);
      const progress=clamp((now-phaseAt)/500),mix=progress*progress*(3-2*progress);
      galleryMix=state.name==='folder-gallery'?mix:1-mix;
      if(progress===1)finish(now);
      return;
    }
    if(state.phase==='preparing'){
      scrollTo({top:anchor,behavior:'instant'});
      if(!prepared&&video.readyState>=1){
        const exitTime=state.name==='intro-resume'?0:Math.min(5.88,Math.max(5.72,sourceAtScroll()));
        try{video.currentTime=exitTime;prepared=true;}catch(_){}
      }
      if(prepared&&video.readyState>=2&&!video.seeking)phase('exiting',now);
      return;
    }
    if(state.phase==='exiting'){
      scrollTo({top:anchor,behavior:'instant'});
      const q=clamp((now-phaseAt)/300);paint(1-ease(q),0);
      if(q===1){
        try{video.currentTime=state.from;}catch(_){}
        follow(state.from);phase('priming',now);
      }
      return;
    }
    if(state.phase==='priming'){
      follow(state.from);
      if(video.readyState>=2&&!video.seeking&&Math.abs(video.currentTime-state.from)<.04){
        phase('playing',now);play(now);
      }
      return;
    }
    if(state.phase==='playing'){
      if(fallback){
        const time=Math.min(state.to,state.from+(now-playAt)/1000);
        if(now-lastWrite>=1000/30&&(!video.seeking||now-lastWrite>120)){
          try{video.currentTime=Math.round(time*60)/60;lastWrite=now;}catch(_){}
        }
      }else if(video.paused&&!pending)play(now);
      follow(Math.min(state.to,video.currentTime));
      if(video.currentTime>=state.to-.015)arrive(now);
      return;
    }
    if(state.phase==='arriving'){
      follow(state.to);const q=clamp((now-phaseAt)/760);paint(0,ease(q));
      if(q===1)finish(now);
    }
  }
  function navigationBridge(button){
    if(button.dataset.siteChapter==='resume')return 'intro-resume';
    if(button.dataset.siteChapter==='folder'||
      (Number(button.dataset.progress)===.5&&!button.classList.contains('skip-link')))return 'resume-folder';
    return '';
  }
  function goTo(button){
    const bridge=navigationBridge(button);
    if(!bridge||window.DYMobileLayout?.matches)return false;
    if(state.active)return state.name===bridge;
    const time=sourceAtScroll();
    return (bridge==='intro-resume'?time<.08:time>=3&&time<6)&&start(bridge);
  }
  function intent(event,delta,newGesture){
    if(body.dataset.overlay||!delta||window.DYMobileLayout?.matches)return;
    const now=performance.now();
    if(state.active){
      const direction=Math.sign(state.to-state.from);
      if(Math.sign(delta)!==direction){
        const rollback=state.name.includes('gallery')?timeline.timePosition(state.from):anchor;
        scrollTo({top:rollback,behavior:'instant'});
        release(now,160);
      }else if(galleryMix!==null&&(now>=blockUntil||(newGesture&&++gestureCount>=3))){
        finish(now,'skipped');
      }else{
        event.preventDefault();state.blockedInputs++;
      }
      return;
    }
    const time=sourceAtScroll();
    const next=time+delta/scrollRange()*(video.duration||14.6);
    const beginsIntro=delta>0&&time<.08;
    const beginsFolder=delta>0&&time>=3&&time<6.2&&next>=5.98;
    if(now<quietUntil&&!beginsIntro&&!beginsFolder)return;
    lastIntent=now;inputKind='gesture';
    if(beginsIntro){event.preventDefault();start('intro-resume',now,true);}
    else if(beginsFolder){event.preventDefault();start('resume-folder',now,true);}
    else if(delta>0&&time<timeline.galleryBoundary&&
      (time>=timeline.folderStopTime-.035||time>=9.25&&next>=timeline.galleryBoundary)){
      if(startGalleryFade(true,now,true))event.preventDefault();
    }else if(delta<0&&time>=timeline.galleryBoundary&&time<=timeline.galleryTime(.5)){
      if(startGalleryFade(false,now,true))event.preventDefault();
    }else if(delta<0&&time>timeline.galleryTime(.5)&&time<timeline.segments.at(-1).from&&next<timeline.galleryBoundary){
      event.preventDefault();follow(timeline.galleryTime());
    }
  }
  window.addEventListener('wheel',e=>{
    const mode=e.deltaMode,dy=e.deltaY;
    if(e.ctrlKey||!dy||Math.abs(e.deltaX)>Math.abs(dy))return;
    // A trackpad swipe emits a burst of pixel-mode events, including momentum.
    const gap=e.timeStamp-lastWheel;
    // Repeated large, equal steps can also be individual mouse-wheel notches.
    const wheelStep=gap>=45&&Math.abs(dy)>=100&&dy===lastWheelDelta;
    const newGesture=mode!==0||gap>=wheelGestureGap||wheelStep;
    lastWheel=e.timeStamp;
    lastWheelDelta=dy;
    intent(e,dy*(mode===1?16:mode===2?innerHeight:1),newGesture);
  },{capture:true,passive:window.DYMobileMedia.matches});
  window.addEventListener('touchstart',e=>{touchY=e.touches[0]?.clientY??null;touchStarted=false;},{passive:true});
  window.addEventListener('touchmove',e=>{
    if(touchY===null)return;
    const y=e.touches[0]?.clientY??touchY,delta=touchY-y;
    if(delta){intent(e,delta,!touchStarted);touchStarted=true;}
    touchY=y;
  },{capture:true,passive:window.DYMobileMedia.matches});
  for(const type of ['touchend','touchcancel'])window.addEventListener(type,()=>{touchY=null;},{passive:true});
  window.addEventListener('keydown',e=>{
    if(e.target.closest('input,textarea,select,button,a,[contenteditable=true]'))return;
    const delta={ArrowDown:80,PageDown:innerHeight*.85,' ':innerHeight*.85,ArrowUp:-80,PageUp:-innerHeight*.85}[e.key];
    if(delta)intent(e,delta,!e.repeat);
  },{capture:true});
  window.addEventListener('pointerdown',e=>{if(e.clientX>innerWidth-22){lastIntent=performance.now();inputKind='scrollbar';}},{passive:true});
  window.addEventListener('click',e=>{
    if(!state.active)return;
    const target=e.target.closest('[data-progress],[data-gallery-go],.resume-stop,.journey-card-next');
    if(!target)return;
    if(navigationBridge(target)===state.name)return;
    release(performance.now(),100);
    inputKind='';
  },{capture:true});
  window.DYChapterBridges=Object.freeze({
    get active(){return state.active;},
    get galleryMix(){return galleryMix;},
    get forceMain(){return state.active&&['priming','playing','arriving'].includes(state.phase);},
    goTo,
    goGallery:()=>!window.DYMobileLayout?.matches&&timeline.state.phase==='folder'&&startGalleryFade(true),
    update,
    consumeCompletion(){const value=completed;completed=false;return value;},
    snapshot:()=>({...state,mediaTime:video.currentTime,history:[...history]})
  });
})();
