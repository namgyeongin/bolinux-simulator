'use strict';
/* 창 모양과 파일 화면
 *   기초     리눅스 바탕화면의 터미널 창 + 따로 떨어진 Windows 탐색기와 메모장
 *            맥에서는 맥 바탕화면의 터미널 창 + 따로 떨어진 Finder와 텍스트 편집기
 *   개발환경의 VS Code 창(프로젝트 탐색기 + 편집기 + 터미널)
 *   운영환경의 MobaXterm 창(서버 탭 + 원격 파일 목록 + 터미널). 맥에서는 맥의 터미널 모양이다
 *
 * 화면은 view만 읽어서 그린다. 파일을 바꾸는 일은 오직 터미널의 명령만 한다.
 * view = { a 명령 전 상태, b 명령 후 상태, acts 명령이 한 일, name 명령 이름 }  상태 = { fs, cwd, host, user } */

const extOf = (name) => /[^.]\.([^.]+)$/.exec(name)?.[1].toLowerCase() || '';

/* 폴더 하나의 전후를 비교해 목록을 만든다. state: new 새로 생김, gone 사라짐, mod 바뀜 */
function compareDir(dir, a, b, all) {
  const A = a.fs.at(dir)?.kids || new Map();
  const B = b.fs.at(dir)?.kids || new Map();
  return [...new Set([...A.keys(), ...B.keys()])].map((name) => {
    const before = a.fs.get(A.get(name));
    const after = b.fs.get(B.get(name));
    const n = after || before;
    const same = before && after && before.text === after.text && before.mode === after.mode;
    return { n, path: joinOf(dir, name), state: !before ? 'new' : !after ? 'gone' : same || n.dir ? '' : 'mod' };
  }).filter((x) => all || x.state === 'new' || x.n.name[0] !== '.')
    .sort((x, y) => (!b.fs.mac && y.n.dir - x.n.dir) || byName(x.n.name, y.n.name)); // Finder는 폴더를 앞으로 모으지 않는다
}

/* ── Windows 11 탐색기 ─────────────────────────────────────── */

