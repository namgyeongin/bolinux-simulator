'use strict';
/* 홈 화면, 실습 화면, 진행 기록
 * 주소  #/ 홈   #/basic/2/5 기초 두 번째 단원의 다섯 번째 단계   #/basic/free 자유 실습   #/basic/free/mac 환경(distro.js의 id)까지 정해서 여는 자유 실습 */

/* 진행 기록과 화면 설정은 이 브라우저에만(localStorage), 보던 자리는 이 탭에만(sessionStorage) 저장한다.
 * 저장소를 못 쓰면 이번 방문 동안만 기억한다. */
const recall = (box) => { try { return JSON.parse(window[box].getItem('linux-cli-lab')) || {}; } catch { return {}; } };
const keep = (box, data) => { try { window[box].setItem('linux-cli-lab', JSON.stringify(data)); } catch { /* 저장소를 쓸 수 없음 */ } };
const store = { done: {}, os: {}, motion: true, gui: true, guide: true, says: false, size: {}, last: '', ...recall('localStorage') };
store.size.linux ||= store.size.ubuntu; // 예전에 저장한 이름
if (typeof store.os !== 'object') store.os = {}; // 예전에는 모든 실습이 환경 하나를 함께 썼다
const save = () => keep('localStorage', store);

/* 서비스 이름: '보다 + 리눅스'. 이름을 바꿀 때는 index.html의 <title>도 함께 고친다. */
const BRAND = ['보리눅스', '눈으로 보는 리눅스 시뮬레이터'];
const GUI_LABEL = { linux: 'Windows 화면', mac: 'Finder 화면', vscode: '프로젝트 탐색기', moba: '원격 탐색기' };
const kindOf = (s) => (s.free ? '자유 실습' : s.demo ? '개념' : s.cmd ? '따라 하기' : s.solo ? '독립 실습' : '미션');
const DONE = ', 완료'; // 색으로만 알리지 않게 단계 번호의 이름에 붙인다
const linkOf = (id, u, s) => `#/${id}/${u + 1}/${s + 1}`;
/* 단계 번호: 7단원의 두 번째 단계는 7-2. 종합 미션처럼 번호가 없는 단원은 이름을 그대로 쓴다. */
const noOf = ({ no }, s) => (/^\d/.test(no) ? `${Number(no)}-${s + 1}` : no);
const snapOf = (w) => ({ fs: Shell.fs(w), cwd: Shell.cwd(w), host: Shell.sess(w).host, user: Shell.sess(w).user });
/* 실습 번호: COURSES에 담긴 순서 그대로 1, 2, 3 … */
const rankOf = (id) => Object.keys(COURSES).indexOf(id) + 1;
const pathOf = (w) => w.tabs[w.tab].stack.map((s) => s.host); // 거쳐 온 서버들

/* 단원 목록: 홈과 실습 화면의 메뉴가 함께 쓴다. 누르면 아직 마치지 않은 첫 단계로 간다. now는 지금 보고 있는 단원 */
const keysOf = (id, u) => COURSES[id].units[u].steps.map((_, s) => `${id}/${u + 1}/${s + 1}`);
const allOf = (id) => COURSES[id].units.flatMap((_, u) => keysOf(id, u));
const doneIn = (keys) => keys.filter((k) => store.done[k]).length;
const badgeOf = ({ no }) => (/^\d/.test(no) ? no : '★');
const unitList = (id, now) => `<ol class="units">${COURSES[id].units.map((x, u) => {
  const keys = keysOf(id, u);
  const n = doneIn(keys);
  const all = n === keys.length;
  return `<li><a href="${linkOf(id, u, all ? 0 : keys.findIndex((k) => !store.done[k]))}" class="${all ? 'done' : ''}" ${u === now ? 'aria-current="page" autofocus' : ''}><i>${all ? icon('check', 14) : badgeOf(x)}</i><span><b>${x.name}</b><em>${x.sum}</em></span><small style="--p:${(n / keys.length) * 100}%" title="실습 ${keys.length}개 중 ${n}개 완료">${n}/${keys.length}</small></a></li>`;
}).join('')}</ol>`;

/* 프롬프트: 우분투와 데비안은 전체 경로를, 레드햇 계열과 맥은 현재 폴더 이름만 보여준다. */
function promptOf(w) {
  const { user, host } = Shell.sess(w);
  const { mac, family } = osOf(Shell.host(w));
  const cwd = tilde(Shell.cwd(w), Shell.home(Shell.host(w), user));
  const end = user === 'root' ? '# ' : mac ? '% ' : '$ ';
  if (mac) return `${user}@${host} ${esc(/^\/[^/]+$/.test(cwd) ? cwd : nameOf(cwd))} ${end}`;
  if (family === 'rhel') return `[${user}@${host} ${esc(nameOf(cwd))}]${end}`;
  return `<b class="a1 a32">${user}@${host}</b>:<b class="a1 a34">${esc(cwd)}</b>${end}`;
}

/* 해설이나 그림을 만들다가 오류가 나도 터미널은 멈추지 않게 한다. */
const safely = (work) => { try { return work(); } catch (e) { console.error(e); return null; } };

/* 파일이나 접속 위치가 달라졌는가. 노드는 바뀔 때마다 새 객체가 되므로 참조만 비교하면 된다. */
const changed = (p, q) => JSON.stringify(p.tabs) !== JSON.stringify(q.tabs)
  || Object.keys(p.hosts).some((h) => p.hosts[h].fs.nodes.size !== q.hosts[h].fs.nodes.size || [...q.hosts[h].fs.nodes].some(([k, n]) => p.hosts[h].fs.nodes.get(k) !== n));

/* 접속해 둔 터미널의 첫머리: MobaXterm의 안내 상자, 맥에서는 접속할 때 입력한 명령 */
const sshBanner = ({ env, os, user }, { stack: [{ host }] }) => (env !== 'moba' || host === os.host ? ''
  : os.mac ? `<div class="blk"><span class="ps">${user}@${os.host} ~ % </span><span class="in" data-os="mac">ssh ${host}</span></div>`
  : `<div class="m-hello"><p>• MobaXterm •</p><p>SSH session to <b>${user}@${host}</b></p><ul><li>Direct SSH<i>✓</i></li><li>SSH-browser<i>✓</i></li><li>X11-forwarding<i>✗</i></li></ul></div>`);

function makeFrame({ env, os, root: top, tabs }, { root, world, onTab }) {
  if (env === 'vscode') return new CodeFrame({ root: root || top, base: Shell.fs(world), mac: os.mac });
  if (env === 'moba') return new MobaFrame({ tabs, onTab, mac: os.mac });
  return os.mac ? new MacFrame() : new LinuxFrame(os);
}
/* 터미널과 따로 떨어진 파일 창. VS Code와 MobaXterm은 창 안에 파일 목록이 있어서 필요 없다. */
const makeWin = ({ env }) => (env === 'linux' ? new WinExplorer() : env === 'mac' ? new Finder() : null);

/* ── 실습 환경 고르기 ──────────────────────────────────────
 * 홈과 실습 화면에서 똑같은 목록을 연다. 고른 환경은 과정마다 따로 기억하고(store.os[과정의 id]), 비어 있으면 그 과정에 어울리는 환경으로 연다. */
