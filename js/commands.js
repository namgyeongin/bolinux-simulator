'use strict';
/* 명령어 사전 겸 구현
 * ko·gist·label은 해설 화면이 그대로 쓰고, run(args, c)이 실제 동작이다. 종료 코드를 돌려준다(없으면 0).
 * label은 n개 인수 중 i번째의 역할 이름이다. 옵션과 그 뜻은 options.js에 적는다. */

const REAL_CMDS = `vi vim nano emacs man info more apt apt-get dpkg yum dnf rpm snap git npm node python python3 pip java make gcc docker
kubectl systemctl service journalctl ps top htop kill killall free uptime vmstat iostat netstat ss ip ifconfig ping curl wget scp sftp
rsync tar zip unzip gzip gunzip awk sed cut tr uniq tee xargs diff cmp stat file tree ln chgrp su passwd useradd usermod groupadd mount
umount dd date cal env export printenv which whereis type alias unalias source jobs fg bg nohup crontab watch screen tmux w who
last lsof nl tac rev split paste join comm seq sleep test printf read umask locate basename dirname realpath readlink md5sum`.split(/\s+/);

/* ── 공통 도구 ───────────────────────────────────────────── */

const hint = (name) => (name === 'grep' ? 'Usage: grep [OPTION]... PATTERNS [FILE]...\n' : '') + `Try '${name} --help' for more information.`;
const usage = (c, text) => new Usage(`${c.t.name}: ${text}\n${hint(c.t.name)}`);
const chunks = (text) => text.match(/[^\n]*\n|[^\n]+/g) || []; // 줄바꿈을 포함한 줄 목록
const plain = (line) => line.replace(/\n$/, '');
const across = (s) => s.split('\t').reduce((n, x, i) => (i ? (Math.floor(n / 8) + 1) * 8 : 0) + wide(x), 0); // 탭은 다음 8의 배수 칸까지 간다
const wide = (s) => [...s].reduce((n, ch) => n + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]|\p{Emoji_Presentation}/u.test(ch) ? 2 : 1), 0);
const paint = (code, s) => `\x1b[${code}m${s}\x1b[0m`;

/* 읽기 쉬운 크기. 리눅스는 올림하고, 맥은 반올림하고 바이트에 B를 붙인다. */
const human = (n, mac) => {
  if (n < 1024) return n + (mac ? 'B' : '');
  const near = mac ? Math.round : Math.ceil;
  let unit = -1;
  while (n >= 1024) { n /= 1024; unit++; }
  return (n < 10 ? (near(n * 10) / 10).toFixed(1) : near(n)) + 'KMGT'[unit];
};
/* -v를 붙였을 때 알려 주는 한 일. 맥은 꾸미는 말과 따옴표 없이 이름만 적고, 옛 리눅스는 따옴표가 둥글다. */
const did = (c, text) => c.out((c.mac ? text.replace(/^.*?'|'/g, '') : c.os.core < 8.25 ? curly(text.replace(/^renamed /, '').replace(/^removed directory /, 'removed directory: ')) : text) + '\n');
const when = (ms) => {
  const d = new Date(ms);
  const recent = Math.abs(Date.now() - ms) < 182 * DAY;
  const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()];
  return `${month} ${String(d.getDate()).padStart(2)} ${recent ? `${two(d.getHours())}:${two(d.getMinutes())}` : ' ' + d.getFullYear()}`;
};

/* 옵션과 대상을 나눈다. → { o: 옵션 글자마다 true나 값, rest: 대상, all: [글자, 값]을 적은 순서대로 }
 * bad(글자, 적은 말)는 모르는 옵션일 때 낼 오류. 셸에 들어 있는 명령은 문장이 다르다. */
function options(c, args, bad) {
  const { name } = c.t;
  const free = !c.mac || GNU_LIKE.includes(name); // 이름 뒤에 적은 옵션도 읽는가
  const all = [];
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { rest.push(...args.slice(i + 1)); break; }
    if (a === '-' || a[0] !== '-') {
      if (free) { rest.push(a); continue; }
      rest.push(...args.slice(i));
      break;
    }
    for (const { word, opt, value } of splitOption(name, a, c.os)) {
      if (!opt) throw bad ? bad(word[1], word) : usage(c, word.startsWith('--') ? `unrecognized option '${a}'` : `invalid option -- '${word[1]}'`);
      if (value !== undefined && !opt.val && !(opt.long[0] === 'update' && c.os.core >= 9.3)) throw usage(c, `option '--${opt.long.find((x) => x.startsWith(word.slice(2)))}' doesn't allow an argument`);
      if (!opt.runs) throw notHere(name, word, opt);
      const v = !opt.val || value !== undefined ? value ?? true : args[++i];
      if (v === undefined) throw usage(c, word.startsWith('--') ? `option '${word}' requires an argument` : `option requires an argument -- '${word[1]}'`);
      all.push([opt.key, v]);
    }
  }
  return { o: Object.fromEntries(all), rest, all };
}
const noMore = (c, rest) => { if (rest.length) throw usage(c, `extra operand ‘${rest[0]}’`); }; // 대상을 받지 않는 명령
const notHere = (name, word, { note }) => new Sim(`${name}의 ${word} 옵션은 이 실습에서 실행되지 않아요. 뜻: ${note}`);

/* 오류에서 표준 입력을 부르는 이름 */
const stdinName = ({ t: { name }, mac }) => ({ grep: '(standard input)', sort: '-' })[name] || (mac ? 'stdin' : { wc: "'standard input'", head: 'standard input', tail: 'standard input' }[name] || '-');

/* 파일들을 차례로 읽는다. 파일이 없으면 앞 명령이나 키보드의 입력을 읽는다.
 * say가 빈 글을 돌려주면 오류로 치지 않는다. open은 하나를 열 때, each는 다 읽었을 때 부른다. 여러 파일 가운데 하나가 없을 때 출력과 오류가 실제 순서대로 나오게 한다.
 * each가 true를 돌려주면 거기서 멈춘다. */
function read(c, files, { say = (p, why) => `${c.t.name}: ${p}: ${why}`, open = () => {}, each = () => {} } = {}) {
  const got = [];
  let bad = 0;
  for (const p of files.length ? files : ['-']) {
    const w = p === '-' ? null : c.walk(p, 'read');
    const n = w ? w.ino && c.fs.get(w.ino) : c.t.from && c.fs.at(c.t.from);
    const err = w?.err || (n?.dir ? 'EISDIR' : !w || c.may(n, 4) ? null : 'EACCES');
    if (!err || err === 'EISDIR') open(p);
    if (err) {
      const text = say(w ? p : stdinName(c), ERR[err], err === 'EISDIR');
      if (text) bad = c.fail(text, 1, w);
      each({ name: p, dir: err === 'EISDIR' });
      continue;
    }
    if (n && n.size > toBytes(n.text).length) c.t.hollow = p; // 크기만 큰 연습용 파일
    got.push(w ? { name: p, text: n.text, path: c.path(n.ino), size: c.fs.size(n) } : { name: '-', text: c.stdin(), path: c.t.from || null });
    if (each(got.at(-1))) break;
  }
  return { got, bad };
}
/* 모션그래픽용 기록: 어떤 줄이 들어와서 어떤 줄(keep)이 남았는가 */
const noteLines = (c, files, keep) => c.act('lines', {
  paths: files.map((f) => f.path), lines: files.flatMap((f) => chunks(f.text).map(plain)), keep,
});

const stuck = (c, n) => { // /tmp처럼 끈적 비트(t)가 있는 폴더에서는 남의 파일을 지울 수 없다
  const dir = c.fs.get(n.up);
  return dir.mode & 0o1000 && !['root', n.own, dir.own].includes(c.who.name);
};
const isInside = (fs, ino, top) => { // ino가 top 폴더 자신이거나 그 아래에 있는가
  for (let n = fs.get(ino); ; n = fs.get(n.up)) {
    if (n.ino === top) return true;
    if (n.up === n.ino) return false;
  }
};

/* ── ls ──────────────────────────────────────────────────── */

const tailOf = (x) => x.show.match(/\.[^.]*$/)?.[0] || ''; // ls -X가 견주는 확장자
/* ls -m: 쉼표로 이어 적고, 폭이 넘치면 줄을 바꾼다. */
const withCommas = (cells, width) => {
  let at = 0;
  return cells.map(({ text, show }, i) => {
    const fits = !i || at + 2 + wide(text) <= width;
    at = (fits && i ? at + 2 : 0) + wide(text);
    return (i ? (fits ? ', ' : ',\n') : '') + show;
  }).join('') + (cells.length ? '\n' : '');
};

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
  const quote = rich && c.os.core > 8.25 ? quoteName : (s) => s; // 옛 리눅스는 띄어쓰기가 있는 이름에도 따옴표를 붙이지 않는다
  const quoted = (o.l || !(o[1] || o.m)) && list.some((x) => quote(x.show) !== x.show);
  const blocks = (n) => { const size = n.dir ? c.fs.dirUsage : c.fs.usage(n); return o.h ? human(size, c.mac) : String(size / (c.mac ? 512 : 1024)); }; // 맥은 512바이트를 한 칸으로 센다
  const ahead = [o.i && ((n) => String(n.ino)), o.s && blocks].filter(Boolean).map((of) => { // 이름보다 앞에 적는 칸: 고유 번호와 차지하는 크기
    const col = list.map(({ n, lost }) => (lost ? '?' : of(n)));
    const w = o.m ? 0 : Math.max(...col.map((x) => x.length));
    return col.map((x) => x.padStart(w) + ' ');
  });
  const before = (k) => ahead.map((col) => col[k]).join('');
  const cells = list.map(({ n, show, lost }, k) => {
    const q = quote(show);
    const name = (quoted && q === show ? ' ' : '') + q;
    const exec = !n.dir && n.mode & 0o111;
    const mark = n.dir ? (o.F || o.p ? '/' : '') : o.F && exec ? '*' : '';
    const color = rich && !lost && (n.dir ? '1;34' : exec ? '1;32' : '');
    const lead = o.l ? '' : before(k);
    return { text: lead + name + mark, show: lead + (color ? paint(color, name) : name) + mark };
  });
  if (total && (o.l || o.s)) {
    const size = list.reduce((sum, { n, lost }) => sum + (lost ? 0 : n.dir ? c.fs.dirUsage : c.fs.usage(n)), 0);
    c.out(`total ${c.mac ? size / 512 : o.h ? human(size) : size / 1024}\n`);
  }
  if (!o.l) return c.out(!cells.length ? '' : o.m ? withCommas(cells, c.cols) : o.C || (c.tty && !o[1]) ? columns(cells, c.cols, c.mac) : cells.map((x) => x.show + '\n').join(''));

  const rows = list.map(({ n, lost }) => lost ? [`${n.dir ? 'd' : '-'}?????????`, '?', '?', '?', '?', '?'.padStart(12)] : [
    modeText(n) + (c.os.selinux ? '.' : ''), n.dir ? String(2 + c.fs.list(n).filter((k) => c.mac || k.dir).length) : '1', ...(o.n ? [String(idOf(c.host, n.own)), String(gidOf(c.host, n.grp))] : [n.own, n.grp]),
    o.h ? human(c.fs.size(n), c.mac) : String(c.fs.size(n)), when(n.mtime),
  ]);
  const w = [0, 1, 2, 3, 4, 5].map((i) => Math.max(...rows.map((r) => r[i].length)));
  const gap = c.mac ? ['  ', ' ', '  ', '  ', ' ', ' '] : Array(6).fill(' ');
  rows.forEach((r, k) => c.out(before(k) + r.map((x, i) => ([1, 4].includes(i) ? x.padStart(w[i]) : x.padEnd(w[i])) + gap[i]).join('') + cells[k].show + '\n'));
}

