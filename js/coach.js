'use strict';
/* 학습 해설: 방금 실행한 명령에서 실제로 일어난 일을 쉬운 한국어로 풀어 준다.
 * 진짜 터미널 출력과 섞이지 않게 해설 영역에만 보여준다.
 * coach(res) → { tone: 'ok' | 'info' | 'bad', title, text } */

/* 이름 뒤에 알맞은 조사를 붙인다: josa('data', '은', '는') → `data`는 */
function josa(word, closed, open) {
  const last = word.at(-1);
  const hangul = last >= '가' && last <= '힣' ? (last.charCodeAt(0) - 0xac00) % 28 : -1;
  const ext = /[^./]\.\w+$/.test(word); // 확장자는 txt(티)처럼 글자 하나씩 읽는다
  const closing = hangul > 0 || (hangul < 0 && (ext ? /[lmnr]$/i : /([lmn]e?|ng|up|pp|ck|[013678])$/i).test(word));
  const rieul = hangul === 8 || (hangul < 0 && /(le?|[178])$/i.test(word));
  return `\`${word}\`${closing && !(rieul && closed === '으로') ? closed : open}`;
}

/* 두 이름이 몇 글자나 다른지 센다. 오타를 짐작할 때 쓴다. sl → ls처럼 이웃한 두 글자를 바꿔 친 것은 한 번으로 센다. */
function distance(a, b) {
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
      if (a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}
const closest = (word, names) => names.map((n) => [distance(word, n), n]).filter(([d, n]) => d <= (Math.min(word.length, n.length) > 3 ? 2 : 1)).sort((a, b) => a[0] - b[0])[0]?.[1];

const WINDOWS_WORDS = { dir: 'ls', copy: 'cp', xcopy: 'cp', move: 'mv', ren: 'mv', rename: 'mv', del: 'rm', erase: 'rm', cls: 'clear', type: 'cat', md: 'mkdir', rd: 'rmdir', findstr: 'grep' };

/* 한글 자판 상태로 친 글자를 영어 자판의 글자로 되돌린다: ㅣㄴ → ls */
const KEY_VOWEL = 'k o i O j p u P h hk ho hl y n nj np nl b m ml l'.split(' ');
const KEY_FIRST = 'r R s e E f a q Q t T d w W c z x v g'.split(' ');
const KEY_LAST = ' r R rt s sw sg e f fr fa fq ft fx fv fg a q qt t T d w c z x v g'.split(' ');
const KEY_ALONE = [...'r R rt s sw sg e E f fr fa fq ft fx fv fg a q Q qt t T d w W c z x v g'.split(' '), ...KEY_VOWEL];
const toEnglishKeys = (s) => [...s].map((ch) => {
  const code = ch.charCodeAt(0);
  const n = code - 0xac00;
  if (n >= 0 && n < 11172) return KEY_FIRST[Math.floor(n / 588)] + KEY_VOWEL[Math.floor((n % 588) / 28)] + KEY_LAST[n % 28];
  return KEY_ALONE[code - 0x3131] || ch;
}).join('');

/* 없는 명령을 쳤을 때 원래 치려던 명령을 짐작한다. */
const GUESSES = Object.keys(CMDS).filter((n) => n !== 'sh' && n !== 'bash');
const guess = (name) => {
  const low = name.toLowerCase();
  return [low, toEnglishKeys(name), WINDOWS_WORDS[low]].find((n) => CMDS[n]) || glued(name) || closest(name, GUESSES);
};
const glued = (name) => Object.keys(CMDS).find((c) => c.length > 1 && name.startsWith(c) && /^[-./~]/.test(name.slice(c.length)));

function notFound(name) {
  const typed = toEnglishKeys(name);
  if (typed !== name) return ['한글로 입력됐어요', `한/영 키를 눌러 영어로 바꾼 다음 다시 입력해 보세요.${CMDS[typed] ? ` 치려던 명령은 \`${typed}\`인 것 같아요.` : ''}`];
  if (CMDS[name.toLowerCase()]) return ['리눅스 명령은 소문자로 써요', `\`${name}\` 대신 ${josa(name.toLowerCase(), '을', '를')} 입력해 보세요. 리눅스는 대문자와 소문자를 다른 글자로 봐요.`];
  const cmd = glued(name);
  if (cmd) return ['띄어쓰기가 빠졌어요', `\`${cmd}\`와 \`${name.slice(cmd.length)}\` 사이를 한 칸 띄어 주세요. 붙여 쓰면 셸은 \`${name}\` 전체를 명령 이름으로 읽어요.`];
  if (WINDOWS_WORDS[name.toLowerCase()]) return ['Windows에서 쓰는 이름이에요', `여기서는 ${josa(WINDOWS_WORDS[name.toLowerCase()], '이', '가')} 같은 일을 해요.`];
  const near = closest(name, GUESSES);
  if (near) return ['그런 이름의 명령이 없어요', `혹시 ${josa(near, '을', '를')} 입력하려고 했나요? 철자를 확인해 보세요.`];
  return ['그런 이름의 명령이 없어요', `맨 앞에는 명령어가 와야 해요. 셸이 \`${name}\`라는 명령을 찾지 못했어요. \`help\`를 입력하면 쓸 수 있는 명령을 볼 수 있어요.`];
}

