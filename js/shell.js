'use strict';
/* 셸 엔진
 * Shell.run(world, line, io)는 원래 world를 바꾸지 않고, 바뀐 world와 실행 기록을 돌려준다.
 * 모션그래픽과 탐색기, 채점은 이 기록만 읽는다. 그래서 '다시 보기'가 명령을 다시 실행하지 않는다.
 *
 * world = { hosts: { 이름: { name, bash, os, fs, users, disks?, live? } }, tabs: [{ stack: [{ host, user, cwd, old }] }], tab, code }
 * bash는 셸이 자기를 부르는 이름이다. 접속해서 연 셸은 -bash, 맥은 zsh다.
 * os는 distro.js의 id다. 리눅스는 종류와 버전마다 줄임말, 기본 권한, 오류 문장이 다르고, 'mac'은 zsh와 BSD 명령처럼 움직인다. */

class Sim extends Error {}    // 시뮬레이터가 지원하지 않는 기능
class Syntax extends Error {} // bash 문법 오류
class Usage extends Error {}  // 명령의 옵션·인수 오류
class Need extends Error {    // 입력이 더 필요함: more(다음 줄), ask(y/n 질문), stdin(표준 입력)
  constructor(kind, open = '') { super(kind); Object.assign(this, { kind, open }); } // open 아직 닫히지 않은 것. zsh는 이것을 다음 줄 앞에 보여준다
}

class Exit extends Error {    // exit: 지금 셸을 여기서 끝낸다
  constructor(code) { super('exit'); this.code = code; }
}

/* ── 1. 한 줄을 토큰으로 나누기 ───────────────────────────── */

const OPS = /^(2>&1|&>|2>>|2>|>>|<<|&&|\|\||[|;<>&()])/;
const REDIRS = ['>', '>>', '<', '2>', '2>>', '&>', '2>&1'];

/* zsh는 직접 입력한 줄에서 #을 메모로 보지 않는다. */
function lex(src, zsh) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    if (/\s/.test(src[i])) { i++; continue; }
    if (src[i] === '#' && !zsh) break;
    const op = OPS.exec(src.slice(i));
    if (op) { out.push({ op: op[0], raw: op[0] }); i += op[0].length; continue; }

    // 단어 하나는 따옴표 종류가 다른 조각들의 묶음이다. q: 0 따옴표 없음, 1 글자 그대로, 2 큰따옴표
    const from = i;
    const parts = [];
    while (i < src.length && !/[\s|;<>&()]/.test(src[i])) {
      if (src[i] === "'") {
        const end = src.indexOf("'", i + 1);
        if (end < 0) throw new Need('more', 'quote');
        parts.push({ t: src.slice(i + 1, end), q: 1 });
        i = end + 1;
      } else if (src[i] === '"') {
        parts.push({ t: '', q: 2 });
        for (i++; src[i] !== '"'; i++) {
          if (i >= src.length) throw new Need('more', 'dquote');
          if (src[i] === '\\' && '"\\$`'.includes(src[i + 1])) parts.push({ t: src[++i], q: 1 }, { t: '', q: 2 });
          else parts[parts.length - 1].t += src[i];
        }
        i++;
      } else if (src[i] === '\\') {
        if (i + 1 >= src.length) throw new Need('more');
        if (src[i + 1] !== '\n') parts.push({ t: src[i + 1], q: 1 });
        i += 2;
      } else {
        const run = /^[^\s|;<>&()'"\\]+/.exec(src.slice(i))[0];
        parts.push({ t: run, q: 0 });
        i += run.length;
      }
    }
    out.push({ raw: src.slice(from, i), parts });
  }
  return out;
}

/* ── 2. 토큰을 [파이프라인, 다음 연결 기호] 목록으로 묶기 ─── */