/* ── cp와 mv ─────────────────────────────────────────────── */

const UPDATE = { all: 9.3, none: 9.3, 'none-fail': 9.5, older: 9.3 }; // --update=에 적을 수 있는 말과, 그 말이 생긴 버전

function transfer(c, args, mv) {
  const { o, rest, all } = options(c, args);
  const cmd = c.t.name;
  const { core } = c.os;
  /* -n, -i, -f는 뒤에 적은 것이 앞에 적은 것을 이긴다 */
  const last = all.filter(([k]) => 'ni'.includes(k) || (k === 'f' && (mv || c.mac))).at(-1)?.[0];
  const when = o.u === true ? 'older' : o.u;
  const words = Object.keys(UPDATE).filter((x) => UPDATE[x] <= core);
  if (o.u && o.u !== true && !words.includes(o.u)) return c.fail(`${cmd}: invalid argument ‘${when}’ for ‘--update’\nValid arguments are:\n${words.map((x) => `  - ‘${x}’`).join('\n')}\n${hint(cmd)}`);
  if (o.n && !mv && c.os.family === 'debian' && core >= 9.4) c.err('cp: warning: behavior of -n is non-portable and may change in future; use --update=none instead\n'); // 데비안과 우분투가 덧붙인 경고
  if (!rest.length) throw usage(c, 'missing file operand');
  if (rest.length === 1) throw usage(c, `missing destination file operand after '${rest[0]}'`);
  const target = rest.pop();
  const tw = c.walk(target, 'to');
  const into = tw.ino && c.fs.get(tw.ino).dir;
  if (rest.length > 1 && !into) return c.fail(`${cmd}: target '${target}' is not a directory`);
  if (tw.err === 'ENOTDIR') return c.fail(`${cmd}: failed to access '${target}': ${ERR.ENOTDIR}`, 1, tw);
  let code = 0;
  let fails = 0;
  const no = (text, at) => { fails++; code = c.fail(`${cmd}: ${text}`, 1, at); };
  /* 이미 있는 것(old)을 그대로 두고 넘어갈 것인가. 넘어간 것을 실패(1)로 알리는지는 버전마다 다르다. */
  const skip = (old, n, show) => {
    if (last === 'n' || when === 'none' || when === 'none-fail') {
      if (when === 'none-fail' || (last === 'n' && mv && core >= 9.2 && core < 9.5)) no(`not replacing '${show}'`);
      return true;
    }
    if (when === 'older' && !old.dir && n.mtime <= old.mtime) return true;
    if (last !== 'i' || c.ask(`${cmd}: overwrite '${show}'? `)) return false;
    if (c.mac) c.fail('not overwritten'); else if (core >= 9.2) code = 1;
    return true;
  };
  /* 폴더와 파일은 서로 덮어쓸 수 없다 */
  const clash = (old, n, p, show) => {
    if (!old || old.dir === n.dir) return false;
    no(c.mac && mv ? `cannot move '${p}' to '${show}': ${n.dir ? ERR.ENOTDIR : ERR.EISDIR}` : n.dir ? `cannot overwrite non-directory '${show}' with directory '${p}'` : `cannot overwrite directory '${show}' with non-directory${mv ? '' : ` '${p}'`}`);
    return true;
  };

  const deep = o.r || o.R || o.a;
  const sources = rest.flatMap((p) => { // 맥의 cp는 폴더 이름이 /로 끝나면 폴더가 아니라 그 안의 것을 복사한다
    const dir = c.mac && !mv && into && deep && p.endsWith('/') && c.fs.get(c.fs.walk(p, c.s.cwd, c.who).ino);
    if (!dir?.dir) return [p];
    c.t.inner = true;
    return c.fs.list(dir).map((k) => p + k.name);
  });
  for (const p of sources) {
    const w = c.walk(p, 'from');
    const dots = /(^|\/)\.{1,2}\/*$/.exec(p); // docs/. 처럼 끝나면 폴더가 아니라 그 안의 것을 도착할 폴더에 합친다
    const show = into ? `${target.replace(/\/+$/, '')}/${dots ? '.' : w.name || nameOf(p)}` : target;
    const stay = (why, at) => no(`cannot move '${p}' to '${show}': ${ERR[why]}`, at);
    if (w.err) { if (c.mac && mv) stay(w.err, w); else no(`cannot stat '${p}': ${ERR[w.err]}`, w); continue; }
    const n = c.fs.get(w.ino);
    if (mv && dots) { stay('EBUSY'); continue; }
    const dst = !into || dots ? tw : { dir: tw.ino, name: w.name, ino: c.fs.kid(c.fs.get(tw.ino), w.name) };
    const old = dst.ino && c.fs.get(dst.ino);

    if (n.dir && !deep && !mv) { no(`-r not specified; omitting directory '${p}'`); continue; }
    if (old === n && c.mac && mv) { if (dst.name === n.name) continue; } // 맥에서는 대소문자만 다른 이름으로 바꿀 수 있다
    else if (old && old.ino === n.ino) { no(`'${p}' and '${show}' are the same file`); continue; }
    if (n.dir && dst.dir && isInside(c.fs, dst.ino || dst.dir, n.ino)) {
      if (c.mac && !mv) throw new Sim('폴더를 자기 자신 안으로 복사하는 일은 이 실습의 맥에서 지원하지 않아요.');
      if (c.mac) stay('EINVAL'); else no(mv ? `cannot move '${p}' to a subdirectory of itself, '${show}'` : `cannot copy a directory, '${p}', into itself, '${show}'`);
      continue;
    }

    const missing = dst.dir === null ? 'ENOENT' : !old && !n.dir && /\/$/.test(show) ? 'ENOTDIR' : null;
    const from = c.path(n.ino);
    if (mv) {
      if (clash(old, n, p, show) || (old && old !== n && skip(old, n, show))) continue;
      const why = missing || (old && old !== n && old.dir && old.kids.size ? 'ENOTEMPTY' : stuck(c, n) || (old && stuck(c, old)) ? 'EPERM' : c.mayEdit(c.fs.get(n.up)) && c.mayEdit(c.fs.get(dst.dir)) ? null : 'EACCES');
      if (why) { stay(why, missing === 'ENOENT' && tw); continue; }
      if (old) c.fs.unlink(old.ino);
      c.fs.unlink(n.ino);
      c.fs.link(n.ino, dst.dir, dst.name);
      if (o.v) did(c, `renamed '${p}' -> '${show}'`);
    } else {
      if (missing) { no(`cannot create ${n.dir ? 'directory' : 'regular file'} '${show}': ${ERR[missing]}`, missing === 'ENOENT' && tw); continue; }
      const before = fails;
      const done = copyNode(c, o, n, dst, p, show, { no, skip, clash });
      if (!done || fails > before) continue;
    }
    c.act(mv ? 'move' : 'copy', { from, to: into && dots ? c.path(tw.ino) : c.path(c.fs.kid(c.fs.get(dst.dir), dst.name)), over: !!old && old !== n, dir: n.dir });
  }
  return code;
}

/* 파일 하나나 폴더 전체를 복사한다. 새로 만들거나 덮어쓴 것이 있으면 true */
function copyNode(c, o, n, dst, from, to, ways) {
  const { no, skip, clash } = ways;
  let old = dst.ino && c.fs.get(dst.ino);
  if (clash(old, n, from, to) || (old && !n.dir && skip(old, n, to))) return false;
  if (!n.dir && !c.may(n, 4)) { no(`cannot open '${from}' for reading: ${ERR.EACCES}`); return false; }
  const kind = n.dir ? 'directory' : 'regular file';
  const root = c.who.name === 'root';
  const keep = !(o.a || o.p) ? null : { mode: n.mode, mtime: n.mtime, ...(root ? { own: n.own, grp: n.grp } : c.who.groups.includes(n.grp) && !(c.mac && n.own !== c.who.name) && { grp: n.grp }) };
  let away = '';
  if (old && !n.dir && o.f && !can(old, c.who, 2)) { // -f: 열 수 없는 파일은 지우고 새로 만든다. 지우는 데에는 폴더의 권한이 필요하다
    if (stuck(c, old) || !c.mayEdit(c.fs.get(old.up))) { no(`cannot remove '${to}': ${stuck(c, old) ? ERR.EPERM : ERR.EACCES}`); return false; }
    c.fs.unlink(old.ino);
    old = undefined;
    away = `removed '${to}'`;
  }
  if (old ? !old.dir && !c.may(old, 2) : !c.mayEdit(c.fs.get(dst.dir))) { no(`cannot create ${kind} '${to}': ${ERR.EACCES}`); return false; }
  const ino = old ? old.ino : c.create(dst, { ...(n.dir ? { dir: true, kids: new Map() } : { text: '' }), mode: n.mode & ~c.umask });
  if (!n.dir) c.fs.set(ino, { text: n.text, size: n.size, mtime: Date.now() });
  if (o.v && !(old && n.dir)) did(c, `'${from}' -> '${to}'`);
  if (o.v && away) did(c, away);
  let done = !old || !n.dir;
  if (n.dir && !c.may(n, 4)) no(`cannot access '${from}': ${ERR.EACCES}`);
  else if (n.dir) {
    for (const k of c.fs.list(n)) {
      const at = { dir: ino, name: k.name, ino: c.fs.kid(c.fs.get(ino), k.name) };
      if (!c.may(n, 1)) no(`cannot stat '${from}/${k.name}': ${ERR.EACCES}`);
      else if (copyNode(c, o, k, at, `${from}/${k.name}`, `${to}/${k.name}`, ways)) done = true;
    }
  }
  if (keep && old && old.own !== c.who.name && !root) no(`preserving times for '${to}': ${ERR.EPERM}`); // 남의 파일이면 내용만 바뀐다
  else if (keep) c.fs.set(ino, keep);
  return done;
}

/* ── head와 tail ─────────────────────────────────────────── */

/* -5처럼 숫자만 적은 옵션을 key 옵션으로 바꾼다. -- 뒤에 있거나 다른 옵션에 넣은 값이면 그대로 둔다. */
const countArgs = (args, key, valued, skip = () => false) => {
  const end = args.indexOf('--');
  return args.flatMap((a, i) => (/^-\d+$/.test(a) && (end < 0 || i < end) && !valued.test(args[i - 1] || '') && !skip(i) ? [key, a.slice(1)] : [a]));
};

function part(c, args, pick) {
  const { name } = c.t;
  const { o, rest, all: given } = options(c, countArgs(args, '-n', /^-\w*[nc]$|^--(lines|bytes)$/, (i) => c.mac && args.slice(0, i).some((x) => x[0] !== '-')));
  const units = given.filter(([k]) => 'nc'.includes(k)); // 줄(-n)과 바이트(-c)는 뒤에 적은 것을 따른다
  if (c.mac && new Set(units.map(([k]) => k)).size > 1) return c.fail(name === 'head' ? "head: can't combine line and byte counts" : MAC_USAGE.tail);
  const [by, count] = units.at(-1) || ['n', '10'];
  c.t.bytes = by === 'c';
  const m = /^([-+]?)(\d+)(b|[kKMG](?:i?B)?)?$/.exec(count); // 1k는 1024, 1kB는 1000이다. 맥은 단위를 모르고, head에 -를 붙인 수도 받지 않는다
  if (!m || (c.mac && (m[3] || (name === 'head' && m[1] === '-')))) return c.fail(`${name}: invalid number of ${c.t.bytes ? 'bytes' : 'lines'}: ‘${count}’`);
  const unit = m[3] || '';
  const n = m[2] * (unit === 'b' ? 512 : (/^.B/.test(unit) ? 1000 : 1024) ** ' KMG'.indexOf(unit[0]?.toUpperCase() || ' '));
  const none = !n && !c.mac && m[1] !== (name === 'head' ? '-' : '+'); // 0줄을 보여 달라고 하면 내용을 읽지 않는다. tail은 열어 보지도 않는다
  if (o.f || o.F) watch(c);
  else if (none && name === 'tail') return 0;
  const keep = [];
  let base = 0;
  let first = true;
  const { got, bad } = read(c, rest, {
    say: (p, why, dir) => (none && dir ? '' : dir ? `${name}: error reading '${p}': ${why}` : `${name}: cannot open '${p}' for reading: ${why}`),
    open: (p) => {
      if (o.v || (rest.length > 1 && !o.q)) c.out(`${first ? '' : '\n'}==> ${p === '-' ? 'standard input' : p} <==\n`);
      first = false;
    },
    each: ({ text }) => {
      if (text === undefined) return;
      const all = chunks(text);
      if (c.t.bytes) {
        const bytes = toBytes(text);
        const [a, b] = pick(bytes.length, m[1], n);
        c.out(fromBytes(bytes.slice(a, b)));
        let end = 0;
        all.forEach((s, k) => { const start = end; end += toBytes(s).length; if (start < b && end > a) keep.push(base + k); });
      } else {
        const [a, b] = pick(all.length, m[1], n);
        c.out(all.slice(a, b).join(''));
        for (let k = a; k < Math.min(b, all.length); k++) keep.push(base + k);
      }
      base += all.length;
    },
  });
  if (c.r.ui.follow && got[0]?.path) Object.assign(c.r.ui.follow, { path: got[0].path, text: c.t.out });
  else delete c.r.ui.follow;
  if (got.length) noteLines(c, got, keep);
  return bad;
}

/* tail -f: 새 줄은 터미널이 쌓아 보여준다. 뒤에 이어진 grep은 새 줄도 거를 수 있게 함께 넘긴다.
 * 개수(-c)나 파일 이름만 내보내는 옵션처럼 끝이 있어야 결과가 정해지는 것은 이어 붙일 수 없다. */
function watch(c) {
  const ends = (w) => /^-/.test(w.raw) && splitOption('grep', w.raw, c.os).some((x) => ['c', 'q', 'l', 'L', 'm'].includes(x.opt?.key));
  const grep = (x) => x.words[0]?.raw === 'grep' && !x.redirs.length && !x.words.some(ends);
  if (!c.tty && !(c.fd[1] === 'pipe' && c.t.next.every(grep))) throw new Sim('`tail -f`는 화면으로 지켜보거나 `| grep`으로 줄을 거르는 것만 지원해요. `grep`의 `-c`, `-q`, `-l`, `-L`, `-m`은 함께 쓸 수 없어요.');
  c.r.ui.follow = { then: c.t.next.map((x) => x.words.map((w) => w.raw).join(' ')).join(' | ') };
}

/* ── grep ────────────────────────────────────────────────── */

const WORD = '[\\p{L}\\p{M}\\p{N}_]'; // 한글도 단어를 이루는 글자다
const POSIX = {
  digit: '0-9', alpha: '\\p{L}\\p{M}', alnum: '\\p{L}\\p{M}\\p{N}', upper: '\\p{Lu}', lower: '\\p{Ll}', space: '\\s', blank: ' \\t', xdigit: '\\da-fA-F',
  punct: '!-\\/:-@\\[-`\\{-~', cntrl: '\\x00-\\x1f\\x7f', print: ' -~\\u{a0}-\\u{10ffff}', graph: '!-~\\u{a1}-\\u{10ffff}',
};
const SLASHED = { w: WORD, W: WORD.replace('[', '[^'), s: '\\s', S: '\\S', '<': `(?<!${WORD})(?=${WORD})`, '>': `(?<=${WORD})(?!${WORD})`, b: `(?:(?<=${WORD})(?!${WORD})|(?<!${WORD})(?=${WORD}))`, B: `(?:(?<=${WORD})(?=${WORD})|(?<!${WORD})(?!${WORD}))` };

/* grep의 정규식을 JS의 표기로 바꾼다. 기본 정규식에서는 + ? | ( ) { } 앞에 \를 붙여야, 확장 정규식(ext)에서는 붙이지 않아야 특별한 뜻이 된다. */
function toJsRe(pat, ext, mac) {
  const bad = (why) => { throw new Usage(`grep: ${why}`); };
  const groups = [];
  let out = '';
  let from = null; // 바로 앞 조각이 시작된 자리. 되풀이(* 등)가 이 조각에 걸린다. 앞에 아무것도 없으면 null
  const add = (s) => { from = out.length; out += s; };
  for (let i = 0; i < pat.length; i++) {
    let ch = pat[i];
    if (ch === '[') {
      const m = /^\[(\^?)(\]?(?:\[:\w*:\]|[^\]])*)\]/.exec(pat.slice(i));
      if (!m) bad(!mac && i === pat.length - 1 ? 'Invalid regular expression' : 'Unmatched [, [^, [:, [., or [=');
      if (!mac && /^:.*:$/.test(m[2])) bad('character class syntax is [[:space:]], not [:space:]');
      add(`[${m[1]}${m[2].replace(/\[:(\w*):\]|[\\\][^]/g, (x, name) => (name === undefined ? '\\' + x : POSIX[name] || bad('Invalid character class name')))}]`);
      i += m[0].length - 1;
      continue;
    }
    const slash = ch === '\\';
    if (slash) {
      ch = pat[++i];
      if (ch === undefined) bad('Trailing backslash');
      if (SLASHED[ch] || /[1-9]/.test(ch)) { add(SLASHED[ch] || '\\' + ch); continue; }
    }
    if (!('+?|(){}'.includes(ch) ? slash !== ext : !slash && '.*^$'.includes(ch))) { add(escapeRe(ch)); continue; }
    if (ch === '.') add('.');
    else if (ch === '^') { if (ext || from === null) out += '^'; else add('\\^'); }
    else if (ch === '$') { if (ext || /^$|^\\[|)]/.test(pat.slice(i + 1))) add('$'); else add('\\$'); }
    else if (ch === '|') { out += '|'; from = null; }
    else if (ch === '(') { groups.push(out.length); out += '('; from = null; }
    else if (ch === ')') {
      if (groups.length) { from = groups.pop(); out += ')'; } else if (ext) add('\\)'); else bad('Unmatched ) or \\)');
    } else {
      const m = ch === '{' && /^\{(\d*)(,?)(\d*)(\\?)\}/.exec(pat.slice(i));
      const times = ch !== '{' ? ch : m && !!m[4] !== ext && m[1] + m[3] ? `{${m[1] || 0}${m[2]}${m[3]}}` : '';
      if (!times || ch === '}') { if (ext || ch === '}') { add('\\' + ch); continue; } bad('Unmatched \\{'); }
      if (m) i += m[0].length - 1;
      if (from !== null) out = `${out.slice(0, from)}(?:${out.slice(from)}${times})`;
      else if (!ext) add('\\' + ch); // 맨 앞의 *는 별표 글자 그대로다
    }
  }
  if (groups.length) bad('Unmatched ( or \\(');
  return out;
}
function grepRe(pats, o, mac) {
  let src = pats.map((pat) => (o.F ? escapeRe(pat) : toJsRe(pat, !!o.E, mac))).join('|');
  if (o.x) src = `^(?:${src})$`;
  if (o.w) src = `(?<!${WORD})(?:${src})(?!${WORD})`;
  try { return new RegExp(src, o.i ? 'giu' : 'gu'); } catch { throw new Usage('grep: Invalid regular expression'); }
}
/* 한 줄에서 맞는 곳을 모두 찾는다 → [{ at, text }]. 같은 자리에서 a와 ab가 모두 맞으면 grep은 긴 쪽을 고르지만 JS는 먼저 적은 쪽을 고른다. 그래서 더 길게도 맞는지 다시 찾아본다. */
function matches(re, line) {
  const out = [];
  const next = new RegExp(re);
  for (let m; (m = next.exec(line));) {
    let [text] = m;
    for (let longer = re.source.includes('|'); longer;) {
      const more = new RegExp(`(?:${re.source})(?<=^[^]{${[...line.slice(0, m.index) + text].length + 1},})`, re.flags.replace('g', 'y'));
      more.lastIndex = m.index;
      longer = more.exec(line);
      if (longer) [text] = longer;
    }
    if (text) out.push({ at: m.index, text });
    next.lastIndex = m.index + (text.length || 1);
  }
  return out;
}

