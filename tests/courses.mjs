// 모든 단계를 실제로 풀어 본다. test.mjs가 불러 쓴다.
export default function testCourses({ app, check }) {
  const { COURSES, Lesson, Shell, coach } = app;

  for (const [id, course] of Object.entries(COURSES)) {
    for (const unit of course.units) {
      unit.steps.forEach((step, i) => {
        const where = `${id} ${unit.no}-${i + 1} ${step.title}`;
        const play = (lines) => {
          let world = Lesson.start(course, unit, step);
          const log = [];
          for (const line of lines) {
            const r = Shell.run(world, line);
            if (r.follow) check(`${where} · 지켜볼 새 줄이 있다`, Shell.host(r.world).live?.[r.follow.path]?.length > 0, true);
            if (r.need || r.sim) check(`${where} · ${line} 실행`, r.need || r.sim, undefined);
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

        if (step.demo) { play([step.demo]); return; }
        const first = play([]);
        check(`${where} · 시작하자마자 통과되지 않는다`, Lesson.judge(step, first.world, first.log).ok, false);
        const end = play(step.cmd ? [step.cmd] : step.answer);
        const result = Lesson.judge(step, end.world, end.log);
        check(`${where} · 풀이로 통과한다`, result.ok ? true : JSON.stringify([...result.goals, ...result.rules].filter((g) => !g.ok)), true);
        if (!step.cmd) check(`${where} · 힌트가 있다`, step.hints.length > 0 && !!step.after, true);
      });
    }
  }

  for (const [id, course] of Object.entries(COURSES)) check(`${id} 자유 실습이 열린다`, Shell.run(Lesson.start(course, course.free, {}), 'ls').code, 0);

  /* 기획서.md 4장 대표 미션의 판정 표 */
  const unit = COURSES.basic.units[1];
  const step = unit.steps.find((s) => s.title === '같은 이름의 두 폴더');
  const attempt = (line) => {
    const r = Shell.run(Lesson.start(COURSES.basic, unit, step), line);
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

  /* 자주 하는 실수의 해설 */
  const told = (line) => Object.values(coach(Shell.run(Lesson.start(COURSES.basic, COURSES.basic.units[2], { home: { 'a.log': 'INFO 1\nERROR 2\n', 'b.log': 'INFO 3\n', box: {} } }), line))).join(' | ');
  for (const [name, line, want] of [
    ['grep', 'grep ERROR a.log', /있는 줄만 출력.*2줄 가운데 1줄이 남았어요/], ['grep -v', 'grep -v ERROR a.log', /없는 줄만 출력/], ['grep -c', 'grep -c ERROR a.log', /줄 수만 출력/], ['grep --count', 'grep --count INFO a.log', /줄 수만 출력/],
    ['grep -l', 'grep -l INFO a.log b.log', /파일 이름만 출력/], ['grep -v 남은 줄 없음', 'grep -v INFO b.log', /남은 줄이 없어요/], ['grep -c 0', 'grep -c WARN a.log', /`0`이 나왔어요/], ['grep 없음', 'grep WARN a.log', /출력도 없어요/],
    ['wc', 'wc a.log', /앞에서부터 줄 수, 단어 수, 바이트 수예요/], ['wc -l', 'wc -l a.log', /앞의 숫자가 줄 수예요/], ['wc -w', 'wc -w a.log', /앞의 숫자가 단어 수예요/], ['wc --lines', 'wc --lines a.log', /앞의 숫자가 줄 수예요/],
    ['cp 여러 개', 'cp a.log b.log box', /원본 2개는 그대로 있고, `\/home\/user\/box`/], ['mv 여러 개', 'mv *.log box', /2개가 이제 `\/home\/user\/box`/], ['rm 여러 개', 'rm a.log b.log', /`\/home\/user\/a.log`, `\/home\/user\/b.log`가 사라졌어요/],
    ['chmod 여러 개', 'chmod 600 a.log b.log', /`a.log` 등 2개의 권한/], ['chmod 그대로', 'chmod 664 a.log', /이미 같은 권한/],
  ]) check(`해설 ${name}`, want.test(told(line)) || told(line), true);

  const basic = (line, no = 2) => coach(Shell.run(Lesson.start(COURSES.basic, COURSES.basic.units[no], COURSES.basic.units[no].steps[0]), line)).title;
  check('해설 cd..', basic('cd..'), '띄어쓰기가 빠졌어요');
  check('해설 LS', basic('LS'), '리눅스 명령은 소문자로 써요');
  check('해설 dir', basic('dir'), 'Windows에서 쓰는 이름이에요');
  check('해설 sl', basic('sl'), '그런 이름의 명령이 없어요');
  check('해설 한글 자판', [basic('ㅣㄴ'), /`ls`/.test(coach(Shell.run(Lesson.start(COURSES.basic, COURSES.basic.units[0], COURSES.basic.units[0].steps[0]), 'ㅣㄴ')).text), /`mkdir`/.test(coach(Shell.run(Lesson.start(COURSES.basic, COURSES.basic.units[0], COURSES.basic.units[0].steps[0]), 'ㅡㅏ약')).text)].join(), '한글로 입력됐어요,true,true');
  check('해설 memo.tx', basic('cat memo.tx'), '비슷한 이름이 있어요');
  check('해설 rm 폴더', basic('rm notes', 0), '폴더라서 지우지 않았어요');
  check('해설 중간 폴더 없음', basic('mkdir a/b'), '중간에 있어야 할 폴더가 없어요');
  check('해설 권한', basic('cat /home/minsu/diary.txt', 6), '실행(x) 권한이 없어요');
  check('해설 지원하지 않는 명령', basic('vim memo.txt'), '이 실습에서 다루지 않는 기능이에요');

  /* 운영 과정: 다른 방법으로 틀렸을 때도 구분하는가 */
  const ops = COURSES.ops;
  const u1 = ops.units[0];
  const m1 = u1.steps[2];
  const wrong = Shell.run(Lesson.start(ops, u1, m1), 'echo "debug=true" >> /app/config/app.conf');
  const judged = Lesson.judge(m1, wrong.world, [wrong]);
  check('운영 서버를 잘못 고치면 두 목표 모두 실패', judged.goals.map((g) => g.ok).join(), 'false,false');
  check('운영 서버 경고', /prod01/.test(m1.react(Lesson.look(wrong.world, [wrong]), wrong)), true);
  const start = Lesson.start(ops, ops.units[2], ops.units[2].steps[0]);
  const text = (line) => Shell.run(start, line).out.map((o) => o.s).join('').replace(/\x1b\[[\d;]*m/g, '');
  const live = Shell.run(start, 'tail -f /app/logs/app.log | grep ERROR');
  check('tail -f | grep은 새 줄도 거른다', Shell.run(start, live.follow.then, { stdin: 'INFO a\nERROR b\n' }).out.map((o) => o.s).join('').replace(/\x1b\[[\d;]*m/g, ''), 'ERROR b\n');
  check('tail -f | wc는 출력 대신 제한 안내', Shell.run(start, 'tail -f /app/logs/app.log | wc -l').out.map((o) => o.fd).join(), 'sim');
  check('df -h', text('df -h'), 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda2        50G   14G   36G  28% /\n/dev/sdb1       100G   95G  5.4G  95% /app\n');
  check('du -sh', text('du -sh /app/*'), '4.0K\t/app/backup\n16K\t/app/config\n9.3G\t/app/data\n82G\t/app/logs\n');
}
