// 명령이 실패하거나 일부만 했을 때의 출력, 종료 상태, 남은 파일을 함께 확인한다. test.mjs가 불러 쓴다.
// 기대값은 우분투 26.04(WSL)에서 GNU coreutils 9.7 · grep 3.12 · findutils 4.10을 같은 파일로 실행해 받은 것이다.
// 버전마다 다른 줄은 coreutils의 NEWS와 검증 보고서의 실측(우분투 24.04, RHEL 9)을 따랐다.

export default function testEngine({ app, check, run }) {
  const { CMDS, CMD_GROUPS, DISTROS, Fs, Lesson, Shell, coach, courseOn } = app;
  /* 실측할 때와 같은 폴더에서 시작한다. report.txt가 memo.txt보다 새것이다. */
  function start(os) {
    const course = courseOn('basic', os);
    const w = Lesson.start(course, course.free, {});
    const host = Shell.host(w);
    const mac = !!DISTROS[os].mac;
    host.fs = Fs.build({
      [mac ? 'Users' : 'home']: { user: { 'memo.txt': { $text: 'ORIGINAL\n', ago: 3 }, 'report.txt': 'DELTA\n', docs: { 'a.TXT': 'hello\n' }, box: {} } },
      data: {}, etc: {}, tmp: { $kids: {}, mode: 0o1777 },
    }, 'user', DISTROS[os]);
    Shell.sess(w).cwd = host.fs.at(Shell.home(host, 'user')).ino;
    return w;
  }
  /* [환경, 입력, 화면에 나온 글, 종료 상태, 받을 답]. 글은 문자열이면 똑같아야 하고, 정규식이면 맞아야 한다. */
  const rows = (list) => list.forEach(([ids, line, want, code = 0, io]) => ids.split(' ').forEach((os) => {
    const r = run(start(os), line, io);
    const text = r.text + (r.need ? `[${r.need}]` : '');
    check(`${os} · ${line}`, want instanceof RegExp ? want.test(text) || text : text, want instanceof RegExp || want);
    if (code !== null) check(`${os} · ${line} · 종료 상태`, r.code, code);
    if (!r.need) check(`${os} · ${line} · 해설`, !!coach(r)?.text, true);
  }));
  const BOTH = 'ubuntu24 rhel9';
  const NO = { answers: ['n'] };
  const YES = { answers: ['y'] };
  const warn = 'cp: warning: behavior of -n is non-portable and may change in future; use --update=none instead\n';
  const words = (cmd, value, ...list) => `${cmd}: invalid argument ‘${value}’ for ‘--update’\nValid arguments are:\n${list.map((x) => `  - ‘${x}’\n`).join('')}Try '${cmd} --help' for more information.\n`;

  /* ── 표준 입력 ── */
  rows([
    [BOTH, 'cat < docs', 'cat: -: Is a directory\n', 1],
    [BOTH, 'head < docs', "head: error reading 'standard input': Is a directory\n", 1],
    [BOTH, 'tail < docs', "tail: error reading 'standard input': Is a directory\n", 1],
    [BOTH, 'grep a < docs', 'grep: (standard input): Is a directory\n', 2],
    [BOTH, 'sort < docs', 'sort: read failed: -: Is a directory\n', 2],
    [BOTH, 'echo ok < docs', 'ok\n'],
    [BOTH, 'echo hi | cat - -', 'hi\n'],
    [BOTH, 'echo cat > a.sh; echo hi | bash a.sh', 'hi\n'],
    [BOTH, "echo 'cat; cat' > a.sh; echo hi | bash a.sh", 'hi\n'],
    [BOTH, 'echo y | rm -i memo.txt; cat memo.txt', "rm: remove regular file 'memo.txt'? cat: memo.txt: No such file or directory\n", 1],
    [BOTH, 'echo n | rm -i memo.txt; cat memo.txt', "rm: remove regular file 'memo.txt'? ORIGINAL\n"],
    [BOTH, 'echo hi > new/', /new\/: Is a directory\n$/, 1],
    [BOTH, 'touch new/', "touch: setting times of 'new/': No such file or directory\n", 1],
  ]);

  /* ── 하위 셸, 스크립트, exit ── */
  rows([
    [BOTH, 'cd /data | cat; pwd', '/home/user\n'],
    [BOTH, 'echo x | cd /data; pwd', '/home/user\n'],
    ['mac', 'cd /data | cat; pwd', '/Users/user\n'],
    ['mac', 'echo x | cd /data; pwd', '/data\n'], // zsh는 마지막 명령을 지금 셸에서 실행한다
    [BOTH, "echo 'whoami; echo $USER $HOME; touch /tmp/r' > a.sh; sudo bash a.sh; ls -l /tmp", /^root\nroot \/root\ntotal 0\n-rw-r--r--\.? 1 root root /],
    [BOTH, 'sudo touch /tmp/r; ls -l /tmp', /^total 0\n-rw-r--r--\.? 1 root root /],
    [BOTH, "echo 'echo before; exit 7; echo after' > a.sh; bash a.sh; echo $?", 'before\n7\n'],
    [BOTH, 'echo "exit 7" > a.sh; bash a.sh && echo passed', '', 7],
    [BOTH, 'echo > a.sh; cat nope; bash a.sh; echo $?', 'cat: nope: No such file or directory\n0\n'],
    [BOTH, 'exit 3 | cat; echo $?', '0\n'],
    [BOTH, 'exit 7; echo no', /^(exit|logout)\n$/, 7],
    [BOTH, 'exit 300', /^(exit|logout)\n$/, 44],
    [BOTH, 'exit abc', /exit: abc: numeric argument required\n$/, 2],
    [BOTH, 'exit 1 2; echo still $?', /exit: too many arguments\nstill 1\n$/],
    ['ubuntu24', 'logout', "bash: logout: not login shell: use `exit'\n", 1],
    [BOTH, 'echo [$NOPE] $LOGNAME', '[] user\n'],
    [BOTH, 'echo $PATH', /실제 셸에 값이 있는 변수/, 1],
  ]);
  const left = run(start('ubuntu24'), ['exit; echo no']);
  check('exit는 셸을 끝냈다고 알린다', left.closed, true);
  const ops = (lines) => { const c = courseOn('ops', 'rhel9'); return run(Lesson.start(c, c.free, {}), lines); };
  const user = ops(['whoami']).text.trim();
  for (const [lines, want, host] of [
    [['ssh dev01', 'exit 4', 'echo $? $HOSTNAME'], '4 prod01\n', 'prod01'],
    [['ssh root@dev01'], 'root@dev01: Permission denied (publickey,password).\n', 'prod01'],
    [[`ssh ${user}@dev01`, 'hostname'], 'dev01\n', 'dev01'],
  ]) { const r = ops(lines); check(lines.join(' ; '), r.text, want); check(`${lines.join(' ; ')} · 있는 곳`, Shell.sess(r.world).host, host); }
  for (const line of ['ssh dev01 hostname', 'ssh dev01 | cat', 'echo hi | ssh dev01']) { const r = ops(line); check(`${line} · 제한이라고 알리고 자리를 지킨다`, [!!r.sim, Shell.sess(r.world).host].join(), 'true,prod01'); }
  check('ssh 뒤에 이어 적은 명령은 접속한 서버에서 실행하지 않는다', /hostname|dev01\n$/.test(ops('ssh dev01; hostname').text), false);

  /* ── cp와 mv ── */
  rows([
    [BOTH, 'chmod 444 report.txt; cp memo.txt report.txt; cat report.txt', "cp: cannot create regular file 'report.txt': Permission denied\nDELTA\n"],
    [BOTH, 'chmod 444 report.txt; cp -fv memo.txt report.txt; cat report.txt', "'memo.txt' -> 'report.txt'\nremoved 'report.txt'\nORIGINAL\n"],
    [BOTH, 'chmod 600 memo.txt; cp -p memo.txt report.txt; ls -l report.txt', /^-rw-------/],
    [BOTH, 'chmod 700 docs; mkdir box/docs; cp -a docs box; ls -ld box/docs', /^drwx------/],
    ['ubuntu24 ubuntu26 debian13', 'cp -n memo.txt report.txt; echo $?; cat report.txt', `${warn}0\nDELTA\n`],
    ['rhel9 rhel10 debian12 centos7', 'cp -n memo.txt report.txt; echo $?; cat report.txt', '0\nDELTA\n'],
    ['ubuntu24', 'mv -n memo.txt report.txt; echo $?; cat memo.txt report.txt', "mv: not replacing 'report.txt'\n1\nORIGINAL\nDELTA\n"],
    ['ubuntu26 debian12 debian13 rhel9 rhel10 mac', 'mv -n memo.txt report.txt; echo $?; cat memo.txt report.txt', '0\nORIGINAL\nDELTA\n'],
    ['ubuntu24 rhel10', 'cp -i memo.txt report.txt', "cp: overwrite 'report.txt'? ", 1, NO],
    ['rhel9 debian12', 'cp -i memo.txt report.txt', "cp: overwrite 'report.txt'? ", 0, NO],
    ['rhel9', 'cp -ni memo.txt report.txt; cat report.txt', "cp: overwrite 'report.txt'? ORIGINAL\n", 0, YES],
    ['rhel9', 'cp -in memo.txt report.txt; cat report.txt', 'DELTA\n'],
    ['rhel9 mac', 'mv -if memo.txt report.txt; cat report.txt', 'ORIGINAL\n'],
    ['rhel9', 'mv -fi memo.txt report.txt', "mv: overwrite 'report.txt'? [ask]", null],
    ['ubuntu24 rhel10', 'cp --update=none memo.txt report.txt; echo $?; cat report.txt', '0\nDELTA\n'],
    ['ubuntu24', 'cp --update=all memo.txt report.txt; cat report.txt', 'ORIGINAL\n'],
    ['ubuntu24', 'cp --update=older memo.txt report.txt; cat report.txt', 'DELTA\n'],
    ['ubuntu24', 'cp --update=none-fail memo.txt report.txt', words('cp', 'none-fail', 'all', 'none', 'older'), 1],
    ['ubuntu26', 'cp --update=none-fail memo.txt report.txt', "cp: not replacing 'report.txt'\n", 1],
    ['ubuntu26', 'mv --update=abc memo.txt report.txt', words('mv', 'abc', 'all', 'none', 'none-fail', 'older'), 1],
    ['rhel9 debian12', 'cp --update=none memo.txt report.txt', "cp: option '--update' doesn't allow an argument\nTry 'cp --help' for more information.\n", 1],
    [BOTH, 'cp -r docs/. box; ls box', 'a.TXT\n'],
    [BOTH, 'mv docs/. box', "mv: cannot move 'docs/.' to 'box/.': Device or resource busy\n", 1],
    [BOTH, 'echo a > /tmp/a; sudo chown root /tmp/a; touch /tmp/b; mv /tmp/b /tmp/a; cat /tmp/a', "mv: cannot move '/tmp/b' to '/tmp/a': Operation not permitted\na\n"],
    ['rhel9', 'mkdir box/docs; echo old > box/docs/a.TXT; echo b > docs/b; cp -rn docs box; cat box/docs/*', 'old\nb\n'],
  ]);

  /* ── 폴더에 r만 있고 x가 없을 때 ── */
  rows([
    [BOTH, 'chmod 400 docs; ls docs', "ls: cannot access 'docs/a.TXT': Permission denied\na.TXT\n", 1],
    [BOTH, 'chmod 400 docs; ls docs | cat', 'a.TXT\n'],
    [BOTH, 'chmod 400 docs; ls -l docs', "ls: cannot access 'docs/a.TXT': Permission denied\ntotal 0\n-????????? ? ? ? ?            ? a.TXT\n", 1],
    [BOTH, 'chmod 400 docs; ls docs/a.TXT', "ls: cannot access 'docs/a.TXT': Permission denied\n", 2],
    [BOTH, 'chmod 400 docs; grep -r h docs', 'grep: docs/a.TXT: Permission denied\n', 2],
    [BOTH, 'chmod 400 docs; find docs', 'docs\ndocs/a.TXT\n'],
    [BOTH, 'chmod 400 docs; du docs', "du: cannot access 'docs/a.TXT': Permission denied\n4\tdocs\n", 1],
    [BOTH, 'chmod 400 docs; cp -r docs new; chmod 700 new; ls -A new', "cp: cannot stat 'docs/a.TXT': Permission denied\n"],
    [BOTH, 'chmod 400 docs; rm -r docs', "rm: cannot remove 'docs/a.TXT': Permission denied\n", 1],
    [BOTH, 'chmod -R 640 docs', "chmod: cannot access 'docs/a.TXT': Permission denied\n", 1],
    [BOTH, 'chmod -R 200 docs', "chmod: cannot read directory 'docs': Permission denied\n", 1],
    ['ubuntu26', 'chmod -R 200 docs', "chmod: cannot access 'docs': Permission denied\n", 1],
    [BOTH, 'chmod 444 memo.txt; touch memo.txt', ''],
    [BOTH, 'rmdir box/.; ls -d box', "rmdir: failed to remove 'box/.': Invalid argument\nbox\n"],
  ]);

  /* ── 옵션에 붙인 값 ── */
  rows([
    [BOTH, 'ls --all=foo memo.txt', "ls: option '--all' doesn't allow an argument\nTry 'ls --help' for more information.\n", 2],
    [BOTH, 'grep --count=3 a memo.txt', "grep: option '--count' doesn't allow an argument\nUsage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.\n", 2],
    ['ubuntu26', 'cat --number=1 memo.txt', "error: unexpected value '1' for '--number' found; no more were expected\n\nUsage: cat [OPTION]... [FILE]...\n\nFor more information, try '--help'.\n", 1],
  ]);

  /* ── 숫자와 바이트 ── */
  rows([
    [BOTH, 'wc -L /no1 /no2', 'wc: /no1: No such file or directory\nwc: /no2: No such file or directory\n0 total\n', 1],
    [BOTH, 'wc docs memo.txt', 'wc: docs: Is a directory\n      0       0       0 docs\n      1       1       9 memo.txt\n      1       1       9 total\n', 1],
    ['mac', 'wc -l docs', 'wc: docs: read: Is a directory\n', 1],
    [BOTH, 'echo hi | wc -l - -', '      1 -\n      0 -\n      1 total\n'],
    [BOTH, 'echo beta | wc -l -', '1 -\n'],
    [BOTH, 'echo 😀 | wc -L', '2\n'],
    [BOTH, 'echo 가 | head -c 1 | wc -c', '1\n'],
    [BOTH, 'echo 가 | tail -c 2 | wc -c', '2\n'],
    [BOTH, 'echo 가 > a; head -c 2 a > b; tail -c +3 a >> b; cat b', '가\n'], // 나누었다가 이어 붙이면 원래대로
    [BOTH, 'head -c 1 -n 2 memo.txt', 'ORIGINAL\n'],
    [BOTH, 'head -n 2 -c 1 memo.txt', 'O'],
    ['mac', 'head -c 1 -n 2 memo.txt', "head: can't combine line and byte counts\n", 1],
    [BOTH, 'head -n 1k memo.txt', 'ORIGINAL\n'],
    [BOTH, 'head -n x memo.txt', 'head: invalid number of lines: ‘x’\n', 1],
    [BOTH, 'head -n 0 docs', ''],
    [BOTH, 'tail -n 0 nope', ''],
    [BOTH, 'tail -n 1 docs memo.txt', "==> docs <==\ntail: error reading 'docs': Is a directory\n\n==> memo.txt <==\nORIGINAL\n", 1],
    [BOTH, 'cat memo.txt /nope report.txt', 'ORIGINAL\ncat: /nope: No such file or directory\nDELTA\n', 1],
    [BOTH, "echo -e '1000M\\n1G\\n1200M\\n2K\\n900\\n-1K\\n-2G' | sort -h", '-2G\n-1K\n900\n2K\n1000M\n1200M\n1G\n'],
    [BOTH, 'sort -n -h memo.txt', "sort: options '-hn' are incompatible\n", 2],
  ]);

  /* ── echo ── */
  rows([
    [BOTH, "echo -e -E 'a\\nb'", 'a\\nb\n'],
    [BOTH, "echo -e 'hi\\cbye'", 'hi'],
    [BOTH, "echo -e '\\x41\\0102'", 'AB\n'],
    [BOTH, "echo -e '\\0352\\0260\\0200'", '가\n'],
    [BOTH, 'echo "echo -e hi" > a.sh; bash a.sh', 'hi\n'],
    ['ubuntu24 debian12', 'echo "echo -e hi" > a.sh; sh a.sh', '-e hi\n'],
    ['rhel9 mac', 'echo "echo -e hi" > a.sh; sh a.sh', 'hi\n'],
    ['ubuntu24', 'sh nope', 'sh: 0: cannot open nope: No such file\n', 2],
    ['rhel9', 'sh nope', 'sh: nope: No such file or directory\n', 127],
  ]);

  /* ── grep ── */
  rows([
    [BOTH, "echo ab | grep -Eo 'a|ab'", 'ab\n'],
    [BOTH, "echo 123 | grep '[[:digit:]]'", '123\n'],
    [BOTH, "echo 123 | grep '[:digit:]'", 'grep: character class syntax is [[:space:]], not [:space:]\n', 2],
    [BOTH, 'echo 가방 | grep -w 가', '', 1],
    [BOTH, 'echo 가 방 | grep -w 가', '가 방\n'],
    [BOTH, 'echo -1 | grep -- -1', '-1\n'],
    [BOTH, 'grep -E -F A memo.txt', 'grep: conflicting matchers specified\n', 2],
    [BOTH, 'grep -r A memo.txt', 'ORIGINAL\n'],
    [BOTH, 'grep -r h docs memo.txt', 'docs/a.TXT:hello\n'],
    [BOTH, 'grep -H -h A memo.txt', 'ORIGINAL\n'],
    [BOTH, 'grep -q A memo.txt nope', ''],
    [BOTH, 'grep -q Z memo.txt nope', 'grep: nope: No such file or directory\n', 2],
    [BOTH, "echo 'x*a' | grep '*a'", 'x*a\n'],
    [BOTH, "echo '(a' | grep -E '(a'", 'grep: Unmatched ( or \\(\n', 2],
    [BOTH, "echo abab | grep '\\(ab\\)\\{2\\}'", 'abab\n'],
    [BOTH, "echo abab | grep -E '(a)(b)\\1\\2'", 'abab\n'],
    [BOTH, 'echo hi | grep -c hi - memo.txt', '(standard input):1\nmemo.txt:0\n'],
  ]);

  /* ── find, du, df ── */
  rows([
    [BOTH, "find . -user 1000 -name '*.txt'", './memo.txt\n./report.txt\n'],
    [BOTH, 'find . -user 77777', ''],
    [BOTH, 'find . -size 1 -name memo.txt', './memo.txt\n'],
    [BOTH, 'find . -size 1x', "find: invalid -size type `x'\n", 1],
    [BOTH, 'find . -type f docs', "find: paths must precede expression: `docs'\nfind: possible unquoted pattern after predicate `-type'?\n", 1],
    [BOTH, 'find docs -type f,d', 'docs\ndocs/a.TXT\n'],
    [BOTH, 'find . -type l', ''],
    [BOTH, 'du -d abc', "du: invalid maximum depth ‘abc’\nTry 'du --help' for more information.\n", 1],
    [BOTH, 'du -s -d 1', "du: warning: summarizing conflicts with --max-depth=1\nTry 'du --help' for more information.\n", 1],
    ['ubuntu26', 'du -s -d 1', 'du: summarizing conflicts with --max-depth=1\n', 1],
    ['ubuntu24', 'du -d -1 docs', '8\tdocs\n'],
    ['rhel9', 'du -d -1 docs', /^du: invalid maximum depth ‘-1’\n/, 1],
    [BOTH, 'du -s docs docs', '8\tdocs\n'],
    [BOTH, 'df nope', 'df: nope: No such file or directory\n', 1],
  ]);
  check('df는 적은 경로가 들어 있는 디스크만 보여준다', ops('df /app/data | wc -l').text, '2\n');
  check('df는 적은 경로가 들어 있는 디스크만 보여준다 · 디스크', /\/app\n$/.test(ops('df /app/data').text), true);
  check('wc -c는 연습용 파일의 정해 둔 크기를 보여준다', /^9\d{9} /.test(ops(['sudo -l', 'wc -c /app/data/products.db']).text) || ops('wc -c /app/data/products.db').text, true);

  /* ── 계정과 권한 ── */
  rows([
    [BOTH, 'whoami extra', "whoami: extra operand ‘extra’\nTry 'whoami --help' for more information.\n", 1],
    [BOTH, 'uname extra', "uname: extra operand ‘extra’\nTry 'uname --help' for more information.\n", 1],
    ['ubuntu26', 'whoami extra', "error: unexpected argument 'extra' found\n\nUsage: whoami\n\nFor more information, try '--help'.\n", 1],
    [BOTH, 'id -un 0 root', 'root\nroot\n'],
    ['centos7 rhel8', 'id -un root root', /^id: extra operand ‘root’\n/, 1],
    [BOTH, 'groups nouser root', 'groups: ‘nouser’: no such user\nroot : root\n', 1],
    ['ubuntu24', 'mkdir -m u=rwx new; ls -ld new', /^drwxrwxrwx/],
    ['rhel9', 'mkdir -m u=rwx new; ls -ld new', /^drwxr-xr-x/],
    [BOTH, 'chmod 604 memo.txt; chmod g=o memo.txt; ls -l memo.txt', /^-rw-r--r--/],
    [BOTH, 'chmod u+x-w memo.txt; ls -l memo.txt', /^-r-x/],
    [BOTH, 'chmod 00640 memo.txt; ls -l memo.txt', /^-rw-r-----/],
    [BOTH, 'chmod 12345 memo.txt', "chmod: invalid mode: ‘12345’\nTry 'chmod --help' for more information.\n", 1],
    [BOTH, 'chown -v : memo.txt', "ownership of 'memo.txt' retained\n"],
    [BOTH, 'chown -v :user memo.txt', "ownership of 'memo.txt' retained as user:user\n"],
    [BOTH, 'chown -v root memo.txt', "chown: changing ownership of 'memo.txt': Operation not permitted\nfailed to change ownership of 'memo.txt' from user to root\n", 1],
    [BOTH, 'sudo chown -v 0:0 memo.txt; ls -l memo.txt', /^changed ownership of 'memo.txt' from user:user to 0:0\n.* root root /],
    [BOTH, 'sudo chown 4321 memo.txt; ls -l memo.txt', / 1 4321 user /],
    [BOTH, 'rm -if memo.txt; ls', 'box  docs  report.txt\n'],
    [BOTH, 'cd docs; cd ../box; cd -', '/home/user/docs\n'],
    [BOTH, 'history -1', /^bash: history: -1: invalid option\n/, 2],
    [BOTH, 'help ls', /^bash: help: no help topics match `ls'\./, 1],
  ]);
  /* ── 버전마다 있고 없는 옵션 ── */
  rows([
    ['rhel9 ubuntu22', 'ls --zero', "ls: unrecognized option '--zero'\nTry 'ls --help' for more information.\n", 2],
    ['rhel9 debian12', 'wc --total=never memo.txt', "wc: unrecognized option '--total=never'\nTry 'wc --help' for more information.\n", 1],
    ['rhel9', 'find -files0-from a', /^find: unknown predicate `-files0-from'/, 1],
    ['ubuntu26', 'grep -u a memo.txt', /^grep: invalid option -- 'u'\n/, 2],
    ['ubuntu24 debian12', 'sh -k a.sh', 'sh: 0: Illegal option -k\n', 2],
    ['ubuntu24', 'sh --posix a.sh', 'sh: 0: Illegal option --\n', 2],
    ['rhel9', 'less --wordwrap memo.txt', 'There is no wordwrap option ("less --help" for help)\n'],
    [BOTH, 'ls -C memo.txt report.txt | cat', 'memo.txt  report.txt\n'],
    ['mac', 'ls -1C', /^box/],
  ]);
  const limited = (os, line) => !!run(start(os), line).sim;
  check('있는 버전에서는 뜻을 알려 준다', [limited('ubuntu24', 'ls --zero'), limited('debian13', 'wc --total=never memo.txt'), limited('ubuntu24', 'grep -u a memo.txt'), limited('rhel9', 'sh -k a.sh'), limited('debian13', 'less --wordwrap memo.txt')].join(), 'true,true,true,true,true');
  check('다른 버전에만 있는 옵션이라고 알려 준다', coach(run(start('rhel9'), 'ls --zero')).title, '이 환경에는 없는 옵션이에요');

  /* ── 해설이 실제 결과와 맞는가: [입력, 해설에 있어야 할 글] ── */
  for (const [line, want] of [
    ['mkdir -p docs', /이미 있는 폴더예요/], ['mkdir -p docs new', /\/new` 폴더가 생겼어요/], ['history 0', /기록은 그대로/], ['history -c', /기록을 지웠어요/],
    ['echo -n abc > n.txt; wc -l n.txt', /줄바꿈 없이 끝난/], ['wc -l memo.txt', /줄 수예요\.$/], ['cat', /Ctrl\+D/],
    ['grep -A 1 blah memo.txt', /`blah`와 맞는 줄이 없어서/], ['grep original memo.txt', /`-i`/], ['grep -w orig memo.txt', /`orig`와 맞는 줄이 없어서/], ['grep -m 0 ORIG memo.txt', /`ORIG`와 맞는 줄이/],
    ['echo a | grep -v -c a', /`-v`로 빼고 나니 `0`/], ['touch e; grep a e', /들어온 줄이 하나도 없어서/], ['tail -f memo.txt | grep nope', /지켜보고 있어요.*맞는 줄만/],
  ]) { const said = Object.values(coach(run(start('ubuntu24'), line))).join(' | '); check(`해설 · ${line}`, want.test(said) || said, true); }
  check('지켜보면서 거를 때 끝이 있어야 하는 옵션은 제한한다', ['-c', '-m1', '-l', '--quiet', '-n', '-iA1'].map((o) => limited('ubuntu24', `tail -f memo.txt | grep ${o} O`)).join(), 'true,true,true,true,false,false');
  check('안내판에 빠진 명령이 없다', Object.values(CMD_GROUPS).flat().sort().join(), Object.keys(CMDS).sort().join());

  check('특수 권한은 제한이라고 알린다', ['chmod 4755 a', 'chmod u+s a', 'chmod g+w,+t a', 'mkdir -m 1777 a'].map((line) => !!run(start('rhel9'), line).sim).join(), 'true,true,true,true');
}