/* 경로를 찾다가 멈춘 이유를 설명한다. */
function lostPath(w, snap) {
  const { fs, cwd } = snap;
  const here = fs.at(w.stop);
  if (w.err === 'ENOTDIR') return ['폴더가 아니라 파일이에요', `${josa(w.stop, '은', '는')} 파일이라서 그 안으로 더 들어갈 수 없어요.`];
  const names = here && here.dir ? [...here.kids.keys()] : [];
  const sameLetters = names.find((n) => n.toLowerCase() === w.miss.toLowerCase());
  if (sameLetters) return ['대소문자가 달라요', `${josa(w.miss, '은', '는')} 없지만 ${josa(sameLetters, '은', '는')} 있어요. 리눅스는 대문자와 소문자를 서로 다른 이름으로 봐요.`];
  const spaced = names.find((n) => n.startsWith(w.miss + ' '));
  if (spaced) return ['이름에 띄어쓰기가 있어요', `셸은 띄어쓰기를 만나면 거기서 이름이 끝났다고 생각해요. \`"${spaced}"\`처럼 따옴표로 감싸면 하나의 이름으로 읽어요.`];
  const exists = (p) => !!fs.at(p);
  if (w.abs && exists(`${cwd}/${w.path}`)) return ['맨 앞의 / 때문에 다른 곳을 찾았어요', `\`/\`로 시작하면 맨 위에서부터 찾아요. 맨 위에는 ${josa(w.miss, '이', '가')} 없어요. 현재 폴더 안에서 찾으려면 어떻게 적어야 할까요?`];
  if (!w.abs && !w.path.startsWith('.') && exists('/' + w.path)) return ['현재 폴더에는 없어요', `맨 앞에 \`/\`가 없어서 현재 폴더 \`${cwd}\` 안에서 찾았어요. 찾는 것이 맨 위에 있다면 경로를 어디서 시작해야 할까요?`];
  if (['new', 'to', 'write'].includes(w.role) && w.dir === null) return ['중간에 있어야 할 폴더가 없어요', `\`${w.stop}\` 안에 \`${w.miss}\` 폴더가 아직 없어서 그 아래에 만들 수 없어요. 폴더를 먼저 만들어 주세요.`];
  const near = closest(w.miss, names);
  if (near) return ['비슷한 이름이 있어요', `${josa(w.miss, '은', '는')} 없어요. 혹시 ${josa(near, '을', '를')} 찾고 있나요?`];
  return ['그런 이름이 없어요', `\`${w.stop}\` 안에서 ${josa(w.miss, '을', '를')} 찾지 못했어요. \`ls\`로 어떤 이름이 있는지 먼저 확인해 보세요.`];
}

const BIT = { 4: '읽기(r)', 2: '쓰기(w)', 1: '실행(x)' };
const ROLE = { u: '소유자', g: '그룹', o: '그 외 사용자' };

