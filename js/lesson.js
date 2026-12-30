'use strict';
/* 한 단계의 시작 상태를 만들고, 목표와 풀이 조건을 채점한다.
 *
 * 과정(COURSES.이름)의 구조는 courses/basic.js 맨 위에 적어 두었다. */

const COURSES = {};

/* 어느 실습에나 있는 시스템 폴더 */
const SYSTEM = (host) => ({
  bin: {}, boot: {}, dev: {}, etc: { hostname: `${host}\n`, hosts: `127.0.0.1 localhost\n127.0.1.1 ${host}\n` }, lib: {}, media: {}, mnt: {}, opt: {}, proc: {},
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

const Lesson = {
  start(course, unit, step) {
    const pick = (key) => step[key] ?? unit[key];
    const { user } = course;
    const hosts = Object.fromEntries(Object.entries(course.hosts).map(([name, h]) => {
      const homes = {};
      for (const u of Object.keys(h.users)) {
        if (u === 'root') continue;
        const files = u === user ? { '.bashrc': '# bash 설정 파일\n', '.profile': '# 로그인 설정 파일\n', ...pick('home') } : (pick('homes') || {})[u] || {};
        homes[u] = D(files, { mode: 0o750 });
      }
      const tree = { ...SYSTEM(name), ...(h.fs && h.fs(name)), ...pick('fs'), home: homes };
      return [name, { ...h, name, fs: Fs.build(tree, user) }];
    }));
    const tabs = (course.tabs || Object.keys(hosts).slice(0, 1)).map((host) => (
      { stack: [{ host, user, cwd: hosts[host].fs.at(pick('cwd') || Shell.home(user)).ino, old: null }] }));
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
      mode: (p) => fs.at(p) && (fs.at(p).mode & 0o777).toString(8),
      own: (p) => fs.at(p) && `${fs.at(p).own}:${fs.at(p).grp}`,
      node: (p) => fs.at(p),
    });
    const { host, user } = Shell.sess(world);
    const cmds = log.flatMap((r) => r.pipes.flatMap((p) => p.map((t) => Object.assign(t, { host: p.a.host }))));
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
    if (step.cmd) {
      const ok = step.ok ? step.ok(x) : log.some((r) => Shell.same(r.line, step.cmd));
      return { ok, goals: [], rules: [] };
    }
    const grade = (list = []) => list.map((g) => {
      const ok = !!g.ok(x);
      return { t: g.t, ok, now: !ok && g.now ? g.now(x) : '' };
    });
    const goals = grade(step.goals);
    const rules = grade(step.rules);
    return { goals, rules, ok: [...goals, ...rules].every((g) => g.ok) };
  },
};
