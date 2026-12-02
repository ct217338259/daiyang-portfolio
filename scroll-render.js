
    'use strict';
    (() => {
      const ribbonStage = document.querySelector('.hero-ribbons');
      const ribbon = ribbonStage.querySelector('.hero-ribbon');
      const ribbonTrack = ribbon.querySelector('.hero-ribbon-track');
      const ribbonEdge = ribbonStage.querySelector('.hero-ribbon-edge path');
      ribbonTrack.append(...Array.from(ribbonTrack.children, group => group.cloneNode(true)));
      function drawRibbonEdges() {
        const stage = ribbonStage.getBoundingClientRect();
        const box = ribbon.getBoundingClientRect();
        const angle = new DOMMatrixReadOnly(getComputedStyle(ribbon).transform);
        const centerX = box.left + box.width / 2 - stage.left;
        const centerY = box.top + box.height / 2 - stage.top;
        const halfWidth = ribbon.offsetWidth / 2;
        const edgeY = ribbon.offsetHeight / 2 - .75;
        // Stage-space lines stay sharp while the track scrolls inside the angled strip.
        const point = (x, y) => `${centerX + angle.a * x + angle.c * y},${centerY + angle.b * x + angle.d * y}`;
        ribbonEdge.setAttribute('d',
          `M ${point(-halfWidth, -edgeY)} L ${point(halfWidth, -edgeY)} M ${point(-halfWidth, edgeY)} L ${point(halfWidth, edgeY)}`);
      }
      const ribbonResize = new ResizeObserver(drawRibbonEdges);
      ribbonResize.observe(ribbonStage);
      ribbonResize.observe(ribbon);
      drawRibbonEdges();
      const timeline = window.DYGalleryTimeline;
      const intro = document.getElementById('intro-video');
      const main = document.getElementById('main-video');
      const outro = document.getElementById('outro-video');
      const contactQr = document.getElementById('contact-qr-image');
      const touchLayout = window.DYMobileLayout;
      function loadTimeline() {
        if (!main.hasAttribute('src')) {
          main.poster = touchLayout.matches ? main.dataset.mobilePoster : main.dataset.poster;
          main.src = touchLayout.matches ? main.dataset.mobileSrc : main.dataset.src;
        }
      }
      const films = { intro, main, outro };
      const loops = touchLayout.matches ? [] : [outro];
      const progressLine = document.getElementById('progress-line');
      const currentClock = document.getElementById('clock-current');
      const durationClock = document.getElementById('clock-duration');
      const scrollHint = document.getElementById('scroll-hint');
      const notice = document.getElementById('media-notice');
      const noticeText = document.getElementById('notice-text');
      const retry = document.getElementById('media-retry');
      const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
      const OUTRO_START = .98;
      const SEEK_INTERVAL = 1000 / 30;
      const FPS = 60;
      // The calibrated points are clockwise from the viewer's right.
      const HEAD_TIMES = [1.586, 8.381, 7.339, 6.706, 6.071, 4.893, 3.534, 2.537];
      const HEAD_CENTER = 2 / 30;
      const HEAD_FRAME = 1 / 30;
      const HEAD_SETTLE_MS = 24;
      const connection = navigator.connection;
      const prefetchHeadTurn = !connection?.saveData && !connection?.effectiveType?.endsWith('2g');

      let warmHeadFrames = () => true;
      function loadHeadMotion() {
        if (!touchLayout.matches && !motionQuery.matches && !intro.hasAttribute('src')) {
          warmHeadFrames = window.DYIntroBuffer.attach(intro);
        }
      }
      loadHeadMotion();

      const BEAT_BOUNDARIES = [9.25 / 19.25, 16.1 / 19.25];
      let duration = 14.6;
      let durationReady = false;
      let requestedMode = 'intro';
      let visibleMode = 'intro';
      let activeStory = 'intro-story';
      let smoothTime = 0;
      let lastSeek = -Infinity;
      let lastWrittenTime = NaN;
      let presentedMainTime = 0;
      let mainFrameReady = false;
      let mainSeekWrites = 0;
      // currentTime changes before a seek is decoded. Only admitted frames own UI.
      function admitMainFrame(time) {
        if (!Number.isFinite(time)) return;
        presentedMainTime = time;
        mainFrameReady = true;
      }
      if (typeof main.requestVideoFrameCallback === 'function') {
        const onMainFrame = (_now, metadata) => {
          admitMainFrame(metadata.mediaTime);
          main.requestVideoFrameCallback(onMainFrame);
        };
        main.requestVideoFrameCallback(onMainFrame);
      }
      main.addEventListener('loadeddata', () => {
        if (!mainFrameReady && !main.seeking) admitMainFrame(main.currentTime);
      });
      main.addEventListener('seeked', () => {
        if ((typeof main.requestVideoFrameCallback !== 'function' || visibleMode !== 'main' || motionQuery.matches) && main.readyState >= 2 && !main.seeking) admitMainFrame(main.currentTime);
      });
      window.DYVideoSync = Object.freeze({snapshot:()=>({presentedTime:presentedMainTime,hasFrame:mainFrameReady,writes:mainSeekWrites,seeking:main.seeking})});
      let lastFrame = 0;
      let settledIntro = false;
      let frameId = 0;
      let pauseTimer = 0;
      let lastBeat = -2;
      let lastHint = '';
      let lastClock = '';
      let noticeKind = '';
      let pointerActive = false;
      let pointerClientX = 0, pointerClientY = 0;
      let headSector = -1;
      let headCandidate = -1;
      let headCandidateSince = 0;
      let headTarget = HEAD_CENTER;
      let headPresented = NaN;
      let headPlayPending = false;
      intro.addEventListener('loadstart', () => { headPresented = NaN; });
      intro.addEventListener('seeked', () => { headPresented = intro.currentTime; });
      if (prefetchHeadTurn) intro.addEventListener('loadeddata', () => {
        // Wait until the neutral frame is available before warming either direction.
        setTimeout(() => {
          if (document.hidden || document.body.dataset.overlay || scrollY !== 0 || requestedMode !== 'intro' || motionQuery.matches) return;
          warmHeadFrames(0, 15, true);
          warmHeadFrames(Number(intro.dataset.motionFrames) / 2, 15, true);
        }, 180);
      }, { once: true });
      if (typeof intro.requestVideoFrameCallback === 'function') {
        const recordHeadFrame = (_now, metadata) => {
          if (!intro.seeking) headPresented = metadata.mediaTime;
          intro.requestVideoFrameCallback(recordHeadFrame);
        };
        intro.requestVideoFrameCallback(recordHeadFrame);
      }

      for (const film of Object.values(films)) {
        film.muted = true;
        film.defaultMuted = true;
        film.playsInline = true;
      }
      main.autoplay = false;
      main.pause();
      intro.autoplay = false;
      intro.loop = false;
      intro.pause();
      // 避免隐藏尾屏从页面打开后一直解码；重新显露时再播放。
      outro.autoplay = false;
      outro.loop = false;
      outro.pause();
      if (motionQuery.matches) loops.forEach(film => film.pause());

      function clock(time) {
        const tenths = Math.round(Math.max(0, time) * 10);
        return `${String(Math.floor(tenths / 600)).padStart(2, '0')}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`;
      }
      let lastScrollProgress = 0, paintedProgress, paintedPhysical;
      function readProgress() {
        if (document.body.dataset.overlay) return lastScrollProgress;
        // iOS 弹性滚动可产生负值或超出范围，必须 clamp。
        lastScrollProgress = window.DYGalleryTimeline.read(window.scrollY - timeline.trackOffset());
        return lastScrollProgress;
      }
      function showNotice(kind, message) {
        noticeKind = kind;
        noticeText.textContent = message;
        retry.textContent = kind === 'autoplay' ? '播放背景' : '重试';
        notice.hidden = false;
      }
      function hideNotice(kind) {
        if (noticeKind === kind) { notice.hidden = true; noticeKind = ''; }
      }
      async function playLoop(film) {
        if (!loops.includes(film) || film.ended || motionQuery.matches || document.hidden || document.body.dataset.overlay || film !== films[visibleMode]) return;
        try {
          await film.play();
          // play() 可能在快速切换后才完成，旧循环不得恢复后台播放。
          if (film !== films[visibleMode] || document.hidden || motionQuery.matches || document.body.dataset.overlay) film.pause();
          else hideNotice('autoplay');
        } catch (error) {
          if (error.name !== 'AbortError' && film === films[visibleMode]) {
            showNotice('autoplay', '浏览器暂停了背景视频，点按即可播放。');
          }
        }
      }
      function changeVisibleMode(next) {
        if (next === visibleMode) return;
        visibleMode = next;
        for (const [name, film] of Object.entries(films)) film.classList.toggle('is-visible', name === next);
        document.body.dataset.mode = next;
        if (!window.DYChapterBridges?.active) main.pause();
        if (next === 'outro') playLoop(outro);
        else hideNotice('autoplay');
        clearTimeout(pauseTimer);
        // 淡出完成后才暂停旧 loop；三个 DOM 视频节点不会卸载。
        pauseTimer = setTimeout(() => {
          loops.forEach(film => { if (film !== films[visibleMode]) film.pause(); });
        }, motionQuery.matches ? 0 : 520);
      }
      function readDuration() {
        if (!Number.isFinite(main.duration) || main.duration <= 0) return;
        duration = main.duration;
        durationReady = true;
        window.DYGalleryTimeline.configure(duration);
        durationClock.textContent = clock(duration);
        // 深链接、刷新和浏览器滚动恢复，均从当前位置建立映射。
        smoothTime = window.DYGalleryTimeline.mediaProgress(readProgress()) * duration;
        lastWrittenTime = NaN;
        lastSeek = -Infinity;
        hideNotice('main-error');
      }
      main.addEventListener('loadedmetadata', readDuration);
      main.addEventListener('durationchange', readDuration);
      if (main.readyState >= 1) readDuration();
      main.addEventListener('play', () => { if (!window.DYChapterBridges?.active) main.pause(); });
      for (const [name, film] of Object.entries(films)) {
        film.addEventListener('error', () => showNotice(`${name}-error`, `无法读取${name === 'main' ? '主' : name === 'intro' ? '首屏' : '尾屏'}视频，请保留 index.html 同目录的 media 文件夹。`));
        film.addEventListener('loadeddata', () => hideNotice(`${name}-error`));
      }
      main.addEventListener('canplay', () => {
        if (!mainFrameReady && !main.seeking) admitMainFrame(main.currentTime);
      });

      function readHeadDirection() {
        if (!pointerActive || motionQuery.matches || touchLayout.matches) return null;
        // 以完整视频中的人物头部为中心，补偿 contain 产生的居中留边。
        const videoWidth = 1440;
        const videoHeight = 810;
        const scale = Math.min(window.innerWidth / videoWidth, window.innerHeight / videoHeight);
        const headX = videoWidth * .49 * scale - (videoWidth * scale - window.innerWidth) / 2;
        const headY = videoHeight * .27 * scale - (videoHeight * scale - window.innerHeight) / 2;
        const dx = pointerClientX - headX;
        const dy = pointerClientY - headY;
        const x = dx / Math.max(1, dx < 0 ? headX : window.innerWidth - headX);
        const y = dy / Math.max(1, dy < 0 ? headY : window.innerHeight - headY);
        // 小范围停留保持中性，避免鼠标细微抖动导致频繁转头。
        if (Math.hypot(x, y) < (headSector < 0 ? .20 : .14)) return null;
        const angle = Math.atan2(y, x);
        const next = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
        if (headSector >= 0) {
          const oldAngle = headSector * Math.PI / 4;
          const difference = Math.abs(Math.atan2(Math.sin(angle - oldAngle), Math.cos(angle - oldAngle)));
          // 在相邻方向的边界加少量滞回，避免来回闪切。
          if (difference < Math.PI / 8 + .07) return { sector: headSector, angle };
        }
        return { sector: next, angle };
      }
      const wrapHeadTime = (time, duration) => (time + duration) % duration;
      const headDistance = (from, to, duration) =>
        wrapHeadTime(to - from + duration / 2, duration) - duration / 2;

      function updateHeadMotion(now) {
        if (requestedMode !== 'intro' || touchLayout.matches || !Number.isFinite(intro.duration)) return;
        const direction = readHeadDirection();
        const sector = direction?.sector ?? -1;
        if (sector !== headCandidate) {
          headCandidate = sector;
          headCandidateSince = now;
        }

        const frameCount = Math.round(intro.duration / (2 * HEAD_FRAME));
        const duration = frameCount * HEAD_FRAME;
        if (motionQuery.matches || now - headCandidateSince >= HEAD_SETTLE_MS) {
          headSector = sector;
          if (!direction) {
            headTarget = HEAD_CENTER;
          } else {
            const turn = ((direction.angle + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 4);
            const index = Math.floor(turn);
            const start = HEAD_TIMES[index];
            const end = HEAD_TIMES[(index + 1) % HEAD_TIMES.length];
            headTarget = wrapHeadTime(start + headDistance(start, end, duration) * (turn - index), duration);
          }
        }

        if (intro.seeking || intro.readyState < 2) return;
        const mediaTime = Number.isFinite(headPresented) ? headPresented : intro.currentTime;
        const frame = Math.min(2 * frameCount - 1, Math.round(mediaTime / HEAD_FRAME));
        if (!direction && frame < 2) {
          if (!intro.paused) intro.pause();
          if (Math.abs(intro.currentTime - HEAD_CENTER) >= HEAD_FRAME * .9) {
            intro.currentTime = HEAD_CENTER;
          }
          return;
        }
        const reverse = frame >= frameCount;
        const logicalFrame = reverse ? 2 * frameCount - 1 - frame : frame;
        const distance = headDistance(logicalFrame * HEAD_FRAME, headTarget, duration);
        if (motionQuery.matches || Math.abs(distance) < HEAD_FRAME * 1.65) {
          if (!intro.paused) intro.pause();
          if (motionQuery.matches && Math.abs(distance) >= HEAD_FRAME * 1.65) intro.currentTime = HEAD_CENTER;
          if (prefetchHeadTurn && direction && !motionQuery.matches) warmOppositeHeadTurn(logicalFrame, frameCount, reverse);
          return;
        }

        // The second half is the same footage in reverse. Align to the same image
        // when changing direction, then let the browser's player advance normally.
        const needsReverse = distance < 0;
        if (reverse !== needsReverse) {
          intro.pause();
          const mirror = needsReverse ? 2 * frameCount - 1 - logicalFrame : logicalFrame;
          const destination = needsReverse && logicalFrame < 2 ? frameCount : mirror;
          if (warmHeadFrames(destination, 42)) intro.currentTime = destination * HEAD_FRAME;
          return;
        }

        const sectionEnd = reverse ? 2 * frameCount : frameCount;
        if (frame >= sectionEnd - 2) {
          intro.pause();
          const destination = reverse ? frameCount : 0;
          if (warmHeadFrames(destination, 42)) intro.currentTime = destination * HEAD_FRAME;
          return;
        }

        warmHeadFrames(frame, 52);
        if (prefetchHeadTurn && direction && now - headCandidateSince >= HEAD_SETTLE_MS) {
          const targetFrame = Math.min(frameCount - 1, Math.round(headTarget / HEAD_FRAME));
          warmOppositeHeadTurn(targetFrame, frameCount, reverse);
        }
        // Faster turns should not consume the available frames before the next part arrives.
        const buffered = intro.buffered;
        let bufferedEnd = mediaTime;
        for (let i = 0; i < buffered.length; i++) {
          if (buffered.start(i) <= mediaTime && mediaTime < buffered.end(i)) {
            bufferedEnd = buffered.end(i);
            break;
          }
        }
        const rateLimit = bufferedEnd >= (sectionEnd - 1) * HEAD_FRAME
          ? 3.05 : Math.max(.85, (bufferedEnd - mediaTime) / .48);
        const rate = Math.min(3.05, rateLimit, Math.max(.85, Math.abs(distance) * 2.4));
        if (Math.abs(intro.playbackRate - rate) > .12) intro.playbackRate = rate;
        if (intro.paused && !headPlayPending) {
          headPlayPending = true;
          intro.play().catch(() => {}).finally(() => { headPlayPending = false; });
        }
      }

      function warmOppositeHeadTurn(frame, frameCount, reverse) {
        const opposite = reverse ? frame : frame < 2 ? frameCount : 2 * frameCount - 1 - frame;
        warmHeadFrames(opposite, 24, true);
      }

      function seekMain(now, targetTime) {
        if (!durationReady || main.readyState < 1) return;
        // 最后一个可解码帧，避免 exact-duration 导致 ended/黑帧。
        const desired = Math.max(0, Math.min(duration - 1 / FPS, targetTime));
        const settled = Math.abs(desired - smoothTime) < .012;
        if (motionQuery.matches || settled) smoothTime = desired;
        const submitTime = Math.max(0, Math.min(duration - 1 / FPS, Math.round(smoothTime * FPS) / FPS));
        const changed = !Number.isFinite(lastWrittenTime) || Math.abs(submitTime - lastWrittenTime) >= .9 / FPS;
        // Coalesce a short in-flight seek; a deadline prevents decoder starvation.
        if (main.seeking && now - lastSeek < 120) return;
        if (changed && now - lastSeek >= SEEK_INTERVAL) {
          try {
            main.currentTime = submitTime;
            mainSeekWrites++;
            lastWrittenTime = submitTime;
            lastSeek = now;
          } catch (_) {
            lastWrittenTime = NaN;
          }
        }
      }
      function render(now) {
        if (touchLayout.portrait) return;
        if (document.body.dataset.overlay) {
          pointerActive = false;
          if (!intro.paused) intro.pause();
          loops.forEach(film => { if (!film.paused) film.pause(); });
          if (window.DYChapterBridges?.active && !main.paused) main.pause();
          lastFrame = now; frameId = requestAnimationFrame(render); return;
        }
        window.DYChapterBridges?.update(now);
        if (window.DYChapterBridges?.consumeCompletion()) { smoothTime=main.currentTime;lastWrittenTime=NaN;lastSeek=-Infinity; }
        if (loops.includes(films[visibleMode]) && films[visibleMode].paused) playLoop(films[visibleMode]);
        if (settledIntro && window.scrollY === 0 && !window.DYChapterBridges?.active) {
          lastFrame = now;
          window.DYTextMotion?.update(0, now);
          updateHeadMotion(now);
          frameId = requestAnimationFrame(render);
          return;
        }
        const delta = Math.min(.05, lastFrame ? (now - lastFrame) / 1000 : 1 / 60);
        lastFrame = now;
        const p = readProgress();
        const timelineState = window.DYGalleryTimeline.state;
        const needsTimeline = window.DYChapterBridges?.active ||
          (p > 0 && timelineState.physical < OUTRO_START &&
            (!touchLayout.matches || timelineState.targetPhase === 'resume' || timelineState.targetPhase === 'transition'));
        if (needsTimeline) loadTimeline();
        const targetTime = window.DYGalleryTimeline.mediaProgress(p) * duration;
        if(window.DYGalleryTimeline.consumeCut()){
          smoothTime=targetTime;lastWrittenTime=NaN;lastSeek=-Infinity;
        }
        // 向下/向上均跟随同一个目标，停止滚动后约 150ms 内收敛。
        const follow = motionQuery.matches ? 1 : 1 - Math.exp(-delta / .055);
        smoothTime += (targetTime - smoothTime) * follow;
        // The gallery is opaque. Keep the most recent background frame until a boundary is near.
        const gallerySegment=timeline.segments[4];
        const galleryCovered=timelineState.targetPhase==='gallery'&&targetTime>gallerySegment.from+.18&&targetTime<gallerySegment.to-.18;
        if (window.DYChapterBridges?.active) { smoothTime=main.currentTime;lastWrittenTime=main.currentTime;lastSeek=now; }
        else if (!galleryCovered&&(needsTimeline||!touchLayout.matches&&timelineState.physical<OUTRO_START)) seekMain(now, targetTime);

        if (p !== paintedProgress) {
          paintedProgress = p;
          document.body.dataset.scrollProgress = String(p);
        }
        requestedMode = window.DYChapterBridges?.forceMain ? 'main' : window.DYGalleryTimeline.state.physical === 0 ? 'intro' : window.DYGalleryTimeline.state.physical >= OUTRO_START ? 'outro' : 'main';
        if (requestedMode !== 'intro' && !intro.paused) intro.pause();
        if (requestedMode === 'outro') {
          if (!contactQr.hasAttribute('src')) contactQr.src = contactQr.dataset.src;
          if (!touchLayout.matches && !outro.hasAttribute('src')) {
            outro.poster = outro.dataset.poster;
            outro.src = outro.dataset.src;
          }
        }
        // The outro can display its poster immediately while its loop buffers.
        const nextReady = requestedMode !== 'main' || touchLayout.matches ||
          (mainFrameReady && (visibleMode === 'main' || Math.abs(presentedMainTime - targetTime) < .12));
        if (nextReady) changeVisibleMode(requestedMode);
        settledIntro = p === 0 && visibleMode === 'intro' && requestedMode === 'intro';
        // Work scenes use the displayed video time, not a separate page section.
        const visualP = window.DYGalleryTimeline.sceneProgress(touchLayout.matches ? targetTime / duration : durationReady ? presentedMainTime / duration : 0,p,window.DYChapterBridges?.galleryMix);
        touchLayout.updateContact(requestedMode === 'outro');
        window.DYScrollScene?.update(visualP);
        window.DYDesignGallery?.update(now);
        window.DYTextMotion?.update(visualP, now);
        const physical = window.DYGalleryTimeline.state.physical;
        if (physical !== paintedPhysical) {
          paintedPhysical = physical;
          progressLine.style.transform = "scaleX(" + physical + ")";
        }
        const nextClock = clock(touchLayout.matches || timelineState.targetPhase === 'contact' ? targetTime : durationReady ? presentedMainTime : 0);
        if (nextClock !== lastClock) { currentClock.textContent = nextClock; lastClock = nextClock; }
        const hintMode = window.DYGalleryTimeline.state.targetPhase === 'contact' ? 'contact' : requestedMode;
        if (hintMode !== lastHint) {
          if (window.DYGalleryTimeline.state.targetPhase === 'contact') scrollHint.textContent = '向上滚动 · 回看作品';
          else if (requestedMode === 'intro') scrollHint.innerHTML = '滚动探索<span class="desktop-hint"> · 向上回看</span>';
          else scrollHint.textContent = '继续滚动 · 向上回看';
          lastHint = hintMode;
        }

        if (!window.DYChapterBridges?.active) updateHeadMotion(now);
        frameId = requestAnimationFrame(render);
      }
      document.querySelectorAll('[data-progress]').forEach(button => {
        button.addEventListener('click', () => {
          if (window.DYChapterBridges?.goTo(button)) return;
          const p = Number(button.dataset.progress);
          window.scrollTo({ top: timeline.trackOffset() + window.DYGalleryTimeline.position(p), behavior: touchLayout.matches || motionQuery.matches ? 'instant' : 'smooth' });
        });
      });
      window.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
        pointerActive = true;
        pointerClientX = event.clientX;
        pointerClientY = event.clientY;
      }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => { pointerActive = false; });
      window.addEventListener('blur', () => { pointerActive = false; });
      function retryLoop() {
        if (loops.includes(films[visibleMode])) playLoop(films[visibleMode]);
      }
      // iOS 低电量模式/自动播放策略拦截时，首个真实手势可解锁 loop。
      // main 只在滚动触发的两段过场中主动播放，阅读区保持暂停定位。
      window.addEventListener('pointerdown', retryLoop, { passive: true });
      window.addEventListener('keydown', retryLoop, { passive: true });
      retry.addEventListener('click', () => {
        if (noticeKind === 'autoplay') retryLoop();
        else {
          const name = noticeKind.replace('-error', '');
          const film = films[name];
          if (film) film.load();
          retryLoop();
        }
      });
      function refreshMotion() {
        if (motionQuery.matches) loops.forEach(film => film.pause());
        else retryLoop();
        pointerActive = false;
        headSector = headCandidate = -1;
        headTarget = HEAD_CENTER;
        if (!motionQuery.matches) loadHeadMotion();
      }
      motionQuery.addEventListener('change', refreshMotion);
      window.addEventListener('dy-mobile-flow-change', () => {
        cancelAnimationFrame(frameId);
        if (touchLayout.portrait) {
          Object.values(films).forEach(film => film.pause());
          touchLayout.updateContact(false);
        } else if (!document.hidden) {
          lastFrame = 0;
          frameId = requestAnimationFrame(render);
        }
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          cancelAnimationFrame(frameId);
          intro.pause();
          if (window.DYChapterBridges?.active) main.pause();
          loops.forEach(film => film.pause());
        } else {
          lastFrame = 0;
          lastSeek = -Infinity;
          retryLoop();
          if (!touchLayout.portrait) frameId = requestAnimationFrame(render);
        }
      });
      window.addEventListener('pageshow', () => { lastSeek = -Infinity; retryLoop(); });
      const requestedView = new URLSearchParams(location.search).get('view');
      const journeyStep = window.DY_RESUME.steps.find(step => step.id === requestedView && /^202[2-6]$/.test(step.year));
      const requestedProgress = journeyStep ? (journeyStep.start+journeyStep.end)/2 :
        {folder:.50,skills:.375,contact:1}[requestedView];
      if (Number.isFinite(requestedProgress)) {
        history.scrollRestoration = 'manual';
        const showRequestedView = () => {
          if (!touchLayout.portrait) scrollTo({top:timeline.position(requestedProgress),behavior:'instant'});
        };
        window.addEventListener('load', showRequestedView, { once:true });
        window.addEventListener('pageshow', () => requestAnimationFrame(showRequestedView), { once:true });
      }
      window.addEventListener('resize', () => { lastWrittenTime = NaN; settledIntro = false; });
      retryLoop();
      if (!touchLayout.portrait) frameId = requestAnimationFrame(render);
    })();
