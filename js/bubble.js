'use strict';
/* 말풍선: 터미널에서 긁은 글자의 뜻과, 누른 폴더나 파일에 쓸 수 있는 명령을 그 자리에서 알려 준다.
 * 내용은 glossary.js가 계산하고 여기서는 보여주기만 한다. 바깥을 누르거나 Esc를 치면 닫히는 일은 브라우저(popover)가 맡는다. */

const bubble = document.body.appendChild(el('<div class="bubble" popover></div>'));

/* at = 말풍선이 가리킬 자리 { left, right, top, bottom }. 아래에 자리가 없으면 위에 띄운다. */
function openBubble(at, html) {
  bubble.innerHTML = `<div>${html}</div>`;
  bubble.showPopover();
  const { offsetWidth: w, offsetHeight: h } = bubble;
  const mid = (at.left + at.right) / 2;
  const x = Math.max(8, Math.min(innerWidth - w - 8, mid - w / 2));
  const up = at.bottom + 12 + h > innerHeight - 8 && at.top - 12 - h > 8;
  const y = up ? at.top - 12 - h : Math.max(8, Math.min(innerHeight - h - 8, at.bottom + 12));
  bubble.classList.toggle('up', up);
  bubble.style.cssText = `left:${x}px;top:${y}px;--tail:${Math.max(16, Math.min(w - 16, mid - x))}px`;
}

/* ── 터미널에서 긁은 글자 ── */

/* node 안에서 range가 차지하는 [시작, 끝] 글자 위치 */
function spanIn(node, range) {
  const all = document.createRange();
  all.selectNodeContents(node);
  const upTo = (box, i) => { const r = all.cloneRange(); r.setEnd(box, i); return r.toString().length; };
  return [
    range.compareBoundaryPoints(Range.START_TO_START, all) > 0 ? upTo(range.startContainer, range.startOffset) : 0,
    range.compareBoundaryPoints(Range.END_TO_END, all) < 0 ? upTo(range.endContainer, range.endOffset) : all.toString().length,
  ];
}

const MAX_WORDS = 12; // 한 번에 풀어 주는 조각 수

function explain(term) {
  const picked = getSelection();
  if (picked.isCollapsed || !term.contains(picked.anchorNode)) return;
  const range = picked.getRangeAt(0);
  const found = new Map(); // 뜻 → 그 뜻을 가진 글자들. 같은 뜻은 한 번만 보여준다
  for (const node of $$('.ps, .in, .buf, .out', term)) {
    if (!range.intersectsNode(node)) continue;
    const [from, to] = spanIn(node, range);
    let at = 0;
    for (const line of node.textContent.split('\n')) {
      const [a, b] = [Math.max(from - at, 0), Math.min(to - at, line.length)];
      at += line.length + 1;
      if (a >= b || found.size > MAX_WORDS) continue;
      const words = node.matches('.ps') ? promptWords(line) : node.matches('.out') ? outWords(line, node.src, node.matches('.bad')) : lineWords(line, /% $/.test(node.previousElementSibling?.textContent));
      const hits = pickWords(words, line, a, b, node.matches('.out'));
      const text = line.slice(a, b).trim();
      if (!hits.length && text && node.matches('.out') && sourceNote(node.src)) hits.push({ word: text, note: sourceNote(node.src) });
      for (const { word, note } of hits) found.set(note, (found.get(note) || new Set()).add(word));
    }
  }
  const list = [...found];
  if (!list.length) return;
  const code = (word) => `<code>${esc(word.length > 28 ? word.slice(0, 27) + '…' : word)}</code>`;
  openBubble(range.getBoundingClientRect(), `<dl class="b-words">${list.slice(0, MAX_WORDS).map(([note, words]) => (
    `<dt>${[...words].slice(0, 4).map(code).join(' ')}${words.size > 4 ? ` 외 ${words.size - 4}개` : ''}</dt><dd>${rich(note)}</dd>`)).join('')}</dl>${list.length > MAX_WORDS ? '<p class="b-tip">더 짧게 긁으면 그 부분만 알려 드려요.</p>' : ''}`);
}

/* 마우스는 손을 뗄 때, 손가락으로 고를 때는 손을 떼고 고른 범위가 멈췄을 때 뜻을 보여준다. */
const touch = { on: false, down: false, term: null, timer: 0 };
const pickedTerm = () => getSelection().anchorNode?.parentElement?.closest('.lab .term');
function settle(ms) {
  clearTimeout(touch.timer);
  const term = touch.on && !touch.down && pickedTerm();
  if (term) touch.timer = setTimeout(() => explain(term), ms);
}
addEventListener('pointerdown', (e) => Object.assign(touch, { on: e.pointerType === 'touch', down: true, term: e.target.closest('.lab .term') }), true);
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { touch.down = false; settle(60); }, true);
document.addEventListener('selectionchange', () => settle(450));
addEventListener('mouseup', () => { if (!touch.on && touch.term) setTimeout(() => explain(touch.term)); }); // 손을 떼는 순간 브라우저가 열린 말풍선을 닫으므로, 그다음에 연다
/* 다시 글자를 치기 시작하면 닫는다. 골라 둔 글자를 복사하는 Ctrl+C에는 그대로 둔다. */
addEventListener('keydown', (e) => {
  if (!bubble.contains(document.activeElement) && !e.ctrlKey && !e.metaKey && !['Shift', 'Alt'].includes(e.key)) bubble.hidePopover();
}, true);

/* ── 누른 폴더나 파일 ── */

/* fill(명령, 바꿔 적을 글자)는 터미널의 입력 줄에 명령을 적어 준다. 실행은 학습자가 Enter로 한다. */
function showWays(world, path, at, fill) {
  const it = waysFor(world, path);
  if (!it) return openBubble(at, `<p>${rich(`지금 이 자리에는 ${josa(nameOf(path), '이', '가')} 없어요.`)}</p>`);
  openBubble(at, `<header>${fileArt(it.name, it.dir, 26)}<div><b>${esc(it.name)}</b><span>${rich(it.about)}</span></div></header>
    <ul class="b-ways">${it.ways.map((w, i) => `<li><button data-i="${i}" class="${w.warn ? 'warn' : ''}"><span>${w.label}</span><code>${esc(w.cmd)}</code></button></li>`).join('')}</ul>
    ${it.tip ? `<p class="b-tip">${rich(it.tip)}</p>` : ''}${it.ways.some((w) => w.warn) ? '<p class="b-tip red">지우면 휴지통을 거치지 않아서 되살릴 수 없어요.</p>' : ''}
    ${it.ways.length ? '<footer>누르면 터미널에 적어 드려요. 실행은 Enter로 직접 하세요.</footer>' : ''}`);
  $$('[data-i]', bubble).forEach((b) => b.addEventListener('click', () => {
    const { cmd, pick } = it.ways[b.dataset.i];
    bubble.hidePopover();
    fill(cmd, pick);
  }));
}
