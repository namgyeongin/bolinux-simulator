'use strict';
/* 운영환경 실습: MobaXterm(맥에서는 맥의 터미널)으로 운영·테스트·개발 서버에 접속해 상태를 확인하고 원인을 찾는다. 구조 설명은 basic.js에 있다.
 * 맥을 골라도 서버는 언제나 리눅스다. 내 맥은 마지막 탭으로 하나 더 열어 둔다.
 * 과정의 중심은 '어느 서버에, 누구 계정으로, 어디에서, 무엇을 하려는가'를 먼저 확인하는 습관이다. */

const GB = 1024 ** 3;
const byApp = (mode, grp = 'deploy') => ({ own: 'app', grp, mode });

/* 1만 줄 가운데 마지막 100줄에만 로그인 오류 3건이 있다. 앞쪽의 다른 오류는 이미 지나간 일이다. */
const LOGIN_ERRORS = { 9921: 'ERROR login failed: auth-db connection refused', 9948: 'ERROR login failed: auth-db connection refused', 9987: 'ERROR login failed: too many connections' };
const OLD_ERRORS = Object.fromEntries(Array.from({ length: 44 }, (_, i) => [137 + i * 211, ['ERROR image resize failed', 'ERROR mail server timeout', 'ERROR coupon expired'][i % 3]]));
const PROD_LOG = makeLog(10000, { ...OLD_ERRORS, 9960: 'WARN  auth-db connections 98/100', ...LOGIN_ERRORS });
const lastErrors = (n) => PROD_LOG.trimEnd().split('\n').slice(-n).filter((l) => l.includes('ERROR')).join('\n') + '\n';

/* n달 전: '2026-09' */
const monthAgo = (n) => { const now = new Date(); const d = new Date(now.getFullYear(), now.getMonth() - n); return `${d.getFullYear()}-${two(d.getMonth() + 1)}`; };
const appConf = (host) => `server=${host}\nport=8080\nlog_level=info\n`;

const CONF = '/app/config/app.conf';

const incident = (x) => x.on('prod01').text('~/incident.txt');

/* 설정의 맨 끝에 line을 추가하는 할 일 */
const addLine = (host, line) => ({
  t: `\`${host}\`의 \`app.conf\` 맨 끝에 \`${line}\` 추가하기`,
  ok: (x) => x.on(host).text(CONF) === `${appConf(host)}${line}\n`,
  now: (x) => ((x.on(host).text(CONF) || '').startsWith(appConf(host)) ? addedNow(appConf(host), x.on(host).text(CONF)) : `원래 있던 설정이 사라졌어요. ${UNDO}`),
});

/* 바꾼 서버마다, 바꾸기 전에 그 서버에서 hostname의 결과를 화면으로 보았는가. 아직 바꾼 것이 없으면 null
 * 명령 전후의 파일을 견주므로 시각이나 소유자만 바꾼 것도 잡고, /dev/null에 버린 것은 세지 않는다. */
const checkedFirst = (x) => {
  const seen = new Set();
  let ok = null;
  for (const p of x.pipes) {
    const { host, fs } = p.a;
    if (host === p.b.host && [...p.b.fs.nodes].some(([ino, n]) => n !== fs.get(ino))) ok = ok !== false && seen.has(host);
    if (p.some((t) => t.name === 'hostname' && !t.code && !t.help) && p.out.includes(host)) seen.add(host);
  }
  return ok;
};
const CHECK_FIRST = { t: '무엇이든 바꾸기 전에 `hostname`으로 서버 확인하기', ok: checkedFirst, now: (x) => (checkedFirst(x) === false ? `서버를 확인하지 않고 바꿨어요. ${RESET}` : '') };

const SERVERS = ['prod01', 'dev01', 'test01'];

