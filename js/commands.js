'use strict';
/* 명령어 사전 겸 구현
 * ko·gist·opts·label은 해설 화면이 그대로 쓰고, run(args, c)이 실제 동작이다. 종료 코드를 돌려준다(없으면 0).
 *   value  값을 받는 옵션 글자
 *   more   실제 리눅스에는 있지만 이 실습에서는 지원하지 않는 옵션 글자
 *   label  n개 인수 중 i번째의 역할 이름 */

const ALIAS = { ll: 'ls -alF', la: 'ls -A', l: 'ls -F' };

const REAL_CMDS = `vi vim nano emacs man info more apt apt-get dpkg yum dnf snap git npm node python python3 pip java make gcc docker
kubectl systemctl service journalctl ps top htop kill killall free uptime vmstat iostat netstat ss ip ifconfig ping curl wget scp sftp
rsync tar zip unzip gzip gunzip awk sed cut tr uniq tee xargs diff cmp stat file tree ln chgrp su passwd useradd usermod groupadd mount
umount dd date cal env export printenv which whereis type alias unalias source jobs fg bg nohup crontab watch screen tmux w who
last lsof nl tac rev split paste join comm seq sleep test printf read umask locate basename dirname realpath readlink md5sum`.split(/\s+/);

/* ── 공통 도구 ───────────────────────────────────────────── */

const hint = (name) => (name === 'grep' ? 'Usage: grep [OPTION]... PATTERNS [FILE]...\n' : '') + `Try '${name} --help' for more information.`;
const usage = (c, text) => new Usage(`${c.t.name}: ${text}\n${hint(c.t.name)}`);
const chunks = (text) => text.match(/[^\n]*\n|[^\n]+/g) || []; // 줄바꿈을 포함한 줄 목록
const plain = (line) => line.replace(/\n$/, '');
const wide = (s) => [...s].reduce((n, ch) => n + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/.test(ch) ? 2 : 1), 0);
const paint = (code, s) => `\x1b[${code}m${s}\x1b[0m`;

/* 읽기 쉬운 크기. 리눅스는 올림하고, 맥은 반올림하고 바이트에 B를 붙인다. */
const human = (n, mac) => {
  if (n < 1024) return n + (mac ? 'B' : '');
  const near = mac ? Math.round : Math.ceil;
  let unit = -1;
  while (n >= 1024) { n /= 1024; unit++; }
  return (n < 10 ? (near(n * 10) / 10).toFixed(1) : near(n)) + 'KMGT'[unit];
};
/* -v를 붙였을 때 알려 주는 한 일. 맥은 꾸미는 말과 따옴표 없이 이름만 적는다. */
const did = (c, text) => c.out((c.mac ? text.replace(/^.*?'|'/g, '') : text) + '\n');
const when = (ms) => {
  const d = new Date(ms);
  const recent = Math.abs(Date.now() - ms) < 182 * DAY;
  const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()];
  return `${month} ${String(d.getDate()).padStart(2)} ${recent ? `${two(d.getHours())}:${two(d.getMinutes())}` : ' ' + d.getFullYear()}`;
};

function options(c, args) {
  const { name } = c.t;
  const { opts = {}, long = {}, value = '', more = '' } = CMDS[name];
  const free = !c.mac || GNU_LIKE.includes(name); // 이름 뒤에 적은 옵션과 --로 시작하는 긴 옵션도 읽는가
  const o = {};
  const rest = [];
  const limit = (opt) => new Sim(`${name}의 ${opt} 옵션은 이 실습에서 지원하지 않아요. ${name} --help 로 지원하는 옵션을 볼 수 있어요.`);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { rest.push(...args.slice(i + 1)); break; }
    if (a === '-' || a[0] !== '-') {
      if (free) { rest.push(a); continue; }
      rest.push(...args.slice(i));
      break;
    }
    if (a.startsWith('--')) {
      if (!free) throw usage(c, `unrecognized option '${a}'`);
      const [key, val] = a.slice(2).split('=');
      if (!long[key]) throw limit(a);
      o[long[key]] = value.includes(long[key]) ? val ?? args[++i] : true;
      continue;
    }
    for (let j = 1; j < a.length; j++) {
      const k = a[j];
      if (!(k in opts)) throw more.includes(k) ? limit('-' + k) : usage(c, `invalid option -- '${k}'`);
      if (!value.includes(k)) { o[k] = true; continue; }
      o[k] = a.slice(j + 1) || args[++i];
      if (o[k] === undefined) throw usage(c, `option requires an argument -- '${k}'`);
      break;
    }
  }
  return { o, rest };
}

/* 파일들을 차례로 읽는다. 파일이 없으면 앞 명령이나 키보드의 입력을 읽는다. */
function read(c, files, say = (p, why) => `${c.t.name}: ${p}: ${why}`) {
  const got = [];
  let bad = 0;
  for (const p of files.length ? files : ['-']) {
    if (p === '-') { got.push({ name: '-', text: c.stdin(), path: c.t.from || null }); continue; }
    const w = c.walk(p, 'read');
    const n = w.ino && c.fs.get(w.ino);
    const err = w.err || (n.dir ? 'EISDIR' : c.may(n, 4) ? null : 'EACCES');
    if (err) { c.err(say(p, ERR[err], err === 'EISDIR') + '\n'); bad = 1; continue; }
    got.push({ name: p, text: n.text, path: c.path(n.ino), size: c.fs.size(n) });
  }
  return { got, bad };
}
/* 모션그래픽용 기록: 어떤 줄이 들어와서 어떤 줄(keep)이 남았는가 */
const noteLines = (c, files, keep) => c.act('lines', {
  paths: files.map((f) => f.path), lines: files.flatMap((f) => chunks(f.text).map(plain)), keep,
});

const stuck = (c, n) => { // /tmp처럼 끈적 비트(t)가 있는 폴더에서는 남의 파일을 지울 수 없다
  const dir = c.fs.get(n.up);
  return (dir.mode & 0o1000) && !['root', n.own, dir.own].includes(c.who.name);
};
const isInside = (fs, ino, top) => { // ino가 top 폴더 자신이거나 그 아래에 있는가
  for (let n = fs.get(ino); ; n = fs.get(n.up)) {
    if (n.ino === top) return true;
    if (n.up === n.ino) return false;
  }
};

/* ── ls ──────────────────────────────────────────────────── */

