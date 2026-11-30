
'use strict';
/* ScrollFloat from the supplied 卷轴.txt, adapted to this fixed-scene website.
   Preserve the supplied 120% rise, 2.3/.7 stretch, back.inOut(2) and .03 stagger.
   Scene visibility triggers a timed entrance; wheel progress never scrubs text. */
(() => {
  if (window.DYMobileLayout?.matches) return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const clamp=n=>Math.max(0,Math.min(1,n));
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
  const graphemes=text=>segmenter?[...segmenter.segment(text)].map(item=>item.segment):Array.from(text);
  const groups=[];
  function split(element,smooth){
    if(!element)return null;
    const text=element.textContent,walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT),nodes=[];
    while(walker.nextNode())nodes.push(walker.currentNode);
    const chunks=nodes.map(node=>graphemes(node.nodeValue));
    const count=chunks.reduce((n,chunk)=>n+chunk.filter(char=>!/\s/u.test(char)).length,0)-1;
    const stagger=smooth?Math.min(.012,.24/Math.max(1,count)):Math.min(.03,.6/Math.max(1,count));
    const total=1+Math.max(0,count)*stagger;
    const chars=[];
    nodes.forEach((node,chunkIndex)=>{
      const fragment=document.createDocumentFragment();let word=null;
      chunks[chunkIndex].forEach(char=>{
        if(/^\s+$/u.test(char)){fragment.append(document.createTextNode(char));word=null;return;}
        const span=document.createElement('span');span.className='dy-scroll-char';span.textContent=char;
        span.style.setProperty('--char-delay',String(chars.length*stagger/total));chars.push(span);
        if(/^[\x21-\x7e]$/.test(char)){
          if(!word){word=document.createElement('span');word.className='dy-scroll-word';fragment.append(word);}
          word.append(span);
        }else{word=null;fragment.append(span);}
      });
      node.replaceWith(fragment);
    });
    element.classList.add('dy-scroll-float');
    // Keep heading text in DOM for selection, search and the existing accessible name.
    if(element.textContent!==text)throw new Error('ScrollFloat must preserve the original text');
    return {element,chars,text,total};
  }
  function prepareRun(element,smooth,offset,duration){
    const run=split(element,smooth);
    if(!run)return null;
    element.classList.toggle('dy-scroll-smooth',smooth);
    element.style.setProperty('--run-offset',String(offset));
    element.style.setProperty('--run-duration',String(duration));
    element.style.setProperty('--char-duration',String(duration/run.total));
    return {...run,smooth,offset,duration};
  }
  function add(id,root,headings,rows,visible,duration=1100){
    const smooth=/^(intro|resume-|folder)/.test(id);
    const headingRuns=headings.map((element,index)=>prepareRun(element,smooth,Math.min(index*.07,.14),.78)).filter(Boolean);
    const rowRuns=rows.map((element,index)=>prepareRun(element,smooth,Math.min(.12+index*.035,.34),.66)).filter(Boolean);
    rowRuns.forEach(row=>row.element.classList.add("dy-scroll-row"));
    const actualDuration=smooth?850:duration;
    root.style.setProperty('--text-motion-duration',actualDuration+'ms');
    groups.push({id,root,runs:[...headingRuns,...rowRuns],visible,duration:actualDuration,startedAt:null,last:-1,shown:false});
  }
  function draw(group,progress){
    if(group.last===progress||(progress>0&&progress<1&&Math.abs(group.last-progress)<.0005))return;
    group.last=progress;
    const state=progress>=1?'settled':progress>0?'running':'hidden';
    if(group.root.dataset.textMotion!==state)group.root.dataset.textMotion=state;
  }
  const intro=document.getElementById('intro-story');
  add('intro',intro,[intro.querySelector('.intro-subject h2')],[intro.querySelector('.intro-description'),intro.querySelector('.intro-subject>p')],()=>intro.classList.contains('is-active'),1100);
  const steps=window.DY_RESUME.steps;
  steps.forEach(step=>{
    const panel=document.getElementById(`resume-${step.id}`);
    add(`resume-${step.id}`,panel,[panel.querySelector('.journey-period>strong'),panel.querySelector('h2')],[panel.querySelector('.journey-period>span'),panel.querySelector('.journey-company'),panel.querySelector('.journey-role'),panel.querySelector('.journey-lead'),...panel.querySelectorAll('.journey-facts dt,.journey-facts dd,.journey-facts small'),panel.querySelector('.journey-metric>strong'),panel.querySelector('.journey-metric>span')],()=>panel.classList.contains('is-current')&&document.getElementById('resume-story').getAttribute('aria-hidden')==='false');
  });
  const folder=document.querySelector('.folder-scene-heading');
  add('folder',folder,[folder.querySelector('h2')],[folder.querySelector(':scope > p'),folder.querySelector('.folder-editorial>span')],()=>(window.DYGalleryTimeline.state.folderOpacity??0)>.001);
  add('gallery',document.getElementById('design-gallery'),[document.getElementById('gallery-title')],[document.querySelector('.gallery-meta')],()=>window.DYGalleryTimeline.state.active);
  add('gallery-category',document.querySelector('.gallery-summary'),[document.getElementById('gallery-category-title')],[document.getElementById('gallery-category-intro')],()=>window.DYGalleryTimeline.state.active);
  const contact=document.getElementById('outro-story');
  add('contact',contact,[contact.querySelector('.site-headline')],[contact.querySelector('.contact-description')],()=>contact.classList.contains('is-active'));
  function refresh(group){
    let changed=false;
    for(const run of group.runs){
      if(run.chars[0]?.isConnected&&run.element.textContent===run.text)continue;
      Object.assign(run,prepareRun(run.element,run.smooth,run.offset,run.duration));
      changed=true;
    }
    if(changed){draw(group,0);group.last=-1;}
    return changed;
  }
  function update(_sceneProgress=0,now=performance.now()){
    if(document.body.dataset.overlay)return;
    groups.forEach(group=>{
      const shown=group.visible();
      const changed=shown&&group.id==='gallery-category'&&refresh(group);
      if(reduce.matches){draw(group,1);group.shown=shown;return;}
      if(shown&&window.DYGalleryTimeline.state.crossfading&&(group.id==='folder'||group.id.startsWith('gallery'))){
        draw(group,1);group.shown=true;group.startedAt=now-group.duration;return;
      }
      if(shown){
        if(changed||!group.shown||group.startedAt===null)group.startedAt=now;
        draw(group,clamp((now-group.startedAt)/group.duration));
      }else{
        if(group.shown||group.last<0)draw(group,0);
        group.startedAt=null;
      }
      group.shown=shown;
    });
  }
  reduce.addEventListener('change',()=>{groups.forEach(group=>{group.last=-1;group.shown=false;group.startedAt=null;});update();});
  window.DYTextMotion=Object.freeze({update,enter(id){const group=groups.find(g=>g.id===id);if(!group)return;group.startedAt=null;group.shown=false;group.last=-1;draw(group,0);},snapshot:()=>groups.map(group=>({id:group.id,shown:group.shown,progress:group.last,runs:group.runs.length,characters:group.runs.reduce((count,h)=>count+h.chars.length,0)}))});
  update();
})();