const courseNow = (id) => courseOn(id, store.os[id]);
const osButton = (id, { tint, name } = courseNow(id).os) => `<button class="os-now" popovertarget="oses-${id}" title="실습 환경 고르기" style="--c:${tint}"><i></i><b>${name}</b>${icon('down', 14)}</button>`;
function osMenu(root, id, note, busy) { // busy() → 바꾸면 사라질 작업이 있는가
  const { name: course, os } = COURSES[id];
  const btn = $(`[popovertarget=oses-${id}]`, root);
  const row = (badge, name, about) => `<span class="k-badge">${badge}</span><span><b>${name}</b><em>${about}</em></span>`;
  const pick = (to, label, full = '') => `<button data-os="${to}" ${full && `aria-label="${full}"`} aria-pressed="${(store.os[id] || '') === to}">${label}</button>`;
  const box = root.appendChild(el(`<div class="menu oses" id="oses-${id}" popover></div>`));
  box.addEventListener('beforetoggle', (e) => {
    btn.classList.toggle('open', e.newState === 'open');
    if (e.newState !== 'open') return;
    const r = btn.getBoundingClientRect();
    const below = innerHeight - r.bottom > 420 || r.top < innerHeight / 2; // 아래에 자리가 모자라면 단추 위로 연다
    box.style.cssText = `--x:${r.left}px;${below ? `--y:${r.bottom + 7}px` : `--y:${innerHeight - r.top + 7}px;top:auto;bottom:var(--y)`}`;
    box.innerHTML = `<p><b>실습 환경 고르기</b><span>${course}에만 적용돼요</span></p>${busy?.() ? '<p class="lose">바꾸면 지금까지 만든 파일과 옮긴 위치가 사라져요. 되돌리기로도 살릴 수 없어요.</p>' : ''}
      ${pick('', row(icon('check', 16), '추천 환경', `${DISTROS[os].best} ${DISTROS[os].name}로 열어요.`))}
      <ul>${OS_KINDS.map(({ kind, about, tint, versions }) => `<li style="--c:${tint}">${row(kind[0], kind, about)}<div>${versions.map((v) => pick(v.id, `${v.ver}${v.end ? '<small>지원 끝남</small>' : ''}`, DISTROS[v.id].name + (v.end ? ', 지원 끝남' : ''))).join('')}</div></li>`).join('')}</ul>
      <p class="fine">${note}</p>`;
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-os]');
    if (!b) return;
    box.hidePopover();
    if ((store.os[id] || '') === b.dataset.os) return;
    store.os[id] = b.dataset.os;
    save();
    route();
    $(`.front [popovertarget=oses-${id}]`)?.focus({ preventScroll: true }); // 홈에서는 보던 단추에 그대로 머문다. 실습 화면은 터미널로 간다
  });
}

/* ── 실습 화면 ───────────────────────────────────────────── */

