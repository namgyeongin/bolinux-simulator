// 모든 단계를 고를 수 있는 모든 환경에서 실제로 풀어 본다. test.mjs가 불러 쓴다.

/* 긁은 글자의 뜻: 조각의 자리가 실제 글자와 맞고, 뜻이 깨지지 않는가 */
export const sound = (text, words) => words.every((p) => text.slice(p.from, p.to) === p.word && p.note && !/undefined|null|NaN/.test(p.note) && (p.note.match(/`/g) || []).length % 2 === 0);

export default function testCourses({ app, check }) {
  const { COURSES, DISTROS, Fs, Lesson, Shell, coach, courseOn, lineWords, osOf, outWords, sourceOf, waysFor } = app;
  const BASIC = courseOn('basic');

  /* 폴더나 파일을 눌렀을 때 알려 주는 명령: 그대로 입력하면 정말 실행되는가 */
  const tried = new Set();
  const tryWays = (where, world) => {
    const fs = Shell.fs(world);
    const visit = (dir) => fs.list(fs.at(dir)).flatMap((n) => { const p = (dir === '/' ? '' : dir) + '/' + n.name; return [p, ...(n.dir ? visit(p) : [])]; });
    for (const p of ['/', ...visit('/')]) {
      for (const { cmd } of waysFor(world, p).ways) {
        const key = `${where.split(' ')[0]} ${Shell.cwd(world)} ${cmd} ${fs.at(p).mode} ${fs.at(p).own}`;
        if (tried.has(key)) continue;
        tried.add(key);
        const r = Shell.run(world, cmd);
        if (r.code || r.sim || (r.need && r.need !== 'ask')) check(`${where} · ${p}에 알려 준 ${cmd}`, r.out.map((o) => o.s).join('') || r.need, '');
      }
    }
  };

  for (const os of Object.keys(DISTROS)) { // 옵션이나 기호로 읽힐 수 있는 이름과, 남의 것을 지울 수 없는 폴더
    const course = courseOn('basic', os);
    let world = Lesson.start(course, course.free, {});
    const cmds = [`touch -- -n '~x' '#y' "it's" '*' 'a b.txt' -r.sh`, "mkdir -- -d 'c d'", 'touch -- ./-d/-k', 'touch /tmp/mine', 'sudo touch /tmp/theirs', 'sudo mkdir /tmp/dir'];
    for (const cmd of cmds) { const r = Shell.run(world, cmd); check(`basic/${os} · ${cmd}`, r.code || r.sim || 0, 0); world = r.world; }
    for (const cd of ['cd', 'cd ./-d', 'cd /tmp', 'cd /']) tryWays(`이름-${os} ${cd}`, Shell.run(world, cd).world);
    const ways = (p) => waysFor(world, p).ways.map((x) => x.cmd.split(' ')[0]).join();
    check(`${os} · /tmp의 남의 파일은 옮기거나 지우라고 하지 않는다`, /mv|rm/.test(ways(world.hosts[Shell.sess(world).host].os?.mac ? '/private/tmp/theirs' : '/tmp/theirs')), false);
  }

  for (const [id, os] of Object.keys(COURSES).flatMap((c) => Object.keys(DISTROS).map((o) => [c, o]))) {
    const course = courseOn(id, os);
    for (const unit of course.units) {
      unit.steps.forEach((step, i) => {
        const where = `${id}/${os} ${unit.no}-${i + 1} ${step.title}`;
        const play = (lines, quiet) => {
          let world = Lesson.start(course, unit, step);
          const log = [];
          for (const line of lines) {
            const r = Shell.run(world, line);
            if (quiet) { log.push(r); world = r.world; continue; }
            if (r.follow) check(`${where} · 지켜볼 새 줄이 있다`, Shell.host(r.world).live?.[r.follow.path]?.length > 0, true);
            if (r.need || r.sim) check(`${where} · ${line} 실행`, r.need || r.sim, undefined);
            const src = sourceOf(r);
            const texts = r.out.filter((o) => o.fd === 1 || o.fd === 2).flatMap((o) => o.s.replace(/\x1b\[[\d;]*m/g, '').split('\n').slice(0, 30).map((text) => [text, outWords(text, src, o.fd === 2)]));
            check(`${where} · ${line} 글자의 뜻`, [[line, lineWords(line, osOf(Shell.host(r.was)))], ...texts].filter(([text, words]) => !sound(text, words)).map(([text]) => text).join(' / '), '');
            const c = coach(r);
            check(`${where} · ${line} 해설이 있다`, !!(c && c.title && c.text) && !/undefined|null|NaN/.test(c.title + c.text), true);
            log.push(r);
            world = r.world;
          }
          return { world, log };
        };

        // 화면에 보이는 글에서 ` 와 ** 의 짝이 맞는가
        const texts = JSON.stringify(step, (k, v) => (['home', 'fs', 'homes', 'tree', 'compare', 'answer', 'setup', 'cmd', 'demo'].includes(k) ? undefined : v));
        check(`${where} · 백틱 짝`, (texts.match(/`/g) || []).length % 2, 0);
        check(`${where} · 강조 짝`, (texts.match(/\*\*/g) || []).length % 2, 0);
        check(`${where} · 바꾸지 않고 남은 자리`, JSON.stringify(step, (k, v) => (['home', 'fs', 'homes'].includes(k) ? undefined : v)).match(/\{(?:os|host|sign|in |selinux)[^}]*\}/)?.[0], undefined);

        // 오타, 실패한 명령, 도움말만으로는 아무 할 일도 끝나지 않는다
        const idle = play(['asdf', 'ls nonexistent', ...Object.keys(app.CMDS).map((n) => `${n} --help`)], true);
        check(`${where} · 도움말과 실패한 명령으로 끝나는 할 일이 없다`, Lesson.judge(step, idle.world, idle.log).goals.filter((g) => g.ok).map((g) => g.t).join(), '');
        if (step.demo) {
          const { world, log } = play([step.demo]);
          check(`${where} · 직접 친 명령만으로는 시연을 본 것이 아니다`, Lesson.judge(step, world, log).ok, false);
          check(`${where} · 시연을 보면 끝난다`, Lesson.judge(step, world, log.map((r) => ({ ...r, demo: true }))).ok, true);
          return;
        }
        const first = play([]);
        tryWays(where, first.world);
        check(`${where} · 시작하자마자 통과되지 않는다`, Lesson.judge(step, first.world, first.log).ok, false);
        const end = play(step.cmd ? [step.cmd] : step.answer);
        const result = Lesson.judge(step, end.world, end.log);
        check(`${where} · 풀이로 통과한다`, result.ok ? true : JSON.stringify([...result.goals, ...result.rules].filter((g) => !g.ok)), true);
        if (step.cmd) return;
        check(`${where} · 힌트가 있다`, step.hints.length > 0 && !!step.after, true);

        // 할 일에는 아직 안 된 일만 있고, 지켜야 할 조건은 시작하자마자 어긴 상태가 아니다
        const { goals, rules } = Lesson.judge(step, first.world, []);
        const say = (list) => list.map((g) => g.t).join(' / ');
        check(`${where} · 이미 끝난 할 일이 없다`, say(goals.filter((g) => g.ok)), '');
        check(`${where} · 시작부터 어긴 조건이 없다`, say(rules.filter((g) => g.now)), '');
        check(`${where} · 할 일은 '~하기'로 끝난다`, say([...goals, ...rules].filter((g) => !/기$/.test(g.t))), '');
        // 파일이 모두 사라져도 채점이 멈추지 않고, 지금 상태를 알리는 글이 깨지지 않는다
        const bare = { ...first.world, hosts: Object.fromEntries(Object.entries(first.world.hosts).map(([k, h]) => [k, { ...h, fs: Fs.build({}, course.user) }])), tabs: first.world.tabs.map((t) => ({ ...t, stack: t.stack.map((s) => ({ ...s, cwd: 1 })) })) };
        const words = [first.world, bare].flatMap((w) => { const j = Lesson.judge(step, w, []); return [...j.goals, ...j.rules].map((g) => g.now); });
        check(`${where} · 지금 상태를 알리는 글`, words.filter((w) => typeof w !== 'string' || /undefined|null|NaN/.test(w) || (w.match(/`/g) || []).length % 2).join(' / '), '');
      });
    }
  }

  for (const id of Object.keys(COURSES)) {
    for (const os of Object.keys(DISTROS)) {
      const course = courseOn(id, os);
      const world = Lesson.start(course, course.free, {});
      check(`${id}/${os} 자유 실습이 열린다`, Shell.run(world, 'ls').code, 0);
      tryWays(`${id}/${os} 자유 실습`, world);
    }
  }

  /* 기획서.md 4장 대표 미션의 판정 표 */
  const unit = BASIC.units[1];
  const step = unit.steps.find((s) => s.title === '같은 이름의 두 폴더');
  const attempt = (line) => {
    const r = Shell.run(Lesson.start(BASIC, unit, step), line);
    const j = Lesson.judge(step, r.world, [r]);
    return { goal: j.goals[0].ok, rule: j.rules[0].ok, cwd: Shell.cwd(r.world), coach: coach(r), react: step.react(Lesson.look(r.world, [r]), r), text: r.out.map((o) => o.s).join('') };
  };
  const row = (line) => { const a = attempt(line); return `${a.goal} ${a.rule} ${a.cwd}`; };
  check('대표 미션 cd /data', row('cd /data'), 'true true /data');
  check('대표 미션 cd ../../data', row('cd ../../data'), 'true false /data');
  check('대표 미션 cd data', row('cd data'), 'false false /home/user/data');
  check('대표 미션 cd data는 가짜 오류를 내지 않는다', attempt('cd data').text, '');
  check('대표 미션 cd data 안내', /어디서 시작해야/.test(attempt('cd data').react), true);
  check('대표 미션 cd /Data', row('cd /Data'), 'false false /home/user');
  check('대표 미션 cd /Data 안내', attempt('cd /Data').coach.title, '대소문자가 달라요');
  check('대표 미션 ls /data', row('ls /data'), 'false false /home/user');
  check('대표 미션 ls /data 안내', /이동하는 명령/.test(attempt('ls /data').react), true);

  /* 덜 풀었거나 잘못 풀었을 때 지금 상태를 알려주는가. 끝낸 일은 o, | 뒤는 어긴 조건 */
  const state = (at, ...lines) => {
    const [id, u, s] = at.split('/');
    const course = courseOn(id);
    const unit = course.units[u - 1];
    let world = Lesson.start(course, unit, unit.steps[s - 1]);
    const log = lines.map((line) => { const r = Shell.run(world, line); world = r.world; return r; });
    const j = Lesson.judge(unit.steps[s - 1], world, log);
    return `${j.goals.map((g) => (g.ok ? 'o' : g.now)).join(' / ')} | ${j.rules.map((g) => g.now).filter(Boolean).join(' / ')}`.replace(/\u2060/g, '').replace(/\u00a0/g, ' '); // 줄 끝에서 갈라지지 않게 넣은 글자는 빼고 비교한다
  };
  for (const [want, ...run] of [
    ['시작할 때와 달라서', 'basic/7/4', 'sudo chmod 644 /srv/team/salary.txt', 'cat /srv/team/salary.txt'], ['도착은 했지만 상대경로로', 'basic/2/6', 'cd ../../data'], ['상대경로가 아닌 방법으로', 'basic/2/7', 'cd /home/user/photos'], ['상대경로가 아닌 방법으로', 'basic/2/7', 'cd'],
    ['`photos` 폴더가 아직 없어요 / 사진이 `photos`에 0장, `downloads`에 2장', 'basic/3/7'], ['o / 사진이 `photos`에 2장, `downloads`에 2장 있어요 | ', 'basic/3/7', 'mkdir photos', 'cp downloads/*.jpg photos/'], ['o / o | `todo.txt`가 원래 자리에 없어요', 'basic/3/7', 'mkdir photos', 'mv downloads/* photos/'],
    ['새 파일이 생겼지만', 'basic/3/8', 'cp "old report.txt" report-2025.txt'], ['`tmp`가 빠졌어요', 'basic/3/9', 'rm -r project/tmp', 'cp -r project project-backup'], ['500줄이 나왔어요', 'basic/4/5', 'cat server.log'], ['5줄이 나왔지만', 'basic/4/5', 'head -n 5 server.log'], ['보고서 전체를 출력했어요', 'basic/4/6', 'cat report.txt'],
    ['세 줄 가운데 1줄만', 'basic/5/6', 'grep timeout server.log'], ['줄 번호도 붙여', 'basic/5/6', 'grep -i timeout server.log'], ['다른 줄까지', 'basic/5/6', 'cat server.log'], ['옮기지 말고', 'basic/5/7', 'mv notes/trip/packing.txt found.txt'],
    ['맨 끝 줄은 `12-30 권한 정리 완료`예요', 'basic/6/6'], ['o | 원래 있던 기록이 사라졌어요', 'basic/6/6', 'echo "12-31 log check done" > worklog.txt'], ['`14`라고 적혀', 'basic/6/7', 'cat app.log | wc -l > warn-count.txt'], ['숫자 말고', 'basic/6/7', 'grep WARN app.log > warn-count.txt'],
    ['소유자 읽기·쓰기, 그룹 읽기, 그 외 없음 | ', 'basic/7/6', 'chmod 640 secret.txt'], ['o | 내 권한이 달라졌어요. 소유자 없음', 'basic/7/6', 'chmod 000 secret.txt'], ['그룹은 `team`이에요', 'basic/7/7', 'sudo chown user:team plan.txt'], ['`team`이 아니에요', 'basic/7/7', 'chmod 640 plan.txt'], ['o | 팀이 아닌 사람도', 'basic/7/7', 'chmod 644 plan.txt'],
    ['아직 없는 폴더: `tests` / 아직 없는 파일: `src/main.py` | ', 'dev/1/3', 'mkdir -p coupon/src', 'touch coupon/README.md'], ['`usage.txt`에 3줄이 있어요. 모두 5줄이어야 해요 / o', 'dev/2/2', 'grep -rn calc_discount src > usage.txt'], ['o | 원래 있던 내용이', 'dev/3/3', 'echo ".env" > .gitignore'], ['o | 필요한 파일까지', 'dev/4/2', 'rm -r build*'],
    ['맨 끝 줄은 `log_level=info`예요 | 서버를 확인하지 않고 바꿨어요', 'ops/1/3', 'echo "debug=true" >> /app/config/app.conf'], ['예전 오류까지', 'ops/2/2', 'grep ERROR /app/logs/app.log'], ['없는 줄까지', 'ops/2/2', 'tail -n 100 /app/logs/app.log'], ['바꾸기 전에 복사', 'ops/4/2', 'hostname', 'echo "maintenance=on" >> /app/config/app.conf', 'cp /app/config/app.conf /app/backup/'],
  ]) check(`지금 상태 ${run.join(' ')}`, state(...run).includes(want) || state(...run), true);

  /* 답처럼 보이지만 배운 일을 하지 않은 입력은 통과하지 않고, 방법이 다른 바른 풀이는 통과하는가. 한 줄에 여러 명령을 적어도 똑같다. */
  const passes = (at, lines) => {
    const [id, u, s] = at.split('/');
    return Object.keys(DISTROS).filter((os) => {
      const course = courseOn(id, os);
      const unit = course.units[u - 1];
      let world = Lesson.start(course, unit, unit.steps[s - 1]);
      const log = lines.map((line) => { const r = Shell.run(world, line); world = r.world; return r; });
      return Lesson.judge(unit.steps[s - 1], world, log).ok;
    }).length;
  };
  const LOG = '/srv/shop/batch/daily/payment.log';
  const CONF = '/app/config/app.conf';
  for (const [at, ...lines] of [
    ['basic/1/4', 'clear', 'ls readme.txt > z'], ['basic/1/4', 'ls', 'clear'], ['basic/1/5', 'echo sea.jpg mountain.jpg'], ['basic/2/6', 'cd /data | cat'], ['basic/2/6', 'cd /data | cat', 'cd ../../data'], ['basic/2/8', 'sudo rm /srv/archive/2026/autumn/final-report.txt', 'cd /srv/archive/2026/autumn'],
    ['basic/3/2', 'touch notes'], ['basic/3/3', 'mkdir notes/todo.txt'], ['basic/3/4', 'touch notes/memo.txt'], ['basic/3/5', 'rm draft.txt', 'mkdir report.txt'], ['basic/3/6', 'mv old.txt keep.txt'], ['basic/3/6', 'mv old.txt memo.txt'],
    ['basic/3/7', 'mkdir photos', 'touch photos/beach.jpg photos/cat.jpg', 'rm downloads/*.jpg'], ['basic/3/7', 'mkdir photos', 'mv downloads/*.jpg photos', 'echo bad > downloads/todo.txt'], ['basic/3/9', 'cp -r project project-backup', 'echo broken > project-backup/src/main.txt', 'rm -r project/tmp'],
    ['basic/4/5', 'echo > server.log', 'tail server.log'], ['basic/4/6', 'head -n 1 report.txt', 'echo > report.txt', 'tail report.txt'], ['basic/5/3', 'grep -h ERROR app.log missing'], ['basic/5/4', 'grep -nm1 ERROR app.log'], ['basic/5/5', 'sudo rm /srv/docs/sales/2026/signed/contract.pdf', 'cd /srv/docs/sales/2026/signed'], ['basic/5/7', 'cp notes/trip/packing.txt found.txt', 'echo xxx > notes/trip/packing.txt'],
    ['basic/6/2', 'echo 14 app.log'], ['basic/6/3', 'echo 3'], ['basic/6/3', 'echo 3 | cat'], ['basic/6/6', 'echo extra >> worklog.txt', 'echo "12-31 log check done" >> worklog.txt'],
    ['basic/7/4', 'sudo rm /srv/team/salary.txt', 'cat /srv/team/salary.txt'], ['basic/7/6', 'sudo chown root secret.txt', 'sudo chmod 600 secret.txt'], ['basic/7/6', 'rm secret.txt', 'touch secret.txt', 'chmod 600 secret.txt'], ['basic/7/7', 'chmod 700 /srv/team', 'sudo chown user:team plan.txt', 'chmod 640 plan.txt'], ['basic/7/7', 'chmod 775 /srv/team', 'sudo chown user:team /srv/team plan.txt', 'chmod 640 plan.txt'], ['basic/7/8', 'chmod u+x backup.sh', 'mkdir backup', 'cp data.txt backup/'],
    ['basic/8/1', `tail -n 0 ${LOG}`, `sudo rm ${LOG}`, 'touch errors.txt', 'chmod 640 errors.txt', 'ls -l errors.txt'], ['basic/8/1', `tail ${LOG}`, `grep ERROR ${LOG} > errors.txt`, 'sudo chown minsu errors.txt', 'sudo chmod 640 errors.txt', 'sudo cat errors.txt', 'ls -l errors.txt'],
    ['dev/1/2', 'touch .env'], ['dev/2/2', 'echo -e "cart.py:1:x\\nprice.py:1:x\\ntest_price.py:1:x\\nx:1:x\\nx:1:x" > usage.txt'], ['dev/3/1', 'rm build.sh', './build.sh'], ['dev/3/2', 'chmod 100 build.sh'], ['dev/3/3', 'echo junk >> .gitignore', 'echo .env >> .gitignore', 'chmod 600 .env'], ['dev/4/2', 'mv build keep'], ['dev/4/2', 'echo x > build.sh', 'rm -r build'],
    ['ops/1/2', 'hostname', 'ssh dev01', 'whoami', 'ssh test01', 'pwd'], ['ops/1/2', 'hostname', 'id root', 'pwd'], ['ops/1/3', 'hostname', 'touch a', 'ssh dev01', `echo debug=true >> ${CONF}`], ['ops/1/3', 'ssh dev01', `echo debug=true >> ${CONF}`, 'hostname'], ['ops/2/1', 'tail -f .bashrc'], ['ops/3/1', 'df'], ['ops/3/2', 'echo 82G logs'], ['ops/3/3', `rm ${CONF}`, 'du -sh /app/*', 'cd /app/logs/archive'], ['ops/3/3', 'du .', 'cd /app/logs/archive'],
    ...['hostname -z', 'hostname > /dev/null', 'touch x; hostname'].map((first) => ['ops/4/2', first, `cp ${CONF} /app/backup/`, `echo maintenance=on >> ${CONF}`]), ['ops/5/1', 'hostname', 'tail -n 200 /app/logs/app.log | grep ERROR > incident.txt', 'echo fake >> incident.txt', 'echo "checked by ops" >> incident.txt', 'chmod 640 incident.txt'],
  ]) check(`통과하면 안 되는 풀이 ${at} ${lines.join(' ; ')}`, passes(at, lines), 0);
  for (const [at, ...lines] of [
    ['basic/1/4', 'clear; ls'], ['basic/1/4', 'clear && ls -l'], ['basic/1/5', 'cd photos', 'ls'], ['basic/1/5', 'find photos'], ['basic/3/7', 'mkdir photos && cp downloads/*.jpg photos && rm downloads/*.jpg'], ['basic/4/5', 'cat server.log | tail -n 5'], ['basic/4/6', 'head -n 1 report.txt; tail -n 2 report.txt'], ['basic/6/7', 'grep -c WARN app.log > warn-count.txt'],
    ['basic/7/7', 'sudo chown :team plan.txt; chmod g=r plan.txt'], ['basic/7/8', 'bash backup.sh; chmod 755 backup.sh'],
    ['basic/8/1', `tail -n 3 ${LOG}; grep ERROR ${LOG} > errors.txt; chmod u=rw,g=r,o= errors.txt; cat errors.txt; ls -l errors.txt`], ['dev/2/2', 'cd src; grep -rn calc_discount . ../tests > ../usage.txt'], ['ops/1/2', 'hostname; whoami; pwd'], ['ops/1/2', 'ssh dev01', 'hostname', 'id', 'pwd'], ['ops/1/3', 'ls /nope 2> /dev/null', 'ssh dev01', 'hostname', `echo debug=true >> ${CONF}`],
    ['ops/2/1', 'tail --follow /app/logs/app.log'], ['ops/2/1', 'tail -F /app/logs/app.log'], ['ops/2/1', 'cd /app/logs', 'tail -n 3 -f app.log'], ['ops/3/3', 'cd /app; du -sh *', 'cd logs/archive'], ['ops/4/2', 'ls /nope 2> /dev/null', 'hostname', `cp ${CONF} /app/backup/ && echo maintenance=on >> ${CONF}`],
  ]) check(`통과해야 하는 풀이 ${at} ${lines.join(' ; ')}`, passes(at, lines), Object.keys(DISTROS).length);

  /* 7-5: 소유자를 바꾸면 정말 팀원이 열 수 있는가 */
  for (const os of Object.keys(DISTROS)) {
    const course = courseOn('basic', os);
    const unit = course.units[6];
    const step = unit.steps[4];
    const peek = 'sudo -u minsu cat plan.txt';
    const start = Lesson.start(course, unit, step);
    check(`7-5 팀원 ${os}`, [Shell.run(start, peek), Shell.run(Shell.run(start, step.cmd).world, peek)].map((r) => r.code).join(), DISTROS[os].mac ? '0,0' : '1,0');
  }

  /* 운영 과정의 '지금 나는?' */
  const known = (...lines) => { let world = Lesson.start(courseOn('ops'), courseOn('ops').units[0], courseOn('ops').units[0].steps[1]); const log = lines.map((line) => { const r = Shell.run(world, line); world = r.world; return r; }); return Object.values({ host: '?', user: '?', cwd: '?', ...Lesson.known(world, log) }).join(' '); };
  for (const [want, ...lines] of [['prod01 ops /home/ops', 'hostname; whoami; pwd'], ['? ? ?', 'id root'], ['? ? ?', 'hostname; pwd', 'ssh dev01'], ['dev01 ? /app', 'ssh dev01', 'hostname', 'cd /app'], ['? ? ?', 'hostname -z', 'hostname > a', 'sudo whoami']]) check(`지금 나는? ${lines.join(' ; ')}`, known(...lines), want);

  /* 자주 하는 실수의 해설 */
  const told = (line) => Object.values(coach(Shell.run(Lesson.start(BASIC, BASIC.units[2], { home: { 'a.log': 'INFO 1\nERROR 2\n', 'b.log': 'INFO 3\n', box: {} } }), line))).join(' | ');
  for (const [name, line, want] of [
    ['grep', 'grep ERROR a.log', /있는 줄만 출력.*2줄 가운데 1줄이 남았어요/], ['grep -v', 'grep -v ERROR a.log', /없는 줄만 출력/], ['grep -c', 'grep -c ERROR a.log', /줄 수만 출력/], ['grep --count', 'grep --count INFO a.log', /줄 수만 출력/],
    ['grep -l', 'grep -l INFO a.log b.log', /파일 이름만 출력/], ['grep -v 남은 줄 없음', 'grep -v INFO b.log', /남은 줄이 없어요/], ['grep -c 0', 'grep -c WARN a.log', /`0`이 나왔어요/], ['grep 없음', 'grep WARN a.log', /출력도 없어요/],
    ['wc', 'wc a.log', /앞에서부터 줄 수, 단어 수, 바이트 수예요/], ['wc -l', 'wc -l a.log', /앞의 숫자가 줄 수예요/], ['wc -w', 'wc -w a.log', /앞의 숫자가 단어 수예요/], ['wc --lines', 'wc --lines a.log', /앞의 숫자가 줄 수예요/],
    ['cp 여러 개', 'cp a.log b.log box', /원본 2개는 그대로 있고, `\/home\/user\/box`/], ['mv 여러 개', 'mv *.log box', /2개가 이제 `\/home\/user\/box`/], ['rm 여러 개', 'rm a.log b.log', /`\/home\/user\/a.log`, `\/home\/user\/b.log`가 사라졌어요/],
    ['chmod 여러 개', 'chmod 600 a.log b.log', /`a.log` 등 2개의 권한/], ['chmod 그대로', 'chmod 664 a.log', /이미 같은 권한/],
  ]) check(`해설 ${name}`, want.test(told(line)) || told(line), true);

  /* 실패한 까닭: 해설, 모션그래픽이 멈추는 곳(why), 장면이 모두 터미널의 오류와 같은 대상을 가리키는가 */
  const free = Lesson.start(BASIC, BASIC.free, {});
  for (const [line, title, lost, kind] of [
    ['cp nope.txt x', /복사할 원본을 찾지 못했어요.*`nope.txt`가 없어요.*`x`는 새로 생길 이름/, 'nope.txt', 'tree'], ['mv nope.txt x', /옮길 원본을 찾지 못했어요.*`nope.txt`가/, 'nope.txt', 'tree'],
    ['cp docs backup', /폴더는 그냥 복사할 수 없어요/, null, 'tree'], ['cp memo.txt missing/x', /중간에 있어야 할 폴더가 없어요.*`missing`/, 'missing/x', 'tree'], ['cp memo.txt missing/', /도착할 곳이 폴더가 아니에요/, null, 'tree'],
    ['cat nope.txt > result.txt', /그런 이름이 없어요.*`nope.txt`/, 'nope.txt', 'tree'], ['cp memo.txt report.txt nope', /도착할 곳이 폴더가 아니에요/, null, 'tree'], ['rmdir memo.txt', /폴더가 아니라 파일이에요.*`rmdir`/, null, 'tree'],
    ['mv docs memo.txt', /같은 이름의 파일이 있어요/, null, 'tree'], ['cd memo.txt', /폴더가 아니라 파일이에요.*`cd`/, null, 'tree'], ['bash nope.sh', /그런 이름이 없어요.*`nope.sh`/, 'nope.sh', 'tree'], ['touch /etc/x', /쓰기\(w\) 권한이 없어요/, null, 'deny'],
    ['ls nope 2>&1 | wc -l', /`nope`는 없어요.*다음 명령으로 넘어갔어요/, 'nope', 'flow'], ['ls nope 2> err.txt', /`nope`는 없어요.*`err.txt`로 들어갔어요/, 'nope', 'tree'], ['find /home -name x 2>/dev/null', /권한이 없어요.*`\/dev\/null`로 보내서/, null, 'deny'], ['lss', /그런 이름의 명령이 없어요/, null, 'word'],
  ]) {
    const r = Shell.run(free, line);
    const pipe = r.pipes.at(-1);
    const c = coach(r);
    check(`실패 해설 ${line}`, title.test(`${c.title} ${c.text}`) || `${c.title} ${c.text}`, true);
    check(`실패한 경로 ${line}`, pipe.find((t) => t.why).why.walk?.path ?? null, lost);
    check(`실패 장면 ${line}`, app.sceneKind(pipe), kind);
  }

  /* 도움말만 봤을 때: 해설이 멈추거나 하지 않은 일을 했다고 말하지 않고, 아무것도 바뀌지 않는다 */
  for (const start of [free, Lesson.start(courseOn('basic', 'mac'), BASIC.free, {})]) {
    const { mac } = Shell.fs(start);
    for (const name of Object.keys(app.CMDS)) {
      if (mac && name === 'df') continue;
      const r = Shell.run(start, `${name} --help`);
      const c = coach(r);
      check(`${mac ? '맥 ' : ''}${name} --help 해설`, /도움말이에요$|`--help`가 없어요/.test(c.title) || c.title, true);
      check(`${mac ? '맥 ' : ''}${name} --help 안내`, r.out.at(-1).fd === 'sim' && r.out.at(-1).s.startsWith(name), true);
      check(`${mac ? '맥 ' : ''}${name} --help 뒤에도 그대로`, [app.sceneKind(r.pipes[0]), Shell.cwd(r.world) === Shell.cwd(start), Shell.fs(r.world).nodes.size === Shell.fs(start).nodes.size, r.world.tabs[0].stack.length, r.clear, r.closed].join(), ',true,true,1,,');
    }
  }
  check('도움말은 파이프로 보낼 수 없다고 알린다', coach(Shell.run(free, 'ls --help | wc -l')).title, '이 실습에서 다루지 않는 기능이에요');
  check('cd ""는 제자리', coach(Shell.run(free, 'cd ""')).title, '이동했지만 같은 자리예요');

  const basic = (line, no = 2) => coach(Shell.run(Lesson.start(BASIC, BASIC.units[no], BASIC.units[no].steps[0]), line)).title;
  check('해설 cd..', basic('cd..'), '띄어쓰기가 빠졌어요');
  check('해설 LS', basic('LS'), '리눅스 명령은 소문자로 써요');
  check('해설 dir', basic('dir'), 'Windows에서 쓰는 이름이에요');
  check('해설 sl', basic('sl'), '그런 이름의 명령이 없어요');
  check('해설 한글 자판', [basic('ㅣㄴ'), /`ls`/.test(coach(Shell.run(Lesson.start(BASIC, BASIC.units[0], BASIC.units[0].steps[0]), 'ㅣㄴ')).text), /`mkdir`/.test(coach(Shell.run(Lesson.start(BASIC, BASIC.units[0], BASIC.units[0].steps[0]), 'ㅡㅏ약')).text)].join(), '한글로 입력됐어요,true,true');
  check('해설 memo.tx', basic('cat memo.tx'), '비슷한 이름이 있어요');
  check('해설 rm 폴더', basic('rm notes', 0), '폴더라서 지우지 않았어요');
  check('해설 중간 폴더 없음', basic('mkdir a/b'), '중간에 있어야 할 폴더가 없어요');
  check('해설 권한', basic('cat /home/minsu/diary.txt', 6), '실행(x) 권한이 없어요');
  check('해설 지원하지 않는 명령', basic('vim memo.txt'), '이 실습에서 다루지 않는 기능이에요');

  /* 운영 과정: 다른 방법으로 틀렸을 때도 구분하는가 */
  const ops = courseOn('ops');
  const u1 = ops.units[0];
  const m1 = u1.steps[2];
  const wrong = Shell.run(Lesson.start(ops, u1, m1), 'echo "debug=true" >> /app/config/app.conf');
  const judged = Lesson.judge(m1, wrong.world, [wrong]);
  check('운영 서버를 잘못 고치면 할 일도 조건도 실패', [...judged.goals, ...judged.rules].map((g) => g.ok).join(), 'false,false,false');
  check('운영 서버 경고', /prod01/.test(m1.react(Lesson.look(wrong.world, [wrong]), wrong)), true);
  const start = Lesson.start(ops, ops.units[2], ops.units[2].steps[0]);
  const text = (line) => Shell.run(start, line).out.map((o) => o.s).join('').replace(/\x1b\[[\d;]*m/g, '');
  const live = Shell.run(start, 'tail -f /app/logs/app.log | grep ERROR');
  check('tail -f | grep은 새 줄도 거른다', Shell.run(start, live.follow.then, { stdin: 'INFO a\nERROR b\n' }).out.map((o) => o.s).join('').replace(/\x1b\[[\d;]*m/g, ''), 'ERROR b\n');
  check('tail -f | wc는 출력 대신 제한 안내', Shell.run(start, 'tail -f /app/logs/app.log | wc -l').out.map((o) => o.fd).join(), 'sim');
  check('df -h', text('df -h'), 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda2        50G   14G   36G  28% /\n/dev/sdb1       100G   95G  5.4G  95% /app\n');
  check('du -sh', text('du -sh /app/*'), '4.0K\t/app/backup\n16K\t/app/config\n9.3G\t/app/data\n82G\t/app/logs\n');
}
