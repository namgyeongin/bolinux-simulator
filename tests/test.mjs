// 실행: node tests/test.mjs
// 기대값은 GNU bash 5.3 · coreutils 9.0 · grep 3.12 · findutils 4.11을 실행해 받은 출력이다.
// 다만 rm, 권한 오류, invalid option 문구는 실행해 보지 않고 널리 알려진 리눅스 문구를 적었다.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const files = ['fs', 'shell', 'options', 'commands', 'mac', 'distro', 'coach', 'glossary', 'lesson', 'courses/basic', 'courses/dev', 'courses/ops', 'motion'];
const code = files.map((f) => new URL(`../js/${f}.js`, import.meta.url)).map((u) => readFileSync(u, 'utf8')).join('\n');
const app = vm.runInThisContext(`${code}\n;({ Fs, F, D, Shell, CMDS, CMD_GROUPS, DISTROS, OS_KINDS, osOf, machine, OPTIONS, optionsOf, optionLine, COURSES, Lesson, courseOn, coach, promptWords, lineWords, outWords, sourceOf, sourceNote, pickWords, waysFor, sceneKind })`);
const { Fs, F, D, Shell } = app;

/* 화면을 그리는 파일까지 모두 한자리에서 읽는다. 이름이 겹치거나 문법이 틀리면 여기서 멈춘다. */
const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
new Function([...page.matchAll(/<script src="(.+?)"/g)].map((m) => readFileSync(new URL('../' + m[1], import.meta.url), 'utf8')).join('\n'));

let pass = 0;
const fails = [];
const check = (name, got, want) => {
  if (got === want) pass++;
  else fails.push(`✗ ${name}\n  기대: ${JSON.stringify(want)}\n  실제: ${JSON.stringify(got)}`);
};