/* ── 권한 ────────────────────────────────────────────────── */

/* 640 같은 숫자와 u+x, g-w, o=, g=u 같은 기호를 모두 읽는다. 잘못된 표기면 null. */
const SHIFT = { u: 6, g: 3, o: 0 };
function newMode(spec, n, umask) {
  if (/^0*[1-7][0-7]{3}$|(?:^|,)[ugoa]*[-+=][-+=rwxX]*[st]/.test(spec)) throw new Sim('특수 권한(4755 같은 네 자리 숫자의 첫 자리와 s, t)은 이 실습에서 지원하지 않아요.');
  if (/^[0-7]+$/.test(spec)) return parseInt(spec, 8) > 0o7777 ? null : parseInt(spec, 8);
  let mode = n.mode;
  for (const one of spec.split(',')) {
    const m = /^([ugoa]*)((?:[-+=](?:[rwxX]*|[ugo]))+)$/.exec(one);
    if (!m) return null;
    const mask = m[1] ? 0 : umask; // 대상을 안 적으면 기본 마스크(umask)만큼은 켜지 않는다
    for (const [, sign, perm] of m[2].matchAll(/([-+=])([ugo]|[rwxX]*)/g)) {
      const bits = perm in SHIFT ? (mode >> SHIFT[perm]) & 7 // g=u는 소유자의 권한을 그대로 따라 한다
        : (perm.includes('r') ? 4 : 0) | (perm.includes('w') ? 2 : 0) | (perm.includes('x') || (perm.includes('X') && (n.dir || mode & 0o111)) ? 1 : 0);
      for (const [k, shift] of Object.entries(SHIFT)) {
        if (m[1] && !m[1].includes('a') && !m[1].includes(k)) continue;
        const b = (bits << shift) & ~mask;
        if (sign === '+') mode |= b;
        else if (sign === '-') mode &= ~b;
        else mode = (mode & ~(7 << shift)) | b;
      }
    }
  }
  return mode;
}

/* chmod·chown처럼 대상마다 속성을 바꾸는 명령의 공통 부분 */
function eachTarget(c, o, paths, change) {
  let code = 0;
  const visit = (n, show) => {
    if (!change(n, show)) code = 1;
    if (!o.R || !n.dir) return;
    const now = c.fs.get(n.ino); // 방금 바꾼 권한 때문에 그 아래로 더 들어가지 못할 수도 있다
    if (!c.may(now, 4)) code = c.fail(`${c.t.name}: cannot read directory '${show}': ${ERR.EACCES}`);
    else for (const k of c.fs.list(now)) {
      if (c.may(now, 1)) visit(k, `${show}/${k.name}`);
      else code = c.fail(`${c.t.name}: cannot access '${show}/${k.name}': ${ERR.EACCES}`);
    }
  };
  for (const p of paths) {
    const w = c.walk(p, 'target');
    if (w.err) code = c.fail(`${c.t.name}: cannot access '${p}': ${ERR[w.err]}`, 1, w);
    else visit(c.fs.get(w.ino), p);
  }
  return code;
}