function parse(tokens) {
  const near = (t) => { throw new Syntax(`syntax error near unexpected token \`${t ? t.raw : 'newline'}'`); };
  const list = [];
  let pipe = [];
  let cmd = { words: [], redirs: [] };
  const empty = () => !cmd.words.length && !cmd.redirs.length;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (!t.op) cmd.words.push(t);
    else if (REDIRS.includes(t.op)) {
      const target = t.op === '2>&1' ? null : tokens[++i];
      if (target !== null && (!target || target.op)) near(target);
      cmd.redirs.push({ op: t.op, target });
    } else if (t.op === '&') throw new Sim('백그라운드 실행(&)은 지원하지 않아요.');
    else if (t.op === '<<') throw new Sim('여러 줄 입력(<<)은 지원하지 않아요.');
    else if (t.op === '(') throw new Sim('괄호로 묶는 문법은 지원하지 않아요.');
    else {
      if (t.op === ')' || empty()) near(t);
      pipe.push(cmd);
      cmd = { words: [], redirs: [] };
      if (t.op !== '|') { list.push({ pipe, next: t.op }); pipe = []; }
    }
  }
  if (!empty()) list.push({ pipe: [...pipe, cmd], next: ';' });
  else if (pipe.length || (list.length && list.at(-1).next !== ';')) throw new Need('more', pipe.length ? 'pipe' : list.at(-1).next === '&&' ? 'cmdand' : 'cmdor');
  return list;
}

