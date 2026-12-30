'use strict';
/* 창 모양과 파일 화면
 *   기초     Ubuntu 바탕화면의 터미널 창 + 따로 떨어진 Windows 탐색기
 *   개발자용 VS Code 창(프로젝트 탐색기 + 편집기 + 터미널)
 *   운영자용 MobaXterm 창(서버 탭 + 원격 파일 목록 + 터미널)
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
    .sort((x, y) => y.n.dir - x.n.dir || byName(x.n.name, y.n.name));
}

/* ── Windows 11 탐색기 ─────────────────────────────────────── */

const winType = (n) => (n.dir ? '파일 폴더' : { txt: '텍스트 문서', '': '파일' }[extOf(n.name)] || extOf(n.name).toUpperCase() + ' 파일');
const winDate = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${d.getHours() < 12 ? '오전' : '오후'} ${d.getHours() % 12 || 12}:${two(d.getMinutes())}`;
};

class WinExplorer {
  constructor() {
    const tool = (name, label = '') => `<span class="w-tool">${icon(name)}${label && `<em>${label}</em>`}</span>`;
    this.el = el(`<section class="win" aria-label="Windows 탐색기 모습으로 본 현재 폴더">
      <div class="w-win">
        <div class="w-tabs"><span class="w-tab">${art('folder', 16)}<b></b>${icon('x', 12)}</span><span class="w-plus">${icon('plus', 14)}</span><span class="w-ctl">${icon('min')}${icon('max', 14)}${icon('x')}</span></div>
        <div class="w-nav">${icon('back')}${icon('forward')}${icon('up')}${icon('refresh')}<div class="w-addr">${art('folder', 16)}<span></span></div><div class="w-find"><span></span>${icon('search', 14)}</div></div>
        <div class="w-bar">${tool('plus', '새로 만들기')}<i></i>${['cut', 'copy', 'paste', 'rename', 'share', 'trash'].map((n) => tool(n)).join('')}<i></i>${tool('sort', '정렬')}${tool('list', '보기')}${tool('dots')}</div>
        <div class="w-body">
          <nav class="w-side"><span>${icon('home')}홈</span><span>${icon('picture')}갤러리</span><hr><span>${icon('pc')}내 PC</span><span>${icon('net')}네트워크</span><span class="on">${art('penguin', 15)}Linux</span></nav>
          <div class="w-main"></div>
        </div>
        <div class="w-foot"><span></span><em>터미널의 현재 위치를 따라가요</em></div>
      </div>
    </section>`);
  }

  update({ a, b, acts, name }) {
    const cwd = b.cwd;
    const act = (...kinds) => acts.filter((k) => kinds.includes(k.k));
    const found = act('find')[0];
    const [saved] = act('sink'); // 결과를 파일로 저장했으면 읽은 파일 대신 저장한 파일을 미리 보여준다
    const read = saved ? saved.path : act('lines').find((k) => k.paths[0])?.paths[0];
    const all = act('list').some((k) => k.all);
    const moved = act('copy', 'move')[0];
    const other = act('list', 'new', 'touch', 'del', 'sink').map((k) => (k.k === 'list' ? k.path : upOf(k.path))).find((p) => p !== cwd);
    // 두 폴더가 함께 바뀌거나 다른 폴더를 들여다볼 때는 나란히 보여준다
    const dirs = moved ? [...new Set([upOf(moved.from), upOf(moved.to)])] : [...new Set([cwd, other || cwd])];
    const picked = new Set(act('list').filter((k) => k.one).map((k) => joinOf(k.path, k.names[0])));

    $('.w-tab b', this.el).textContent = nameOf(cwd);
    $('.w-addr span', this.el).textContent = cwd;
    $('.w-find span', this.el).textContent = found ? found.name || '검색' : `${nameOf(cwd)} 검색`;
    const addr = $('.w-addr', this.el);
    addr.classList.remove('flash');
    if (name === 'pwd' || a.cwd !== cwd) { void addr.offsetWidth; addr.classList.add('flash'); }

    const main = $('.w-main', this.el);
    if (found) main.innerHTML = this.results(found, b);
    else main.innerHTML = dirs.map((dir) => this.pane(dir, compareDir(dir, a, b, all), dirs.length > 1, picked)).join('');
    if (read && !found && dirs.length === 1) main.append(this.preview(read, b, saved?.how === '>>' ? 'tail' : name));
    main.classList.toggle('in', a.cwd !== cwd);
    const count = compareDir(cwd, a, b, all).filter((x) => x.state !== 'gone').length;
    $('.w-foot span', this.el).textContent = found ? `${found.hits.length}개 항목` : `${count}개 항목`;
  }

  pane(dir, items, titled, picked) {
    const rows = items.map(({ n, path, state }) => `<div class="w-row ${state} ${n.name[0] === '.' ? 'hid' : ''} ${picked.has(path) ? 'sel' : ''}">
      <span>${fileArt(n.name, n.dir, 18)}<b>${esc(n.name)}</b></span><span>${winDate(n.mtime)}</span><span>${winType(n)}</span><span>${n.dir ? '' : Math.ceil((n.size ?? utf8.encode(n.text).length) / 1024).toLocaleString() + 'KB'}</span></div>`).join('');
    return `<div class="w-pane">${titled ? `<p>${art('folder', 14)}${esc(dir)}</p>` : ''}
      <div class="w-row head"><span>이름</span><span>수정한 날짜</span><span>유형</span><span>크기</span></div>
      <div class="w-list">${rows || '<div class="w-empty">이 폴더는 비어 있습니다.</div>'}</div></div>`;
  }
  results({ hits }, { fs, cwd }) {
    const rows = hits.map((path) => ({ path, n: fs.at(path) })).filter((x) => x.n)
      .map(({ path, n }) => `<div class="w-row found"><span>${fileArt(n.name, n.dir, 18)}<b>${esc(n.name || '/')}</b></span><span class="w-path">${esc(upOf(path))}</span></div>`).join('');
    return `<div class="w-pane"><div class="w-row head found"><span>이름</span><span>폴더 경로</span></div><div class="w-list">${rows || '<div class="w-empty">검색 조건과 일치하는 항목이 없습니다.</div>'}</div></div>`;
  }
  preview(path, { fs }, name) {
    const lines = plain(fs.at(path)?.text || '').split('\n');
    const some = name === 'tail' ? lines.slice(-40) : lines.slice(0, 40);
    const box = el(`<div class="w-pane w-read"><p>${fileArt(nameOf(path), false, 14)}<b>${esc(nameOf(path))}</b><em>미리 보기</em></p><pre>${esc(some.join('\n'))}</pre></div>`);
    if (name === 'tail') requestAnimationFrame(() => { $('pre', box).scrollTop = 1e6; });
    return box;
  }
}

/* ── Ubuntu 바탕화면과 GNOME 터미널 ───────────────────────── */

class UbuntuFrame {
  constructor() {
    this.el = el(`<section class="os ubuntu" aria-label="리눅스 터미널">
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
    $('.u-bar b', this.el).textContent = `${b.user}@${b.host}: ${b.cwd.replace(Shell.home(b.user), '~')}`;
  }
}

