
'use strict';
(() => {
  const stops=[...document.querySelectorAll('[data-site-chapter]')];
  const scrim=document.querySelector('.scrim');
  const heading=document.querySelector('.folder-scene-heading');
  const pillNav=document.querySelector('.pill-nav');
  const track=pillNav.querySelector('.pill-nav-track');
  const toggle=pillNav.querySelector('.pill-nav-toggle');
  const tabs=[...track.querySelectorAll('button')];
  const compact=matchMedia('(max-width: 768px)');
  const mirrorMotion=matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let hoverTab=null, paintedTab=null;
  function paintPill(){
    if(compact.matches)return;
    const focused=track.querySelector('button:focus-visible');
    const target=hoverTab||focused||track.querySelector('[aria-current="true"]');
    if(!target)return;
    if(paintedTab!==target){
      paintedTab?.classList.remove('is-pill-target');
      target.classList.add('is-pill-target');
      paintedTab=target;
    }
    track.style.setProperty('--pill-x',`${target.offsetLeft}px`);
    track.style.setProperty('--pill-width',`${target.offsetWidth}px`);
  }
  function closeMenu(restoreFocus=false){
    if(toggle.getAttribute('aria-expanded')!=='true')return;
    toggle.setAttribute('aria-expanded','false');
    if(restoreFocus)toggle.focus();
  }
  toggle.addEventListener('click',()=>{
    if(toggle.getAttribute('aria-expanded')==='true')closeMenu();
    else toggle.setAttribute('aria-expanded','true');
  });
  tabs.forEach(tab=>{
    tab.addEventListener('pointerenter',event=>{
      if(event.pointerType==='touch')return;
      hoverTab=tab;paintPill();
    });
    tab.addEventListener('click',()=>closeMenu(true));
  });
  function resetRim(){
    track.style.removeProperty('--rim-x');
    track.style.removeProperty('--rim-y');
  }
  track.addEventListener('pointermove',event=>{
    if(compact.matches||!mirrorMotion.matches||event.pointerType==='touch')return;
    const rect=track.getBoundingClientRect();
    const x=event.clientX-rect.left,y=event.clientY-rect.top;
    // The capsule is wide, so its nearest straight edge is usually top or bottom.
    track.style.setProperty('--rim-x',`${x}px`);
    track.style.setProperty('--rim-y',y<rect.height/2?'0%':'100%');
  });
  track.addEventListener('pointerleave',()=>{hoverTab=null;resetRim();paintPill();});
  mirrorMotion.addEventListener('change',resetRim);
  track.addEventListener('focusin',paintPill);
  track.addEventListener('focusout',()=>requestAnimationFrame(paintPill));
  document.addEventListener('pointerdown',event=>{if(!pillNav.contains(event.target))closeMenu();});
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true')closeMenu(true);
  });
  compact.addEventListener('change',()=>{hoverTab=null;resetRim();closeMenu();paintPill();});
  new ResizeObserver(paintPill).observe(track);
  paintPill();
  let lastPhase='',lastShade=-1;
  function update(p,state){
    if(document.body.dataset.overlay)return;
    const phase=state.phase;
    const blend=window.DYGalleryTimeline.state.galleryBacking||0;
    const shade=window.DYGalleryTimeline.state.crossfading?.28-.08*blend:phase==='intro'?.10:phase==='resume'?.30:phase==='folder'?.28:phase==='gallery'?.20:.24;
    if(shade!==lastShade){lastShade=shade;scrim.style.setProperty('--site-shade',String(shade));}
    if(phase!==lastPhase){
      lastPhase=phase;document.body.dataset.siteChapter=phase;
      stops.forEach(button=>button.setAttribute('aria-current',String(button.dataset.siteChapter===phase)));
      paintPill();
    }
    const stage=state.reveal>.001?'folder':'none';
    if(document.body.dataset.workStage!==stage)document.body.dataset.workStage=stage;
    if(heading.inert===state.visible){heading.inert=!state.visible;heading.setAttribute('aria-hidden',String(heading.inert));}
  }
  window.DYSiteChapters=Object.freeze({update});
})();