/* 계정과 그룹의 번호. 이름이 없는 번호를 소유자로 정한 파일은 그 번호가 곧 이름이다. */
const idOf = (host, name) => (/^\d+$/.test(name) ? Number(name) : name === 'root' ? 0 : (host.os === 'mac' ? 501 : 1000) + Object.keys(host.users).filter((u) => u !== 'root').indexOf(name));
const gidOf = (host, g) => {
  if (host.users[g] || /^\d+$/.test(g)) return idOf(host, g);
  return { sudo: 27, wheel: host.os === 'mac' ? 0 : 10, staff: 20, everyone: 12, localaccounts: 61, admin: 80 }[g] ?? 1100 + [...new Set(Object.values(host.users).flat())].indexOf(g);
};

const userOf = (host, x) => (host.users[x] ? x : /^\d+$/.test(x) ? Object.keys(host.users).find((u) => idOf(host, u) === +x) : undefined); // 이름이나 번호로 계정을 찾는다
const groupOf = (host, x) => { const all = Object.values(host.users).flat(); return all.includes(x) ? x : /^\d+$/.test(x) ? all.find((g) => gidOf(host, g) === +x) : undefined; };
/* id와 groups에 적은 계정을 하나씩. 여러 명을 적을 수 있다. */
const eachUser = (c, names, show) => (names.length ? names : [c.who.name]).reduce((code, x) => {
  const name = userOf(c.host, x);
  if (!name) return c.fail(`${c.t.name}: ‘${x}’: no such user`);
  if (!c.t.acts.length) c.act('who', { name, groups: c.host.users[name] });
  show(name, c.host.users[name], x);
  return code;
}, 0);

const BUILTIN = ['pwd', 'cd', 'echo', 'exit', 'history', 'help']; // 따로 있는 프로그램이 아니라 셸이 직접 하는 명령
const helpText = (name, os) => {
  const { ko, gist } = CMDS[name];
  const list = optionsOf(name, os).filter((x) => x.runs && !x.form);
  const w = Math.max(...list.map((x) => optionName(x).length));
  return [`${name} · ${ko}`, gist, ...list.map((x) => `  ${optionName(x).padEnd(w)}  ${x.note}`)].join('\n');
};

/* ── 명령어 ──────────────────────────────────────────────── */

