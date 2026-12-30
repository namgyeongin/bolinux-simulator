'use strict';
/* macOS 실습 환경
 * 맥은 리눅스가 아니다. 셸은 bash 대신 zsh를, 명령은 GNU 대신 BSD 계열을 쓴다.
 * 하는 일이 다른 곳은 셸과 명령 안에서 mac인지 보고 나누고, 여기에는 문장과 해설만 모아 둔다.
 *
 * 문장은 애플이 공개한 명령과 zsh의 소스를 보고 적었다. 실행 기록에 남은 기준 문장을 언제 바꾸는지는 distro.js에 적어 두었다. */

const GNU_LIKE = ['grep', 'sort'];         // 맥에서도 이름 뒤의 옵션과 --로 시작하는 긴 옵션을 읽는 명령
const SAYS_INVALID = ['ls', 'du', ...GNU_LIKE]; // 틀린 옵션을 illegal이 아니라 invalid라고 말하는 명령

const MAC_USAGE = {
  ls: 'usage: ls [-@ABCFGHILOPRSTUWXabcdefghiklmnopqrstuvwxy1%,] [--color=when] [-D format] [file ...]',
  cp: 'usage: cp [-R [-H | -L | -P]] [-f | -i | -n] [-aclpSsvXx] source_file target_file\n       cp [-R [-H | -L | -P]] [-f | -i | -n] [-aclpSsvXx] source_file ... target_directory',
  mv: 'usage: mv [-f | -i | -n] [-hv] source target\n       mv [-f | -i | -n] [-v] source ... directory',
  rm: 'usage: rm [-f | -i] [-dIPRrvWx] file ...\n       unlink [--] file',
  mkdir: 'usage: mkdir [-pv] [-m mode] directory_name ...',
  rmdir: 'usage: rmdir [-pv] directory ...',
  touch: 'usage: touch [-A [-][[hh]mm]SS] [-achm] [-r file] [-t [[CC]YY]MMDDhhmm[.SS]]\n       [-d YYYY-MM-DDThh:mm:SS[.frac][tz]] file ...',
  cat: 'usage: cat [-belnstuv] [file ...]',
  head: 'usage: head [-n lines | -c bytes] [file ...]',
  tail: 'usage: tail [-F | -f | -r] [-q] [-b # | -c # | -n #] [file ...]',
  wc: 'usage: wc [-Lclmw] [file ...]',
  grep: 'usage: grep [-abcdDEFGHhIiJLlMmnOopqRSsUVvwXxZz] [-A num] [-B num] [-C[num]]\n\t[-e pattern] [-f file] [--binary-files=value] [--color=when]\n\t[--context[=num]] [--directories=action] [--label] [--line-buffered]\n\t[--null] [pattern] [file ...]',
  find: 'usage: find [-H | -L | -P] [-EXdsx] [-f path] path ... [expression]\n       find [-H | -L | -P] [-EXdsx] -f path [path ...] [expression]',
  chmod: 'usage:\tchmod [-fhv] [-R [-H | -L | -P]] [-a | +a | =a  [i][# [ n]]] mode|entry file ...\n\tchmod [-fhv] [-R [-H | -L | -P]] [-E | -C | -N | -i | -I] file ...',
  chown: 'usage: chown [-fhnvx] [-R [-H | -L | -P]] owner[:group] file ...\n       chown [-fhnvx] [-R [-H | -L | -P]] :group file ...',
};
const withUsage = (s, name) => [s, MAC_USAGE[name]].filter(Boolean).join('\n');

