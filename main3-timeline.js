
"use strict";
// Physical page progress owns video time; semantic progress owns existing UI.
(() => {
  const clamp=n=>Math.max(0,Math.min(1,n));
  // Frame 670 is the settled chair pose used for the folder landing.
  const folderStopTime=670/60,folderDockTime=10.6;
  const galleryBoundary=11.2,galleryStart=11.85;
  let duration=14.6;
  const segments=[
    {id:'opening',from:0,to:3,phase:'transition'},
    {id:'resume',from:3,to:6,phase:'resume'},
    {id:'throw',from:6,to:9.25,phase:'transition'},
    {id:'folder',from:9.25,to:galleryBoundary,phase:'folder'},
    {id:'gallery',from:galleryBoundary,to:duration*.98,phase:'gallery'},
    {id:'contact',from:duration*.98,to:duration,phase:'contact'}
  ];
  const state={active:false,local:0,physical:0,phase:'intro',targetPhase:'intro',mediaTime:0,decodedTime:0,segment:'opening',handoff:0,cut:false,folderOpacity:0,galleryReveal:0,galleryBacking:0,crossfading:false};
  const get=id=>segments.find(s=>s.id===id);
  const scrollTrack=document.getElementById('scroll-track');
  let scrollRange=1,trackTop=0;
  function measureRange(){scrollRange=Math.max(1,scrollTrack.offsetHeight-innerHeight);trackTop=scrollTrack.offsetTop;}
  const distance=()=>scrollRange;
  const trackOffset=()=>trackTop;
  new ResizeObserver(measureRange).observe(scrollTrack);
  window.addEventListener('resize',measureRange,{passive:true});
  function configure(value){duration=value;get('gallery').to=value*.98;get('contact').from=value*.98;get('contact').to=value;scrollTrack.style.setProperty('--duration',String(value));measureRange();}
  function semantic(s,local){
    if(s.id==='gallery')return .555+local*.4249;
    if(s.id==='folder')return .444+local*.1109;
    if(s.id==='resume')return .018+local*.4259;
    if(s.id==='contact')return .98+local*.02;
    return .445;
  }
  function read(y){
    state.physical=clamp(y/distance());
    const time=state.physical*duration,s=segments.find(s=>time<s.to)||get('contact');
    const local=clamp((time-s.from)/(s.to-s.from));
    if(state.segment!==s.id&&Math.abs(time-state.mediaTime)>1.5)state.cut=true;
    state.segment=s.id;state.mediaTime=time;state.targetPhase=y<=0?'intro':s.phase;
    state.phase=state.targetPhase;state.active=s.id==='gallery';state.local=s.id==='gallery'?local:0;
    return y<=0?0:semantic(s,local);
  }
  function timePosition(seconds){return clamp(seconds/duration)*distance();}
  function position(p){
    if(p<=0)return 0;
    if(p===.50)return timePosition(folderStopTime);
    const id=p<.444?'resume':p<.555?'folder':p<.98?'gallery':'contact',s=get(id);
    const local=id==='resume'?clamp((p-.018)/.4259):id==='folder'?clamp((p-.444)/.1109):id==='gallery'?clamp((p-.555)/.4249):clamp((p-.98)/.02);
    return timePosition(s.from+(s.to-s.from)*local);
  }
  function galleryTime(index=0){return galleryStart+(get('gallery').to-galleryStart)*(.035+clamp(index/13)*.93);}
  function galleryPosition(index=0){return timePosition(galleryTime(index));}
  function mediaProgress(){return state.physical;}
  function consumeCut(){const cut=state.cut;state.cut=false;return cut;}
  function sceneProgress(actualProgress,p,galleryMix=null){
    const decodedTime=clamp(actualProgress)*duration;
    const time=state.targetPhase==='resume'&&!window.DYChapterBridges?.active?state.mediaTime:decodedTime;
    const s=segments.find(s=>time<s.to)||get('contact');
    const folderBridge=document.body.dataset.autoBridge==='resume-folder'&&window.DYChapterBridges.forceMain;
    // The throw and folder share one video position from the start of the shot.
    const rightAligned=p>0&&state.targetPhase!=='contact'&&
      (galleryMix!==null||state.targetPhase!=='gallery'&&(folderBridge||s.id==='throw'||s.id==='folder'));
    document.body.toggleAttribute('data-folder-video-right',rightAligned);
    if(p===0){state.active=false;state.phase='intro';state.handoff=0;state.folderOpacity=0;state.galleryReveal=0;state.galleryBacking=0;state.crossfading=false;if(document.body.dataset.main3Handoff!=='false')document.body.dataset.main3Handoff='false';return 0;}
    if(state.targetPhase==='contact'){state.active=false;state.phase='contact';state.handoff=0;state.folderOpacity=0;state.galleryReveal=0;state.galleryBacking=0;state.crossfading=false;if(document.body.dataset.main3Handoff!=='false')document.body.dataset.main3Handoff='false';if(document.body.dataset.mediaLayout!=='contact')document.body.dataset.mediaLayout='contact';return p;}
    state.decodedTime=decodedTime;
    const handoff=String(time>=9&&time<folderDockTime);
    if(document.body.dataset.main3Handoff!==handoff)document.body.dataset.main3Handoff=handoff;
    if(document.body.dataset.mediaLayout!=='overview')document.body.dataset.mediaLayout='overview';
    // Composite the whole gallery over an intact folder shot, with one fade clock.
    if(galleryMix!==null){
      state.active=true;state.local=.035;state.crossfading=true;
      state.phase=galleryMix<.5?'folder':'gallery';
      state.galleryReveal=state.galleryBacking=galleryMix;
      state.handoff=state.folderOpacity=1;
      return .50;
    }
    if(state.targetPhase==='gallery'){
      state.active=true;state.crossfading=false;state.phase='gallery';
      state.galleryReveal=state.galleryBacking=1;state.handoff=state.folderOpacity=0;
      state.local=clamp((state.mediaTime-galleryStart)/(get('gallery').to-galleryStart));
      return p;
    }
    state.active=false;state.crossfading=false;
    state.galleryReveal=state.galleryBacking=0;
    state.phase=s.phase;
    state.handoff=time>=9.25&&time<galleryBoundary?clamp((time-9.25)/.1):0;
    state.folderOpacity=state.handoff;
    return semantic(s,clamp((time-s.from)/(s.to-s.from)));
  }
  function sceneAt(p){const phase=state.phase;return {progress:p,phase,visible:!state.crossfading&&state.folderOpacity>.45,reveal:state.folderOpacity,story:phase==='intro'?'intro-story':phase==='contact'?'outro-story':null,intro:phase==='intro'?1:0,lift:0};}
  configure(duration);
  window.DYGalleryTimeline={state,configure,measureRange,read,distance,trackOffset,position,galleryPosition,galleryTime,galleryBoundary,mediaProgress,sceneProgress,sceneAt,timePosition,consumeCut,segments,folderStopTime,contactStart:.98};
})();
