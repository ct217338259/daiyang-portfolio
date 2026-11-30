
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
    const appends = [];
    const source = new MediaSource();
    const sourceURL = URL.createObjectURL(source);
    let buffer, writing, downloading = 0, remaining = states.length;
    let failed = false;

    function fallback() {
      if (failed) return;
      failed = true;
      video.src = src;
      URL.revokeObjectURL(sourceURL);
    }

    async function fetchBytes(start, end, part) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = motionParts ? await fetch(motionParts + part + '.bin') : await fetch(src, {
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
      while (downloading < 5 && queue.size) {
        const index = queue.values().next().value;
        queue.delete(index);
        states[index] = 1;
        downloading++;
        fetchBytes(offsets[index], offsets[index + 1] - 1, index + 2).then(bytes => {
          appends.push({ index, bytes });
          appendNext();
        }, fallback).finally(() => {
          downloading--;
          download();
        });
      }
    }

    function warm(frame, ahead = 0) {
      if (failed) return true;
      const first = Math.floor(Math.max(0, frame) / partFrames);
      const last = Math.min(states.length - 1, Math.floor((frame + ahead) / partFrames));
      for (let index = first; index <= last; index++) {
        if (states[index] === 0) queue.add(index);
      }
      download();
      return states[first] === 2;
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