/* [기준 문장, 맥 문장] */
const MAC_SAYS = [
  // zsh
  [/^zsh: (.+): command not found$/, 'zsh: command not found: $1'],
  [/^zsh: syntax error near unexpected token `(.+)'$/, (m) => `zsh: parse error near \`${m[1] === 'newline' ? '\\n' : m[1]}'`],
  [/^zsh: pwd: (-.): invalid option[^]*$/, 'pwd: bad option: $1'],
  [/^zsh: cd: -.: invalid option/, (m, c) => `cd: no such file or directory: ${c.t.argv[1]}`],
  [/^zsh: cd: too many arguments$/, (m, c) => (c.t.argv.length > 3 ? 'cd: too many arguments' : `cd: string not in pwd: ${c.t.argv[1]}`)],
  [/^zsh: (.+): Is a directory$/, (m, c) => `zsh: ${c.t.name ? 'permission denied' : 'is a directory'}: ${m[1]}`], // 폴더를 실행하려 했을 때와 > 뒤에 폴더를 적었을 때
  [/^zsh: (cd: )?(.+): ([A-Z][a-z ]+)$/, (m) => `${m[1] || 'zsh: '}${m[3].toLowerCase()}: ${m[2]}`],
  // find
  [/^find: missing starting point -- (.)$/, (m) => withUsage(`find: illegal option -- ${m[1]}`, 'find')],
  [/^find: missing argument to `(.+)'$/, 'find: $1: requires additional arguments'],
  [/^find: Unknown argument to -type: (.+)$/, 'find: -type: $1: unknown type'],
  [/^find: Must separate multiple arguments to -type[^]*$/, (m, c) => `find: -type: ${c.t.argv[c.t.argv.indexOf('-type') + 1]}: unknown type`],
  [/^find: (?:invalid -size type|Invalid argument) .*$/, (m, c) => `find: -size: ${c.t.argv[c.t.argv.indexOf('-size') + 1]}: illegal trailing character`],
  [/^find: (?:unknown predicate|paths must precede expression:) `(.+?)'[^]*$/, 'find: $1: unknown primary or operator'],
  // 옵션과 인수를 잘못 적었을 때
  [/^(\w+): invalid option -- '(.)'[^]*$/, (m) => withUsage(`${m[1]}: ${SAYS_INVALID.includes(m[1]) ? 'invalid' : 'illegal'} option -- ${m[2]}`, m[1])],
  [/^(\w+): unrecognized option '(.+)'[^]*$/, (m) => withUsage(SAYS_INVALID.includes(m[1]) ? `${m[1]}: unrecognized option \`${m[2]}'` : `${m[1]}: illegal option -- -`, m[1])],
  [/^(\w+): option '(.+)' doesn't allow an argument[^]*$/, (m) => withUsage(`${m[1]}: option \`${m[2]}' doesn't allow an argument`, m[1])],
  [/^(\w+): option requires an argument -- '(.)'[^]*$/, (m) => withUsage(`${m[1]}: option requires an argument -- ${m[2]}`, m[1])],
  [/^(\w+): missing [^]*$/, (m) => withUsage('', m[1])],
  [/^Usage: grep [^]*$/, () => MAC_USAGE.grep],
  [/^chmod: invalid mode: ‘(.+)’[^]*$/, 'chmod: Invalid file mode: $1'],
  [/^mkdir: invalid mode ‘(.+)’$/, 'mkdir: invalid file mode: $1'],
  [/^(whoami|uname|id|groups): extra operand [^]*$/, (m) => ({ whoami: 'usage: whoami', uname: 'usage: uname [-amnoprsv]' })[m[1]] || 'usage: id [user]\n       id -A\n       id -F [user]\n       id -G [-n] [user]\n       id -M\n       id -P [user]\n       id -g [-nr] [user]\n       id -p [user]\n       id -u [-nr] [user]'],
  [/^du: invalid maximum depth ‘(.+)’[^]*$/, 'du: invalid argument to option d: $1'],
  [/^du: warning: summarizing [^]*$/, 'usage: du [-Aclnx] [-H | -L | -P] [-g | -h | -k | -m] [-a | -s | -d depth] [-B blocksize] [-I mask] [-t threshold] [file ...]'],
  [/^head: invalid number of (line|byte)s: ‘(.+)’$/, 'head: illegal $1 count -- $2'],
  [/^tail: invalid number of (?:lines|bytes): ‘(.+)’$/, 'tail: illegal offset -- $1'],
  [/^find: invalid argument `(.+)' to `(.+)'$/, 'find: $2: $1: illegal time value'],
  [/^find: Expected .* argument to (.+), but got ‘(.+)’$/, 'find: $1: $2: illegal numeric value'],
  [/^find: invalid (user|group) name .* argument to (.+): ‘(.+)’$/, 'find: $2: $3: no such $1'],
  [/^grep: Unmatched \\\{$/, 'grep: braces not balanced'],
  [/^grep: Unmatched \[.*$/, 'grep: brackets ([ ]) not balanced'],
  [/^grep: Unmatched .*$/, 'grep: parentheses not balanced'],
  [/^grep: Trailing backslash$/, 'grep: trailing backslash (\\)'],
  [/^grep: Invalid character class name$/, 'grep: invalid character class'],
  [/^grep: Invalid regular expression$/, 'grep: invalid regular expression'],
  // 파일과 폴더
  [/^ls: cannot open directory '(.+)': (.+)$/, (m) => `ls: ${m[1].split('/').at(-1) || m[1]}: ${m[2]}`],
  [/^mkdir: cannot create directory ‘(.+)\/[^/]+’: (No such file or directory|Not a directory)$/, 'mkdir: $1: $2'],
  [/^cp: -r not specified; omitting directory '(.+)'$/, 'cp: $1 is a directory (not copied).'],
  [/^cp: '(.+)' and '(.+)' are the same file$/, 'cp: $2 and $1 are identical (not copied).'],
  [/^cp: target '(.+)' is not a directory$/, 'cp: $1: Not a directory'],
  [/^mv: target '(.+)' is not a directory$/, 'mv: $1 is not a directory'],
  [/^cp: cannot create regular file '(.+)\/': Not a directory$/, 'cp: directory $1 does not exist'],
  [/^cp: cannot overwrite non-directory '(.+)' with directory '.+'$/, 'cp: $1: Not a directory'],
  [/^cp: cannot overwrite directory '(.+)' with non-directory '(.+)'$/, 'cp: cannot overwrite directory $1 with non-directory $2'],
  [/^mv: failed to access '(.+)': (.+)$/, (m, c) => `mv: rename ${c.t.argv.at(-2)} to ${m[1]}: ${m[2]}`],
  [/^mv: cannot move '(.+)' to '(.+\/)': Not a directory$/, 'mv: rename $1 to $2: No such file or directory'],
  [/^mv: cannot move '(.+)' to '(.+)': Device or resource busy$/, 'mv: rename $1 to $2: Invalid argument'],
  [/^mv: cannot move '(.+)' to '(.+)': (.+)$/, 'mv: rename $1 to $2: $3'],
  [/^rm: cannot remove '(.+)': Is a directory$/, 'rm: $1: is a directory'],
  [/^rm: refusing to remove .*$/, 'rm: "." and ".." may not be removed'],
  [/^rm: it is dangerous [^]*$/, 'rm: "/" may not be removed'],
  [/^touch: setting times of '(.+)': /, 'touch: $1: '],
  [/^head: error reading '(.+)': .*$/, 'head: Error reading $1'],
  [/^tail: error reading .*$/, ''],
  [/^wc: (.+): (.+)$/, (m) => `wc: ${m[1]}: ${m[2] === ERR.EISDIR ? 'read' : 'open'}: ${m[2]}`],
  [/^sort: (?:cannot read|read failed): .+: (.+)$/, 'sort: $1'],
  [/^chmod: changing permissions of '(.+)': (.+)$/, 'chmod: Unable to change file mode on $1: $2'],
  [/^chown: changing ownership of '(.+)': (.+)$/, 'chown: $1: $2'],
  [/^chown: invalid user: ‘([^:]+).*’$/, 'chown: $1: illegal user name'],
  [/^chown: invalid group: ‘[^:]*:(.+)’$/, 'chown: $1: illegal group name'],
  [/^(?:id|groups): ‘(.+)’: (.+)$/, 'id: $1: $2'],
  [/^(ssh: .+): Name or service not known$/, '$1: nodename nor servname provided, or not known'],
  [/^(\w+): (?:cannot|failed to) [a-z ]+ ['‘](.+)['’](?: for reading)?: (.+)$/, '$1: $2: $3'],
  [/^find: ‘(.+)’: (.+)$/, 'find: $1: $2'],
  // 물어볼 때
  [/^(?:cp|mv): overwrite '(.+)'\? $/, 'overwrite $1? (y/n [n]) '],
  [/^rm: descend into directory '(.+)'\? $/, 'examine files in directory $1? '],
  [/^rm: remove write-protected .+ '(.+)'\? $/, (m, c) => { const n = c.fs.get(c.fs.walk(m[1], c.s.cwd, c.who).ino); return `override ${modeText(n).slice(1)}  ${n.own}/${n.grp} for ${m[1]}? `; }],
  [/^rm: remove .+ '(.+)'\? $/, 'remove $1? '],
];

/* ── 해설 ────────────────────────────────────────────────── */

/* 옵션을 이름 앞으로 옮긴 명령: ls docs -l → ls -l docs */
function optionsFirst(t) {
  const words = t.words.map((w) => w.raw);
  const front = [];
  for (let i; (i = words.findIndex((x, k) => k && /^-./.test(x))) > 0;) front.push(...words.splice(i, splitOption(t.name, words[i], DISTROS.mac).some((x) => x.opt?.val && x.value === undefined) ? 2 : 1));
  return [words[0], ...front, ...words.slice(1)].join(' ');
}

/* 맥이라서 리눅스와 달라진 일이 있으면 그 까닭: [ok | info | bad, 제목, 글] */
function macCoach(t) {
  if (t.code === 127 && t.name === '#') return ['bad', '`#` 뒤의 글도 명령으로 읽었어요', '맥의 셸(zsh)은 직접 입력한 줄에서 `#` 뒤를 메모로 보지 않아요. 복사해 온 명령이라면 `#`부터 끝까지 지우고 실행하세요.'];
  const lost = unknownName(t);
  if (aliasOf(lost)) return ['bad', '맥에는 없는 줄임말이에요', `우분투는 \`${lost}\`에 ${josa(ALIAS[lost], '을', '를')} 미리 이어 두었지만, 맥은 그렇지 않아요. \`${ALIAS[lost]}\`라고 그대로 적으면 어디서나 통해요.`];
  if (lost === 'brew') return ['bad', '따로 설치해야 쓸 수 있어요', '`brew`는 맥에서 프로그램을 설치할 때 많이 쓰는 Homebrew의 명령이에요. 맥에 처음부터 들어 있지는 않아서 먼저 설치해야 해요.'];
  if (LINUX_ONLY.includes(lost)) return ['bad', '리눅스에만 있는 명령이에요', `맥에는 ${josa(lost, '이', '가')} 들어 있지 않아요. 환경마다 쓸 수 있는 명령이 다르니, 안내를 따라 할 때는 어느 환경의 설명인지 먼저 확인하세요.`];
  if (t.name === 'exit' && !t.acts.length) return ['ok', '셸을 끝냈어요', '실제 맥에서는 이 창에 더 입력할 수 없어요. 새 창을 열면 홈 폴더에서 다시 시작해요.'];
  if (t.name === 'ssh' && !t.code) return ['ok', `${t.acts[0].to}에 접속했어요`, '맥에서 접속했지만 이제부터는 이 서버의 리눅스 문법을 써요. `uname`으로 확인해 보세요. `exit`를 입력하면 맥으로 돌아가요.'];
  const late = t.walks.find((w) => w.err && /^-./.test(w.path));
  if (late) return ['bad', '옵션을 이름으로 읽었어요', `맥에서는 이름이 한 번 나오면 그 뒤의 \`${late.path}\`도 이름으로 읽어요. \`${optionsFirst(t)}\`처럼 옵션을 먼저 적으면 리눅스와 맥에서 모두 통해요.`];
  if (t.inner) return ['info', '폴더 안의 것만 복사했어요', '맥의 `cp`는 폴더 이름이 `/`로 끝나면 그 안의 것만 복사해요. 리눅스에서는 폴더가 통째로 들어가요. 이름 끝의 `/`를 빼면 어디서나 폴더째 복사돼요.'];
  const loose = t.walks.find((w) => w.loose);
  if (loose) return [t.code ? 'bad' : 'info', '맥은 대소문자가 달라도 같은 이름으로 봐요', `실제 이름은 \`${loose.loose}\`인데, 다르게 적어도 찾았어요. 리눅스 서버에서는 없는 이름이라고 나오니 적힌 그대로 치는 습관이 안전해요.`];
  const why = [
    [/no matches found/, '맞는 이름이 없어서 실행하지 않았어요', '맥의 셸(zsh)은 `*`에 맞는 이름이 하나도 없으면 명령을 아예 실행하지 않아요. 리눅스의 bash는 적은 글자 그대로 명령에 넘겨요.'],
    [/missing starting point/, '찾기 시작할 곳이 빠졌어요', '맥의 `find`에는 시작할 폴더를 꼭 적어야 해요. 지금 폴더라면 `find . -name`처럼 `.`을 적으세요. 이렇게 적으면 리눅스와 맥에서 모두 통해요.'],
    [/unrecognized option '--help'/, '맥의 명령에는 `--help`가 없어요', `실제 맥에서는 \`man ${t.name}\`처럼 \`man\`으로 설명서를 봐요. 여기서는 터미널에 나온 안내를 보세요.`],
    [/unrecognized option/, '맥에는 없는 옵션이에요', '`--`로 시작하는 긴 옵션은 대부분 리눅스에서만 통해요. `-a`처럼 한 글자로 된 옵션을 쓰면 어디서나 통해요.'],
  ].find(([re]) => re.test(t.err));
  return why && ['bad', ...why.slice(1)];
}
