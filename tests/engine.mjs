// 명령이 실패하거나 일부만 했을 때의 출력, 종료 상태, 남은 파일을 함께 확인한다. test.mjs가 불러 쓴다.
// 기대값은 우분투 26.04(WSL)에서 GNU coreutils 9.7 · grep 3.12 · findutils 4.10을 같은 파일로 실행해 받은 것이다.
// 버전마다 다른 줄은 coreutils의 NEWS와 검증 보고서의 실측(우분투 24.04, RHEL 9)을 따랐다.

export default function testEngine({ app, check, run }) {
  const { DISTROS, Fs, Lesson, Shell, coach, courseOn } = app;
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
}
