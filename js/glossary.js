'use strict';
/* 뜻풀이와 명령 제안. 화면과 무관한 계산만 한다.
 *
 * 1. 터미널에서 긁은 글자의 뜻
 *    프롬프트(promptWords), 입력한 줄(lineWords), 출력된 줄(outWords)을 뜻이 있는 조각 [{ from, to, word, note }]으로 나누고,
 *    pickWords()가 그중 긁은 범위에 걸친 것만 고른다.
 * 2. 폴더나 파일을 눌렀을 때 쓸 수 있는 명령: waysFor() */

/* 명령 이름이 어떤 영어에서 왔는지 */
const ORIGIN = {
  ls: 'list(목록)', pwd: 'print working directory(작업 중인 폴더 출력)', cd: 'change directory(폴더 바꾸기)', mkdir: 'make directory(폴더 만들기)', touch: 'touch(살짝 건드리다)',
  cp: 'copy(복사)', mv: 'move(옮기기)', rm: 'remove(제거)', rmdir: 'remove directory(폴더 제거)', cat: 'concatenate(이어 붙이다)', head: 'head(머리)', tail: 'tail(꼬리)',
  echo: 'echo(메아리)', find: 'find(찾다)', grep: 'global regular expression print(맞는 줄 모두 출력)', wc: 'word count(단어 세기)', sort: 'sort(정렬)', chmod: 'change mode(권한 바꾸기)', chown: 'change owner(소유자 바꾸기)',
  sudo: 'superuser do(관리자로 실행)', uname: 'unix name(유닉스 이름)', whoami: 'who am I?(나는 누구?)', id: 'identity(신분)', df: 'disk free(디스크 여유)', du: 'disk usage(디스크 사용량)', ssh: 'secure shell(안전한 원격 셸)',
};

/* 기호 하나하나의 뜻 */
const SIGN = {
  '~': '물결표(틸드)예요. **내 홈 폴더**를 줄여 쓴 기호예요.',
  '/': '슬래시예요. 폴더와 폴더 사이를 나눠요. 맨 앞에 있으면 **맨 위 폴더**에서 시작한다는 뜻이에요.',
  '.': '점 하나예요. 혼자 쓰면 **지금 있는 폴더**, 이름 맨 앞에 있으면 평소에 숨겨 두는 파일이라는 뜻이에요. 이름 가운데 있으면 평범한 글자예요.',
  '..': '점 두 개예요. **한 단계 위 폴더**를 뜻해요.',
  './': '‘지금 있는 폴더 안의’라는 뜻이에요.',
  '../': '‘한 단계 위 폴더 안의’라는 뜻이에요.',
  '*': '별표(와일드카드)예요. 어떤 글자든 몇 개든 들어맞아요. `*.txt`는 `.txt`로 끝나는 모든 이름이에요.',
  '?': '물음표(와일드카드)예요. 어떤 글자든 딱 하나 들어맞아요.',
  '|': '파이프예요. 앞 명령의 출력을 화면 대신 **뒤 명령으로** 보내요.',
  '>': '출력을 화면 대신 **파일에 새로** 써요. 그 파일에 원래 있던 내용은 사라져요.',
  '>>': '출력을 화면 대신 **파일의 맨 끝에** 덧붙여요. 원래 있던 내용은 그대로예요.',
  '<': '키보드 대신 **파일의 내용을** 명령에 넣어 줘요.',
  '2>': '오류 문장만 골라 파일에 써요.', '2>>': '오류 문장만 골라 파일 끝에 덧붙여요.', '&>': '출력과 오류를 모두 파일에 써요.', '2>&1': '오류 문장도 보통 출력과 같은 곳으로 보내요.',
  '&&': '앞 명령이 **성공했을 때만** 뒤 명령을 실행해요.', '||': '앞 명령이 **실패했을 때만** 뒤 명령을 실행해요.', ';': '앞 명령이 끝나면 성공했든 실패했든 뒤 명령을 실행해요.',
  '"': '큰따옴표예요. 감싼 글자는 띄어쓰기가 있어도 하나로 읽어요.', "'": '작은따옴표예요. 감싼 글자를 적힌 그대로 하나로 읽어요.',
  '\\': '역슬래시예요. 바로 뒤의 글자를 특별한 뜻 없이 그대로 읽으라는 표시예요.',
  '-': '명령이 일하는 방식을 바꾸는 **옵션** 앞에 붙이는 표시예요.', '#': '여기서부터 줄 끝까지는 실행하지 않는 메모(주석)예요.', '@': '영어 *at*(~에 있는)이에요. `계정@컴퓨터`처럼 써요.', ':': '앞뒤를 나누는 표시예요.',
};

