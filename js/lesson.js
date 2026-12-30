'use strict';
/* 한 단계의 시작 상태를 만들고, 할 일과 지켜야 할 조건을 채점한다.
 *
 * 과정(COURSES.이름)의 구조는 courses/basic.js 맨 위에 적어 두었다. */

const COURSES = {};

/* 어느 실습에나 있는 시스템 폴더. 프롬프트가 [계정@서버 폴더]$ 모양인 서버는 Red Hat 계열이다. */
const RELEASE = { bash: 'PRETTY_NAME="Ubuntu 24.04 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"\nID=ubuntu\nID_LIKE=debian\n', '-bash': 'NAME="Red Hat Enterprise Linux"\nVERSION_ID="9.5"\nID="rhel"\nID_LIKE="fedora"\n' };
const DEVICES = { null: F('', { mode: 0o666, hole: true }) };
const SYSTEM = (host, { os, bash }) => (os === 'mac' ? {
  Applications: { 'Safari.app': {}, Utilities: { 'Terminal.app': {} } }, Library: {}, System: {}, Volumes: {}, bin: {}, cores: {}, dev: DEVICES, etc: { hosts: '127.0.0.1 localhost\n', zshrc: '# zsh 공통 설정 파일\n' }, opt: {},
  private: { etc: {}, tmp: {}, var: {} }, sbin: {}, tmp: D({}, { mode: 0o1777 }), usr: { bin: {}, lib: {}, local: {}, share: {} }, var: { log: {}, root: D({}, { mode: 0o700 }), tmp: {} },
} : {
  bin: {}, boot: {}, dev: DEVICES, etc: { hostname: `${host}\n`, hosts: `127.0.0.1 localhost\n127.0.1.1 ${host}\n`, 'os-release': RELEASE[bash] }, lib: {}, media: {}, mnt: {}, opt: {}, proc: {},
  root: D({}, { mode: 0o700 }), run: {}, sbin: {}, srv: {}, sys: {}, tmp: D({}, { mode: 0o1777 }), usr: { bin: {}, lib: {}, share: {} }, var: { log: {}, tmp: {} },
});

/* 실습용 로그. 같은 인수면 늘 같은 내용이 나온다. marks는 { 줄 번호: '내용' } */
function makeLog(count, marks = {}) {
  const now = new Date();
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(two).join('-');
  const pages = ['/', '/login', '/cart', '/items/1024', '/items/88', '/orders', '/api/user', '/static/app.js'];
  let seed = 7;
  const pick = (n) => (seed = (seed * 16807) % 2147483647) % n;
  let sec = 3600;
  let text = '';
  for (let i = 1; i <= count; i++) {
    sec += 1 + pick(5);
    const time = [sec / 3600 % 24, sec / 60 % 60, sec % 60].map((n) => two(Math.floor(n))).join(':');
    text += `${day} ${time} ${marks[i] || `INFO  GET ${pages[pick(pages.length)]} 200 ${12 + pick(90)}ms`}\n`;
  }
  return text;
}

/* 미션에서 '지금 어떤 상태인지' 알려 주는 말 */
const UNDO = '**되돌리기**를 누르면 살릴 수 있어요.';
const RESET = '**처음 상태로**를 누르고 다시 해 보세요.';
const lastOut = (x) => x.outs.findLast(Boolean) || '';
const hereNow = (x) => `\`${x.cwd}\`에 있어요`;
const permNow = (n) => (n ? [['소유자', 6], ['그룹', 3], ['그 외', 0]].map(([who, at]) => `${who} ${canList(n.mode >> at)}`.replace(/ /g, '\u00a0')).join(', ') : '파일이 없어요');
const endNow = (text) => (text ? `맨 끝 줄은 ${josa(plain(chunks(text).at(-1)), '이에요', '예요')}` : text === '' ? '파일이 비어 있어요' : '파일이 없어요');
const linesNow = (name, text, want) => {
  const n = chunks(text || '').length;
  return text === undefined ? `\`${name}\`가 아직 없어요` : n === want ? `\`${name}\`의 줄 수는 맞지만 내용이 달라요` : `\`${name}\`에 ${n}줄이 있어요. 모두 ${want}줄이어야 해요`;
};