const bytesOf = (n) => n.size ?? toBytes(n.text).length;
const clock = (d) => `${d.getHours() < 12 ? '오전' : '오후'} ${d.getHours() % 12 || 12}:${two(d.getMinutes())}`;
const winType = (n) => (n.dir ? '파일 폴더' : { txt: '텍스트 문서', '': '파일' }[extOf(n.name)] || extOf(n.name).toUpperCase() + ' 파일');
const winDate = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${clock(d)}`;
};

class WinExplorer {
  constructor() {
    this.el = el(this.html());
    this.note = new Notepad();
    this.el.append(this.note.el);
  }
  html() {
    const tool = (name, label = '') => `<span class="w-tool">${icon(name)}${label && `<em>${label}</em>`}</span>`;
    return `<section class="win" aria-label="Windows 탐색기 모습으로 본 현재 폴더">
      <div class="w-win">
        <div class="w-tabs"><span class="w-tab">${art('folder', 16)}<b></b>${icon('x', 12)}</span><span class="w-plus">${icon('plus', 14)}</span><span class="w-ctl">${icon('min')}${icon('max', 14)}${icon('x')}</span></div>
        <div class="w-nav">${icon('back')}${icon('forward')}${icon('up')}${icon('refresh')}<div class="w-addr">${art('folder', 16)}<span></span></div><div class="w-find"><span></span>${icon('search', 14)}</div></div>
        <div class="w-bar">${tool('plus', '새로 만들기')}<i></i>${['cut', 'copy', 'paste', 'rename', 'share', 'trash'].map((n) => tool(n)).join('')}<i></i>${tool('sort', '정렬')}${tool('list', '보기')}${tool('dots')}</div>
        <div class="w-body">
          <nav class="w-side"><span>${icon('home')}홈</span><span>${icon('picture')}갤러리</span><hr><span>${icon('pc')}내 PC</span><span>${icon('net')}네트워크</span><span class="on">${art('penguin', 15)}Linux</span></nav>
          <div class="w-main"></div>
        </div>
        <div class="w-foot"><span></span><em>두 번 누르면 쓸 수 있는 명령을 알려 줘요</em></div>
      </div>
    </section>`;
  }
  /* 이름 옆에 보여줄 칸들 */
  get heads() { return ['수정한 날짜', '유형', '크기']; }
  cells(n) { return [winDate(n.mtime), winType(n), n.dir ? '' : Math.ceil(bytesOf(n) / 1024).toLocaleString() + 'KB']; }

  update({ a, b, acts, name }) {
    const cwd = b.cwd;
    const act = (...kinds) => acts.filter((k) => kinds.includes(k.k));
    const found = act('find')[0];
    const files = found ? [] : this.opened(a, b, acts);
    const all = act('list').some((k) => k.all);
    const moved = act('copy', 'move')[0];
    const other = act('list', 'new', 'touch', 'del', 'sink').map((k) => (k.k === 'list' ? k.path : upOf(k.path))).find((p) => p !== cwd);
    // 두 폴더가 함께 바뀌거나 다른 폴더를 들여다볼 때는 나란히 보여준다. 메모장에 가리지 않게 연 파일이 있는 폴더가 먼저다
    const dirs = moved ? [...new Set([upOf(moved.from), upOf(moved.to)])] : [...new Set([files[0] ? upOf(files[0].path) : cwd, cwd, other || cwd])];
    const picked = new Set([...files.map((f) => f.path), ...act('list').filter((k) => k.one).map((k) => joinOf(k.path, k.names[0]))]);

    $('.w-tab b', this.el).textContent = nameOf(cwd);
    $('.w-addr span', this.el).textContent = cwd;
    $('.w-find span', this.el).textContent = found ? found.name || '검색' : `${nameOf(cwd)} 검색`;
    const addr = $('.w-addr', this.el);
    addr.classList.remove('flash');
    if (name === 'pwd' || a.cwd !== cwd) { void addr.offsetWidth; addr.classList.add('flash'); }

    const main = $('.w-main', this.el);
    if (found) main.innerHTML = this.results(found, b);
    else main.innerHTML = dirs.map((dir) => this.pane(dir, compareDir(dir, a, b, all), dirs.length > 1, picked)).join('');
    this.note.open(files);
    main.classList.toggle('in', a.cwd !== cwd);
    const count = compareDir(cwd, a, b, all).filter((x) => x.state !== 'gone').length;
    $('.w-foot span', this.el).textContent = found ? `${found.hits.length}개 항목` : `${count}개 항목`;
  }

  pane(dir, items, titled, picked) {
    const rows = items.map(({ n, path, state }) => `<div class="w-row ${state} ${n.name[0] === '.' ? 'hid' : ''} ${picked.has(path) ? 'sel' : ''}" tabindex="0" role="button" data-p="${esc(path)}">
      <span>${fileArt(n.name, n.dir, 18)}<b>${esc(n.name)}</b></span>${this.cells(n).map((x) => `<span>${x}</span>`).join('')}</div>`).join('');
    return `<div class="w-pane">${titled ? `<p>${art('folder', 14)}${esc(dir)}</p>` : ''}
      <div class="w-row head">${['이름', ...this.heads].map((x) => `<span>${x}</span>`).join('')}</div>
      <div class="w-list">${rows || '<div class="w-empty">이 폴더는 비어 있습니다.</div>'}</div></div>`;
  }
  results({ hits }, { fs, cwd }) {
    const rows = hits.map((path) => ({ path, n: fs.at(path) })).filter((x) => x.n)
      .map(({ path, n }) => `<div class="w-row found" tabindex="0" role="button" data-p="${esc(path)}"><span>${fileArt(n.name, n.dir, 18)}<b>${esc(n.name || '/')}</b></span><span class="w-path">${esc(upOf(path))}</span></div>`).join('');
    return `<div class="w-pane"><div class="w-row head found"><span>이름</span><span>폴더 경로</span></div><div class="w-list">${rows || '<div class="w-empty">검색 조건과 일치하는 항목이 없습니다.</div>'}</div></div>`;
  }
  /* 명령이 읽거나 저장한 파일을 메모장으로 연다. 결과를 저장했으면 읽은 파일 대신 저장한 파일을 연다. */
  opened(a, b, acts) {
    const text = (s, path) => s.fs.at(path)?.text || '';
    const saved = acts.find((k) => k.k === 'sink');
    if (saved) {
      const first = saved.how === '>>' ? text(a, saved.path).split('\n').length - 1 : 0; // 새로 쓴 첫 줄
      return [{ path: saved.path, rows: chunks(text(b, saved.path)), mark: 'new', on: (i) => i >= first, first }];
    }
    const { paths = [], keep } = acts.find((k) => k.k === 'lines') || {};
    const kept = new Set(keep);
    let base = 0;
    return paths.filter(Boolean).map((path) => {
      const rows = chunks(text(b, path));
      const from = base;
      base += rows.length;
      const part = rows.some((_, i) => !kept.has(from + i)); // head와 tail은 파일의 일부만 출력한다
      const on = (i) => !!keep && part && kept.has(from + i);
      return { path, rows, mark: 'sel', on, first: Math.max(0, rows.findIndex((_, i) => on(i))) };
    });
  }
}

/* ── Windows 11 메모장 ────────────────────────────────────── */

const NOTE_ROWS = 500; // 긴 파일은 강조할 줄 근처만 그린다

class Notepad {
  constructor() {
    this.el = el('<section class="n-win" aria-label="메모장" hidden></section>');
    this.el.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-i]');
      if (e.target.closest('.i-x')) this.open([]);
      else if (tab) this.draw(Number(tab.dataset.i));
    });
  }
  /* files = [{ path, rows 줄 목록, on(i) 강조할 줄인가, mark 강조하는 까닭(sel 출력한 줄, new 새로 쓴 줄), first 강조할 첫 줄 }] */
  open(files) {
    this.files = files;
    this.el.hidden = true;
    if (!files.length) return;
    void this.el.offsetWidth; // 이미 열려 있었어도 새로 여는 움직임이 보이게
    this.el.hidden = false;
    this.draw(0);
  }
  draw(now) {
    const { path, rows, on, mark, first } = this.files[now];
    const from = Math.max(0, Math.min(first, rows.length - NOTE_ROWS));
    const size = [...rows.join('')].length;
    this.el.innerHTML = `
      <div class="n-tabs">${this.files.map((f, i) => `<span class="${i === now ? 'on' : ''}" data-i="${i}" title="${esc(f.path)}">${art('notepad', 16)}<b>${esc(nameOf(f.path))}</b>${icon('x', 11)}</span>`).join('')}${icon('plus', 13)}<span class="w-ctl">${icon('min')}${icon('max', 14)}${icon('x')}</span></div>
      <div class="n-menu"><span>파일</span><span>편집</span><span>보기</span>${icon('gear', 15)}</div>
      <div class="n-text">${rows.slice(from, from + NOTE_ROWS).map((row, i) => `<p class="${on(from + i) ? mark : ''}">${esc(plain(row)) || '<br>'}</p>`).join('')}</div>
      <div class="n-foot"><span>줄 ${first + 1}, 열 1</span><span>${size.toLocaleString()}자</span><span>100%</span><span>Unix (LF)</span><span>UTF-8</span></div>`;
    const text = $('.n-text', this.el);
    const at = first && text.children[first - from];
    if (at) text.scrollTop = at.offsetTop - text.offsetTop - text.clientHeight / 3;
  }
}

/* ── macOS Finder와 터미널 ─────────────────────────────────── */

const LIGHTS = '<span class="lights"><i></i><i></i><i></i></span>'; // 창 왼쪽 위의 빨강·노랑·초록 단추

/* 하는 일은 탐색기와 같아서 틀과 목록의 칸만 다르다. */
class Finder extends WinExplorer {
  html() {
    const spots = (title, list) => `<em>${title}</em>${list.map(([i, name]) => `<span>${icon(i)}${name}</span>`).join('')}`;
    return `<section class="win finder" aria-label="Finder 모습으로 본 현재 폴더">
      <div class="w-win">${LIGHTS}
        <nav class="w-side">${spots('즐겨찾기', [['wifi', 'AirDrop'], ['blocks', '응용 프로그램'], ['pc', '데스크탑'], ['doc', '문서'], ['download', '다운로드']])}${spots('위치', [['server', 'Macintosh HD']])}</nav>
        <div class="f-body">
          <div class="f-bar">${icon('back')}${icon('forward')}<span class="w-tab"><b></b></span>${icon('list')}${icon('share')}<div class="w-find">${icon('search', 14)}<span></span></div></div>
          <div class="w-main"></div>
          <div class="w-addr">${art('folder', 14)}<span></span></div>
          <div class="w-foot"><span></span><em>두 번 누르면 쓸 수 있는 명령을 알려 줘요</em></div>
        </div>
      </div>
    </section>`;
  }
  get heads() { return ['수정일', '크기', '종류']; }
  cells(n) {
    const d = new Date(n.mtime);
    const size = n.dir || bytesOf(n);
    return [`${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. ${clock(d)}`, n.dir ? '--' : size < 1000 ? `${size}바이트` : `${Math.round(size / 1000).toLocaleString()}KB`,
      n.dir ? '폴더' : { txt: '일반 텍스트 문서', jpg: 'JPEG 이미지', log: '로그 파일', sh: '셸 스크립트' }[extOf(n.name)] || '문서'];
  }
}

class MacFrame {
  constructor() {
    this.el = el(`<section class="os macos" aria-label="맥 터미널">
      <div class="k-top"><b>터미널</b>${['셸', '편집', '보기', '윈도우', '도움말'].map((x) => `<span>${x}</span>`).join('')}<time></time></div>
      <div class="k-win"><div class="k-bar">${LIGHTS}${art('folder', 15)}<b></b></div><div class="slot"></div></div>
    </section>`);
  }
  attach(terms) { $('.slot', this.el).append(terms[0].el); }
  update({ b }) {
    const d = new Date();
    $('time', this.el).textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]}) ${clock(d)}`;
    $('.k-bar b', this.el).textContent = `${b.fs.mac ? `${nameOf(b.cwd)} — -zsh` : `${b.user} — ssh ${b.host}`} — 80×24`;
  }
}

