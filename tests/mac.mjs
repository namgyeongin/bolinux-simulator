// 맥(zsh와 BSD 계열 명령)의 출력과 해설을 확인한다. test.mjs가 불러 쓴다.
// 맥에서 실행해 본 것이 아니라, 애플이 공개한 명령과 zsh의 소스, 문서를 보고 적은 기대값이다.
import { sound } from './courses.mjs';

export default function testMac({ app, check, run, pick }) {
  const { DISTROS, Lesson, Shell, coach, courseOn, lineWords, promptWords, outWords, sourceOf } = app;
  const { free } = courseOn('basic');
  const start = (mac = true) => Lesson.start(courseOn('basic', mac ? 'mac' : 'ubuntu24'), free, {});
  const names = (r, dir) => { const fs = Shell.fs(r.world); return fs.list(fs.at(dir)).map((n) => n.name).join(); };

  /* [입력, 화면에 나올 글]. 글이 길거나 날짜가 들어 있으면 모양만 본다. 입력이 배열이면 앞의 줄은 준비 과정이다. */
  const usage = '\nusage: ';
  for (const [line, want, io] of [
    // 셸
    ['uname', 'Darwin\n'], ['pwd', '/Users/user\n'], ['echo $SHELL', '/bin/zsh\n'], [['cd docs', 'cd -'], '~\n'],
    ['lss', 'zsh: command not found: lss\n'], ['ll', 'zsh: command not found: ll\n'], ['cd nope', 'cd: no such file or directory: nope\n'], ['cd memo.txt', 'cd: not a directory: memo.txt\n'],
    ['echo hi > docs', 'zsh: is a directory: docs\n'], ['echo hi > nodir/x', 'zsh: no such file or directory: nodir/x\n'], ['./docs', 'zsh: permission denied: ./docs\n'], ['| ls', "zsh: parse error near `|'\n"],
    ['ls *.png', 'zsh: no matches found: *.png\n'], ['ls "*.png"', 'ls: *.png: No such file or directory\n'], ['echo "a\\nb"', 'a\nb\n'],
    // 옵션은 이름 앞에 적은 것만 읽는다. grep과 sort는 예외다
    ['ls docs -l', 'ls: -l: No such file or directory\ndocs:\nguide.txt       plan.txt        to do.txt\n'], ['cp docs backup -r', 'cp: -r: Not a directory\n'], ['rm nope -f', 'rm: nope: No such file or directory\nrm: -f: No such file or directory\n'],
    ['grep ERROR app.log -c', '3\n'], ['grep --count ERROR app.log', '3\n'], ['ls --all', new RegExp(`^ls: unrecognized option \`--all'${usage}ls `)], ['cp --recursive docs b', new RegExp(`^cp: illegal option -- -${usage}cp `)], ['ls -z', new RegExp(`^ls: invalid option -- z${usage}ls `)], ['rm -z', new RegExp(`^rm: illegal option -- z${usage}rm `)],
    ['find -name "*.txt"', new RegExp(`^find: illegal option -- n${usage}find `)], ['find . -name "memo*"', './memo.txt\n'],
    // 이름의 대소문자가 달라도 같은 파일이다
    ['cat MEMO.txt', '오전 10시 회의\n'], ['mkdir DOCS', 'mkdir: DOCS: File exists\n'], [['mv memo.txt MEMO.txt', 'ls -1 | head -n 1'], 'MEMO.txt\n'],
    // 출력의 모양
    ['ls', 'app.log         memo.txt        photos\ndocs            notes           report.txt\n'], ['ls -l memo.txt', /^-rw-r--r--  1 user  staff  20 \w{3} [ \d]\d \d\d:\d\d memo\.txt\n$/], ['ls -l docs', /^total 24\n/], ['ls -lh memo.txt', /staff\s+20B /],
    ['wc -l app.log', '      14 app.log\n'], ['wc app.log', '      14      68     475 app.log\n'], ['cat app.log | wc -l', '      14\n'], ['du -h docs', ' 12K\tdocs\n'],
    ['id', 'uid=501(user) gid=20(staff) groups=20(staff),12(everyone),61(localaccounts),80(admin),1105(team)\n'], ['hostname', 'MacBook-Air.local\n'],
    ['cp -v memo.txt a.txt', 'memo.txt -> a.txt\n'], ['mkdir -pv a/b', 'a\na/b\n'], ['rm -v memo.txt', 'memo.txt\n'],
    // 오류
    ['cat nope', 'cat: nope: No such file or directory\n'], ['mv nope.txt docs', 'mv: rename nope.txt to docs/nope.txt: No such file or directory\n'], ['cp docs backup', 'cp: docs is a directory (not copied).\n'], ['cp memo.txt memo.txt', 'cp: memo.txt and memo.txt are identical (not copied).\n'],
    ['rm docs', 'rm: docs: is a directory\n'], ['mkdir a/b', 'mkdir: a: No such file or directory\n'], ['rmdir docs', 'rmdir: docs: Directory not empty\n'], ['wc -l docs', 'wc: docs: read: Is a directory\n'], ['head -n x app.log', 'head: illegal line count -- x\n'],
    ['chmod 999 memo.txt', 'chmod: Invalid file mode: 999\n'], ['chmod 600 /etc/hosts', 'chmod: Unable to change file mode on /etc/hosts: Operation not permitted\n'], ['chown minsu memo.txt', 'chown: memo.txt: Operation not permitted\n'], ['cat /Users/minsu/diary.txt', 'cat: /Users/minsu/diary.txt: Permission denied\n'],
    // 물어보는 글
    ['rm docs/*', 'zsh: sure you want to delete all 3 files in /Users/user/docs [yn]? '], ['cp -i memo.txt report.txt', 'overwrite report.txt? (y/n [n]) not overwritten\n', { answers: ['n'] }], [['chmod 400 memo.txt', 'rm memo.txt'], 'override r--------  user/staff for memo.txt? ', { answers: ['y'] }],
    // 서버에 접속하면 그 서버의 리눅스 문법을 쓴다
    [['ssh ubuntu', 'uname'], 'Linux\n'], [['ssh ubuntu', 'cat MEMO.txt'], 'cat: MEMO.txt: No such file or directory\n'], [['ssh ubuntu', 'lss'], 'lss: command not found\n'], [['ssh ubuntu', 'exit', 'uname'], 'Darwin\n'],
  ]) {
    const r = run(start(), line, io);
    const title = `맥 · ${[line].flat().join(' ; ')}`;
    check(title, want instanceof RegExp ? want.test(r.text) || r.text : r.text, want instanceof RegExp || want);
    const c = coach(r);
    check(`${title} · 해설`, !!(c && c.title && c.text) && !/undefined|null|NaN/.test(c.title + c.text), true);
    const said = r.out.filter((o) => o.fd === 1 || o.fd === 2).flatMap((o) => o.s.replace(/\x1b\[[\d;]*m/g, '').split('\n').map((text) => [text, outWords(text, sourceOf(r), o.fd === 2)]));
    check(`${title} · 글자의 뜻`, [[r.line, lineWords(r.line, DISTROS.mac)], ...said].filter(([text, words]) => !sound(text, words)).map(([text]) => text).join(' / '), '');
  }

  /* 자유 실습의 비교 목록에 적은 대로 되는가: [리눅스, 맥] */
  const vary = {
    uname: [(r) => r.text === 'Linux\n', (r) => r.text === 'Darwin\n'],
    'ls docs -l': [(r) => /^total 12\n-rw/.test(r.text), (r) => r.text.startsWith('ls: -l: No such file')],
    'cat MEMO.txt': [(r) => r.code === 1, (r) => r.text === '오전 10시 회의\n'],
    'find -name "*.txt"': [(r) => r.text.includes('./memo.txt\n'), (r) => r.code === 1],
    'cp -r docs/ photos': [(r) => names(r, '/home/user/photos') === 'docs,mountain.jpg,sea.jpg', (r) => names(r, '/Users/user/photos') === 'guide.txt,mountain.jpg,plan.txt,sea.jpg,to do.txt'],
    'rm docs/*': [(r) => !r.need && names(r, '/home/user/docs') === '', (r) => r.need === 'ask'],
    ll: [(r) => /^drwx/m.test(r.text), (r) => r.code === 127],
  };
  for (const [line] of free.vary[0][1]) [false, true].forEach((mac, i) => check(`비교 목록 · ${mac ? '맥' : '리눅스'} · ${line}`, vary[line]?.[i](run(start(mac), line)), true));

  /* 맥이라서 달라진 일은 그 까닭을 알려 준다 */
  for (const [line, title] of [
    ['uname', '여기는 맥이에요'], ['ll', '맥에는 없는 줄임말이에요'], ['apt install git', '리눅스에만 있는 명령이에요'], ['ls docs -l', '옵션을 이름으로 읽었어요'], ['ls --all', '맥에는 없는 옵션이에요'], ['ls --help', '맥의 명령에는 `--help`가 없어요'], ['# 메모', '`#` 뒤의 글도 명령으로 읽었어요'],
    ['cat MEMO.txt', '맥은 대소문자가 달라도 같은 이름으로 봐요'], ['find -name "*.txt"', '찾기 시작할 곳이 빠졌어요'], ['cp -r docs/ photos', '폴더 안의 것만 복사했어요'], ['ls *.png', '맞는 이름이 없어서 실행하지 않았어요'], ['ssh ubuntu', 'ubuntu에 접속했어요'], ['exit', '셸을 끝냈어요'],
  ]) check(`맥 해설 · ${line}`, coach(run(start(), line)).title, title);
  for (const line of ['ls', 'grep ERROR app.log']) check(`맥은 ${line}의 글자를 칠하지 않는다`, Shell.run(start(), line).out.some((o) => o.s.includes('\x1b')), false);
  check('맥 해설 · 지우지 않겠다고 답했을 때', coach(run(start(), 'rm docs/*', { answers: ['n'] })).title, '바뀐 것이 없어요');
  check('맥 해설 · 옵션을 앞으로 옮긴 명령', /`cp -r docs backup`/.test(coach(run(start(), 'cp docs backup -r')).text), true);

  for (const [line, part, want] of [['ls docs -l', '-l', /대상|곳/], ['ls -l docs', '-l', /옵션/], ['head -n 3 app.log', '3', /3줄/], ['grep ERROR app.log -n', '-n', /옵션/], ['find . -name "*.txt"', '-name', /옵션/]]) check(`맥에서 입력한 줄 ${line}에서 ${part}`, want.test(pick(lineWords(line, DISTROS.mac), line, part)) || pick(lineWords(line, DISTROS.mac), line, part), true);
  const ps = 'user@MacBook-Air ~ % ';
  for (const [part, want] of [['MacBook-Air', /^MacBook-Air=.*컴퓨터/], ['~', /^~=.*`\/Users\/user`/], ['%', /^%=.*zsh/]]) check(`맥 프롬프트에서 ${part}`, want.test(pick(promptWords(ps), ps, part)) || pick(promptWords(ps), ps, part), true);
}