const CMDS = {
  pwd: {
    ko: '현재 위치 확인', gist: '지금 작업 중인 폴더의 경로를 보여줘요.',
    run(args, c) {
      options(c, args, (k) => new Usage(`${c.r.bash}: pwd: -${k}: invalid option\npwd: usage: pwd [-LP]`));
      c.act('pwd', { path: c.path(c.s.cwd) });
      c.out(c.path(c.s.cwd) + '\n');
    },
  },

  cd: {
    ko: '이동', gist: '현재 위치를 다른 폴더로 옮겨요. 파일은 바뀌지 않아요.', label: () => '이동할 곳',
    run(args, c) {
      const no = (why, code, at) => c.fail(`${c.r.bash}: cd: ${why}`, code, at);
      const { rest } = options(c, args, (k) => new Usage(`${c.r.bash}: cd: -${k}: invalid option\ncd: usage: cd [-L|[-P [-e]] [-@]] [dir]`));
      if (rest.length > 1) return no('too many arguments');
      const home = Shell.home(c.host, c.who.name);
      let p = rest[0] ?? home;
      if (p === '-') {
        if (!c.s.old && !c.mac) return no('OLDPWD not set');
        p = c.s.old || c.path(c.s.cwd);
      }
      const w = c.walk(p || '.', 'go'); // cd ""는 제자리에 머문다
      if (w.err) return no(`${p}: ${ERR[w.err]}`, 1, w);
      const n = c.fs.get(w.ino);
      if (!n.dir) return no(`${p}: ${ERR.ENOTDIR}`);
      if (!c.may(n, 1)) return no(`${p}: ${ERR.EACCES}`);
      if (rest[0] === '-') c.out((c.mac ? tilde(p, home) : p) + '\n');
      c.act('cd', { from: c.path(c.s.cwd), to: c.path(w.ino) });
      Object.assign(c.s, { old: c.path(c.s.cwd), cwd: w.ino });
    },
  },

  ls: {
    ko: '목록 보기', gist: '폴더 안에 무엇이 있는지 보여줘요. 현재 위치는 그대로예요.', label: () => '볼 곳',
    run(args, c) {
      const { o, rest, all } = options(c, args);
      if (o.n) o.l = true;
      const shape = all.map(([k]) => (k === 'n' ? 'l' : k)).filter((k) => 'lmC1'.includes(k)); // 늘어놓는 모양은 뒤에 적은 것을 따른다. -l 뒤의 -1만 아무 일도 하지 않는다
      while (shape.length > 1 && shape.at(-1) === '1' && shape.includes('l')) shape.pop();
      if (shape.length) for (const k of 'lmC1') o[k] = k === shape.at(-1);
      const files = [];
      const dirs = [];
      let code = 0;
      for (const p of rest.length ? rest : ['.']) {
        const w = c.walk(p, 'look');
        if (w.err) { code = c.fail(`ls: cannot ${rest.length ? 'access' : 'open directory'} '${p}': ${ERR[w.err]}`, 2, w); continue; }
        const n = c.fs.get(w.ino);
        (n.dir && !o.d ? dirs : files).push({ n, show: p });
      }
      const sort = (list) => {
        list.sort((a, b) => (o.t && b.n.mtime - a.n.mtime) || (o.S && c.fs.size(b.n) - c.fs.size(a.n)) || (o.X && c.fs.order(tailOf(a), tailOf(b))) || c.fs.order(a.show, b.show));
        return o.r ? list.reverse() : list;
      };
      let first = true;
      const visit = ({ n, show }, inner) => {
        if (!c.may(n, 4)) { const bad = c.fail(`ls: cannot open directory '${show}': ${ERR.EACCES}`, inner === true ? 1 : 2); code = Math.max(code, bad); return; }
        let list = c.fs.list(n).filter((k) => o.a || o.A || k.name[0] !== '.').map((k) => ({ n: k, show: k.name }));
        if (o.a) list.push({ n, show: '.' }, { n: c.fs.get(n.up), show: '..' });
        if (list.length && !can(n, c.who, 1) && (o.l || o.s || o.S || o.t || (c.tty && !c.mac))) { // 폴더에 r만 있고 x가 없으면 이름은 알아도 크기나 권한은 알아낼 수 없다
          for (const x of list) { c.may(n, 1); c.fail(c.mac ? `ls: ${x.show}: ${ERR.EACCES}` : `ls: cannot access '${show}/${x.show}': ${ERR.EACCES}`); }
          code ||= 1;
          list = c.mac ? [] : list.map((x) => ({ ...x, lost: true }));
        }
        if (rest.length > 1 || (o.R && !(c.mac && first))) c.out(`${first ? '' : '\n'}${show}:\n`);
        first = false;
        printList(c, o, sort(list), true);
        c.act('list', { path: c.path(n.ino), names: list.map((x) => x.show).filter((x) => x !== '.' && x !== '..'), all: !!(o.a || o.A), long: !!o.l });
        if (o.R) list.filter((x) => x.n.dir && !x.lost && x.show !== '.' && x.show !== '..').forEach((x) => visit({ n: x.n, show: `${show}/${x.show}` }, true));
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
    run(args, c) {
      const { o, rest } = options(c, args);
      if (!rest.length) throw usage(c, 'missing operand');
      const mode = o.m && newMode(o.m, { mode: c.os.core < 9 ? 0o777 & ~c.umask : 0o777, dir: true }, c.umask); // 옛 버전은 적지 않은 칸에 기본 권한(umask)을 적용한다
      if (mode === null) return c.fail(`mkdir: invalid mode ‘${o.m}’`);
      let code = 0;
      for (const p of rest) {
        const no = (why, show = p, at) => { code = c.fail(`mkdir: cannot create directory ‘${show}’: ${ERR[why]}`, 1, at); };
        const make = (w, show, last) => {
          if (!c.mayEdit(c.fs.get(w.dir))) { no('EACCES', show); return false; }
          c.act('new', { path: c.path(c.create(w, { dir: true, kids: new Map(), ...(last && o.m && { mode }) })), dir: true });
          if (o.v) did(c, `mkdir: created directory '${show}'`);
          return true;
        };
        if (!o.p) {
          const w = c.walk(p, 'new');
          if (w.ino) no('EEXIST');
          else if (w.err !== 'ENOENT' || w.dir === null) no(w.err, p, w);
          else make(w, p, true);
          continue;
        }
        const parts = p.split('/').filter(Boolean);
        for (let i = 1; i <= parts.length; i++) {
          const show = (p[0] === '/' ? '/' : '') + parts.slice(0, i).join('/');
          const w = c.fs.walk(show, c.s.cwd, c.who);
          if (w.ino ? !c.fs.get(w.ino).dir : w.err !== 'ENOENT') { no(w.err || (i < parts.length ? 'ENOTDIR' : 'EEXIST'), show); break; }
          if (!w.ino && !make(w, show, i === parts.length)) break;
        }
        if (!code) c.walk(p, 'new');
      }
      return code;
    },
  },

  touch: {
    ko: '빈 파일 만들기', gist: '빈 파일을 만들어요. 이미 있으면 내용은 두고 수정 시각만 바꿔요.', label: () => '만들 파일',
    run(args, c) {
      const { o, rest } = options(c, args);
      if (!rest.length) throw usage(c, 'missing file operand');
      let code = 0;
      for (const p of rest) {
        const w = c.walk(p, 'new');
        const n = w.ino && c.fs.get(w.ino);
        if (!n && o.c && w.err === 'ENOENT') continue;
        const err = n ? (n.own === c.who.name || c.may(n, 2) ? null : 'EACCES') // 시각은 파일의 소유자라면 쓰기 권한이 없어도 바꿀 수 있다
          : w.err !== 'ENOENT' || w.dir === null || p.endsWith('/') ? w.err : c.mayEdit(c.fs.get(w.dir)) ? null : 'EACCES';
        if (err) { code = c.fail(`touch: ${!n && w.dir !== null && p.endsWith('/') ? 'setting times of' : 'cannot touch'} '${p}': ${ERR[err]}`, 1, w); continue; }
        if (n) c.fs.set(n.ino, { mtime: Date.now() });
        c.act(n ? 'touch' : 'new', { path: c.path(n ? n.ino : c.create(w, { text: '' })) });
      }
      return code;
    },
  },

  cp: {
    ko: '복사', gist: '원본은 그대로 두고 똑같은 것을 하나 더 만들어요.', label: (i, n) => (i === n - 1 ? '도착할 곳' : '원본'),
    run: (args, c) => transfer(c, args, false),
  },

  mv: {
    ko: '이동 · 이름 바꾸기', gist: '파일을 다른 곳으로 옮기거나 이름을 바꿔요. 원래 자리에는 남지 않아요.', label: (i, n) => (i === n - 1 ? '도착할 곳' : '원본'),
    run: (args, c) => transfer(c, args, true),
  },

  rm: {
    ko: '삭제', gist: '파일을 지워요. 휴지통을 거치지 않고 바로 사라져요.', label: () => '지울 대상',
    run(args, c) {
      const { o, rest, all } = options(c, args);
      const last = all.filter(([k]) => 'fi'.includes(k)).at(-1)?.[0]; // -f와 -i는 뒤에 적은 것을 따른다
      Object.assign(o, { f: last === 'f', i: last === 'i' });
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
        const guard = !o.f && c.typed && !n.dir && !can(n, c.who, 2) ? 'write-protected ' : '';
        if ((o.i || guard) && !c.ask(`rm: remove ${guard}${what} '${show}'? `)) return false;
        c.fs.unlink(n.ino);
        if (o.v) did(c, `removed ${n.dir ? 'directory ' : ''}'${show}'`);
        return true;
      };
      for (const p of rest) {
        if (/(^|\/)\.{1,2}\/*$/.test(p)) { code = c.fail(`rm: refusing to remove '.' or '..' directory: skipping '${p}'`); continue; }
        const w = c.walk(p, 'gone');
        if (w.err) { if (!(o.f && w.err === 'ENOENT')) code = c.fail(`rm: cannot remove '${p}': ${ERR[w.err]}`, 1, w); continue; }
        if (w.ino === ROOT) { code = c.fail("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe"); continue; }
        const n = c.fs.get(w.ino);
        if (n.dir && !(o.r || o.R) && (!o.d || n.kids.size)) { code = c.fail(`rm: cannot remove '${p}': ${o.d ? ERR.ENOTEMPTY : ERR.EISDIR}`); continue; }
        const path = c.path(n.ino);
        if (drop(n, p)) c.act('del', { path, dir: n.dir });
      }
      return code;
    },
  },

  rmdir: {
    ko: '빈 폴더 삭제', gist: '비어 있는 폴더만 지워요.', label: () => '지울 폴더',
    run(args, c) {
      const { o, rest } = options(c, args);
      if (!rest.length) throw usage(c, 'missing operand');
      let code = 0;
      const drop = (p, up) => {
        const w = c.walk(p, 'gone');
        const n = w.ino && c.fs.get(w.ino);
        const err = w.err || (/(^|\/)\.\/*$/.test(p) ? 'EINVAL' : !n.dir ? 'ENOTDIR' : n.kids.size ? 'ENOTEMPTY' : c.mayEdit(c.fs.get(n.up)) ? null : 'EACCES');
        if (o.v) did(c, `rmdir: removing directory, '${p}'`);
        if (err) { code = c.fail(`rmdir: failed to remove ${up ? 'directory ' : ''}'${p}': ${ERR[err]}`, 1, w); return; }
        c.act('del', { path: c.path(n.ino), dir: true });
        c.fs.unlink(n.ino);
        const above = p.replace(/\/*[^/]+\/*$/, '');
        if (o.p && above) drop(above, true); // -p: 비어 버린 위쪽 폴더도 차례로 지운다
      };
      rest.forEach((p) => drop(p));
      return code;
    },
  },

  cat: {
    ko: '파일 내용 보기', gist: '파일 내용을 처음부터 끝까지 한 번에 출력해요.', label: () => '읽을 파일',
    run(args, c) {
      const { o, rest } = options(c, args);
      const seen = { ends: o.E || o.A || o.e, tabs: o.T || o.A || o.t, rest: o.v || o.A || o.e || o.t };
      const sign = (b) => (b >= 128 ? 'M-' + sign(b - 128) : b < 32 ? '^' + String.fromCharCode(b + 64) : b === 127 ? '^?' : String.fromCharCode(b)); // 보이지 않는 글자와 한글의 바이트를 기호로
      let no = 0;
      let blank = false; // 바로 앞이 빈 줄이었는가
      let open = false;  // 앞 파일이 줄바꿈 없이 끝나서 줄이 이어지는가
      const show = ({ text = '' }) => c.out(chunks(text).map((s) => {
        const empty = s === '\n' && !open;
        const again = o.s && empty && blank;
        const number = !open && (o.b ? !empty : o.n);
        blank = empty;
        open = !s.endsWith('\n');
        if (again) return '';
        const body = plain(s).split('\t').map((x) => (seen.rest ? [...toBytes(x)].map(sign).join('') : x)).join(seen.tabs ? '^I' : '\t');
        return (number ? `${String(++no).padStart(6)}\t` : '') + body + (open ? '' : seen.ends ? '$\n' : '\n');
      }).join(''));
      const { got, bad } = read(c, rest, { each: show });
      if (got.length) noteLines(c, got);
      return bad;
    },
  },

  head: {
    ko: '앞부분 보기', gist: '파일의 앞부분만 출력해요. 따로 정하지 않으면 10줄이에요.', label: () => '읽을 파일',
    run: (args, c) => part(c, args, (len, sign, n) => [0, sign === '-' ? Math.max(0, len - n) : n]),
  },

  tail: {
    ko: '끝부분 보기', gist: '파일의 끝부분만 출력해요. 따로 정하지 않으면 10줄이에요.', label: () => '읽을 파일',
    run: (args, c) => part(c, args, (len, sign, n) => [Math.max(0, sign === '+' ? n - 1 : len - n), len]),
  },

  less: {
    ko: '화면 단위로 읽기', gist: '긴 파일을 한 화면씩 넘기며 읽어요. q를 누르면 나와요.', label: () => '읽을 파일',
    run(args, c) {
      const lacks = (a) => /^-./.test(a) && splitOption('less', a, c.os).find((x) => !x.opt)?.word; // 모르는 옵션은 알리기만 하고 파일은 그대로 보여준다
      args.filter(lacks).forEach((a) => c.err(`There is no ${lacks(a).replace(/^--/, '')} option ("less --help" for help)\n`));
      const { o, rest } = options(c, args.filter((a) => !lacks(a)));
      if (!rest.length && c.t.in === null) return c.fail('Missing filename ("less --help" for help)');
      const { got, bad } = read(c, rest, { say: (p, why, dir) => (dir ? `${p} is a directory` : `${p}: ${why}`) });
      if (!got.length) return bad;
      const text = got.map((f) => f.text).join('');
      noteLines(c, got);
      if (c.tty) c.r.ui.pager = { title: got[0].name === '-' ? '' : got[0].name, text: o.N ? chunks(text).map((s, i) => `${String(i + 1).padStart(7)} ${s}`).join('') : text, chop: !!o.S };
      else c.out(text);
      return bad;
    },
  },

  echo: {
    ko: '글자 출력', gist: '뒤에 적은 글자를 그대로 출력해요.', label: () => '출력할 글자',
    run(args, c) {
      const { dash, zsh } = c.r;
      let signs = dash || zsh; // \n 같은 표시를 뜻대로 바꿀 것인가. -e와 -E는 뒤에 적은 것을 따른다
      let end = '\n';
      let i = 0;
      while ((dash ? /^-n$/ : /^-[neE]+$/).test(args[i] || '')) for (const k of args[i++].slice(1)) k === 'n' ? (end = '') : (signs = k === 'e');
      let text = args.slice(i).join(' ');
      if (signs) {
        const cut = /^((?:\\[^c]|[^\\])*)\\c/s.exec(text); // \c부터는 줄바꿈까지 아무것도 출력하지 않는다
        if (cut) { [, text] = cut; end = ''; }
        text = fromBytes(toBytes(text.replace(dash ? /\\(0[0-7]{0,3}|[abfnrtv\\])/g : /\\(0[0-7]{0,3}|x[\da-f]{1,2}|[abeEfnrtv\\])/gi, (all, k) => {
          const one = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\' }[k];
          const byte = k[0] === 'x' ? parseInt(k.slice(1), 16) : parseInt(k, 8) & 255;
          return one ?? (Number.isNaN(byte) ? all : String.fromCharCode(byte < 128 ? byte : 0xdc00 + byte));
        })));
        if (c.tty && /[\b\f\r\v]/.test(text)) throw new Sim('\\r이나 \\b처럼 커서를 움직이는 글자는 이 실습의 화면에 보여 줄 수 없어요.');
      }
      c.out(text + end);
    },
  },

  find: {
    ko: '이름으로 찾기', gist: '시작 폴더부터 하위 폴더까지 뒤져서 조건에 맞는 파일과 폴더의 경로를 출력해요.', label: () => '찾기 시작할 곳',
    run(args, c) {
      const miss = (a) => { throw new Usage(`find: missing argument to \`${a}'`); };
      let i = 0;
      while (i < args.length && args[i][0] !== '-') i++;
      const lead = c.mac && args[0]?.length === 2 && splitOption('find', args[0], c.os)[0].opt;
      if (lead) throw notHere('find', args[0], lead);
      if (c.mac && !i) { // 맥은 시작할 곳을 꼭 적어야 한다. 적지 않으면 -name의 글자를 하나씩 옵션으로 읽는다
        const bad = [...(args[0] || '')].find((k) => !'-HLPEXdsxf'.includes(k));
        throw new Usage(`find: missing starting point${bad ? ` -- ${bad}` : ''}`);
      }
      const starts = i ? args.slice(0, i) : ['.'];
      const tests = [];
      let max = Infinity;
      let min = 0;
      const level = (a, v) => { if (!/^\d+$/.test(v)) throw new Usage(`find: Expected a positive decimal integer argument to ${a}, but got ‘${v}’`); return Number(v); };
      for (; i < args.length; i++) {
        const a = args[i];
        if (a[0] !== '-') {
          const glob = splitOption('find', args[i - 2] || '', c.os)[0].opt?.val ? `\nfind: possible unquoted pattern after predicate \`${args[i - 2]}'?` : '';
          throw new Usage(`find: paths must precede expression: \`${a}'${glob}`);
        }
        const key = a.slice(1);
        const [{ opt }] = splitOption('find', a, c.os);
        if (!opt) throw new Usage(`find: unknown predicate \`${a}'`);
        if (!opt.runs) throw notHere('find', a, opt);
        if (key === 'empty') { tests.push((n) => (n.dir ? !n.kids.size : !c.fs.size(n))); continue; }
        const v = args[++i] ?? miss(a);
        if (key === 'maxdepth') max = level(a, v);
        else if (key === 'mindepth') min = level(a, v);
        else if (key === 'mtime' || key === 'mmin') {
          const m = /^([+-]?)(\d+)$/.exec(v);
          if (!m) throw new Usage(`find: invalid argument \`${v}' to \`${a}'`);
          const unit = key === 'mtime' ? DAY : 60000;
          tests.push((n) => { const age = Math.floor((Date.now() - n.mtime) / unit); return m[1] === '+' ? age > +m[2] : m[1] === '-' ? age < +m[2] : age === +m[2]; });
        } else if (key === 'user' || key === 'group') {
          const known = key === 'user' ? Object.keys(c.host.users) : Object.values(c.host.users).flat();
          const number = key === 'user' ? idOf : gidOf;
          if (/^\d+$/.test(v) && !known.includes(v)) { tests.push((n) => number(c.host, n[key === 'user' ? 'own' : 'grp']) === +v); continue; } // 번호로 적어도 된다
          if (!known.includes(v)) throw new Usage(`find: invalid ${key} name or ${key === 'user' ? 'U' : 'G'}ID argument to ${a}: ‘${v}’`);
          tests.push((n) => n[key === 'user' ? 'own' : 'grp'] === v);
        } else if (key === 'newer') {
          const w = c.fs.walk(v, c.s.cwd, c.who);
          if (w.err) throw new Usage(`find: ‘${v}’: ${ERR[w.err]}`);
          const { mtime } = c.fs.get(w.ino);
          tests.push((n) => n.mtime > mtime);
        } else if (key === 'path') {
          const re = globText(v);
          tests.push((n, name, show) => re.test(show));
        } else if (key === 'type') {
          const kinds = v.split(',');
          const odd = kinds.find((k) => !/^[fdlbcps]$/.test(k));
          if (odd !== undefined && /^[fdlbcps]{2,}$/.test(odd)) throw new Usage("find: Must separate multiple arguments to -type using: ','");
          if (odd !== undefined) throw new Usage(`find: Unknown argument to -type: ${odd}`);
          tests.push((n) => kinds.includes(n.dir ? 'd' : n.hole ? 'c' : 'f')); // 링크와 장치 같은 다른 종류는 이 실습에 없다
        } else if (key === 'size') {
          const m = /^([+-]?)(\d+)([bcwkMG]?)$/.exec(v);
          if (!m) throw new Usage(/^[+-]?\d+/.test(v) ? `find: invalid -size type \`${v.at(-1)}'` : `find: Invalid argument \`${v}' to -size`);
          const unit = { c: 1, w: 2, k: 1024, M: 1024 ** 2, G: 1024 ** 3 }[m[3]] || 512; // 단위를 적지 않으면 512바이트를 한 칸으로 센다
          tests.push((n) => { const s = Math.ceil(c.fs.size(n) / unit); return m[1] === '+' ? s > +m[2] : m[1] === '-' ? s < +m[2] : s === +m[2]; });
        } else {
          const re = globText(v, key === 'iname' ? 'i' : '');
          tests.push((n, name) => re.test(name));
        }
      }
      let code = 0;
      const hits = [];
      const seen = [];
      const deeper = args.some((a) => /^-(empty|m(time|min)|user|group|newer|size)$/.test(a)); // 이름과 종류 말고도 알아야 하는 조건
      const visit = (n, show, name, depth, up) => {
        seen.push(c.path(n.ino));
        const shut = up && !can(up, c.who, 1); // 폴더에 x가 없으면 그 안의 것은 이름과 종류만 안다
        const no = () => { if (shut) c.may(up, 1); code = c.fail(`find: ‘${show}’: ${ERR.EACCES}`); };
        if (shut && deeper) { no(); return; }
        if (depth >= min && tests.every((t) => t(n, name, show))) { hits.push(c.path(n.ino)); c.out(show + '\n'); }
        if (!n.dir || depth >= max) return;
        if (shut || !c.may(n, 4)) { no(); return; }
        c.fs.list(n).forEach((k) => visit(k, (show.endsWith('/') ? show : show + '/') + k.name, k.name, depth + 1, n));
      };
      for (const p of starts) {
        const w = c.walk(p, 'look');
        if (w.err) code = c.fail(`find: ‘${p}’: ${ERR[w.err]}`, 1, w);
        else visit(c.fs.get(w.ino), p, p.split('/').filter(Boolean).at(-1) || '/', 0);
      }
      c.act('find', { hits, seen, name: args[args.findIndex((a) => /^-i?name$/.test(a)) + 1] });
      return code;
    },
  },

  grep: {
    ko: '내용에서 찾기', gist: '파일 안에서 찾는 글자가 들어 있는 줄만 출력해요.', label: (i) => (i ? '찾아볼 파일' : '찾을 글자'),
    run(args, c) {
      const { o, rest, all: given } = options(c, countArgs(args, '-C', /^-\w*[eABCm]$|^--[a-z-]+$/)); // -2는 -C 2와 같다
      const kinds = given.map(([k]) => k).filter((k) => 'EF'.includes(k));
      if (new Set(kinds).size > 1) { // 맥의 grep은 뒤에 적은 것을 따른다
        if (!c.mac) return c.fail('grep: conflicting matchers specified', 2);
        o[kinds.at(-1) === 'E' ? 'F' : 'E'] = false;
      }
      if (o.e === undefined && !rest.length) throw new Usage(hint('grep'));
      const pats = o.e === undefined ? [rest[0]] : given.filter(([k]) => k === 'e').map(([, v]) => v);
      const paths = o.e === undefined ? rest.slice(1) : rest;
      c.t.word = pats.join('` 또는 `');
      const wrong = ['A', 'B', 'C'].map((k) => o[k]).find((v) => v !== undefined && !/^\d+$/.test(v));
      if (wrong !== undefined) return c.fail(`grep: ${wrong}: invalid context length argument`, 2);
      if (o.m !== undefined && !/^\d+$/.test(o.m)) return c.fail('grep: invalid max count', 2);
      const above = Number(o.B ?? o.C ?? 0);
      const below = Number(o.A ?? o.C ?? 0);
      const deep = o.r || o.R;
      const re = grepRe(pats, o, c.mac);
      let bad = 0;
      const files = [];
      const named = given.filter(([k]) => 'hH'.includes(k)).at(-1)?.[0]; // -h와 -H는 뒤에 적은 것을 따른다
      const single = paths.length === 1 && c.fs.get(c.fs.walk(paths[0], c.s.cwd, c.who).ino)?.dir === false; // 리눅스는 -r에 파일 하나만 적으면 이름을 붙이지 않는다
      const withName = named ? named === 'H' : deep ? c.mac || !single : paths.length > 1;
      const tint = (code, s) => (c.tty && !c.mac && !c.os.plain ? paint(code, s) : s); // 맥과 데비안은 찾은 글자를 칠하지 않는다
      const how = ['q', 'l', 'L', 'c', 'o', 'v'].find((k) => o[k]);
      const keep = []; // 남은 줄. -A, -B, -C로 함께 보여준 줄도 들어간다
      let base = 0;
      let found = 0;
      let shown = false;
      /* 파일 하나를 살펴본다. 더 볼 필요가 없으면 true */
      const look = (f) => {
        if (f.text === undefined) return false;
        files.push(f);
        const name = f.name === '-' ? '(standard input)' : f.name;
        const all = chunks(f.text);
        const hit = all.flatMap((s, i) => (plain(s).search(re) >= 0) !== !!o.v ? [i] : []).slice(0, o.m);
        found += hit.length;
        const near = how && how !== 'v' ? hit : all.flatMap((_, i) => (hit.some((h) => i >= h - above && i <= h + below) ? [i] : []));
        near.forEach((i) => keep.push(base + i));
        base += all.length;
        if (how === 'q') return found > 0;
        if (how === 'l' || how === 'L') { if (!hit.length === (how === 'L')) c.out(tint(35, name) + '\n'); return false; }
        const head = (sep, i) => (withName ? tint(35, name) + tint(36, sep) : '') + (o.n && i !== undefined ? tint(32, i + 1) + tint(36, sep) : '');
        if (how === 'c') { c.out(`${head(':')}${hit.length}\n`); return false; }
        near.forEach((i, k) => {
          const line = plain(all[i]);
          const on = hit.includes(i);
          if (how === 'o') { if (!o.v) for (const m of matches(re, line)) c.out(head(':', i) + tint('1;31', m.text) + '\n'); return; }
          if ((above || below) && shown && near[k - 1] !== i - 1) c.out(tint(36, '--') + '\n'); // 떨어진 묶음 사이
          shown = true;
          let done = 0;
          const paints = o.v || !on || tint(0, '') === '' ? [] : matches(re, line);
          c.out(head(on ? ':' : '-', i) + paints.map((m) => { const s = line.slice(done, m.at) + tint('1;31', m.text); done = m.at + m.text.length; return s; }).join('') + line.slice(done) + '\n');
        });
        return false;
      };
      if (deep) {
        let done = false;
        const visit = (n, show) => {
          if (done) return;
          if (!c.may(n, 4)) { bad = c.fail(`grep: ${show}: ${ERR.EACCES}`); return; }
          if (!n.dir) done = look({ name: show, text: n.text, path: c.path(n.ino) });
          else for (const k of c.fs.list(n)) {
            const at = (show && !show.endsWith('/') ? show + '/' : show) + k.name;
            if (c.may(n, 1)) visit(k, at); else bad = c.fail(`grep: ${at}: ${ERR.EACCES}`);
          }
        };
        for (const p of paths.length ? paths : ['.']) {
          if (done) break;
          const w = c.walk(p, 'look');
          if (w.err) bad = c.fail(`grep: ${p}: ${ERR[w.err]}`, 1, w); else visit(c.fs.get(w.ino), paths.length ? p : '');
        }
      } else ({ bad } = read(c, paths, { each: look }));
      if (files.length) c.act('lines', { paths: files.map((f) => f.path), named: withName ? files.map((f) => f.name) : [], lines: files.flatMap((f) => chunks(f.text).map(plain)), keep, re, how, not: !!o.v, near: above + below, any: o.i || o.v ? null : grepRe(pats, { ...o, i: true }, c.mac) });
      return bad && !(how === 'q' && found) ? 2 : found ? 0 : 1;
    },
  },

  wc: {
    ko: '줄·단어·크기 세기', gist: '줄 수, 단어 수, 바이트 수를 세어 줘요.', label: () => '셀 파일',
    run(args, c) {
      const { o, rest } = options(c, args);
      const kinds = Object.keys(o).length ? ['l', 'w', 'm', 'c', 'L'].filter((k) => o[k]) : ['l', 'w', 'c'];
      c.t.kinds = kinds;
      /* 숫자 칸의 폭은 읽기 전에 파일 크기를 더해서 정한다. 크기를 미리 알 수 없는 것(폴더나 앞 명령의 출력)이 있으면 7칸이다. */
      const nodes = (rest.length ? rest : ['-']).map((p) => (p === '-' ? (c.t.from ? c.fs.at(c.t.from) : { dir: true }) : c.fs.get(c.fs.walk(p, c.s.cwd, c.who).ino))).filter(Boolean);
      const bytes = nodes.reduce((sum, n) => sum + (n.dir ? 0 : c.fs.size(n)), 0);
      const width = c.mac ? 8 : kinds.length === 1 && rest.length < 2 ? 1 : Math.max(String(bytes).length, nodes.some((n) => n.dir) ? 7 : 1);
      const total = kinds.map(() => 0);
      const row = (name, n) => c.out(n.map((x) => String(x).padStart(width)).join(c.mac ? '' : ' ') + (rest.length ? ' ' + name : '') + '\n');
      const count = ({ name, text = '', size, dir }) => {
        if (dir === false || (dir && c.mac)) return; // 열지 못한 파일. 리눅스는 폴더라면 오류를 낸 뒤 0으로도 센다
        const all = { l: (text.match(/\n/g) || []).length, w: (text.match(/\S+/g) || []).length, m: [...text].length, c: size ?? toBytes(text).length, L: Math.max(0, ...chunks(text).map((s) => (c.mac && !o.m ? toBytes(plain(s)).length : across(plain(s))))) }; // 맥은 가장 긴 줄도 바이트로 센다
        c.t.open ||= /[^\n]$/.test(text); // 줄바꿈 없이 끝난 줄이 있는가
        kinds.forEach((k, i) => { total[i] = k === 'L' ? Math.max(total[i], all[k]) : total[i] + all[k]; });
        row(name, kinds.map((k) => all[k]));
      };
      const { got, bad } = read(c, rest, { each: count });
      if (rest.length > 1) row('total', total);
      if (got.length) noteLines(c, got);
      return bad;
    },
  },

  sort: {
    ko: '줄 정렬', gist: '줄을 순서대로 늘어놓아요. 원본 파일은 바뀌지 않아요.', label: () => '정렬할 파일',
    run(args, c) {
      const { o, rest, all } = options(c, args);
      if (o.t !== undefined && [...o.t].length !== 1) return c.fail(`sort: ${o.t ? `multi-character tab ‘${o.t}’` : 'empty tab'}`, 2);
      const keys = all.filter(([k]) => k === 'k').map(([, v]) => {
        const m = /^(\d+)([a-zA-Z]*)(?:,(\d+)([a-zA-Z]*))?$/.exec(v);
        if (!m && /^\d/.test(v)) throw new Sim('sort의 -k에는 2, 2,3, 2n처럼 칸 번호만 적어 주세요. 칸 안의 글자 위치는 지원하지 않아요.');
        if (!m) return c.fail(`sort: invalid number at field start: invalid count at start of ‘${v}’`, 2);
        if (!+m[1]) return c.fail(`sort: field number is zero: invalid field specification ‘${v}’`, 2);
        const flags = m[2] + (m[4] || '');
        if (/[^nhrf]/.test(flags)) throw new Sim('sort의 -k 뒤에는 n, h, r, f만 붙일 수 있어요.');
        return { from: m[1] - 1, to: m[3] ? +m[3] : undefined, by: flags ? Object.fromEntries([...flags].map((k) => [k, true])) : o };
      });
      if (keys.includes(2)) return 2;
      if ((o.n && o.h) || keys.some(({ by }) => by.n && by.h)) return c.fail("sort: options '-hn' are incompatible", 2);
      const { got, bad } = read(c, rest, { say: (p, why, dir) => `sort: ${dir ? 'read failed' : 'cannot read'}: ${p}: ${why}` });
      if (bad) return 2;
      const num = (s) => { const m = /^\s*(-?\d*\.?\d*)([KMGTPE]?)/i.exec(s); return { n: Number(m[1]) || 0, unit: (Number(m[1]) ? Math.sign(m[1]) : 0) * ' KMGTPE'.indexOf(m[2].toUpperCase() || ' ') }; };
      const byNumber = (a, b, h) => (h && num(a).unit - num(b).unit) || num(a).n - num(b).n; // -h는 숫자보다 단위를 먼저 견준다. 1000M은 1G보다 앞이다
      const cut = (s, { from, to }) => (o.t ? s.split(o.t).slice(from, to).join(o.t) : (s.match(/\s*\S+/g) || []).slice(from, to).join('').trim()); // 칸을 나누는 글자를 정하지 않으면 빈칸에서 나눈다
      const compare = (a, b, by) => (by.r ? -1 : 1) * (by.n || by.h ? byNumber(a, b, by.h) : by.f ? c.fs.order(a.toUpperCase(), b.toUpperCase()) : c.fs.order(a, b));
      const byKeys = (a, b) => (keys.length ? keys.reduce((d, k) => d || compare(cut(a, k), cut(b, k), k.by), 0) : compare(a, b, o));
      let list = got.flatMap((f) => chunks(f.text).map(plain));
      list.sort((a, b) => byKeys(a, b) || (o.u ? 0 : (o.r ? -1 : 1) * c.fs.order(a, b)));
      if (o.u) list = list.filter((s, i) => i === 0 || (s !== list[i - 1] && byKeys(s, list[i - 1]) !== 0));
      c.out(list.map((s) => s + '\n').join(''));
      noteLines(c, got);
    },
  },

  chmod: {
    ko: '권한 바꾸기', gist: '누가 읽고(r), 쓰고(w), 실행(x)할 수 있는지 정해요.', label: (i) => (i ? '대상' : '새 권한'),
    run(args, c) {
      const at = args.findIndex((a) => /^-[rwxX]+$/.test(a)); // chmod -x 처럼 -로 시작하는 권한 표기
      const sym = at >= 0 && args.splice(at, 1)[0];
      const { o, rest } = options(c, args);
      if (sym) rest.unshift(sym);
      if (!rest.length) throw usage(c, 'missing operand');
      const [spec, ...paths] = rest;
      if (!paths.length) throw usage(c, `missing operand after ‘${spec}’`);
      if (newMode(spec, { mode: 0 }) === null) throw usage(c, `invalid mode: ‘${spec}’`);
      return eachTarget(c, o, paths, (n, show) => {
        const mode = newMode(spec, n, c.umask);
        const both = (m) => `${m.toString(8).padStart(4, '0')} (${modeText({ ...n, mode: m }).slice(1)})`;
        if (!['root', n.own].includes(c.who.name)) {
          c.act('notowner', { path: c.path(n.ino), own: n.own, who: c.who });
          c.fail(`chmod: changing permissions of '${show}': ${ERR.EPERM}`);
          if (o.v && !c.mac) did(c, `failed to change mode of '${show}' from ${both(n.mode)} to ${both(mode)}`);
          return false;
        }
        const same = mode === n.mode;
        if ((o.v || o.c) && !(same && (o.c || c.mac))) did(c, c.mac ? show : `mode of '${show}' ${same ? `retained as ${both(mode)}` : `changed from ${both(n.mode)} to ${both(mode)}`}`);
        c.act('mode', { path: c.path(n.ino), dir: n.dir, own: n.own, grp: n.grp, a: n.mode, b: mode });
        c.fs.set(n.ino, { mode });
        return true;
      });
    },
  },

  chown: {
    ko: '소유자 바꾸기', gist: '파일의 소유자와 그룹을 바꿔요. 소유자를 바꾸려면 관리자 권한이 필요해요.', label: (i) => (i ? '대상' : '새 소유자:그룹'),
    run(args, c) {
      const { o, rest } = options(c, args);
      if (!rest.length) throw usage(c, 'missing operand');
      const [spec, ...paths] = rest;
      if (!paths.length) throw usage(c, `missing operand after ‘${spec}’`);
      const [user, group] = spec.split(':');
      const number = /^\d+$/; // 번호로도 적을 수 있다. 그 번호를 쓰는 계정이 없어도 된다
      const own = user && (userOf(c.host, user) ?? (number.test(user) ? user : ''));
      if (user && !own) return c.fail(`chown: invalid user: ‘${spec}’`);
      if (user && group === '' && !c.host.users[own]) return c.fail(`chown: invalid spec: ‘${spec}’`);
      const grp = group ? groupOf(c.host, group) ?? (number.test(group) ? group : '') : user && group === '' ? c.host.users[own][0] : undefined; // 'user:'처럼 그룹을 비우면 그 계정의 기본 그룹
      if (grp === '') return c.fail(`chown: invalid group: ‘${spec}’`);
      return eachTarget(c, o, paths, (n, show) => {
        const next = { own: own || n.own, grp: grp ?? n.grp };
        const ok = c.who.name === 'root' || (!own && grp === undefined) || (next.own === n.own && n.own === c.who.name && c.who.groups.includes(next.grp));
        const was = grp === undefined ? n.own : `${n.own}:${n.grp}`;
        const move = `from ${was} to ${user}${grp === undefined ? '' : `:${group || grp}`}`;
        if (!ok) {
          c.act('notowner', { path: c.path(n.ino), own: n.own, who: c.who, root: true, mine: next.own === n.own && n.own === c.who.name });
          c.fail(`chown: changing ownership of '${show}': ${ERR.EPERM}`);
          if (o.v && !c.mac) did(c, `failed to change ownership of '${show}' ${move}`);
          return false;
        }
        const same = next.own === n.own && next.grp === n.grp;
        if ((o.v || o.c) && !(same && (o.c || c.mac))) did(c, c.mac ? show : same ? `ownership of '${show}' retained${own || grp !== undefined ? ` as ${was}` : ''}` : `changed ownership of '${show}' ${move}`);
        c.act('own', { path: c.path(n.ino), dir: n.dir, mode: n.mode, a: { own: n.own, grp: n.grp }, b: next });
        c.fs.set(n.ino, next);
        return true;
      });
    },
  },

  sudo: {
    ko: '관리자 권한으로 실행', gist: '뒤에 적은 명령 하나를 관리자(root) 권한으로 실행해요.', label: () => '실행할 명령',
    run(words, c) {
      const at = words.findIndex((a, i) => a[0] !== '-' && !/^(-u|--user)$/.test(words[i - 1])); // 실행할 명령이 시작되는 곳
      const { o } = options(c, at < 0 ? words : words.slice(0, at));
      if (at < 0) throw new Usage('usage: sudo [-u user] [command [arg ...]]');
      const args = words.slice(at);
      const as = o.u || 'root';
      if (c.who.name !== 'root' && !c.who.groups.some((g) => ['sudo', 'wheel', 'admin'].includes(g))) { c.act('nosudo', { who: c.who }); return c.fail(`${c.who.name} is not in the sudoers file.`); }
      if (['cd', 'history', 'exit', 'help'].includes(args[0]) || (!CMDS[args[0]] && !isReal(args[0], c.os) && !args[0].includes('/'))) return c.fail(`sudo: ${args[0]}: command not found`);
      if (!c.host.users[as]) return c.fail(`sudo: unknown user ${as}`);
      const me = c.who;
      c.t.sudo = as;
      c.who = Shell.who(c.w, as);
      const code = c.exec(args);
      c.who = me;
      return code;
    },
  },

  whoami: {
    ko: '내 계정 확인', gist: '지금 어떤 계정으로 일하고 있는지 보여줘요.',
    run(args, c) {
      noMore(c, options(c, args).rest);
      c.act('who', { name: c.who.name, groups: c.who.groups });
      c.out(c.who.name + '\n');
    },
  },

  id: {
    ko: '계정과 그룹 확인', gist: '내 계정 번호와 속한 그룹을 모두 보여줘요.', label: () => '확인할 계정',
    run(args, c) {
      const { o, rest } = options(c, args);
      if (c.mac || c.os.core < 8.31) noMore(c, rest.slice(1)); // 옛 버전과 맥은 한 명만 받는다
      const only = ['u', 'g', 'G'].filter((k) => o[k]);
      if (only.length > 1) return c.fail('id: cannot print "only" of more than one choice');
      if (o.n && !only.length) return c.fail('id: cannot print only names or real IDs in default format');
      return eachUser(c, rest, (name, groups) => {
        if (only.length) return c.out((o.u ? [o.n ? name : idOf(c.host, name)] : (o.g ? groups.slice(0, 1) : groups).map((g) => (o.n ? g : gidOf(c.host, g)))).join(' ') + '\n');
        const all = groups.map((g) => `${gidOf(c.host, g)}(${g})`);
        c.out(`uid=${idOf(c.host, name)}(${name}) gid=${all[0]} groups=${all.join(',')}${c.os.selinux && !rest.length ? ' context=unconfined_u:unconfined_r:unconfined_t:s0-s0:c0.c1023' : ''}\n`);
      });
    },
  },

  groups: {
    ko: '내 그룹 확인', gist: '내가 속한 그룹을 보여줘요.', label: () => '확인할 계정',
    run(args, c) {
      const { rest } = options(c, args);
      if (c.mac) noMore(c, rest.slice(1));
      return eachUser(c, rest, (name, groups, typed) => c.out((rest.length && !c.mac ? `${typed} : ` : '') + groups.join(' ') + '\n'));
    },
  },

  hostname: {
    ko: '서버 이름 확인', gist: '지금 명령이 실행되는 컴퓨터의 이름을 보여줘요.',
    run(args, c) {
      if (options(c, args).rest.length) throw new Sim('서버 이름을 바꾸는 일은 이 실습에서 지원하지 않아요.');
      c.act('host', { name: c.host.name });
      c.out(c.host.name + (c.mac ? '.local' : '') + '\n');
    },
  },

  uname: {
    ko: '운영체제 확인', gist: '지금 쓰는 컴퓨터의 운영체제 이름을 보여줘요. `Linux`면 리눅스, `Darwin`이면 맥이에요.',
    run(args, c) {
      const { o, rest } = options(c, args);
      noMore(c, rest);
      const n = c.host.name;
      const [r, v] = c.os.kernel;
      const cpu = c.os.once ? 'unknown' : 'x86_64'; // -p와 -i를 모르는 리눅스도 있다. 그러면 -a에서는 빠진다
      const os = c.mac ? { s: 'Darwin', n: n + '.local', r, v, m: 'arm64' } : { s: 'Linux', n, r, v, m: 'x86_64', p: cpu, i: cpu, o: 'GNU/Linux' };
      const asked = Object.keys(os).filter((k) => (Object.keys(o).length ? o[k] || (o.a && os[k] !== 'unknown') : k === 's'));
      if (c.mac) asked.push(...['p', 'o'].filter((k) => o[k])); // 맥의 -a에는 이 둘이 들어 있지 않다
      c.act('os', { name: os.s });
      c.out(asked.map((k) => os[k] || { p: 'arm', o: 'Darwin' }[k]).join(' ') + '\n');
    },
  },

  df: {
    ko: '디스크 남은 공간', gist: '디스크마다 전체, 사용량, 남은 공간을 보여줘요.',
    run(args, c) {
      const { o, rest } = options(c, args);
      if (c.mac) throw new Sim('맥의 df는 표의 모양이 달라요. 이 실습에서는 리눅스 서버의 df만 지원해요.');
      const disks = c.host.disks || [{ dev: '/dev/sda2', size: 50 * 1024 ** 3, base: 12 * 1024 ** 3, at: '/' }];
      const holds = (d, path) => d.at === '/' || path === d.at || path.startsWith(d.at + '/');
      let code = 0;
      const asked = !rest.length ? disks : rest.flatMap((p) => { // 경로를 적으면 그것이 들어 있는 디스크만
        const w = c.walk(p, 'look');
        if (w.err) { code = c.fail(`df: ${p}: ${ERR[w.err]}`, 1, w); return []; }
        return disks.filter((d) => holds(d, c.path(w.ino))).sort((a, b) => b.at.length - a.at.length).slice(0, 1);
      });
      if (!asked.length) return code;
      const rows = asked.map((d) => {
        const used = d.base + (d.at === '/' ? 0 : c.fs.usage(c.fs.at(d.at)));
        return { ...d, used, pct: Math.ceil((used * 100) / d.size) };
      });
      const f = (n) => (o.h ? human(n) : String(Math.ceil(n / 1024)));
      const table = [['Filesystem', o.h ? 'Size' : '1K-blocks', 'Used', o.h ? 'Avail' : 'Available', 'Use%', 'Mounted on'],
        ...rows.map((d) => [d.dev, f(d.size), f(d.used), f(d.size - d.used), d.pct + '%', d.at])];
      const w = [14, 5, 5, 5, 4].map((min, i) => Math.max(min, ...table.map((r) => r[i].length)));
      table.forEach((r) => c.out([r[0].padEnd(w[0]), ...[1, 2, 3, 4].map((i) => r[i].padStart(w[i])), r[5]].join(' ') + '\n'));
      c.act('df', { rows });
      return code;
    },
  },

  du: {
    ko: '폴더가 차지하는 크기', gist: '폴더 안의 파일을 모두 더해 얼마나 차지하는지 보여줘요.', label: () => '크기를 잴 곳',
    run(args, c) {
      const { o, rest } = options(c, args);
      if (o.s && o.a) throw usage(c, 'cannot both summarize and show all entries');
      if (o.d !== undefined) {
        if (!/^[-+]?\d+$/.test(o.d) || (o.d < 0 && (c.mac || c.os.core < 9))) throw usage(c, `invalid maximum depth ‘${o.d}’`); // 새 버전은 음수를 적으면 끝까지 보여준다
        if (o.s && (c.mac || +o.d)) throw usage(c, `warning: summarizing conflicts with --max-depth=${+o.d}`);
        if (o.s) c.fail('du: warning: summarizing is the same as using --max-depth=0');
      }
      const size = (n) => (c.mac ? (o.h ? human(n, true).padStart(4) : n / 512) : o.h ? human(n) : n / 1024);
      const max = o.s ? 0 : o.d < 0 ? Infinity : Number(o.d ?? Infinity);
      const rows = [];
      const seen = new Set(); // 리눅스는 이미 잰 것을 다시 세지 않는다
      let code = 0;
      const visit = (n, show, depth) => {
        if (!c.mac && seen.has(n.ino)) return 0;
        seen.add(n.ino);
        let sum = n.dir ? c.fs.dirUsage : c.fs.usage(n);
        if (n.dir && !c.may(n, 4)) code = c.fail(`du: cannot read directory '${show}': ${ERR.EACCES}`);
        else if (n.dir) for (const k of c.fs.list(n)) {
          const at = (show.endsWith('/') ? show : show + '/') + k.name;
          if (c.may(n, 1)) sum += visit(k, at, depth + 1); else code = c.fail(`du: cannot access '${at}': ${ERR.EACCES}`);
        }
        if (depth === 0 || ((n.dir || o.a) && depth <= max)) {
          rows.push({ path: show, at: c.path(n.ino), size: sum });
          c.out(`${size(sum)}\t${show}\n`);
        }
        return sum;
      };
      let total = 0;
      for (const p of rest.length ? rest : ['.']) {
        const w = c.walk(p, 'look');
        if (w.err) code = c.fail(`du: cannot access '${p}': ${ERR[w.err]}`, 1, w);
        else total += visit(c.fs.get(w.ino), p, 0);
      }
      if (o.c) c.out(`${size(total)}\ttotal\n`);
      if (rows.length) c.act('du', { rows });
      return code;
    },
  },

  ssh: {
    ko: '다른 서버에 접속', gist: '네트워크로 다른 컴퓨터에 접속해요. 그 뒤의 명령은 모두 그 컴퓨터에서 실행돼요.', label: () => '접속할 서버',
    run(args, c) {
      const { o, rest } = options(c, args);
      if (!rest.length) return c.fail('usage: ssh [user@]host', 255);
      const [name, user = o.l || c.who.name] = rest[0].split('@').reverse();
      const host = c.w.hosts[name];
      if (!host) return c.fail(`ssh: Could not resolve hostname ${name}: Name or service not known`, 255);
      if (o.p && o.p !== '22') return c.fail(`ssh: connect to host ${name} port ${o.p}: Connection refused`, 255);
      if (user !== c.s.user || !host.users[user]) return c.fail(`${user}@${name}: Permission denied (publickey,password).`, 255); // 접속 열쇠는 내 계정에만 등록되어 있다
      if (rest.length > 1) throw new Sim(`접속하면서 명령까지 실행하는 방법은 지원하지 않아요. 먼저 ssh ${rest[0]}로 접속한 다음 명령을 입력하세요.`);
      if (!c.tty || c.up || c.t.in !== null) throw new Sim('ssh는 다른 명령과 잇지 않고 혼자 쓰는 것만 지원해요.');
      c.act('ssh', { from: c.s.host, to: name });
      c.w.tabs[c.w.tab].stack.push({ host: name, user, cwd: host.fs.at(Shell.home(host, user)).ino, old: null });
      c.out(`Last login: ${new Date(Date.now() - DAY).toString().slice(0, 24)} from 10.0.0.5\n`);
    },
  },

  exit: {
    ko: '접속 끝내기', gist: '지금 셸을 끝내고 나가요.', label: () => '끝날 때 남길 번호',
    run(args, c) {
      const { stack } = c.w.tabs[c.w.tab];
      const [n] = args;
      const word = n !== undefined && !/^[-+]?\d+$/.test(n);
      if (args.length > 1 && !word) return c.fail(`${c.r.zsh ? '' : c.r.bash + ': '}exit: too many arguments`);
      const mine = !c.up && c.fd[1] !== 'pipe' && c.t.in === null; // 스크립트나 파이프 속이 아니라 지금 쓰는 셸을 끝내는가
      if (mine) c.out(c.mac ? '\n[Process completed]\n' : c.r.login ? 'logout\n' : 'exit\n');
      if (word && !c.r.zsh) c.fail(`${c.r.bash}: exit: ${n}: numeric argument required`);
      const code = n === undefined ? c.r.code : word ? (c.r.zsh ? 0 : 2) : n & 255;
      if (mine && stack.length === 1) c.r.ui.closed = true;
      else if (mine) {
        const { host } = stack.pop();
        c.out(`Connection to ${host} closed.\n`);
        c.act('ssh', { from: host, to: c.s.host, back: true });
      }
      throw new Exit(code);
    },
  },

  clear: { ko: '화면 지우기', gist: '화면의 글자만 지워요. 파일은 그대로예요.', run(args, c) { options(c, args); c.r.ui.clear = true; } },

  history: {
    ko: '명령 기록', gist: '지금까지 입력한 명령을 번호와 함께 보여줘요.', label: () => '볼 기록의 수',
    run(args, c) {
      if (c.mac && /^-\d+$/.test(args[0])) return c.out((c.r.io.hist || []).map((s, i) => `${String(i + 1).padStart(5)}  ${s}\n`).slice(args[0] - 1, -1).join('')); // 맥에서 -5는 최근 5개
      const { o, rest: [n] } = options(c, args, (k) => new Usage(`${c.r.bash}: history: -${k}: invalid option\nhistory: usage: history [-c] [-d offset] [n] or history -anrw [filename] or history -ps arg [arg...]`));
      const hist = c.r.io.hist || [];
      if (o.c) { hist.length = 0; return 0; }
      if (n !== undefined && !/^\d+$/.test(n)) return c.fail(`${c.r.bash}: history: ${n}: numeric argument required`, 2);
      const from = n === undefined ? 0 : Math.max(0, hist.length - n);
      c.out(hist.map((s, i) => `${String(i + 1).padStart(5)}  ${s}\n`).slice(...(!c.mac ? [from] : n === undefined ? [-17, -1] : [Math.max(0, n - 1), -1])).join('')); // 맥은 방금 친 history를 빼고 최근 16개만, 숫자를 적으면 그 번호부터
    },
  },

  help: {
    ko: '쓸 수 있는 명령 보기', gist: '이 실습에서 쓸 수 있는 명령을 모아 보여줘요.',
    run(args, c) {
      if (args.length && c.mac) throw new Sim(`맥의 셸(zsh)에는 \`help\`가 없어요. 명령 이름 뒤에 \`--help\`를 붙이면 이 실습의 도움말을 볼 수 있어요.`);
      if (args.length && !BUILTIN.includes(args[0])) return c.fail(`${c.r.bash}: help: no help topics match \`${args[0]}'.  Try \`help help' or \`man -k ${args[0]}' or \`info ${args[0]}'.`);
      if (args.length) return c.r.out.push({ fd: 'sim', s: helpText(args[0], c.os) }) && 0;
      const names = Object.values(groupsOn(c.w)).flat();
      c.r.out.push({ fd: 'sim', s: '쓸 수 있는 명령이에요. 이름 뒤에 --help를 붙이면 옵션을 볼 수 있어요.\n' + names.map((n) => `  ${n.padEnd(10)}${CMDS[n].ko}`).join('\n') });
    },
  },
};
for (const sh of ['bash', 'sh']) {
  CMDS[sh] = {
    ko: '스크립트 실행', gist: '파일에 적힌 명령을 위에서부터 차례로 실행해요.', label: () => '실행할 파일',
    run(args, c) {
      const dash = sh === 'sh' && c.os.family === 'debian';
      const { rest } = options(c, args, (key, word) => new Usage(dash ? `sh: 0: Illegal option -${key}` : `${sh}: ${word}: invalid option\nUsage:\t${sh} [GNU long option] [option] ...\n\t${sh} [GNU long option] [option] script-file ...`));
      if (!rest.length) throw new Sim('실행할 파일 이름을 함께 적어 주세요.');
      return c.script(rest[0], false);
    },
  };
}

/* 하는 일끼리 묶은 명령 목록. 자유 실습의 안내판과 help가 함께 쓴다. */
const CMD_GROUPS = {
  '둘러보기': ['pwd', 'ls', 'cd', 'find'], '만들고 옮기기': ['mkdir', 'touch', 'cp', 'mv', 'rm', 'rmdir'], '읽고 고르기': ['cat', 'head', 'tail', 'less', 'grep', 'wc', 'sort', 'echo'],
  '권한과 계정': ['chmod', 'chown', 'sudo', 'whoami', 'id', 'groups'], '환경과 서버': ['uname', 'hostname', 'ssh', 'exit', 'df', 'du', 'bash', 'sh'], '화면': ['clear', 'history', 'help'],
};
/* 지금 명령을 입력하는 컴퓨터에서 쓸 수 있는 것만: 접속할 다른 서버가 없으면 ssh를, 맥이면 지원하지 않는 df를 뺀다. */
const groupsOn = (w) => Object.fromEntries(Object.entries(CMD_GROUPS).map(([title, names]) => [title, names.filter((n) => (n === 'ssh' ? Object.keys(w.hosts).length > 1 : n !== 'df' || !osOf(Shell.host(w)).mac))]));
