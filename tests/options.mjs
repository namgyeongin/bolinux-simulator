// 옵션 사전(js/options.js)의 옵션마다 뜻이 나오고, 실행된다고 한 것은 정말 실행되는지 본다. test.mjs가 불러 쓴다.

import { sound } from './courses.mjs';

/* 옵션 뒤에 이어 적어야 명령이 되는 것 */
const TARGET = { mkdir: 'new', touch: 'new', cp: 'memo.txt new', mv: 'memo.txt new', rmdir: 'box', echo: 'hi', grep: 'a memo.txt', chmod: '640 memo.txt', chown: 'user memo.txt', ssh: 'ubuntu', bash: 'a.sh', sh: 'a.sh' };
for (const name of ['rm', 'cat', 'head', 'tail', 'less', 'wc', 'sort']) TARGET[name] = 'memo.txt';

/* GNU coreutils 9.0, grep 3.12, findutils 4.11을 실행해 받은 출력과 견주어 본 기대값. 계정과 기록에 따라 달라지는 id, uname, history는 모양만 맞췄다. */
const TEXT = 'a\n\n\n한글\tb\nERROR x\nerror y\nERRORS z\nlast';
const SAME = [
  ['cat -A t.txt', 'a$\n$\n$\nM-mM-^UM-^\\M-jM-8M-^@^Ib$\nERROR x$\nerror y$\nERRORS z$\nlast'], ['cat -bE t.txt', '     1\ta$\n$\n$\n     2\t한글\tb$\n     3\tERROR x$\n     4\terror y$\n     5\tERRORS z$\n     6\tlast'], ['cat -sn t.txt', '     1\ta\n     2\t\n     3\t한글\tb\n     4\tERROR x\n     5\terror y\n     6\tERRORS z\n     7\tlast'],
  ['head -c 5 n.txt', '1\n2\n3'], ['head -c -5 n.txt', '1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n1'], ['tail -c 4 n.txt', '\n12\n'], ['tail -c +22 n.txt', '11\n12\n'], ['head -v -n 1 n.txt', '==> n.txt <==\n1\n'], ['tail -qn 1 n.txt s.txt', '12\ni 2 a\n'], ['head -c x n.txt', 'head: invalid number of bytes: ‘x’\n'],
  ['grep -A 1 -n ERROR t.txt', '5:ERROR x\n6-error y\n7:ERRORS z\n8-last\n'], ['grep -B1 -n "[47]" n.txt', '3-3\n4:4\n--\n6-6\n7:7\n'], ['grep -on "E.R" t.txt', '5:ERR\n7:ERR\n'], ['grep -L a t.txt n.txt', 'n.txt\n'], ['grep -m 1 ERROR t.txt', 'ERROR x\n'], ['grep -x last t.txt', 'last\n'], ['grep -e a -e z t.txt', 'a\nERRORS z\nlast\n'],
  ['grep -F "E.R" t.txt', ''], ['grep -H last t.txt', 't.txt:last\n'], ['grep -h a t.txt s.txt', 'a\nlast\ni 2 a\n'], ['grep -q a t.txt && echo yes', 'yes\n'], ['grep -A x a t.txt', 'grep: x: invalid context length argument\n'],
  ['wc -L t.txt', '9 t.txt\n'], ['wc -cL s.txt', '18  5 s.txt\n'], ['sort -k 2 s.txt', 'j 1 c\ni 2 a\nk 3 b\n'], ['sort -k3 -r s.txt', 'j 1 c\nk 3 b\ni 2 a\n'], ['sort -t , -k 2 -n c.csv', '나,5\n이름,30\n'], ['sort -k 0 s.txt', 'sort: field number is zero: invalid field specification ‘0’\n'],
  ['ls -m d', 'e, f.txt\n'], ['ls -p d', 'e/  f.txt\n'], ['rmdir -v box', "rmdir: removing directory, 'box'\n"], ['rmdir -p d/e', "rmdir: failed to remove directory 'd': Directory not empty\n"], ['rm -d d', "rm: cannot remove 'd': Directory not empty\n"], ['mkdir -m zz new', 'mkdir: invalid mode ‘zz’\n'], ['touch -c new', ''],
  ['chmod -v 600 t.txt', "mode of 't.txt' changed from 0664 (rw-rw-r--) to 0600 (rw-------)\n"], ['chmod -c 664 t.txt', ''], ['find d -mindepth 1 -empty', 'd/e\n'], ['find . -mtime x', "find: invalid argument `x' to `-mtime'\n"], ['id -Gn', 'user sudo team\n'], ['id -n', 'id: cannot print only names or real IDs in default format\n'],
  ['history 2', '    2  b\n    3  c\n'], ['uname -s', 'Linux\n'],
];

