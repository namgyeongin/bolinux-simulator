'use strict';
/* 실습 환경: 리눅스의 종류와 버전, 그리고 맥
 *
 * 컴퓨터(host)의 os에 아래의 id를 적으면 그 환경처럼 움직인다. 적지 않으면 ubuntu24다.
 *   종류  { kind 이름, about 고를 때 보이는 소개, tint 바탕화면과 표시에 쓰는 색, family debian | rhel | mac, pkg 프로그램을 설치하는 명령, admin 관리자 그룹, alias 미리 만들어 둔 줄임말, host 컴퓨터 이름 }
 *   버전  { id, ver, core 기본 명령(GNU coreutils)의 버전, less less의 버전, umask 새로 만들 때 끄는 권한, home 홈 폴더의 권한, kernel [uname -r, uname -v], etc 버전이 적힌 파일, says 기준과 다른 문장
 *          best 고르지 않았을 때 이 환경으로 여는 이유(과정의 os), end 지원이 끝난 때, selinux 권한 뒤에 점이 붙는가, once uname -a에 CPU 종류를 한 번만 적는가, plain grep이 찾은 글자를 칠하지 않는가 }
 *
 * 오류는 실행 기록(trace)에 기준 문장 그대로 남긴다. 해설과 모션그래픽이 그 문장을 읽기 때문이다.
 * 화면이나 파일로 나갈 때만 localErr()가 그 환경의 문장으로 바꾼다. 기준은 GNU coreutils 8.3 무렵의 문장이고, 맥의 문장은 mac.js에 있다. */

/* ── 문장 바꾸기 ─────────────────────────────────────────── */

/* [기준 문장, 바꿀 문장]에서 처음 맞는 것 하나만 쓴다. 빈 글이면 그 환경은 아무 말도 하지 않는다는 뜻이다. */
function reword(rules, text, c) {
  const end = text.endsWith('\n') ? '\n' : '';
  const s = end ? text.slice(0, -1) : text;
  for (const [re, to] of rules) {
    const m = re.exec(s);
    if (!m) continue;
    const said = typeof to === 'string' ? s.replace(re, to) : to(m, c);
    return said && said + end;
  }
  return text;
}
const localErr = (text, c) => reword(osOf(c.host).says, text, c);
/* 'x' → ‘x’. "Try 'ls --help'" 줄은 옛 버전에서도 곧은 따옴표다. */
const curly = (s) => s.split('\n').map((line) => (line.startsWith('Try ') ? line : line.replace(/(^|[ (])'(.+?)'(?=$|[ ,:;?)])/g, '$1‘$2’'))).join('\n');

/* coreutils 9부터: 도착할 곳이 왜 안 되는지까지 말한다 */
const TARGET_9 = [/^(cp|mv): target '(.+)' is not a directory$/, (m, c) => `${m[1]}: target '${m[2]}': ${ERR[c.t.walks.find((w) => w.path === m[2])?.err || 'ENOTDIR']}`];
const GREP_OLD = [/^Usage: grep \[OPTION\]\.\.\. PATTERNS ([^]*)$/, 'Usage: grep [OPTION]... PATTERN $1'];
const SUDO_OLD = [/^(.+ is not in the sudoers file\.)$/, '$1  This incident will be reported.'];
const OPTION_ERR = /^(\w+): (?:(?:invalid|unrecognized) option|option .*requires an argument)/;

