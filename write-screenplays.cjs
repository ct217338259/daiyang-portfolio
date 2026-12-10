'use strict';

const fs = require('node:fs');
const path = require('node:path');

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

function timeLabel(seconds) {
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  const remainder = String(Math.floor(seconds % 60)).padStart(2, '0');
  return minutes + ':' + remainder;
}

function renderScene(scene, index, nextStart) {
  const [start, heading, action, cues = []] = scene;
  const caption = '第 ' + String(index + 1).padStart(2, '0') + ' 场';
  return [
    '<section class="script-scene">',
    '<header><p>' + caption + ' · ' + timeLabel(start) + '–' + timeLabel(nextStart) + '</p>',
    '<h2>' + escapeHtml(heading) + '</h2></header>',
    ...action.split('\n').map(paragraph => '<p class="script-action">' + escapeHtml(paragraph) + '</p>'),
    ...cues.map(([speaker, line]) => '<div class="script-cue"><p class="script-speaker">' +
      escapeHtml(speaker) + '</p><p>' + escapeHtml(line) + '</p></div>'),
    '</section>'
  ].join('\n');
}

function renderScript(item, script) {
  const title = escapeHtml(script.title || item.title);
  const scenes = script.scenes.map((scene, index) =>
    renderScene(scene, index, script.scenes[index + 1]?.[0] ?? Math.ceil(item.duration))
  );
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="theme-color" content="#101825"><title>' + title + ' · 剧本 · 代阳作品集</title>',
    '<link rel="stylesheet" href="layout.css"></head>',
    '<body><header class="script-navigation"><a href="../?view=folder">← 代阳作品集</a></header>',
    '<main data-screenplay><header class="script-heading">',
    '<p class="script-edition">成片整理稿 · ' + escapeHtml(script.format) + '</p>',
    '<h1>' + title + '</h1>',
    '<dl class="script-meta"><div><dt>成片时长</dt><dd>' + timeLabel(Math.ceil(item.duration)) + '</dd></div>',
    '<div><dt>出场角色／主体</dt><dd>' + escapeHtml(script.cast) + '</dd></div></dl>',
    '<p class="script-logline">' + escapeHtml(script.logline) + '</p>',
    '<p class="script-note">时间段用于对照成片。以「意」或「梗概」标注的对白与旁白为内容整理。</p>',
    script.note ? '<p class="script-note">' + escapeHtml(script.note) + '</p>' : '',
    '</header>',
    ...scenes,
    '</main></body></html>'
  ].join('\n');
}

function writeScreenplays(index, writeAsset) {
  const data = index.match(/window\.DY_PORTFOLIO\s*=\s*({[\s\S]*?})\s*;\s*<\/script>/);
  if (!data) throw new Error('Portfolio video catalog was not found');
  const items = new Map(JSON.parse(data[1]).items.map(item => [item.id, item]));
  const directory = path.join(__dirname, 'screenplays');
  const published = new Set();

  for (const file of fs.readdirSync(directory).filter(name => name.endsWith('.json')).sort()) {
    const scripts = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
    for (const [id, script] of Object.entries(scripts)) {
      const item = items.get(id);
      if (!item || item.category === 'live' || published.has(id) || !/^[a-z0-9-]+$/.test(id)) {
        throw new Error('Invalid or duplicate screenplay: ' + id);
      }
      if (!script.format || !script.logline || !script.cast || !script.scenes?.length ||
          script.scenes[0][0] !== 0 || script.scenes.some(([start, heading, action], i, rows) =>
            !Number.isFinite(start) || (i > 0 && start <= rows[i - 1][0]) ||
            start >= item.duration || !heading || !action)) {
        throw new Error('Incomplete screenplay or invalid scene times: ' + id);
      }
      writeAsset('screenplays/' + id + '.html', Buffer.from(renderScript(item, script)));
      published.add(id);
    }
  }
  writeAsset('screenplays/layout.css', fs.readFileSync(path.join(directory, 'layout.css')));
  return published;
}

module.exports = writeScreenplays;