export default function testOptions({ app, check, world, pick }) {
  const { DISTROS, F, OPTIONS, Lesson, Shell, coach, courseOn, lineWords, optionLine, optionsOf, outWords, sourceOf } = app;
  const plainOut = (r) => r.out.filter((o) => o.fd !== 'in').map((o) => o.s).join('').replace(/\x1b\[[\d;]*m/g, '');

  for (const id of ['ubuntu24', 'ubuntu26', 'debian12', 'rhel9', 'centos7', 'mac']) {
    const os = DISTROS[id];
    const { mac } = os;
    const course = courseOn('basic', id);
    let start = Lesson.start(course, course.free, {});
    for (const line of ['echo "a b" > memo.txt', 'mkdir box', 'cd docs', 'cd ..']) start = Shell.run(start, line).world;
    for (const name of Object.keys(OPTIONS)) {
      for (const x of optionsOf(name, os)) {
        const said = optionLine(name, x);
        const at = `${id} ${said}`;
        for (const line of [said, ...(x.form ? [] : x.long.map((long) => optionLine(name, { ...x, key: undefined, long: [long] })))]) {
          const words = lineWords(line, os);
          check(`${at} · 긁으면 뜻이 나온다`, sound(line, words) && words.length > 1 && (x.form ? true : words.some((p) => p.note.includes(x.note))) || line, true);
        }
        const r = Shell.run(start, `${name === 'chown' ? 'sudo ' : ''}${said} ${x.form && /^ch/.test(name) ? 'memo.txt' : x.key === 'e' && name === 'grep' ? 'memo.txt' : name === 'ssh' && !mac ? 'x' : TARGET[name] || ''}`.trim(), { hist: ['a', 'b'] });
        const known = !/(invalid|illegal|unrecognized|no \S+) option|unknown p|usage:/i.test(plainOut(r));
        check(`${at} · ${x.runs ? '실행된다' : '뜻만 알려 준다'}`, (x.runs ? known && !r.sim : !!r.sim && r.sim.includes(x.note)) || plainOut(r), true);
        const c = coach(r);
        check(`${at} · 해설이 있다`, !!(c?.title && c.text) && !/undefined|NaN/.test(c.title + c.text), true);
      }
    }
  }

  const files = { home: { user: { 't.txt': TEXT, 'n.txt': Array.from({ length: 12 }, (_, i) => `${i + 1}\n`).join(''), 's.txt': 'k 3 b\nj 1 c\ni 2 a\n', 'c.csv': '이름,30\n나,5\n', box: {}, d: { e: {}, 'f.txt': 'x\n' } } } };
  for (const [line, want] of SAME) check(line, plainOut(Shell.run(world(files), line, { hist: ['a', 'b', 'c'] })), want);

  const seen = (line, part) => {
    const r = Shell.run(world(files), line);
    const text = plainOut(r).split('\n').find((s) => s.includes(part)) || '';
    const words = outWords(text, sourceOf(r), r.out.some((o) => o.fd === 2));
    return sound(text, words) ? pick(words, text, part, true) : `자리가 맞지 않음: ${text}`;
  };
  for (const [line, part, want] of [
    ['ls -i', 't.txt', /^t\.txt=.*파일/], ['ls -li d', 'rw-', /소유자/], ['ls -s d', '4', /차지하는 크기/], ['ls -m', 'd,', /^d=.*폴더/], ['cat -A t.txt', 'x$', /끝난다는 표시/], ['cat -A t.txt', '^I', /탭/], ['cat -n s.txt', '1', /줄 번호/],
    ['grep -A1 -n ERROR t.txt', '6', /둘레.*몇 번째 줄/], ['grep -H "2" n.txt', 'n.txt', /찾은 줄이 들어 있는/], ['grep -c 1 n.txt', '4', /줄의 수/], ['grep -L a t.txt n.txt', 'n.txt', /없는.*파일/], ['head -v s.txt', 's.txt', /제목/], ['chmod -v 600 s.txt', '0600', /새 권한/], ['du -c d', 'total', /모두 더했/], ['id -n', 'cannot print', /출력할 수 없다/],
  ]) check(`${line}의 출력에서 ${part}`, want.test(seen(line, part)) || seen(line, part), true);
  for (const [line, part, want] of [
    ['ls -la', '-l', /자세히/], ['ls -la', 'a', /숨김/], ['tail -n5 a', '-n5', /줄 수.*값: `5`/], ['tail -5 a', '-5', /줄 수/], ['ls -Y', '-Y', /모르는 옵션/], ['ls --hum', '--hum', /읽기 쉬운/], ['find . -mtime -7', '-7', /7일 안/], ['find . -exec rm {} \\;', '{}', /찾은 것의 이름/],
    ['sudo -u minsu ls -l', 'minsu', /계정 이름/], ['sudo -u minsu ls -l', '-l', /자세히/], ['chmod -x a.sh', '-x', /새 권한/], ['rm -- -x', '-x', /지울 대상/], ['cd -', '-', /바로 전에/], ['grep -e a b.txt', 'b.txt', /찾아볼 파일/], ['ls -Z', '-Z', /이 실습에서는 실행되지 않아요/],
  ]) check(`입력한 줄 ${line}에서 ${part}`, want.test(pick(lineWords(line), line, part)) || pick(lineWords(line), line, part), true);
}