COURSES.ops = {
  name: '운영환경 실습', env: 'moba', os: 'rhel9', user: 'ops', tabs: SERVERS, on: { mac: { tabs: [...SERVERS, '{host}'] } },
  card: {
    when: '실제 서버를 돌본다면', color: '#c2410c', tags: ['MobaXterm', '운영·개발·테스트 서버'],
    text: '실제 운영 서버처럼 꾸민 연습용 서버에 MobaXterm으로 접속해요. 모든 작업은 브라우저 안에서만 이루어져요. 어느 서버인지 확인하고, 로그와 디스크를 살펴 원인을 찾아요.',
    show: ['hostname', 'cd /app/logs', 'tail -n 100 app.log | grep ERROR'],
    on: { mac: { tags: ['맥 터미널', '운영·개발·테스트 서버'], text: '실제 운영 서버처럼 꾸민 연습용 서버에 맥의 터미널로 접속해요. 모든 작업은 브라우저 안에서만 이루어져요. 어느 서버인지 확인하고, 로그와 디스크를 살펴 원인을 찾아요.' } },
  },
  hosts: (os) => ({ ...Object.fromEntries(SERVERS.map((name) => [name, {
    ...machine(os.mac ? 'rhel9' : os.id, { ops: ['deploy'], app: [] }, true),
    disks: [{ dev: '/dev/sda2', size: 50 * GB, base: 14 * GB, at: '/' }, { dev: '/dev/sdb1', size: 100 * GB, base: name === 'prod01' ? 4 * GB : 0, at: '/app' }],
    live: { '/app/logs/app.log': ['INFO  GET /login 200 31ms', 'INFO  GET /cart 200 18ms', ...(name === 'prod01' ? ['ERROR login failed: too many connections'] : []), 'INFO  POST /orders 201 64ms', 'WARN  slow query 1204ms', 'INFO  GET /items/88 200 22ms'] },
    fs: (host) => ({
      app: D({
        backup: D({}, byApp(0o775)),
        config: D({
          'app.conf': F(appConf(host), byApp(0o664)),
          'cache.conf': F('ttl=300\n', byApp(0o640, 'app')),
          'db.conf': F('pool=100\n', { own: 'root', mode: 0o644 }),
        }, byApp(0o775)),
        data: D({ 'products.db': F('', { ...byApp(0o640), size: 9.2 * GB }) }, byApp(0o755)),
        logs: D(host === 'prod01' ? {
          'app.log': F(PROD_LOG, byApp(0o640)),
          archive: D(Object.fromEntries([30.6, 27.9, 22.2].map((gb, i) => [`app-${monthAgo(3 - i)}.log`, F('', { ...byApp(0o640), size: gb * GB })])), byApp(0o755)),
          'batch.log': F('', { ...byApp(0o640), size: 0.7 * GB }),
        } : { 'app.log': F(makeLog(300), byApp(0o640)) }, byApp(0o755)),
      }, byApp(0o775)),
    }),
  }])), ...(os.mac && { [os.host]: machine(os.id, { ops: ['admin'] }) }) }),
  free: {},
  units: [
    {
      no: '01', name: '어느 서버인지 확인하기', sum: 'hostname, whoami, pwd, ssh',
      steps: [
        {
          title: '내 PC가 아니라 서버에서 실행돼요',
          body: ['운영 업무에서는 내 PC의 MobaXterm으로 멀리 있는 서버에 접속해서 일해요. **터미널에 입력한 명령은 내 PC가 아니라 접속한 서버에서 실행돼요.** 그래서 Windows나 맥에서 접속해도 서버의 리눅스 문법으로 적어요. 왼쪽 파일 목록도 서버에 있는 파일이에요.',
            '위쪽 탭은 저마다 다른 서버예요. 명령어 문법은 개발할 때와 똑같지만, 운영 서버에서 한 실수는 실제 고객에게 영향을 줘요.'],
          demo: 'hostname',
          on: { mac: { title: '내 맥이 아니라 서버에서 실행돼요', body: ['운영 업무에서는 내 맥의 터미널에서 `ssh`로 멀리 있는 서버에 접속해서 일해요. **터미널에 입력한 명령은 내 맥이 아니라 접속한 서버에서 실행돼요.** 그래서 맥을 쓰더라도 서버의 리눅스 문법으로 적어요. 파일 목록도 서버에 있는 파일이에요. 맥의 터미널에는 없는 화면이지만, 결과를 눈으로 볼 수 있게 붙여 두었어요.',
            '위쪽 탭은 저마다 다른 서버이고, 마지막 탭만 내 맥이에요. 명령어 문법은 개발할 때와 거의 같지만, 운영 서버에서 한 실수는 실제 고객에게 영향을 줘요.'] } },
        },
        {
          title: '일을 시작하기 전 세 가지 확인',
          story: '접속하자마자 **어느 서버에, 누구 계정으로, 어디에** 있는지 확인하는 습관을 들여요. `hostname`, `whoami`, `pwd`를 차례로 입력해 위의 **지금 나는?** 표를 채우세요.',
          goals: [
            { t: '`hostname`으로 어느 서버인지 확인하기', ok: (x) => x.known.host },
            { t: '`whoami`로 누구의 계정인지 확인하기', ok: (x) => x.known.user },
            { t: '`pwd`로 어느 폴더에 있는지 확인하기', ok: (x) => x.known.cwd && x.cmds.some((t) => t.name === 'pwd' && !t.code && t.host === x.host) },
          ],
          hints: ['명령을 하나씩 입력하고 Enter를 누르세요.'],
          answer: ['hostname', 'whoami', 'pwd'],
          after: '탭이나 서버를 옮기면 **지금 나는?** 표가 다시 비워져요. 서버가 바뀌면 다시 확인해야 하니까요.',
        },
        {
          title: '설정 변경, 어느 서버에서 할까요?',
          story: '**개발 서버(`dev01`)**의 `/app/config/app.conf` 맨 끝에 `debug=true`를 한 줄 추가해 달라는 요청이 왔어요. 지금 접속한 서버가 맞는지부터 확인하세요.',
          goals: [addLine('dev01', 'debug=true')],
          rules: [CHECK_FIRST, { t: '운영 서버 `prod01`의 설정은 그대로 두기', ok: (x) => x.on('prod01').text(CONF) === appConf('prod01'), now: () => `고객이 쓰는 운영 서버의 설정이 바뀌었어요. ${UNDO}` }],
          hints: ['`hostname`을 입력해 보세요. 지금 어느 서버인가요?', '위쪽의 `dev01` 탭을 누르거나 `ssh dev01`을 입력하면 개발 서버로 갈 수 있어요.', '`dev01`에서 `hostname`으로 확인한 뒤 `echo "debug=true" >> /app/config/app.conf`를 입력하세요.'],
          answer: ['hostname', 'ssh dev01', 'hostname', 'echo "debug=true" >> /app/config/app.conf', 'cat /app/config/app.conf'],
          react: (x, r) => (r.pipes.at(-1)?.some((t) => t.sink) && x.host === 'prod01' ? '방금 바꾼 곳은 **운영 서버 `prod01`**이에요. 실제 업무였다면 고객이 쓰는 서비스가 바뀌었을 거예요. 되돌린 다음 서버부터 확인해 보세요.' : null),
          after: '명령은 맞았어도 서버가 틀리면 사고가 돼요. 탭 이름만 믿지 말고 `hostname`으로 한 번 더 확인하세요.',
        },
      ],
    },
    {
      no: '02', name: '로그로 원인 찾기', sum: 'tail, tail -f, grep',
      steps: [
        {
          title: '실시간으로 쌓이는 로그 보기',
          why: '서비스가 지금 살아 있는지 알려면 로그가 계속 쌓이는지 보면 돼요.',
          what: '`tail -f /app/logs/app.log`를 입력하세요. `-f`는 따라간다(follow)는 뜻으로, 끝나지 않고 새 줄을 계속 보여줘요. 몇 줄 지켜본 뒤 **Ctrl+C로 멈추세요.**',
          read: '몇 초마다 새 줄이 나타나요. Ctrl+C는 보는 것만 멈출 뿐, 서비스나 로그에는 영향을 주지 않아요.',
          use: '뒤에 `| grep ERROR`를 이으면 새로 생기는 오류만 골라서 지켜볼 수 있어요.',
          cmd: 'tail -f /app/logs/app.log', ok: (x) => x.log.some((r) => r.follow?.path === '/app/logs/app.log'),
        },
        {
          title: '로그인이 안 된다는 문의',
          story: '고객이 방금부터 로그인할 수 없대요. `/app/logs/app.log`는 1만 줄이고 예전 오류도 섞여 있어요. **최근 100줄에서 `ERROR`가 들어 있는 줄만** 출력해 원인을 찾으세요.',
          goals: [{ t: '최근 100줄에서 `ERROR`가 있는 줄만 출력하기', ok: (x) => x.outs.includes(lastErrors(100)), now: (x) => { const n = (lastOut(x).match(/ERROR/g) || []).length; return !n ? '`ERROR`가 있는 줄이 아직 나오지 않았어요' : chunks(lastOut(x)).length > n ? '`ERROR`가 없는 줄까지 함께 나왔어요' : `\`ERROR\`가 있는 줄이 ${n}줄 나왔어요. ${n > 3 ? '예전 오류까지 섞여 있어요' : '최근 100줄에서 찾은 결과와 달라요'}`; } }],
          hints: ['먼저 최근 100줄로 줄이고, 그 안에서 오류를 골라요.', '앞 명령의 출력을 다음 명령으로 보내는 기호는 `|`예요.', '`tail -n 100 /app/logs/app.log | grep ERROR`를 입력하세요.'],
          answer: ['tail -n 100 /app/logs/app.log | grep ERROR'],
          after: '로그인용 데이터베이스(`auth-db`)의 연결이 꽉 찬 것이 원인이에요. 전체 로그에서 찾으면 예전 오류 44건이 섞여서 원인을 놓치기 쉬워요.',
        },
      ],
    },
    {
      no: '03', name: '디스크 용량 확인하기', sum: 'df, du',
      steps: [
        {
          title: '남은 공간 확인하기',
          why: '디스크가 꽉 차면 로그도, 주문 기록도 저장하지 못해서 서비스가 멈출 수 있어요.',
          what: '`df -h`를 입력하세요. *disk free*의 줄임말이고, `-h`는 G, M처럼 사람이 읽기 쉬운 단위로 보여줘요.',
          read: '`Use%`를 보세요. `/app`이 95%예요. 어떤 폴더가 이렇게 많이 차지하는지 찾아야 해요.',
          cmd: 'df -h', ok: (x) => x.did('df', (o) => /95G.*95% \/app/.test(o)),
        },
        {
          title: '무엇이 공간을 차지하는지 재기',
          why: '`df`는 디스크 전체만 보여줘요. 어느 폴더가 큰지는 `du`로 재요.',
          what: '`du -sh /app/*`를 입력하세요. *disk usage*의 줄임말이에요. `-s`는 폴더마다 합계만, `/app/*`는 `/app` 안의 항목을 하나씩 가리켜요. 이름이 `.`으로 시작하는 숨김 항목은 빼고 골라요.',
          read: '왼쪽이 크기예요. `/app/logs`가 82G로 가장 커요. 원인에 한 걸음 가까워졌어요.',
          cmd: 'du -sh /app/*', ok: (x) => x.did('du', (o) => /82G\s+\S*logs/.test(o)),
        },
        {
          title: '디스크가 95%까지 찼어요',
          story: '운영 서버의 `/app` 디스크가 95%까지 찼다는 알림이 왔어요. `/app`부터 한 단계씩 좁혀 가며 **가장 많은 공간을 차지하는 폴더를 끝까지 찾아** 그 안으로 이동하세요. 확인만 하고 지우지는 마세요.',
          goals: [
            { t: '`du`로 `/app` 안의 폴더 크기 재 보기', ok: (x) => x.cmds.some((t) => t.host === 'prod01' && t.acts.some((a) => a.k === 'du' && a.rows.some((r) => /^\/app(\/|$)/.test(r.at)))) },
            { t: '가장 많이 차지하는 폴더를 끝까지 찾아 그 안으로 이동하기', ok: (x) => x.host === 'prod01' && x.cwd === '/app/logs/archive', now: (x) => `\`${x.host}\` 서버의 ${hereNow(x)}` },
          ],
          rules: [{ t: '아무것도 지우지 않기', ok: (x) => x.on('prod01').same('/app'), now: () => `파일이 사라지거나 달라졌어요. ${UNDO}` }],
          hints: ['`/app/*`를 재 보고, 가장 큰 폴더 안을 다시 재 보세요.', '`du -sh /app/logs/*`로 한 단계 더 들어가 보세요.', '`cd /app/logs/archive`로 이동하세요.'],
          answer: ['df -h', 'du -sh /app/*', 'du -sh /app/logs/*', 'cd /app/logs/archive', 'ls -lh'],
          after: '지난 석 달 치 로그가 81G를 차지하고 있었어요. 실제 업무에서는 여기서 바로 지우지 않고, 보관 기간과 백업 여부를 담당자에게 확인한 뒤 정리해요.',
        },
      ],
    },
    {
      no: '04', name: '권한 안에서 안전하게 바꾸기', sum: '권한 확인, 백업, 한 줄 추가',
      steps: [
        {
          title: '수정이 안 되는 건 고장이 아니에요',
          body: ['운영 서버에서는 계정마다 할 수 있는 일이 정해져 있어요. 내 계정(`ops`)으로 접속했어도 모든 파일을 고칠 수는 없어요.',
            '막혔을 때 억지로 뚫으려 하지 말고 **파일의 소유자와 그룹, 그리고 내가 속한 그룹**을 먼저 확인하세요. 내 그룹은 `id`로 볼 수 있어요.'],
          demo: 'ls -l /app/config',
        },
        {
          title: '점검 안내 켜기',
          story: '`/app/config`의 설정 파일 세 개 중에서 **내 계정으로 고칠 수 있는 파일**을 찾으세요. 먼저 `/app/backup`에 같은 이름으로 복사해 두고, 원래 파일 맨 끝에 `maintenance=on`을 한 줄 추가하세요.',
          goals: [
            { t: '고칠 수 있는 설정 파일을 `/app/backup`에 복사해 두기', ok: (x) => x.on('prod01').text('/app/backup/app.conf') === appConf('prod01'), now: (x) => (x.on('prod01').has('/app/backup/app.conf') ? '백업에 이미 바뀐 내용이 들어 있어요. 바꾸기 전에 복사해야 해요' : x.on('prod01').names('/app/backup').length ? '내가 고칠 수 있는 파일이 아닌 다른 파일을 복사했어요' : '`/app/backup`이 비어 있어요') },
            { ...addLine('prod01', 'maintenance=on'), t: '원래 파일 맨 끝에 `maintenance=on` 한 줄 추가하기' },
          ],
          rules: [CHECK_FIRST],
          hints: ['`ls -l /app/config`에서 그룹에 쓰기(w) 권한이 있는 파일을 찾고, `id`로 내 그룹을 확인하세요.', '`app.conf`는 `deploy` 그룹이 고칠 수 있고, 나는 `deploy`에 속해 있어요.', '`cp /app/config/app.conf /app/backup/` 다음에 `echo "maintenance=on" >> /app/config/app.conf`를 입력하세요.'],
          answer: ['hostname', 'ls -l /app/config', 'id', 'cp /app/config/app.conf /app/backup/', 'echo "maintenance=on" >> /app/config/app.conf', 'cat /app/config/app.conf'],
          after: '바꾸기 전에 백업부터 만들어 두면 문제가 생겨도 바로 되돌릴 수 있어요. 운영 서버에는 되돌리기 버튼이 없으니까요.',
        },
      ],
    },
    {
      no: '종합', name: '새벽 장애 대응', sum: '확인하고, 찾고, 기록하기',
      steps: [{
        title: '장애 기록 남기기', solo: true,
        story: '새벽에 로그인 장애 연락을 받았어요. 운영 서버에서 `/app/logs/app.log`의 **최근 200줄 중 `ERROR`가 있는 줄**을 홈 폴더의 `incident.txt`에 저장하세요. 그 파일 **맨 끝에 `checked by ops`**를 한 줄 덧붙이고, **나는 읽고 쓰고, 그룹은 읽기만, 나머지는 못 보게** 하세요.',
        goals: [
          { t: '최근 200줄에서 `ERROR`가 있는 줄을 `incident.txt`에 저장하기', ok: (x) => (incident(x) || '').replace(/checked by ops\n$/, '') === lastErrors(200), now: (x) => linesNow('incident.txt', incident(x)?.replace(/checked by ops\n$/, ''), chunks(lastErrors(200)).length) },
          { t: '`incident.txt` 맨 끝에 `checked by ops` 한 줄 덧붙이기', ok: (x) => /(^|\n)checked by ops\n$/.test(incident(x) || ''), now: (x) => endNow(incident(x)) },
          { t: '`incident.txt`를 나는 읽고 쓰고, 그룹은 읽기만, 나머지는 못 보게 하기', ok: (x) => x.on('prod01').mode('~/incident.txt') === '640' && x.on('prod01').mine('~/incident.txt'), now: (x) => (x.on('prod01').mode('~/incident.txt') === '640' ? '파일의 소유자가 내가 아니에요' : permNow(x.on('prod01').node('~/incident.txt'))) },
        ],
        rules: [CHECK_FIRST],
        hints: ['`tail`, `|`, `grep`, `>`를 한 줄로 이어 보세요.', '덧붙일 때는 `>>`를 써야 먼저 저장한 오류가 남아요.', '권한은 `640`이에요.'],
        answer: ['hostname', 'tail -n 200 /app/logs/app.log | grep ERROR > incident.txt', 'echo "checked by ops" >> incident.txt', 'chmod 640 incident.txt', 'cat incident.txt', 'ls -l incident.txt'],
        after: '확인하고, 좁히고, 기록까지 남겼어요. 장애가 끝난 뒤 원인을 돌아볼 때 이 기록이 큰 도움이 돼요.',
      }],
    },
  ],
};