/* coreutils 8.22 (CentOS 7, Amazon Linux 2) */
const OLD_SAYS = [
  GREP_OLD, SUDO_OLD,
  [/^(find: paths must precede expression:) `(.+?)'[^]*$/, '$1 $2\nUsage: find [-H] [-L] [-P] [-Olevel] [-D help|tree|search|stat|rates|opt|exec] [path...] [expression]'],
  [/^(ls: cannot (?:access|open directory)) '(.+)': /, '$1 $2: '],
  [/^cp: -r not specified; (omitting directory) '(.+)'$/, 'cp: $1 ‘$2’'],
  [OPTION_ERR, (m) => m.input],
  [/^(?:cp|mv|rm|rmdir|touch|head|tail|du|chmod|chown): /, (m) => curly(m.input)],
];

/* 우분투 26.04의 기본 명령은 러스트로 다시 만든 것(uutils)이다. cp, mv, rm, df만 GNU 그대로다. */
const RUST_USAGE = Object.fromEntries(Object.entries({
  ls: '[OPTION]... [FILE]...', cat: '[OPTION]... [FILE]...', head: '[OPTION]... [FILE]...', tail: '[OPTION]... [FILE]...', wc: '[OPTION]... [FILE]...', sort: '[OPTION]... [FILE]...', touch: '[OPTION]... [FILE]...',
  mkdir: '[OPTION]... DIRECTORY...', rmdir: '[OPTION]... DIRECTORY...', du: '[OPTION]... [FILE]...|[OPTION]... --files0-from=F', id: '[OPTION]... [USER]...', groups: '[OPTION]... [USERNAME]...', uname: '[OPTION]...', whoami: '',
  chmod: '[OPTION]... MODE[,MODE]... FILE...|[OPTION]... OCTAL-MODE FILE...|[OPTION]... --reference=RFILE FILE...', chown: '[OPTION]... [OWNER][:[GROUP]] FILE...|[OPTION]... --reference=RFILE FILE...',
}).map(([name, how]) => [name, `Usage: ${how.split('|').map((x) => `${name} ${x}`.trim()).join('\n       ')}`]));
const RUST_VALUE = { 'head n': '--lines <[-]NUM>', 'head c': '--bytes <[-]NUM>', 'tail n': '--lines <lines>', 'tail c': '--bytes <bytes>', 'sort k': '--key <key>', 'sort t': '--field-separator <field-separator>', 'du d': '--max-depth <N>', 'mkdir m': '--mode <mode>' };
const RUST_LACKS = { mkdir: ['<dirs>...'], rmdir: ['<dirs>...'], chmod: ['<MODE>', '<FILE>...'], chown: ['<OWNER>', '<FILE>...'] };
const rustErr = (...parts) => `error: ${[...parts, "For more information, try '--help'."].join('\n\n')}`;
const rustLack = (name, what) => rustErr(`the following required arguments were not provided:\n${what.map((x) => `  ${x}`).join('\n')}`, RUST_USAGE[name]);
const rustMode = (name, spec) => {
  const at = /^(?:[ugoa]*[-+=][rwxX]*,)*[ugoa]*([-+=][rwxX]*)?(.)/.exec(spec);
  return `${name}: ${/^\d+$/.test(spec) || !at ? 'invalid digit found in string' : `invalid operator (expected +, -, or =, but found ${at[2]})`}`;
};
const RUST_SAYS = [
  TARGET_9,
  [/^(\w+): (?:invalid option -- '(.)'|unrecognized option '([^'=]+)[^]*?')\nTry /, ({ 1: name, 2: key, 3: long, input }) => {
    const opt = key ? `-${key}` : long;
    return !RUST_USAGE[name] ? input : rustErr(`unexpected argument '${opt}' found`, ...(['uname', 'whoami'].includes(name) ? [] : [`  tip: to pass '${opt}' as a value, use '-- ${opt}'`]), RUST_USAGE[name]);
  }],
  [/^(\w+): option '(.+)' doesn't allow an argument\nTry /, ({ 1: name, 2: opt, input }, c) => {
    const value = c.t.argv.find((a) => a.startsWith('--') && a.includes('='))?.replace(/^.*?=/, '');
    return RUST_USAGE[name] ? rustErr(`unexpected value '${value}' for '${opt}' found; no more were expected`, RUST_USAGE[name]) : input;
  }],
  [/^(\w+): option (?:requires an argument -- '(.)'|'--(\w)[^]*' requires an argument)\nTry /, ({ 1: name, 2: key, 3: long, input }) => {
    const value = RUST_VALUE[`${name} ${key || { l: 'n', b: 'c', k: 'k', f: 't', m: name === 'du' ? 'd' : 'm' }[long]}`];
    return value ? rustErr(`a value is required for '${value}' but none was supplied`) : input;
  }],
  [/^(whoami|uname): extra operand ‘(.+)’\n/, (m) => rustErr(`unexpected argument '${m[2]}' found`, RUST_USAGE[m[1]])],
  [/^du: warning: (summarizing conflicts .+)\nTry [^]*$/, 'du: $1'],
  [/^du: (invalid maximum depth) ‘(.+)’\nTry [^]*$/, "du: $1 '$2'"],
  [/^chmod: cannot read directory /, 'chmod: cannot access '],
  [/^touch: setting times of /, 'touch: cannot touch '],
  [/^chmod: missing operand after [^]*$/, "chmod: missing operand\nTry 'chmod --help' for more information."],
  [/^chown: missing operand after /, () => rustLack('chown', ['<FILE>...'])],
  [/^(mkdir|rmdir|chmod|chown): missing operand\n/, (m) => rustLack(m[1], RUST_LACKS[m[1]])],
  [/^mkdir: cannot create directory ‘(.+)’: (.+)$/, (m) => `mkdir: ${m[2] === ERR.EEXIST ? `${m[1]}: ` : ''}${m[2]}`],
  [/^(chmod|mkdir): invalid mode:? ‘(.+)’/, (m) => rustMode(m[1], m[2])],
  [/^(chown: changing ownership of .+: Operation not permitted)$/, '$1 (os error 1)'],
  [/^du: cannot both summarize /, () => rustErr("the argument '--summarize' cannot be used with '--all'")],
  [/^id: cannot print "only"/, (m, c) => { const [a, b] = [...c.t.argv.join('').matchAll(/[ugG]/g)].map(([k]) => ({ u: '--user', g: '--group', G: '--groups' })[k]); return rustErr(`the argument '${a}' cannot be used with '${b}'`); }],
  [/^id: cannot print only names or real IDs in default format$/, 'id: printing only names or real IDs requires -u, -g, or -G'],
  [/^sort: read failed: .+: Is a directory$/, 'sort: Is a directory (os error 21)'],
  [/^sort: multi-character tab ‘(.+)’$/, "sort: separator must be exactly one character long: '$1'\nTry 'sort --help' for more information."],
  [/^(?:id|groups|head|tail|sort|chown): .*‘/, (m) => m.input.replace(/[‘’]/g, "'")],
  [/^(.+) is not in the sudoers file\.$/, "sudo: I'm sorry $1. I'm afraid I can't do that."],
  [/^sudo: (.+): command not found$/, "sudo: '$1': command not found"],
  [/^sudo: unknown user (.+)$/, "sudo: user '$1' not found"],
];

/* ── 종류와 버전 ─────────────────────────────────────────── */

const ALIAS = { ll: 'ls -alF', la: 'ls -A', l: 'ls -CF' }; // 우분투가 미리 만들어 둔 줄임말
const aliasOf = (name, { alias } = { alias: ALIAS }) => (Object.hasOwn(alias, name) ? alias[name] : undefined);
const debianFiles = (name, id, like, ver, full, code) => ({ 'os-release': `PRETTY_NAME="${name} ${full}"\nNAME="${name}"\nVERSION_ID="${ver}"\nVERSION="${full.includes('(') ? full : `${full} (${code})`}"\nVERSION_CODENAME=${code.split(' ')[0].toLowerCase()}\nID=${id}\n${like}` });
const ubuntuFiles = (ver, full, code) => debianFiles('Ubuntu', 'ubuntu', 'ID_LIKE=debian\n', ver, full, code);
const redhatFiles = (name, id, like, ver, code, { platform, file = 'redhat-release', line = `${name} release ${ver} (${code})` } = {}) => ({
  'os-release': `NAME="${name}"\nVERSION="${ver}${code ? ` (${code})` : ''}"\nID="${id}"\nID_LIKE="${like}"\nVERSION_ID="${ver}"\n${platform ? `PLATFORM_ID="platform:${platform}"\n` : ''}PRETTY_NAME="${name} ${ver}${code ? ` (${code})` : ''}"\n`,
  ...(line && { [file]: `${line}\n` }),
});

/* 홈과 실습 화면의 환경 고르기에 이 순서대로 나온다. */
const OS_KINDS = [
  {
    kind: 'Ubuntu', tint: '#e95420', about: 'PC와 개발 서버에서 많이 써요.', family: 'debian', pkg: 'apt', admin: 'sudo', alias: ALIAS, host: 'ubuntu', umask: 0o002, home: 0o750,
    versions: [
      { id: 'ubuntu26', ver: '26.04', core: 9.7, less: 668, once: true, kernel: ['7.0.0-14-generic', '#14-Ubuntu SMP PREEMPT_DYNAMIC Wed Apr 15 11:28:57 UTC 2026'], etc: ubuntuFiles('26.04', '26.04.1 LTS', 'Resolute Raccoon'), says: RUST_SAYS },
      { id: 'ubuntu24', best: '개발환경에서 많이 쓰는', ver: '24.04', core: 9.4, less: 590, kernel: ['6.8.0-45-generic', '#45-Ubuntu SMP PREEMPT_DYNAMIC Fri Aug 30 12:02:04 UTC 2024'], etc: ubuntuFiles('24.04', '24.04.1 LTS', 'Noble Numbat'), says: [TARGET_9] },
      { id: 'ubuntu22', ver: '22.04', core: 8.32, less: 590, kernel: ['5.15.0-25-generic', '#25-Ubuntu SMP Wed Mar 30 15:54:22 UTC 2022'], etc: ubuntuFiles('22.04', '22.04 LTS', 'Jammy Jellyfish'), says: [SUDO_OLD] },
    ],
  },
  {
    kind: 'Debian', tint: '#c8174f', about: '우분투의 바탕이에요. 서버와 컨테이너에서 많이 써요.', family: 'debian', pkg: 'apt', admin: 'sudo', alias: {}, host: 'debian', home: 0o700, once: true, plain: true, says: [TARGET_9],
    versions: [
      { id: 'debian13', ver: '13', core: 9.7, less: 668, umask: 0o002, kernel: ['6.12.41+deb13-amd64', '#1 SMP PREEMPT_DYNAMIC Debian 6.12.41-1 (2025-08-12)'], etc: debianFiles('Debian GNU/Linux', 'debian', '', '13', '13 (trixie)', 'trixie') },
      { id: 'debian12', ver: '12', core: 9.1, less: 590, umask: 0o022, kernel: ['6.1.0-18-amd64', '#1 SMP PREEMPT_DYNAMIC Debian 6.1.76-1 (2024-02-01)'], etc: debianFiles('Debian GNU/Linux', 'debian', '', '12', '12 (bookworm)', 'bookworm') },
    ],
  },
  {
    kind: 'RHEL', tint: '#d8232a', about: '레드햇이 만든 기업용이에요. 운영 서버에서 많이 써요.', family: 'rhel', pkg: 'dnf', admin: 'wheel', alias: { ll: 'ls -l' }, host: 'rhel', home: 0o700, selinux: true,
    versions: [
      { id: 'rhel10', ver: '10', core: 9.5, less: 661, umask: 0o022, once: true, kernel: ['6.12.0-264.9.1.el10_3.x86_64', '#1 SMP PREEMPT_DYNAMIC Tue Nov 10 00:00:00 UTC 2026'], etc: redhatFiles('Red Hat Enterprise Linux', 'rhel', 'centos fedora', '10.3', 'Coughlan', { platform: 'el10' }), says: [TARGET_9] },
      { id: 'rhel9', best: '업계의 운영 서버에서 많이 쓰는', ver: '9', core: 8.32, less: 590, umask: 0o022, kernel: ['5.14.0-741.14.1.el9_9.x86_64', '#1 SMP PREEMPT_DYNAMIC Tue Nov 10 00:00:00 UTC 2026'], etc: redhatFiles('Red Hat Enterprise Linux', 'rhel', 'fedora', '9.9', 'Plow', { platform: 'el9' }), says: [] },
      { id: 'rhel8', ver: '8', core: 8.30, less: 530, umask: 0o002, kernel: ['4.18.0-553.el8_10.x86_64', '#1 SMP Fri May 10 15:19:13 EDT 2024'], etc: redhatFiles('Red Hat Enterprise Linux', 'rhel', 'fedora', '8.10', 'Ootpa', { platform: 'el8' }), says: [GREP_OLD, SUDO_OLD] },
    ],
  },
  {
    kind: 'Rocky Linux', tint: '#0f9f74', about: 'RHEL과 똑같이 쓰는 무료 리눅스예요.', family: 'rhel', pkg: 'dnf', admin: 'wheel', alias: { ll: 'ls -l' }, host: 'rocky', home: 0o700, selinux: true,
    versions: [
      { id: 'rocky10', ver: '10', core: 9.5, less: 661, umask: 0o022, once: true, kernel: ['6.12.0-264.16.1.el10_3.x86_64', '#1 SMP PREEMPT_DYNAMIC Thu Nov 12 20:16:46 UTC 2026'], etc: redhatFiles('Rocky Linux', 'rocky', 'rhel centos fedora', '10.3', 'Red Quartz', { platform: 'el10' }), says: [TARGET_9] },
      { id: 'rocky9', ver: '9', core: 8.32, less: 590, umask: 0o022, kernel: ['5.14.0-741.22.1.el9_9.x86_64', '#1 SMP PREEMPT_DYNAMIC Thu Nov 12 18:20:47 UTC 2026'], etc: redhatFiles('Rocky Linux', 'rocky', 'rhel centos fedora', '9.9', 'Blue Onyx', { platform: 'el9' }), says: [] },
      { id: 'rocky8', ver: '8', core: 8.30, less: 530, umask: 0o002, kernel: ['4.18.0-553.el8_10.x86_64', '#1 SMP Fri May 24 13:05:10 UTC 2024'], etc: redhatFiles('Rocky Linux', 'rocky', 'rhel centos fedora', '8.10', 'Green Obsidian', { platform: 'el8' }), says: [GREP_OLD, SUDO_OLD] },
    ],
  },
  {
    kind: 'CentOS', tint: '#7a3d8f', about: '오래된 서버에 아직 남아 있어요.', family: 'rhel', pkg: 'yum', admin: 'wheel', alias: { ll: 'ls -l' }, host: 'centos', home: 0o700, umask: 0o002, selinux: true, says: OLD_SAYS,
    versions: [
      { id: 'centos7', ver: '7', core: 8.22, less: 458, end: '2024년 6월', kernel: ['3.10.0-1160.el7.x86_64', '#1 SMP Mon Oct 19 16:18:59 UTC 2020'], etc: { ...redhatFiles('CentOS Linux', 'centos', 'rhel fedora', '7', 'Core', { line: 'CentOS Linux release 7.9.2009 (Core)' }) } },
    ],
  },
  {
    kind: 'Amazon Linux', tint: '#e08500', about: '아마존 클라우드(AWS)의 서버에서 많이 써요.', family: 'rhel', admin: 'wheel', alias: { ll: 'ls -l' }, host: 'amazon', home: 0o700,
    versions: [
      { id: 'amazon2023', ver: '2023', pkg: 'dnf', core: 8.32, less: 608, umask: 0o022, selinux: true, kernel: ['6.1.19-30.43.amzn2023.x86_64', '#1 SMP PREEMPT_DYNAMIC Wed Mar 15 14:39:03 UTC 2023'], etc: redhatFiles('Amazon Linux', 'amzn', 'fedora', '2023', '', { platform: 'al2023', line: '' }), says: [] },
      { id: 'amazon2', ver: '2', pkg: 'yum', core: 8.22, less: 458, umask: 0o002, end: '2026년 6월', kernel: ['4.14.77-81.59.amzn2.x86_64', '#1 SMP Mon Nov 12 21:32:48 UTC 2018'], etc: redhatFiles('Amazon Linux', 'amzn', 'centos rhel fedora', '2', '', { file: 'system-release', line: 'Amazon Linux release 2 (Karoo)' }), says: OLD_SAYS },
    ],
  },
  {
    kind: 'macOS', tint: '#5b6270', about: '애플의 맥이에요. 리눅스와 명령이 거의 같아요.', family: 'mac', mac: true, pkg: 'brew', admin: 'admin', alias: {}, host: 'MacBook-Air', home: 0o750, umask: 0o022,
    versions: [{ id: 'mac', ver: '26', less: 668, kernel: ['25.6.0', 'Darwin Kernel Version 25.6.0: Sat Jul 11 15:27:02 PDT 2026; root:xnu-12377.161.13~4/RELEASE_ARM64_T8112'], says: MAC_SAYS }],
  },
];
const DISTROS = Object.fromEntries(OS_KINDS.flatMap(({ versions, ...kind }) => versions.map((v) => [v.id, { ...kind, ...v, name: `${kind.kind} ${v.ver}` }])));
const osOf = (host) => DISTROS[host.os || 'ubuntu24'];

/* 컴퓨터 한 대. users는 { 이름: 더 들어 있는 그룹 }이고, 관리자가 될 수 있는 사람은 'admin'이라고 적으면 그 환경의 그룹 이름이 된다. */
function machine(id, users, login) {
  const os = DISTROS[id];
  const groups = (name, more) => [...(os.mac ? ['staff', 'everyone', 'localaccounts'] : [name]), ...more.map((g) => (g === 'admin' ? os.admin : g))];
  return { os: id, bash: os.mac ? 'zsh' : login ? '-bash' : 'bash', users: { root: [os.mac ? 'wheel' : 'root'], ...Object.fromEntries(Object.entries(users).map(([name, more]) => [name, groups(name, more)])) } };
}

/* ── 환경마다 있는 명령과 없는 명령 ──────────────────────── */

const LINUX_ONLY = 'apt apt-get dpkg yum dnf rpm snap systemctl service journalctl free vmstat ss ip useradd usermod groupadd tree watch wget tac'.split(' ');
const MAC_ONLY = 'open sw_vers pbcopy pbpaste defaults diskutil launchctl'.split(' ');
/* 프로그램을 설치하는 명령은 리눅스의 종류마다 다르다 */
const PKG_ON = {
  apt: (os) => os.pkg === 'apt', 'apt-get': (os) => os.pkg === 'apt', dpkg: (os) => os.pkg === 'apt', snap: (os) => os.kind === 'Ubuntu',
  dnf: (os) => os.pkg === 'dnf', yum: (os) => os.family === 'rhel', rpm: (os) => os.family === 'rhel', brew: () => false, // brew는 맥에도 따로 설치해야 있다
};
/* 이 실습에서는 지원하지 않지만 실제 컴퓨터에는 있는 명령인가 */
const isReal = (name, os) => (os.mac && LINUX_ONLY.includes(name) ? false : Object.hasOwn(PKG_ON, name) ? PKG_ON[name](os) : REAL_CMDS.includes(name) || (!!os.mac && MAC_ONLY.includes(name)));
/* 셸이나 sudo가 찾지 못한 명령의 이름 */
const unknownName = (t) => /([^\s:]+): command not found$/m.exec(t.err)?.[1];

/* 그 리눅스라서 달라진 일이 있으면 그 까닭: [ok | info | bad, 제목, 글]. 맥은 macCoach()가 맡는다. */
function distroCoach(t, os) {
  if (os.mac) return macCoach(t);
  const lost = unknownName(t);
  if (aliasOf(lost)) return ['bad', `${os.kind}에는 없는 줄임말이에요`, `${josa(lost, '은', '는')} 명령이 아니라 리눅스마다 따로 만들어 둔 줄임말이라 없는 곳도 있어요. ${josa(lost === 'll' ? 'ls -l' : ALIAS[lost], '이라고', '라고')} 그대로 적으면 어디서나 통해요.`];
  if (!Object.hasOwn(PKG_ON, lost)) return null;
  return ['bad', `${os.kind}에는 없는 설치 명령이에요`, `프로그램을 설치하는 명령은 환경마다 달라요. 여기서는 ${josa(lost, '이', '가')} 아니라 ${josa(os.pkg, '을', '를')} 써요. 어떤 리눅스인지 모르겠으면 \`cat /etc/os-release\`로 먼저 확인하세요.`];
}
