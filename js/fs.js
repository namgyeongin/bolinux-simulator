'use strict';
/* 가상 파일 시스템
 * 노드는 직접 고치지 않고 새 객체로 바꿔 끼운다. 그래서 clone()이 가볍고 되돌리기와 전후 비교가 쉽다. */

const ERR = {
  ENOENT: 'No such file or directory',
  ENOTDIR: 'Not a directory',
  EISDIR: 'Is a directory',
  EACCES: 'Permission denied',
  EPERM: 'Operation not permitted',
  EEXIST: 'File exists',
  ENOTEMPTY: 'Directory not empty',
  EINVAL: 'Invalid argument',
  EBUSY: 'Device or resource busy',
};

const SYS_DIRS = 'bin boot dev etc lib media mnt opt proc root run sbin srv sys tmp usr var Applications Library System Volumes cores private'.split(' '); // 뒤의 여섯은 맥에만 있다
const ROOT = 1;
const DAY = 86400000;

/* 시작 상태 표기: 문자열은 파일, 객체는 폴더. 소유자·권한·크기까지 적을 때만 F()와 D()를 쓴다. */
const F = (text, meta = {}) => ({ ...meta, $text: text });
const D = (kids, meta = {}) => ({ ...meta, $kids: kids });

/* 경로 다루기 */
const nameOf = (path) => path.slice(path.lastIndexOf('/') + 1) || '/';
const upOf = (path) => path.slice(0, path.lastIndexOf('/')) || '/';
const joinOf = (dir, name) => (dir === '/' ? '/' : dir + '/') + name;
const chainOf = (path) => (path === '/' ? ['/'] : [...chainOf(upOf(path)), path]);
const tilde = (path, home) => (path === home || path.startsWith(home + '/') ? '~' + path.slice(home.length) : path); // 홈 폴더를 ~로 줄인다
/* 확장자로 짐작한 파일 종류 */
const fileKind = (name) => {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase();
  return { log: 'log', csv: 'csv', sh: 'sh', py: 'py', md: 'md', jpg: 'img', png: 'img', pdf: 'pdf', zip: 'zip', db: 'db', conf: 'conf' }[ext] || 'txt';
};
/* 7 → '07' */
const two = (n) => String(n).padStart(2, '0');

const byName = new Intl.Collator('en').compare;
const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const utf8 = new TextEncoder();
/* 글 ↔ 바이트. head -c로 한글을 중간에서 자르면 글자가 되지 못한 바이트가 남는다. 그런 바이트 b는 \udc00 + b로 적어 두어, 나중에 세거나 이어 붙여도 값이 달라지지 않게 한다. */
const toBytes = (text) => (/\p{Cs}/u.test(text) ? Uint8Array.from([...text].flatMap((ch) => (/\p{Cs}/u.test(ch) ? ch.charCodeAt(0) & 255 : [...utf8.encode(ch)]))) : utf8.encode(text));
const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
function fromBytes(bytes) {
  try { return strict.decode(bytes); } catch { /* 글자가 되지 못한 바이트가 있다 */ }
  let out = '';
  for (let i = 0; i < bytes.length;) {
    const size = [1, 2, 3, 4].find((n) => { try { return strict.decode(bytes.slice(i, i + n)); } catch { return false; } });
    out += size ? strict.decode(bytes.slice(i, i + size)) : String.fromCharCode(0xdc00 + bytes[i]);
    i += size || 1;
  }
  return out;
}

/* 권한 판정: 소유자 → 그룹 → 그 외 순서로 '처음 해당하는 한 칸'만 본다. */
const roleOf = (n, who) => (who.name === n.own ? 'u' : who.groups.includes(n.grp) ? 'g' : 'o');
const can = (n, who, bit) => {
  if (who.name === 'root') return bit !== 1 || n.dir || (n.mode & 0o111) > 0;
  return ((n.mode >> { u: 6, g: 3, o: 0 }[roleOf(n, who)]) & bit) > 0;
};
const rwx = (bits) => (bits & 4 ? 'r' : '-') + (bits & 2 ? 'w' : '-') + (bits & 1 ? 'x' : '-');
const canList = (bits) => [[4, '읽기'], [2, '쓰기'], [1, '실행']].filter(([v]) => bits & v).map(([, t]) => t).join('\u2060·\u2060') || '없음'; // \u2060은 '읽기·쓰기'가 줄 끝에서 갈라지지 않게 붙여 둔다
const modeText = (n) => {
  const s = (n.dir ? 'd' : n.hole ? 'c' : '-') + rwx(n.mode >> 6) + rwx(n.mode >> 3) + rwx(n.mode);
  return n.mode & 0o1000 ? s.slice(0, -1) + (n.mode & 1 ? 't' : 'T') : s;
};

class Fs {
  /* mac이면 맥의 디스크처럼 대소문자가 달라도 같은 이름으로 찾고, 대문자로 시작하는 이름을 먼저 늘어놓는다. */
  constructor(nodes = new Map(), next = ROOT, mac = false) { Object.assign(this, { nodes, next, mac }); }