class Lab {
  constructor(id, u, s) {
    const course = courseNow(id);
    const unit = u < 0 ? { name: '자유 실습', steps: [{ title: '마음껏 실험해 보세요', free: true }], ...course.free } : course.units[u];
    Object.assign(this, { id, u, s, course, unit, step: unit.steps[s], key: `${id}/${u + 1}/${s + 1}` });

    this.el = el(`<div class="lab ${course.env}">
      <header class="bar">
        <a class="home" href="#/" aria-label="${BRAND[0]} 홈으로">${art('penguin', 26, 28)}<b>${BRAND[0]}</b></a>
        <button class="where" popovertarget="menu" title="다른 단원 고르기"><i>${u < 0 ? icon('screen') : badgeOf(unit)}</i><span><small>${rankOf(id)}. ${course.name}</small><b>${unit.name}</b></span>${icon('down', 14)}</button>
        <div class="menu" id="menu" popover></div>
        ${osButton(id)}
        <nav class="steps" aria-label="단계">${u < 0 ? '' : `<b>${s + 1} / ${unit.steps.length}단계</b>` + unit.steps.map((x, i) => `<a href="${linkOf(id, u, i)}" class="${store.done[`${id}/${u + 1}/${i + 1}`] ? 'done' : ''} ${i === s ? 'now' : ''}" title="${kindOf(x)} · ${esc(x.title)}" aria-label="${i + 1}단계 ${esc(x.title)}${store.done[`${id}/${u + 1}/${i + 1}`] ? DONE : ''}" ${i === s ? 'aria-current="step"' : ''}>${i + 1}</a>`).join('')}</nav>
        <div class="sim" role="group" aria-label="연습용 되돌리기"><button data-do="undo">${icon('undo')}되돌리기</button><button data-do="reset" title="이 단계를 시작했을 때의 파일과 위치로 돌아가요. 실제 터미널에는 없는 연습용 기능이에요.">${icon('reset')}처음 상태로</button></div>
        <div class="views" role="group" aria-label="보조 화면"><button class="big" data-do="big" title="보조 화면을 잠깐 접고 터미널을 넓게 봐요. 한 번 더 누르면 돌아와요.">${icon('max')}터미널 크게</button><button data-view="motion" role="switch">${icon('motion')}모션그래픽<i></i></button><button data-view="gui" role="switch">${icon(['linux', 'mac'].includes(course.env) ? 'pc' : 'panel')}${GUI_LABEL[course.env]}<i></i></button></div>
      </header>
      <aside class="guide" aria-label="해설과 미션"></aside>
      <div class="desk"><section class="coach" aria-label="방금 실행한 명령의 해설" aria-live="polite"></section></div>
      <button class="unfold" data-view="guide" title="해설 펼치기">${icon('right')}<span>해설</span></button>
    </div>`);
    this.guide = $('.guide', this.el);
    this.desk = $('.desk', this.el); // 터미널 창과 그 아래의 해설
    this.motion = new Motion({ show: (which) => this.show(which), all: store.says });
    this.win = makeWin(course);
    this.el.append(...[this.motion.el, this.win?.el, cutEl('g', '해설과 터미널'), cutEl('o', '터미널과 보조 화면'), this.win && cutEl('t', '터미널과 탐색기', true)].filter(Boolean));
    this.size = store.size[course.env] ||= {};
    this.resize(this.size);
    const moved = (vars) => { this.resize(vars); cancelAnimationFrame(this.redraw); this.redraw = requestAnimationFrame(() => this.refit()); };
    dividers(this.el, {
      moved,
      find: (key) => this.cut(key),
      reset: (key) => moved({ [key]: '', ...{ o: { m: '' }, t: { b: '' } }[key] }),
      done: (mouse) => { save(); if (mouse) this.term.focus(); },
    });
    this.el.addEventListener('click', (e) => this.onClick(e));
    this.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-p]')) { e.preventDefault(); this.ask(e, true); } }); // 같은 Enter가 말풍선의 첫 단추까지 누르지 않게
    this.menu();
    osMenu(this.el, id, u < 0 ? '바꾸면 자유 실습을 처음부터 다시 시작해요.' : '바꾸면 이 단계를 처음부터 다시 시작해요. 완료 표시는 남아요.', () => this.past.length > 0);
  }

  /* 단원 메뉴. 바깥을 누르거나 Esc를 치면 닫히는 일은 브라우저(popover)가 맡는다. */
  menu() {
    const { id, u, course } = this;
    const box = $('.menu', this.el);
    box.addEventListener('beforetoggle', (e) => {
      if (e.newState !== 'open') return;
      const keys = allOf(id);
      const r = $('.where', this.el).getBoundingClientRect();
      box.style.cssText = `--x:${r.left}px;--y:${r.bottom + 7}px`;
      box.innerHTML = `<p><b>${rankOf(id)}. ${course.name}</b><span>실습 ${keys.length}개 중 ${doneIn(keys)}개 완료</span></p>${unitList(id, u)}<footer><a href="#/${id}/free" ${u < 0 ? 'aria-current="page" autofocus' : ''}>${icon('screen', 15)}자유 실습</a><a href="#/">${icon('home', 15)}다른 실습 고르기</a></footer>`;
    });
    box.addEventListener('click', (e) => { if (e.target.closest('a')) box.hidePopover(); });
    box.addEventListener('keydown', (e) => {
      const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!by) return;
      e.preventDefault();
      const links = $$('a', box);
      links.at((links.indexOf(document.activeElement) + by) % links.length).focus();
    });
  }

  /* 시작 상태를 새로 만든다. 단계에 들어올 때와 '처음 상태로'를 누를 때 부른다. */
  begin() {
    const { course, unit, step } = this;
    this.terms?.forEach((t) => t.destroy());
    this.frame?.el.remove();
    this.world = Lesson.start(course, unit, step);
    Object.assign(this, { log: [], past: [], passed: false });
    this.frame = makeFrame(course, { root: step.root || unit.root, world: this.world, onTab: (i) => this.openTab(i) });
    this.terms = this.world.tabs.map((tab, i) => new Terminal({
      world: () => ({ ...this.world, tab: i }),
      prompt: () => promptOf({ ...this.world, tab: i }),
      run: (line, io) => this.run(line, io),
      live: (path) => Shell.host(this.world).live?.[path],
      cancel: () => this.say(null),
    }, sshBanner(course, tab)));
    this.frame.attach(this.terms);
    $('.c-side, .m-side', this.frame.el)?.after(cutEl('s', '파일 목록과 터미널'));
    $('.c-edit', this.frame.el)?.after(cutEl('e', '편집기와 터미널', true));
    this.desk.prepend(this.frame.el);
    this.drawGuide();
    this.say(null);
    this.layout();
    this.rest();
    this.term.focus();
  }
  get term() { return this.terms[this.world.tab]; }

  /* ── 명령 실행 ── */
  run(line, io) {
    const res = Object.assign(Shell.run(this.world, line, io), { demo: io.demo }); // 시연 보기로 실행한 것인가
    this.say(safely(() => coach(res)));
    if (res.need) return res;
    const before = this.world;
    this.world = res.world;
    this.log.push(res);
    if (changed(before, res.world)) this.past.push({ world: before, count: this.log.length - 1, line });
    if (res.closed) res.out.push({ fd: 'sim', s: '실습을 이어 갈 수 있게 다시 시작했어요.' });
    this.drawKnown();
    this.drawFree();
    safely(() => this.play(res));
    this.check();
    this.buttons();
    return res;
  }

  /* 모션그래픽과 탐색기에 결과를 넘긴다. */
  play(res) {
    const { pipes } = res;
    if (!pipes.length) return;
    const traces = pipes.flat();
    const acts = traces.flatMap((t) => [...t.acts, ...(t.sink && !t.sink.hole ? [{ k: 'sink', path: t.sink.path, how: t.sink.how }] : [])]);
    this.shot = { a: pipes[0].a, b: pipes.at(-1).b, acts, name: traces.at(-1).name };
    this.layout();
    const scenes = scenesOf(res, {
      target: this.step.target, title: this.said ? this.said.title : '', was: this.net(res.was).path, ...this.net(res.world),
    });
    if (scenes.length) this.motion.load({ line: res.line, os: osOf(Shell.host(res.was)), scenes });
    else this.show('b');
  }
  /* 서버 그림에 필요한 것: pc 내 컴퓨터의 이름, hosts 서버들, path 지금까지 접속한 서버. 기초 실습의 리눅스는 한 대뿐이라 내 컴퓨터를 그리지 않는다. */
  net(world) {
    const hosts = this.course.tabs || Object.keys(world.hosts);
    const mine = hosts.find((h) => osOf(world.hosts[h]).mac); // 맥에서는 내 컴퓨터도 실습에 들어 있다
    const servers = (list) => list.filter((h) => h !== mine);
    return { hosts: servers(hosts), path: servers(pathOf(world)), pc: mine || (this.course.env === 'linux' ? '' : '내 PC') };
  }
  /* 명령을 실행하지 않을 때의 모습: 지금 어디에 있는지 보여준다. */
  rest(say = this.u > 0 ? '' : '명령을 입력하면 여기서 움직임으로 보여줘요. 폴더나 파일을 **누르면** 쓸 수 있는 명령을 알려 줘요.') {
    const now = snapOf(this.world);
    this.shot = { a: now, b: now, acts: [], name: '' };
    this.motion.load({ scenes: [(m, box) => treeScene(m, box, { a: now, b: now, target: this.step.target, title: `지금은 ${ticks(now.cwd)}에 있어요. ${say}` })] }, true);
    this.buttons();
  }
  show(which) {
    if (this.shown === this.shot && this.side === which) return; // 이미 그 모습이면 깜빡이지 않게 그대로 둔다
    Object.assign(this, { shown: this.shot, side: which });
    const { a, b, acts, name } = this.shot;
    const view = which === 'a' ? { a, b: a, acts: [], name: '' } : { a, b, acts, name };
    this.win?.update(view);
    this.frame.update({ ...(this.win ? this.shot : view), world: this.world });
  }

  openTab(i) {
    this.world = { ...this.world, tab: i };
    const now = snapOf(this.world);
    this.shot = { a: now, b: now, acts: [], name: '' };
    this.motion.load({ scenes: [(m, box) => hostScene(m, box, this.net(this.world))] }, true);
    this.drawKnown();
    this.drawFree();
    if (!this.step.free && !this.step.solo && !this.passed) this.drawGoals(Lesson.judge(this.step, this.world, this.log)); // 할 일의 체크도 지금 보고 있는 서버에 맞춘다
    this.term.refit();
    this.term.focus();
  }

  /* 잘못 눌렀을 때를 위해, 돌아가기 전의 모습을 되돌리기로 한 번에 되살릴 수 있게 남겨 둔다. */
  reset() {
    const { world, log, past } = this;
    const hists = this.terms.map((t) => t.hist);
    this.el.classList.remove('passed');
    this.begin();
    if (!log.length) return;
    this.past = [{ world, log, past, hists }];
    this.term.note('처음 상태로 돌아왔어요. 하던 것을 되살리려면 **되돌리기**를 누르세요.');
    this.buttons();
  }

  undo() {
    const last = this.past.pop();
    if (!last) return;
    this.world = last.world;
    if (last.log) { // 처음 상태로를 누르기 전으로
      Object.assign(this, { log: last.log, past: last.past });
      this.terms.forEach((t, i) => { t.hist = last.hists[i]; });
    } else this.log.length = last.count;
    this.term.closePager();
    this.term.note(`${last.log ? '**처음 상태로**를 누르기' : `${ticks(last.line)} 실행`} 전으로 되돌렸어요. 실제 터미널에는 없는 기능이에요.`);
    this.term.ready();
    this.say(null);
    this.rest(last.log ? '하던 작업을 되살렸어요.' : '마지막 명령을 실행하기 전 상태로 돌아왔어요.');
    this.drawKnown();
    this.drawFree();
    this.unpass();
    this.term.focus();
  }
  /* 되돌린 뒤에는 이번에 해낸 것을 지금 상태로 다시 확인한다. 독립 실습은 [정답 확인]을 다시 누르게 한다. 진행 기록(위쪽의 초록 번호)은 그대로 남는다. */
  unpass() {
    const { step } = this;
    this.passed = false;
    this.el.classList.remove('passed');
    if (step.free) return;
    $('.won', this.guide).hidden = true;
    if (!step.solo) return this.check();
    this.drawGoals(Lesson.judge(step, this.world, this.log), false);
    $('[data-do=check]', this.guide).textContent = '정답 확인';
  }

  /* ── 채점 ──
   * 명령을 실행할 때마다 저절로 확인한다. 독립 실습만 [정답 확인]을 누를 때(pressed) 확인한다. */
  check(pressed) {
    const { step } = this;
    if (step.free || this.passed || (step.solo && !pressed)) return;
    const result = Lesson.judge(step, this.world, this.log);
    this.drawGoals(result);
    const react = this.log.length && step.react?.(Lesson.look(this.world, this.log), this.log.at(-1));
    if (react) $('.coach div', this.desk).insertAdjacentHTML('beforeend', `<p class="more">${rich(react)}</p>`);
    // 방금 바뀐 줄과 그다음 할 일이 보이게 한다. 첫 명령을 입력했다면 바뀐 것이 없어도 할 일을 보여준다.
    // 휴대폰처럼 안내가 따로 스크롤되지 않는 화면에서는 터미널을 보던 자리가 튀지 않게 그대로 둔다.
    const area = $('.g-scroll', this.guide);
    const li = $$('.todo .new', area).at(-1) || (this.log.length === 1 && $('.todo li', area));
    if (pressed) $('.todo', area).scrollIntoView({ behavior: 'smooth' });
    else if (li && !step.cmd && area.scrollHeight > area.clientHeight) (li.nextElementSibling || li).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (result.ok) this.pass();
    else if (pressed) $('[data-do=check]', this.guide).textContent = '다시 확인';
  }
  pass() {
    this.passed = true;
    store.done = { ...recall('localStorage').done, ...store.done, [this.key]: 1 }; // 다른 탭에서 마친 단계도 잃지 않는다
    save();
    const now = $('.steps .now:not(.done)', this.el);
    now?.classList.add('done');
    now?.setAttribute('aria-label', now.getAttribute('aria-label') + DONE);
    this.el.classList.add('passed');
    this.drawDone();
  }

  /* ── 화면 그리기 ── */
  /* 켜고 끈 화면은 어느 실습에서나 똑같이 이어진다. 처음에는 모두 켜져 있다. */
  layout() {
    const { motion, gui, guide } = this.big ? { guide: store.guide } : store; // big 터미널 크게: 설정은 그대로 두고 보조 화면만 잠깐 접는다
    const far = this.course.env === 'mac' && !Shell.fs(this.world).mac; // Finder로는 ssh로 접속한 서버 안을 볼 수 없다
    Object.assign(this.el.dataset, { motion: motion ? 'on' : 'off', gui: gui ? 'on' : 'off', guide: guide ? 'on' : 'off', fit: far ? 'no' : 'yes' });
    for (const b of $$('.views [data-view]', this.el)) b.setAttribute('aria-checked', b.dataset.view === 'motion' ? !!motion : !!gui);
    const big = $('.big', this.el);
    big.setAttribute('aria-pressed', !!this.big);
    big.disabled = !this.big && !motion && !gui; // 이미 터미널만 있다
    this.terms.forEach((t) => t.refit());
  }
  toggle(name) {
    store[name] = (this.big && name !== 'guide') || !store[name];
    if (name !== 'guide') this.big = false;
    save();
    this.layout();
    this.refit();
    this.term.focus();
  }
  refit() { this.motion.refit(); this.terms.forEach((t) => t.refit()); }

  /* 구분선마다 양옆의 두 화면과 가장 작은 크기, 바뀐 크기를 적을 CSS 변수. 변수의 뜻은 css/app.css에 있다. */
  cut(key) {
    const { desk } = this;
    const os = this.frame.el;
    const side = [this.motion.el, this.win?.el].find((x) => x?.offsetWidth); // 터미널 오른쪽에 보이는 화면
    const share = (n, all) => `${(n / all) * 100}%`;
    const inOs = (a, b, min, put) => ({ pair: [$(a, os), $(b, os)], min, put });
    return {
      g: () => ({ pair: [this.guide, desk], min: [240, 300], put: (a, b) => ({ g: share(a, this.el.clientWidth - 28), ...(side && { o: `${b}fr`, m: `${side.offsetWidth}fr` }) }) }),
      o: () => ({ pair: [desk, side], min: [300, 280], put: (a, b) => ({ o: `${a}fr`, m: `${b}fr` }) }),
      t: () => ({ pair: [desk, this.win.el], min: [250, 150], put: (a, b) => ({ t: `${a}fr`, b: `${b}fr` }) }),
      s: () => inOs('.c-side, .m-side', '.c-main, .m-main', [110, 260], (a) => ({ s: share(a, $('.c-body, .m-body', os).clientWidth) })),
      e: () => inOs('.c-edit', '.c-panel', [70, 120], (a) => ({ e: share(a, $('.c-main', os).clientHeight) })),
    }[key]();
  }
  /* 크기 변수를 바꾼다. 빈 값은 처음 크기로 돌아가라는 뜻이다. */
  resize(vars) {
    for (const [k, v] of Object.entries(vars)) {
      this.el.style.setProperty('--' + k, v);
      v ? this.size[k] = v : delete this.size[k];
    }
  }
  buttons() {
    const b = $('[data-do=undo]', this.el);
    const last = this.past.at(-1);
    b.disabled = !last;
    b.title = last ? `‘${last.log ? '처음 상태로’를 누르기' : `${last.line}’ 실행`} 전으로 돌아가요. 실제 터미널에는 없는 연습용 기능이에요.` : '아직 되돌릴 변경이 없어요';
  }

  onClick(e) {
    const b = e.target.closest('[data-do], [data-view]');
    if (!b) return this.ask(e);
    if (b.dataset.view) return this.toggle(b.dataset.view);
    ({
      undo: () => this.undo(),
      reset: () => this.reset(),
      demo: () => { this.term.focus(); this.term.demo(this.step.demo); },
      fill: () => this.term.fill(b.textContent + (b.closest('.cmds') ? ' ' : '')), // 옵션 뒤에는 대상을 이어서 적는다
      says: () => { store.says = !store.says; save(); this.motion.spread(store.says); this.term.focus(); },
      check: () => this.check(true),
      big: () => { this.big = !this.big; this.layout(); this.refit(); this.term.focus(); },
      read: () => { const open = $('.g-scroll', this.guide).classList.toggle('open'); b.setAttribute('aria-expanded', open); $('span', b).textContent = $('span', b).textContent.replace(/\S+$/, open ? '접기' : '펼치기'); },
      hint: () => { this.hints++; this.drawHints(); },
      term: () => { this.desk.scrollIntoView(); this.term.focus(); },
      answer: () => { b.nextElementSibling.hidden = false; b.remove(); },
    })[b.dataset.do]();
  }

  /* 폴더나 파일을 누르면 쓸 수 있는 명령을 알려 준다. 모션그래픽에서는 한 번, 탐색기에서는 실제 창에서 열 때처럼 두 번 누른다. 키보드로는 Tab으로 옮겨 가서 Enter를 누른다(byKey). */
  ask(e, byKey) {
    const it = e.target.closest('[data-p]');
    const inMotion = it?.closest('.mo-stage');
    if (!it || (inMotion ? getComputedStyle(it).opacity === '0' : !byKey && e.detail !== 2 && e.pointerType !== 'touch')) return;
    const { clientX: x, clientY: y } = e;
    showWays(this.world, it.dataset.p, inMotion || byKey ? it.getBoundingClientRect() : { left: x, right: x, top: y - 6, bottom: y + 6 }, (line, pick) => this.term.fill(line, pick));
    if (byKey) $('button', bubble)?.focus();
  }

  /* 방금 실행한 명령의 해설. 명령을 치는 사람의 눈이 머무는 터미널 바로 아래에 두고, 매번 새로 그려서 바뀐 것이 눈에 띄게 한다. */
  say(c) {
    this.said = c;
    const box = $('.coach', this.desk);
    box.className = `coach ${c ? c.tone : ''}`;
    box.innerHTML = `${c ? '<i></i>' : ''}${art('penguin', 38, 41)}<div>${c ? `<h2>${icon({ ok: 'check', info: 'bulb', bad: 'search' }[c.tone], 16)}<span>${rich(c.title)}</span></h2><p>${rich(c.text)}</p>`
      : this.u > 0 ? '<p>명령을 입력하면 여기에 해설이 나와요.</p>'
      : '<p>명령을 입력하면 무슨 일이 일어났는지 여기서 알려 드려요. 터미널의 글자가 궁금할 때는 <b>마우스로 긁어 보세요.</b> 무슨 뜻인지 알려 드려요.</p>'}</div>`;
  }

  drawGuide() {
    const { step, unit, u, s, id, course } = this;
    this.os = osOf(Shell.host(this.world)); // 명령을 입력할 곳의 환경. 맥에서 하는 운영 실습도 명령은 리눅스 서버에 입력한다
    const say = (title, text, extra = '') => (text ? `<h2>${title}</h2><p>${rich(text)}</p>${extra}` : '');
    const parts = (at) => (step.parts && (step.partsIn || 'read') === at ? `<div class="parts">${step.parts.map(([a, b]) => `<span><code>${esc(a)}</code><em>${rich(b)}</em></span>`).join('')}</div>` : '');
    const todo = (line) => `<section class="todo"><div class="goals"></div>${line ? `<div class="g-cmd">${tokensHtml(line, this.os)}</div>` : ''}</section>`;
    const read = (html) => (html ? `<div class="read">${html}</div>` : ''); // 휴대폰에서는 접어 두어 터미널이 바로 보이게 한다
    const body = step.free ? `<div class="free">${this.freeHtml()}</div>`
      : step.demo ? `<p>${rich(step.body[0])}</p>${todo(step.demo)}${read(step.body.slice(1).map((p) => `<p>${rich(p)}</p>`).join(''))}`
      : step.cmd ? `${read(say('왜 필요한가요?', step.why, parts('why')))}${say('무엇을 입력하나요?', step.what, todo(step.cmd) + parts('what'))}${read(say('결과를 어떻게 읽나요?', step.read, parts('read')) + say('어디에 쓰나요?', step.use))}`
      : `<p>${rich(step.story)}</p>${step.tree ? `<pre class="tree">${esc(step.tree)}</pre>` : ''}${todo()}<ol class="hints"></ol>`;
    const acts = step.free || step.cmd ? '' : step.demo ? `<div class="acts"><button class="main" data-do="demo">${icon('play', 14)}시연 보기</button></div>` : `<div class="acts">${step.solo ? '<button class="main" data-do="check">정답 확인</button>' : ''}<button data-do="hint">${icon('bulb', 15)}<span></span></button></div>`;
    const go = (to, cls, label) => `<a class="${cls}" href="${to.href}" title="${esc(to.title)}"><small>${label}</small><span>${esc(to.title)}</span></a>`;
    const prev = this.near(-1);
    const next = this.near(1);
    this.guide.className = `guide ${step.demo ? 'c' : step.cmd ? 'g' : step.free ? '' : 'm'}`;
    this.guide.innerHTML = `<div class="g-scroll">
        <p class="g-kind">${u < 0 ? '' : `<b>${noOf(unit, s)}</b>`}${kindOf(step)}<button class="fold" data-view="guide" title="해설 접기">접기${icon('back', 13)}</button><button class="to-term" data-do="term">터미널로${icon('down', 13)}</button></p>
        <h1>${rich(step.title)}</h1>
        ${body.includes('class="read"') ? `<button class="unread" data-do="read" aria-expanded="false"><span>${step.free ? '명령어와 사용법' : '설명'} 펼치기</span>${icon('down', 14)}</button>` : ''}
        ${course.env === 'moba' ? '<div class="known"><h2>지금 나는?<small>브라우저 안의 연습용 서버예요</small></h2><div></div></div>' : ''}
        ${body}<div class="won" hidden></div>
      </div>${acts}
      ${u < 0 ? '' : `<nav class="g-nav" aria-label="앞뒤 단계">${prev ? go(prev, 'prev', `${icon('back', 13)}이전 ${prev.no}`) : ''}${go(next || { href: '#/', title: '다른 실습 고르기' }, 'next', `${next ? `다음 ${next.no}` : '홈으로'}${icon('forward', 13)}`)}</nav>`}`;
    this.hints = 0;
    this.drawKnown();
    if (!step.free) this.drawGoals(Lesson.judge(step, this.world, []), !step.solo);
    if (step.hints) this.drawHints();
  }
  /* 바로 앞(-1)이나 뒤(1)의 단계. 단원의 끝에서는 옆 단원으로 이어진다. */
  near(d) {
    const { units } = this.course;
    let [u, s] = [this.u, this.s + d];
    if (u >= 0 && !units[u].steps[s]) { u += d; s = d > 0 ? 0 : units[u]?.steps.length - 1; }
    const step = units[u]?.steps[s];
    return step && { href: linkOf(this.id, u, s), no: noOf(units[u], s), title: step.title };
  }

  /* 할 일(결과)과 지켜야 할 조건(푸는 방법)을 따로 보여주고, 지금 상태를 글로 알려준다.
   * 할 일은 끝내면 번호가 체크로 바뀌고, 조건은 어겼을 때만 빨갛게 바뀐다. open이 false면 아직 채점하지 않은 독립 실습이다. */
  drawGoals({ goals, rules, ok }, open = true) {
    const { story, solo } = this.step;
    const done = open ? goals.filter((g) => g.ok).length : 0;
    const left = goals.length - done;
    const how = !story ? '' : ok ? '모두 해냈어요!'
      : !open ? '먼저 힌트 없이 스스로 풀어 보세요. 다 했다고 생각되면 **정답 확인**을 누르세요.'
      : rules.some((r) => r.now) ? '지키지 못한 조건이 있어요. 빨간 글씨를 확인해 보세요.'
      : solo ? `아직 ${left}개가 남았어요. 마저 해낸 다음 **다시 확인**을 누르세요.`
      : done ? `좋아요. 이제 ${left}개 남았어요.` : '터미널에 명령을 입력해 보세요. 해낸 일은 저절로 체크돼요.';
    const row = (cls, mark, t, note = '') => `<li class="${cls}"><i>${mark}</i><div>${rich(t)}${note && `<small>${note}</small>`}</div></li>`;
    const tick = icon('check', 14);
    const box = $('.goals', this.guide);
    const was = $$('li', box).map((x) => x.textContent);
    box.innerHTML = `
      <header><h2>할 일</h2><em>${goals.length > 1 ? `${goals.length}개 중 ${done}개 완료` : done ? '완료' : ''}</em></header>${how && `<p>${rich(how)}</p>`}
      <ol>${goals.map((g, i) => (open && g.ok ? row('ok', tick, g.t, '완료했어요') : row(open && solo ? 'bad' : '', i + 1, g.t, !open || !(story || g.now) ? '' : g.now ? `<em>${solo ? '확인 결과' : '지금'}</em>${rich(g.now)}` : '아직 안 했어요'))).join('')}</ol>
      ${rules.length ? `<h2>지켜야 할 조건</h2><ul>${rules.map((r) => (open && r.now ? row('bad', '!', r.t, rich(r.now)) : r.ok && (ok || (open && solo)) ? row('ok', tick, r.t, '지켰어요') : row('', '', r.t))).join('')}</ul>` : ''}`;
    $$('li', box).forEach((x, i) => { if (was.length && x.textContent !== was[i]) x.classList.add('new'); }); // 방금 바뀐 줄만 움직인다
  }
  drawHints() {
    const { hints, answer } = this.step;
    $('.hints', this.guide).innerHTML = hints.slice(0, this.hints).map((h) => `<li>${rich(h)}</li>`).join('') + (this.hints > hints.length ? `<li class="sol"><b>풀이 예시</b>${answer.map((a) => `<code>${esc(a)}</code>`).join('')}</li>` : '');
    const b = $('[data-do=hint]', this.guide);
    b.hidden = this.hints > hints.length;
    $('span', b).textContent = this.hints < hints.length ? `힌트 보기 ${this.hints + 1}/${hints.length}` : '풀이 보기';
    $('.hints li:last-child', this.guide)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  drawDone() {
    const { step } = this;
    const box = $('.won', this.guide);
    if (!step.goals) return; // 개념과 따라 하기는 해설 카드와 [다음] 버튼이면 충분하다
    const again = (step.compare || []).map(([t, body, note]) => `<div><b>${esc(t)}</b><pre>${esc(body)}</pre><em>${esc(note)}</em></div>`).join('');
    box.innerHTML = `<h2>${icon('check', 15)}${step.final ? '과정을 모두 마쳤어요' : '해결했어요'}</h2>${step.after ? `<p>${rich(step.after)}</p>` : ''}${again ? `<div class="versus">${again}</div>` : ''}${step.answer ? `<button data-do="answer">풀이 예시 보기</button><div class="sol" hidden>${step.answer.map((a) => `<code>${esc(a)}</code>`).join('')}</div>` : ''}`;
    box.hidden = false;
    requestAnimationFrame(() => box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }
  drawKnown() {
    const box = $('.known div', this.guide);
    if (!box) return;
    const { host, user, cwd } = Lesson.known(this.world, this.log);
    [['어느 서버에', host], ['누구 계정으로', user], ['어느 폴더에서', cwd]].forEach(([label, value], i) => {
      const old = box.children[i];
      if (old && old.value === value) return; // 바뀐 칸만 다시 그려서 명령마다 깜빡이지 않게 한다
      const cell = el(`<span class="${value ? 'yes' : ''} ${!i && value ? serverOf(value) : ''}"><em>${label}</em><b>${value ? esc(value).replaceAll('/', '<wbr>/') : '?'}</b></span>`);
      cell.value = value;
      old ? old.replaceWith(cell) : box.append(cell);
    });
  }
  /* 환경마다 결과가 달라지는 명령. 지금 환경의 결과를 강조한다. */
  varyHtml() {
    const { vary } = this.unit;
    if (!vary) return '';
    const { mac, kind, family } = this.os;
    const here = { 리눅스: !mac, 맥: mac, 우분투: kind === 'Ubuntu', 데비안: kind === 'Debian', '레드햇 계열': family === 'rhel' };
    return `<div class="read"><p><b>실무에서는 내 환경부터 확인하세요.</b> 같은 명령도 운영체제와 셸(명령을 읽고 실행해 주는 프로그램)에 따라 옵션과 결과가 조금씩 달라요. 처음 쓰는 터미널이라면 <code>uname</code>을 입력해 보세요. <code>Linux</code>면 리눅스, <code>Darwin</code>이면 맥이에요. 리눅스의 종류와 버전은 <code>cat /etc/os-release</code>로 알 수 있어요.</p>
      ${vary.map(([title, list, tip]) => `<details class="vary"><summary>${title}${icon('down', 14)}</summary>
        <p>명령을 누르면 터미널에 적어 드려요. Enter를 누르고, 위쪽의 <b>${this.course.os.name}</b> 단추로 환경을 바꿔서 한 번 더 해 보세요.</p>
        <ul>${list.map(([line, said]) => `<li><button data-do="fill"><code>${esc(line)}</code></button>${said.map(([who, text]) => `<p class="${here[who] ? 'on' : ''}"><i>${who}</i><span>${rich(text)}</span></p>`).join('')}</li>`).join('')}</ul>
        <p>${rich(tip)}</p></details>`).join('')}</div>`;
  }
  /* 자유 실습의 안내판은 지금 명령을 입력하는 컴퓨터에 맞춘다. ssh로 접속하거나 탭을 옮겨서 환경이 달라지면 다시 그린다. */
  drawFree() {
    const os = osOf(Shell.host(this.world));
    if (!this.step.free || os === this.os) return;
    this.os = os;
    $('.free', this.guide).innerHTML = this.freeHtml();
  }
  /* 명령 한 줄. 누르면 붙일 수 있는 옵션이 펼쳐진다. 실행되지 않는 옵션은 뜻만 보여준다. */
  commandHtml(name) {
    const { user } = Shell.sess(this.world);
    const mate = Object.keys(Shell.host(this.world).users).find((x) => !['root', user].includes(x));
    const all = optionsOf(name, this.os).map((x) => (x.val ? { ...x, val: x.val.replace(/\buser\b/, user).replace(/\bminsu\b/, mate) } : x)); // 이 컴퓨터에 있는 계정으로 예를 든다
    const head = `<code>${name}</code><span>${CMDS[name].ko}</span>`;
    if (!all.length) return `<p>${head}</p>`;
    const list = (runs) => `<ul>${all.filter((x) => x.runs === runs).map((x) => {
      const code = `<code>${esc(optionLine(name, x))}</code>`;
      return `<li>${runs ? `<button data-do="fill">${code}</button>` : code}<span>${esc(x.note)}${x.key && x.long[0] ? `<small>--${x.long[0]}</small>` : ''}</span></li>`;
    }).join('')}</ul>`;
    const off = all.filter((x) => !x.runs).length;
    return `<details><summary>${head}<small>옵션 ${all.length - off || all.length}개</small>${icon('down', 14)}</summary>${off < all.length ? list(true) : ''}${off ? `<details class="off" ${off === all.length ? 'open' : ''}><summary><span>뜻만 알아 두는 옵션 ${off}개</span>${icon('down', 13)}</summary><p>이 실습에서는 실행되지 않아요.</p>${list(false)}</details>` : ''}</details>`;
  }
  freeHtml() {
    const { hosts } = this.world;
    const here = Object.keys(hosts).length > 1 ? `<p class="here">지금 명령은 <b>${Shell.sess(this.world).host}</b>에서 실행돼요. 환경은 <b>${this.os.name}</b>예요.</p>` : '';
    return `<p>정답도 목표도 없는 연습장이에요. 무엇을 지우거나 망가뜨려도 <b>처음 상태로</b>를 누르면 원래대로 돌아와요.</p>${here}${this.varyHtml()}<div class="read"><p>글자의 뜻이 궁금하면 터미널에서 <b>마우스로 긁어 보고</b>, 쓸 명령이 궁금하면 그림 속 폴더나 파일을 <b>눌러 보세요.</b></p><p>아래 명령을 누르면 붙일 수 있는 <b>옵션</b>이 나와요. 옵션을 누르면 터미널에 적어 드려요.</p>${Object.entries(groupsOn(this.world)).map(([t, l]) => `<h2>${t}</h2><div class="cmds">${l.map((n) => this.commandHtml(n)).join('')}</div>`).join('')}<p class="fine">터미널에서도 명령 뒤에 <code>--help</code>를 붙이면 옵션을 볼 수 있어요. 키보드로 터미널 밖으로 나가려면 Esc를 누른 다음 Tab을 누르세요.</p></div>`;
  }

  destroy() { this.motion.stop(); this.terms.forEach((t) => t.destroy()); }
}

/* ── 홈 ──────────────────────────────────────────────────── */

/* 실제 화면 부품으로 만든 과정 미리 보기. 정해 둔 크기로 그린 다음 카드에 맞게 줄인다. */
function preview(id, lines, into) {
  const course = courseNow(id);
  let world = Lesson.start(course, course.free, {});
  const frame = makeFrame(course, { world, onTab() {} });
  const terms = world.tabs.map((tab, i) => new Terminal({ world: () => world, prompt: () => promptOf({ ...world, tab: i }), run: (line, io) => { const r = Shell.run(world, line, { ...io, cols: 80 }); world = r.world; return r; } }, sshBanner(course, tab)));
  frame.attach(terms);
  const box = el('<div class="shot" aria-hidden="true" inert><div></div></div>');
  $('div', box).append(frame.el);
  for (const line of lines) terms[0].submit(line);
  const now = snapOf(world);
  frame.update({ a: now, b: now, acts: [], name: '', world });
  const win = makeWin(course);
  if (win) { win.update({ a: now, b: now, acts: [], name: '' }); $('div', box).append(win.el); }
  into.append(box);
  const fit = () => box.style.setProperty('--k', box.clientWidth / 920);
  fit(); // 보던 자리로 바로 돌아갈 수 있게 카드의 높이부터 정한다
  new ResizeObserver(fit).observe(box);
}

class Home {
  constructor() {
    const ids = Object.keys(COURSES);
    const going = store.last && store.last !== '#/';
    const mark = (id) => `<i style="--c:${COURSES[id].card.color}">${rankOf(id)}</i>`;
    const ways = [
      ['c', '개념', '짧은 설명을 읽고 **시연 보기**를 눌러요. 명령이 하는 일을 먼저 눈으로 봐요.', `<span class="main">${icon('play', 14)}시연 보기</span>`],
      ['g', '따라 하기', '적힌 명령을 터미널에 그대로 입력하고, 나온 결과를 어떻게 읽는지 배워요.', '<code><u>$</u> pwd</code>'],
      ['m', '미션', '할 일을 보고 명령을 스스로 골라요. 해내면 저절로 체크되고, 막히면 힌트를 봐요.', `<ol><li class="ok"><i>${icon('check', 14)}</i>폴더 만들기</li><li><i>2</i>사진 옮기기</li></ol>`],
      ['m', '독립 실습', '명령부터 순서까지 스스로 정해서 풀어요. 다 했다고 생각되면 **정답 확인**을 눌러요.', '<span class="main">정답 확인</span>'],
    ].map(([k, name, text, pic]) => `<li class="${k}"><div class="todo" aria-hidden="true">${pic}</div><h3>${name}</h3><p>${rich(text)}</p></li>`).join('');
    const road = ids.map((id) => `<li><button data-to="${id}">${mark(id)}<b>${COURSES[id].name}</b><span>${COURSES[id].card.when}</span></button></li>`).join('');
    const free = ids.map((id) => {
      const course = courseNow(id);
      return `<li><a href="#/${id}/free"><code>${promptOf(Lesson.start(course, course.free, {}))}<u></u></code><span><b>${course.name.replace(' 실습', '')}</b>${course.card.tags.join(' · ')}</span></a>${osButton(id)}</li>`;
    }).join('');
    const cards = ids.map((id) => {
      const { name, card, units, os } = courseNow(id);
      const keys = allOf(id);
      const n = doneIn(keys);
      return `<article class="course ${card.wide ? 'wide' : ''}" data-id="${id}"><div class="c-shot"></div><div class="c-text">
        <header><h2>${mark(id)}${name}</h2><a href="#/${id}/free">${icon('screen', 17)}자유 실습</a></header><p>${card.text}${store.os[id] ? '' : ` ${os.best} <b>${os.name}</b>로 연습해요.`}</p><ul class="tags">${card.tags.map((x) => `<li>${x}</li>`).join('')}</ul>
        <p class="prog" style="--p:${(n / keys.length) * 100}%"><span>${units.length}개 단원에 실습 ${keys.length}개</span><b>${n ? `${n}개 완료` : '아직 시작 전'}</b></p>${unitList(id)}</div></article>`;
    }).join('');

    this.el = el(`<div class="front">
      <header class="hero">
        <div class="h-text">
          <p class="brand"><a href="#/" aria-label="${BRAND[0]} 홈으로">${art('penguin', 48, 52)}<b>${BRAND[0]}</b></a><span>${BRAND[1]}</span></p>
          <h1>까만 화면 앞에서<br>멈칫했던 당신에게</h1>
          <p>이제 명령을 한 줄 칠 때마다 바로 옆에서 눈으로 보여 드릴게요.<br>한 줄씩 같이 극복해봐요.</p>
          <ul class="calm">${['코딩을 몰라도 괜찮아요', '설치할 것이 없어요', '틀려도 망가지지 않아요'].map((x) => `<li>${icon('check', 14)}${x}</li>`).join('')}</ul>
          <p class="cta"><a class="main" href="${going ? store.last : '#/basic/1/1'}">${going ? '마지막 실습으로 돌아가기' : '처음부터 시작하기'}${icon('forward', 16)}</a><a class="try" href="#/${ids[0]}/free">${icon('screen', 17)}자유롭게 쳐 보기</a></p>
          <p class="nudge">${art('penguin', 38, 41)}<span>뭐가 뭔지 하나도 모르겠다고요?<br><a href="#/${ids[0]}/free">자유롭게 쳐 보기</a>를 누르고 아무거나 쳐 보세요.</span></p>
        </div>
        <div class="h-show"><div class="h-line"><span class="h-ps">${promptOf(Lesson.start(courseNow(ids[0]), {}, {}))}</span><span class="h-cmd"></span><i></i></div></div>
      </header>
      <main id="courses">
        <h2 class="sec">이렇게 배워요</h2>
        <ol class="ways">${ways}</ol>
        <h2 class="sec">어떤 실습을 할까요?</h2>
        <p class="lead">1번부터 차례로 해도 좋고, 하는 일에 맞는 것부터 골라도 좋아요.</p>
        <ol class="road">${road}</ol>
        <section class="play"><div><h3>잘 모르겠다면<br>일단 두들겨 봐요.</h3><p>무엇부터 할지 고민된다면 아무 <b>자유 실습</b>이나 눌러 보세요. 정답도 목표도 없는 연습장이에요. 다 지워 버려도 <b>처음 상태로</b>를 누르면 그대로 돌아와요.</p></div><div><h4>어떤 컴퓨터에서 쳐 볼까요?</h4><ul>${free}</ul><p><b>환경 이름</b>을 누르면 우분투, 레드햇, 맥처럼 내가 쓰는 환경으로 바꿔요. 실습마다 따로 기억해요.</p></div></section>
        <div class="cards">${cards}</div>
        <footer><p>여기서 실행한 명령은 브라우저 안의 가상 컴퓨터에서만 동작해요. 내 컴퓨터의 파일은 바뀌지 않아요.</p><p>진행 기록은 지금 이 브라우저에만 저장돼요. 다른 사람에게 보이거나 섞이지 않아요.${going || doneIn(ids.flatMap(allOf)) ? ' 여럿이 쓰는 컴퓨터라면 마칠 때 지워 주세요. <button data-do="forget">진행 기록 지우기</button>' : ''}</p></footer>
      </main>
    </div>`);
    for (const id of ids) osMenu(this.el, id, '실습하는 화면의 위쪽에서도 언제든 바꿀 수 있어요.');
    this.motion = new Motion({ end: () => this.next() });
    $('.h-show', this.el).append(this.motion.el);
    this.el.addEventListener('click', (e) => {
      if (e.target.closest('.brand a') && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); } // 이미 홈이니 맨 위로만 간다
      const to = e.target.closest('[data-to]')?.dataset.to;
      if (to) $(`[data-id=${to}]`, this.el).scrollIntoView({ behavior: 'smooth' });
      if (e.target.closest('[data-do=forget]') && confirm('모든 실습의 완료 표시를 지울까요?')) { store.done = {}; store.last = ''; save(); route(); }
    });
  }

  begin() {
    for (const [id, { card }] of Object.entries(COURSES)) preview(id, card.show, $(`[data-id=${id}] .c-shot`, this.el));
    const basic = courseNow('basic');
    this.world = Lesson.start(basic, basic.free, {});
    this.i = 0;
    this.alive = true;
    this.next();
  }
  /* 대표 명령을 하나씩 입력하고 실제 모션그래픽을 재생한다. */
  async next() {
    const rest = (ms) => new Promise((done) => setTimeout(done, ms));
    const show = ['cp memo.txt notes/', 'cd /data', 'grep ERROR app.log | wc -l', 'chmod 640 report.txt'];
    const line = show[this.i++ % show.length];
    const cmd = $('.h-cmd', this.el);
    if (this.i > 1) await rest(1900);
    for (let k = 0; k <= line.length; k++) {
      if (!this.alive) return;
      cmd.textContent = line.slice(0, k);
      await rest(48);
    }
    await rest(260);
    if (!this.alive) return;
    const res = Shell.run(this.world, line);
    this.motion.load({ line, os: osOf(Shell.host(this.world)), scenes: scenesOf(res, { title: '' }) });
  }
  refit() { this.motion.refit(); }
  destroy() { this.alive = false; this.motion.stop(); }
}

