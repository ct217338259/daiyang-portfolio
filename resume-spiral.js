
'use strict';
(() => {
  const root=document.getElementById('resume-story'),panels=document.getElementById('resume-panels'),rail=document.getElementById('resume-rail');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)'),steps=window.DY_RESUME.steps,records=[];
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dated=steps.filter(step=>/^202[2-6]$/.test(step.year));
  function go(step){scrollTo({top:window.DYGalleryTimeline.position((step.start+step.end)/2),behavior:reduce.matches?'instant':'smooth'});}
  function renderFeaturedAward(award){
    return `<section class="journey-award" aria-label="校内 AIGC 视频大赛获奖作品">
      <header class="journey-award-header">
        <span class="journey-award-place">${esc(award.place)}</span>
        <img src="${esc(award.logo)}" alt="原象 i2mago" width="120" height="40">
      </header>
      <p class="journey-award-competition">${esc(award.competition)}</p>
      <h3 aria-label="${esc(award.work)}：${esc(award.subtitle)}">${esc(award.work)}<span>${esc(award.subtitle)}</span></h3>
      <a href="${esc(award.source)}" target="_blank" rel="noopener noreferrer">查看赛事原文 <span aria-hidden="true">↗</span></a>
    </section>`;
  }
  steps.forEach((step,index)=>{
    const panel=document.createElement('article');
    panel.className='journey-panel';
    panel.id=`resume-${step.id}`;
    panel.inert=true;
    panel.setAttribute('aria-hidden','true');
    panel.setAttribute('aria-labelledby',`journey-title-${step.id}`);
    const isYear=dated.includes(step);
    const nextStep=isYear?steps[index+1]:null;
    if(isYear){
      panel.classList.add('journey-year-panel');
      panel.dataset.year=step.year;
    }
    panel.innerHTML=`
      <div class="journey-period"><strong>${esc(step.year)}</strong><span>${esc(step.date)}</span></div>
      <h2 id="journey-title-${step.id}">${step.titleLines?step.titleLines.map(line=>`<span>${esc(line)}</span>`).join(''):esc(step.title)}</h2>
      ${step.company?`<p class="journey-company">${esc(step.company)}</p>`:''}
      <p class="journey-role">${esc(step.role)}</p>
      <p class="journey-lead">${esc(step.lead)}</p>
      ${step.featuredAward?renderFeaturedAward(step.featuredAward):''}
      ${isYear?`<div class="journey-card-bottom${nextStep?' has-next':''}">`:''}
      <dl class="journey-facts">${step.blocks.map(b=>`<div${b.emphasis?' class="is-award"':''}><dt>${esc(b.title)}</dt><dd>${esc(b.text)}</dd>${b.note?`<small>${esc(b.note)}</small>`:''}</div>`).join('')}</dl>
      ${step.side?`<p class="journey-metric"><strong>${esc(step.side.metric)}</strong><span>${esc(step.side.text)}<small>${esc(step.side.note)}</small></span></p>`:''}
      ${nextStep?`<button class="journey-card-next" type="button" aria-label="前往 ${esc(nextStep.year)}">→</button>`:''}
      ${isYear?'</div>':''}`;
    panel.querySelector('.journey-card-next')?.addEventListener('click',()=>{
      records[index+1].button.focus({preventScroll:true});
      go(nextStep);
    });
    panels.append(panel);
    step.blocks.forEach((block,i)=>{if(!block.compact)return;const row=panel.querySelectorAll('.journey-facts>div')[i];row.querySelector('dd').className='journey-full-copy';const brief=document.createElement('dd');brief.className='journey-compact-copy';brief.textContent=block.compact;row.append(brief);});
    const button=document.createElement('button');button.type='button';button.className='resume-stop';button.textContent=step.nav;button.setAttribute('aria-label',`查看${step.nav}：${step.title}`);button.setAttribute('aria-current','false');button.addEventListener('click',()=>go(step));rail.append(button);records.push({panel,button});
  });
  const wall=document.getElementById('journey-film-wall');
  const portraitTitlePositions={
    'interactive-01':'6%', 'interactive-02':'36%', 'interactive-03':'7%',
    'interactive-04':'0%', 'interactive-05':'59%', 'interactive-06':'24%'
  };
  function buildCoverWall(){
    const leadCovers=[
      'interactive-06','interactive-01','interactive-05',
      'anime-04','interactive-04','realistic-03',
      'anime-01','live-01','realistic-08',
      'anime-07','anime-02','anime-06',
      'realistic-04','anime-03','realistic-02'
    ];
    const covers=[
      ...leadCovers,
      ...window.DY_PORTFOLIO.items.filter(work=>!work.series && !leadCovers.includes(work.id)).map(work=>work.id)
    ];
    const tilt=document.createElement('div');
    tilt.className='journey-cover-tilt';
    const columns=[[],[],[]];
    covers.forEach((id,index)=>columns[index%columns.length].push(id));
    columns.forEach(ids=>{
      const column=document.createElement('div');
      column.className='journey-cover-column';
      const track=document.createElement('div');
      track.className='journey-cover-track';
      track.style.setProperty('--cover-count',ids.length);
      const group=document.createElement('div');
      group.className='journey-cover-group';
      ids.forEach(id=>{
        const tile=document.createElement('div');
        tile.className='journey-cover-tile';
        const aperture=document.createElement('div');
        aperture.className='journey-cover-image';
        const image=new Image();
        image.alt='';
        image.decoding='async';
        image.src=`media/journey-covers/${id}.webp`;
        const titlePosition=portraitTitlePositions[id];
        if(titlePosition){
          tile.classList.add('is-portrait-cover');
          tile.style.setProperty('--cover-title-position',titlePosition);
        }
        aperture.append(image);
        tile.append(aperture);
        group.append(tile);
      });
      // Duplicate each column so both directions wrap without a gap.
      track.append(group,group.cloneNode(true));
      column.append(track);
      tilt.append(column);
    });
    wall.append(tilt);
  }
  const resumeLink=root.querySelector('.resume-document');
  let wallProgress,lastProgress,lastWide,lastReduced,lastStrength,lastActive,lastStack;
  let shownCursor;
  let lastFrame=performance.now();

  function update(p){
    if(document.body.dataset.overlay)return;
    const wide=innerWidth>1000&&innerHeight>540,reduced=reduce.matches;
    if(p===lastProgress&&wide===lastWide&&reduced===lastReduced&&lastStack) return;
    lastProgress=p;lastWide=wide;lastReduced=reduced;
    const state=window.DY_SCROLL.resumeAt(p,reduced),active=state.index,visible=Math.max(0,...state.weights)>.005;
    const strength=clamp((p-.012)/.014)*(1-clamp((p-.430)/.014));
    if(root.inert===visible){root.inert=!visible;root.setAttribute('aria-hidden',String(!visible));}
    const visibility=visible?'visible':'hidden';
    if(root.style.visibility!==visibility)root.style.visibility=visibility;
    if(lastStrength!==strength){
      lastStrength=strength;root.style.opacity=String(strength);
      resumeLink?.style.setProperty('--resume-strength',String(strength));
    }
    if(lastActive!==active){
      lastActive=active;root.dataset.activeStep=active>=0?steps[active].id:'';
      records.forEach(({panel,button},index)=>{
        const current=index===active;
        panel.classList.toggle('is-current',current);
        panel.inert=!current;panel.setAttribute('aria-hidden',String(!current));
        button.setAttribute('aria-current',String(current));
      });
    }
    // The introductory profile leaves the character unobstructed. Years enter
    // only once the chronological education chapter becomes current; reversing
    // the scroll removes them again at that same boundary.
    const showYears=visible&&dated.some(step=>step.id===steps[active]?.id);
    if(showYears && !wall.hasChildNodes())buildCoverWall();
    if(wall.hidden===showYears)wall.hidden=!showYears;
    if(showYears){
      const progress=clamp((p-dated[0].start)/(dated.at(-1).end-dated[0].start));
      if(progress!==wallProgress){
        wall.style.setProperty('--cover-progress',progress);
        wallProgress=progress;
      }
    }
    const wasShowingYears=root.dataset.yearsVisible==='true';
    if(wasShowingYears!==showYears)root.dataset.yearsVisible=String(showYears);
    // Use the existing year overlap as a reversible scroll timeline.
    const totalWeight=state.weights.reduce((sum,weight)=>sum+weight,0);
    const target=totalWeight?state.weights.reduce((sum,weight,index)=>sum+weight*index,0)/totalWeight:0;
    const now=performance.now();
    const frameSeconds=clamp((now-lastFrame)/1000,0,.05);
    lastFrame=now;
    if(!showYears||!wasShowingYears||shownCursor===undefined||reduce.matches)shownCursor=target;
    else shownCursor+=(target-shownCursor)*(1-Math.exp(-frameSeconds*13));
    if(Math.abs(target-shownCursor)<.001)shownCursor=target;
    lastStack=shownCursor===target;
    records.forEach((record,index)=>{
      const {panel}=record;
      const current=index===active;
      const offset=index-shownCursor;
      const distance=Math.abs(offset);
      const stacked=showYears&&!reduce.matches&&panel.classList.contains('journey-year-panel')&&distance<(wide?4.5:1.45);
      const angle=offset*2*Math.PI/(wide?4.8:7);
      panel.classList.toggle('is-in-stack',stacked);
      if(stacked){
        const opacity=wide
          ? Math.pow(.59,distance)
          : (1-.42*clamp(distance))*(1-clamp((distance-1)/.45));
        const x=Math.sin(angle)*(wide?32:12);
        // A shared vertical step keeps the curve stable across different amounts of copy.
        const y=wide?`calc(var(--year-step) * ${offset.toFixed(4)})`:`${(offset*8).toFixed(2)}%`;
        const scale=wide?1/(1+distance*.55):1-.16*clamp(distance);
        const tilt=wide?0:offset*2.1;
        const transform=`translate3d(${x.toFixed(2)}%,${y},0) rotate(${tilt.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        const alpha=String(Math.round(opacity*10000)/10000),z=String(Math.round(1000-distance*100)+index);
        if(record.transform!==transform)panel.style.transform=record.transform=transform;
        if(record.opacity!==alpha)panel.style.opacity=record.opacity=alpha;
        if(record.z!==z)panel.style.zIndex=record.z=z;
      }else{
        const alpha=current?'1':'0';
        if(record.transform!=='')panel.style.transform=record.transform='';
        if(record.opacity!==alpha)panel.style.opacity=record.opacity=alpha;
        if(record.z!=='')panel.style.zIndex=record.z='';
      }
    });
  }
  window.DYResumeScene=Object.freeze({update});update(Number(document.body.dataset.scrollProgress)||0);
})();