const quoteName = (s) => (!/[\s'"\\$`*?[\](){}<>|;&!^=]|^[#~]/.test(s) ? s : s.includes("'") ? `"${s}"` : `'${s}'`);

/* 실제 ls처럼 화면 폭에 맞춰 세로 방향으로 채운다. 맥은 모든 칸의 폭이 같고 8의 배수다. */
function columns(cells, width, mac) {
  const size = cells.map((x) => wide(x.text));
  const tab = mac && (Math.max(...size) + 8) & ~7;
  for (let rows = tab ? Math.ceil(cells.length / (width < 2 * tab ? 1 : Math.floor(width / tab))) : 1; ; rows++) {
    const cols = Math.ceil(cells.length / rows);
    const w = Array.from({ length: cols }, (_, i) => tab || Math.max(...size.slice(i * rows, (i + 1) * rows)) + 2);
    if (!tab && w.reduce((a, b) => a + b, -2) > width && rows < cells.length) continue;
    return Array.from({ length: rows }, (_, r) => {
      let line = '';
      for (let i = 0; i < cols && i * rows + r < cells.length; i++) {
        const k = i * rows + r;
        line += cells[k].show + (k + rows < cells.length ? ' '.repeat(w[i] - size[k]) : '');
      }
      return line + '\n';
    }).join('');
  }
}

function printList(c, o, list, total) {
  const rich = c.tty && !c.mac; // 맥은 색도 따옴표도 없이 이름만 보여준다
  const quoted = rich && list.some((x) => quoteName(x.show) !== x.show);
  const cells = list.map(({ n, show }) => {
    const q = rich ? quoteName(show) : show;
    const name = (quoted && q === show ? ' ' : '') + q;
    const exec = !n.dir && n.mode & 0o111;
    const mark = o.F ? (n.dir ? '/' : exec ? '*' : '') : '';
    const color = rich && (n.dir ? '1;34' : exec ? '1;32' : '');
    return { text: name + mark, show: (color ? paint(color, name) : name) + mark };
  });
  if (!o.l) return c.out(!cells.length ? '' : c.tty && !o[1] ? columns(cells, c.cols, c.mac) : cells.map((x) => x.show + '\n').join(''));

  if (total) {
    const size = list.reduce((sum, { n }) => sum + (n.dir ? c.fs.dirUsage : c.fs.usage(n)), 0);
    c.out(`total ${c.mac ? size / 512 : o.h ? human(size) : size / 1024}\n`); // 맥은 512바이트를 한 칸으로 센다
  }
  const rows = list.map(({ n }) => [
    modeText(n), n.dir ? String(2 + c.fs.list(n).filter((k) => c.mac || k.dir).length) : '1', n.own, n.grp,
    o.h ? human(c.fs.size(n), c.mac) : String(c.fs.size(n)), when(n.mtime),
  ]);
  const w = [0, 1, 2, 3, 4, 5].map((i) => Math.max(...rows.map((r) => r[i].length)));
  const gap = c.mac ? ['  ', ' ', '  ', '  ', ' ', ' '] : Array(6).fill(' ');
  rows.forEach((r, k) => c.out(r.map((x, i) => ([1, 4].includes(i) ? x.padStart(w[i]) : x.padEnd(w[i])) + gap[i]).join('') + cells[k].show + '\n'));
}

/* ── cp와 mv ─────────────────────────────────────────────── */

function transfer(c, args, mv) {
  const { o, rest } = options(c, args);
  const cmd = c.t.name;
  if (!rest.length) throw usage(c, 'missing file operand');
  if (rest.length === 1) throw usage(c, `missing destination file operand after '${rest[0]}'`);
  const target = rest.pop();
  const tw = c.walk(target, 'to');
  const into = tw.ino && c.fs.get(tw.ino).dir;
  if (rest.length > 1 && !into) return c.fail(`${cmd}: target '${target}' is not a directory`);
  if (tw.err === 'ENOTDIR') return c.fail(`${cmd}: failed to access '${target}': ${ERR.ENOTDIR}`);

  const deep = o.r || o.R || o.a;
  const sources = rest.flatMap((p) => { // 맥의 cp는 폴더 이름이 /로 끝나면 폴더가 아니라 그 안의 것을 복사한다
    const dir = c.mac && !mv && into && deep && p.endsWith('/') && c.fs.get(c.fs.walk(p, c.s.cwd, c.who).ino);
    if (!dir?.dir) return [p];
    c.t.inner = true;
    return c.fs.list(dir).map((k) => p + k.name);
  });
  let code = 0;
  for (const p of sources) {
    const w = c.walk(p, 'from');
    const show = into ? `${target.replace(/\/+$/, '')}/${w.name || nameOf(p)}` : target;
    const no = (text, why) => { code = c.fail(`${cmd}: ${c.mac && mv ? `cannot move '${p}' to '${show}': ${why}` : text}`); }; // 맥의 mv는 어떤 까닭이든 같은 모양으로 알린다
    if (w.err) { no(`cannot stat '${p}': ${ERR[w.err]}`, ERR[w.err]); continue; }
    const n = c.fs.get(w.ino);
    const dst = into ? { dir: tw.ino, name: w.name, ino: c.fs.kid(c.fs.get(tw.ino), w.name) } : tw;
    const old = dst.ino && c.fs.get(dst.ino);

    if (n.dir && !deep && !mv) { no(`-r not specified; omitting directory '${p}'`); continue; }
    if (old === n && c.mac && mv) { if (dst.name === n.name) continue; } // 맥에서는 대소문자만 다른 이름으로 바꿀 수 있다
    else if (old && old.ino === n.ino) { no(`'${p}' and '${show}' are the same file`); continue; }
    if (n.dir && dst.dir && isInside(c.fs, dst.dir, n.ino)) {
      if (c.mac && !mv) throw new Sim('폴더를 자기 자신 안으로 복사하는 일은 이 실습의 맥에서 지원하지 않아요.');
      no(mv ? `cannot move '${p}' to a subdirectory of itself, '${show}'` : `cannot copy a directory, '${p}', into itself, '${show}'`, 'Invalid argument');
      continue;
    }
    if (old && n.dir && !old.dir) { no(`cannot overwrite non-directory '${show}' with directory '${p}'`, ERR.ENOTDIR); continue; }
    if (old && !n.dir && old.dir) { no(`cannot overwrite directory '${show}' with non-directory${mv ? '' : ` '${p}'`}`, ERR.EISDIR); continue; }
    if (mv && old && old.dir && old.kids.size) { no(`cannot move '${p}' to '${show}': ${ERR.ENOTEMPTY}`, ERR.ENOTEMPTY); continue; }
    if (old && o.n) continue;
    if (old && o.i && !c.ask(`${cmd}: overwrite '${show}'? `)) { if (c.mac) c.fail('not overwritten'); continue; }

    const missing = dst.dir === null ? 'ENOENT' : !old && !n.dir && /\/$/.test(show) ? 'ENOTDIR' : null;
    const from = c.path(n.ino);
    if (mv) {
      const why = missing || (stuck(c, n) ? 'EPERM' : c.mayEdit(c.fs.get(n.up)) && c.mayEdit(c.fs.get(dst.dir)) ? null : 'EACCES');
      if (why) { no(`cannot move '${p}' to '${show}': ${ERR[why]}`, ERR[why]); continue; }
      if (old) c.fs.unlink(old.ino);
      c.fs.unlink(n.ino);
      c.fs.link(n.ino, dst.dir, dst.name);
      if (o.v) did(c, `renamed '${p}' -> '${show}'`);
    } else {
      if (missing) { no(`cannot create ${n.dir ? 'directory' : 'regular file'} '${show}': ${ERR[missing]}`); continue; }
      if (!copyNode(c, o, n, dst, p, show, no)) continue;
    }
    c.act(mv ? 'move' : 'copy', { from, to: c.path(c.fs.kid(c.fs.get(dst.dir), dst.name)), over: !!old && old !== n, dir: n.dir });
  }
  return code;
}

function copyNode(c, o, n, dst, from, to, no) {
  const old = dst.ino && c.fs.get(dst.ino);
  if (!c.may(n, 4)) { no(`cannot open '${from}' for reading: ${ERR.EACCES}`); return false; }
  if (old ? !old.dir && !c.may(old, 2) : !c.mayEdit(c.fs.get(dst.dir))) {
    no(`cannot create ${n.dir ? 'directory' : 'regular file'} '${to}': ${ERR.EACCES}`);
    return false;
  }
  const keep = o.a || o.p ? { mode: n.mode, mtime: n.mtime } : { mode: n.mode & ~c.umask };
  const body = n.dir ? { dir: true, kids: new Map() } : { text: n.text, size: n.size };
  let ino = dst.ino;
  if (!old) ino = c.create(dst, { ...body, ...keep });
  else if (!old.dir) c.fs.set(ino, { ...body, mtime: keep.mtime || Date.now() });
  if (o.v) did(c, `'${from}' -> '${to}'`);
  if (!n.dir) return true;
  return c.fs.list(n).map((k) => {
    const at = { dir: ino, name: k.name, ino: c.fs.kid(c.fs.get(ino), k.name) };
    return copyNode(c, o, k, at, `${from}/${k.name}`, `${to}/${k.name}`, no);
  }).every(Boolean);
}

/* ── head와 tail ─────────────────────────────────────────── */

function part(c, args, pick) {
  const { name } = c.t;
  const { o, rest } = options(c, args.flatMap((a, i) => (/^-\d+$/.test(a) && args[i - 1] !== '-n' && !(c.mac && args.slice(0, i).some((x) => x[0] !== '-')) ? ['-n', a.slice(1)] : [a])));
  if (o.n !== undefined && !/^[+-]?\d+$/.test(o.n)) return c.fail(`${name}: invalid number of lines: ‘${o.n}’`);
  const { got, bad } = read(c, rest, (p, why, dir) => (dir ? `${name}: error reading '${p}': ${why}` : `${name}: cannot open '${p}' for reading: ${why}`));
  if (o.f && got.length && got[0].path) watch(c, got[0].path);
  const keep = [];
  let base = 0;
  got.forEach((f, i) => {
    const all = chunks(f.text);
    const [a, b] = pick(all.length, o.n ?? '10');
    if (rest.length > 1) c.out(`${i ? '\n' : ''}==> ${f.name === '-' ? 'standard input' : f.name} <==\n`);
    c.out(all.slice(a, b).join(''));
    for (let k = a; k < Math.min(b, all.length); k++) keep.push(base + k);
    base += all.length;
  });
  if (got.length) noteLines(c, got, keep);
  return bad;
}

/* tail -f: 새 줄은 터미널이 쌓아 보여준다. 뒤에 이어진 grep은 새 줄도 거를 수 있게 함께 넘긴다. */
function watch(c, path) {
  const grep = (x) => x.words[0]?.raw === 'grep' && !x.redirs.length && !x.words.some((w) => /^-\w*c/.test(w.raw));
  if (!c.tty && !(c.fd[1] === 'pipe' && c.t.next.every(grep))) throw new Sim('`tail -f`는 화면으로 지켜보거나 `| grep`으로 거르는 것만 지원해요.');
  c.r.ui.follow = { path, then: c.t.next.map((x) => x.words.map((w) => w.raw).join(' ')).join(' | ') };
}

/* ── grep ────────────────────────────────────────────────── */

/* 기본 정규식(BRE)에서는 + ? | ( ) { } 앞에 \를 붙여야 특별한 뜻이 된다. JS 정규식 표기로 바꾼다. */
function grepRe(pat, o) {
  let src = pat;
  if (!o.E) {
    src = pat.replace(/\\(.)|[+?|(){}]/g, (m, esc) => (esc === undefined ? '\\' + m : '+?|(){}'.includes(esc) ? esc : m)).replace(/^\*/, '\\*');
  }
  if (o.w) src = `(?<!\\w)(?:${src})(?!\\w)`;
  return new RegExp(src, o.i ? 'gi' : 'g');
}

/* ── 권한 ────────────────────────────────────────────────── */

/* 640 같은 숫자와 u+x, g-w, o= 같은 기호를 모두 읽는다. 잘못된 표기면 null. */
function newMode(spec, n, umask) {
  if (/^[0-7]{1,4}$/.test(spec)) return parseInt(spec, 8);
  let mode = n.mode;
  for (const one of spec.split(',')) {
    const m = /^([ugoa]*)([-+=])([rwxX]*)$/.exec(one);
    if (!m) return null;
    const bits = (m[3].includes('r') ? 4 : 0) | (m[3].includes('w') ? 2 : 0) | (m[3].includes('x') || (m[3].includes('X') && (n.dir || mode & 0o111)) ? 1 : 0);
    const mask = m[1] ? 0 : umask; // 대상을 안 적으면 기본 마스크(umask)만큼은 켜지 않는다
    for (const [k, shift] of [['u', 6], ['g', 3], ['o', 0]]) {
      if (m[1] && !m[1].includes('a') && !m[1].includes(k)) continue;
      const b = (bits << shift) & ~mask;
      if (m[2] === '+') mode |= b;
      else if (m[2] === '-') mode &= ~b;
      else mode = (mode & ~(7 << shift)) | b;
    }
  }
  return mode;
}

/* chmod·chown처럼 대상마다 속성을 바꾸는 명령의 공통 부분 */
function eachTarget(c, o, paths, change) {
  let code = 0;
  const visit = (n, show) => {
    if (!change(n, show)) { code = 1; return; }
    if (o.R && n.dir) c.fs.list(n).forEach((k) => visit(k, `${show}/${k.name}`));
  };
  for (const p of paths) {
    const w = c.walk(p, 'target');
    if (w.err) code = c.fail(`${c.t.name}: cannot access '${p}': ${ERR[w.err]}`);
    else visit(c.fs.get(w.ino), p);
  }
  return code;
}

const idOf = (host, name) => (name === 'root' ? 0 : (host.os === 'mac' ? 501 : 1000) + Object.keys(host.users).filter((u) => u !== 'root').indexOf(name));
const gidOf = (host, g) => {
  if (host.users[g]) return idOf(host, g);
  return { sudo: 27, wheel: host.os === 'mac' ? 0 : 10, staff: 20, everyone: 12, localaccounts: 61, admin: 80 }[g] ?? 1100 + [...new Set(Object.values(host.users).flat())].indexOf(g);
};

const helpText = (name) => {
  const { ko, gist, opts = {} } = CMDS[name];
  return [`${name} · ${ko}`, gist, ...Object.entries(opts).map(([k, v]) => `  -${k}  ${v}`)].join('\n');
};

/* ── 명령어 ──────────────────────────────────────────────── */

const CMDS = {
  pwd: {
    ko: '현재 위치 확인', gist: '지금 작업 중인 폴더의 경로를 보여줘요.', more: 'LP',
    run(args, c) {
      const bad = args.find((a) => /^-./.test(a));
      if (bad) throw new Usage(`${c.r.bash}: pwd: ${bad.slice(0, 2)}: invalid option\npwd: usage: pwd [-LP]`);
      c.act('pwd', { path: c.path(c.s.cwd) });
      c.out(c.path(c.s.cwd) + '\n');
    },
  },

  cd: {
    ko: '이동', gist: '현재 위치를 다른 폴더로 옮겨요. 파일은 바뀌지 않아요.', label: () => '이동할 곳',
    run(args, c) {
      const no = (why, code) => c.fail(`${c.r.bash}: cd: ${why}`, code);
      if (args.length > 1) return no('too many arguments');
      const home = Shell.home(c.host, c.s.user);
      let p = args[0] ?? home;
      if (p === '-') {
        if (!c.s.old && !c.mac) return no('OLDPWD not set');
        p = c.path(c.s.old || c.s.cwd);
        c.out((c.mac ? tilde(p, home) : p) + '\n');
      }
      if (/^-./.test(p)) throw new Usage(`${c.r.bash}: cd: ${p.slice(0, 2)}: invalid option\ncd: usage: cd [-L|[-P [-e]] [-@]] [dir]`);
      if (!p) return 0;
      const w = c.walk(p, 'go');
      if (w.err) return no(`${p}: ${ERR[w.err]}`);
      const n = c.fs.get(w.ino);
      if (!n.dir) return no(`${p}: ${ERR.ENOTDIR}`);
      if (!c.may(n, 1)) return no(`${p}: ${ERR.EACCES}`);
      c.act('cd', { from: c.path(c.s.cwd), to: c.path(w.ino) });
      Object.assign(c.s, { old: c.s.cwd, cwd: w.ino });
    },
  },

  ls: {
    ko: '목록 보기', gist: '폴더 안에 무엇이 있는지 보여줘요. 현재 위치는 그대로예요.', label: () => '볼 곳',
    opts: {
      l: '권한, 크기, 시각까지 자세히', a: '이름이 .으로 시작하는 숨김 항목까지', A: '. 과 .. 을 뺀 숨김 항목까지',
      h: '크기를 읽기 쉬운 단위로', t: '최근에 바뀐 순서로', S: '큰 파일부터', r: '순서를 거꾸로', R: '하위 폴더까지 모두',
      d: '폴더 속이 아니라 폴더 자체를', F: '폴더 이름 뒤에 / 표시', 1: '한 줄에 하나씩',
    },
    long: { all: 'a', 'almost-all': 'A', 'human-readable': 'h', recursive: 'R', reverse: 'r', directory: 'd' },
    more: 'bBcCDfgGHiIkLmnNopqQsTuUvwxXZ',
    run(args, c) {
      const { o, rest } = options(c, args);
      const files = [];
      const dirs = [];
      let code = 0;
      for (const p of rest.length ? rest : ['.']) {
        const w = c.walk(p, 'look');
        if (w.err) { code = c.fail(`ls: cannot access '${p}': ${ERR[w.err]}`, 2); continue; }
        const n = c.fs.get(w.ino);
        (n.dir && !o.d ? dirs : files).push({ n, show: p });
      }
      const sort = (list) => {
        list.sort((a, b) => (o.t && b.n.mtime - a.n.mtime) || (o.S && c.fs.size(b.n) - c.fs.size(a.n)) || c.fs.order(a.show, b.show));
        return o.r ? list.reverse() : list;
      };
      let first = true;
      const visit = ({ n, show }) => {
        if (!c.may(n, 4)) { code = c.fail(`ls: cannot open directory '${show}': ${ERR.EACCES}`, 2); return; }
        const list = c.fs.list(n).filter((k) => o.a || o.A || k.name[0] !== '.').map((k) => ({ n: k, show: k.name }));
        if (o.a) list.push({ n, show: '.' }, { n: c.fs.get(n.up), show: '..' });
        if (rest.length > 1 || (o.R && !(c.mac && first))) c.out(`${first ? '' : '\n'}${show}:\n`);
        first = false;
        printList(c, o, sort(list), true);
        c.act('list', { path: c.path(n.ino), names: list.map((x) => x.show).filter((x) => x !== '.' && x !== '..'), all: !!(o.a || o.A), long: !!o.l });
        if (o.R) list.filter((x) => x.n.dir && x.show !== '.' && x.show !== '..').forEach((x) => visit({ n: x.n, show: `${show}/${x.show}` }));
      };
      if (files.length) {
        printList(c, o, sort(files));
        first = false;
        files.forEach(({ n }) => c.act('list', { path: c.path(n.up), names: [n.name], one: true, long: !!o.l }));
      }
      sort(dirs).forEach(visit);
      return code;
    },
  },

  mkdir: {
    ko: '폴더 만들기', gist: '새 폴더를 만들어요.', label: () => '만들 폴더',
    opts: { p: '중간 폴더까지 한 번에', v: '한 일을 출력' }, long: { parents: 'p', verbose: 'v' }, more: 'mZ',
    run(args, c) {
      const { o, rest } = options(c, args);
      if (!rest.length) throw usage(c, 'missing operand');
      let code = 0;
      for (const p of rest) {
        const no = (why, at = p) => { code = c.fail(`mkdir: cannot create directory ‘${at}’: ${ERR[why]}`); };
        const make = (w, show) => {
          if (!c.mayEdit(c.fs.get(w.dir))) { no('EACCES', show); return false; }
          c.act('new', { path: c.path(c.create(w, { dir: true, kids: new Map() })), dir: true });
          if (o.v) did(c, `mkdir: created directory '${show}'`);
          return true;
        };
        if (!o.p) {
          const w = c.walk(p, 'new');
          if (w.ino) no('EEXIST');
          else if (w.err !== 'ENOENT' || w.dir === null) no(w.err);
          else make(w, p);
          continue;
        }
        const parts = p.split('/').filter(Boolean);
        for (let i = 1; i <= parts.length; i++) {
          const show = (p[0] === '/' ? '/' : '') + parts.slice(0, i).join('/');
          const w = c.fs.walk(show, c.s.cwd, c.who);
          if (w.ino ? !c.fs.get(w.ino).dir : w.err !== 'ENOENT') { no(w.err || (i < parts.length ? 'ENOTDIR' : 'EEXIST'), show); break; }
          if (!w.ino && !make(w, show)) break;
        }
        if (!code) c.walk(p, 'new');
      }
      return code;
    },
  },

  touch: {
    ko: '빈 파일 만들기', gist: '빈 파일을 만들어요. 이미 있으면 내용은 두고 수정 시각만 바꿔요.', label: () => '만들 파일', opts: {}, more: 'acdfhmrt',
    run(args, c) {
      const { rest } = options(c, args);
      if (!rest.length) throw usage(c, 'missing file operand');
      let code = 0;
      for (const p of rest) {
        const w = c.walk(p, 'new');
        const n = w.ino && c.fs.get(w.ino);
        const err = n ? (c.may(n, 2) ? null : 'EACCES')
          : w.err !== 'ENOENT' || w.dir === null || p.endsWith('/') ? w.err : c.mayEdit(c.fs.get(w.dir)) ? null : 'EACCES';
        if (err) { code = c.fail(`touch: cannot touch '${p}': ${ERR[err]}`); continue; }
        if (n) c.fs.set(n.ino, { mtime: Date.now() });
        c.act(n ? 'touch' : 'new', { path: c.path(n ? n.ino : c.create(w, { text: '' })) });
      }
      return code;
    },
  },

  cp: {
    ko: '복사', gist: '원본은 그대로 두고 똑같은 것을 하나 더 만들어요.', label: (i, n) => (i === n - 1 ? '도착할 곳' : '원본'),
    opts: { r: '폴더를 속까지 통째로', R: '폴더를 속까지 통째로', a: '권한과 시각까지 그대로', p: '권한과 시각을 유지', i: '덮어쓰기 전에 물어보기', n: '이미 있으면 덮어쓰지 않기', f: '막혀도 강제로', v: '한 일을 출력' },
    long: { recursive: 'r', archive: 'a', interactive: 'i', verbose: 'v', force: 'f' }, more: 'bdHlLPsStTuxZ',
    run: (args, c) => transfer(c, args, false),
  },

  mv: {
    ko: '이동 · 이름 바꾸기', gist: '파일을 다른 곳으로 옮기거나 이름을 바꿔요. 원래 자리에는 남지 않아요.', label: (i, n) => (i === n - 1 ? '도착할 곳' : '원본'),
    opts: { i: '덮어쓰기 전에 물어보기', n: '이미 있으면 덮어쓰지 않기', f: '묻지 않고 덮어쓰기', v: '한 일을 출력' },
    long: { interactive: 'i', verbose: 'v', force: 'f' }, more: 'bStTuZ',
    run: (args, c) => transfer(c, args, true),
  },

  rm: {
    ko: '삭제', gist: '파일을 지워요. 휴지통을 거치지 않고 바로 사라져요.', label: () => '지울 대상',
    opts: { r: '폴더를 속까지 모두', R: '폴더를 속까지 모두', i: '지우기 전에 하나씩 물어보기', f: '묻지 않고, 없어도 오류 없이', v: '한 일을 출력' },
    long: { recursive: 'r', interactive: 'i', force: 'f', verbose: 'v' }, more: 'dI',
    run(args, c) {
      const { o, rest } = options(c, args);
      if (!rest.length) { if (o.f) return 0; throw usage(c, 'missing operand'); }
      let code = 0;
      const drop = (n, show) => {
        const what = n.dir ? 'directory' : c.fs.size(n) ? 'regular file' : 'regular empty file';
        const no = (why) => { code = c.fail(`rm: cannot remove '${show}': ${ERR[why]}`); return false; };
        if (n.dir && n.kids.size) {
          if (o.i && !c.ask(`rm: descend into directory '${show}'? `)) return false;
          if (!c.may(n, 4)) return no('EACCES');
          if (!c.fs.list(n).map((k) => drop(k, `${show}/${k.name}`)).every(Boolean)) return false;
        }
        if (!c.mayEdit(c.fs.get(n.up))) return no('EACCES');
        if (stuck(c, n)) return no('EPERM');
        const guard = !o.f && !n.dir && !can(n, c.who, 2) ? 'write-protected ' : '';
        if ((o.i || guard) && !c.ask(`rm: remove ${guard}${what} '${show}'? `)) return false;
        c.fs.unlink(n.ino);
        if (o.v) did(c, `removed ${n.dir ? 'directory ' : ''}'${show}'`);
        return true;
      };
      for (const p of rest) {
        if (/(^|\/)\.{1,2}\/*$/.test(p)) { code = c.fail(`rm: refusing to remove '.' or '..' directory: skipping '${p}'`); continue; }
        const w = c.walk(p, 'gone');
        if (w.err) { if (!(o.f && w.err === 'ENOENT')) code = c.fail(`rm: cannot remove '${p}': ${ERR[w.err]}`); continue; }
        if (w.ino === ROOT) { code = c.fail("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe"); continue; }
        const n = c.fs.get(w.ino);
        if (n.dir && !(o.r || o.R)) { code = c.fail(`rm: cannot remove '${p}': ${ERR.EISDIR}`); continue; }
        const path = c.path(n.ino);
        if (drop(n, p)) c.act('del', { path, dir: n.dir });
      }
      return code;
    },
  },

  rmdir: {
    ko: '빈 폴더 삭제', gist: '비어 있는 폴더만 지워요.', label: () => '지울 폴더', opts: {}, more: 'pv',
    run(args, c) {
      const { rest } = options(c, args);
      if (!rest.length) throw usage(c, 'missing operand');
      let code = 0;
      for (const p of rest) {
        const w = c.walk(p, 'gone');
        const n = w.ino && c.fs.get(w.ino);
        const err = w.err || (!n.dir ? 'ENOTDIR' : n.kids.size ? 'ENOTEMPTY' : c.mayEdit(c.fs.get(n.up)) ? null : 'EACCES');
        if (err) { code = c.fail(`rmdir: failed to remove '${p}': ${ERR[err]}`); continue; }
        c.act('del', { path: c.path(n.ino), dir: true });
        c.fs.unlink(n.ino);
      }
      return code;
    },
  },

  cat: {
    ko: '파일 내용 보기', gist: '파일 내용을 처음부터 끝까지 한 번에 출력해요.', label: () => '읽을 파일',
    opts: { n: '줄 번호를 붙여서' }, long: { number: 'n' }, more: 'AbeEstTuv',
    run(args, c) {
      const { o, rest } = options(c, args);
      const { got, bad } = read(c, rest);
      const text = got.map((f) => f.text).join('');
      c.out(o.n ? chunks(text).map((s, i) => `${String(i + 1).padStart(6)}\t${s}`).join('') : text);
      if (got.length) noteLines(c, got);
      return bad;
    },
  },

  head: {
    ko: '앞부분 보기', gist: '파일의 앞부분만 출력해요. 따로 정하지 않으면 10줄이에요.', label: () => '읽을 파일',
    opts: { n: '출력할 줄 수' }, value: 'n', long: { lines: 'n' }, more: 'cqvz',
    run: (args, c) => part(c, args, (len, n) => [0, n[0] === '-' ? Math.max(0, len + Number(n)) : Number(n)]),
  },

  tail: {
    ko: '끝부분 보기', gist: '파일의 끝부분만 출력해요. 따로 정하지 않으면 10줄이에요.', label: () => '읽을 파일',
    opts: { n: '출력할 줄 수', f: '새로 쌓이는 줄도 계속' }, value: 'n', long: { lines: 'n', follow: 'f' }, more: 'cFqsvz',
    run: (args, c) => part(c, args, (len, n) => [n[0] === '+' ? Math.max(0, Number(n) - 1) : Math.max(0, len - Math.abs(n)), len]),
  },

  less: {
    ko: '화면 단위로 읽기', gist: '긴 파일을 한 화면씩 넘기며 읽어요. q를 누르면 나와요.', label: () => '읽을 파일', opts: {}, more: 'eEfFgGiIJmMnNqQrRsSuUwWX',
    run(args, c) {
      const { rest } = options(c, args);
      if (!rest.length && c.t.in === null) return c.fail('Missing filename ("less --help" for help)');
      const { got, bad } = read(c, rest, (p, why, dir) => (dir ? `${p} is a directory` : `${p}: ${why}`));
      if (!got.length) return bad;
      const text = got.map((f) => f.text).join('');
      noteLines(c, got);
      if (c.tty) c.r.ui.pager = { title: got[0].name === '-' ? '' : got[0].name, text };
      else c.out(text);
      return bad;
    },
  },

  echo: {
    ko: '글자 출력', gist: '뒤에 적은 글자를 그대로 출력해요.', label: () => '출력할 글자',
    opts: { n: '끝에 줄바꿈을 붙이지 않음', e: '\\n, \\t 같은 표시를 줄바꿈과 탭으로' },
    run(args, c) {
      const o = {};
      let i = 0;
      while (/^-[neE]+$/.test(args[i] || '')) [...args[i++].slice(1)].forEach((k) => { o[k] = true; });
      let text = args.slice(i).join(' ');
      if (o.e || (c.mac && !o.E)) text = text.replace(/\\([nt\\])/g, (_, k) => ({ n: '\n', t: '\t', '\\': '\\' })[k]);
      c.out(text + (o.n ? '' : '\n'));
    },
  },

  find: {
    ko: '이름으로 찾기', gist: '시작 폴더부터 하위 폴더까지 뒤져서 조건에 맞는 파일과 폴더의 경로를 출력해요.', label: () => '찾기 시작할 곳',
    opts: { name: '이름 (대소문자 구분)', iname: '이름 (대소문자 무시)', type: 'f는 파일, d는 폴더', size: '크기 (+100M은 100M보다 큰 것)', maxdepth: '몇 단계 아래까지' },
    run(args, c) {
      const miss = (a) => { throw new Usage(`find: missing argument to \`${a}'`); };
      let i = 0;
      while (i < args.length && args[i][0] !== '-') i++;
      if (c.mac && !i) { // 맥은 시작할 곳을 꼭 적어야 한다. 적지 않으면 -name의 글자를 하나씩 옵션으로 읽는다
        const bad = [...(args[0] || '')].find((k) => !'-HLPEXdsxf'.includes(k));
        throw new Usage(`find: missing starting point${bad ? ` -- ${bad}` : ''}`);
      }
      const starts = i ? args.slice(0, i) : ['.'];
      const tests = [];
      let max = Infinity;
      for (; i < args.length; i++) {
        const a = args[i];
        if (a[0] !== '-') {
          const glob = /name$/.test(args[i - 2] || '') ? `\nfind: possible unquoted pattern after predicate \`${args[i - 2]}'?` : '';
          throw new Usage(`find: paths must precede expression: \`${a}'${glob}`);
        }
        const key = a.slice(1);
        if (!(key in this.opts)) {
          if (/^(o|a|and|or|not|exec|ok|delete|mtime|mmin|atime|ctime|newer|user|group|perm|empty|print|ls|mindepth|path|regex|links|prune)$/.test(key)) throw new Sim(`find의 ${a} 조건은 이 실습에서 지원하지 않아요.`);
          throw new Usage(`find: unknown predicate \`${a}'`);
        }
        const v = args[++i] ?? miss(a);
        if (key === 'maxdepth') max = Number(v);
        else if (key === 'type') {
          if (!/^[fd]$/.test(v)) throw new Usage(`find: Unknown argument to -type: ${v}`);
          tests.push((n) => n.dir === (v === 'd'));
        } else if (key === 'size') {
          const m = /^([+-]?)(\d+)([ckMG])$/.exec(v);
          if (!m) throw new Sim('크기는 +100M, -10k처럼 c, k, M, G 단위로 적어 주세요.');
          const unit = { c: 1, k: 1024, M: 1024 ** 2, G: 1024 ** 3 }[m[3]];
          tests.push((n) => { const s = Math.ceil(c.fs.size(n) / unit); return m[1] === '+' ? s > +m[2] : m[1] === '-' ? s < +m[2] : s === +m[2]; });
        } else {
          const re = globText(v, key === 'iname' ? 'i' : '');
          tests.push((n, name) => re.test(name));
        }
      }
      let code = 0;
      const hits = [];
      const seen = [];
      const visit = (n, show, name, depth) => {
        seen.push(c.path(n.ino));
        if (tests.every((t) => t(n, name))) { hits.push(c.path(n.ino)); c.out(show + '\n'); }
        if (!n.dir || depth >= max) return;
        if (!c.may(n, 4)) { code = c.fail(`find: ‘${show}’: ${ERR.EACCES}`); return; }
        c.fs.list(n).forEach((k) => visit(k, (show.endsWith('/') ? show : show + '/') + k.name, k.name, depth + 1));
      };
      for (const p of starts) {
        const w = c.walk(p, 'look');
        if (w.err) code = c.fail(`find: ‘${p}’: ${ERR[w.err]}`);
        else visit(c.fs.get(w.ino), p, p.split('/').filter(Boolean).at(-1) || '/', 0);
      }
      c.act('find', { hits, seen, name: args[args.findIndex((a) => /^-i?name$/.test(a)) + 1] });
      return code;
    },
  },

  grep: {
    ko: '내용에서 찾기', gist: '파일 안에서 찾는 글자가 들어 있는 줄만 출력해요.', label: (i) => (i ? '찾아볼 파일' : '찾을 글자'),
    opts: { i: '대소문자 무시', n: '줄 번호와 함께', v: '들어 있지 않은 줄만', c: '줄 수만', r: '하위 폴더의 모든 파일에서', R: '하위 폴더의 모든 파일에서', l: '파일 이름만', w: '단어 전체가 같을 때만', E: '확장 정규식 사용' },
    long: { 'ignore-case': 'i', 'line-number': 'n', 'invert-match': 'v', count: 'c', recursive: 'r', 'word-regexp': 'w', 'files-with-matches': 'l' },
    more: 'aAbBCDefFGhHILmoPqsTuUxyzZ',
    run(args, c) {
      const { o, rest } = options(c, args);
      if (!rest.length) throw new Usage(hint('grep'));
      const [pat, ...paths] = rest;
      const deep = o.r || o.R;
      let re;
      try { re = grepRe(pat, o); } catch { return c.fail(`grep: ${/\[[^\]]*$/.test(pat) ? 'Unmatched [, [^, [:, [., or [=' : 'Invalid regular expression'}`, 2); }

      let bad = 0;
      let files = [];
      if (deep) {
        const visit = (n, show) => {
          if (!c.may(n, 4)) { bad = 1; c.err(`grep: ${show}: ${ERR.EACCES}\n`); return; }
          if (!n.dir) files.push({ name: show, text: n.text, path: c.path(n.ino) });
          else c.fs.list(n).forEach((k) => visit(k, (show && !show.endsWith('/') ? show + '/' : show) + k.name));
        };
        for (const p of paths.length ? paths : ['.']) {
          const w = c.walk(p, 'look');
          if (w.err) { bad = 1; c.err(`grep: ${p}: ${ERR[w.err]}\n`); } else visit(c.fs.get(w.ino), paths.length ? p : '');
        }
      } else ({ got: files, bad } = read(c, paths));

      const withName = deep || paths.length > 1;
      const tint = (code, s) => (c.tty && !c.mac ? paint(code, s) : s); // 우분투와 달리 맥은 찾은 글자를 칠하지 않는다
      const colon = tint(36, ':');
      const keep = [];
      let base = 0;
      for (const f of files) {
        const head = withName ? tint(35, f.name) + colon : '';
        const all = chunks(f.text);
        const hit = all.flatMap((s, i) => (plain(s).search(re) >= 0) !== !!o.v ? [i] : []);
        hit.forEach((i) => keep.push(base + i));
        base += all.length;
        if (o.l) { if (hit.length) c.out(tint(35, f.name) + '\n'); continue; }
        if (o.c) { c.out(`${head}${hit.length}\n`); continue; }
        for (const i of hit) {
          const line = plain(all[i]);
          c.out(head + (o.n ? tint(32, i + 1) + colon : '') + (o.v ? line : line.replace(re, (m) => (m ? tint('1;31', m) : m))) + '\n');
        }
      }
      if (files.length) c.act('lines', { paths: files.map((f) => f.path), lines: files.flatMap((f) => chunks(f.text).map(plain)), keep, re, how: ['l', 'c', 'v'].find((k) => o[k]) });
      return bad ? 2 : keep.length ? 0 : 1;
    },
  },

  wc: {
    ko: '줄·단어·크기 세기', gist: '줄 수, 단어 수, 바이트 수를 세어 줘요.', label: () => '셀 파일',
    opts: { l: '줄 수만', w: '단어 수만', c: '바이트 수만', m: '글자 수만' }, long: { lines: 'l', words: 'w', bytes: 'c', chars: 'm' }, more: 'L',
    run(args, c) {
      const { o, rest } = options(c, args);
      const kinds = Object.keys(o).length ? ['l', 'w', 'm', 'c'].filter((k) => o[k]) : ['l', 'w', 'c'];
      c.t.kinds = kinds;
      const { got, bad } = read(c, rest);
      const rows = got.map((f) => {
        const all = { l: (f.text.match(/\n/g) || []).length, w: (f.text.match(/\S+/g) || []).length, m: [...f.text].length, c: utf8.encode(f.text).length };
        return { name: f.name, n: kinds.map((k) => all[k]), bytes: all.c };
      });
      if (rest.length > 1) rows.push({ name: 'total', n: kinds.map((_, i) => rows.reduce((s, r) => s + r.n[i], 0)), bytes: rows.reduce((s, r) => s + r.bytes, 0) });
      const width = c.mac ? 8 : kinds.length === 1 && rest.length < 2 ? 1 : rest.length || c.t.from ? String(Math.max(...rows.map((r) => r.bytes))).length : 7;
      rows.forEach((r) => c.out(r.n.map((n) => String(n).padStart(width)).join(c.mac ? '' : ' ') + (r.name === '-' ? '' : ' ' + r.name) + '\n'));
      if (got.length) noteLines(c, got);
      return bad;
    },
  },

  sort: {
    ko: '줄 정렬', gist: '줄을 순서대로 늘어놓아요. 원본 파일은 바뀌지 않아요.', label: () => '정렬할 파일',
    opts: { r: '거꾸로', n: '숫자 크기 순서로', h: '1K, 2G 같은 단위를 이해해서', u: '같은 줄은 하나만' },
    long: { reverse: 'r', 'numeric-sort': 'n', 'human-numeric-sort': 'h', unique: 'u' }, more: 'bcCdfgikmMoRsStTVz',
    run(args, c) {
      const { o, rest } = options(c, args);
      const { got, bad } = read(c, rest, (p, why, dir) => `sort: ${dir ? 'read failed' : 'cannot read'}: ${p}: ${why}`);
      if (bad) return 2;
      const num = (s) => { const m = /^\s*(-?[\d.]+)([KMGT]?)/.exec(s); return m ? m[1] * (o.h ? 1024 ** ' KMGT'.indexOf(m[2] || ' ') : 1) : 0; };
      let list = got.flatMap((f) => chunks(f.text).map(plain));
      list.sort((a, b) => ((o.n || o.h) && num(a) - num(b)) || c.fs.order(a, b));
      if (o.r) list.reverse();
      if (o.u) list = list.filter((s, i) => i === 0 || s !== list[i - 1]);
      c.out(list.map((s) => s + '\n').join(''));
      noteLines(c, got);
    },
  },

  chmod: {
    ko: '권한 바꾸기', gist: '누가 읽고(r), 쓰고(w), 실행(x)할 수 있는지 정해요.', label: (i) => (i ? '대상' : '새 권한'),
    opts: { R: '폴더 속까지 모두' }, long: { recursive: 'R' }, more: 'cfv',
    run(args, c) {
      const at = args.findIndex((a) => /^-[rwxX]+$/.test(a)); // chmod -x 처럼 -로 시작하는 권한 표기
      const sym = at >= 0 && args.splice(at, 1)[0];
      const { o, rest } = options(c, args);
      if (sym) rest.unshift(sym);
      if (!rest.length) throw usage(c, 'missing operand');
      const [spec, ...paths] = rest;
      if (!paths.length) throw usage(c, `missing operand after '${spec}'`);
      if (/[st]/.test(spec) && /^[ugoa]*[-+=]/.test(spec)) throw new Sim('특수 권한(s, t)은 이 실습에서 지원하지 않아요.');
      if (newMode(spec, { mode: 0 }) === null) throw usage(c, `invalid mode: ‘${spec}’`);
      return eachTarget(c, o, paths, (n, show) => {
        if (!['root', n.own].includes(c.who.name)) { c.err(`chmod: changing permissions of '${show}': ${ERR.EPERM}\n`); c.act('notowner', { path: c.path(n.ino), own: n.own, who: c.who }); return false; }
        const mode = newMode(spec, n, c.umask);
        c.act('mode', { path: c.path(n.ino), dir: n.dir, own: n.own, grp: n.grp, a: n.mode, b: mode });
        c.fs.set(n.ino, { mode });
        return true;
      });
    },
  },

  chown: {
    ko: '소유자 바꾸기', gist: '파일의 소유자와 그룹을 바꿔요. 관리자 권한이 필요해요.', label: (i) => (i ? '대상' : '새 소유자:그룹'),
    opts: { R: '폴더 속까지 모두' }, long: { recursive: 'R' }, more: 'cfhHLPv',
    run(args, c) {
      const { o, rest } = options(c, args);
      if (!rest.length) throw usage(c, 'missing operand');
      const [spec, ...paths] = rest;
      if (!paths.length) throw usage(c, `missing operand after '${spec}'`);
      const [user, group] = spec.split(':');
      const { users } = c.host;
      if (user && !users[user]) return c.fail(`chown: invalid user: ‘${spec}’`);
      if (group && !Object.values(users).flat().includes(group)) return c.fail(`chown: invalid group: ‘${spec}’`);
      return eachTarget(c, o, paths, (n, show) => {
        const next = { own: user || n.own, grp: group || (group === '' ? user : n.grp) };
        const ok = c.who.name === 'root' || (next.own === n.own && n.own === c.who.name && c.who.groups.includes(next.grp));
        if (!ok) { c.err(`chown: changing ownership of '${show}': ${ERR.EPERM}\n`); c.act('notowner', { path: c.path(n.ino), own: n.own, who: c.who, root: true }); return false; }
        c.act('own', { path: c.path(n.ino), dir: n.dir, mode: n.mode, a: { own: n.own, grp: n.grp }, b: next });
        c.fs.set(n.ino, next);
        return true;
      });
    },
  },

  sudo: {
    ko: '관리자 권한으로 실행', gist: '뒤에 적은 명령 하나를 관리자(root) 권한으로 실행해요.', label: () => '실행할 명령', opts: {},
    run(args, c) {
      if (!args.length) throw new Usage('usage: sudo [-u user] [command [arg ...]]');
      if (args[0][0] === '-') throw new Sim(`sudo의 ${args[0]} 옵션은 이 실습에서 지원하지 않아요.`);
      if (c.who.name !== 'root' && !c.who.groups.some((g) => ['sudo', 'wheel', 'admin'].includes(g))) { c.act('nosudo', { who: c.who }); return c.fail(`${c.who.name} is not in the sudoers file.`); }
      if (['cd', 'history', 'exit', 'help'].includes(args[0]) || (!CMDS[args[0]] && !REAL_CMDS.includes(args[0]) && !args[0].includes('/'))) return c.fail(`sudo: ${args[0]}: command not found`);
      const me = c.who;
      c.t.sudo = true;
      c.who = Shell.who(c.w, 'root');
      const code = c.exec(args);
      c.who = me;
      return code;
    },
  },

  whoami: {
    ko: '내 계정 확인', gist: '지금 어떤 계정으로 일하고 있는지 보여줘요.',
    run(args, c) { c.act('who', { name: c.who.name, groups: c.who.groups }); c.out(c.who.name + '\n'); },
  },

  id: {
    ko: '계정과 그룹 확인', gist: '내 계정 번호와 속한 그룹을 모두 보여줘요.', label: () => '확인할 계정',
    run(args, c) {
      const name = args[0] || c.who.name;
      const groups = c.host.users[name];
      if (!groups) return c.fail(`id: ‘${name}’: no such user`);
      const all = groups.map((g) => `${gidOf(c.host, g)}(${g})`);
      c.act('who', { name, groups });
      c.out(`uid=${idOf(c.host, name)}(${name}) gid=${all[0]} groups=${all.join(',')}\n`);
    },
  },

  groups: {
    ko: '내 그룹 확인', gist: '내가 속한 그룹을 보여줘요.', label: () => '확인할 계정',
    run(args, c) {
      const name = args[0] || c.who.name;
      const groups = c.host.users[name];
      if (!groups) return c.fail(`groups: ‘${name}’: no such user`);
      c.act('who', { name, groups });
      c.out((args[0] && !c.mac ? `${name} : ` : '') + groups.join(' ') + '\n');
    },
  },

  hostname: {
    ko: '서버 이름 확인', gist: '지금 명령이 실행되는 컴퓨터의 이름을 보여줘요.',
    run(args, c) {
      if (args.length) throw new Sim('hostname의 옵션은 이 실습에서 지원하지 않아요.');
      c.act('host', { name: c.host.name });
      c.out(c.host.name + (c.mac ? '.local' : '') + '\n');
    },
  },

  uname: {
    ko: '운영체제 확인', gist: '지금 쓰는 컴퓨터의 운영체제 이름을 보여줘요. `Linux`면 리눅스, `Darwin`이면 맥이에요.', opts: {}, more: 'amnoprsv',
    run(args, c) {
      options(c, args);
      const name = c.mac ? 'Darwin' : 'Linux';
      c.act('os', { name });
      c.out(name + '\n');
    },
  },

  df: {
    ko: '디스크 남은 공간', gist: '디스크마다 전체, 사용량, 남은 공간을 보여줘요.', opts: { h: '크기를 읽기 쉬운 단위로' }, long: { 'human-readable': 'h' }, more: 'aBHiklPtTvx',
    run(args, c) {
      if (c.mac) throw new Sim('맥의 df는 표의 모양이 달라요. 이 실습에서는 리눅스 서버의 df만 지원해요.');
      const { o } = options(c, args);
      const rows = (c.host.disks || [{ dev: '/dev/sda2', size: 50 * 1024 ** 3, base: 12 * 1024 ** 3, at: '/' }]).map((d) => {
        const used = d.base + (d.at === '/' ? 0 : c.fs.usage(c.fs.at(d.at)));
        return { ...d, used, pct: Math.ceil((used * 100) / d.size) };
      });
      const f = (n) => (o.h ? human(n) : String(Math.ceil(n / 1024)));
      const table = [['Filesystem', o.h ? 'Size' : '1K-blocks', 'Used', o.h ? 'Avail' : 'Available', 'Use%', 'Mounted on'],
        ...rows.map((d) => [d.dev, f(d.size), f(d.used), f(d.size - d.used), d.pct + '%', d.at])];
      const w = [14, 5, 5, 5, 4].map((min, i) => Math.max(min, ...table.map((r) => r[i].length)));
      table.forEach((r) => c.out([r[0].padEnd(w[0]), ...[1, 2, 3, 4].map((i) => r[i].padStart(w[i])), r[5]].join(' ') + '\n'));
      c.act('df', { rows });
    },
  },

  du: {
    ko: '폴더가 차지하는 크기', gist: '폴더 안의 파일을 모두 더해 얼마나 차지하는지 보여줘요.', label: () => '크기를 잴 곳',
    opts: { s: '합계만', h: '크기를 읽기 쉬운 단위로', d: '몇 단계 아래까지 보여줄지' }, value: 'd',
    long: { summarize: 's', 'human-readable': 'h', 'max-depth': 'd' }, more: 'abBcDHklLmPStxX',
    run(args, c) {
      const { o, rest } = options(c, args);
      const max = o.s ? 0 : Number(o.d ?? Infinity);
      const rows = [];
      let code = 0;
      const visit = (n, show, depth) => {
        let sum = n.dir ? c.fs.dirUsage : c.fs.usage(n);
        if (n.dir && !c.may(n, 4)) code = c.fail(`du: cannot read directory '${show}': ${ERR.EACCES}`);
        else if (n.dir) for (const k of c.fs.list(n)) sum += visit(k, (show.endsWith('/') ? show : show + '/') + k.name, depth + 1);
        if (depth === 0 || (n.dir && depth <= max)) {
          rows.push({ path: show, size: sum });
          c.out(`${c.mac ? (o.h ? human(sum, true).padStart(4) : sum / 512) : o.h ? human(sum) : sum / 1024}\t${show}\n`);
        }
        return sum;
      };
      for (const p of rest.length ? rest : ['.']) {
        const w = c.walk(p, 'look');
        if (w.err) code = c.fail(`du: cannot access '${p}': ${ERR[w.err]}`);
        else visit(c.fs.get(w.ino), p, 0);
      }
      if (rows.length) c.act('du', { rows });
      return code;
    },
  },

  ssh: {
    ko: '다른 서버에 접속', gist: '네트워크로 다른 컴퓨터에 접속해요. 그 뒤의 명령은 모두 그 컴퓨터에서 실행돼요.', label: () => '접속할 서버', opts: {}, more: '46AaCfGgKkMNnqsTtVvXxYyBbcDEeFIiJLlmOopQRSWw',
    run(args, c) {
      const { rest } = options(c, args);
      if (!rest.length) return c.fail('usage: ssh [user@]host', 255);
      const [name, user = c.s.user] = rest[0].split('@').reverse();
      const host = c.w.hosts[name];
      if (!host) return c.fail(`ssh: Could not resolve hostname ${name}: Name or service not known`, 255);
      if (!host.users[user]) return c.fail(`${user}@${name}: Permission denied (publickey,password).`, 255);
      c.act('ssh', { from: c.s.host, to: name });
      c.w.tabs[c.w.tab].stack.push({ host: name, user, cwd: host.fs.at(Shell.home(host, user)).ino, old: null });
      c.out(`Last login: ${new Date(Date.now() - DAY).toString().slice(0, 24)} from 10.0.0.5\n`);
    },
  },

  exit: {
    ko: '접속 끝내기', gist: '지금 셸을 끝내고 나가요.',
    run(args, c) {
      const { stack } = c.w.tabs[c.w.tab];
      c.out(c.mac ? '\n[Process completed]\n' : 'logout\n');
      if (stack.length === 1) { c.r.ui.closed = true; return 0; }
      const { host } = stack.pop();
      c.out(`Connection to ${host} closed.\n`);
      c.act('ssh', { from: host, to: c.s.host, back: true });
    },
  },

  clear: { ko: '화면 지우기', gist: '화면의 글자만 지워요. 파일은 그대로예요.', run(args, c) { c.r.ui.clear = true; } },

  history: {
    ko: '명령 기록', gist: '지금까지 입력한 명령을 번호와 함께 보여줘요.',
    run(args, c) { c.out((c.r.io.hist || []).map((s, i) => `${String(i + 1).padStart(5)}  ${s}\n`).slice(...(c.mac ? [-17, -1] : [0])).join('')); }, // 맥은 방금 친 history를 빼고 최근 16개만
  },

  help: {
    ko: '쓸 수 있는 명령 보기', gist: '이 실습에서 쓸 수 있는 명령을 모아 보여줘요.',
    run(args, c) {
      const names = Object.keys(CMDS).filter((n) => c.host.disks || !(n === 'ssh' ? Object.keys(c.w.hosts).length < 2 : ['df', 'du'].includes(n)));
      c.r.out.push({ fd: 'sim', s: '쓸 수 있는 명령이에요. 이름 뒤에 --help를 붙이면 옵션을 볼 수 있어요.\n' + names.map((n) => `  ${n.padEnd(10)}${CMDS[n].ko}`).join('\n') });
    },
  },
};
for (const sh of ['bash', 'sh']) {
  CMDS[sh] = {
    ko: '스크립트 실행', gist: '파일에 적힌 명령을 위에서부터 차례로 실행해요.', label: () => '실행할 파일', opts: {}, more: 'cx',
    run(args, c) {
      const { rest } = options(c, args);
      if (!rest.length) throw new Sim('실행할 파일 이름을 함께 적어 주세요.');
      return c.script(rest[0], false);
    },
  };
}