const SERVER_KIND = { prod: '실제 고객이 쓰는 **운영 서버**(production)', dev: '만들고 시험하는 **개발 서버**(development)', test: '내보내기 전에 확인하는 **테스트 서버**' };

/* [[글자, 뜻] …]을 이어 붙였을 때의 자리를 계산한다. 뜻이 없는 조각은 자리만 차지한다. */
function spell(list) {
  let at = 0;
  return list.flatMap(([word = '', note]) => {
    const from = at;
    at += word.length;
    return word && note ? [{ from, to: at, word, note }] : [];
  });
}
/* 정규식의 묶음마다 뜻을 붙인다. notes(m)는 묶음 순서대로 적은 뜻의 목록 */
function match(line, re, notes, src) {
  const m = new RegExp(re.source, re.flags + 'd').exec(line);
  return m && notes(m, src).flatMap((note, i) => {
    const at = m.indices[i + 1];
    return note && at && at[0] < at[1] ? [{ from: at[0], to: at[1], word: m[i + 1], note }] : [];
  });
}
/* '원본' → 원본이에요, '읽을 파일' → 읽을 파일이에요, '폴더' → 폴더예요 */
const isA = (word) => josa(word, '이에요', '예요').replace(/`/g, '');

/* ── 프롬프트 ── */

function promptWords(text) {
  const m = /^(\[?)([\w.-]+)(@)([\w.-]+)([: ])(.+?)(\]?| )([$#%]) ?$/.exec(text);
  if (!m) return spell([[text.trimEnd(), '앞에서 시작한 문장이 아직 끝나지 않아서, 이어서 입력하기를 기다린다는 표시예요. 그만두려면 Ctrl+C를 누르세요.']]);
  const [, open, user, at, host, mid, path, close, end] = m;
  const mac = close === ' '; // 맥의 프롬프트: user@MacBook-Air ~ %
  const home = Shell.home({ os: mac && 'mac' }, user);
  const inside = path.slice(1);
  const kind = SERVER_KIND[/^[a-z]+/.exec(host)?.[0]];
  const where = path[0] === '~' ? [['~', `물결표(틸드)예요. **내 홈 폴더** \`${home}\`를 줄여 쓴 기호예요. ${inside ? '여기서부터 뒤에 적힌 폴더로 들어와 있어요.' : '지금 이 폴더에 있어요.'}`], [inside, `홈 폴더 안에서 **지금 있는 곳**이에요. 전체 주소는 \`${home}${inside}\`예요.`]]
    : [[path, path === '/' ? '**맨 위 폴더**예요. 지금 여기에 있어요. 다른 모든 폴더가 이 아래에 있어요.'
      : path[0] === '/' ? '**지금 있는 폴더**의 전체 주소예요. 맨 앞의 `/`가 맨 위 폴더예요.'
      : '**지금 있는 폴더**의 이름이에요. 이 프롬프트는 마지막 이름만 보여줘요. 전체 주소는 `pwd`로 확인하세요.']];
  const bracket = '프롬프트를 묶는 괄호예요. 특별한 뜻은 없어요. Red Hat 계열 서버에서 자주 봐요.';
  return spell([
    [open, bracket],
    [user, user === 'root' ? '**관리자 계정**(root)이에요. 이 컴퓨터의 모든 것을 바꿀 수 있어서 조심해야 해요.' : '지금 일하고 있는 **계정(사용자) 이름**이에요. 내가 만든 파일의 주인이 되고, 권한도 이 이름으로 따져요.'],
    [at, `영어 *at*(~에 있는)이에요. ‘${host} 컴퓨터에 있는 ${user}’라고 읽어요.`],
    [host, `명령이 실행되는 **컴퓨터(서버) 이름**이에요. ${kind ? `이름으로 보아 ${kind}예요.` : '여러 컴퓨터를 오갈 때 지금 어디에 있는지 여기서 확인해요.'}`],
    [mid, mid === ':' && '컴퓨터 이름과 지금 있는 폴더를 나누는 표시예요.'],
    ...where,
    [close, !mac && bracket],
    [end, end === '#' ? '**관리자(root)**로 명령을 기다린다는 표시예요. 작은 실수도 시스템 전체에 영향을 줄 수 있어요.' : `**일반 계정**으로 명령을 기다린다는 표시예요. 이 뒤에 명령을 입력해요. ${mac ? '맥의 셸(zsh)은 `%`를, 리눅스의 셸(bash)은 `$`를 써요. ' : ''}관리자(root)라면 \`#\`로 바뀌어요.`],
  ]);
}