/* ── 리눅스 바탕화면과 GNOME 터미널 ─────────────────────────
 * 왼쪽의 독과 보라색 터미널은 우분투만의 모습이다. 나머지는 GNOME의 기본 모습에 저마다의 색만 입힌다. */

class LinuxFrame {
  constructor({ kind, name, tint }) {
    this.el = el(`<section class="os ${kind === 'Ubuntu' ? 'ubuntu' : 'ubuntu gnome'}" style="--c:${tint}" aria-label="${name} 터미널">
      <div class="u-top"><span class="u-ws"><i></i><i></i></span><time></time><span class="u-tray">${icon('wifi', 14)}${icon('sound', 14)}${icon('power', 14)}</span></div>
      <div class="u-desk">
        <div class="u-dock" aria-hidden="true"><span class="fx"></span><span class="nau">${art('folder', 24)}</span><span class="trm on">&gt;_</span><span class="set">${icon('gear', 20)}</span><span class="app">${'<i></i>'.repeat(9)}</span></div>
        <div class="u-win">
          <div class="u-bar"><span class="u-btn">${icon('tab')}</span><b></b><span class="u-btn">${icon('search')}</span><span class="u-btn">${icon('list')}</span><span class="u-rnd">${icon('min', 12)}</span><span class="u-rnd">${icon('max', 10)}</span><span class="u-rnd">${icon('x', 12)}</span></div>
          <div class="slot"></div>
        </div>
      </div>
    </section>`);
  }
  attach(terms) { $('.slot', this.el).append(terms[0].el); }
  update({ b }) {
    const d = new Date();
    $('time', this.el).textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${two(d.getHours())}:${two(d.getMinutes())}`;
    $('.u-bar b', this.el).textContent = `${b.user}@${b.host}: ${tilde(b.cwd, Shell.home({}, b.user))}`;
  }
}

/* ── VS Code ─────────────────────────────────────────────── */

const paintCode = (line, name) => (extOf(name) === 'md' && /^#/.test(line) ? `<i class="hd">${esc(line)}</i>` : esc(line).replace(
  /(#.*$)|(&quot;.*?&quot;)|\b(from|import|def|return|assert|echo|mkdir|cp|print)\b|\b(\d+(?:\.\d+)?)\b/g,
  (m, note, text, word) => `<i class="${note ? 'cm' : text ? 'st' : word ? 'kw' : 'nu'}">${m}</i>`));

class CodeFrame {
  constructor({ root, base, mac }) {
    Object.assign(this, { root, base, mac, open: new Set([root]), file: null });
    const bar = ['files', 'search', 'branch', 'debug', 'blocks'].map((n, i) => `<span class="${i ? '' : 'on'}">${icon(n, 22)}</span>`).join('');
    this.el = el(`<section class="os code ${mac ? 'apple' : ''}" aria-label="VS Code 창">
      <div class="c-title">${mac ? LIGHTS : ''}<span class="c-logo">${icon('screen', 15)}</span><span class="c-menu">${['파일', '편집', '선택 영역', '보기', '이동', '실행', '터미널', '도움말'].map((m) => `<span>${m}</span>`).join('')}</span><span class="c-cmd">${icon('search', 12)}<b></b></span><span class="c-ctl">${icon('panel')}${icon('min')}${icon('max', 13)}${icon('x')}</span></div>
      <div class="c-body">
        <div class="c-act" aria-hidden="true">${bar}<b></b><span>${icon('user', 22)}</span><span>${icon('gear', 22)}</span></div>
        <aside class="c-side" aria-label="프로젝트 탐색기"><p>탐색기<em>···</em></p><div class="c-tree"></div></aside>
        <div class="c-main">
          <div class="c-edit"><div class="c-tabs"></div><div class="c-crumb"></div><pre class="c-code"></pre></div>
          <div class="c-panel"><div class="c-ptabs"><span>문제</span><span>출력</span><span>디버그 콘솔</span><span class="on">터미널</span><b></b><em>${icon('screen', 13)} ${mac ? 'zsh' : 'bash'}</em>${icon('plus', 14)}${icon('split', 14)}${icon('trash', 14)}</div><div class="slot"></div></div>
        </div>
      </div>
      <div class="c-status"><span class="c-ssh" ${mac ? 'hidden' : ''}>${icon('net', 12)} SSH: <b></b></span><span>${icon('branch', 12)} main</span><b></b><span>UTF-8</span><span>LF</span><span class="c-lang"></span></div>
    </section>`);
    $('.c-tree', this.el).addEventListener('click', (e) => {
      const row = e.target.closest('[data-p]');
      if (!row) return;
      const { p } = row.dataset;
      if (this.now.fs.at(p)?.dir) this.open.has(p) ? this.open.delete(p) : this.open.add(p);
      else this.file = p;
      this.draw();
    });
  }
  attach(terms) { $('.slot', this.el).append(terms[0].el); }

  update({ a, b, acts }) {
    this.now = b;
    const inside = (p) => p && p.startsWith(this.root + '/') && b.fs.at(p);
    // 읽거나 바꾼 파일은 편집기에서 열고, 새로 생긴 것이 보이도록 폴더를 펼친다
    const used = [...acts.filter((k) => k.k === 'sink').map((k) => k.path), ...acts.flatMap((k) => (k.k === 'lines' ? k.paths : []))].find(inside);
    if (used) this.file = used;
    if (!this.file || !b.fs.at(this.file)) this.file = ['README.md', 'src/app.py'].map((f) => `${this.root}/${f}`).find((p) => b.fs.at(p)) || null;
    for (const k of acts) {
      const p = k.to || k.path;
      if (['new', 'copy', 'move', 'sink'].includes(k.k) && inside(p)) chainOf(k.k === 'new' && k.dir ? p : upOf(p)).forEach((x) => this.open.add(x));
    }
    if (b.cwd.startsWith(this.root + '/')) chainOf(b.cwd).forEach((x) => this.open.add(x));
    this.fresh = a === b ? [] : [...this.list(b.fs)].filter((p) => !a.fs.at(p));
    this.draw();
  }
  *list(fs, dir = this.root) {
    for (const n of fs.at(dir)?.dir ? fs.list(fs.at(dir)) : []) { yield joinOf(dir, n.name); if (n.dir) yield* this.list(fs, joinOf(dir, n.name)); }
  }

  draw() {
    const { fs, host } = this.now;
    const rows = [];
    const visit = (dir, depth) => {
      const kids = fs.list(fs.at(dir)).filter((n) => !['.bashrc', '.profile', '.bash_profile', '.zshrc'].includes(n.name)).sort((x, y) => y.dir - x.dir);
      for (const n of kids) {
        const p = joinOf(dir, n.name);
        const old = this.base.at(p);
        const mark = n.dir ? '' : !old ? 'U' : old.text !== n.text ? 'M' : '';
        const isOpen = this.open.has(p);
        rows.push(`<div class="c-row ${mark && 'is' + mark} ${p === this.file ? 'on' : ''} ${this.fresh.includes(p) ? 'fresh' : ''}" tabindex="0" role="button" data-p="${esc(p)}" style="--d:${depth}">${n.dir ? icon(isOpen ? 'down' : 'right', 14) : `<span class="c-ico k-${fileKind(n.name)}"></span>`}<span>${esc(n.name)}</span><em>${mark}</em></div>`);
        if (n.dir && isOpen) visit(p, depth + 1);
      }
    };
    if (fs.at(this.root)?.dir) visit(this.root, 0);
    const title = `${nameOf(this.root)}${this.mac ? '' : ` [SSH: ${host}]`}`; // 맥에서는 내 컴퓨터의 프로젝트를 연다
    $('.c-tree', this.el).innerHTML = `<div class="c-root">${icon('down', 14)}${esc(title)}</div>${rows.join('')}`;
    $('.c-cmd b', this.el).textContent = title;
    $('.c-ssh b', this.el).textContent = host;

    const node = this.file && fs.at(this.file);
    const name = node ? node.name : '';
    $('.c-tabs', this.el).innerHTML = node ? `<span class="on"><span class="c-ico k-${fileKind(name)}"></span>${esc(name)}${icon('x', 12)}</span>` : '';
    $('.c-crumb', this.el).textContent = node ? this.file.slice(this.root.length + 1).split('/').join('  ›  ') : '';
    $('.c-code', this.el).innerHTML = node ? plain(node.text).split('\n').slice(0, 200).map((l) => `<span>${paintCode(l, name)}\n</span>`).join('') : '';
    $('.c-lang', this.el).textContent = { py: 'Python', sh: 'Shell Script', md: 'Markdown' }[extOf(name)] || '일반 텍스트';
  }
}

/* ── MobaXterm ───────────────────────────────────────────── */

const SERVER = { prod: '운영 서버', dev: '개발 서버', test: '테스트 서버', MacBook: '내 맥' };
const serverOf = (host) => /^[a-z]*/i.exec(host)[0];

class MobaFrame {
  constructor({ tabs, onTab, mac }) {
    this.mac = mac;
    const big = [['pc', 'Session'], ['server', 'Servers'], ['gear', 'Tools'], ['screen', 'View'], ['split', 'Split'], ['key', 'Tunneling'], ['blocks', 'Packages'], ['bulb', 'Help']];
    this.el = el(`<section class="os moba ${mac ? 'apple' : ''}" aria-label="${mac ? '맥 터미널' : 'MobaXterm 창'}">
      <div class="m-title">${mac ? LIGHTS : ''}<span class="m-logo">${icon('screen', 13)}</span><b></b><span class="m-ctl">${icon('min')}${icon('max', 13)}${icon('x')}</span></div>
      <div class="m-menu">${['Terminal', 'Sessions', 'View', 'X server', 'Tools', 'Settings', 'Macros', 'Help'].map((x) => `<span>${x}</span>`).join('')}</div>
      <div class="m-tools">${big.map(([i, t]) => `<span>${icon(i, 20)}<em>${t}</em></span>`).join('')}</div>
      <div class="m-body">
        <div class="m-strip" aria-hidden="true"><span>Sessions</span><span>Tools</span><span>Macros</span><span class="on">Sftp</span></div>
        <aside class="m-side" aria-label="원격 파일 목록">
          <div class="m-icons">${['download', 'up', 'refresh', 'plus', 'doc', 'x'].map((n) => icon(n, 14)).join('')}</div>
          <div class="m-path"></div>
          <div class="m-row head"><span>Name</span><span>Size (KB)</span></div>
          <div class="m-list"></div>
          <div class="m-follow"><p><span></span>Remote monitoring</p><p><span>${icon('check', 11)}</span>Follow terminal folder</p></div>
        </aside>
        <div class="m-main"><div class="m-tabs" role="tablist"></div><div class="slot"></div></div>
      </div>
    </section>`);
    $('.m-tabs', this.el).innerHTML = tabs.map((host, i) => `<button role="tab" class="${serverOf(host)}" data-i="${i}"><i></i><span>${i + 2}. </span><b></b></button>`).join('');
    $('.m-tabs', this.el).addEventListener('click', (e) => { const t = e.target.closest('button'); if (t) onTab(Number(t.dataset.i)); });
  }
  attach(terms) { this.terms = terms; $('.slot', this.el).append(...terms.map((t) => t.el)); }

  update({ a, b, world }) {
    const { tab } = world;
    this.terms.forEach((t, i) => { t.el.hidden = i !== tab; });
    $$('.m-tabs button', this.el).forEach((t, i) => {
      const host = world.tabs[i].stack.at(-1).host;
      t.className = serverOf(host);
      t.setAttribute('aria-selected', i === tab);
      $('b', t).textContent = osOf(world.hosts[host]).mac ? SERVER.MacBook : host;
      if (i === tab) t.parentElement.scrollLeft = t.offsetLeft - 30; // 탭이 다 들어가지 않을 때도 지금 서버는 보이게
    });
    $('.m-title b', this.el).textContent = !this.mac ? `${b.host} (${b.user})` : b.fs.mac ? `${nameOf(b.cwd)} — -zsh` : `${b.user} — ssh ${b.host}`;
    $('.m-path', this.el).textContent = b.cwd === '/' ? '/' : b.cwd + '/';
    const same = a.host === b.host && a.cwd === b.cwd;
    const who = Shell.who(world);
    const readable = can(b.fs.at(b.cwd), who, 4);
    $('.m-list', this.el).innerHTML = `<div class="m-row" tabindex="0" role="button" data-p="${esc(upOf(b.cwd))}"><span>${art('folder', 15)}..</span><span></span></div>` + (readable ? compareDir(b.cwd, same ? a : b, b, true) : []).map(({ n, path, state }) => (
      `<div class="m-row ${state}" tabindex="0" role="button" data-p="${esc(path)}"><span>${fileArt(n.name, n.dir, 15)}<b>${esc(n.name)}</b></span><span>${n.dir ? '' : Math.ceil(b.fs.size(n) / 1024).toLocaleString()}</span></div>`)).join('');
  }
}
