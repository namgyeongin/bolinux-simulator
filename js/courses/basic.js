'use strict';
/* 기초 실습: 명령어가 처음인 사람을 위한 일곱 단원과 종합 미션
 *
 * 과정: { name, card 홈의 소개, env 화면 종류, os 고르지 않았을 때의 환경, user, hosts(os) 컴퓨터들, units }  번호는 index.html에서 불러온 순서대로 저절로 붙는다.
 * card: { when 누가 고르면 좋은가, text 배우는 내용, tags 쓰는 화면, show 미리 보기에서 칠 명령, color, wide 한 줄을 다 쓰는 카드인가 }
 * 단원: { no, name, sum, home 홈 폴더 내용, fs 최상위 폴더 추가, steps }  home·fs·cwd는 단계마다 다시 정할 수 있다.
 * free: 자유 실습에서 쓸 폴더 내용. vary는 환경마다 결과가 달라지는 명령이다: [제목, [[명령, [[어디에서, 결과], ...]], ...], 맺는말]
 * 환경마다 달라져야 하는 글: 글 안의 {os}, {host}, {sign}, {in 폴더}, {selinux? 글}은 lesson.js의 forOs()가 바꾼다. 그것으로 모자라면 on: { mac | rhel | debian | 버전의 id: { 바꿀 항목 } }을 적는다.
 * 단계는 세 종류이고, 글 안의 `코드`와 **강조**는 화면에서 꾸며진다.
 *   개념      { title, body, demo 시연할 명령, parts [글자, 뜻] }
 *   따라 하기 { title, why, what, read, use, cmd 입력할 명령, fails? 일부러 권한에 막혀 볼 파일의 경로, ok? }
 *   미션      { title, story, tree?, target? 목표 위치, goals 할 일, rules? 지켜야 할 조건, hints, answer 풀이, after 복기, react?, solo? 독립 실습 }
 * goals와 rules는 [{ t '~하기'로 끝나는 문장, ok(x) 이뤘는가, now(x) 지금은 어떤가 }]이고, x는 lesson.js의 look()이 만든다.
 *   goals  시작할 때 아직 안 된 일만 적는다. now는 지금 상태를 쉬운 말로 알려 준다.
 *   rules  처음부터 되어 있어서 지키기만 하면 되는 것과 푸는 방법. now는 어겼을 때만 글을 돌려준다.
 *   채점하는 경로의 홈 폴더는 ~로 적는다. 환경마다 /home/user와 /Users/user로 다르기 때문이다. */

const APP_LOG = `09:00:01 INFO server started
09:00:14 INFO login ok: minsu
09:01:02 WARN slow response: 1820ms
09:01:30 ERROR payment failed: card declined
09:02:11 INFO login ok: jiwoo
09:03:45 ERROR payment failed: timeout
09:04:02 INFO order created: 1041
09:05:19 WARN slow response: 2210ms
09:06:40 INFO logout: minsu
09:07:03 ERROR database connection lost
09:07:08 INFO database reconnected
09:08:51 WARN disk usage 81%
09:09:27 INFO order created: 1042
09:10:00 INFO health check ok
`;
const errorsOf = (text) => text.split('\n').filter((l) => l.includes('ERROR')).map((l) => l + '\n').join('');
const numbered = (text, word) => text.split('\n').flatMap((l, i) => (l.includes(word) ? [`${i + 1}:${l}\n`] : [])).join(''); // grep -n의 출력
const lastLines = (text, n) => text.trimEnd().split('\n').slice(-n).join('\n') + '\n';

const MANUAL = ['사내 서버 이용 안내', '', ...Array.from({ length: 78 }, (_, i) => (i % 13 === 0 ? `\n${i / 13 + 1}장. ${['접속하기', '폴더 규칙', '파일 이름', '백업', '권한', '문의'][i / 13]}` : `  ${Math.floor(i / 13) + 1}.${i % 13} 안내 문장입니다. 한 화면에 다 들어오지 않는 긴 문서예요.`)), '', '끝까지 읽어 주셔서 고맙습니다.'].join('\n') + '\n';

const TEAM_PLAN = '/srv/team/plan.txt';
const jpgs = (x, dir) => x.names(`~/${dir}`).filter((n) => n.endsWith('.jpg')).length;
const WORKLOG = '12-28 서버 점검 완료\n12-29 백업 완료\n12-30 권한 정리 완료\n';
const PAYMENT = '/srv/shop/batch/daily/payment.log';

const PEOPLE = { user: ['admin', 'team'], minsu: ['team'], jiwoo: [] };