/* ── 입력한 줄 ── */

function pathNote(p) {
  const s = p.replace(/["'\\]/g, '');
  if (s === '~' || s === '.' || s === '..') return SIGN[s];
  if (s === '/') return '**맨 위 폴더**예요. 다른 모든 폴더가 이 아래에 있어요.';
  if (/[*?]/.test(s)) return `${SIGN[/[*?]/.exec(s)[0]].split('예요. ')[0]}가 들어 있어서, 맞는 이름을 셸이 모두 찾아 바꿔 넣어요.`;
  if (s[0] === '/') return '맨 앞이 `/`라서 맨 위 폴더부터 찾아가는 주소(절대경로)예요.';
  if (s[0] === '~') return '`~`는 내 홈 폴더예요. 거기서부터 찾아가요.';
  if (s.startsWith('../')) return '`..`은 한 단계 위 폴더예요. 위로 올라갔다가 찾아가요.';
  if (s.startsWith('./')) return '`./`는 ‘지금 있는 폴더 안의’라는 뜻이에요.';
  if (s.includes('/')) return '맨 앞에 `/`가 없어서 지금 있는 폴더부터 찾아가는 주소(상대경로)예요.';
  return '';
}

/* mac이면 우분투가 만들어 둔 별명(ll 등)을 모르는 이름으로 본다. */
function lineWords(line, mac) {
  let at = 0;
  let cmd = '';
  return anatomy(line, mac).flatMap(({ raw, kind, note }) => {
    const from = line.indexOf(raw, at);
    if (from < 0) return []; // echo의 글자처럼 띄어쓰기를 줄여 둔 조각
    at = from + raw.length;
    let text = note;
    if (kind === 'op') text = SIGN[raw] || note;
    if (kind === 'cmd') {
      cmd = raw;
      const full = (!mac && ALIAS[raw]) || raw;
      const real = full.split(' ')[0];
      const { gist, alias } = CMDS[real] || {};
      text = gist ? `${ORIGIN[real] ? `*${ORIGIN[real]}*에서 온 이름이에요. ` : ''}${real !== raw || alias ? `\`${full}\`의 별명이에요. ` : ''}${gist}`
        : raw.includes('/') ? '이 경로에 있는 파일을 프로그램처럼 실행하라는 뜻이에요.'
        : REAL_CMDS.includes(raw) ? '실제 터미널에는 있지만 이 실습에서는 쓸 수 없는 명령이에요.' : '셸이 모르는 이름이에요. 맨 앞 자리에는 명령 이름이 와야 해요.';
    }
    if (kind === 'opt') text = raw[0] === '-' ? `**옵션**이에요. ${note === '옵션' ? '명령이 일하는 방식을 바꿔요.' : note}` : `바로 앞 옵션에 넣은 값이에요: ${note}`;
    if (kind === 'arg') {
      const mode = cmd === 'chmod' && /^[0-7]{3}$/.test(raw) && ['소유자', '그룹', '그 외'].map((who, i) => `${who} ${raw[i]}(${canList(Number(raw[i]))})`).join(', ');
      text = `${isA(note)}. ${mode ? `숫자 하나가 한 칸이에요: ${mode}` : note === '찾을 글자' || note === '출력할 글자' ? '' : pathNote(raw)}`;
    }
    return [{ from, to: at, word: raw, note: text.trim() }];
  });
}

/* ── 출력된 줄 ── */

const LEVEL = {
  INFO: '정상적으로 일어난 일을 남긴 **알림** 기록이에요.', WARN: '당장 문제는 아니지만 눈여겨봐야 하는 **주의** 기록이에요.',
  ERROR: '무언가 실패했다는 **오류** 기록이에요. 원인을 찾을 때 가장 먼저 봐요.',
};

/* 오류 문장에 자주 나오는 영어. 긴 것부터 적는다. 대소문자는 가리지 않는다. 뒤쪽은 맥에서 나오는 말이다. */
const ERROR_KO = {
  'No such file or directory': '**그런 이름의 파일이나 폴더가 없다**는 뜻이에요.', 'Permission denied': '**권한이 없어서 막혔다**는 뜻이에요. 고장이 아니에요.',
  'Operation not permitted': '**이 계정으로는 할 수 없는 일**이라는 뜻이에요.', 'command not found': '**그런 이름의 명령이 없다**는 뜻이에요. 철자를 확인해 보세요.',
  'Not a directory': '**폴더가 아니라 파일**이라는 뜻이에요.', 'Is a directory': '**파일이 아니라 폴더**라는 뜻이에요.',
  'File exists': '**같은 이름이 이미 있다**는 뜻이에요.', 'Directory not empty': '**폴더가 비어 있지 않다**는 뜻이에요.',
  'cannot access': '그곳에 접근할 수 없다는 뜻이에요. 이유는 뒤에 나와요.', 'cannot stat': '그 이름의 정보를 읽을 수 없다는 뜻이에요. 이유는 뒤에 나와요.', 'cannot remove': '지울 수 없다는 뜻이에요. 이유는 뒤에 나와요.',
  'cannot create directory': '폴더를 만들 수 없다는 뜻이에요. 이유는 뒤에 나와요.', 'cannot open': '파일을 열 수 없다는 뜻이에요. 이유는 뒤에 나와요.', 'changing permissions of': '권한을 바꾸려던 중이었다는 뜻이에요.',
  '-r not specified; omitting directory': '`-r`을 붙이지 않아서 **폴더를 건너뛰었다**는 뜻이에요.', 'missing destination file operand after': '**도착할 곳을 적지 않았다**는 뜻이에요.', 'missing file operand': '**다룰 파일을 적지 않았다**는 뜻이에요.', 'missing operand': '**대상을 적지 않았다**는 뜻이에요.',
  'invalid option': '**그런 옵션은 없다**는 뜻이에요.', 'invalid mode': '**권한을 잘못 적었다**는 뜻이에요.', 'too many arguments': '**적은 것이 너무 많다**는 뜻이에요.', 'for more information': '더 알고 싶으면 앞에 적힌 `--help` 명령을 입력해 보라는 안내예요.',
  'illegal option': '**그런 옵션은 없다**는 뜻이에요.', 'unrecognized option': '**모르는 옵션**이라는 뜻이에요.', 'no matches found': '**맞는 이름이 하나도 없다**는 뜻이에요. 그래서 명령을 실행하지 않았어요.',
  'not copied': '**복사하지 않았다**는 뜻이에요.', 'are identical': '**원본과 도착할 곳이 같다**는 뜻이에요.', 'does not exist': '**그런 폴더가 없다**는 뜻이에요.', 'Invalid argument': '**그렇게는 할 수 없다**는 뜻이에요.', rename: '옮기거나 이름을 바꾸려던 중이었다는 뜻이에요.',
  'Unable to change file mode on': '권한을 바꾸지 못했다는 뜻이에요. 이유는 뒤에 나와요.', 'Invalid file mode': '**권한을 잘못 적었다**는 뜻이에요.', 'unknown primary or operator': '**그런 조건은 없다**는 뜻이에요.', 'requires additional arguments': '**뒤에 값을 더 적어야 한다**는 뜻이에요.',
  'parse error near': '**이 근처에서 문장을 읽지 못했다**는 뜻이에요.', 'string not in pwd': '**이동할 곳을 두 개 적어서** 읽지 못했다는 뜻이에요.', 'sure you want to delete': '**정말 지울지** 물어보는 말이에요.', usage: '바르게 쓰는 방법을 알려 주는 줄이에요. 대괄호 안은 적지 않아도 돼요.',
};

/* 줄 전체의 모양으로 알아보는 출력: [어떤 명령일 때(없으면 언제나), 정규식, 묶음마다의 뜻] */
const bitsOf = (s) => (s[0] === 'r' ? 4 : 0) + (s[1] === 'w' ? 2 : 0) + (/[xst]/.test(s[2]) ? 1 : 0);
const LINES_KO = [
  ['', /^([-dl])([-rwxsS]{3})([-rwxsS]{3})([-rwxtT]{3})[.+]? +(\d+) +(\S+) +(\S+) +(\S+) +(\w{3} +\d+ +[\d:]+) +(.+)$/, (m) => [
    `맨 앞 한 글자는 종류예요. ${m[1] === 'd' ? '`d`는 **폴더**(directory)예요.' : m[1] === 'l' ? '`l`은 다른 곳을 가리키는 **링크**예요.' : '`-`는 **파일**이에요.'}`,
    `**소유자** ${m[6]}의 권한이에요: ${canList(bitsOf(m[2]))}`, `**그룹** ${m[7]}에 속한 사람들의 권한이에요: ${canList(bitsOf(m[3]))}`, `**그 외 모든 사람**의 권한이에요: ${canList(bitsOf(m[4]))}`,
    '이것을 가리키는 이름의 수(링크 수)예요. 지금은 신경 쓰지 않아도 돼요.', '**소유자**예요. 이것의 주인인 계정이에요.', '**그룹**이에요. 이 그룹에 속한 계정에는 가운데 세 글자의 권한이 적용돼요.',
    '**크기**예요. 단위가 없으면 바이트예요.', '**마지막으로 수정한 때**예요. 월, 일, 시각 순서예요.', m[1] === 'd' ? '**폴더 이름**이에요.' : '**파일 이름**이에요.']],
  ['ls', /^(total) (\S+)$/, (m, { mac }) => ['목록에 나온 것들이 디스크에서 차지하는 크기의 합이에요.', `크기의 합이에요. ${mac ? '맥은 512바이트를 1로 세요' : '단위가 없으면 KB예요'}. 파일 개수가 아니에요.`]],
  ['df', /^(Filesystem) +(\S+) +(Used) +(Avail\w*) +(Use%) +(Mounted on)$/, () => ['디스크(저장 장치)의 이름이에요.', '전체 크기예요.', '이미 쓴 크기예요.', '아직 쓸 수 있는 크기예요.', '쓴 비율이에요. 100%에 가까우면 새 기록을 저장하지 못할 수 있어요.', '이 디스크가 연결된 폴더예요.']],
  ['df', /^(\S+) +(\S+) +(\S+) +(\S+) +(\d+%) +(\/.*)$/, () => ['디스크(저장 장치)의 이름이에요.', '전체 크기예요.', '이미 쓴 크기예요.', '아직 쓸 수 있는 크기예요.', '쓴 비율이에요. 100%에 가까우면 위험해요.', '이 디스크가 연결된 폴더예요. 이 폴더에 저장하면 이 디스크를 써요.']],
  ['du', /^(\S+)\s+(.+)$/, () => ['이 폴더나 파일이 차지하는 크기예요. K, M, G로 갈수록 약 1000배씩 커요.', '크기를 잰 곳이에요.']],
  ['id', /^(uid=\S+) (gid=\S+) (groups=.*)$/, () => ['내 계정의 번호와 이름이에요.', '기본 그룹의 번호와 이름이에요. 새로 만든 파일은 이 그룹에 속해요.', '내가 속한 모든 그룹이에요. 그룹 권한이 있는 파일을 함께 쓸 수 있어요.']],
  ['less', /^(~)$/, () => ['파일이 여기서 끝났다는 표시예요. 더 읽을 줄이 없어요.']],
  ['history', /^ *(\d+) +(.+)$/, () => ['몇 번째로 입력한 명령인지예요.', '그때 입력한 명령이에요. 방향키 ↑로 다시 불러올 수 있어요.']],
  ['wc', /^ *(\d+)(?: +(\d+) +(\d+))?(?: +(\S+))?$/, (m) => (m[2] ? ['줄 수예요.', '단어 수예요.', '바이트 수(크기)예요.', '센 파일이에요.'] : ['세어서 나온 개수예요. `-l`은 줄, `-w`는 단어, `-c`는 바이트 수를 세요.', '', '', '센 파일이에요.'])],
];
const WHOLE = {
  pwd: '지금 있는 폴더의 전체 주소(절대경로)예요.', whoami: '지금 일하고 있는 계정 이름이에요.', hostname: '지금 명령이 실행되는 컴퓨터의 이름이에요.', uname: '운영체제의 이름이에요. `Linux`는 리눅스, `Darwin`은 맥이에요.', groups: '내가 속한 그룹들이에요.',
  find: '조건에 맞는 것을 찾은 자리예요. 맨 앞의 `.`은 찾기 시작한 지금 폴더예요.', echo: '`echo` 뒤에 적은 글자가 그대로 나온 거예요.',
};

/* 출력이 어디서 나왔는지 실행 기록에서 뽑는다: 명령 이름들, 읽은 파일들, 목록에 나온 이름 → 폴더인가 */
function sourceOf(res) {
  const traces = res ? res.pipes.flat() : [];
  const names = new Map();
  for (const pipe of res ? res.pipes : []) {
    for (const act of pipe.flatMap((t) => t.acts)) {
      if (act.k === 'list') for (const n of act.names) names.set(n, !!pipe.b.fs.at(act.one && n === nameOf(act.path) ? act.path : joinOf(act.path, n))?.dir);
    }
  }
  return { cmds: traces.map((t) => t.name).filter(Boolean), files: traces.flatMap((t) => t.acts.flatMap((x) => (x.k === 'lines' ? x.paths : []))).filter(Boolean), names, mac: !!res && Shell.host(res.was).os === 'mac' };
}

function logWords(line) {
  return match(line, /^(\d{4}-\d\d-\d\d)? ?(\d\d:\d\d(?::\d\d)?) (INFO|WARN|ERROR)? *(.*)$/, (m) => [
    '기록이 남은 **날짜**예요.', '기록이 남은 **시각**이에요.', LEVEL[m[3]], ''])?.concat(
    [...line.matchAll(/\b(GET|POST)\b|(?<=\/\S* )([1-5]\d\d)\b|\b(\d+ms)\b/g)].map((m) => ({
      from: m.index, to: m.index + m[0].length, word: m[0],
      note: m[1] ? (m[1] === 'GET' ? '화면이나 자료를 **보여 달라는** 요청이에요.' : '무언가를 **보내는** 요청이에요. 로그인이나 주문이 여기에 들어가요.')
        : m[2] ? `서버가 답한 결과 번호예요. ${{ 2: '200번대는 **성공**이에요.', 3: '300번대는 다른 곳으로 안내했다는 뜻이에요.', 4: '400번대는 **요청이 잘못됐다**는 뜻이에요. 404는 없는 주소예요.', 5: '500번대는 **서버 쪽 오류**예요.' }[m[2][0]] || ''}` : '걸린 시간이에요. 1000ms가 1초예요.',
    })));
}

function outWords(line, src, isError) {
  const shift = (list, by) => list.map((p) => ({ ...p, from: p.from + by, to: p.to + by }));
  if (isError) {
    const found = [];
    for (const [en, note] of Object.entries(ERROR_KO)) {
      const at = line.toLowerCase().indexOf(en.toLowerCase());
      if (at >= 0 && !found.some((p) => p.from < at + en.length && p.to > at)) found.push({ from: at, to: at + en.length, word: line.slice(at, at + en.length), note });
    }
    const who = match(line, /^(-?bash|zsh)(?=:)/, () => ['지금 쓰고 있는 셸의 이름이에요. 이 셸이 오류를 알려 줬어요.']) || match(line, /^(?!usage)([\w-]+)(?=:)/i, () => ['오류를 알려 준 명령이에요.']) || [];
    const what = [...line.matchAll(/['‘"]([^'’"]+)['’"]|(?<=: )([^\s:]+)(?=:)|(?<=(?:directory|denied|found|pwd): )(\S+)$/g)].map((m) => ({ from: m.index, to: m.index + m[0].length, word: m[1] || m[2] || m[3], note: CMDS[m[2]] ? '오류를 알려 준 명령이에요.' : '문제가 된 대상이에요. 철자와 대소문자, 위치를 확인해 보세요.' }))
      .filter((p) => !found.some((f) => f.from < p.to && f.to > p.from));
    return [...who, ...what, ...found].sort((a, b) => a.from - b.from);
  }
  for (const name of src.cmds.toReversed()) {
    const own = CMDS[name]?.words?.(line);
    if (own?.length) return own;
  }
  for (const [cmd, re, notes] of LINES_KO) {
    const got = (!cmd || src.cmds.includes(cmd)) && match(line, re, notes, src);
    if (got?.length) return got;
  }
  if (src.cmds.includes('grep')) { // 파일 이름과 줄 번호가 앞에 붙은 결과
    const head = match(line, /^(?:([^\s:]*[./][^\s:]*):)?(\d+)?:?(?=.)/, () => ['찾은 줄이 들어 있는 **파일**이에요.', '그 파일의 **몇 번째 줄**인지예요.']);
    const cut = head?.length ? head.at(-1).to + 1 : 0;
    if (cut && line[cut - 1] === ':') return [...head, ...shift(outWords(line.slice(cut), { ...src, cmds: [] }), cut)];
  }
  const log = logWords(line);
  if (log?.length) return log;
  const listed = [...line.matchAll(/'[^']+'|"[^"]+"|\S+/g)].flatMap((m) => {
    const name = m[0].replace(/^(['"])(.*)\1$/, '$2').replace(/[/*@]$/, '');
    return src.names.has(name) ? [{ from: m.index, to: m.index + m[0].length, word: name, note: src.names.get(name) ? '**폴더**예요. 색깔이 있는 이름은 대개 폴더예요. 들어가려면 `cd`를 써요.' : '**파일**이에요. 글이 적힌 파일이라면 `cat`으로 읽을 수 있어요.' }] : [];
  });
  if (listed.length) return listed;
  const whole = src.cmds.length === 1 && WHOLE[src.cmds[0]];
  return whole ? [{ from: 0, to: line.length, word: line, note: whole }] : [];
}

/* 뜻을 따로 알지 못하는 글자는 어디서 나온 글인지만 알려 준다. */
const sourceNote = (src) => (src.files.length ? `${src.files.slice(0, 2).map((p) => `\`${nameOf(p)}\``).join(', ')}에 적혀 있는 내용이에요.` : src.cmds.length ? `\`${src.cmds.at(-1)}\` 명령이 출력한 결과예요.` : '');

/* 조각들 가운데 [from, to)에 걸친 것만 고른다. 긴 조각 안에서 기호 하나만 긁었으면 그 기호의 뜻을 알려 준다.
 * 출력(isOut)에서는 -나 .이 날짜나 숫자의 일부일 때가 많아서, 경로에 쓰는 기호만 풀이한다. */
function pickWords(pieces, text, from, to, isOut) {
  const s = text.slice(from, to).trim();
  if (!s) return [];
  const hits = pieces.filter((p) => p.from < to && p.to > from);
  const known = isOut ? /^(~|\.{0,2}\/|\.\.)$/.test(s) : SIGN[s];
  return known && hits.length < 2 && hits[0]?.word !== s ? [{ word: s, note: SIGN[s] }] : hits;
}

/* ── 폴더나 파일을 눌렀을 때 쓸 수 있는 명령 ─────────────── */

/* 지금 위치에서 그곳을 가리키는 가장 짧고 알기 쉬운 경로 */
function shortPath(path, cwd, home) {
  if (path === cwd) return '.';
  if (path === '/' || path === home) return path === '/' ? '/' : '~';
  const under = (dir) => path.startsWith(dir === '/' ? '/' : dir + '/') && path.slice(dir === '/' ? 1 : dir.length + 1);
  if (cwd !== '/' && under(cwd)) return quoteName(under(cwd).replace(/^-/, './-')); // -로 시작하는 이름은 옵션으로 읽히지 않게
  if (path === upOf(cwd)) return '..';
  return under(home) ? '~/' + quoteName(under(home)) : quoteName(path);
}

/* → { name, path, dir, about, ways: [{ label, cmd, pick 바꿔 적을 글자, warn 되돌릴 수 없는 일인가 }], tip } */
function waysFor(world, path) {
  const fs = Shell.fs(world);
  const n = fs.at(path);
  if (!n) return null;
  const who = Shell.who(world);
  const cwd = Shell.cwd(world);
  const home = Shell.home(Shell.host(world), who.name);
  const at = (p) => shortPath(p, cwd, home);
  const to = at(path);
  const up = upOf(path);
  const beside = (name) => (up === cwd ? quoteName(name) : /^~/.test(at(up)) ? `${at(up)}/${quoteName(name)}` : quoteName(joinOf(up === upOf(cwd) ? '..' : cwd !== '/' && up.startsWith(cwd + '/') ? up.slice(cwd.length + 1) : up, name)));
  const mine = path !== '/' && can(fs.at(up), who, 2) && can(fs.at(up), who, 1); // 이름을 바꾸거나 지우려면 들어 있는 폴더에 쓸 수 있어야 한다
  /* 폴더를 통째로 다루려면 안쪽 폴더와 파일의 권한도 필요하다. */
  const readable = (k) => can(k, who, 4) && (!k.dir || (can(k, who, 1) && fs.list(k).every(readable)));
  const erasable = (k) => !k.dir || !k.kids.size || (can(k, who, 4) && can(k, who, 2) && can(k, who, 1) && fs.list(k).every(erasable));
  const sits = cwd === path || cwd.startsWith(path === '/' ? '/' : path + '/'); // 내가 그 안에 서 있는가
  const ways = [];
  const add = (label, cmd, more) => ways.push({ label, cmd, ...more });
  const [, stem, ext = ''] = /^(.+?)(\.[^.]+)?$/.exec(n.name) || [];
  let tip = '';

  if (n.dir && path === cwd) {
    add('안에 무엇이 있는지 보기', 'ls');
    add('지금 위치의 전체 주소 보기', 'pwd');
    if (path !== '/') add('한 단계 위로 나가기', 'cd ..');
    if (can(n, who, 2)) {
      add('이 안에 폴더 만들기', 'mkdir 새폴더', { pick: '새폴더' });
      add('이 안에 빈 파일 만들기', 'touch 새파일.txt', { pick: '새파일' });
    }
  } else if (n.dir) {
    if (can(n, who, 1)) add('이 폴더로 이동하기', `cd ${to}`);
    if (can(n, who, 4)) add('이동하지 않고 안을 보기', `ls ${to}`);
    if (mine && !sits) {
      if (readable(n)) add('통째로 복사하기', `cp -r ${to} ${beside(`${n.name}-copy`)}`);
      add('이름 바꾸기', `mv ${to} ${beside('새이름')}`, { pick: '새이름' });
      if (erasable(n)) add('안의 것까지 모두 지우기', `rm -r ${to}`, { warn: true });
      else tip = '안에 지금 계정으로 지울 수 없는 것이 있어서 통째로 지울 수는 없어요.';
    } else if (!sits) tip = `이 폴더는 \`${up}\` 안에 쓸 권한이 있는 계정만 옮기거나 지울 수 있어요.`;
    if (!can(n, who, 1)) tip = `이 폴더의 소유자는 \`${n.own}\`예요. 지금 계정에는 들어갈 권한이 없어요.`;
  } else {
    const picture = ['img', 'pdf', 'zip', 'db'].includes(fileKind(n.name));
    const lines = chunks(n.text).length;
    if (!can(n, who, 4)) tip = `이 파일의 소유자는 \`${n.own}\`예요. 지금 계정에는 읽을 권한이 없어요.`;
    else if (picture) tip = '글자로 된 파일이 아니라서 터미널에서는 내용을 읽을 수 없어요.';
    else {
      if (lines > 40) { add('한 화면씩 읽기', `less ${to}`); add('끝부분만 보기', `tail -n 10 ${to}`); } else add('열어서 읽기', `cat ${to}`);
      if (can(n, who, 2)) {
        add('맨 끝에 한 줄 덧붙이기', `echo "덧붙일 글" >> ${to}`, { pick: '덧붙일 글' });
        tip = `가운데 글자를 고칠 때는 \`nano ${to}\`나 \`vi ${to}\` 같은 편집기를 써요. 편집기는 이 실습에서 지원하지 않아요.`;
      }
    }
    if (ext === '.sh' && can(n, who, 4)) add('실행하기', can(n, who, 1) ? (/^[./~]/.test(to) ? to : `./${to}`) : `bash ${to}`);
    if (mine) {
      if (can(n, who, 4)) add('복사하기', `cp ${to} ${beside(`${stem}-copy${ext}`)}`);
      add('이름 바꾸기', `mv ${to} ${beside(`새이름${ext}`)}`, { pick: '새이름' });
      const room = fs.list(fs.at(cwd)).find((d) => d.dir && d.name[0] !== '.' && !SYS_DIRS.includes(d.name) && joinOf(cwd, d.name) !== up && can(d, who, 2) && can(d, who, 1) && !d.kids.has(n.name));
      if (room) add('다른 폴더로 옮기기', `mv ${to} ${quoteName(room.name)}/`, { pick: quoteName(room.name) });
      add('지우기', `rm ${to}`, { warn: true });
    }
  }
  const about = path === cwd ? '지금 이 폴더 안에 있어요.' : n.dir ? `폴더예요. 안에 ${n.kids.size ? `${n.kids.size}개가 있어요.` : '아무것도 없어요.'}` : `파일이에요. 크기는 ${human(fs.size(n))}${fs.size(n) < 1024 ? '바이트' : 'B'}예요.`;
  return { name: n.name || '/', path, dir: n.dir, about, ways, tip };
}