/* 와일드카드 패턴을 정규식으로 바꾼다. 따옴표 안에 있던 글자(lit)는 특별한 뜻 없이 그대로 비교한다. */
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function globRe(chars, flags = '') {
  const src = chars.map(({ c, lit }) => {
    if (lit) return escapeRe(c);
    return { '*': '.*', '?': '.', '[': '[', ']': ']' }[c] || escapeRe(c);
  }).join('').replace(/\[!/g, '[^');
  try { return new RegExp(`^${src}$`, flags); } catch { return new RegExp(`^${escapeRe(chars.map((x) => x.c).join(''))}$`, flags); }
}
const globText = (s, flags) => globRe([...s].map((c) => ({ c })), flags);

/* ── 3. 실행 ─────────────────────────────────────────────── */

/* 실제 셸에는 있지만 이 실습에는 값이 없는 변수. 정말 없는 변수처럼 빈 글로 바꾸면 오해하므로 따로 알린다. */
const REAL_VARS = 'PATH LANG LANGUAGE LC_ALL TERM PS1 PS2 IFS UID EUID PPID RANDOM SECONDS LINENO SHLVL BASH BASH_VERSION ZSH_VERSION HOSTTYPE MACHTYPE OSTYPE COLUMNS LINES HISTFILE HISTSIZE HISTFILESIZE HISTCONTROL MAIL LS_COLORS LESSOPEN TMPDIR XDG_RUNTIME_DIR XDG_SESSION_ID SSH_CLIENT SSH_CONNECTION SSH_TTY'.split(' ');

const Shell = {
  sess: (w) => w.tabs[w.tab].stack.at(-1),
  host: (w) => w.hosts[Shell.sess(w).host],
  fs: (w) => Shell.host(w).fs,
  cwd: (w) => Shell.fs(w).path(Shell.sess(w).cwd),
  home: ({ os }, user) => (os === 'mac' ? (user === 'root' ? '/var/root' : '/Users/' + user) : user === 'root' ? '/root' : '/home/' + user),
  who: (w, name = Shell.sess(w).user) => ({ name, groups: Shell.host(w).users[name] }),
  tabs: (w) => w.tabs.map((t) => ({ stack: t.stack.map((s) => ({ ...s })) })),

  copy: (w) => ({
    ...w,
    hosts: Object.fromEntries(Object.entries(w.hosts).map(([k, h]) => [k, { ...h, fs: h.fs.clone() }])),
    tabs: Shell.tabs(w),
  }),

  /* 채점에서 두 명령이 같은 뜻인지 비교할 때 쓴다: 띄어쓰기와 따옴표 차이는 무시한다. */
  same(a, b) {
    const flat = (s) => lex(s).map((t) => t.op || t.parts.map((p) => p.t).join('')).join('\u0000');
    try { return flat(a) === flat(b); } catch { return false; }
  },

  run(world, line, io = {}) {
    const r = new Runner(world, io);
    try {
      r.line(line);
    } catch (e) {
      if (e instanceof Need) return { line, was: world, world, out: r.out, pipes: [], need: e.kind, open: e.open };
      if (!(e instanceof Exit)) throw e;
      r.code = e.code;
    }
    r.w.code = r.code;
    return { line, was: world, world: r.w, out: r.out, pipes: r.pipes, code: r.code, sim: r.sim, syntax: r.syntax, ...r.ui };
  },
};

class Runner {
  constructor(world, io) {
    this.w = Shell.copy(world);
    this.io = io;
    this.out = [];   // 화면에 찍힌 순서대로: { fd: 1 출력 | 2 오류 | 'in' 사용자의 답 | 'sim' 시뮬레이터 안내, s }
    this.pipes = []; // 실행한 파이프라인마다 명령별 기록(trace) 배열
    this.ui = {};    // 터미널이 처리할 일: clear, pager, follow, closed
    this.asked = 0;
    this.code = world.code || 0;
    this.depth = 0;
  }

  line(line) {
    let list;
    try {
      list = parse(lex(line, this.zsh));
    } catch (e) {
      if (e instanceof Syntax) { const s = `${this.bash}: ${e.message}\n`; this.out.push({ fd: 2, s: this.mac ? reword(MAC_SAYS, s) : s }); this.syntax = true; this.code = 2; return; }
      if (e instanceof Sim) return this.limit(e.message);
      throw e;
    }
    let go = true;
    const deep = () => this.w.tabs[this.w.tab].stack.length;
    const from = deep();
    for (const { pipe, next } of list) {
      if (go && deep() > from) return this.limit('접속한 뒤에 이어서 적은 명령은 실행하지 않았어요. 실제로는 접속을 끝내고 돌아온 뒤에 실행돼요.');
      if (go) this.pipe(pipe);
      go = next === '&&' ? this.code === 0 : next === '||' ? this.code !== 0 : true;
    }
  }

  get bash() { return Shell.host(this.w).bash; }
  get os() { return osOf(Shell.host(this.w)); }
  get mac() { return !!this.os.mac; }
  get zsh() { return this.mac && !this.depth; } // 맥에서도 스크립트는 bash가 실행한다
  get who() { return this.script?.who ?? Shell.who(this.w); } // 스크립트는 부른 명령의 계정으로 움직인다: sudo bash a.sh
  get login() { return !this.depth && (this.mac || this.bash[0] === '-' || this.w.tabs[this.w.tab].stack.length > 1); } // 로그인해서 연 셸인가
  limit(text) { this.sim = text; this.out.push({ fd: 'sim', s: text }); this.code = 1; }

  /* |로 이은 명령은 저마다 따로 띄운 셸(하위 셸)에서 실행된다. 그 안의 cd와 exit는 지금 셸에 남지 않는다. zsh만 마지막 명령을 지금 셸에서 실행한다. */
  pipe(cmds) {
    let stdin = null; // null이면 키보드(터미널)
    // 명령별 기록: out 표준 출력, err 표준 오류, put 표준 출력이 향한 곳에 실제로 쓰인 글, piped 파이프로 넘어간 글, errTo 오류 글이 간 곳, why 처음 난 오류의 원인, help 명령을 실행하지 않고 도움말만 보여줬는가
    // 묶음 전체의 기록: a 실행 전, b 실행 후, out 화면에 나온 표준 출력
    const traces = Object.assign([], { a: this.snap(), out: '' });
    const from = this.out.length;
    if (!this.depth) this.pipes.push(traces);
    for (const [i, cmd] of cmds.entries()) {
      const t = { name: '', argv: [], words: cmd.words, redirs: cmd.redirs, walks: [], acts: [], in: stdin, out: '', err: '', put: '', piped: '', code: 0, next: cmds.slice(i + 1) };
      traces.push(t);
      const apart = cmds.length > 1 && !(this.zsh && i === cmds.length - 1);
      const tabs = Shell.tabs(this.w);
      let end;
      const c = new Ctx(this, t, i < cmds.length - 1 ? 'pipe' : 'tty');
      try {
        if (/^[A-Za-z_]\w*=/.test(cmd.words[0]?.raw)) throw new Sim('변수 만들기(이름=값)는 지원하지 않아요.');
        if (this.zsh) this.sure(c, cmd.words);
        t.argv = cmd.words.flatMap((w) => this.expand(w));
        t.code = c.redirect(cmd.redirs) ? c.exec(t.argv) : 1;
      } catch (e) {
        t.code = 1;
        if (e instanceof Usage) { // zsh가 명령을 실행하기 전에 멈췄다
          t.name = cmd.words[0]?.raw || '';
          if (e.message) c.fail(e.message);
        } else if (e instanceof Exit) {
          t.code = e.code;
          if (!apart) end = e;
        } else if (e instanceof Sim) {
          t.sim = e.message;
          this.limit(e.message);
          break;
        } else throw e;
      }
      if (apart) this.w.tabs = tabs;
      stdin = t.piped;
      this.code = t.code;
      if (end) { this.close(traces, from); throw end; }
    }
    this.close(traces, from);
  }
  /* 묶음이 끝난 뒤의 상태와, 그동안 화면에 나온 표준 출력을 적어 둔다. */
  close(traces, from) {
    traces.b = this.snap();
    traces.out = this.out.slice(from).filter((o) => o.fd === 1).map((o) => o.s).join('').replace(/\x1b\[[\d;]*m/g, '');
  }
  /* 파이프라인 전후의 상태. 화면은 이 둘을 비교해서 무엇이 바뀌었는지 그린다. */
  snap() {
    const { host, user } = Shell.sess(this.w);
    return { fs: Shell.fs(this.w).clone(), cwd: Shell.cwd(this.w), host, user };
  }

  /* zsh는 rm 뒤에 *만 적거나 폴더/*를 적으면 정말 지울지 먼저 묻는다. */
  sure(c, words) {
    const all = words[0]?.raw === 'rm' && words.find((w) => /^(.*\/)?\*$/.test(w.raw));
    if (!all) return;
    const { ino } = c.fs.walk(this.expand({ parts: [{ t: all.raw.slice(0, -1), q: 0 }] })[0] || '.', c.s.cwd, c.who);
    const n = ino && c.fs.list(c.fs.get(ino)).filter((k) => k.name[0] !== '.').length;
    if (n && !c.ask(`zsh: sure you want to delete ${n === 1 ? 'the only file' : n > 100 ? 'more than 100 files' : `all ${n} files`} in ${c.path(ino)} [yn]? `)) throw new Usage('');
  }

  /* 단어 하나를 실제 인수들로 펼친다: ~, $변수, 와일드카드 */
  expand(word) {
    const { name } = this.who;
    const vars = {
      HOME: Shell.home(Shell.host(this.w), name), USER: name, LOGNAME: name, PWD: Shell.cwd(this.w), OLDPWD: Shell.sess(this.w).old || '',
      HOSTNAME: Shell.host(this.w).name, SHELL: this.mac ? '/bin/zsh' : '/bin/bash', '?': String(this.code), 0: this.file || this.bash,
    };
    const value = (v) => {
      if (REAL_VARS.includes(v)) throw new Sim(`$${v}는 실제 셸에 값이 있는 변수지만, 이 실습에는 들어 있지 않아요.`);
      if (/^[@#$!*]$/.test(v) || (this.depth && /^[1-9]$/.test(v))) throw new Sim(`$${v}처럼 셸이 채워 주는 값은 지원하지 않아요.`);
      return vars[v] ?? '';
    };
    const chars = [];
    word.parts.forEach(({ t, q }, i) => {
      if (q !== 1 && /`|\$\(/.test(t)) throw new Sim('명령 치환 $( )은 지원하지 않아요.');
      if (q === 0 && /\{[^{}]*(,|\.\.)[^{}]*\}/.test(t)) throw new Sim('중괄호 묶음 {a,b}은 지원하지 않아요. 이름을 하나씩 띄어 적어 주세요.');
      if (q === 0 && i === 0) t = t.replace(/^~(?=\/|$)/, vars.HOME);
      if (q !== 1) t = t.replace(/\$([a-zA-Z_]\w*|[\d?@#$!*])|\$\{(\w+)\}/g, (_, a, b) => value(a || b));
      for (const c of t) chars.push({ c, lit: q !== 0 });
    });
    const text = chars.map((x) => x.c).join('');
    if (!text && word.parts.every((p) => p.q === 0)) return [];
    if (!chars.some((x) => !x.lit && '*?['.includes(x.c))) return [text];
    const hits = this.glob(chars);
    if (!hits.length && this.zsh) throw new Usage(`zsh: no matches found: ${text}`);
    return hits.length ? hits : [text];
  }

  glob(chars) {
    const fs = Shell.fs(this.w);
    const { who } = this;
    const segs = [[]];
    for (const x of chars) x.c === '/' ? segs.push([]) : segs.at(-1).push(x);
    const abs = chars[0].c === '/';
    let found = [{ ino: abs ? ROOT : Shell.sess(this.w).cwd, path: abs ? '/' : '' }];
    for (const seg of segs.filter((s) => s.length)) {
      const wild = seg.some((x) => !x.lit && '*?['.includes(x.c));
      const re = globRe(seg);
      found = found.flatMap(({ ino, path }) => {
        const dir = fs.get(ino);
        const join = (name) => (path && !path.endsWith('/') ? path + '/' : path) + name;
        const text = seg.map((x) => x.c).join('');
        if (!dir.dir || !can(dir, who, wild ? 4 : 1)) return [];
        if (text === '.' || text === '..') return [{ ino: text === '.' ? ino : dir.up, path: join(text) }];
        if (!wild) { const kid = fs.kid(dir, text); return kid ? [{ ino: kid, path: join(text) }] : []; }
        return fs.list(dir)
          .filter((k) => re.test(k.name) && (k.name[0] !== '.' || seg[0].c === '.'))
          .map((k) => ({ ino: k.ino, path: join(k.name) }));
      });
    }
    if (chars.at(-1).c === '/') return found.filter((f) => fs.get(f.ino).dir).map((f) => f.path + '/'); // */ 는 폴더만 고른다
    return found.map((f) => f.path);
  }
}

/* 명령 하나가 실행되는 동안의 환경. commands.js의 모든 명령이 이 객체(c)를 받는다. */
class Ctx {
  constructor(runner, t, sink) {
    this.r = runner;
    this.t = t;
    this.fd = { 1: sink, 2: 'err' }; // 통로마다 지금 향하는 곳: 'tty' 바깥의 표준 출력, 'err' 바깥의 표준 오류, 'pipe' 다음 명령, 숫자 파일
    this.who = runner.who;
    this.up = runner.script; // 스크립트 안에서 실행 중이면 바깥 명령의 Ctx. 출력은 바깥 명령을 거쳐 나간다.
  }
  get w() { return this.r.w; }
  get s() { return Shell.sess(this.w); }
  get host() { return Shell.host(this.w); }
  get fs() { return this.host.fs; }
  get os() { return this.r.os; }
  get mac() { return this.r.mac; }
  get umask() { return this.os.umask | (this.who.name === 'root' || this.who.name !== this.s.user ? 0o022 : 0); } // 새로 만들 때 끄는 권한. root와 sudo는 어디서나 022를 끈다
  get tty() { return this.fd[1] === 'tty' && (!this.up || this.up.tty); }
  get cols() { return this.r.io.cols || 80; }

  /* fd는 글의 종류(1 출력, 2 오류), way는 그 글이 타고 온 통로다. 스크립트 안에서 2>&1을 쓰면 둘이 달라진다.
   * ready는 스크립트 안에서 이미 그 환경의 문장으로 바꿔 올려 보낸 글인가 */
  write(fd, s, ready, way = fd) {
    if (!s) return;
    this.t[fd === 1 ? 'out' : 'err'] += s;
    if (fd === 2 && !ready) s = localErr(s, this);
    if (!s) return;
    const to = this.fd[way];
    if (to === this.fd[1]) this.t.put += s;
    if (fd === 2) this.t.errTo = typeof to === 'number' ? this.path(to) : to;
    if (to === 'pipe') this.t.piped += s;
    else if (typeof to === 'number') this.fs.set(to, { text: fromBytes(toBytes(this.fs.get(to).text + s)), mtime: Date.now() });
    else this.up ? this.up.write(fd, s, true, to === 'tty' ? 1 : 2) : this.r.out.push({ fd, s });
  }
  out(s) { this.write(1, s); }
  err(s) { this.write(2, s); }
  /* 오류를 출력하고 종료 코드를 돌려준다. at은 이 오류를 일으킨 경로 찾기(walk)의 기록이다.
   * 아직 없는 이름을 확인한 것처럼 정상적인 경로 찾기도 기록에 남으므로, 해설과 모션그래픽은 여기서 적어 둔 원인(why)만 읽는다. */
  fail(s, code = 1, at) {
    const act = [this.t.acts.at(-1)].find((a) => ['deny', 'notowner'].includes(a?.k)); // 권한이 막은 것이면 그 기록이 바로 앞에 있다
    this.t.why ||= { text: s, act, walk: !act && at?.err ? at : null };
    this.err(s + '\n');
    return code;
  }
  act(k, data) { this.t.acts.push({ k, ...data }); }

  /* 터미널에서 y/n을 묻는다. 답이 아직 없으면 실행을 멈추고, 답을 받은 뒤 처음부터 다시 계산한다. */
  ask(q) {
    this.r.out.push({ fd: 2, s: localErr(q, this) });
    if (!this.typed) return /^y/i.test((this.answers ||= chunks(this.stdin())).shift()); // 앞 명령이 넘겨준 글에서 한 줄씩 답을 읽는다
    const answer = (this.r.io.answers || [])[this.r.asked++];
    if (answer === undefined) throw new Need('ask');
    this.r.out.push({ fd: 'in', s: answer + '\n' });
    return /^y/i.test(answer);
  }
  get typed() { return this.t.in === null && (!this.up || this.up.typed); } // 입력이 키보드에 이어져 있는가
  /* 앞 명령이나 < 로 받은 입력. 둘 다 없으면 바깥 스크립트의 입력을, 그것도 없으면 키보드 입력을 기다린다. 한 번 끝까지 읽으면 더 나올 것이 없다. */
  stdin() {
    if (this.t.eof) return '';
    this.t.eof = true;
    if (this.t.in !== null) return this.t.in;
    if (!this.up && this.r.io.stdin === undefined) throw new Need('stdin');
    return (this.t.in = this.up ? this.up.stdin() : this.r.io.stdin);
  }

  walk(path, role) {
    const w = this.fs.walk(path, this.s.cwd, this.who);
    const at = (ino) => this.fs.path(ino);
    const { stop } = w;
    Object.assign(w, { role, start: at(w.from), hops: w.hops.map((h) => ({ ...h, path: at(h.to) })), stop: stop && at(stop), end: w.ino && at(w.ino) });
    this.t.walks.push(w);
    if (w.err === 'EACCES') this.deny(this.fs.get(stop), 1);
    return w;
  }
  deny(n, bit) {
    this.act('deny', { path: this.fs.path(n.ino), dir: n.dir, bit, role: roleOf(n, this.who), who: this.who, own: n.own, grp: n.grp, mode: n.mode });
  }
  /* 권한이 있으면 true. 없으면 어떤 권한이 막았는지 기록한다. */
  may(n, bit) {
    if (can(n, this.who, bit)) return true;
    this.deny(n, bit);
    return false;
  }
  /* 폴더 안에 항목을 만들거나 지우려면 그 폴더의 쓰기(w)와 실행(x) 권한이 필요하다. */
  mayEdit(dir) { return this.may(dir, 2) && this.may(dir, 1); }
  path(ino) { return this.fs.path(ino); }

  create(w, props) {
    const grp = this.mac ? this.fs.get(w.dir).grp : this.who.groups[0]; // 맥은 들어 있는 폴더의 그룹을 따른다
    return this.fs.add(w.dir, w.name, { own: this.who.name, grp, mode: (props.dir ? 0o777 : 0o666) & ~this.umask, ...props });
  }

  /* > >> < 2> 처리. 실제 bash처럼 명령보다 먼저 파일을 열고 비운다. */
  redirect(redirs) {
    for (const { op, target } of redirs) {
      if (op === '2>&1') { this.fd[2] = this.fd[1]; continue; }
      const names = this.r.expand(target);
      const name = names[0];
      const bad = (why, at) => { this.fail(`${this.r.bash}: ${name}: ${why}`, 1, at); return false; };
      if (names.length !== 1 && this.mac) throw new Sim('맥의 zsh는 이럴 때 여러 파일에 한꺼번에 써요. 이 실습에서는 지원하지 않아요.');
      if (names.length !== 1) { this.fail(`${this.r.bash}: ${target.raw}: ambiguous redirect`); return false; }
      const w = this.walk(name, op === '<' ? 'read' : 'write');
      const n = w.ino && this.fs.get(w.ino);
      if (op === '<') {
        if (w.err) return bad(ERR[w.err], w);
        if (!this.may(n, 4)) return bad(ERR.EACCES);
        this.t.in = n.text ?? ''; // 폴더도 열리기는 한다. 읽으려고 할 때 명령이 오류를 낸다
        this.t.from = this.path(n.ino);
        continue;
      }
      if (w.err && (w.err !== 'ENOENT' || w.dir === null)) return bad(ERR[w.err], w);
      if (n ? n.dir : name.endsWith('/')) return bad(ERR.EISDIR);
      if (n ? !this.may(n, 2) : !this.mayEdit(this.fs.get(w.dir))) return bad(ERR.EACCES);
      const ino = n ? n.ino : this.create(w, { text: '' });
      const how = op.endsWith('>>') ? '>>' : '>';
      const sink = { path: this.path(ino), how, old: n ? n.text : null, hole: n?.hole };
      if (n && how === '>') this.fs.set(ino, { text: '', size: undefined, mtime: Date.now() });
      if (op[0] !== '2') { this.fd[1] = ino; this.t.sink = sink; }
      if (op[0] !== '>') { this.fd[2] = ino; this.t.errSink = sink; }
    }
    return true;
  }

  exec(argv) {
    if (!argv.length) return 0;
    const low = argv[0].toLowerCase();
    const full = aliasOf(argv[0], this.os);
    if (low === 'logout' && !this.r.login) return this.fail(`${this.r.bash}: logout: not login shell: use \`exit'`);
    const [name, ...args] = low === 'logout' ? ['exit', ...argv.slice(1)] : full ? [...full.split(' '), ...argv.slice(1)]
      : this.mac && CMDS[low] && !['cd', 'exit', 'history'].includes(low) ? [low, ...argv.slice(1)] : argv; // 맥은 명령도 파일이라 대문자로 써도 찾는다
    this.t.name = name;
    if (name.includes('/')) return this.script(name, true);
    const cmd = Object.hasOwn(CMDS, name) && CMDS[name];
    if (!cmd) {
      if (isReal(name, this.os)) throw new Sim(`${name} 명령은 실제 ${this.mac ? '맥' : '리눅스'}에 있지만 이 실습에서는 지원하지 않아요.`);
      this.t.unknown = true;
      return this.fail(`${this.os.kind === 'Ubuntu' ? '' : this.r.bash + ': '}${name}: command not found`, 127); // 우분투는 비슷한 명령을 찾아 주는 프로그램이 셸 대신 답한다
    }
    if (args[0] === '--help') {
      if (!this.tty) throw new Sim('도움말은 이 실습에서 따로 적은 글이라 파일이나 다음 명령으로 보낼 수 없어요. `--help`까지만 적어 주세요.');
      this.t.help = true;
      const none = this.mac && MAC_USAGE[name] && name !== 'grep'; // 맥의 기본 명령에는 대개 --help가 없다
      if (none) this.fail(usage(this, "unrecognized option '--help'").message);
      this.r.out.push({ fd: 'sim', s: helpText(name, this.os) });
      return none ? 1 : 0;
    }
    let code;
    try {
      code = cmd.run(args, this) || 0;
    } catch (e) {
      if (!(e instanceof Usage)) throw e;
      code = this.fail(e.message, ['ls', 'grep', 'sort', 'cd', 'pwd', 'history', 'bash', 'sh'].includes(name) ? 2 : 1);
    }
    return code === 2 && this.mac && !GNU_LIKE.includes(name) ? 1 : code; // 맥에서 실패를 2로 알리는 명령은 grep과 sort뿐이다
  }

  /* 셸 스크립트 실행: ./이름 은 실행 권한(x)이, bash 이름 은 읽기 권한(r)만 필요하다. */
  script(name, needX) {
    const w = this.walk(name, 'run');
    const n = w.ino && this.fs.get(w.ino);
    const dash = this.os.family === 'debian' && (needX ? /^#! *\/bin\/sh\b/.test(n?.text) : this.t.name === 'sh'); // 우분투와 데비안의 sh는 bash가 아니라 더 작은 셸(dash)이다
    const bad = (why, code) => (dash && !needX ? this.fail(`sh: 0: cannot open ${name}: ${why === ERR.ENOENT ? 'No such file' : why}`, 2, w) : this.fail(`${needX ? this.r.bash : this.t.name}: ${name}: ${why}`, code, w));
    if (w.err) return bad(ERR[w.err], 127);
    if (n.dir) return bad(ERR.EISDIR, 126);
    if ((needX && !this.may(n, 1)) || !this.may(n, 4)) return bad(ERR.EACCES, 126);
    this.act('run', { path: this.path(n.ino) });
    if (this.r.depth > 4) throw new Sim('스크립트가 자기 자신을 계속 부르고 있어 멈췄어요.');
    const tabs = Shell.tabs(this.w);
    const { script, file, dash: was } = this.r;
    Object.assign(this.r, { script: this, file: name, dash, code: 0 });
    this.r.depth++;
    try {
      for (const line of n.text.split('\n')) this.r.line(line);
    } catch (e) {
      if (!(e instanceof Exit)) throw e;
      this.r.code = e.code; // exit는 스크립트만 끝낸다
    }
    this.r.depth--;
    Object.assign(this.r, { script, file, dash: was });
    this.w.tabs = tabs; // 스크립트 안의 cd는 밖으로 새지 않는다
    return this.r.code;
  }
}