COURSES.basic = {
  name: '기초 실습', env: 'linux', os: 'ubuntu24', user: 'user', on: { mac: { env: 'mac' } },
  card: {
    when: '터미널이 처음이라면', color: '#93318a', wide: true, tags: ['{os} 터미널', 'Windows 탐색기'],
    text: '여기서 시작하세요. 익숙한 Windows 탐색기와 나란히 보면서, 폴더 이동부터 권한까지 한 단원씩 익혀요.',
    show: ['pwd', 'ls', 'cat memo.txt', 'cd docs', 'ls -l'],
  },
  hosts: (os) => ({ [os.host]: machine(os.id, PEOPLE), ...(os.mac && { ubuntu: machine('ubuntu24', PEOPLE) }) }), // 맥에서는 ssh로 접속해 볼 서버가 하나 더 있다
  free: {
    home: {
      'memo.txt': '오전 10시 회의\n', 'report.txt': '4분기 보고서\n', 'app.log': APP_LOG,
      docs: { 'guide.txt': '안내\n', 'plan.txt': '올해 계획\n', 'to do.txt': '이름에 띄어쓰기가 있는 파일\n' }, notes: { 'todo.txt': '연습하기\n' }, photos: { 'sea.jpg': 'jpg', 'mountain.jpg': 'jpg' },
    },
    homes: { minsu: { 'diary.txt': F('비밀 일기\n', { mode: 0o600 }) } },
    fs: { data: { 'sales.csv': '1월,120\n2월,135\n3월,98\n' } },
    vary: [
      ['리눅스와 맥은 무엇이 다른가요?', [
        ['uname', [['리눅스', '`Linux`라고 답해요'], ['맥', '`Darwin`이라고 답해요']]],
        ['ls docs -l', [['리눅스', '`docs` 안을 자세히 보여줘요'], ['맥', '`-l`도 이름으로 읽어서 오류가 나요']]],
        ['cat MEMO.txt', [['리눅스', '그런 파일이 없다고 해요'], ['맥', '`memo.txt`를 찾아서 보여줘요']]],
        ['find -name "*.txt"', [['리눅스', '지금 폴더에서 찾아요'], ['맥', '찾을 곳을 적지 않아서 오류가 나요']]],
        ['cp -r docs/ photos', [['리눅스', '`docs` 폴더가 통째로 들어가요'], ['맥', '`docs` 안의 파일만 들어가요']]],
        ['rm docs/*', [['리눅스', '묻지 않고 바로 지워요'], ['맥', '정말 지울지 한 번 물어봐요']]],
      ], '**옵션은 이름 앞에, 이름은 대소문자까지 그대로** 적으면 어디서나 통해요. 회사 서버는 대부분 리눅스라서, 맥을 쓰더라도 접속한 뒤에는 리눅스 문법을 써요.'],
      ['리눅스끼리는 무엇이 다른가요?', [
        ['cat /etc/os-release', [['리눅스', '종류와 버전이 나와요. 처음 보는 서버라면 이것부터 확인하세요'], ['맥', '이 파일이 없어요']]],
        ['ll', [['우분투', '숨김 파일까지 자세히 보여줘요'], ['데비안', '그런 명령이 없다고 해요'], ['레드햇 계열', '숨김 파일은 빼고 자세히 보여줘요'], ['맥', '그런 명령이 없다고 해요']]],
        ['dnf install git', [['우분투', '없는 명령이라고 해요. `apt`를 써요'], ['데비안', '없는 명령이라고 해요. `apt`를 써요'], ['레드햇 계열', '프로그램을 설치하는 명령이에요. 옛 버전은 `yum`을 써요'], ['맥', '없는 명령이라고 해요']]],
        ['ls -l memo.txt', [['우분투', '권한이 `-rw-rw-r--`처럼 나와요'], ['레드햇 계열', '권한 끝에 점이 하나 더 붙기도 해요. 보안 기능의 표시예요']]],
        ['groups', [['우분투', '관리자 그룹의 이름이 `sudo`예요'], ['데비안', '관리자 그룹의 이름이 `sudo`예요'], ['레드햇 계열', '관리자 그룹의 이름이 `wheel`이에요'], ['맥', '관리자 그룹의 이름이 `admin`이에요']]],
      ], '파일을 다루는 명령은 어느 리눅스에서나 거의 같아요. 달라지는 것은 주로 **프로그램을 설치하는 명령, 줄임말, 오류 문장**이에요. 여기 나온 권한과 줄임말은 처음 설치했을 때의 예시라서, 회사 서버는 관리자가 다르게 정해 두었을 수 있어요.'],
    ],
  },
  units: [
    /* ───────────────────────── 01 ───────────────────────── */
    {
      no: '01', name: '터미널과 친해지기', sum: 'GUI와 CLI, 프롬프트, 폴더 구조',
      home: { 'readme.txt': '연습용 파일이에요.\n', notes: { 'todo.txt': '터미널 연습하기\n' }, photos: { 'sea.jpg': 'jpg', 'mountain.jpg': 'jpg' } },
      steps: [
        {
          title: '클릭 대신 글자로 부탁해요',
          body: ['탐색기에서는 폴더를 눌러서 안을 봐요. 터미널에서는 `ls`라고 적고 Enter를 눌러요. **부탁하는 방법만 다르고, 보고 있는 파일은 똑같아요.**',
            '검은 화면이 터미널이에요. 여기에 명령을 입력하면, 탐색기 화면에서는 폴더와 파일이 어떻게 바뀌었는지, 모션그래픽에서는 명령이 한 일을 움직임으로 볼 수 있어요.',
            '탐색기에서 하던 일을 어떤 명령으로 하는지 궁금하면, 탐색기의 폴더를 두 번 누르거나 모션그래픽의 폴더를 눌러 보세요.'],
          demo: 'ls',
        },
        {
          title: '프롬프트 읽기',
          why: '터미널에는 `user@{host}:~$`라는 글자가 먼저 떠 있어요. 이것을 프롬프트라고 해요. 지금 누가, 어느 컴퓨터의, 어디에서 일하는지 알려 줘요.',
          partsIn: 'why', parts: [['user', '내 계정'], ['@{host}', '컴퓨터 이름'], [':~', '현재 위치'], ['$', '입력을 기다림']],
          what: '`{sign}` 뒤에 `whoami`를 입력하고 Enter를 누르세요. *Who am I?*를 붙여 쓴 명령으로, 지금 어떤 계정으로 일하는지 물어봐요.',
          read: '아랫줄에 `user`가 나와요. 이 화면에서는 **프롬프트 뒤에 적힌 것이 내가 입력한 명령, 그 아랫줄이 컴퓨터의 대답**이에요.',
          use: '모르는 글자가 나오면 **마우스로 긁어 보세요.** 프롬프트의 `@`, `~`, `$`는 물론이고, 입력한 명령과 출력된 글자의 뜻도 바로 알려 드려요. 프롬프트의 모양은 컴퓨터마다 달라서 맥은 `$` 대신 `%`로 끝나요. 같은 명령도 결과가 조금씩 다를 수 있으니 **실무에서는 내가 쓰는 환경부터 확인하세요.**',
          cmd: 'whoami',
          on: {
            rhel: { why: '터미널에는 `[user@{host} ~]$`라는 글자가 먼저 떠 있어요. 이것을 프롬프트라고 해요. 지금 누가, 어느 컴퓨터의, 어디에서 일하는지 알려 줘요.', parts: [['[user', '내 계정'], ['@{host}', '컴퓨터 이름'], [' ~', '현재 위치'], [']$', '입력을 기다림']] },
            mac: {
              why: '터미널에는 `user@{host} ~ %`라는 글자가 먼저 떠 있어요. 이것을 프롬프트라고 해요. 지금 누가, 어느 컴퓨터의, 어디에서 일하는지 알려 줘요.', parts: [['user', '내 계정'], ['@{host}', '컴퓨터 이름'], [' ~', '현재 위치'], [' %', '입력을 기다림']],
              use: '모르는 글자가 나오면 **마우스로 긁어 보세요.** 프롬프트의 `@`, `~`, `%`는 물론이고, 입력한 명령과 출력된 글자의 뜻도 바로 알려 드려요. 프롬프트의 모양은 컴퓨터마다 달라서 리눅스는 대개 `%` 대신 `$`로 끝나요. 같은 명령도 결과가 조금씩 다를 수 있으니 **실무에서는 내가 쓰는 환경부터 확인하세요.**',
            },
          },
        },
        {
          title: '맨 위 폴더 들여다보기',
          why: 'Windows에는 C 드라이브, D 드라이브가 있죠. 리눅스에는 드라이브 글자가 없고 모든 폴더가 `/` 하나에서 시작해요. 이 맨 위 폴더를 루트라고 불러요.',
          what: '`ls /`를 입력하세요. `ls`는 목록(list)을 보여 달라는 명령이고 `/`는 들여다볼 폴더예요. 명령과 경로 사이는 띄어 써서 나눠요.',
          read: '`home`, `etc`, `tmp` 같은 이름이 보여요. 대부분 시스템이 쓰는 폴더예요. 내 파일은 `home` 안의 `user`에 있어요.',
          use: '처음 보는 서버에 접속했을 때 어떤 폴더가 있는지 살펴보는 첫걸음이에요.',
          cmd: 'ls /',
          on: { mac: {
            why: 'Finder는 내 홈 폴더부터 보여 주지만, 맥에서도 모든 폴더는 `/` 하나에서 시작해요. 이 맨 위 폴더를 루트라고 불러요. 리눅스도 똑같아요.',
            read: '`Applications`, `Users`, `tmp` 같은 이름이 보여요. 대부분 시스템이 쓰는 폴더예요. 내 파일은 `Users` 안의 `user`에 있어요. 리눅스에서는 `Users`의 이름이 home이에요.',
          } },
        },
        {
          title: '화면을 지워도 괜찮을까요?',
          story: '터미널이 글자로 가득 차서 정리하려고 해요. 화면을 깨끗이 지운 다음, 내 파일이 그대로 있는지 목록을 출력해서 확인하세요.',
          goals: [
            { t: '터미널 화면 깨끗이 지우기', ok: (x) => x.ran('clear') },
            { t: '지운 다음, 현재 폴더의 목록 출력하기', ok: (x) => { const at = x.pipes.findIndex((p) => p.some((t) => t.name === 'clear' && !t.help && !t.code)); return at >= 0 && x.pipes.slice(at + 1).some((p) => p.some((t) => t.acts.some((a) => a.k === 'list' && !a.one && a.path === x.home)) && x.names('~').every((n) => n[0] === '.' || p.out.includes(n))); } },
          ],
          hints: ['화면을 지우는 명령은 ‘깨끗하게 하다’라는 뜻의 영어 단어예요.', '`clear`로 화면을 지우고, 목록을 보는 `ls`를 입력하세요.'],
          answer: ['clear', 'ls'],
          after: '`clear`는 화면의 글자만 지워요. 파일에는 아무 일도 일어나지 않으니 마음 놓고 써도 돼요.',
        },
        {
          title: '사진 폴더의 목록 출력하기', solo: true,
          story: '`photos` 폴더에 어떤 사진이 있는지 이름을 출력하세요. 현재 위치는 옮기지 않아도 돼요.',
          goals: [{ t: '`photos` 폴더의 목록 출력하기', ok: (x) => x.outs.some((o) => o.includes('sea.jpg') && o.includes('mountain.jpg')), now: () => '사진 이름이 아직 화면에 나오지 않았어요' }],
          hints: ['`ls /`에서 `/` 자리에 다른 폴더 이름을 적어 보세요.'],
          answer: ['ls photos'],
          after: '입력한 줄과 출력된 줄을 구분할 수 있다면 터미널을 읽을 준비가 끝났어요.',
        },
      ],
    },

    /* ───────────────────────── 02 ───────────────────────── */
    {
      no: '02', name: '경로 탐색', sum: 'pwd, ls, cd',
      fs: { data: { 'sales.csv': '1월,120\n2월,135\n', backup: {} } },
      home: { data: { 'memo.txt': '개인 메모\n' }, docs: { 2026: { 'plan.txt': '올해 계획\n' }, 'guide.txt': '안내\n' }, photos: { 'sea.jpg': 'jpg' } },
      steps: [
        {
          title: '주소를 알면 어디든 갈 수 있어요',
          body: ['터미널에서는 폴더의 주소를 **경로**라고 불러요. 적는 방법은 두 가지예요.',
            '**절대경로**는 `/`로 시작해요. 맨 위에서부터 적은 전체 주소라서 내가 어디에 있든 같은 곳을 가리켜요.',
            '**상대경로**는 `/` 없이 시작해요. ‘여기서 두 번째 골목’처럼 지금 위치에서 찾아가는 길이에요.'],
          demo: 'cd /data',
        },
        {
          title: '내 위치 확인하기',
          why: '탐색기에서 새 폴더를 만들면 지금 열어 둔 폴더 안에 생기죠. 터미널에서도 똑같아요. 엉뚱한 곳에 폴더를 만들지 않으려면 먼저 내가 어디에 있는지 확인하세요.',
          what: '`pwd`를 입력하고 Enter를 누르세요. *print working directory*의 줄임말로, 지금 작업 중인 폴더의 주소를 보여 달라는 뜻이에요. 터미널에서는 폴더를 ‘디렉터리’, 주소를 ‘경로’라고 불러요.',
          read: '`/home/user`가 보인다면 지금은 `home` 안의 `user` 폴더에 있어요. 위치를 확인했을 뿐, 이동하거나 파일을 바꾸지는 않았어요.',
          use: '여기서 `mkdir notes`를 실행하면 지금 폴더 안에 `notes`가 생겨요. 전체 경로는 `/home/user/notes`예요.',
          cmd: 'pwd',
        },
        {
          title: '이동하지 않고 다른 폴더 보기',
          why: '다른 폴더에 무엇이 있는지 궁금할 때마다 그곳으로 갈 필요는 없어요. 제자리에서 들여다보기만 할 수도 있어요.',
          what: '`ls /data`를 입력하세요. `ls` 뒤에 폴더 경로를 적으면 그 폴더의 목록을 보여줘요.',
          read: '`backup`과 `sales.csv`가 보여요. 프롬프트의 `~`는 그대로예요. **보기만 했고 이동하지는 않았어요.**',
          cmd: 'ls /data',
          on: { mac: { use: '`/data`는 연습하려고 만들어 둔 폴더예요. 실제 맥에서는 맨 위에 이런 폴더를 새로 만들 수 없어요.' } },
        },
        {
          title: '현재 폴더 안으로 들어가기',
          why: '탐색기에서 폴더를 더블클릭해 들어가듯, 터미널에서는 `cd`로 이동해요. *change directory*의 줄임말이에요.',
          what: '`cd docs`를 입력하세요. `docs` 앞에 `/`가 없으니 현재 폴더 안에서 찾아요.',
          read: '아무 출력도 없어요. **명령은 성공하면 대개 조용해요.** 대신 프롬프트의 끝이 `{in docs}`로 바뀌었어요.',
          cmd: 'cd docs', ok: (x) => x.at('~/docs'),
        },
        {
          title: '한 단계 위로 올라가기', setup: ['cd docs'],
          why: '잘못 들어왔을 때 탐색기의 위쪽 화살표를 누르죠. 터미널에서는 점 두 개가 ‘한 단계 위’를 뜻해요.',
          what: '`cd ..`를 입력하세요. `cd`와 `..` 사이를 띄어야 해요.',
          read: '프롬프트의 끝이 다시 `{in ~}`로 바뀌었어요. `docs`를 감싸고 있던 `/home/user`로 돌아왔다는 뜻이에요.',
          use: '`cd ../photos`처럼 이어 쓰면 위로 올라갔다가 옆 폴더로 바로 들어갈 수 있어요.',
          cmd: 'cd ..', ok: (x) => x.at('~'),
          on: { mac: { why: '잘못 들어왔을 때 Finder에서는 뒤로 가기(`<`)를 누르죠. 터미널에서는 점 두 개가 ‘한 단계 위’를 뜻해요.' } },
        },
        {
          title: '같은 이름의 두 폴더', target: '/data',
          home: { data: {} }, fs: { data: {} },
          story: '`data`라는 폴더가 두 곳에 있어요. **절대경로를 사용해** 최상위 폴더 바로 아래의 `/data`로 이동하세요.',
          tree: '/\n├── data          ← 목표\n└── home\n    └── user      ← 출발\n        └── data',
          goals: [{ t: '`/data`로 이동하기', ok: (x) => x.at('/data'), now: hereNow }],
          rules: [{ t: '절대경로(`/`로 시작하는 경로)로 이동하기', ok: (x) => x.cmds.some((t) => t.name === 'cd' && !t.sub && t.walks[0]?.abs && t.walks[0].end === '/data'), now: (x) => (x.at('/data') ? '도착은 했지만 상대경로로 갔어요. `/`로 시작하는 경로로 한 번 더 이동해 보세요.' : '') }],
          hints: ['절대경로는 맨 위 폴더를 뜻하는 글자로 시작해요.', '맨 위 폴더는 `/`예요. 그 뒤에 폴더 이름을 이어서 적어 보세요.', '`cd /data`를 입력하세요.'],
          answer: ['cd /data'],
          react: (x, r) => {
            if (x.at('~/data')) return '목표인 `/data`를 찾으려면 경로를 어디서 시작해야 할까요?';
            if (r.pipes.at(-1)?.some((t) => t.name === 'ls' && t.acts.some((a) => a.path === '/data'))) return '`ls`는 들여다보기만 해요. 그곳으로 가려면 이동하는 명령을 써야 해요.';
            return null;
          },
          after: '이름이 같아도 경로가 다르면 다른 폴더예요. 헷갈릴 때는 `/`로 시작하는 절대경로가 가장 확실해요.',
        },
        {
          title: '옆 폴더로 건너가기', target: '/home/user/photos',
          cwd: '/home/user/docs/2026',
          story: '지금은 `docs` 안의 `2026` 폴더에 있어요. **상대경로만 사용해** `photos` 폴더로 이동하세요. 몇 번에 나누어 가도 괜찮아요.',
          tree: '/home/user\n├── docs\n│   └── 2026      ← 출발\n└── photos        ← 목표',
          goals: [{ t: '`photos` 폴더로 이동하기', ok: (x) => x.at('~/photos'), now: hereNow }],
          rules: [{ t: '상대경로(`/`나 `~`로 시작하지 않는 경로)만 쓰기', ok: (x) => { const go = x.cmds.filter((t) => t.name === 'cd' && !t.code && !t.sub); return go.length > 0 && go.every((t) => t.argv[1] && !t.walks[0]?.abs); }, now: (x) => (x.cmds.some((t) => t.name === 'cd' && !t.code) ? `상대경로가 아닌 방법으로 이동했어요. ${RESET}` : '') }],
          hints: ['`photos`로 가려면 먼저 몇 단계 위로 올라가야 할까요?', '`..`은 한 단계 위예요. `../..`처럼 이어 쓰면 두 단계를 올라가요.', '`cd ../../photos`를 입력하세요.'],
          answer: ['cd ../../photos'],
          after: '두 단계 올라가서 `photos`로 내려왔어요. `cd ..`를 두 번 하고 `cd photos`를 해도 같은 곳에 도착해요.',
        },
        {
          title: '처음 보는 폴더에서 길 찾기', solo: true,
          fs: { srv: { archive: { 2025: { spring: {}, autumn: { 'photo.zip': 'zip' } }, 2026: { spring: { 'draft.txt': '초안\n' }, autumn: { 'final-report.txt': '최종 보고서\n' } } }, shared: { 'notice.txt': '공지\n' } } },
          home: {},
          story: '`/srv` 아래 어딘가에 `final-report.txt`가 있어요. `ls`로 살펴보면서 그 파일이 들어 있는 폴더를 찾아 이동하세요.',
          goals: [{ t: '`final-report.txt`가 들어 있는 폴더로 이동하기', ok: (x) => x.at('/srv/archive/2026/autumn') && x.has('/srv/archive/2026/autumn/final-report.txt'), now: (x) => `${hereNow(x)}. 여기에는 그 파일이 없어요` }],
          hints: ['`ls /srv`로 시작해서 한 단계씩 들어가 보세요.', '폴더 이름에 연도와 계절이 있어요. 2026년부터 살펴보세요.'],
          answer: ['ls /srv/archive/2026', 'cd /srv/archive/2026/autumn', 'ls'],
          after: '`ls`로 살펴보고 `cd`로 이동하는 것이 낯선 서버에서 길을 찾는 기본 방법이에요.',
        },
      ],
    },

    /* ───────────────────────── 03 ───────────────────────── */
    {
      no: '03', name: '파일 조작', sum: 'mkdir, touch, cp, mv, rm',
      home: { 'memo.txt': '오전 10시 회의\n', 'draft.txt': '보고서 초안\n', 'old.txt': '지난 자료\n' },
      steps: [
        {
          title: '조용하면 성공이에요',
          body: ['파일을 만들고, 복사하고, 옮기고, 지우는 명령은 성공하면 **아무 말도 하지 않아요.** 처음에는 멈춘 것처럼 보이지만 잘된 거예요.',
            '그래서 명령을 실행한 뒤에는 `ls`로 결과를 직접 확인하는 습관이 중요해요. 여기서는 실수해도 위쪽의 **되돌리기**로 돌아올 수 있으니 마음껏 해 보세요.'],
          demo: 'cp memo.txt memo-copy.txt',
        },
        {
          title: '새 폴더 만들기',
          why: '회의 자료를 모아 둘 폴더가 필요해요. 탐색기에서는 ‘새로 만들기 → 폴더’를 누르죠.',
          what: '`mkdir notes`를 입력하세요. *make directory*의 줄임말이고, 뒤에 새 폴더의 이름을 적어요.',
          read: '출력은 없지만 `notes` 폴더가 생겼어요. 경로를 따로 적지 않았으니 **현재 폴더 안에** 만들어져요.',
          cmd: 'mkdir notes', ok: (x) => x.node('~/notes')?.dir,
          on: { mac: { why: '회의 자료를 모아 둘 폴더가 필요해요. Finder에서는 ‘파일 → 새로운 폴더’를 누르죠.' } },
        },
        {
          title: '빈 파일 만들기', setup: ['mkdir notes'],
          why: '아직 쓸 내용은 없지만 파일부터 만들어 두고 싶을 때가 있어요.',
          what: '`touch notes/todo.txt`를 입력하세요. `notes/`까지가 폴더, 그 뒤가 파일 이름이에요.',
          read: '`notes` 안에 크기가 0인 `todo.txt`가 생겼어요. 이미 있는 파일에 쓰면 내용은 그대로 두고 수정 시각만 바꿔요.',
          cmd: 'touch notes/todo.txt', ok: (x) => x.text('~/notes/todo.txt') === '',
        },
        {
          title: '원본을 남기고 복사하기', setup: ['mkdir notes', 'touch notes/todo.txt'],
          why: '중요한 파일은 고치기 전에 복사본을 만들어 두면 안전해요.',
          what: '`cp memo.txt notes/`를 입력하세요. `cp` 뒤에 **원본**, 그다음에 **도착할 곳**을 적어요. 순서가 중요해요.',
          read: '`memo.txt`는 제자리에 있고, `notes` 안에 같은 파일이 하나 더 생겼어요.',
          use: '`cp memo.txt memo-0930.txt`처럼 도착할 곳에 새 이름을 적으면 이름이 다른 복사본이 생겨요.',
          cmd: 'cp memo.txt notes/', ok: (x) => x.same('~/memo.txt', '~/notes/memo.txt') && x.same('~/memo.txt'),
        },
        {
          title: '이름 바꾸기',
          why: '초안이 완성됐어요. 파일 이름도 바꿔 볼까요? 터미널에는 이름만 바꾸는 명령이 따로 없어서 `mv`를 써요.',
          what: '`mv draft.txt report.txt`를 입력하세요. *move*의 줄임말이에요. 같은 폴더 안에서 다른 이름으로 옮기면 이름을 바꾼 것과 같아요.',
          read: '`draft.txt`는 사라지고 `report.txt`가 생겼어요. 내용은 그대로예요.',
          use: '`mv report.txt notes/`처럼 도착할 곳에 폴더를 적으면 그 폴더로 옮겨요.',
          cmd: 'mv draft.txt report.txt', ok: (x) => x.same('~/draft.txt', '~/report.txt') && !x.has('~/draft.txt'),
        },
        {
          title: '파일 지우기',
          why: '더는 필요 없는 파일을 정리해요. 탐색기와 가장 크게 다른 점이 있으니 잘 봐 두세요.',
          what: '`rm old.txt`를 입력하세요. *remove*의 줄임말이에요.',
          read: '정말 지울지 묻지 않고 바로 사라져요. **휴지통을 거치지 않아서 실제로는 되돌릴 수 없어요.**',
          use: '걱정될 때는 `rm -i old.txt`처럼 `-i`를 붙이세요. 지우기 전에 한 번 물어봐요.',
          cmd: 'rm old.txt', ok: (x) => x.gone('~/old.txt'),
        },
        {
          title: '사진만 골라서 옮기기',
          home: { downloads: { 'beach.jpg': 'jpg', 'cat.jpg': 'jpg', 'todo.txt': '장보기\n' } },
          story: '`downloads` 폴더에 사진과 메모가 섞여 있어요. 홈 폴더에 `photos` 폴더를 만들고 **사진 두 장만** 그리로 옮기세요.',
          tree: '/home/user        ← 현재 위치\n└── downloads\n    ├── beach.jpg\n    ├── cat.jpg\n    └── todo.txt',
          goals: [
            { t: '홈 폴더에 `photos` 폴더 만들기', ok: (x) => x.node('~/photos')?.dir, now: () => '`photos` 폴더가 아직 없어요' },
            { t: '사진 `beach.jpg`와 `cat.jpg`를 `photos`로 옮기기', ok: (x) => ['beach.jpg', 'cat.jpg'].every((n) => x.same(`~/downloads/${n}`, `~/photos/${n}`)) && !jpgs(x, 'downloads'), now: (x) => (jpgs(x, 'photos') === 2 && !jpgs(x, 'downloads') ? '이름은 같지만 원래 사진이 아니에요. ' + UNDO : `사진이 \`photos\`에 ${jpgs(x, 'photos')}장, \`downloads\`에 ${jpgs(x, 'downloads')}장 있어요`) },
          ],
          rules: [{ t: '`todo.txt`는 `downloads`에 그대로 두기', ok: (x) => x.same('~/downloads/todo.txt'), now: (x) => `\`todo.txt\`${x.has('~/downloads/todo.txt') ? '의 내용이 달라졌어요' : '가 원래 자리에 없어요'}. ${UNDO}` }],
          hints: ['폴더를 먼저 만들고, 그다음에 파일을 옮기세요.', '`mv`는 원본을 여러 개 적을 수 있어요. 마지막에 적은 것이 도착할 폴더예요.', '`mkdir photos` 다음에 `mv downloads/beach.jpg downloads/cat.jpg photos/`를 입력하세요.'],
          answer: ['mkdir photos', 'mv downloads/*.jpg photos/', 'ls photos'],
          after: '`*.jpg`처럼 쓰면 `.jpg`로 끝나는 파일을 한꺼번에 고를 수 있어요. 옮기기 전에 `ls downloads/*.jpg`로 무엇이 선택되는지 먼저 확인하면 안전해요.',
        },
        {
          title: '이름에 띄어쓰기가 있는 파일',
          home: { 'old report.txt': '2025년 보고서\n', 'memo.txt': '메모\n' },
          story: '`old report.txt`의 이름을 `report-2025.txt`로 바꾸세요. 이름 가운데에 띄어쓰기가 있다는 점에 주의하세요.',
          goals: [{
            t: '`old report.txt`의 이름을 `report-2025.txt`로 바꾸기', ok: (x) => x.text('~/report-2025.txt') === '2025년 보고서\n' && !x.has('~/old report.txt'),
            now: (x) => (!x.has('~/old report.txt') ? '`old report.txt`는 없어졌지만 `report-2025.txt`가 생기지 않았어요' : x.has('~/report-2025.txt') ? '새 파일이 생겼지만 `old report.txt`도 남아 있어요' : '이름이 아직 `old report.txt`예요'),
          }],
          hints: ['셸은 띄어쓰기를 기준으로 단어를 나눠요. `old`와 `report.txt`가 서로 다른 파일로 읽혀요.', '이름 전체를 따옴표로 감싸면 하나로 읽어요.', '`mv "old report.txt" report-2025.txt`를 입력하세요.'],
          answer: ['mv "old report.txt" report-2025.txt', 'ls'],
          after: '`old\\ report.txt`처럼 띄어쓰기 앞에 `\\`를 붙여도 돼요. Tab 키로 이름을 자동완성하면 셸이 알아서 붙여 줘요.',
        },
        {
          title: '폴더째 백업하고 정리하기', solo: true,
          home: { project: { 'plan.txt': '계획\n', src: { 'main.txt': '본문\n' }, tmp: { 'cache1.txt': '임시\n', 'cache2.txt': '임시\n' } } },
          story: '정리하기 전에 `project` 폴더를 통째로 `project-backup`으로 복사해 두세요. 그런 다음 원래 `project` 안의 `tmp` 폴더만 지우세요.',
          goals: [
            { t: '`project`를 통째로 `project-backup`에 복사하기', ok: (x) => x.same('~/project', '~/project-backup'), now: (x) => (!x.has('~/project-backup') ? '`project-backup` 폴더가 아직 없어요' : x.has('~/project-backup/tmp') ? '`project-backup`에 빠지거나 내용이 달라진 파일이 있어요' : '`project-backup`에 `tmp`가 빠졌어요. 지우기 전에 복사해야 해요') },
            { t: '원래 `project`에서 `tmp` 폴더만 지우기', ok: (x) => !x.has('~/project/tmp'), now: () => '`project` 안에 `tmp`가 아직 있어요' },
          ],
          rules: [{ t: '`project`의 다른 파일은 그대로 두기', ok: (x) => x.same('~/project/plan.txt') && x.same('~/project/src'), now: () => `남아 있어야 할 파일이 없어지거나 달라졌어요. ${UNDO}` }],
          hints: ['폴더를 복사하거나 지울 때는 ‘속까지 모두’를 뜻하는 옵션이 필요해요.', '`cp`와 `rm` 모두 `-r`을 붙이면 폴더를 다룰 수 있어요.'],
          answer: ['cp -r project project-backup', 'ls project-backup', 'rm -r project/tmp', 'ls project'],
          after: '지우기 전에 복사본부터 만드는 순서가 핵심이에요. 순서가 바뀌면 백업에도 `tmp`가 남지 않아요.',
        },
      ],
    },

    /* ───────────────────────── 04 ───────────────────────── */
    {
      no: '04', name: '파일 읽기', sum: 'cat, head, tail, less',
      home: { 'notice.txt': '[공지]\n금요일 오후 6시에 서버를 점검합니다.\n작업 중인 파일을 미리 저장해 주세요.\n', 'access.log': makeLog(200), 'manual.txt': MANUAL },
      steps: [
        {
          title: '열지 않고 읽어요',
          body: ['탐색기에서는 파일을 더블클릭해 메모장으로 열죠. 터미널에서는 파일 내용을 화면에 바로 출력해요.',
            '짧은 파일은 `cat`으로 한 번에, 긴 파일은 `head`와 `tail`로 필요한 부분만, 처음부터 천천히 읽을 때는 `less`를 써요. 모두 **읽기만 하기 때문에 파일은 바뀌지 않아요.**'],
          demo: 'cat notice.txt',
        },
        {
          title: '앞부분만 보기',
          why: '`access.log`는 200줄이나 돼요. 어떤 모양인지 알려면 맨 위 몇 줄이면 충분해요.',
          what: '`head -n 3 access.log`를 입력하세요. `-n 3`은 세 줄만 보여 달라는 옵션이에요.',
          read: '맨 위 세 줄만 나와요. `-n`을 쓰지 않으면 10줄을 보여줘요.',
          cmd: 'head -n 3 access.log', ok: (x) => x.did('head', (o) => o === makeLog(200).split('\n').slice(0, 3).join('\n') + '\n'),
        },
        {
          title: '끝부분만 보기',
          why: '로그는 새 기록이 맨 아래에 쌓여요. 방금 무슨 일이 있었는지 보려면 끝부분을 봐야 해요.',
          what: '`tail -n 3 access.log`를 입력하세요. *tail*은 꼬리라는 뜻이에요.',
          read: '가장 최근 기록 세 줄이 나와요. 시각을 보면 `head`의 결과보다 훨씬 뒤라는 걸 알 수 있어요.',
          cmd: 'tail -n 3 access.log', ok: (x) => x.did('tail', (o) => o === lastLines(makeLog(200), 3)),
        },
        {
          title: '한 화면씩 넘기며 읽기',
          why: '긴 문서를 `cat`으로 출력하면 순식간에 지나가요. `less`는 책장을 넘기듯 한 화면씩 보여줘요.',
          what: '`less manual.txt`를 입력하세요. **Space로 다음 화면, b로 이전 화면**으로 넘기고, 다 봤으면 **q**를 눌러 나오세요.',
          read: '화면이 문서로 바뀌고 맨 아래에 파일 이름이나 `:`이 보여요. q를 누르면 원래 터미널로 돌아와요.',
          use: '갇힌 것 같아도 당황하지 마세요. q만 기억하면 언제든 나올 수 있어요.',
          cmd: 'less manual.txt',
        },
        {
          title: '방금 무슨 일이 있었을까요?',
          home: { 'server.log': makeLog(500, { 498: 'WARN  memory usage 92%', 499: 'ERROR out of memory', 500: 'INFO  server stopped' }) },
          story: '서버가 방금 멈췄어요. `server.log`는 500줄이에요. 전부 볼 필요 없이 **가장 최근 기록 5줄만** 출력해서 원인을 확인하세요.',
          goals: [{ t: '`server.log`의 마지막 5줄만 출력하기', ok: (x) => x.outs.includes(lastLines(x.was('~/server.log'), 5)), now: (x) => { const n = chunks(lastOut(x)).length; return !n ? '아직 출력한 내용이 없어요' : n === 5 ? '5줄이 나왔지만 로그의 끝부분이 아니에요' : `${n}줄이 나왔어요. 맨 끝의 5줄만 나와야 해요`; } }],
          hints: ['새 기록은 파일의 끝에 쌓여요.', '`tail`에 줄 수를 정하는 `-n` 옵션을 붙여 보세요.', '`tail -n 5 server.log`를 입력하세요.'],
          answer: ['tail -n 5 server.log'],
          after: '마지막에서 두 번째 줄의 `out of memory`가 원인이에요. 메모리가 부족해서 서버가 멈췄어요.',
        },
        {
          title: '제목과 결론만 확인하기', solo: true,
          home: { 'report.txt': ['고객 만족도 조사 보고서', '', ...Array.from({ length: 60 }, (_, i) => `${i + 1}번 응답: ${['만족', '보통', '매우 만족', '불만족'][i % 4]}`), '', '결론: 응답자의 75%가 보통 이상으로 답했습니다.', '다음 조사는 내년 3월에 진행합니다.'].join('\n') + '\n' },
          story: '`report.txt`는 65줄짜리 보고서예요. **첫 줄의 제목**과 **마지막 두 줄의 결론**을 각각 출력하세요. 전체를 한꺼번에 출력하지는 마세요.',
          goals: [
            { t: '첫 줄(제목)만 출력하기', ok: (x) => x.outs.includes('고객 만족도 조사 보고서\n'), now: () => '첫 줄 하나만 나온 출력이 아직 없어요' },
            { t: '마지막 두 줄(결론)만 출력하기', ok: (x) => x.outs.includes(lastLines(x.was('~/report.txt'), 2)), now: () => '마지막 두 줄만 나온 출력이 아직 없어요' },
          ],
          rules: [{ t: '보고서 전체를 한꺼번에 출력하지 않기', ok: (x) => !x.outs.some((o) => chunks(o).length > 40), now: () => `보고서 전체를 출력했어요. ${RESET}` }],
          hints: ['앞부분을 보는 명령과 끝부분을 보는 명령을 각각 사용하세요.'],
          answer: ['head -n 1 report.txt', 'tail -n 2 report.txt'],
          after: '긴 파일도 필요한 부분만 골라 보면 금방 파악할 수 있어요.',
        },
      ],
    },

    /* ───────────────────────── 05 ───────────────────────── */
    {
      no: '05', name: '검색', sum: 'find, grep',
      home: { 'app.log': APP_LOG, work: { 2025: { 'budget.csv': '2025 예산\n', 'photo.jpg': 'jpg' }, 2026: { 'plan.txt': '계획\n', q4: { 'summary.txt': '요약\n' } } }, 'readme.txt': '안내\n' },
      steps: [
        {
          title: '이름을 찾을까, 내용을 찾을까',
          body: ['찾는 일에는 두 종류가 있어요. 도서관에서 **책 제목**으로 찾는 것과, **책 속 문장**으로 찾는 것이 다르듯이요.',
            '`find`는 파일의 **이름**으로 찾고, `grep`은 파일 **안의 글자**로 찾아요. 무엇을 알고 있는지에 따라 명령을 고르세요.'],
          demo: 'find . -name "*.txt"',
        },
        {
          title: '이름으로 파일 찾기',
          why: '예산 파일이 있었는데 어느 폴더에 뒀는지 기억나지 않아요. 폴더를 하나씩 열어 보는 대신 한 번에 찾아봐요.',
          what: '`find . -name budget.csv`를 입력하세요. `.`은 현재 폴더부터 찾으라는 뜻이고, `-name` 뒤에 찾을 이름을 적어요.',
          read: '`./work/2025/budget.csv`가 나와요. 맨 앞의 `.`은 현재 폴더예요. 파일이 있는 경로를 알려 줄 뿐, 열거나 옮기지는 않아요.',
          use: '이름의 일부만 안다면 `"*.csv"`처럼 `*`를 쓰세요. `*`가 들어가면 꼭 따옴표로 감싸야 해요.',
          cmd: 'find . -name budget.csv', ok: (x) => x.did('find', (o) => /^\S*work\/2025\/budget\.csv\n$/.test(o)),
        },
        {
          title: '내용에서 줄 찾기',
          why: '로그에는 정상 기록과 오류 기록이 섞여 있어요. 오류만 골라서 보고 싶어요.',
          what: '`grep ERROR app.log`를 입력하세요. `grep` 뒤에 **찾을 글자**, 그다음에 **파일**을 적어요.',
          read: '`ERROR`가 들어 있는 줄만 통째로 나와요. 나머지 줄은 안 보일 뿐 파일에는 그대로 있어요.',
          cmd: 'grep ERROR app.log', ok: (x) => x.did('grep', (o) => o === errorsOf(APP_LOG)),
        },
        {
          title: '몇 번째 줄인지 함께 보기',
          why: '오류가 난 줄을 찾았다면 그 앞뒤도 봐야겠죠. 몇 번째 줄인지 알면 찾아가기 쉬워요.',
          what: '`grep -n ERROR app.log`를 입력하세요. `-n`은 줄 번호(number)를 붙여 달라는 옵션이에요.',
          read: '`4:09:01:30 ERROR …`처럼 맨 앞에 줄 번호가 붙어요.',
          use: '`-i`를 붙이면 `error`, `Error`처럼 대소문자가 달라도 찾아요. `-in`처럼 옵션을 붙여 쓸 수도 있어요.',
          cmd: 'grep -n ERROR app.log', ok: (x) => x.did('grep', (o) => o === numbered(APP_LOG, 'ERROR')),
        },
        {
          title: '사라진 계약서 찾기',
          fs: { srv: { docs: { sales: { 2025: { 'invoice.pdf': 'pdf' }, 2026: { signed: { 'contract.pdf': 'pdf' }, 'quote.pdf': 'pdf' } }, hr: { 'form.pdf': 'pdf' } } } }, home: {},
          story: '공유 폴더 `/srv/docs` 어딘가에 `contract.pdf`가 있어요. 위치를 찾은 다음 **그 파일이 들어 있는 폴더로 이동**하세요.',
          goals: [{ t: '`contract.pdf`가 들어 있는 폴더로 이동하기', ok: (x) => x.at('/srv/docs/sales/2026/signed') && x.has('/srv/docs/sales/2026/signed/contract.pdf'), now: (x) => `${hereNow(x)}. 여기에는 그 파일이 없어요` }],
          hints: ['파일의 이름을 알고 있어요. `find`와 `grep` 중 무엇을 써야 할까요?', '`find` 바로 뒤에 찾기 시작할 폴더를 적어요.', '`find /srv/docs -name contract.pdf`로 경로를 찾고, 그 폴더로 `cd` 하세요.'],
          answer: ['find /srv/docs -name contract.pdf', 'cd /srv/docs/sales/2026/signed'],
          after: '찾은 경로에서 마지막 파일 이름을 뺀 앞부분이 폴더예요.',
        },
        {
          title: '대소문자가 섞인 기록 찾기',
          home: { 'server.log': '10:01 INFO start\n10:02 Timeout while loading page\n10:03 INFO ok\n10:05 WARN timeout: db\n10:06 INFO ok\n10:08 ERROR TIMEOUT payment\n10:09 INFO end\n' },
          story: '`server.log`에 시간 초과 기록이 있어요. 그런데 `Timeout`, `timeout`, `TIMEOUT`처럼 제각각으로 적혀 있어요. **세 줄을 모두, 줄 번호와 함께** 한 번에 출력하세요.',
          goals: [{ t: '시간 초과 기록 세 줄을 줄 번호와 함께 출력하기', ok: (x) => x.outs.includes('2:10:02 Timeout while loading page\n4:10:05 WARN timeout: db\n6:10:08 ERROR TIMEOUT payment\n'), now: (x) => { const n = (lastOut(x).match(/timeout/gi) || []).length; return !n ? '아직 찾은 줄이 없어요' : chunks(lastOut(x)).length > n ? '다른 줄까지 함께 나왔어요' : n < 3 ? `세 줄 가운데 ${n}줄만 나왔어요` : '세 줄을 모두 찾았어요. 줄 번호도 붙여 보세요'; } }],
          hints: ['대소문자를 무시하는 옵션과 줄 번호를 붙이는 옵션이 필요해요.', '`-i`와 `-n`을 함께 쓰세요. `-in`처럼 붙여도 돼요.', '`grep -in timeout server.log`를 입력하세요.'],
          answer: ['grep -in timeout server.log'],
          after: '로그를 남기는 프로그램마다 표기가 달라요. 무언가 빠진 것 같으면 `-i`를 붙여 다시 찾아보세요.',
        },
        {
          title: '어느 파일에 적어 뒀더라?', solo: true,
          home: { notes: { 'meeting.txt': '10시 회의\n발표 자료 준비\n', 'shopping.txt': '우유, 달걀\n', trip: { 'day1.txt': '바다 보기\n', 'packing.txt': '충전기 챙기기\n송장 번호 5521-8890\n' }, 'ideas.txt': '블로그 글감\n' } },
          story: '`notes` 폴더 어딘가에 ‘송장’ 번호를 적어 뒀어요. 파일 이름은 기억나지 않아요. 그 파일을 찾아서 홈 폴더에 `found.txt`라는 이름으로 **복사**하세요.',
          goals: [{ t: '송장 번호가 적힌 파일을 홈 폴더에 `found.txt`로 복사하기', ok: (x) => x.text('~/found.txt') === '충전기 챙기기\n송장 번호 5521-8890\n', now: (x) => (x.has('~/found.txt') ? '`found.txt`의 내용이 송장 번호를 적어 둔 파일과 달라요' : '홈 폴더에 `found.txt`가 아직 없어요') }],
          rules: [{ t: '원래 파일은 그 자리에 그대로 두기', ok: (x) => x.same('~/notes'), now: (x) => (x.has('~/notes/trip/packing.txt') ? `원래 파일이 달라졌어요. ${UNDO}` : `원래 파일이 사라졌어요. 옮기지 말고 복사해야 해요. ${UNDO}`) }],
          hints: ['내용을 알고 이름을 모를 때 쓰는 명령을 떠올려 보세요.', '`grep`에 `-r`을 붙이면 폴더 안의 모든 파일을 찾아봐요.'],
          answer: ['grep -r 송장 notes', 'cp notes/trip/packing.txt found.txt', 'cat found.txt'],
          after: '내용으로 찾을 때는 `grep -r`, 이름으로 찾을 때는 `find`. 이 구분만 확실하면 웬만한 파일은 찾을 수 있어요.',
        },
      ],
    },

    /* ───────────────────────── 06 ───────────────────────── */
    {
      no: '06', name: '데이터 흐름', sum: '파이프, 리다이렉션, wc',
      home: { 'app.log': APP_LOG },
      steps: [
        {
          title: '명령을 이어 붙이면',
          body: ['명령의 출력은 보통 화면으로 나와요. 이 흐름을 다른 곳으로 돌릴 수 있어요.',
            '`|`(파이프)는 앞 명령의 출력을 **다음 명령**으로 보내고, `>`는 화면 대신 **파일**로 보내요. 작은 명령을 이어 붙여 원하는 결과를 만드는 것이 터미널의 가장 큰 매력이에요.'],
          demo: 'grep ERROR app.log | wc -l',
        },
        {
          title: '줄 수 세기',
          why: '로그가 몇 줄인지, 오류가 몇 건인지 손으로 셀 수는 없어요.',
          what: '`wc -l app.log`를 입력하세요. *word count*의 줄임말이고, `-l`은 줄(line) 수만 세라는 옵션이에요.',
          read: '`14 app.log`가 나와요. 이 파일은 14줄이라는 뜻이에요.',
          cmd: 'wc -l app.log', ok: (x) => x.did('wc', (o) => o.trim() === '14 app.log'),
        },
        {
          title: '오류만 골라서 세기',
          why: '14줄 가운데 오류는 몇 줄일까요? 고르는 명령과 세는 명령을 이어 붙이면 돼요.',
          what: '`grep ERROR app.log | wc -l`을 입력하세요. `|`는 Enter 위쪽에 있는 `₩`(또는 `\\`) 키를 Shift와 함께 누르면 나와요.',
          read: '`3`만 나와요. `grep`이 고른 세 줄은 화면 대신 `wc`로 들어갔고, 화면에는 마지막 결과만 나왔어요.',
          cmd: 'grep ERROR app.log | wc -l', ok: (x) => x.did('grep wc', (o) => o.trim() === '3'),
        },
        {
          title: '결과를 파일에 저장하기',
          why: '찾은 오류를 동료에게 보내려면 파일로 저장해야 해요.',
          what: '`grep ERROR app.log > errors.txt`를 입력하세요. `>`는 화면으로 나갈 결과를 바로 뒤에 적은 파일에 담아요.',
          read: '화면에는 아무것도 나오지 않아요. 결과가 `errors.txt`로 들어갔기 때문이에요. `cat errors.txt`로 확인할 수 있어요.',
          use: '**조심하세요.** `>`는 파일을 비우고 새로 써요. 이미 있는 파일에 쓰면 원래 내용이 사라져요.',
          cmd: 'grep ERROR app.log > errors.txt', ok: (x) => x.text('~/errors.txt') === errorsOf(APP_LOG),
        },
        {
          title: '파일 끝에 덧붙이기', setup: ['grep ERROR app.log > errors.txt'],
          why: '저장한 파일의 끝에 메모를 남기고 싶어요. 이번에는 원래 내용을 지우면 안 돼요.',
          what: '`echo "checked" >> errors.txt`를 입력하세요. `echo`는 뒤의 글자를 출력하고, `>>`는 파일의 **맨 끝에** 덧붙여요.',
          read: '`cat errors.txt`로 보면 오류 세 줄 아래에 `checked`가 추가됐어요.',
          cmd: 'echo "checked" >> errors.txt', ok: (x) => x.text('~/errors.txt') === errorsOf(APP_LOG) + 'checked\n',
        },
        {
          title: '기존 기록을 지키며 한 줄 추가하기',
          home: { 'worklog.txt': WORKLOG },
          story: '작업 기록 파일 `worklog.txt`에 이미 세 줄이 적혀 있어요. 오늘의 결과 `12-31 log check done`을 **맨 끝에 한 줄 추가**하세요. 기존 기록은 한 글자도 바뀌면 안 돼요.',
          goals: [{ t: '`worklog.txt` 맨 끝에 `12-31 log check done` 추가하기', ok: (x) => addedTo(WORKLOG, x.text('~/worklog.txt')) === '12-31 log check done\n', now: (x) => addedNow(WORKLOG, x.text('~/worklog.txt')) }],
          rules: [{ t: '원래 있던 세 줄은 그대로 두기', ok: (x) => (x.text('~/worklog.txt') || '').startsWith(WORKLOG), now: () => `원래 있던 기록이 사라졌어요. ${UNDO}` }],
          hints: ['글자를 출력하는 명령과, 출력을 파일로 보내는 기호가 필요해요.', '`>`와 `>>` 중에서 원래 내용을 지우지 않는 것은 무엇일까요?', '`echo "12-31 log check done" >> worklog.txt`를 입력하세요.'],
          answer: ['echo "12-31 log check done" >> worklog.txt', 'cat worklog.txt'],
          after: '꺾쇠 하나 차이로 결과가 완전히 달라져요. 파일을 다루기 전에 `>`인지 `>>`인지 한 번 더 확인하세요.',
          compare: [['> 로 썼다면', '12-31 log check done', '기존 세 줄이 모두 사라져요'], ['>> 로 썼다면', '12-28 서버 점검 완료\n12-29 백업 완료\n12-30 권한 정리 완료\n12-31 log check done', '끝에 한 줄만 늘어나요']],
        },
        {
          title: '경고 개수 보고하기', solo: true,
          story: '`app.log`에 `WARN`이 들어 있는 줄이 몇 개인지 세어서, 그 **숫자만** `warn-count.txt`에 저장하세요.',
          goals: [{
            t: '`WARN`이 있는 줄의 개수를 `warn-count.txt`에 저장하기', ok: (x) => x.text('~/warn-count.txt')?.trim() === '3',
            now: (x) => { const t = x.text('~/warn-count.txt'); return t === undefined ? '`warn-count.txt`가 아직 없어요' : /^\s*\d+\n$/.test(t) ? `${josa(t.trim(), '이라고', '라고')} 적혀 있어요. 정확한 개수가 아니에요` : t ? '숫자 말고 다른 글자가 들어 있어요. 개수만 있어야 해요' : '`warn-count.txt`가 비어 있어요'; },
          }],
          hints: ['고르기, 세기, 저장하기를 차례로 이어 보세요.', '`|`로 두 명령을 잇고, 맨 끝에 `>`로 저장하세요.'],
          answer: ['grep WARN app.log | wc -l > warn-count.txt', 'cat warn-count.txt'],
          after: '파이프로 이어 붙인 전체의 마지막 출력이 `>`를 통해 파일로 들어가요. `grep -c WARN app.log > warn-count.txt`도 같은 결과예요.',
        },
      ],
    },

    /* ───────────────────────── 07 ───────────────────────── */
    {
      no: '07', name: '권한', sum: 'chmod, chown, 사용자와 그룹',
      home: { 'report.txt': F('4분기 보고서\n', { mode: 0o664 }), 'plan.txt': F('팀 계획\n', { mode: 0o664 }) },
      homes: { minsu: { 'diary.txt': F('비밀 일기\n', { mode: 0o600 }) } },
      fs: { srv: { team: D({ 'salary.txt': F('급여 자료\n', { own: 'minsu', mode: 0o600 }) }, { own: 'user', grp: 'team', mode: 0o775 }) } },
      steps: [
        {
          title: '누가, 무엇을 할 수 있을까요?',
          body: ['서버 한 대는 여러 사람이 함께 쓸 때가 많아요. 그래서 파일마다 **누가 무엇을 할 수 있는지** 정해져 있어요.',
            '사람은 **소유자, 그룹, 그 외 사용자** 세 칸으로 나누고, 할 수 있는 일은 **읽기(r), 쓰기(w), 실행(x)** 세 가지예요. 세 칸에 세 가지씩, 모두 아홉 개의 스위치라고 생각하면 쉬워요.'],
          demo: 'ls -l report.txt',
        },
        {
          title: '권한 글자 읽기',
          why: '권한 때문에 막혔을 때 가장 먼저 할 일은 지금 권한이 어떻게 되어 있는지 읽는 거예요.',
          what: '`ls -l`을 입력하세요. `-l`은 길게(long), 즉 자세히 보여 달라는 옵션이에요.',
          parts: [['-', '파일(d면 폴더)'], ['rw-', '소유자'], ['rw-', '그룹'], ['r--', '그 외']],
          read: '`-rw-rw-r--{selinux?.} 1 user user`에서 맨 앞 글자 다음부터 세 글자씩 끊어 읽어요. `-`는 그 권한이 꺼져 있다는 뜻이에요. 뒤의 `user user`는 소유자와 그룹이에요.{selinux? 권한 끝의 점(`.`)은 보안 기능이 켜져 있다는 표시라 지금은 넘어가도 돼요.}',
          cmd: 'ls -l', ok: (x) => x.did('ls', (o) => /-rw-rw-r--.*report\.txt/.test(o)),
          on: { mac: { read: '`-rw-rw-r--  1 user  staff`에서 맨 앞 글자 다음부터 세 글자씩 끊어 읽어요. `-`는 그 권한이 꺼져 있다는 뜻이에요. 뒤의 `user`와 `staff`는 소유자와 그룹이에요. `staff`는 맥의 모든 사용자가 기본으로 속하는 그룹이에요.' } },
        },
        {
          title: '숫자로 권한 정하기',
          why: '보고서를 팀원은 읽기만 하고, 다른 사람은 아예 못 보게 하고 싶어요.',
          what: '`chmod 640 report.txt`를 입력하세요. 숫자 하나가 한 칸이에요. **r은 4, w는 2, x는 1**이고 켜고 싶은 것을 더해요.',
          partsIn: 'what', parts: [['6', '소유자 4+2 = rw-'], ['4', '그룹 4 = r--'], ['0', '그 외 0 = ---']],
          read: '출력은 없어요. `ls -l report.txt`로 보면 `-rw-r-----{selinux?.}`로 바뀌어 있어요.',
          use: '숫자가 어렵다면 `chmod o-r report.txt`처럼 기호로도 쓸 수 있어요. ‘그 외(o)에게서 읽기(r)를 뺀다(-)’는 뜻이에요.',
          cmd: 'chmod 640 report.txt', ok: (x) => x.mode('~/report.txt') === '640',
        },
        {
          title: '권한 오류 읽기',
          why: '`Permission denied`는 고장이 아니에요. 문이 잠겨 있다는 안내예요. 일부러 한번 만나 볼게요.',
          what: '`cat /srv/team/salary.txt`를 입력하세요. 다른 사람(minsu)의 급여 자료예요.',
          read: '`Permission denied`가 나와요. 이 파일은 소유자인 `minsu`만 읽을 수 있고, 나(`user`)는 ‘그 외’에 해당해서 막혔어요. **누구의 파일인지, 나는 어느 칸인지**를 보면 이유를 알 수 있어요.',
          cmd: 'cat /srv/team/salary.txt', fails: '/srv/team/salary.txt',
          on: { mac: {
            why: '`Permission denied`는 고장이 아니에요. 문이 잠겨 있다는 안내예요. 일부러 한번 만나 볼게요.',
            read: '`Permission denied`가 나와요. 나(`user`)는 `minsu`와 같은 `staff` 그룹이지만, 그룹의 권한도 꺼져 있어서 소유자인 `minsu`만 읽을 수 있어요. **누구의 파일인지, 나는 어느 칸인지**를 보면 이유를 알 수 있어요.',
          } },
        },
        {
          title: '팀과 함께 쓰는 파일로 바꾸기', cwd: '/srv/team',
          fs: { srv: { team: D({ 'plan.txt': F('팀 계획\n', { own: 'user', mode: 0o660 }) }, { own: 'user', grp: 'team', mode: 0o775 }) } },
          why: '팀이 함께 쓰는 폴더 `/srv/team`에 `plan.txt`를 올려 두었는데 팀원이 열지 못해요. 파일이 나만의 그룹(`user`)에 속해 있기 때문이에요. 팀원이 속한 `team` 그룹의 파일로 바꾸면 팀원에게 그룹 권한이 적용돼요.',
          what: '`sudo chown user:team plan.txt`를 입력하세요. `chown`은 **소유자:그룹**을 바꾸는 명령이고, `sudo`는 관리자 권한으로 실행하라는 뜻이에요.',
          read: '`ls -l plan.txt`로 보면 `user team`으로 바뀌어 있어요. 권한 글자는 그대로지만 가운데 칸이 이제 `team` 그룹에 적용돼요. `sudo -u minsu cat plan.txt`로 팀원 `minsu`가 되어 열어 보면 정말 읽을 수 있어요.',
          use: '실제로는 `sudo`를 쓸 때 비밀번호를 물어봐요. 입력해도 화면에 아무것도 안 보이는데, 정상이에요.',
          cmd: 'sudo chown user:team plan.txt', ok: (x) => x.own(TEAM_PLAN) === 'user:team' && x.can('minsu', TEAM_PLAN, 4),
          on: { mac: { why: '팀이 함께 쓰는 폴더 `/srv/team`에 `plan.txt`를 올려 두었어요. 그런데 지금은 맥의 모든 사용자가 속한 `staff` 그룹의 파일이라 팀이 아닌 사람도 열 수 있어요. 팀원만 속한 `team` 그룹의 파일로 바꾸면 팀원에게만 그룹 권한이 적용돼요.' } },
        },
        {
          title: '나만 볼 수 있는 파일 만들기',
          home: { 'secret.txt': F('개인 정보\n', { mode: 0o664 }) },
          story: '`secret.txt`에 개인 정보가 들어 있어요. **나만 읽고 쓸 수 있고, 다른 사람은 아무것도 할 수 없게** 권한을 바꾸세요.',
          goals: [{ t: '그룹과 그 외 사용자의 권한 모두 끄기', ok: (x) => x.mode('~/secret.txt')?.endsWith('00'), now: (x) => permNow(x.node('~/secret.txt')) }],
          rules: [{ t: '소유자인 나는 지금처럼 읽고 쓸 수 있게 두기', ok: (x) => x.mode('~/secret.txt')?.[0] === '6' && x.mine('~/secret.txt') && x.same('~/secret.txt'), now: (x) => (x.has('~/secret.txt') && !x.mine('~/secret.txt') ? `파일의 소유자가 내가 아니에요. ${UNDO}` : x.has('~/secret.txt') && !x.same('~/secret.txt') ? `파일의 내용이 달라졌어요. ${UNDO}` : `내 권한이 달라졌어요. ${permNow(x.node('~/secret.txt'))}`) }],
          hints: ['읽기는 4, 쓰기는 2예요. 둘 다 켜려면 더하세요. 아무것도 켜지 않으면 0이에요.', '소유자, 그룹, 그 외 순서로 숫자 세 개를 적어요.', '`chmod 600 secret.txt`를 입력하세요.'],
          answer: ['chmod 600 secret.txt', 'ls -l secret.txt'],
          after: '비밀번호나 접속 열쇠처럼 남이 보면 안 되는 파일은 `600`이 기본이에요.',
        },
        {
          title: '팀원이 파일을 못 열어요',
          home: {}, cwd: '/srv/team',
          fs: { srv: { team: D({ 'plan.txt': F('팀 계획\n', { own: 'user', mode: 0o600 }) }, { own: 'user', grp: 'team', mode: 0o755 }) } }, // 폴더에 그룹 쓰기 권한이 있으면 팀원이 파일을 지우고 새로 만들 수 있다
          story: '`plan.txt`를 공유했는데 팀원 `minsu`가 열 수 없대요. `minsu`는 `team` 그룹에 속해 있어요. **팀원은 읽기만 할 수 있고, 팀이 아닌 사람은 볼 수 없게** 고쳐 주세요.',
          goals: [{
            t: '팀원 `minsu`가 `plan.txt`를 읽을 수 있게 하기', ok: (x) => x.can('minsu', TEAM_PLAN, 4),
            now: (x) => { const n = x.node(TEAM_PLAN); return n?.grp === 'team' && n.mode & 0o040 ? '파일의 권한은 맞지만 팀원이 `/srv/team` 폴더를 지나갈 수 없어요' : n?.grp === 'team' ? '파일의 그룹은 `team`이에요. 그룹에 읽기 권한도 필요해요' : n?.mode & 0o040 ? '그룹에 읽기 권한은 있지만 파일의 그룹이 `team`이 아니에요' : '`minsu`가 아직 읽을 수 없어요'; },
          }],
          rules: [
            { t: '팀원은 내용을 고칠 수 없게 하기', ok: (x) => !x.can('minsu', TEAM_PLAN, 2) && !x.can('minsu', '/srv/team', 2, 1), now: () => '팀원이 내용을 고칠 수도 있게 됐어요.' },
            { t: '팀이 아닌 `jiwoo`는 볼 수 없게 하기', ok: (x) => !x.can('jiwoo', TEAM_PLAN, 4), now: () => '팀이 아닌 사람도 볼 수 있게 됐어요.' },
            { t: '나는 지금처럼 읽고 쓸 수 있게 두기', ok: (x) => x.can('user', TEAM_PLAN, 4, 2), now: () => '이제 내가 읽거나 쓸 수 없어요.' },
          ],
          hints: ['먼저 `ls -l plan.txt`로 그룹이 무엇인지 확인하세요. `minsu`는 그 그룹에 속해 있을까요?', '그룹을 `team`으로 바꾸고, 그룹에게 읽기 권한을 주세요.', '`sudo chown user:team plan.txt` 다음에 `chmod 640 plan.txt`를 입력하세요.'],
          answer: ['ls -l plan.txt', 'sudo chown user:team plan.txt', 'chmod 640 plan.txt', 'ls -l plan.txt'],
          on: { mac: { hints: ['먼저 `ls -l plan.txt`로 그룹이 무엇인지 확인하세요. 맥의 `staff`에는 팀이 아닌 사람도 모두 들어 있어요.', '그룹을 `team`으로 바꾸고, 그룹에게 읽기 권한을 주세요.', '`sudo chown user:team plan.txt` 다음에 `chmod 640 plan.txt`를 입력하세요.'] } },
          after: '그룹이 맞아도 그룹 칸의 권한이 꺼져 있으면 못 읽고, 권한을 켜도 그룹이 다르면 소용없어요. **소속과 권한 두 가지를 함께** 봐야 해요.',
        },
        {
          title: '실행되지 않는 스크립트', solo: true,
          home: { 'data.txt': '중요한 자료\n', 'backup.sh': F('#!/bin/bash\nmkdir -p backup\ncp data.txt backup/\necho "backup complete"\n', { mode: 0o664 }) },
          story: '`backup.sh`는 `data.txt`를 백업하는 스크립트예요. 그런데 `./backup.sh`로 실행하면 오류가 나요. 원인을 찾아 고치고, 스크립트를 실행해서 백업을 완료하세요.',
          goals: [
            { t: '`backup.sh`를 실행할 수 있게 만들기', ok: (x) => x.can('user', '~/backup.sh', 4, 1), now: (x) => permNow(x.node('~/backup.sh')) },
            { t: '스크립트를 실행해서 `backup/data.txt` 만들기', ok: (x) => x.same('~/data.txt', '~/backup/data.txt') && x.acts('run').some((a) => a.path === `${x.home}/backup.sh`), now: (x) => (x.has('~/backup/data.txt') ? '백업 파일은 있지만 스크립트로 만든 것이 아니에요' : '백업 파일이 아직 없어요') },
          ],
          hints: ['오류 문장이 말하는 까닭을 읽고, `ls -l`에서 `x`가 있는지 보세요.', '소유자(u)에게 실행(x)을 더하면(+) 돼요.'],
          answer: ['./backup.sh', 'ls -l backup.sh', 'chmod u+x backup.sh', './backup.sh', 'ls backup'],
          after: '글이 적힌 파일을 프로그램처럼 실행하려면 실행 권한이 필요해요. 내려받은 스크립트가 실행되지 않을 때 가장 먼저 확인할 부분이에요.',
        },
      ],
    },

    /* ───────────────────────── 종합 ───────────────────────── */
    {
      no: '종합', name: '혼자서 끝까지', sum: '01~07을 모두 사용하는 마지막 미션',
      home: {},
      fs: { srv: { shop: {
        web: { 'index.html': '<h1>shop</h1>\n', 'style.css': 'body {}\n' },
        batch: { daily: { 'payment.log': APP_LOG + '09:11:12 ERROR refund failed: 1041\n09:12:00 INFO batch finished\n', 'run.txt': 'ok\n' }, weekly: { 'report.txt': '주간 보고\n' } },
        docs: { 'guide.txt': '안내\n' },
      } } },
      steps: [{
        title: '결제 오류 기록 정리하기', solo: true, final: true,
        story: '결제 서비스에 문제가 생겼어요. `/srv/shop` 아래 어딘가에 `payment.log`가 있어요. 로그를 찾아 **마지막 몇 줄을 확인**하고, `ERROR`가 들어 있는 줄만 홈 폴더의 `errors.txt`에 저장하세요. 그 파일은 **나는 읽고 쓰고, 그룹은 읽기만, 나머지는 접근할 수 없게** 하세요. 마지막으로 내용과 권한을 터미널에서 직접 확인하세요.',
        goals: [
          { t: '`payment.log`를 찾아 마지막 몇 줄 확인하기', ok: (x) => x.outs.some((o) => o.includes(lastLines(x.was(PAYMENT), 2))) || x.cmds.some((t) => t.name === 'less' && t.acts.some((a) => a.k === 'lines' && a.paths.includes(PAYMENT))), now: () => '로그의 끝부분을 아직 보지 않았어요' },
          { t: '`ERROR`가 있는 줄만 홈 폴더의 `errors.txt`에 저장하기', ok: (x) => x.text('~/errors.txt') === errorsOf(x.was(PAYMENT)), now: (x) => linesNow('errors.txt', x.text('~/errors.txt'), 4) },
          { t: '`errors.txt`를 나는 읽고 쓰고, 그룹은 읽기만, 나머지는 못 보게 하기', ok: (x) => x.mode('~/errors.txt') === '640' && x.mine('~/errors.txt'), now: (x) => (x.mode('~/errors.txt') === '640' ? '파일의 소유자가 내가 아니에요' : permNow(x.node('~/errors.txt'))) },
          { t: '`errors.txt`의 내용과 바뀐 권한을 출력해서 확인하기', ok: (x) => !!x.text('~/errors.txt') && x.outs.includes(x.text('~/errors.txt')) && x.outs.some((o) => /^-rw-r-----.*errors\.txt/m.test(o)), now: (x) => `${x.text('~/errors.txt') && x.outs.includes(x.text('~/errors.txt')) ? '바뀐 권한' : '파일 내용'}을 아직 출력하지 않았어요` },
        ],
        rules: [{ t: '원래 로그 `payment.log`는 그대로 두기', ok: (x) => x.same(PAYMENT), now: () => `원래 로그가 사라지거나 달라졌어요. ${UNDO}` }],
        hints: ['이름으로 파일을 찾는 명령부터 시작하세요.', '찾은 경로를 `tail`과 `grep`에 그대로 써 보세요. 저장할 때는 `>`가 필요해요.', '권한은 숫자 세 개로 정하고, `cat`과 `ls -l`로 확인하세요.'],
        answer: ['find /srv/shop -name payment.log', 'tail /srv/shop/batch/daily/payment.log', 'grep ERROR /srv/shop/batch/daily/payment.log > errors.txt', 'chmod 640 errors.txt', 'cat errors.txt', 'ls -l errors.txt'],
        after: '처음 보는 폴더에서 파일을 찾고, 읽고, 골라 저장하고, 권한까지 정했어요. 이제 터미널이 낯설지 않을 거예요.',
      }],
    },
  ],
};