/* ── 주소에 맞는 화면 열기 ─────────────────────────────────
 * 뒤로 가거나 앞으로 가면 그 화면에서 보던 자리부터 보여준다. [이전]과 홈으로 가는 버튼도 되돌아가는 것이라 똑같이 한다.
 * 그 밖의 링크로 열면 맨 위부터 보여준다. */

let page = null;
const spots = recall('sessionStorage'); // 주소마다 [화면, 해설]을 내려 본 길이
const mark = () => { spots[page.at] = [scrollY, $('.g-scroll')?.scrollTop]; };
history.scrollRestoration = 'manual';

function route() {
  const [, id, u, s] = location.hash.split('/');
  if (u === 'free' && Object.hasOwn(COURSES, id) && Object.hasOwn(DISTROS, s || '')) { store.os[id] = s; return location.replace(`#/${id}/free`); } // 환경까지 정해 둔 주소
  const back = history.state || (page && page.near?.(-1)?.href === location.hash); // 상태가 적혀 있으면 이미 와 본 방문 기록이다
  history.replaceState(1, '');
  if (page) mark();
  page?.destroy();
  bubble.hidePopover();
  const course = Object.hasOwn(COURSES, id || '') && COURSES[id];
  if (course && u === 'free') page = new Lab(id, -1, 0);
  else if (course && course.units[u - 1]?.steps[(s || 1) - 1]) page = new Lab(id, u - 1, (s || 1) - 1);
  else page = new Home();
  const home = page instanceof Home;
  page.at = home ? '#/' : location.hash;
  if (!home) { store.last = page.at; save(); }
  document.title = home ? BRAND.join(' · ') : `${page.step.title} · ${BRAND[0]}`;
  $('#app').replaceChildren(page.el);
  page.begin();
  const [y, g] = ((back || home) && spots[page.at]) || [0, 0];
  scrollTo(0, y);
  if (!home) $('.g-scroll', page.el).scrollTop = g;
}

document.body.prepend(el(SPRITE));
addEventListener('hashchange', route);
addEventListener('storage', () => { store.os = recall('localStorage').os || {}; }); // 다른 탭에서 고른 환경을 옛것으로 덮어쓰지 않는다
addEventListener('pagehide', () => { mark(); keep('sessionStorage', spots); });
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => page?.refit(), 150); });
/* 버튼을 누른 뒤에도 바로 타자를 칠 수 있게, 글자 키를 누르면 터미널로 옮겨 간다. 힌트 같은 버튼에 있을 때 Space는 그 버튼을 누르는 키다. */
addEventListener('keydown', (e) => {
  const at = document.activeElement;
  if (page instanceof Lab && (at === document.body || (at.closest('.guide') && e.key !== ' ')) && e.key.length === 1 && !e.ctrlKey && !e.metaKey) page.term.focus();
});
document.fonts.ready.then(() => page?.refit()); // 글꼴이 늦게 도착하면 자리를 다시 계산한다
route();