function world(tree, users = { root: ['root'], user: ['user', 'sudo', 'team'], minsu: ['minsu', 'team'] }) {
  const fs = Fs.build(tree, 'user');
  return { hosts: { ubuntu: { name: 'ubuntu', bash: 'bash', fs, users } }, tabs: [{ stack: [{ host: 'ubuntu', user: 'user', cwd: fs.at('/home/user').ino, old: null }] }], tab: 0 };
}
/* 여러 줄을 이어서 실행하고 마지막 줄의 화면 출력을 돌려준다. 색상 코드는 뺀다. */
function run(w, lines, io) {
  let r;
  for (const line of [lines].flat()) { r = Shell.run(w, line, io); w = r.world; }
  return { ...r, text: r.out.filter((o) => o.fd !== 'in').map((o) => o.s).join('').replace(/\x1b\[[\d;]*m/g, '') };
}
/* [입력, 기대 출력] 표를 한꺼번에 확인한다. 입력이 배열이면 앞의 줄은 준비 과정이다. */
const table = (title, tree, rows) => rows.forEach(([line, want, io]) => check(`${title} · ${[line].flat().join(' ; ')}`, run(world(tree), line, io).text, want));

/* ── 폴더와 파일 ── */
const files1 = {
  data: {}, home: { user: {
    'a.txt': 'hi\n', 'B.txt': '', 'c.log': '', data: {}, Desktop: {}, Documents: {}, "it's.txt": '', 'my file.txt': 'hello world\n',
    'notes.md': '', '.bashrc': '', '.profile': '', '.config': {}, 'big.bin': F('', { size: 5000 }),
  } }, tmp: D({}, { mode: 0o1777 }),
};
table('ls', files1, [
  ['ls | cat', "a.txt\nB.txt\nbig.bin\nc.log\ndata\nDesktop\nDocuments\nit's.txt\nmy file.txt\nnotes.md\n"],
  ['ls -a | cat', ".\n..\n.bashrc\n.config\n.profile\na.txt\nB.txt\nbig.bin\nc.log\ndata\nDesktop\nDocuments\nit's.txt\nmy file.txt\nnotes.md\n"],
  ['ls', " a.txt   big.bin   data      Documents  'my file.txt'\n B.txt   c.log     Desktop  \"it's.txt\"   notes.md\n", { cols: 60 }],
  ['ls nope', "ls: cannot access 'nope': No such file or directory\n"],
  ['ls nope a.txt data', "ls: cannot access 'nope': No such file or directory\na.txt\n\ndata:\n"],
  ['ls a.txt/x', "ls: cannot access 'a.txt/x': Not a directory\n"],
  ['ls -y', "ls: invalid option -- 'y'\nTry 'ls --help' for more information.\n"],
  ['ls Data', "ls: cannot access 'Data': No such file or directory\n"],
  ['ls -r | head -n 2', 'notes.md\nmy file.txt\n'],
  ['ls -d data', 'data\n'],
  ['ls -d */', 'data/  Desktop/  Documents/\n'],
  ['ls *.zip', "ls: cannot access '*.zip': No such file or directory\n"],
]);
check('ls -lh 크기', /^-rw-rw-r-- 1 user user 4\.9K \w{3} [ \d]\d \d\d:\d\d big\.bin\n$/.test(run(world(files1), 'ls -lh big.bin').text), true);

const files2 = { home: { user: { 'a.txt': 'hi\n', d1: { sub: {}, 'f.txt': 'x\n' }, d2: {} } } };
table('만들기', files2, [
  ['mkdir d1', 'mkdir: cannot create directory ‘d1’: File exists\n'],
  ['mkdir x/y', 'mkdir: cannot create directory ‘x/y’: No such file or directory\n'],
  ['mkdir', "mkdir: missing operand\nTry 'mkdir --help' for more information.\n"],
  ['mkdir -pv p1/p2', "mkdir: created directory 'p1'\nmkdir: created directory 'p1/p2'\n"],
  ['mkdir a.txt/k', 'mkdir: cannot create directory ‘a.txt/k’: Not a directory\n'],
  ['mkdir -p a.txt/k', 'mkdir: cannot create directory ‘a.txt’: Not a directory\n'],
  [['mkdir "a b" c\\ d', 'ls | cat'], 'a b\na.txt\nc d\nd1\nd2\n'],
  ['rmdir d1', "rmdir: failed to remove 'd1': Directory not empty\n"],
  ['rmdir a.txt', "rmdir: failed to remove 'a.txt': Not a directory\n"],
  ['touch nope/f', "touch: cannot touch 'nope/f': No such file or directory\n"],
  ['touch', "touch: missing file operand\nTry 'touch --help' for more information.\n"],
  ['touch a.txt/q', "touch: cannot touch 'a.txt/q': Not a directory\n"],
]);
table('cp', files2, [
  ['cp', "cp: missing file operand\nTry 'cp --help' for more information.\n"],
  ['cp a.txt', "cp: missing destination file operand after 'a.txt'\nTry 'cp --help' for more information.\n"],
  ['cp a.txt a.txt', "cp: 'a.txt' and 'a.txt' are the same file\n"],
  ['cp nope b', "cp: cannot stat 'nope': No such file or directory\n"],
  ['cp d1 d3', "cp: -r not specified; omitting directory 'd1'\n"],
  [['cp -r d1 d3', 'ls d3 | cat'], 'f.txt\nsub\n'],
  [['cp -r d1 d3', 'cp -r d1 d3', 'ls d3 | cat'], 'd1\nf.txt\nsub\n'],
  ['cp a.txt d1/f.txt nope', "cp: target 'nope': No such file or directory\n"],
  ['cp a.txt nope/', "cp: cannot create regular file 'nope/': Not a directory\n"],
  ['cp a.txt nope/b', "cp: cannot create regular file 'nope/b': No such file or directory\n"],
  ['cp -v a.txt b.txt', "'a.txt' -> 'b.txt'\n"],
  ['cp -r d1 d1/inside', "cp: cannot copy a directory, 'd1', into itself, 'd1/inside'\n"],
  ['cp a.txt d1 d2', "cp: -r not specified; omitting directory 'd1'\n"],
  ['cp -r d1 a.txt', "cp: cannot overwrite non-directory 'a.txt' with directory 'd1'\n"],
  ['cp a.txt a.txt/z', "cp: failed to access 'a.txt/z': Not a directory\n"],
]);
table('mv', files2, [
  ['mv a.txt', "mv: missing destination file operand after 'a.txt'\nTry 'mv --help' for more information.\n"],
  ['mv nope b', "mv: cannot stat 'nope': No such file or directory\n"],
  ['mv a.txt a.txt', "mv: 'a.txt' and 'a.txt' are the same file\n"],
  ['mv a.txt d1/f.txt nope', "mv: target 'nope': No such file or directory\n"],
  ['mv d1 d1/sub', "mv: cannot move 'd1' to a subdirectory of itself, 'd1/sub/d1'\n"],
  ['mv d2 a.txt', "mv: cannot overwrite non-directory 'a.txt' with directory 'd2'\n"],
  ['mv a.txt nope/x', "mv: cannot move 'a.txt' to 'nope/x': No such file or directory\n"],
  ['mv -v a.txt d2', "renamed 'a.txt' -> 'd2/a.txt'\n"],
  [['mv a.txt b.txt', 'ls | cat'], 'b.txt\nd1\nd2\n'],
]);
table('rm', files2, [
  ['rm', "rm: missing operand\nTry 'rm --help' for more information.\n"],
  ['rm nope', "rm: cannot remove 'nope': No such file or directory\n"],
  ['rm -f nope', ''],
  ['rm d1', "rm: cannot remove 'd1': Is a directory\n"],
  ['rm -r ..', "rm: refusing to remove '.' or '..' directory: skipping '..'\n"],
  ['rm -rf /', "rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n"],
  ['rm -rv d1', "removed 'd1/f.txt'\nremoved directory 'd1/sub'\nremoved directory 'd1'\n"],
  [['rm -i a.txt', 'ls | cat'], 'a.txt\nd1\nd2\n', { answers: ['n'] }],
]);
check('rm -i는 답을 기다린다', run(world(files2), 'rm -i a.txt').need, 'ask');
check('rm -i 질문', run(world(files2), 'rm -i a.txt').text, "rm: remove regular file 'a.txt'? ");
check('rm -i 답 y', run(world(files2), 'rm -i a.txt', { answers: ['y'] }).world.hosts.ubuntu.fs.at('/home/user/a.txt'), undefined);

/* ── 내용 읽기 ── */
const twelve = Array.from({ length: 12 }, (_, i) => `line ${i + 1}\n`).join('');
const files3 = { home: { user: { 'n.txt': twelve, 's.txt': 'b\na\nc\nb\na\nB\n10\n9\n', 'nn.txt': 'no newline', 'k.txt': '한글 줄\n', dir: {} } } };
table('읽기', files3, [
  ['cat -n s.txt | head -n 2', '     1\tb\n     2\ta\n'],
  ['cat nope', 'cat: nope: No such file or directory\n'],
  ['cat dir', 'cat: dir: Is a directory\n'],
  ['cat -z a', "cat: invalid option -- 'z'\nTry 'cat --help' for more information.\n"],
  ['cat nn.txt', 'no newline'],
  ['head -3 n.txt', 'line 1\nline 2\nline 3\n'],
  ['head -n -9 n.txt', 'line 1\nline 2\nline 3\n'],
  ['head -n abc n.txt', 'head: invalid number of lines: ‘abc’\n'],
  ['head nope', "head: cannot open 'nope' for reading: No such file or directory\n"],
  ['head dir', "head: error reading 'dir': Is a directory\n"],
  ['head -n 2 n.txt s.txt', '==> n.txt <==\nline 1\nline 2\n\n==> s.txt <==\nb\na\n'],
  ['tail -n 2 n.txt', 'line 11\nline 12\n'],
  ['tail -n +10 n.txt', 'line 10\nline 11\nline 12\n'],
  ['tail n.txt | head -n 1', 'line 3\n'],
  ['wc n.txt', '12 24 87 n.txt\n'],
  ['wc -l n.txt', '12 n.txt\n'],
  ['wc -m k.txt', '5 k.txt\n'],
  ['wc -c k.txt', '11 k.txt\n'],
  ['wc n.txt s.txt', ' 12  24  87 n.txt\n  8   8  17 s.txt\n 20  32 104 total\n'],
  ['wc -l n.txt s.txt', ' 12 n.txt\n  8 s.txt\n 20 total\n'],
  ['wc nope', 'wc: nope: No such file or directory\n'],
  ['cat n.txt | wc', '     12      24      87\n'],
  ['cat n.txt | wc -l', '12\n'],
  ['wc -l < n.txt', '12\n'],
  ['sort s.txt', '10\n9\na\na\nb\nb\nB\nc\n'],
  ['sort -n s.txt', 'a\na\nb\nb\nB\nc\n9\n10\n'],
  ['sort -u s.txt', '10\n9\na\nb\nB\nc\n'],
  ['sort nope', 'sort: cannot read: nope: No such file or directory\n'],
]);

/* ── 검색 ── */
const files4 = { home: { user: { logs: { 'app.log': 'INFO start\nERROR disk full\nWARN slow\nerror lower\nERROR net ERROR\n', old: { 'app.log': 'ERROR old\n' } }, src: { 'main.c': 'main\n' }, 'README.md': '' } } };
table('grep', files4, [
  ['grep -n ERROR logs/app.log', '2:ERROR disk full\n5:ERROR net ERROR\n'],
  ['grep -i error logs/app.log', 'ERROR disk full\nerror lower\nERROR net ERROR\n'],
  ['grep -c ERROR logs/app.log', '2\n'],
  ['grep -v ERROR logs/app.log', 'INFO start\nWARN slow\nerror lower\n'],
  ['grep', "Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.\n"],
  ['grep ERROR logs', 'grep: logs: Is a directory\n'],
  ['grep -r ERROR .', './logs/app.log:ERROR disk full\n./logs/app.log:ERROR net ERROR\n./logs/old/app.log:ERROR old\n'],
  ['grep -rn ERROR logs', 'logs/app.log:2:ERROR disk full\nlogs/app.log:5:ERROR net ERROR\nlogs/old/app.log:1:ERROR old\n'],
  ['grep -r ERROR | head -n 1', 'logs/app.log:ERROR disk full\n'],
  ['grep -rl ERROR .', './logs/app.log\n./logs/old/app.log\n'],
  ['grep -rc ERROR logs', 'logs/app.log:2\nlogs/old/app.log:1\n'],
  ["grep -E 'disk|net' logs/app.log", 'ERROR disk full\nERROR net ERROR\n'],
  ["grep 'disk|net' logs/app.log", ''],
  ["grep '^ERROR' logs/app.log", 'ERROR disk full\nERROR net ERROR\n'],
  ["grep '[E' logs/app.log", 'grep: Unmatched [, [^, [:, [., or [=\n'],
]);
table('find', files4, [
  ['find', '.\n./logs\n./logs/app.log\n./logs/old\n./logs/old/app.log\n./README.md\n./src\n./src/main.c\n'],
  ["find . -name '*.log'", './logs/app.log\n./logs/old/app.log\n'],
  ['find . -type d', '.\n./logs\n./logs/old\n./src\n'],
  ['find nope', 'find: ‘nope’: No such file or directory\n'],
  ['find . -iname readme.md', './README.md\n'],
  ['find . -maxdepth 1', '.\n./logs\n./README.md\n./src\n'],
  ['find . -name', "find: missing argument to `-name'\n"],
  ['find . -foo', "find: unknown predicate `-foo'\n"],
  ['find . -type x', 'find: Unknown argument to -type: x\n'],
  ['find logs/', 'logs/\nlogs/app.log\nlogs/old\nlogs/old/app.log\n'],
  [['cp logs/app.log a.log', 'cp logs/app.log b.log', 'find . -name *.log'], "find: paths must precede expression: `b.log'\nfind: possible unquoted pattern after predicate `-name'?\n"],
]);

/* ── 셸 문법 ── */
const files5 = { home: { user: { 'a.txt': 'hi\n', d: {} } }, data: {} };
table('bash', files5, [
  ['cd nope', 'bash: cd: nope: No such file or directory\n'],
  ['cd a.txt', 'bash: cd: a.txt: Not a directory\n'],
  ['cd d d', 'bash: cd: too many arguments\n'],
  ['foo', 'foo: command not found\n'],
  ['./foo', 'bash: ./foo: No such file or directory\n'],
  ['./a.txt', 'bash: ./a.txt: Permission denied\n'],
  ['echo hi > d', 'bash: d: Is a directory\n'],
  ['echo hi > nope/x', 'bash: nope/x: No such file or directory\n'],
  ['cat < nope', 'bash: nope: No such file or directory\n'],
  ['echo a   b "c   d"', 'a b c   d\n'],
  ["echo $HOME '$HOME' \"$USER x\"", '/home/user $HOME user x\n'],
  ['echo *.txt "*.txt"', 'a.txt *.txt\n'],
  ['echo *.zip', '*.zip\n'],
  ['echo [', '[\n'],
  [['cd d', 'echo ../*.txt'], '../a.txt\n'],
  ['echo -e "a\\tb\\nc"', 'a\tb\nc\n'],
  [['ls nope', 'echo $?'], '2\n'],
  ['cat nope && echo yes || echo no', 'cat: nope: No such file or directory\nno\n'],
  ['echo hi >', "bash: syntax error near unexpected token `newline'\n"],
  ['| cat', "bash: syntax error near unexpected token `|'\n"],
  ['echo a ; ; b', "bash: syntax error near unexpected token `;'\n"],
  [['echo a > b c', 'cat b'], 'a c\n'],
  [['cat a.txt > a.txt', 'wc -c a.txt'], '0 a.txt\n'],
  [['echo 1 > x', 'echo 2 >> x', 'cat x'], '1\n2\n'],
  [['ls nope 2> e.txt', 'cat e.txt'], "ls: cannot access 'nope': No such file or directory\n"],
  ['echo hi > x | wc -c', '0\n'],
  ['cd ../../data && pwd', '/data\n'],
  ['cd /; cd ..; pwd', '/\n'],
  [['cd d', 'cd -'], '/home/user\n'],
  ['pwd -x', 'bash: pwd: -x: invalid option\npwd: usage: pwd [-LP]\n'],
]);
check('닫히지 않은 따옴표는 다음 줄을 기다린다', run(world(files5), 'echo "abc').need, 'more');
check('끝나지 않은 파이프는 다음 줄을 기다린다', run(world(files5), 'ls |').need, 'more');
check('입력 없는 cat은 키보드를 기다린다', run(world(files5), 'cat').need, 'stdin');
check('cat > 파일', run(run(world(files5), 'cat > m.txt', { stdin: 'x\n' }).world, 'cat m.txt').text, 'x\n');
check('지원하지 않는 명령 안내', /vim/.test(run(world(files5), 'vim a.txt').sim), true);

/* ── 권한 ── */
const files6 = { home: { user: { 'r.txt': 'r\n', 'run.sh': F('#!/bin/bash\necho start\ncd /\nmkdir -p /home/user/out\n', { mode: 0o644 }), 'no.txt': F('x', { own: 'minsu', mode: 0o600 }), 'team.txt': F('t\n', { own: 'minsu', grp: 'team', mode: 0o640 }) }, minsu: D({}, { mode: 0o750 }) }, tmp: D({ 'm.txt': F('m', { own: 'minsu' }) }, { mode: 0o1777 }) };
const mode = (cmd, path = '/home/user/r.txt') => run(world(files6), cmd).world.hosts.ubuntu.fs.at(path).mode.toString(8);
check('chmod 640', mode('chmod 640 r.txt'), '640');
check('chmod u+x', mode('chmod u+x r.txt'), '764');
check('chmod +x', mode('chmod +x r.txt'), '775');
check('chmod -w', mode('chmod -w r.txt'), '444');
check('chmod go=', mode('chmod go= r.txt'), '600');
check('chmod g-w,o-r', mode('chmod g-w,o-r r.txt'), '640');
table('권한', files6, [
  ['cat no.txt', 'cat: no.txt: Permission denied\n'],
  ['cat team.txt', 't\n'],
  ['echo a >> team.txt', 'bash: team.txt: Permission denied\n'],
  ['cd ../minsu', 'bash: cd: ../minsu: Permission denied\n'],
  ['chmod 600 no.txt', "chmod: changing permissions of 'no.txt': Operation not permitted\n"],
  ['chmod abc r.txt', "chmod: invalid mode: ‘abc’\nTry 'chmod --help' for more information.\n"],
  ['chown minsu r.txt', "chown: changing ownership of 'r.txt': Operation not permitted\n"],
  ['chown nobody1 r.txt', 'chown: invalid user: ‘nobody1’\n'],
  ['./run.sh', 'bash: ./run.sh: Permission denied\n'],
  [['chmod u+x run.sh', './run.sh', 'pwd'], '/home/user\n'],
  [['bash run.sh > log', 'cat log'], 'start\n'],
  ['rm /tmp/m.txt', "rm: cannot remove '/tmp/m.txt': Operation not permitted\n", { answers: ['y'] }],
  ['mkdir /etc2', 'mkdir: cannot create directory ‘/etc2’: Permission denied\n'],
  ['id', 'uid=1000(user) gid=1000(user) groups=1000(user),27(sudo),1103(team)\n'],
  ['sudo whoami', 'root\n'],
]);
const own = run(world(files6), 'sudo chown minsu:team r.txt').world.hosts.ubuntu.fs.at('/home/user/r.txt');
check('sudo chown', `${own.own}:${own.grp}`, 'minsu:team');

/* 오류 글과 파이프: 2>&1을 적은 자리에 따라 오류가 가는 곳이 달라진다 */
const MISS = "ls: cannot access 'nope': No such file or directory\n";
const files7 = { dev: { null: F('', { mode: 0o666, hole: true }) }, home: { user: { 'memo.txt': 'hi\n', 'miss.sh': F('ls nope 2>&1\n', { mode: 0o755 }), 'miss2.sh': F('ls nope\n', { mode: 0o755 }) } } };
table('오류와 파이프', files7, [
  ['ls nope | wc -l', MISS + '0\n'],
  ['ls nope 2>&1 | wc -l', '1\n'],
  ['cat nope 2>&1 | wc -l', '1\n'],
  ['ls memo.txt nope 2>&1 | wc -l', '2\n'],
  ['ls nope 2>&1 | grep "No such"', MISS],
  ['ls nope 2> err.txt | wc -l', '0\n'],
  [['ls nope 2> err.txt | wc -l', 'cat err.txt'], MISS],
  ['ls nope 2>&1 > out.txt | wc -l', '1\n'],
  ['ls nope > out.txt 2>&1 | wc -l', '0\n'],
  [['ls nope > out.txt 2>&1 | wc -l', 'cat out.txt'], MISS],
  [['ls memo.txt nope &> all.txt', 'cat all.txt'], MISS + 'memo.txt\n'],
  ['./miss.sh | wc -l', '1\n'],
  ['./miss2.sh | wc -l', MISS + '0\n'],
  ['./miss2.sh 2>&1 | wc -l', '1\n'],
  ['ls nope 2>/dev/null', ''],
  [['echo hi > /dev/null', 'cat /dev/null'], ''],
  ['cat memo.txt nope 2>/dev/null | wc -l', '1\n'],
]);
/* 모션그래픽이 카드에 그리는 글: 중간 결과(piped)와 마지막 결과(put) */
const flow = (line) => run(world(files7), line).pipes.at(-1).map((t) => t.piped || t.put);
check('중간 결과에 오류 글도 들어 있다', flow('ls nope 2>&1 | wc -l').join('|'), MISS + '|1\n');
check('파일로 보낸 글은 파이프로 가지 않는다', run(world(files7), 'echo a > b | wc -l').pipes[0].map((t) => `${t.put}/${t.piped}`).join('|'), 'a\n/|0\n/');

/* 원래 상태는 바뀌지 않는다: 되돌리기의 바탕 */
const before = world(files2);
run(before, ['rm -r d1', 'mv a.txt d2']);
check('실행해도 이전 상태는 그대로', !!before.hosts.ubuntu.fs.at('/home/user/d1/f.txt') && !!before.hosts.ubuntu.fs.at('/home/user/a.txt'), true);

/* ── 긁은 글자의 뜻 ── */
const { promptWords, lineWords, outWords, sourceOf, pickWords, waysFor } = app;
/* 글 한 줄에서 part를 긁었을 때 나오는 [글자, 뜻]을 모두 이어 붙인다. */
const pick = (words, text, part, isOut) => { const at = text.indexOf(part); return pickWords(words, text, at, at + part.length, isOut).map((p) => `${p.word}=${p.note}`).join(' / '); };
const ps = 'user@ubuntu:~$ ';
for (const [part, want] of [['user', /^user=.*계정/], ['@', /^@=.*at/], ['ubuntu', /^ubuntu=.*컴퓨터/], ['~', /^~=.*`\/home\/user`/], ['$', /^\$=.*일반 계정/], ['untu', /^ubuntu=/], [ps, /^user=.* \/ @=.* \/ ubuntu=.* \/ :=.* \/ ~=.* \/ \$=/]]) check(`프롬프트에서 ${part}`, want.test(pick(promptWords(ps), ps, part)) || pick(promptWords(ps), ps, part), true);
for (const [text, part, want] of [['[root@prod01 logs]# ', '#', /관리자/], ['[root@prod01 logs]# ', 'root', /관리자 계정/], ['[ops@prod01 logs]$ ', 'prod01', /운영 서버/], ['[ops@prod01 logs]$ ', 'logs', /지금 있는 폴더/], ['user@ubuntu:~/docs$ ', '/docs', /`\/home\/user\/docs`/], ['user@ubuntu:/$ ', '/', /맨 위 폴더/], ['> ', '>', /아직 끝나지 않아서/]]) check(`프롬프트 ${text}에서 ${part}`, want.test(pick(promptWords(text), text, part)) || pick(promptWords(text), text, part), true);
for (const [line, part, want] of [
  ['ls -l /etc', 'ls', /^ls=.*list.*목록/], ['ls -l /etc', '-l', /옵션.*자세히/], ['ls -l /etc', '/etc', /맨 위 폴더부터/], ['ls -l /etc', '-', /옵션.*앞에 붙이는/], ['cat a.txt | wc -l', '|', /뒤 명령으로/], ['echo hi >> a.txt', '>>', /맨 끝에/],
  ['cp ../a.txt .', '..', /한 단계 위/], ['cp ../a.txt .', ' .', /지금 있는 폴더/], ['rm *.log', '*', /어떤 글자든/], ['chmod 640 a.txt', '640', /소유자 6\(읽기.*쓰기\), 그룹 4\(읽기\), 그 외 0\(없음\)/], ['sudo ls', 'sudo', /관리자/], ['ll', 'll', /별명/], ['vim a', 'vim', /쓸 수 없는/], ['tail -n 5 a.log', '5', /5줄/],
]) check(`입력한 줄 ${line}에서 ${part}`, want.test(pick(lineWords(line), line, part)) || pick(lineWords(line), line, part), true);
const seen = (line, part, nth = 0) => { const r = run(world(files2), line); const out = r.out.filter((o) => o.fd !== 'in').flatMap((o) => o.s.replace(/\x1b\[[\d;]*m/g, '').split('\n').map((text) => ({ text, bad: o.fd === 2 }))).filter((x) => x.text.includes(part))[nth]; return pick(outWords(out.text, sourceOf(r), out.bad), out.text, part, true); };
for (const [line, part, want] of [
  ['ls', 'a.txt', /파일/], ['ls', 'd1', /폴더/], ['ls -l', 'rw-', /소유자.*읽기.*쓰기/], ['ls -l', 'user', /소유자/], ['ls -l', 'total', /합/], ['ls nope', 'No such', /그런 이름의 파일이나 폴더가 없다/], ['ls nope', 'nope', /문제가 된 대상/], ['cat d1', 'Is a directory', /파일이 아니라 폴더/],
  ['lss', 'command not found', /그런 이름의 명령이 없다/], ['pwd', '/home/user', /전체 주소/], ['pwd', '/', /슬래시/], ['whoami', 'user', /계정/], ['id', 'uid', /번호와 이름/], ['wc a.txt', 'a.txt', /센 파일/], ['grep -n hi a.txt', '1', /몇 번째 줄/],
]) check(`${line}의 출력에서 ${part}`, want.test(seen(line, part)) || seen(line, part), true);
const logged = outWords('2026-01-02 03:04:05 ERROR payment timeout', { cmds: ['tail'], files: [], names: new Map() }, false);
check('로그에서 ERROR', /오류/.test(pick(logged, '2026-01-02 03:04:05 ERROR payment timeout', 'ERROR', true)), true);

for (const file of ['courses', 'mac', 'distro', 'options', 'engine']) (await import(`./${file}.mjs`)).default({ app, check, run, world, pick });
console.log(fails.join('\n'));
console.log(`${pass}개 통과, ${fails.length}개 실패`);
process.exitCode = fails.length ? 1 : 0;
