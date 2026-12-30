// 리눅스의 종류와 버전마다 달라지는 것을 확인한다. test.mjs가 불러 쓴다.
// 기대값의 출처와, 실제로 돌려 보지 못한 문장은 README.md의 '알아 둘 점'에 적어 두었다.

export default function testDistros({ app, check, run }) {
  const { COURSES, DISTROS, OS_KINDS, Lesson, Shell, coach, courseOn, lineWords, osOf, outWords, sourceOf } = app;
  const start = (os, id = 'basic') => { const course = courseOn(id, os); return Lesson.start(course, course.free, {}); };
  const all = Object.keys(DISTROS);
  const text = (os, line, io) => run(start(os), line, io).text;
  /* { id: 기대값 }. 적지 않은 환경은 확인하지 않는다 */
  const each = (line, want, io) => Object.entries(want).forEach(([ids, w]) => ids.split(' ').forEach((os) => {
    const got = text(os, line, io);
    check(`${DISTROS[os].name} · ${[line].flat().join(' ; ')}`, w instanceof RegExp ? w.test(got) || got : got, w instanceof RegExp || w);
  }));
  const [UBUNTU, DEBIAN, RHEL] = ['Ubuntu', 'Debian', 'rhel'].map((x) => all.filter((os) => [DISTROS[os].kind, DISTROS[os].family].includes(x)).join(' '));

  check('환경의 id는 겹치지 않는다', all.length, OS_KINDS.flatMap((k) => k.versions).length);
  for (const [id, course] of Object.entries(COURSES)) {
    check(`${id} · 고르지 않으면 여는 환경`, osOf(Shell.host(start('', id))).id, id === 'ops' ? 'rhel9' : 'ubuntu24');
    check(`${id} · 그 환경으로 여는 이유가 있다`, !!DISTROS[course.os].best, true);
  }
  for (const os of all) {
    const d = DISTROS[os];
    for (const key of ['kind', 'about', 'tint', 'family', 'pkg', 'admin', 'host', 'umask', 'home', 'kernel', 'says']) check(`${os}에 ${key}가 있다`, d[key] === undefined, false);
    if (d.mac) continue;
    check(`${d.name} · os-release에 종류와 버전이 있다`, text(os, 'cat /etc/os-release').includes(`VERSION_ID="${d.ver}`), true);
    check(`${d.name} · 셸이 우분투가 아니면 이름을 붙인다`, text(os, 'lss'), `${d.kind === 'Ubuntu' ? '' : 'bash: '}lss: command not found\n`);
  }

  // 종류와 버전, 커널
  each('cat /etc/redhat-release', { rhel9: 'Red Hat Enterprise Linux release 9.9 (Plow)\n', rocky8: 'Rocky Linux release 8.10 (Green Obsidian)\n', centos7: 'CentOS Linux release 7.9.2009 (Core)\n', [UBUNTU]: 'cat: /etc/redhat-release: No such file or directory\n' });
  each('uname -r', { ubuntu24: '6.8.0-45-generic\n', debian12: '6.1.0-18-amd64\n', rhel8: '4.18.0-553.el8_10.x86_64\n', centos7: '3.10.0-1160.el7.x86_64\n' });
  each('uname -a', { ubuntu24: / x86_64 x86_64 x86_64 GNU\/Linux\n$/, 'ubuntu26 debian13 debian12 rhel10 rocky10': /[^4] x86_64 GNU\/Linux\n$/, 'rhel9 rhel8 centos7': / x86_64 x86_64 x86_64 GNU\/Linux\n$/ });
  each('uname -p', { ubuntu24: 'x86_64\n', debian12: 'unknown\n' });
  // 줄임말, 계정, 새로 만들 때의 권한
  each('ll memo.txt', { [`${UBUNTU} ${RHEL}`]: /^-rw.* memo\.txt\n$/, [DEBIAN]: 'bash: ll: command not found\n' });
  each('ll', { [UBUNTU]: / \.bashrc\n/, [RHEL]: /^total \d+\n(?!.* \.)/ });
  each('la', { [RHEL]: 'bash: la: command not found\n' });
  each('groups', { [`${UBUNTU} ${DEBIAN}`]: 'user sudo team\n', [RHEL]: 'user wheel team\n' });
  each('id', { [UBUNTU]: /team\)\n$/, 'rhel9 centos7 amazon2023': / context=unconfined_u:unconfined_r:unconfined_t:s0-s0:c0\.c1023\n$/, amazon2: /team\)\n$/ });
  each(['touch new.txt', 'ls -l new.txt'], { [`${UBUNTU} debian13`]: /^-rw-rw-r-- /, debian12: /^-rw-r--r-- /, 'rhel10 rhel9 rocky9': /^-rw-r--r--\. /, 'rhel8 rocky8 centos7': /^-rw-rw-r--\. /, amazon2: /^-rw-rw-r-- / });
  each('ls -ld /home/user', { [UBUNTU]: /^drwxr-x--- /, [`${DEBIAN} amazon2`]: /^drwx------ /, rhel9: /^drwx------\. / });
  each('ls docs', { 'ubuntu24 rhel9 rhel8': /'to do\.txt'/, 'centos7 amazon2': /[^']to do\.txt\n$/ });
  // 프로그램을 설치하는 명령
  for (const os of all) {
    const { pkg, family, mac, name } = DISTROS[os];
    for (const cmd of ['apt', 'dnf', 'yum']) {
      const here = cmd === pkg || (cmd === 'yum' && family === 'rhel');
      const r = Shell.run(start(os), `${cmd} install git`);
      check(`${name} · ${cmd}가 ${here ? '있다' : '없다'}`, here ? !!r.sim : /command not found/.test(r.out.map((o) => o.s).join('')), true);
      if (!here) check(`${name} · 없는 ${cmd}의 해설`, mac ? coach(r).title : coach(r).text.includes(`\`${pkg}\``) || coach(r).text, mac ? '리눅스에만 있는 명령이에요' : true);
    }
  }
  check('데비안에 없는 ll의 해설', /`ls -l`이라고/.test(coach(Shell.run(start('debian12'), 'll')).text) || coach(Shell.run(start('debian12'), 'll')).text, true);

  // 오류 문장
  each('cat nope', { [`${UBUNTU} ${DEBIAN} ${RHEL}`]: 'cat: nope: No such file or directory\n' });
  each('ls nope', { 'ubuntu26 ubuntu24 rhel8': "ls: cannot access 'nope': No such file or directory\n", 'centos7 amazon2': 'ls: cannot access nope: No such file or directory\n' });
  each('rm docs', { 'ubuntu26 ubuntu24 rhel8': "rm: cannot remove 'docs': Is a directory\n", 'centos7 amazon2': 'rm: cannot remove ‘docs’: Is a directory\n' });
  each('cp docs x', { 'ubuntu26 ubuntu24 rhel8': "cp: -r not specified; omitting directory 'docs'\n", 'centos7 amazon2': 'cp: omitting directory ‘docs’\n' });
  each('cp memo.txt report.txt nope', { 'ubuntu26 ubuntu24 debian12 rhel10': "cp: target 'nope': No such file or directory\n", 'ubuntu22 rhel9 rhel8': "cp: target 'nope' is not a directory\n", centos7: 'cp: target ‘nope’ is not a directory\n' });
  each('ls -Y', { ubuntu24: "ls: invalid option -- 'Y'\nTry 'ls --help' for more information.\n", ubuntu26: "error: unexpected argument '-Y' found\n\n  tip: to pass '-Y' as a value, use '-- -Y'\n\nUsage: ls [OPTION]... [FILE]...\n\nFor more information, try '--help'.\n" });
  each('mkdir docs', { ubuntu26: 'mkdir: docs: File exists\n', ubuntu24: 'mkdir: cannot create directory ‘docs’: File exists\n' });
  each('chmod 999 memo.txt', { ubuntu26: 'chmod: invalid digit found in string\n', ubuntu24: "chmod: invalid mode: ‘999’\nTry 'chmod --help' for more information.\n" });
  each('mkdir', { ubuntu26: /^error: the following required arguments were not provided:\n  <dirs>\.\.\.\n\nUsage: mkdir /, ubuntu24: "mkdir: missing operand\nTry 'mkdir --help' for more information.\n" });
  each('sudo nope', { ubuntu26: "sudo: 'nope': command not found\n", 'ubuntu24 rhel9': 'sudo: nope: command not found\n' });
  each(['rm -r docs', 'rmdir -v notes 2>&1', 'mkdir -v box'], { ubuntu24: "mkdir: created directory 'box'\n", centos7: 'mkdir: created directory ‘box’\n' });
  each(['chmod -v 600 memo.txt'], { ubuntu24: "mode of 'memo.txt' changed from 0664 (rw-rw-r--) to 0600 (rw-------)\n", centos7: 'mode of ‘memo.txt’ changed from 0664 (rw-rw-r--) to 0600 (rw-------)\n' });
  // 관리자가 될 수 없는 계정: 버전마다 문장이 다르다
  for (const [os, want] of [['ubuntu26', "sudo: I'm sorry ops. I'm afraid I can't do that.\n"], ['ubuntu24', 'ops is not in the sudoers file.\n'], ['rhel9', 'ops is not in the sudoers file.\n'], ['rhel8', 'ops is not in the sudoers file.  This incident will be reported.\n']]) check(`${DISTROS[os].name} · 권한이 없는 계정의 sudo`, run(start(os, 'ops'), 'sudo ls').text, want);
  // 파일로 보낸 오류도 그 환경의 문장이다
  each(['ls nope 2> err.txt', 'cat err.txt'], { centos7: 'ls: cannot access nope: No such file or directory\n' });

  /* 자유 실습의 비교 목록에 적은 대로 되는가 */
  const { mac: _, ...rest } = DISTROS;
  const who = { 리눅스: Object.keys(rest), 맥: ['mac'], 우분투: UBUNTU.split(' '), 데비안: DEBIAN.split(' '), '레드햇 계열': RHEL.split(' ') };
  const vary = {
    'cat /etc/os-release': { 리눅스: (r, d) => r.text.includes(`VERSION_ID="${d.ver}`), 맥: (r) => r.code === 1 },
    ll: { 우분투: (r) => r.text.includes('.bashrc'), 데비안: (r) => r.code === 127, '레드햇 계열': (r) => /^total/.test(r.text) && !r.text.includes('.bashrc'), 맥: (r) => r.code === 127 },
    'dnf install git': { 우분투: (r) => r.code === 127, 데비안: (r) => r.code === 127, '레드햇 계열': (r, d) => (d.pkg === 'dnf' ? !!r.sim : r.code === 127), 맥: (r) => r.code === 127 },
    'ls -l memo.txt': { 우분투: (r) => r.text.startsWith('-rw-rw-r-- '), '레드햇 계열': (r, d) => /^-rw-r..r--\. /.test(r.text) === !!d.selinux },
    groups: { 우분투: (r) => / sudo /.test(r.text), 데비안: (r) => / sudo /.test(r.text), '레드햇 계열': (r) => / wheel /.test(r.text), 맥: (r) => / admin /.test(r.text) },
  };
  for (const [line, said] of courseOn('basic').free.vary[1][1]) {
    for (const [name] of said) for (const os of who[name]) check(`비교 목록 · ${name}(${os}) · ${line}`, vary[line]?.[name]?.(run(start(os), line), DISTROS[os]), true);
  }

  /* 오류에서 따옴표로 감싼 이름은 따옴표까지 고르고, 뜻은 이름만 풀이한다 */
  const sound = (t, words) => words.every((p) => t.slice(p.from, p.to).replace(/^['‘"]|['’"]$/g, '') === p.word && p.note && !/undefined|null|NaN/.test(p.note) && (p.note.match(/`/g) || []).length % 2 === 0);
  /* 자주 하는 실수와 옵션을 모든 환경에서: 해설이 있고, 모든 글자의 뜻이 제자리에 있는가 */
  const LINES = ['lss', 'll', 'ls -Y', 'ls --nope', 'cat nope', 'cat docs', 'cd nope', 'cd memo.txt', 'cp docs x', 'cp memo.txt', 'cp memo.txt report.txt nope', 'mv nope docs', 'rm', 'rm docs', 'rm -v memo.txt', 'rm -rv docs', 'rmdir docs', 'rmdir memo.txt', 'mkdir', 'mkdir docs', 'mkdir a/b', 'mkdir -m 9 x', 'mkdir -v x', 'mkdir -m', 'touch', 'touch /etc/x', 'touch nodir/x', 'head -n x app.log', 'head -n', 'tail -c x app.log', 'tail nope', 'wc nope', 'wc -Q app.log',
    'chmod', 'chmod 600', 'chmod 999 memo.txt', 'chmod u+q memo.txt', 'chmod 600 nope', 'chmod 600 /etc/hosts', 'chmod -v 600 memo.txt', 'chown', 'chown user', 'chown nobody2 memo.txt', 'chown minsu memo.txt', 'sudo chown -v minsu:team memo.txt', 'sudo nope', 'sudo ls -l', 'id', 'id nope', 'id -ug', 'groups nope', 'uname -a', 'uname -Q', 'whoami x', 'sort docs', 'sort -k', 'sort -t ab memo.txt', 'du -sa', 'du nope', 'find nope', 'find . nope -name', 'find -name x docs', 'grep', 'grep a docs', 'grep -Q a memo.txt', 'ls -l', 'ls -la', 'ls -d nope 2>&1 | wc -l', 'cat /home/minsu/diary.txt', '| ls', 'echo "', 'apt install git', 'yum install git', 'brew install git', 'snap install x', 'rpm -qa', './memo.txt', 'bash nope.sh'];
  for (const os of all) {
    for (const line of LINES) {
      const r = run(start(os), line);
      const c = coach(r);
      check(`${DISTROS[os].name} · ${line} · 해설`, !!(c && c.title && c.text) && !/undefined|null|NaN/.test(c.title + c.text) && ((c.title + c.text).match(/`/g) || []).length % 2 === 0, true);
      const said = r.out.filter((o) => o.fd === 1 || o.fd === 2).flatMap((o) => o.s.replace(/\x1b\[[\d;]*m/g, '').split('\n').map((t) => [t, outWords(t, sourceOf(r), o.fd === 2), o.fd === 2]));
      check(`${DISTROS[os].name} · ${line} · 글자의 뜻`, [[line, lineWords(line, osOf(Shell.host(r.was)))], ...said].filter(([t, words]) => !sound(t, words)).map(([t]) => t).join(' / '), '');
      check(`${DISTROS[os].name} · ${line} · 오류에 뜻이 있다`, said.filter(([t, words, bad]) => bad && t.trim() && !words.length).map(([t]) => t).join(' / '), '');
    }
  }

  /* 계정과 서버가 여럿인 과정: 맥을 골라도 서버는 리눅스이고, 내 맥은 마지막 탭이다 */
  const ops = start('mac', 'ops');
  check('맥 · 운영 실습의 서버는 리눅스', ops.tabs.map((t) => osOf(ops.hosts[t.stack[0].host]).id).join(), 'rhel9,rhel9,rhel9,mac');
  check('맥 · 내 맥에서 서버로 접속', run({ ...ops, tab: 3 }, ['ssh prod01', 'hostname']).text, 'prod01\n');
  check('우분투 · 운영 실습의 서버도 우분투', osOf(start('ubuntu22', 'ops').hosts.prod01).id, 'ubuntu22');
  check('맥 · 개발 실습은 내 맥에서', run(start('mac', 'dev'), 'pwd').text, '/Users/dev/shop\n');
}
