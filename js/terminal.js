'use strict';
/* 터미널 화면
 * 입력 줄 편집, 명령 이력, Tab 자동완성, less와 tail -f 화면을 맡는다.
 * 실행은 host.run(line, io)에 맡기고, 돌아온 출력만 그린다. */

const KEEP_LINES = 2000; // 화면에 남겨 두는 최근 출력 줄 수

/* 터미널 색상 코드(\x1b[1;34m … \x1b[0m)를 <span class="a1 a34">로 바꾼다. */
const ansi = (text) => esc(text).replace(/\x1b\[([\d;]+)m([^\x1b]*)(?:\x1b\[0m)?/g, (_, code, s) => (
  `<span class="${code.split(';').map((n) => 'a' + n).join(' ')}">${s}</span>`));

/* 화면 폭에 맞춰 긴 줄을 접는다. less가 한 화면에 몇 줄을 담을지 셀 때 쓴다. */
function fold(line, cols) {
  const rows = [''];
  let used = 0;
  for (const ch of line) {
    const w = wide(ch);
    if (used + w > cols) { rows.push(''); used = 0; }
    rows[rows.length - 1] += ch;
    used += w;
  }
  return rows;
}

/* Tab 자동완성: 커서 앞의 글에서 마지막 단어를 찾아 이어질 수 있는 이름을 모은다.
 * → { typed 이미 쓴 이름, prefix 그 앞의 폴더 경로, items: [{ name, dir }], quote } */
function completion(world, before) {
  const raw = /(?:\\.|"[^"]*"?|'[^']*'?|[^\s|;&<>"'\\])*$/.exec(before)[0];
  const head = before.slice(0, before.length - raw.length);
  const quote = /^["']/.exec(raw)?.[0] || '';
  const cut = raw.lastIndexOf('/') + 1;
  const prefix = raw.slice(0, cut);
  const bare = (s) => (quote ? s.replace(quote, '') : s.replace(/\\(.)/g, '$1'));
  const typed = bare(cut ? raw.slice(cut) : raw);
  const found = (items) => ({ raw, prefix: cut ? prefix : quote, typed, quote, items: items.filter((x) => x.name.startsWith(typed)) });

  if (/(^|[|;&]|\bsudo)\s*$/.test(head) && !cut) return found(Object.keys(CMDS).sort().map((name) => ({ name })));

  const fs = Shell.fs(world);
  const who = Shell.who(world);
  const w = fs.walk(bare(prefix).replace(/^~(?=\/)/, Shell.home(Shell.host(world), who.name)) || '.', Shell.sess(world).cwd, who);
  const dir = w.ino && fs.get(w.ino);
  if (!dir || !dir.dir || !can(dir, who, 4)) return found([]);
  const onlyDirs = /(^|[|;&])\s*(cd|rmdir)\s+$/.test(head);
  return found(fs.list(dir).filter((n) => (typed[0] === '.' || n.name[0] !== '.') && (n.dir || !onlyDirs)));
}

/* 키보드에 Ctrl이 없는 휴대폰에서 쓰는 단추. 좁은 화면과 손가락으로 쓰는 화면에만 보인다(css/screens.css). */
const TOUCH_KEYS = { follow: [['stop', '지켜보기 멈추기']], stdin: [['end', '입력 끝내기'], ['stop', '취소']], more: [['stop', '취소']], pager: [['b', '이전 화면'], [' ', '다음 화면'], ['q', '닫기']] };
const touchKeys = (mode) => (TOUCH_KEYS[mode] || []).map(([k, name]) => `<button data-k="${k}">${name}</button>`).join('');

class Terminal {
  /* host = { prompt() → HTML, run(line, io) → 실행 결과, world() → 지금 상태, live(path) → tail -f에서 새로 쌓일 줄, cancel() } */
  constructor(host, banner = '') {
    this.host = host;
    this.hist = [];
    this.el = el(`<div class="term">
      <div class="screen" role="log" aria-label="터미널 출력"><div class="blk"><span class="live"><span class="ps"></span><span class="buf"></span></span></div></div>
      <textarea class="key" rows="1" spellcheck="false" autocomplete="off" autocapitalize="none" aria-label="터미널 명령 입력" aria-description="Tab은 이름 자동완성이에요. 터미널 밖으로 나가려면 Esc를 누른 다음 Tab을 누르세요."></textarea>
      <div class="keys"></div>
      <span class="probe" aria-hidden="true">MMMMMMMMMM</span>
    </div>`);
    this.screen = $('.screen', this.el);
    this.block = $('.blk', this.el);
    this.live = $('.live', this.el);
    this.key = $('.key', this.el);

    this.key.addEventListener('keydown', (e) => this.onKey(e));
    this.key.addEventListener('input', () => this.onInput());
    for (const type of ['keyup', 'select', 'focus', 'compositionupdate']) this.key.addEventListener(type, () => this.draw());
    // 이미 고른 글자 위에서 다시 끌면 글자를 옮기지 않고 새로 고른다. 실제 터미널과 같다.
    this.el.addEventListener('mousedown', (e) => { if (e.detail === 1 && !e.button && !e.shiftKey) getSelection().removeAllRanges(); });
    // 글자를 드래그해서 고르는 중이 아니면, 어디를 눌러도 입력할 수 있게 한다.
    this.el.addEventListener('mouseup', () => { if (getSelection().isCollapsed) this.focus(); });
    this.el.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) this.press(b.dataset.k); });
    if (banner) this.screen.prepend(el(banner));
    this.ready();
  }

  focus() { (this.pager ? this.pager.el : this.key).focus({ preventScroll: true }); }
  /* 한 줄에 들어가는 글자 수 */
  cols() {
    const ch = $('.probe', this.el).getBoundingClientRect().width / 10;
    return ch ? Math.max(24, Math.floor(this.screen.clientWidth / ch)) : 80;
  }

  /* ── 출력 ──
   * 긁은 글자의 뜻을 찾을 수 있게 프롬프트(ps), 입력한 줄(in), 출력(out)을 나누어 담는다. */
  put(html) { this.live.insertAdjacentHTML('beforebegin', html); }
  keep(value, end = '') { this.put(`<span class="ps">${this.prompt()}</span><span class="${this.mode === 'stdin' ? '' : 'in'}" data-os="${this.live.dataset.os}">${esc(value)}</span>${end}\n`); }
  print(fd, s) {
    if (fd === 'sim') return this.note(s);
    const lines = chunks(s);
    if (lines.length > KEEP_LINES) s = lines.slice(-KEEP_LINES).join('');
    this.put(`<span class="${{ 1: 'out', 2: 'out bad' }[fd] || ''}">${ansi(s)}</span>`);
    this.live.previousSibling.src = this.src;
  }
  /* 실제 출력과 구분되는 시뮬레이터의 안내 */
  note(text) {
    this.nextBlock();
    this.screen.insertBefore(el(`<div class="note"><b>시뮬레이터 안내</b><span>${rich(text)}</span></div>`), this.block);
  }
  /* 끝난 출력은 따로 묶어 두고 새 묶음에서 입력을 받는다. 글자를 칠 때마다 전체를 다시 그리지 않기 위해서다. */
  nextBlock() {
    if (this.block.firstChild === this.live) return;
    this.block = this.screen.appendChild(el('<div class="blk"></div>'));
    this.block.append(this.live);
    let total = 0;
    for (const b of [...this.screen.children].reverse()) {
      total += (b.textContent.match(/\n/g) || []).length;
      if (total > KEEP_LINES) b.remove();
    }
  }
  clear() { this.screen.replaceChildren(this.block); this.block.replaceChildren(this.live); }

  /* 다음 입력을 받을 준비를 한다. */
  ready(mode = 'line') {
    this.mode = mode;
    if (mode === 'line') {
      this.job = null;
      clearInterval(this.timer);
      if (this.block.textContent.slice(0, -this.live.textContent.length || undefined).endsWith('\n')) this.nextBlock();
    }
    this.at = this.hist.length;
    this.key.value = '';
    $('.keys', this.el).innerHTML = touchKeys(mode);
    $('.ps', this.live).innerHTML = this.prompt();
    this.live.dataset.os = osOf(Shell.host(this.host.world())).id; // 긁은 글자의 뜻은 그 줄을 입력한 환경에 맞춘다
    this.draw();
    this.el.scrollTop = this.el.scrollHeight;
  }
  prompt() { return { line: this.host.prompt(), more: `${osOf(Shell.host(this.host.world())).mac ? this.open : ''}&gt; ` }[this.mode] || ''; }

  draw() {
    const { value, selectionStart: at } = this.key;
    const end = Math.max(at + 1, this.key.selectionEnd); // 골라 둔 글자가 있으면 커서가 그만큼 넓어진다
    const buf = $('.buf', this.live);
    buf.innerHTML = this.mode === 'follow' ? '<span class="cur"> </span>' : `${esc(value.slice(0, at))}<span class="cur">${esc(value.slice(at, end) || ' ')}</span>${esc(value.slice(end))}`;
    const cur = $('.cur', buf); // 한글 조합 창이 커서 옆에 뜨도록 입력 칸을 커서 자리로 옮긴다
    Object.assign(this.key.style, { left: cur.offsetLeft + 'px', top: cur.offsetTop + 'px' });
  }

  /* ── 실행 ── */
  submit(value, demo) {
    if (this.mode === 'ask') this.job.answers.push(value); // 답은 실행 결과에 포함되어 함께 출력된다
    else this.keep(value);
    if (this.mode === 'stdin') { this.job.typed += value + '\n'; return this.ready('stdin'); }
    if (this.mode === 'more') this.job.line += '\n' + value;
    if (this.mode === 'line') {
      if (!value.trim()) return this.ready();
      if (value !== this.hist.at(-1)) this.hist.push(value);
      this.job = { line: value, answers: [], typed: '', shown: 0, demo };
    }
    this.exec();
  }
  exec() {
    const { line, answers, stdin, demo } = this.job;
    const res = this.host.run(line, { answers, stdin, demo, cols: this.cols(), hist: this.hist });
    if (res.clear) this.clear();
    this.src = sourceOf(res);
    let skip = this.job.shown; // y/n 질문에 답하면 처음부터 다시 계산하므로, 이미 보여준 글자는 건너뛴다
    for (const { fd, s } of res.out) {
      if (s.length > skip) this.print(fd, s.slice(skip));
      skip = Math.max(0, skip - s.length);
    }
    this.job.shown = res.out.reduce((n, o) => n + o.s.length, 0);
    this.open = res.open;
    if (res.need) return this.ready(res.need);
    if (res.follow) return this.follow(res.follow);
    this.ready();
    if (res.pager) this.openPager(res.pager);
  }

  /* ── 키보드 ── */
  onInput() {
    const lines = this.key.value.split('\n'); // 여러 줄을 붙여 넣으면 앞줄부터 차례로 실행한다
    if (lines.length > 1) {
      for (const line of lines.slice(0, -1)) this.submit(line);
      this.key.value = lines.at(-1);
    }
    this.draw();
  }

  onKey(e) {
    this.typing = null; // 시연 중에 키를 누르면 시연을 멈춘다
    if (e.isComposing) return;
    const { key } = this;
    const ctrl = e.ctrlKey && !e.altKey && !e.metaKey;
    const k = e.key.toLowerCase();
    const stop = () => e.preventDefault();
    const set = (value, at = value.length) => { stop(); key.value = value; key.setSelectionRange(at, at); this.draw(); };
    const again = this.lastTab;
    const leave = this.leaving; // Esc를 누른 다음의 Tab은 자동완성이 아니라 다음 단추로 옮겨 간다
    this.lastTab = false;
    this.leaving = e.key === 'Escape';
    if (e.key === 'Tab' && (leave || this.mode === 'follow')) return;

    if (ctrl && k === 'c') {
      if (!getSelection().isCollapsed) return; // 골라 둔 글자가 있으면 복사
      stop();
      return this.cancel();
    }
    if (this.mode === 'follow') return stop();
    if (e.key === 'Enter') { stop(); const v = key.value; key.value = ''; return this.submit(v); }
    if (e.key === 'Tab' && !e.shiftKey && !ctrl) { stop(); return this.complete(again); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (this.mode !== 'line') return stop();
      if (this.at === this.hist.length) this.draft = key.value;
      this.at = Math.max(0, Math.min(this.hist.length, this.at + (e.key === 'ArrowUp' ? -1 : 1)));
      return set(this.at === this.hist.length ? this.draft || '' : this.hist[this.at]);
    }
    if (e.key === 'PageUp' || e.key === 'PageDown') { stop(); this.el.scrollTop += (e.key === 'PageUp' ? -0.9 : 0.9) * this.el.clientHeight; return; }
    if (!ctrl) return;
    const { value, selectionStart: at } = key;
    if (k === 'l') { stop(); this.clear(); this.draw(); }
    if (k === 'a') set(value, 0);
    if (k === 'e') set(value);
    if (k === 'u') set(value.slice(at), 0);
    if (k === 'k') set(value.slice(0, at));
    if (k === 'd') {
      stop();
      if (this.mode === 'stdin') this.press('end');
      else if (this.mode === 'line' && !value) this.submit('exit');
    }
  }

  /* 휴대폰용 단추. b, 스페이스, q는 less에서 누르는 키와 같다. */
  press(k) {
    if (k === 'stop') return this.cancel();
    if (k !== 'end') return this.page(k);
    const { value } = this.key;
    this.job.stdin = this.job.typed + value;
    this.put(esc(value));
    this.exec();
  }

  cancel() {
    this.keep(this.key.value, '^C');
    this.ready();
    this.host.cancel();
  }

  complete(again) {
    const { value, selectionStart: at } = this.key;
    const { raw, prefix, typed, quote, items } = completion(this.host.world(), value.slice(0, at));
    if (!items.length) return;
    let common = items[0].name;
    while (!items.every((x) => x.name.startsWith(common))) common = common.slice(0, -1);
    const safe = quote ? common : common.replace(/[\s'"\\$`*?[\](){}<>|;&!]/g, '\\$&');
    const tail = items.length > 1 ? '' : items[0].dir ? '/' : quote + ' ';
    if (items.length > 1 && common === typed) {
      if (!again) { this.lastTab = true; return; }
      const list = columns(items.map((x) => ({ text: x.name + (x.dir ? '/' : ''), show: x.name + (x.dir ? '/' : '') })), this.cols());
      this.keep(value);
      this.put(esc(list));
      this.el.scrollTop = this.el.scrollHeight;
      return;
    }
    const left = value.slice(0, at - raw.length) + prefix + safe + tail;
    this.key.value = left + value.slice(at);
    this.key.setSelectionRange(left.length, left.length);
    this.draw();
  }

  /* 말풍선에서 고른 명령을 입력 줄에 적어 둔다. 바꿔 적을 글자(pick)는 골라 두어서 바로 고쳐 쓸 수 있다. */
  fill(line, pick) {
    this.typing = null;
    if (this.pager) this.closePager();
    if (this.mode !== 'line') this.cancel();
    this.key.value = line;
    this.focus();
    const at = pick ? line.lastIndexOf(pick) : line.length;
    this.key.setSelectionRange(at, at + (pick || '').length);
    this.draw();
    this.el.scrollTop = this.el.scrollHeight;
  }

  /* 시연: 사람이 치는 것처럼 한 글자씩 입력하고 실행한다. */
  async demo(line) {
    const id = (this.typing = {});
    const rest = (ms) => new Promise((done) => setTimeout(done, ms));
    this.key.value = '';
    for (const ch of line) {
      await rest(50 + Math.random() * 60);
      if (this.typing !== id) return;
      this.key.value += ch;
      this.draw();
    }
    await rest(400);
    if (this.typing !== id) return;
    this.key.value = '';
    this.submit(line, true);
  }

  /* ── tail -f ── */
  follow({ path, then, text = '' }) {
    this.ready('follow');
    const lines = this.host.live(path);
    if (!lines) return; // 아무도 쓰지 않는 파일이면 새 줄 없이 기다린다
    let i = 0;
    let shown = 0;
    /* 줄 번호(-n)와 앞뒤 줄(-A, -B)이 이어지도록, 뒤에 이어진 grep에는 처음부터 다시 넣고 새로 나온 글자만 보여준다. */
    const sift = (more) => {
      text += more;
      const all = Shell.run(this.host.world(), then, { stdin: text }).out.map((o) => o.s).join('');
      const fresh = all.slice(shown);
      shown = all.length;
      return fresh;
    };
    if (then) sift('');
    this.timer = setInterval(() => {
      const line = `${stamp(new Date())} ${lines[i++ % lines.length]}\n`;
      this.print(1, then ? sift(line) : line);
      if (i % 100 === 0) this.nextBlock(); // 오래 켜 두어도 화면에는 최근 줄만 남긴다
      this.draw();
      this.el.scrollTop = this.el.scrollHeight;
    }, 1600);
  }

  /* ── less ── */
  openPager({ title, text, chop }) {
    const rows = text.replace(/\n$/, '').split('\n').flatMap((line) => fold(line, this.cols()).slice(0, chop ? 1 : undefined));
    const box = this.el.appendChild(el('<div class="pager" tabindex="-1"><pre class="out"></pre><span></span><div class="keys">' + touchKeys('pager') + '</div></div>'));
    $('pre', box).src = this.src;
    box.addEventListener('keydown', (e) => this.pagerKey(e));
    this.pager = { title, rows, at: 0, el: box };
    this.el.scrollTop = 0;
    this.drawPager();
    this.focus(); // 입력 칸에서 벗어나야 한글 입력 상태에서도 q가 눌린다
  }
  drawPager() {
    const p = this.pager;
    const size = Math.max(3, Math.floor($('pre', p.el).clientHeight / parseFloat(getComputedStyle(this.el).lineHeight)));
    const last = Math.max(0, p.rows.length - size);
    p.size = size;
    p.at = Math.max(0, Math.min(last, p.at));
    $('pre', p.el).textContent = p.rows.slice(p.at, p.at + size).join('\n') + '\n~'.repeat(Math.max(0, size - p.rows.length));
    const foot = p.at >= last ? '(END)' : p.moved ? ':' : p.title || ':';
    $('span', p.el).innerHTML = foot === ':' ? ':' : `<em>${esc(foot)}</em>`;
  }
  pagerKey(e) {
    if (e.key === 'Tab') return;
    e.preventDefault();
    this.page(e.code === 'KeyQ' || (e.ctrlKey && e.key === 'c') ? 'q' : e.key); // 한글 입력 상태에서도 q가 눌린다
  }
  page(key) {
    const p = this.pager;
    const move = { ' ': p.size, f: p.size, PageDown: p.size, b: -p.size, PageUp: -p.size, ArrowDown: 1, j: 1, Enter: 1, ArrowUp: -1, k: -1, g: -1e9, Home: -1e9, G: 1e9, End: 1e9 }[key];
    if (key === 'q') return this.closePager();
    if (move) { p.at += move; p.moved = true; this.drawPager(); }
  }
  closePager() {
    this.pager?.el.remove();
    this.pager = null;
    this.draw();
    this.focus();
    this.el.scrollTop = this.el.scrollHeight;
  }

  /* 화면 크기가 바뀌었을 때 */
  refit() {
    this.draw();
    if (this.pager) this.drawPager();
    else this.el.scrollTop = this.el.scrollHeight;
  }
  destroy() { clearInterval(this.timer); this.typing = null; }
}