function denied(d) {
  const what = d.dir ? '폴더' : '파일';
  const why = d.dir && d.bit === 2 ? '폴더에 쓰기(w) 권한이 있어야 그 안에 무언가를 만들거나 지울 수 있어요.'
    : d.dir && d.bit === 1 ? '폴더에 실행(x) 권한이 있어야 그 안으로 들어갈 수 있어요.' : '';
  return [`${BIT[d.bit]} 권한이 없어요`, `\`${d.path}\` ${what}의 소유자는 \`${d.own}\`, 그룹은 \`${d.grp}\`예요. \`${d.who.name}\` 계정은 ‘${ROLE[d.role]}’에 해당하는데, 그 칸에 ${BIT[d.bit]} 권한이 없어요. ${why}`];
}

/* 오류 문장에서 원인을 골라 설명한다. 위에 있는 것부터 확인한다. */
const WHY = [
  [/-r not specified/, '폴더는 그냥 복사할 수 없어요', '폴더 안의 내용까지 통째로 복사하려면 `-r` 옵션이 필요해요.'],
  [/rm: .*Is a directory/, '폴더라서 지우지 않았어요', '`rm`은 기본적으로 파일만 지워요. 폴더를 안의 내용까지 지우려면 `-r`이 필요해요. 되돌릴 수 없으니 `ls`로 안을 먼저 확인하세요.'],
  [/Is a directory|is a directory/, '파일이 아니라 폴더예요', '이 명령은 파일의 내용을 다뤄요. 폴더 안에 무엇이 있는지 보려면 `ls`를 쓰세요.'],
  [/File exists/, '같은 이름이 이미 있어요', '한 폴더 안에는 같은 이름을 두 번 쓸 수 없어요. 다른 이름을 쓰거나, 이미 있는 것을 확인해 보세요.'],
  [/not empty/, '폴더가 비어 있지 않아요', '`rmdir`은 빈 폴더만 지워요. 안에 무엇이 있는지 `ls`로 확인해 보세요.'],
  [/not a directory|Not a directory/, '도착할 곳이 폴더가 아니에요', '여러 개를 한 번에 옮기거나 이름 끝에 `/`를 붙이려면 도착할 곳이 이미 있는 폴더여야 해요.'],
  [/same file/, '원본과 도착할 곳이 같아요', '같은 파일을 같은 자리에 둘 수는 없어요. 다른 이름이나 다른 폴더를 적어 주세요.'],
  [/into itself|subdirectory of itself|Invalid argument/, '자기 자신 안으로는 넣을 수 없어요', '상자를 그 상자 안에 넣을 수 없는 것과 같아요. 폴더 바깥을 도착할 곳으로 정해 주세요.'],
  [/missing destination/, '도착할 곳이 빠졌어요', '원본 다음에 어디로 보낼지 한 칸 띄고 적어 주세요.'],
  [/missing .*operand|Usage: grep/, '대상이 빠졌어요', '명령어 뒤에 무엇을 다룰지 한 칸 띄고 적어 주세요.'],
  [/too many arguments/, '이동할 곳은 하나만 적어야 해요', '이름에 띄어쓰기가 있는 폴더라면 `"폴더 이름"`처럼 따옴표로 감싸 주세요.'],
  [/invalid option|requires an argument/, '옵션을 읽지 못했어요', '`-` 뒤의 글자가 옵션이에요. `--help`를 붙이면 쓸 수 있는 옵션을 볼 수 있어요.'],
  [/invalid mode/, '권한 표기가 맞지 않아요', '`640`처럼 0부터 7까지의 숫자 세 개나, `u+x` 같은 기호로 적어 주세요.'],
  [/invalid (user|group)/, '그런 사용자나 그룹이 없어요', '`소유자:그룹` 순서로 적었는지, 이름이 맞는지 확인해 보세요.'],
  [/unquoted pattern|must precede/, '별표를 셸이 먼저 바꿔 버렸어요', '`*`를 따옴표 없이 쓰면 셸이 현재 폴더의 파일 이름들로 바꾼 뒤에 `find`에 넘겨요. `"*.log"`처럼 따옴표로 감싸 주세요.'],
  [/dangerous to operate/, '맨 위 폴더는 지울 수 없어요', '`/`를 지우면 시스템 전체가 사라져요. 실제로도 막혀 있는 명령이에요.'],
  [/refusing to remove/, '현재 폴더와 상위 폴더는 이렇게 지울 수 없어요', '`.`은 현재 폴더, `..`은 한 단계 위 폴더를 뜻해요. 지울 대상의 이름을 정확히 적어 주세요.'],
  [/not in the sudoers/, '이 계정은 관리자 권한을 쓸 수 없어요', '서버 관리자가 허용한 계정만 `sudo`를 쓸 수 있어요. 실제 업무에서는 담당자에게 요청해야 해요.'],
  [/not resolve hostname/, '그런 이름의 서버를 찾지 못했어요', '서버 이름의 철자를 확인해 보세요.'],
];

