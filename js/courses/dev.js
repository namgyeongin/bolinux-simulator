'use strict';
/* 개발환경 실습: 개발 서버(dev01)에 VS Code로 접속해 코드를 만들고, 찾고, 실행하고, 정리한다. 맥에서는 내 맥에 있는 프로젝트를 연다. 구조 설명은 basic.js에 있다. */

const SHOP = {
  src: {
    'app.py': 'from cart import total\nfrom payment import pay\n\ndef main():\n    # TODO: 쿠폰 적용하기\n    pay(total())\n',
    'cart.py': 'from price import calc_discount\n\ndef total():\n    return calc_discount(12000)\n',
    'payment.py': 'def pay(price):\n    # TODO: 결제 실패 처리하기\n    print("paid", price)\n',
    'price.py': 'RATE = 0.1\n\ndef calc_discount(price):\n    return price - price * RATE\n',
  },
  tests: { 'test_price.py': 'from price import calc_discount\n\ndef test_discount():\n    assert calc_discount(1000) == 900\n' },
  '.env.example': 'DB_HOST=localhost\nDB_PASSWORD=change-me\n',
  '.gitignore': 'build/\n*.log\n',
  'README.md': '# shop\n쇼핑몰 연습 프로젝트\n',
  'build.sh': F('#!/bin/bash\necho "build start"\nmkdir -p build\ncp src/app.py src/cart.py src/payment.py src/price.py build/\necho "build done"\n', { mode: 0o664 }),
};
const TEST_OUT = 'PASS test_total\nFAIL test_discount: expected 900, got 1000\nPASS test_pay\nFAIL test_refund: not implemented\n';
const DEV = '/home/dev/shop'; // 프로젝트가 있는 곳. 채점할 때는 IN으로 적는다
const IN = '~/shop';
const IGNORE = SHOP['.gitignore'];
/* calc_discount가 나오는 곳: [파일, 줄 번호, 내용] */
const USES = ['src/cart.py', 'src/price.py', 'tests/test_price.py'].flatMap((f) => {
  const [dir, name] = f.split('/');
  return SHOP[dir][name].split('\n').flatMap((l, i) => (l.includes('calc_discount') ? [[name, i + 1, l]] : []));
});
const lacking = (x, names, dir) => names.filter((n) => x.node(`~/coupon/${n}`)?.dir !== dir); // 뼈대에서 아직 빠진 것