/* ── VS Code ─────────────────────────────────────────────── */

const paintCode = (line, name) => (extOf(name) === 'md' && /^#/.test(line) ? `<i class="hd">${esc(line)}</i>` : esc(line).replace(
  /(#.*$)|(&quot;.*?&quot;)|\b(from|import|def|return|assert|echo|mkdir|cp|print)\b|\b(\d+(?:\.\d+)?)\b/g,
  (m, note, text, word) => `<i class="${note ? 'cm' : text ? 'st' : word ? 'kw' : 'nu'}">${m}</i>`));

class CodeFrame {
  constructor({ root, base }) {
    Object.assign(this, { root, base, open: new Set([root]), file: null });
    const bar = ['files', 'search', 'branch', 'debug', 'blocks'].map((n, i) => `<span class="${i ? '' : 'on'}">${icon(n, 22)}</span>`).join('');
    this.el = el(`<section class="os code" aria-label="VS Code 창">
      <div class="c-title"><span class="c-logo">${icon('screen', 15)}</span><span class="c-menu">${['파일', '편집', '선택 영역', '보기', '이동', '실행', '터미널', '도움말'].map((m) => `<span>${m}</span>`).join('')}</span><span class="c-cmd">${icon('search', 12)}<b></b></span><span class="c-ctl">${icon('panel')}${icon('min')}${icon('max', 13)}${icon('x')}</span></div>
      <div class="c-body">
        <div class="c-act" aria-hidden="true">${bar}<b></b><span>${icon('user', 22)}</span><span>${icon('gear', 22)}</span></div>
        <aside class="c-side" aria-label="프로젝트 탐색기"><p>탐색기<em>···</em></p><div class="c-tree"></div></aside>
        <div class="c-main">
          <div class="c-edit"><div class="c-tabs"></div><div class="c-crumb"></div><pre class="c-code"></pre></div>
          <div class="c-panel"><div class="c-ptabs"><span>문제</span><span>출력</span><span>디버그 콘솔</span><span class="on">터미널</span><b></b><em>${icon('screen', 13)} bash</em>${icon('plus', 14)}${icon('split', 14)}${icon('trash', 14)}</div><div class="slot"></div></div>
        </div>
      </div>
      <div class="c-status"><span class="c-ssh">${icon('net', 12)} SSH: <b></b></span><span>${icon('branch', 12)} main</span><b></b><span>UTF-8</span><span>LF</span><span class="c-lang"></span></div>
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
      const kids = fs.list(fs.at(dir)).filter((n) => !['.bashrc', '.profile'].includes(n.name)).sort((x, y) => y.dir - x.dir);
      for (const n of kids) {
        const p = joinOf(dir, n.name);
        const old = this.base.at(p);
        const mark = n.dir ? '' : !old ? 'U' : old.text !== n.text ? 'M' : '';
        const isOpen = this.open.has(p);
        rows.push(`<div class="c-row ${mark && 'is' + mark} ${p === this.file ? 'on' : ''} ${this.fresh.includes(p) ? 'fresh' : ''}" data-p="${esc(p)}" style="--d:${depth}">${n.dir ? icon(isOpen ? 'down' : 'right', 14) : `<span class="c-ico k-${fileKind(n.name)}"></span>`}<span>${esc(n.name)}</span><em>${mark}</em></div>`);
        if (n.dir && isOpen) visit(p, depth + 1);
      }
    };
    if (fs.at(this.root)?.dir) visit(this.root, 0);
    const title = nameOf(this.root);
    $('.c-tree', this.el).innerHTML = `<div class="c-root">${icon('down', 14)}${esc(title)} [SSH: ${esc(host)}]</div>${rows.join('')}`;
    $('.c-cmd b', this.el).textContent = `${title} [SSH: ${host}]`;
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

const SERVER = { prod: '운영 서버', dev: '개발 서버', test: '테스트 서버' };
const serverOf = (host) => /^[a-z]+/.exec(host)[0];

class MobaFrame {
  constructor({ tabs, onTab }) {
    const big = [['pc', 'Session'], ['server', 'Servers'], ['gear', 'Tools'], ['screen', 'View'], ['split', 'Split'], ['key', 'Tunneling'], ['blocks', 'Packages'], ['bulb', 'Help']];
    this.el = el(`<section class="os moba" aria-label="MobaXterm 창">
      <div class="m-title"><span class="m-logo">${icon('screen', 13)}</span><b></b><span class="m-ctl">${icon('min')}${icon('max', 13)}${icon('x')}</span></div>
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
    $('.m-tabs', this.el).innerHTML = tabs.map((host, i) => `<button role="tab" class="${serverOf(host)}" data-i="${i}"><i></i>${i + 2}. <b>${host}</b></button>`).join('');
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
      $('b', t).textContent = host;
    });
    $('.m-title b', this.el).textContent = `${b.host} (${b.user})`;
    $('.m-path', this.el).textContent = b.cwd === '/' ? '/' : b.cwd + '/';
    const same = a.host === b.host && a.cwd === b.cwd;
    const who = Shell.who(world);
    const readable = can(b.fs.at(b.cwd), who, 4);
    $('.m-list', this.el).innerHTML = `<div class="m-row"><span>${art('folder', 15)}..</span><span></span></div>` + (readable ? compareDir(b.cwd, same ? a : b, b, true) : []).map(({ n, state }) => (
      `<div class="m-row ${state}"><span>${fileArt(n.name, n.dir, 15)}<b>${esc(n.name)}</b></span><span>${n.dir ? '' : Math.ceil(b.fs.size(n) / 1024).toLocaleString()}</span></div>`)).join('');
  }
}
