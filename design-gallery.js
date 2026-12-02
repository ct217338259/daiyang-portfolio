
'use strict';
(() => {
  const data=window.DY_DESIGNS, timeline=window.DYGalleryTimeline;
  const root=document.getElementById('design-gallery'),deck=document.getElementById('gallery-deck');
  const categoryNav=document.getElementById('gallery-categories');
  const detail=document.getElementById('design-detail'),zoom=document.getElementById('design-zoom');
  const mobile=window.DYMobileLayout.matches;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pad=n=>String(n).padStart(2,'0');
  let current=0,detailIndex=0,position=0,active=false,lastTime=0,lastCategory=-1,restoreFocus=null,pushed=false,drag=null,swipeIndex=0;
  const src=item=>item.full||`media/designs/${item.id}.png`;
  const buttons=data.categories.map((cat,i)=>{
    const b=document.createElement('button');b.type='button';b.innerHTML=`<small>${pad(i+1)}</small>${esc(cat.zh)}<small>02</small>`;
    b.addEventListener('click',()=>go(i*2));categoryNav.append(b);return b;
  });
  const cards=data.items.map((item,i)=>{
    const b=document.createElement('button');b.type='button';b.className='gallery-card'+(item.ratio<1?' is-portrait':'');b.dataset.design=item.id;b.setAttribute('aria-label',`${item.title}，查看作品详情`);
    b.innerHTML=`<img data-preview="${esc(item.preview||`media/designs/${item.id}-preview.webp`)}" draggable="false" alt="${esc(item.title)}完整设计图" decoding="async"><span class="gallery-card-caption"><strong>${esc(item.title)}</strong><span>VIEW / 查看 ↗</span></span>`;
    b.hidden=true;b.inert=true;b.tabIndex=-1;b.setAttribute('aria-current','false');
    b.addEventListener('click',()=>{if(performance.now()-(deck._dragEnd||0)<250)return;open(i);});deck.append(b);return b;
  });
  function warmPreview(i){
    const img=cards[i]?.firstElementChild;
    if(!img||img.hasAttribute('src'))return;
    img.src=img.dataset.preview;
    img.decode().catch(()=>{});
  }
  // Observe the gallery boundary in the document, since the gallery itself is fixed.
  const scrollTrack=document.getElementById('scroll-track');
  const preloadMarker=document.createElement('span');
  preloadMarker.className='gallery-preload-marker';
  preloadMarker.setAttribute('aria-hidden','true');
  scrollTrack.append(preloadMarker);
  let previewObserver,warmupStarted=false,lastMarkerHeight;
  function updatePreloadMarker(){
    if(warmupStarted)return;
    preloadMarker.style.top=timeline.timePosition(timeline.galleryBoundary)+'px';
    if(innerHeight===lastMarkerHeight)return;
    lastMarkerHeight=innerHeight;
    previewObserver?.disconnect();
    const margin=Math.round(innerHeight*1.5)+'px';
    previewObserver=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return;
      warmupStarted=true;previewObserver.disconnect();markerResize.disconnect();
      for(let i=0;i<4;i++)warmPreview(i);
    },{rootMargin:margin+' 0px'});
    previewObserver.observe(preloadMarker);
  }
  const markerResize=new ResizeObserver(updatePreloadMarker);
  markerResize.observe(scrollTrack);
  updatePreloadMarker();
  const clampIndex=index=>Math.max(0,Math.min(cards.length-1,index));
  function go(index,instant=false){
    if(window.DYMobileLayout.portrait)return;
    const target=clampIndex(index);
    if(mobile){
      swipeIndex=target;
      if(active)return;
    }
    scrollTo({top:timeline.galleryPosition(target),behavior:instant||reduce.matches||mobile?'instant':'smooth'});
  }
  if(mobile)document.querySelector('.gallery-input-hint').textContent='左右滑动 · 点击查看';
  document.querySelectorAll('[data-gallery-go]').forEach(b=>b.addEventListener('click',()=>{
    if(!window.DYChapterBridges?.goGallery())go(0);
  }));
  document.getElementById('gallery-prev').addEventListener('click',()=>go(current-1));
  document.getElementById('gallery-next').addEventListener('click',()=>go(current+1));
  document.getElementById('gallery-leave').addEventListener('click',()=>scrollTo({top:timeline.position(1),behavior:reduce.matches?'instant':'smooth'}));
  const caption=cards[0].querySelector('.gallery-card-caption');
  const count=document.getElementById('gallery-count');
  const prev=document.getElementById('gallery-prev'),nextButton=document.getElementById('gallery-next');
  let paintedPosition,paintedIndex=-1,widthDirty=true,cardWidth=0;
  let lastBacking,lastContentReveal,lastCrossfade,lastInteractive;
  const sizeObserver=new ResizeObserver(()=>{widthDirty=true;});
  sizeObserver.observe(deck);sizeObserver.observe(caption);
  function paint(){
    if(position===paintedPosition&&current===paintedIndex&&!widthDirty)return;
    paintedPosition=position;
    const width=innerWidth,small=width<600;
    if(widthDirty||data.items[paintedIndex]?.ratio!==data.items[current]?.ratio){
      widthDirty=false;
      const ratio=data.items[current]?.ratio||1672/941;
      const nextWidth=Math.max(40,Math.min(width*(small?.84:.65),(deck.clientHeight-caption.offsetHeight-24)*ratio,1200));
      if(nextWidth!==cardWidth){cardWidth=nextWidth;deck.style.setProperty('--card-width',cardWidth+'px');}
    }
    const group=Math.floor(current/2),cat=data.categories[group];
    if(group!==lastCategory){
      lastCategory=group;buttons.forEach((b,i)=>b.setAttribute('aria-current',String(i===group)));
      const b=buttons[group];categoryNav.scrollTo({left:b.offsetLeft-categoryNav.offsetLeft-(categoryNav.clientWidth-b.offsetWidth)/2,behavior:reduce.matches?'instant':'smooth'});
      document.getElementById('gallery-category-title').innerHTML=`${cat.en}<span>/ ${cat.zh}</span>`;
      document.getElementById('gallery-category-intro').textContent=cat.intro;
    }
    if(paintedIndex!==current){
      const old=cards[paintedIndex];
      old?.classList.remove('is-current');old?.setAttribute('aria-current','false');
      count.firstChild.nodeValue=pad(current+1)+' ';
      prev.disabled=current===0;nextButton.disabled=current===cards.length-1;
      cards[current].classList.add('is-current');cards[current].setAttribute('aria-current','true');
      paintedIndex=current;
    }
    cards.forEach((card,i)=>{
      const d=i-position,abs=Math.abs(d),near=abs<2.5;
      if(abs<3.5)warmPreview(i);
      if(card.hidden===near){
        card.hidden=!near;card.inert=!near||!active;card.tabIndex=near?0:-1;
      }
      if(!near)return;
      const opacity=String(Math.round(Math.min(1,(2.5-abs)*.8)*10000)/10000);
      const z=String(20-Math.round(abs*5));
      const transform='translate(-50%,-50%) translateX('+d*(small?76:67)+'%) translateZ('+(-abs*100)+'px) rotateY('+(-d*4)+'deg) scale('+(1-abs*.085)+')';
      if(card.style.opacity!==opacity)card.style.opacity=opacity;
      if(card.style.zIndex!==z)card.style.zIndex=z;
      if(card._paintedTransform!==transform){card._paintedTransform=transform;card.style.transform=transform;}
    });
  }
  function update(now=performance.now()){
    if(document.body.dataset.overlay)return;
    const state=timeline.state,next=state.active;
    if(next!==active){if(next&&(state.galleryReveal??1)<1)position=0;paintedPosition=undefined;active=next;root.classList.toggle('is-active',active);lastTime=now;}
    const reveal=state.galleryReveal??1,backing=state.galleryBacking??reveal,interactive=active&&!state.crossfading&&reveal>=.55;
    const contentReveal=backing>0?reveal/backing:0;
    if(backing!==lastBacking){lastBacking=backing;root.style.setProperty('--gallery-reveal',String(backing));}
    if(contentReveal!==lastContentReveal){lastContentReveal=contentReveal;root.querySelector('.gallery-inner').style.setProperty('--gallery-content-reveal',String(contentReveal));}
    if(state.crossfading!==lastCrossfade){lastCrossfade=state.crossfading;root.style.transition=state.crossfading?'none':'';}
    if(interactive!==lastInteractive){lastInteractive=interactive;root.style.pointerEvents=interactive?'':'none';root.inert=!interactive;root.setAttribute('aria-hidden',String(!interactive));}
    if(!active)return;
    if(mobile&&drag?.moved){
      if(!reduce.matches){position=clampIndex(drag.index-drag.distance/Math.max(180,cardWidth*.76));paint();}
      return;
    }
    const target=mobile?swipeIndex:clampIndex((state.local-.035)/.93*13);
    const dt=Math.min(.06,Math.max(0,(now-lastTime)/1000));lastTime=now;
    position=reduce.matches?Math.round(target):position+(target-position)*(1-Math.exp(-dt/.085));
    if(Math.abs(position-target)<.001)position=target;
    current=Math.round(position);paint();
  }
  deck.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(current+(e.key==='ArrowRight'?1:-1));}});
  deck.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,index:mobile?swipeIndex:current,moved:false,distance:0};
  });
  deck.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(!drag.moved&&Math.abs(x)>(mobile?8:12)&&Math.abs(x)>Math.abs(y)*1.18){
      drag.moved=true;
      deck.setPointerCapture(e.pointerId);
    }
    if(mobile&&drag.moved)drag.distance=x;
  });
  deck.addEventListener('pointerup',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.moved){
      deck._dragEnd=performance.now();
      const distance=e.clientX-drag.x;
      go(drag.index+(Math.abs(distance)>=32?(distance<0?1:-1):0));
    }
    drag=null;
  });
  deck.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)drag=null;});
  deck.addEventListener('lostpointercapture',e=>{if(e.target===deck&&drag?.id===e.pointerId)drag=null;});
  deck.addEventListener('dragstart',e=>e.preventDefault());
  function renderDetail(){
    const item=data.items[detailIndex],cat=data.categories.find(c=>c.id===item.category);
    document.getElementById('design-detail-content').innerHTML=`<figure class="design-artwork"><button class="design-artwork-button" type="button" id="design-enlarge" aria-label="放大${esc(item.title)}"><img src="${src(item)}" alt="${esc(item.title)}完整设计大图"></button><figcaption><span>${pad(detailIndex+1)} / 14 · ${esc(cat.en)}</span><span>点击图片放大 ⤢</span></figcaption></figure><article class="design-detail-copy"><p class="design-kicker">${esc(cat.en)} / ${esc(cat.zh)}</p><h2 id="design-title">${esc(item.title)}</h2><p class="design-english">${esc(item.en)}</p><p class="design-description">${esc(item.desc)}</p><ol class="design-focus">${item.focus.map((s,i)=>`<li><span>${pad(i+1)}</span>${esc(s)}</li>`).join('')}</ol><p class="design-status"><strong>${esc(item.status||data.status)}</strong>${esc(item.note)}</p></article>`;
    document.getElementById('design-enlarge').addEventListener('click',openZoom);
    if(item.original){
      const originalButton=document.createElement('button');originalButton.type='button';originalButton.className='design-original';originalButton.textContent='查看原始竖版 ⤢';originalButton.addEventListener('click',()=>openZoom(item.original));document.querySelector('#design-detail-content .design-artwork').append(originalButton);
    }
    const prev=document.getElementById('design-prev'),next=document.getElementById('design-next');
    prev.disabled=detailIndex===0;next.disabled=detailIndex===13;
    prev.textContent=detailIndex?`← ${data.items[detailIndex-1].title}`:'已是第一件';next.textContent=detailIndex<13?`${data.items[detailIndex+1].title} →`:'已是最后一件';
    document.getElementById('design-detail-count').textContent=`${pad(detailIndex+1)} / 14`;
    detail.scrollTop=0;
  }
  function open(index,fromHash=false){
    if(index<0||index>=data.items.length)return;
    detailIndex=index;renderDetail();
    if(!detail.open){restoreFocus=document.activeElement;window.DYPortfolio.lockPage();detail.showModal();document.getElementById('design-back').focus({preventScroll:true});}
    if(!fromHash){history.pushState({design:true},'',`#design/${data.items[index].id}`);pushed=true;}
  }
  function close(){if(zoom.open){zoom.close();return;}if(pushed){history.back();}else{history.replaceState(null,'',location.pathname+location.search);detail.close();}}
  function switchDetail(delta){detailIndex=Math.max(0,Math.min(13,detailIndex+delta));renderDetail();history.replaceState(history.state,'',`#design/${data.items[detailIndex].id}`);}
  function openZoom(original){const item=data.items[detailIndex];const img=document.getElementById('zoom-image');img.src=typeof original==='string'?original:src(item);img.alt=item.title+(typeof original==='string'?'原始竖版':'横版作品');document.getElementById('zoom-canvas').classList.remove('is-zoomed');document.getElementById('zoom-toggle').textContent='放大 2×';zoom.showModal();document.getElementById('zoom-close').focus();}
  function toggleZoom(){const canvas=document.getElementById('zoom-canvas');const expanded=canvas.classList.toggle('is-zoomed');document.getElementById('zoom-toggle').textContent=expanded?'适应屏幕':'放大 2×';if(expanded){canvas.scrollLeft=(canvas.scrollWidth-canvas.clientWidth)/2;canvas.scrollTop=(canvas.scrollHeight-canvas.clientHeight)/2;}}
  document.getElementById('design-back').addEventListener('click',close);
  detail.addEventListener('cancel',e=>{e.preventDefault();close();});
  detail.addEventListener('close',()=>{window.DYPortfolio.unlockPage();pushed=false;if(restoreFocus?.isConnected)restoreFocus.focus({preventScroll:true});});
  document.getElementById('design-prev').addEventListener('click',()=>switchDetail(-1));document.getElementById('design-next').addEventListener('click',()=>switchDetail(1));
  detail.addEventListener('keydown',e=>{if(zoom.open)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();switchDetail(e.key==='ArrowRight'?1:-1);}});
  document.getElementById('zoom-close').addEventListener('click',()=>zoom.close());document.getElementById('zoom-toggle').addEventListener('click',toggleZoom);document.getElementById('zoom-image').addEventListener('click',toggleZoom);
  zoom.addEventListener('close',()=>document.getElementById('design-enlarge')?.focus({preventScroll:true}));
  addEventListener('popstate',()=>{const id=location.hash.replace('#design/',''),i=data.items.findIndex(x=>x.id===id);if(i>=0)open(i,true);else if(detail.open){if(zoom.open)zoom.close();detail.close();}});
  const initial=data.items.findIndex(x=>location.hash===`#design/${x.id}`);
  if(initial>=0){requestAnimationFrame(()=>{go(initial,true);requestAnimationFrame(()=>open(initial,true));});}
  else if(new URLSearchParams(location.search).get('view')==='gallery'){requestAnimationFrame(()=>go(0,true));}
  window.DYDesignGallery={update,go,open};
})();