const quote = (paths) => paths.map((p) => `\`${p}\``).join(', ');
/* wc가 출력한 숫자들의 이름 */
const countsOf = (t) => t.kinds.map((k) => ({ l: '줄 수', w: '단어 수', m: '글자 수', c: '바이트 수' })[k]).join(', ');

/* -n이나 -i로 덮어쓰지 않았을 때, 지우지 않겠다고 답했을 때 */
const SAME = ['바뀐 것이 없어요', '파일과 폴더가 모두 그대로 있어요.'];

/* 성공한 명령에서 무슨 일이 있었는지 설명한다. */
function success(t, pipe) {
  const acts = (k) => t.acts.filter((a) => a.k === k);
  const act = (k) => acts(k)[0];
  const cwd = pipe.b.cwd;
  const quiet = '출력이 없으면 성공이에요. `ls`로 직접 확인해 보세요.';
  if (t.sink) {
    const f = nameOf(t.sink.path);
    if (t.sink.how === '>>') return ['파일 끝에 덧붙였어요', `화면 대신 \`${f}\`의 맨 끝에 추가했어요. 원래 있던 내용은 그대로예요.`];
    return t.sink.old ? ['파일을 새로 썼어요', `화면 대신 \`${f}\`에 저장했어요. \`>\`는 파일을 비우고 쓰기 때문에 원래 있던 내용은 사라졌어요.`]
      : ['화면 대신 파일에 저장했어요', `결과가 \`${f}\`에 들어갔어요. 화면에 아무것도 안 보이는 게 정상이에요.`];
  }
  if (pipe.length > 1) return ['명령을 이어 붙였어요', '앞 명령의 출력이 화면 대신 다음 명령으로 들어갔어요. 화면에는 마지막 결과만 나와요.'];
  switch (t.name) {
    case 'pwd': return ['현재 위치를 확인했어요', `지금은 \`${cwd}\`에 있어요. 위치를 확인했을 뿐, 이동하거나 바뀐 것은 없어요.`];
    case 'cd': {
      const w = t.walks[0];
      const { from, to } = act('cd');
      if (from === to) return ['이동했지만 같은 자리예요', `지금도 \`${to}\`에 있어요.${to === '/' ? ' 여기가 맨 위라서 더 올라갈 곳이 없어요.' : ''}`];
      const how = !w || !t.argv[1] ? '`cd`만 입력하면 내 홈 폴더로 돌아가요.' : /^~/.test(t.words[1]?.raw || '') ? '`~`는 내 홈 폴더를 뜻해요.'
        : w.abs ? `맨 앞에 \`/\`가 있어서 맨 위에서부터 찾았어요.`
        : w.path.startsWith('..') ? '`..`은 한 단계 위 폴더를 뜻해요.' : `\`${w.path}\` 앞에 \`/\`가 없어서 현재 폴더 안에서 찾았어요.`;
      return ['폴더 이동은 성공했어요', `지금은 \`${to}\`에 있어요. ${how}`];
    }
    case 'ls': {
      const lists = acts('list');
      if (lists.length === 1 && !lists[0].names.length) return ['빈 폴더예요', '안에 아무것도 없어서 출력도 없어요. 오류가 아니에요.'];
      const away = lists.some((a) => a.path !== cwd);
      return ['목록만 보여줬어요', `${away ? `${quote([...new Set(lists.map((a) => a.path))])}의 내용을 봤지만, ` : ''}현재 위치는 그대로 \`${cwd}\`예요.${lists.some((a) => a.all) ? ' 이름이 `.`으로 시작하는 항목은 평소에 숨겨져 있어요.' : ''}`];
    }
    case 'mkdir': return ['새 폴더를 만들었어요', `${quote(acts('new').map((a) => a.path))} 폴더가 생겼어요. ${quiet}`];
    case 'touch': return act('new') ? ['빈 파일을 만들었어요', `${quote(acts('new').map((a) => a.path))} 파일이 생겼어요. ${quiet}`] : ['수정 시각만 바뀌었어요', '이미 있는 파일이라 내용은 그대로 두고 시각만 지금으로 바꿨어요.'];
    case 'cp': {
      const [m, ...more] = acts('copy');
      if (!m) return SAME;
      if (more.length) return ['복사했어요', `원본 ${more.length + 1}개는 그대로 있고, \`${upOf(m.to)}\` 안에 복사본이 생겼어요. ${quiet}`];
      return ['복사했어요', `원본 ${josa(nameOf(m.from), '은', '는')} 그대로 있고, ${josa(m.to, '이', '가')} ${m.over ? '새 내용으로 덮어써졌어요.' : '새로 생겼어요.'} ${quiet}`];
    }
    case 'mv': {
      const [m, ...more] = acts('move');
      if (!m) return SAME;
      if (more.length) return ['옮겼어요', `${more.length + 1}개가 이제 \`${upOf(m.to)}\` 안에 있어요. 복사와 달리 원래 자리에는 남아 있지 않아요.`];
      return upOf(m.from) === upOf(m.to) ? ['이름을 바꿨어요', `${josa(nameOf(m.from), '이', '가')} ${josa(nameOf(m.to), '으로', '로')} 바뀌었어요. 같은 폴더 안에서 옮기면 이름을 바꾸는 것과 같아요.`]
        : ['옮겼어요', `이제 \`${m.to}\`에 있어요. 복사와 달리 원래 자리에는 남아 있지 않아요.`];
    }
    case 'rm': case 'rmdir': return act('del') ? ['지웠어요', `${[...acts('del').slice(0, -1).map((a) => `\`${a.path}\``), josa(acts('del').at(-1).path, '이', '가')].join(', ')} 사라졌어요. 실제로는 휴지통을 거치지 않아서 되돌릴 수 없어요.`] : SAME;
    case 'cat': return t.out ? ['파일 내용을 모두 출력했어요', '읽기만 했기 때문에 파일은 바뀌지 않았어요. 긴 파일이라면 `less`나 `head`가 보기 편해요.'] : ['내용이 없는 파일이에요', '파일은 있지만 안이 비어 있어서 출력도 없어요.'];
    case 'head': return ['앞부분만 출력했어요', `맨 위에서부터 ${chunks(t.out).length}줄을 보여줬어요. 파일은 그대로예요.`];
    case 'tail': return ['끝부분만 출력했어요', '맨 아래쪽 줄을 보여줬어요. 로그는 새 기록이 끝에 쌓이기 때문에 자주 써요.'];
    case 'grep': {
      const { lines, keep, how } = act('lines');
      const some = `${lines.length.toLocaleString()}줄 가운데 ${keep.length.toLocaleString()}줄이`;
      return how === 'l' ? ['파일 이름만 출력했어요', '찾는 글자가 들어 있는 파일의 이름이에요. 줄 내용은 나오지 않아요.']
        : how === 'c' ? ['줄 수만 출력했어요', `${some} 조건에 맞아요. 줄 내용 대신 개수만 나와요.`]
        : [`찾는 글자가 ${how === 'v' ? '없는' : '있는'} 줄만 출력했어요`, `${some} 남았어요. 원본 파일은 바뀌지 않았어요.`];
    }
    case 'find': return act('find').hits.length ? ['조건에 맞는 것을 찾았어요', `하위 폴더까지 ${act('find').seen.length}곳을 살펴보고 ${act('find').hits.length}개를 찾았어요. 이름을 찾은 것이라 파일 내용은 열어 보지 않았어요.`] : ['맞는 것이 없어요', '끝까지 찾아봤지만 조건에 맞는 이름이 없어요. 시작 폴더와 이름을 다시 확인해 보세요.'];
    case 'wc': return ['개수를 셌어요', `${t.kinds.length > 1 ? '앞에서부터' : '앞의 숫자가'} ${countsOf(t)}예요.`];
    case 'sort': return ['순서대로 늘어놓았어요', '정렬한 결과만 보여줬어요. 원본 파일의 순서는 그대로예요.'];
    case 'chmod': {
      const [m, ...more] = acts('mode');
      const letters = (n) => rwx(n >> 6) + rwx(n >> 3) + rwx(n);
      if (more.length) return ['권한을 바꿨어요', `\`${nameOf(m.path)}\` 등 ${more.length + 1}개의 권한을 바꿨어요. \`ls -l\`로 확인할 수 있어요.`];
      return m.a === m.b ? ['이미 같은 권한이에요', `\`${nameOf(m.path)}\`의 권한은 원래 \`${letters(m.a)}\`예요. 바뀐 것은 없어요.`]
        : ['권한을 바꿨어요', `\`${nameOf(m.path)}\`의 권한이 \`${letters(m.a)}\`에서 \`${letters(m.b)}\`로 바뀌었어요. \`ls -l\`로 확인할 수 있어요.`];
    }
    case 'chown': { const m = act('own'); return ['소유자 정보를 바꿨어요', `이제 소유자는 \`${m.b.own}\`, 그룹은 \`${m.b.grp}\`예요. 권한 글자는 그대로지만 누구에게 적용되는지가 달라졌어요.`]; }
    case 'whoami': case 'id': case 'groups': return ['계정을 확인했어요', t.sudo ? '`sudo`로 실행하는 동안에는 관리자(root)로 일해요.' : '파일 권한은 이 계정과 그룹을 기준으로 판단해요.'];
    case 'hostname': return ['서버 이름을 확인했어요', `지금 입력하는 명령은 모두 \`${pipe.b.host}\`에서 실행돼요.`];
    case 'uname': return act('os').name === 'Linux' ? ['여기는 리눅스예요', '`Linux`라고 나오면 리눅스예요. 어떤 리눅스인지는 `cat /etc/os-release`로 볼 수 있어요.']
      : ['여기는 맥이에요', '`Darwin`은 맥 운영체제의 바탕이 되는 시스템의 이름이에요. 명령은 리눅스와 거의 같지만 옵션과 결과가 조금씩 달라요.'];
    case 'df': return ['디스크 사용량을 확인했어요', '`Use%`가 100%에 가까우면 새 기록을 저장하지 못해 서비스가 멈출 수 있어요.'];
    case 'du': return ['차지하는 크기를 확인했어요', '왼쪽이 크기, 오른쪽이 경로예요. 가장 큰 곳부터 한 단계씩 들어가며 원인을 좁혀 보세요.'];
    case 'ssh': return [`${pipe.b.host}에 접속했어요`, '이제부터 입력하는 명령은 이 서버에서 실행돼요. `exit`를 입력하면 원래 자리로 돌아가요.'];
    case 'exit': return ['접속을 끝냈어요', '내 연결만 끊어졌어요. 서버는 계속 켜져 있어요.'];
    case 'clear': return ['화면을 지웠어요', '글자만 지웠어요. 파일과 현재 위치는 그대로예요.'];
    case 'echo': return ['글자를 그대로 출력했어요', '`>`나 `>>`를 붙이면 화면 대신 파일에 저장할 수 있어요.'];
    case 'less': return ['한 화면씩 보고 있어요', 'Space로 다음 화면, b로 이전 화면으로 가요. q를 누르면 터미널로 돌아와요.'];
    case 'history': return ['입력했던 명령이에요', '방향키 ↑를 누르면 최근 명령부터 다시 불러올 수 있어요.'];
    default: return t.name.includes('/') || ['bash', 'sh'].includes(t.name) ? ['스크립트를 실행했어요', '파일에 적힌 명령이 위에서부터 차례로 실행됐어요.'] : null;
  }
}