COURSES.dev = {
  name: '개발환경 실습', env: 'vscode', os: 'ubuntu24', user: 'dev', root: DEV,
  card: {
    when: '서버에서 코드를 만든다면', color: '#2060e0', tags: ['VS Code', '개발 서버 dev01'],
    text: '개발 서버에 VS Code로 접속해 프로젝트를 만들고, 코드를 찾고, 스크립트를 실행하고, 결과물을 정리해요.',
    show: ['ls', 'grep -rn TODO src', './build.sh'],
    on: { mac: { when: '내 컴퓨터에서 코드를 만든다면', tags: ['VS Code', '{os}'], text: '맥에서 VS Code로 프로젝트를 만들고, 코드를 찾고, 스크립트를 실행하고, 결과물을 정리해요.' } },
  },
  hosts: (os) => ({ [os.mac ? os.host : 'dev01']: machine(os.id, { dev: ['admin', 'team'], minsu: ['team'] }) }),
  free: { cwd: DEV, home: { shop: { ...SHOP, 'build.sh': F(SHOP['build.sh'].$text, { mode: 0o775 }) } } },
  units: [
    {
      no: '01', name: '프로젝트 준비하기', sum: '설정 파일 복사, 폴더 구조 만들기', cwd: DEV, home: { shop: SHOP },
      steps: [
        {
          title: '개발 서버에서 일하기',
          body: ['개발자는 리눅스에서 코드를 만들고, 찾고, 실행하고, 정리해요. 지금은 VS Code로 **개발 서버 `dev01`**에 접속해 `shop` 프로젝트를 열어 둔 상태예요.',
            '개발 환경은 실제 서비스와 떨어져 있어서 비교적 자유롭게 바꿔 볼 수 있어요. 그래도 비밀번호가 든 파일을 공개하거나 필요한 파일까지 지우는 실수는 여기서도 조심해야 해요.'],
          demo: 'ls -a',
          on: { mac: {
            title: '내 맥에서 개발하기',
            body: ['맥을 쓰는 개발자도 터미널에서 코드를 만들고, 찾고, 실행하고, 정리해요. 지금은 VS Code로 **내 맥에 있는** `shop` 프로젝트를 열어 둔 상태예요.',
              '내 컴퓨터는 실제 서비스와 떨어져 있어서 비교적 자유롭게 바꿔 볼 수 있어요. 그래도 비밀번호가 든 파일을 공개하거나 필요한 파일까지 지우는 실수는 여기서도 조심해야 해요. 만든 코드는 대부분 리눅스 서버에서 돌아가니, 서버와 다른 점도 함께 알아 두세요.'],
          } },
        },
        {
          title: '견본으로 내 설정 만들기',
          why: '프로젝트를 처음 받으면 `.env.example`이라는 견본 설정만 들어 있어요. 견본은 모두가 함께 쓰는 파일이라 그대로 두고, 복사해서 내 설정 `.env`를 만들어요.',
          what: '`cp .env.example .env`를 입력하세요. 앞이 원본, 뒤가 새로 만들 이름이에요.',
          read: '출력은 없어요. 이름이 `.`으로 시작하는 파일은 평소에 숨겨져 있으니 `ls -a`로 확인하세요.',
          cmd: 'cp .env.example .env', ok: (x) => x.same(IN + '/.env.example', IN + '/.env') && x.same(IN + '/.env.example'),
        },
        {
          title: '새 서비스의 뼈대 만들기', cwd: '/home/dev', root: '/home/dev',
          story: '쿠폰 서비스를 새로 시작해요. 홈 폴더에 아래와 **똑같은 구조**를 만드세요. 파일은 아직 비어 있어도 돼요.',
          tree: 'coupon\n├── README.md\n├── src\n│   └── main.py\n└── tests',
          goals: [
            ...[['`coupon` 안에 `src`와 `tests` 폴더 만들기', '폴더', ['src', 'tests'], true], ['`coupon` 안에 빈 파일 `README.md`와 `src/main.py` 만들기', '파일', ['README.md', 'src/main.py'], false]]
              .map(([t, kind, names, dir]) => ({ t, ok: (x) => !lacking(x, names, dir).length, now: (x) => `아직 없는 ${kind}: ${lacking(x, names, dir).map((n) => `\`${n}\``).join(', ')}` })),
          ],
          hints: ['`mkdir -p`를 쓰면 중간 폴더까지 한 번에 만들 수 있어요.', '여러 개를 띄어서 적으면 한 번에 만들어요: `mkdir -p coupon/src coupon/tests`', '빈 파일은 `touch coupon/README.md coupon/src/main.py`로 만들어요.'],
          answer: ['mkdir -p coupon/src coupon/tests', 'touch coupon/README.md coupon/src/main.py', 'ls -R coupon'],
          after: '`-p`가 없으면 `coupon`이 아직 없어서 `coupon/src`를 만들 수 없어요. 깊은 구조를 만들 때는 `-p`가 편해요.',
        },
      ],
    },
    {
      no: '02', name: '코드에서 찾기', sum: '여러 파일을 한 번에 검색', cwd: DEV, home: { shop: SHOP },
      steps: [
        {
          title: '남은 할 일 모아 보기',
          why: '개발자들은 나중에 할 일을 코드에 `TODO`라고 적어 둬요. 파일을 하나씩 열지 않고 한 번에 모아 볼 수 있어요.',
          what: '`grep -rn TODO src`를 입력하세요. `-r`은 폴더 안의 모든 파일, `-n`은 줄 번호를 뜻해요.',
          read: '`src/app.py:5:`처럼 **파일 이름:줄 번호:내용** 순서로 나와요. 어디를 열어야 할지 바로 알 수 있어요.',
          cmd: 'grep -rn TODO src', ok: (x) => x.did('grep', (o) => /app\.py:5:.*TODO/.test(o) && /payment\.py:2:.*TODO/.test(o)),
        },
        {
          title: '고치면 어디가 영향을 받을까요?',
          story: '`calc_discount` 함수를 고치려고 해요. 고치기 전에 **이 이름이 나오는 곳을 `src`와 `tests`에서 모두** 찾아, 파일 이름과 줄 번호까지 `usage.txt`에 저장하세요.',
          goals: [
            { t: '`calc_discount`가 나오는 줄을 모두 `usage.txt`에 저장하기', ok: (x) => { const lines = (x.text(IN + '/usage.txt') || '').trimEnd().split('\n'); return lines.length === USES.length && USES.every(([, , text]) => lines.some((l) => l.endsWith(text))); }, now: (x) => linesNow('usage.txt', x.text(IN + '/usage.txt'), 5) },
            { t: '줄마다 파일 이름과 줄 번호도 함께 남기기', ok: (x) => { const lines = chunks(x.text(IN + '/usage.txt') || '').map(plain); return lines.length > 0 && lines.every((l) => USES.some(([name, no, text]) => `/${l}`.endsWith(`/${name}:${no}:${text}`))); }, now: (x) => (x.text(IN + '/usage.txt') ? '파일 이름이나 줄 번호가 없거나 실제와 다른 줄이 있어요' : '') },
          ],
          hints: ['찾아볼 폴더는 여러 개를 띄어서 적을 수 있어요.', '화면에 먼저 출력해 보고, 맞으면 끝에 `>`를 붙여 저장하세요.', '`grep -rn calc_discount src tests > usage.txt`를 입력하세요.'],
          answer: ['grep -rn calc_discount src tests', 'grep -rn calc_discount src tests > usage.txt'],
          after: '함수를 쓰는 곳이 다섯 군데였어요. 이름을 바꾸거나 동작을 고칠 때 이 목록을 보면 빠뜨리지 않고 확인할 수 있어요.',
        },
      ],
    },
    {
      no: '03', name: '스크립트 실행하기', sum: '실행 권한, 비밀 설정 보호', cwd: DEV, home: { shop: SHOP },
      steps: [
        {
          title: '실행이 안 되는 이유',
          why: '`build.sh`처럼 여러 명령을 순서대로 적어 둔 파일을 스크립트라고 해요. 그런데 처음 받은 스크립트는 실행되지 않을 때가 많아요.',
          what: '`./build.sh`를 입력하세요. `./`는 현재 폴더에 있는 파일을 실행하라는 뜻이에요.',
          read: '`Permission denied`가 나와요. 파일은 있지만 **실행(x) 권한이 꺼져 있어서** 막힌 거예요.',
          cmd: './build.sh', fails: DEV + '/build.sh',
        },
        {
          title: '실행 권한 켜기',
          why: '글이 적힌 파일을 프로그램처럼 실행하려면 실행 권한이 필요해요.',
          what: '`chmod u+x build.sh`를 입력하세요. 소유자(u)에게 실행(x) 권한을 더한다(+)는 뜻이에요.',
          read: '`ls -l build.sh`로 보면 `-rwxrw-r--{selinux?.}`가 되어 있어요. 이제 `./build.sh`를 실행하면 `build` 폴더가 만들어져요.',
          cmd: 'chmod u+x build.sh', ok: (x) => x.can('dev', IN + '/build.sh', 4, 1) && x.same(IN + '/build.sh'),
        },
        {
          title: '비밀번호 파일 지키기',
          home: { shop: { ...SHOP, '.env': F('DB_HOST=dev-db\nDB_PASSWORD=example-1234\n', { mode: 0o664 }) } },
          story: '`.env`에는 데이터베이스 비밀번호가 들어 있어요. 두 가지를 해 주세요. **① 나만 읽고 쓸 수 있게** 권한을 바꾸고, **② `.gitignore` 맨 끝에 `.env`를 한 줄 추가**해서 코드 저장소에 올라가지 않게 하세요.',
          goals: [
            { t: '`.env`를 나만 읽고 쓸 수 있게 하기', ok: (x) => x.mode(IN + '/.env') === '600' && x.mine(IN + '/.env'), now: (x) => (x.mode(IN + '/.env') === '600' ? '파일의 소유자가 내가 아니에요' : permNow(x.node(IN + '/.env'))) },
            { t: '`.gitignore` 맨 끝에 `.env` 한 줄 추가하기', ok: (x) => addedTo(IGNORE, x.text(IN + '/.gitignore')) === '.env\n', now: (x) => addedNow(IGNORE, x.text(IN + '/.gitignore')) },
          ],
          rules: [
            { t: '`.gitignore`에 원래 있던 내용은 그대로 두기', ok: (x) => (x.text(IN + '/.gitignore') || '').startsWith(IGNORE), now: () => `원래 있던 내용이 사라졌어요. ${UNDO}` },
            { t: '`.env`의 내용은 그대로 두기', ok: (x) => x.same(IN + '/.env'), now: () => `설정이 사라지거나 달라졌어요. ${UNDO}` },
          ],
          hints: ['읽기 4와 쓰기 2를 더한 숫자를 소유자 칸에만 쓰세요.', '원래 내용을 지우지 않고 덧붙이는 기호는 꺾쇠 두 개예요.', '`chmod 600 .env`와 `echo ".env" >> .gitignore`를 입력하세요.'],
          answer: ['chmod 600 .env', 'echo ".env" >> .gitignore', 'cat .gitignore'],
          after: '비밀번호가 저장소에 한 번 올라가면 지워도 기록에 남아요. 올리기 전에 막는 것이 가장 쉬워요.',
        },
      ],
    },
    {
      no: '04', name: '빌드 결과물 정리하기', sum: '별표(*)로 지우기 전에 확인', cwd: DEV,
      home: { shop: { ...SHOP, build: { 'app.py': '복사본\n', 'price.py': '복사본\n' }, 'build-notes.md': '# 빌드할 때 주의할 점\n' } },
      steps: [
        {
          title: '지우기 전에 같은 모양으로 ls',
          body: ['`build*`처럼 `*`를 쓰면 이름이 `build`로 시작하는 것을 모두 골라요. 편한 만큼 위험해요.',
            '그래서 **`rm`에 쓰려는 이름을 `ls`에 먼저 넣어 보세요.** 무엇이 선택되는지 눈으로 확인한 다음 지우면 실수를 크게 줄일 수 있어요. `-d`를 붙이면 폴더 속이 아니라 폴더 이름만 보여줘요.'],
          demo: 'ls -d build*',
        },
        {
          title: 'build 폴더만 지우기',
          story: '다시 빌드하려고 해요. 예전 결과물이 든 **`build` 폴더만** 지우세요. 이름이 비슷한 `build.sh`와 `build-notes.md`는 꼭 남아 있어야 해요.',
          goals: [{ t: '`build` 폴더 지우기', ok: (x) => x.gone(IN + '/build'), now: (x) => (x.has(IN + '/build') ? '`build` 폴더가 아직 있어요' : `이름이나 위치만 바뀌었을 뿐 지워지지 않았어요. ${UNDO}`) }],
          rules: [{ t: '`build.sh`와 `build-notes.md`는 그대로 두기', ok: (x) => ['build.sh', 'build-notes.md'].every((n) => x.same(`${IN}/${n}`)), now: (x) => (['build.sh', 'build-notes.md'].every((n) => x.has(`${IN}/${n}`)) ? `남겨 둘 파일의 내용이 달라졌어요. ${UNDO}` : `필요한 파일까지 사라졌어요. ${UNDO}`) }],
          hints: ['폴더를 지우려면 `rm`에 옵션이 필요해요.', '`*`를 쓰지 말고 이름을 정확히 적으세요.', '`rm -r build`를 입력하세요.'],
          answer: ['rm -r build', 'ls'],
          after: '별표 하나 때문에 스크립트와 문서까지 사라질 수 있었어요.',
          compare: [['rm -r build* 였다면', 'build/  build.sh  build-notes.md', '세 가지가 모두 지워져요'], ['rm -r build', 'build/', '폴더 하나만 지워져요']],
        },
      ],
    },
    {
      no: '종합', name: '프로젝트 이어받기', sum: '실행하고, 기록하고, 골라내기', cwd: DEV,
      home: { shop: { ...SHOP, 'test.sh': F(`#!/bin/bash\n${TEST_OUT.trimEnd().split('\n').map((l) => `echo "${l}"`).join('\n')}\n`, { mode: 0o664 }) } },
      steps: [{
        title: '실패한 테스트 찾아 전달하기', solo: true,
        story: '동료에게 프로젝트를 이어받았어요. **① `test.sh`를 실행할 수 있게** 만들고, **② 실행 결과를 `logs/test.log`에 저장**한 다음, **③ `FAIL`이 들어 있는 줄만 `fail.txt`로** 뽑아 주세요. `logs` 폴더는 아직 없어요.',
        goals: [
          { t: '`test.sh`를 실행할 수 있게 만들기', ok: (x) => x.can('dev', IN + '/test.sh', 4, 1), now: (x) => permNow(x.node(IN + '/test.sh')) },
          { t: '`test.sh`의 실행 결과를 `logs/test.log`에 저장하기', ok: (x) => x.text(IN + '/logs/test.log') === TEST_OUT, now: (x) => (x.has(IN + '/logs') ? linesNow('logs/test.log', x.text(IN + '/logs/test.log'), 4) : '`logs` 폴더가 아직 없어요') },
          { t: '`FAIL`이 있는 줄만 `fail.txt`에 저장하기', ok: (x) => x.text(IN + '/fail.txt') === TEST_OUT.split('\n').filter((l) => /FAIL/.test(l)).join('\n') + '\n', now: (x) => linesNow('fail.txt', x.text(IN + '/fail.txt'), 2) },
        ],
        hints: ['없는 폴더 안에는 파일을 저장할 수 없어요. 폴더부터 만드세요.', '`./test.sh > logs/test.log`처럼 스크립트의 출력도 파일로 보낼 수 있어요.', '`grep`으로 골라 `>`로 저장하세요.'],
        answer: ['chmod u+x test.sh', 'mkdir logs', './test.sh > logs/test.log', 'grep FAIL logs/test.log > fail.txt', 'cat fail.txt'],
        after: '실행 결과를 파일로 남겨 두면 다시 실행하지 않아도 언제든 찾아볼 수 있어요.',
      }],
    },
  ],
};