  /* tree를 실제 폴더 구조로 만든다.
   * 소유자 기본값: 시스템 폴더와 /home은 root, /home/이름은 그 사용자, 최상위의 나머지는 owner, 그 아래는 부모를 따른다. 맥은 /home 대신 /Users를 쓴다.
   * 권한 기본값은 os(distro.js의 한 버전)가 새로 만들 때 끄는 권한(umask)을 따른다. */
  static build(tree, owner, os = DISTROS.ubuntu24) {
    const mac = !!os.mac;
    const fs = new Fs(new Map(), ROOT, mac);
    const now = Date.now();
    const homes = mac ? 'Users' : 'home';
    const ownerOf = (parent, name) => {
      if (parent.ino === ROOT) return SYS_DIRS.includes(name) || name === homes ? 'root' : owner;
      return parent.name === homes && parent.up === ROOT ? name : parent.own;
    };
    const make = (parent, name, spec) => {
      const meta = typeof spec === 'object' && ('$text' in spec || '$kids' in spec) ? spec : {};
      const dir = typeof spec === 'object' && !('$text' in spec);
      const ino = fs.next++;
      const own = meta.own || (parent ? ownerOf(parent, name) : 'root');
      const node = {
        ino, up: parent ? parent.ino : ino, name, dir, own,
        grp: meta.grp || (!mac ? own : own === 'root' ? 'wheel' : 'staff'),
        mode: meta.mode ?? (dir ? 0o777 : 0o666) & ~(own === 'root' ? 0o022 : os.umask),
        mtime: now - (meta.ago ?? 2) * DAY,
      };
      fs.nodes.set(ino, node);
      if (dir) {
        node.kids = new Map();
        for (const [k, v] of Object.entries(spec.$kids || spec)) node.kids.set(k, make(node, k, v));
      } else {
        node.text = spec.$text ?? spec;
        if (meta.size) node.size = Math.round(meta.size); // 내용 없이 크기만 큰 파일(디스크 실습용)
        if (meta.hole) node.hole = true; // 받은 글을 모두 버리는 /dev/null
      }
      return ino;
    };
    make(null, '', D(tree));
    return fs;
  }

  clone() { return new Fs(new Map(this.nodes), this.next, this.mac); }
  get(ino) { return this.nodes.get(ino); }
  set(ino, patch) { if (!(this.get(ino)?.hole && 'text' in patch)) this.nodes.set(ino, { ...this.get(ino), ...patch }); }

  path(ino) {
    let p = '';
    for (let n = this.get(ino); n.up !== n.ino; n = this.get(n.up)) p = '/' + n.name + p;
    return p || '/';
  }
  /* 폴더 안에서 이름으로 찾은 번호. 없으면 undefined */
  kid(dir, name) {
    const ino = dir.kids.get(name);
    return ino || !this.mac ? ino : [...dir.kids].find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1];
  }
  /* 채점과 화면 표시에서 쓰는 권한 검사 없는 조회 */
  at(path) {
    let n = this.get(ROOT);
    for (const s of path.split('/').filter(Boolean)) n = n && n.dir ? this.get(this.kid(n, s)) : undefined;
    return n;
  }
  get order() { return this.mac ? byCode : byName; }
  list(node) { return [...node.kids].map(([, ino]) => this.get(ino)).sort((a, b) => this.order(a.name, b.name)); }
  size(n) { return n.dir ? (this.mac ? 32 * (2 + n.kids.size) : 4096) : n.size ?? toBytes(n.text).length; }
  /* 디스크에서 실제로 차지하는 크기(4KB 단위). 맥의 폴더는 자리를 차지하지 않는다. */
  usage(n) {
    if (!n.dir) return Math.ceil(this.size(n) / 4096) * 4096;
    return this.list(n).reduce((sum, k) => sum + this.usage(k), this.dirUsage);
  }
  get dirUsage() { return this.mac ? 0 : 4096; }

  add(dir, name, props) {
    const ino = this.next++;
    this.nodes.set(ino, { ino, up: dir, name, dir: false, mtime: Date.now(), ...props });
    this.link(ino, dir, name);
    return ino;
  }
  link(ino, dir, name) {
    this.set(ino, { up: dir, name });
    this.set(dir, { kids: new Map(this.get(dir).kids).set(name, ino), mtime: Date.now() });
  }
  unlink(ino) {
    const { up, name } = this.get(ino);
    const kids = new Map(this.get(up).kids);
    kids.delete(name);
    this.set(up, { kids, mtime: Date.now() });
  }

  /* 경로를 한 칸씩 따라간다. hops는 모션그래픽이 그대로 재생하는 기록이다.
   * dir·name은 마지막 칸의 부모와 이름이라, 아직 없는 파일을 만들 때 쓴다. */
  walk(path, cwd, who) {
    const abs = path.startsWith('/');
    const r = { path, abs, from: abs ? ROOT : cwd, hops: [], ino: null, dir: null, name: null, err: null, stop: null };
    const fail = (err, at) => Object.assign(r, { err, stop: at });
    if (!path) return fail('ENOENT', cwd);
    const parts = path.split('/').filter(Boolean);
    let at = r.from;
    for (let i = 0; i < parts.length; i++) {
      const here = this.get(at);
      const name = parts[i];
      if (!here.dir) return fail('ENOTDIR', at);
      if (!can(here, who, 1)) return fail('EACCES', at);
      if (name === '.') continue;
      if (i === parts.length - 1 && name !== '..') Object.assign(r, { dir: at, name });
      const next = name === '..' ? here.up : this.kid(here, name);
      if (next === undefined) return Object.assign(fail('ENOENT', at), { miss: name });
      if (name !== '..' && !here.kids.has(name)) r.loose = this.get(next).name; // 대소문자를 다르게 적었는데도 찾은 진짜 이름
      r.hops.push({ name, to: next, up: name === '..' });
      at = next;
    }
    if (path.endsWith('/') && !this.get(at).dir) return fail('ENOTDIR', at);
    if (r.dir === null) Object.assign(r, { dir: this.get(at).up, name: this.get(at).name });
    r.ino = at;
    return r;
  }
}
