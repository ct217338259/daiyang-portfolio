
'use strict';
(() => {
  function attach(video) {
    const { src, motionBytes, motionInit, motionOffsets, motionFrames, motionPartFrames, motionCodec, motionParts } = video.dataset;
    const codec = 'video/mp4; codecs="' + motionCodec + '"';
    if (location.protocol === 'file:' || !window.MediaSource?.isTypeSupported(codec)) {
      video.src = src;
      return () => true;
    }

    const total = Number(motionBytes);
    const frameCount = Number(motionFrames);
    const partFrames = Number(motionPartFrames);
    const offsets = motionOffsets.split(',').map(Number);
    const states = new Uint8Array(offsets.length - 1);
    const queue = new Set();
    const prefetch = new Set();
    const appends = [];
    const source = new MediaSource();
    const sourceURL = URL.createObjectURL(source);
    let buffer, writing, downloading = 0, backgroundRequests = 0, remaining = states.length;
    let failed = false;

    function fallback() {
      if (failed) return;
      failed = true;
      video.src = src;
      URL.revokeObjectURL(sourceURL);
    }

    async function fetchBytes(start, end, part, priority = 'auto') {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = motionParts ? await fetch(motionParts + part + '.bin', { priority }) : await fetch(src, {
            priority,
            headers: { Range: 'bytes=' + start + '-' + end }
          });
          const range = 'bytes ' + start + '-' + end + '/' + total;
          if (!response.ok || (!motionParts && (response.status !== 206 || response.headers.get('Content-Range') !== range))) {
            throw new Error('Unexpected intro video range');
          }
          const bytes = await response.arrayBuffer();
          if (bytes.byteLength !== end - start + 1) throw new Error('Incomplete intro video range');
          return bytes;
        } catch (error) {
          if (attempt === 1) throw error;
        }
      }
    }

    function appendNext() {
      if (failed || !buffer || writing || buffer.updating || !appends.length) return;
      writing = appends.shift();
      try { buffer.appendBuffer(writing.bytes); } catch (_) { fallback(); }
    }

    function download() {
      if (failed) return;
      let firstDemand = true;
      while (downloading < 5 && (queue.size ||
          (prefetch.size && backgroundRequests < 2 && downloading === backgroundRequests))) {
        const background = !queue.size;
        const index = (background ? prefetch : queue).values().next().value;
        queue.delete(index);
        prefetch.delete(index);
        states[index] = 1;
        downloading++;
        if (background) backgroundRequests++;
        const priority = background ? 'low' : firstDemand ? 'high' : 'auto';
        if (!background) firstDemand = false;
        fetchBytes(offsets[index], offsets[index + 1] - 1, index + 2, priority).then(bytes => {
          appends.push({ index, bytes });
          appendNext();
        }, () => {
          // A speculative failure must not abandon the currently playing stream.
          if (background) states[index] = 3;
          else fallback();
        }).finally(() => {
          downloading--;
          if (background) backgroundRequests--;
          download();
        });
      }
    }

    function enqueueFrames(firstFrame, lastFrame, pending, background) {
      const first = Math.floor(Math.max(0, firstFrame) / partFrames);
      const last = Math.min(states.length - 1, Math.floor(lastFrame / partFrames));
      for (let index = first; index <= last; index++) {
        if ((states[index] === 0 || (!background && states[index] === 3)) &&
            (!background || !queue.has(index))) pending.add(index);
      }
    }

    function warm(frame, ahead = 0, background = false) {
      if (failed) return true;
      const half = frameCount / 2;
      const sectionStart = frame < half ? 0 : half;
      const sectionEnd = sectionStart + half;
      // Refresh queued work and follow the playback loop across the section boundary.
      const pending = background ? prefetch : queue;
      pending.clear();
      enqueueFrames(frame, Math.min(frame + ahead, sectionEnd - 1), pending, background);
      if (frame + ahead >= sectionEnd) {
        enqueueFrames(sectionStart, sectionStart + frame + ahead - sectionEnd, pending, background);
      }
      download();
      return states[Math.floor(Math.max(0, frame) / partFrames)] === 2;
    }

    source.addEventListener('sourceopen', async () => {
      try {
        buffer = source.addSourceBuffer(codec);
        source.duration = frameCount / 30;
        buffer.addEventListener('error', fallback);
        buffer.addEventListener('updateend', () => {
          if (!writing || failed) return;
          const index = writing.index;
          writing = null;
          if (index >= 0) {
            states[index] = 2;
            remaining--;
          }
          if (!remaining && source.readyState === 'open') source.endOfStream();
          else appendNext();
        });
        const first = motionParts
          ? await fetchBytes(0, offsets[1] - 1, 'start')
          : await fetchBytes(0, Number(motionInit) - 1);
        if (failed) return;
        if (motionParts) states[0] = 1;
        appends.unshift({ index: motionParts ? 0 : -1, bytes: first });
        appendNext();
      } catch (_) {
        fallback();
      }
    }, { once: true });
    video.src = sourceURL;
    return warm;
  }

  window.DYIntroBuffer = { attach };
})();