function coach(res) {
  const say = (tone, [title, text]) => ({ tone, title, text });
  if (res.need === 'more') return say('info', ['아직 문장이 끝나지 않았어요', '따옴표가 닫히지 않았거나 `|` 뒤가 비어 있어서 셸이 다음 줄을 기다려요. 이어서 입력하거나 Ctrl+C로 취소하세요.']);
  if (res.need === 'ask' && /^zsh/.test(res.out.at(-1).s)) return say('info', ['정말 모두 지울지 물어보고 있어요', '맥의 셸(zsh)은 `*`로 한꺼번에 지울 때 한 번 더 물어봐요. 리눅스는 묻지 않고 바로 지워요. 그대로 두려면 `n`을 입력하세요.']);
  if (res.need === 'ask') return say('info', ['정말 할지 물어보고 있어요', '`y`를 입력하면 실행하고, `n`을 입력하면 그대로 둬요.']);
  if (res.need === 'stdin') return say('info', ['키보드 입력을 기다리고 있어요', '읽을 파일을 적지 않아서 직접 입력하기를 기다려요. 멈춘 게 아니에요. Ctrl+C를 누르면 빠져나올 수 있어요.']);
  if (res.syntax) return say('bad', ['문장을 읽지 못했어요', '기호 앞뒤에 빠진 것이 없는지 확인해 보세요. `|`와 `>` 뒤에는 꼭 무언가가 와야 해요.']);
  if (res.sim) return say('info', ['이 실습에서 다루지 않는 기능이에요', res.sim]);
  const pipe = res.pipes.at(-1);
  if (!pipe) return null;
  const t = pipe.find((x) => x.code && x.err) || pipe.at(-1);
  const deny = t.acts.find((a) => a.k === 'deny');
  const mac = Shell.host(res.was).os === 'mac' && macCoach(t);
  if (mac) return say(mac[0], mac.slice(1));
  if (t.code && t.err) {
    if (t.code === 127 && !t.name.includes('/')) return say('bad', notFound(t.name));
    if (deny) return say('bad', denied(deny));
    if (t.acts.some((a) => a.k === 'notowner')) return say('bad', t.name === 'chown'
      ? ['소유자는 관리자만 바꿀 수 있어요', '파일을 남에게 떠넘기는 일을 막기 위해서예요. 앞에 `sudo`를 붙이면 관리자 권한으로 실행해요.']
      : ['내 파일이 아니에요', '권한은 파일의 소유자나 관리자만 바꿀 수 있어요. `ls -l`로 소유자를 확인해 보세요.']);
    const lost = t.walks.find((w) => w.err);
    if (lost) return say('bad', lostPath(lost, pipe.a));
    const known = WHY.find(([re]) => re.test(t.err));
    return say('bad', known ? known.slice(1) : ['오류가 났어요', '터미널에 나온 문장에서 마지막 부분이 원인이에요. 천천히 읽어 보세요.']);
  }
  if (t.name === 'grep' && t.code === 1) {
    const { lines, how } = t.acts.find((a) => a.k === 'lines') || { lines: [] };
    const word = t.argv.slice(1).find((a) => a[0] !== '-') || '';
    if (how === 'v') return say('info', ['남은 줄이 없어요', `모든 줄에 ${josa(word, '이', '가')} 들어 있어서 출력할 줄이 없어요. 오류는 아니에요.`]);
    const other = lines.some((l) => l.toLowerCase().includes(word.toLowerCase()));
    return say('info', ['맞는 줄이 없어요', other ? '대소문자가 다른 줄은 있어요. `-i`를 붙이면 대소문자를 무시하고 찾아요.' : `${josa(word, '이', '가')} 들어 있는 줄이 없어서 ${how === 'c' ? '`0`이 나왔어요' : '출력도 없어요'}. 오류는 아니에요.`]);
  }
  if (res.follow) return say('info', ['새 기록을 지켜보고 있어요', '새 줄이 쌓일 때마다 이어서 보여줘요. 충분히 봤으면 Ctrl+C로 멈추세요. 보는 것만 멈추고 서비스에는 영향을 주지 않아요.']);
  const done = success(t, pipe);
  return done && say('ok', done);
}