/* 개념과 따라 하기에는 할 일이 하나씩 있다. */
const goalsOf = (step) => step.goals || [step.demo
  ? { t: '설명을 읽고 **시연 보기** 누르기', ok: (x) => x.log.some((r) => r.demo && !r.code) }
  : { t: '터미널에 그대로 입력하고 Enter 누르기', ok: step.ok || ((x) => typed(x, step).some((r) => !r.code === !step.fails)), now: (x) => (typed(x, step).length ? `맞게 입력했지만 위치나 파일이 시작할 때와 달라서 결과도 달라졌어요. ${RESET}` : '') }];
const typed = (x, step) => x.log.filter((r) => Shell.same(r.line, step.cmd));

const Lesson = {
  start(course, unit, step) {
    const pick = (key) => step[key] ?? unit[key];
    const { user } = course;
    const hosts = Object.fromEntries(Object.entries(course.hosts).map(([name, h]) => {
      const mac = h.os === 'mac';
      const homes = {};
      for (const u of Object.keys(h.users)) {
        if (u === 'root') continue;
        const files = u === user ? { ...(mac ? { '.zshrc': '# zsh 설정 파일\n' } : { '.bashrc': '# bash 설정 파일\n', '.profile': '# 로그인 설정 파일\n' }), ...pick('home') } : (pick('homes') || {})[u] || {};
        homes[u] = D(files, { mode: 0o750 });
      }
      const tree = { ...SYSTEM(name, h), ...(h.fs && h.fs(name)), ...(!mac && pick('fs')), [mac ? 'Users' : 'home']: homes };
      return [name, { ...h, name, fs: Fs.build(tree, user, mac) }];
    }));
    const tabs = (course.tabs || Object.keys(hosts).slice(0, 1)).map((host) => (
      { stack: [{ host, user, cwd: hosts[host].fs.at(pick('cwd') || Shell.home(hosts[host], user)).ino, old: null }] }));
    let world = { hosts, tabs, tab: 0, code: 0 };
    for (const line of step.setup || []) world = Shell.run(world, line).world;
    return world;
  },

  /* 채점 함수들이 받는 x: 지금 상태와 이번 단계에서 실행한 명령들 */
  look(world, log) {
    const files = (fs) => ({
      has: (p) => !!fs.at(p),
      text: (p) => fs.at(p)?.text,
      names: (p) => (fs.at(p)?.dir ? fs.list(fs.at(p)).map((n) => n.name) : []),
      mode: (p) => fs.at(p) && (fs.at(p).mode & 0o777).toString(8).padStart(3, '0'),
      own: (p) => fs.at(p) && `${fs.at(p).own}:${fs.at(p).grp}`,
      node: (p) => fs.at(p),
    });
    const { host, user } = Shell.sess(world);
    const cmds = log.flatMap((r) => r.pipes.flatMap((p) => p.map((t) => Object.assign(t, { host: p.a.host })))).filter((t) => !t.help); // 도움말만 본 것은 실행한 것이 아니다
    return {
      ...files(Shell.fs(world)), log, cmds, host, user, cwd: Shell.cwd(world),
      on: (name) => files(world.hosts[name].fs),
      ran: (name) => cmds.some((t) => t.name === name && !t.code),
      acts: (k) => cmds.flatMap((t) => t.acts.filter((a) => a.k === k)),
      /* 화면에 나온 출력(표준 출력만, 색상 코드 제외)을 명령 줄마다 하나씩 */
      outs: log.map((r) => r.out.filter((o) => o.fd === 1).map((o) => o.s).join('').replace(/\x1b\[[\d;]*m/g, '')),
    };
  },

  judge(step, world, log) {
    const x = Lesson.look(world, log);
    const grade = (list) => list.map((g) => {
      const ok = !!g.ok(x);
      return { t: g.t, ok, now: !ok && g.now ? g.now(x) : '' };
    });
    const goals = grade(goalsOf(step));
    const rules = grade(step.rules || []);
    return { goals, rules, ok: [...goals, ...rules].every((g) => g.ok) };
  },
};