/* 명령 해부: 한 줄을 조각으로 나누고 조각마다 뜻을 붙인다.
 * anatomy(line, mac) → [{ raw, kind: 'cmd' | 'opt' | 'arg' | 'op', note }] */
const OP_NOTE = { '|': '다음 명령으로', '>': '파일에 새로 쓰기', '>>': '파일 끝에 덧붙이기', '<': '파일에서 읽기', '2>': '오류만 파일로', '2>>': '오류만 덧붙이기', '&>': '모두 파일로', '2>&1': '오류도 함께', '&&': '성공하면 이어서', '||': '실패하면 대신', ';': '끝나면 이어서' };

/* 값을 받는 옵션의 값에 붙일 뜻: tail -n 5의 5는 '5줄' */
const VALUE_NOTE = { n: (v) => `${v}줄`, d: (v) => `${v}단계`, name: () => '찾을 이름', iname: () => '찾을 이름', type: (v) => ({ f: '파일만', d: '폴더만' })[v] || '종류', size: () => '기준 크기', maxdepth: (v) => `${v}단계` };
function anatomy(line, mac) {
  let list;
  try { list = parse(lex(line)); } catch { return []; }
  const out = [];
  const add = (raw, kind, note = '') => out.push({ raw, kind, note });
  list.forEach(({ pipe, next }, k) => {
    pipe.forEach((cmd, i) => {
      if (i) add('|', 'op', OP_NOTE['|']);
      const words = cmd.words.map((w) => ({ raw: w.raw, text: w.parts.map((p) => p.t).join('') }));
      if (words[0]?.text === 'sudo') add(words.shift().raw, 'cmd', CMDS.sudo.ko);
      const [first, ...rest] = words;
      if (first) {
        const spec = CMDS[(ALIAS[first.text] || first.text).split(' ')[0]] || {};
        add(first.raw, 'cmd', spec.ko || (first.text.includes('/') ? '이 파일을 실행' : '모르는 명령'));
        let end = Infinity;
        const isOpt = (w) => /^-./.test(w.text) && w.text !== '--' && rest.indexOf(w) < end;
        const takes = (w, j) => j > 0 && isOpt(rest[j - 1]) && ((spec.value || '').includes(rest[j - 1].text.at(-1)) || first.text === 'find');
        const isArg = (w, j) => !isOpt(w) && !takes(w, j);
        if (mac && ![...GNU_LIKE, 'find'].includes(first.text) && rest.some(isArg)) end = rest.findIndex(isArg); // 맥은 이름이 한 번 나오면 그 뒤를 모두 이름으로 읽는다
        const args = rest.filter(isArg);
        rest.forEach((w, j) => {
          if (isOpt(w)) {
            const key = w.text.slice(1);
            const notes = first.text === 'find' ? [spec.opts?.[key]] : [...key].filter((c) => !/\d/.test(c)).map((c) => spec.opts?.[c]);
            add(w.raw, 'opt', /^-\d+$/.test(w.text) ? '출력할 줄 수' : notes.filter(Boolean).join(' + ') || '옵션');
          } else if (takes(w, j)) add(w.raw, 'opt', (VALUE_NOTE[rest[j - 1].text.slice(1)] || VALUE_NOTE[rest[j - 1].text.at(-1)])(w.text));
          else if (spec === CMDS.echo) { if (w === args[0]) add(args.map((a) => a.raw).join(' '), 'arg', '출력할 글자'); }
          else add(w.raw, 'arg', spec.label ? spec.label(args.indexOf(w), args.length) : '대상');
        });
      }
      for (const { op, target } of cmd.redirs) {
        add(op, 'op', OP_NOTE[op]);
        if (target) add(target.raw, 'arg', op === '<' ? '읽을 파일' : '저장할 파일');
      }
    });
    if (k < list.length - 1) add(next, 'op', OP_NOTE[next]);
  });
  return out;
}
