'use strict';
/* 모션그래픽
 * 실행 기록(trace)과 명령 전후의 상태만 읽어서 장면을 만든다. 명령을 다시 실행하지 않는다.
 *
 *   Motion      재생기: 단계 진행, 일시정지, 다시 보기, 원하는 단계로 가기, 설명 모두 보기
 *   treeScene   폴더 지도: 경로 찾기, 이동, 복사, 삭제, 이름으로 찾기
 *   flowScene   데이터 흐름: 파일 읽기, 파이프, 리다이렉션
 *   permScene   권한: 바꾸기, 막힌 이유, 읽는 법
 *   나머지      서버(hostScene), 계정(whoScene), 용량(barScene), 모르는 명령(wordScene)
 *
 * 장면 함수는 box 안을 '시작 모습'으로 그리고, 단계 목록 [{ say 설명, run 동작, commit? }]을 돌려준다.
 * commit이 붙은 단계에서 탐색기 화면도 명령 후의 모습으로 바뀐다. */

const SPEED = 1.15; // 재생 속도. 모든 움직임과 기다림에 똑같이 적용된다
const ARROW = 1.25; // 파란 화살표는 가는 방향을 눈으로 따라갈 수 있게 다른 움직임보다 조금 천천히 나아간다
const EASE = 'cubic-bezier(.22,.8,.24,1)';
const SPRING = 'cubic-bezier(.34,1.5,.64,1)';
const ticks = (s) => '`' + s + '`';

/* A에서 B까지 포물선을 그리며 가는 키프레임 */
const arc = (A, B, lift, [s0, s1] = [1, 1]) => Array.from({ length: 17 }, (_, i) => {
  const t = i / 16;
  const e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
  const y = A.y + (B.y - A.y) * e - lift * 4 * e * (1 - e);
  return { transform: `translate(${A.x + (B.x - A.x) * e}px, ${y}px) scale(${s0 + (s1 - s0) * e})` };
});

/* 명령 해부 띠: 조각마다 뜻을 붙여 보여준다. 가이드와 모션 머리글이 함께 쓴다. */
const tokensHtml = (line, os) => anatomy(line, os).map(({ raw, kind, note }) => `<span class="tk ${kind}"><code>${esc(raw)}</code><em>${esc(note)}</em></span>`).join('');

class Motion {
  /* show('a' | 'b')는 탐색기를 명령 전이나 후의 모습으로 맞춘다. end()는 끝까지 재생했을 때 불린다. all이면 설명을 모두 펼쳐 둔다. */
  constructor({ show = () => {}, end = () => {}, all = false } = {}) {
    Object.assign(this, { show, end, live: new Set(), run: 0, now: 0 });
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.el = el(`<section class="motion" aria-label="모션그래픽">
      <div class="mo-head"></div>
      <div class="mo-stage"></div>
      <div class="mo-foot">
        <ol class="mo-say" aria-live="polite"></ol>
        <div class="mo-ctl">
          <button class="mo-play" aria-label="일시정지"></button><div class="mo-dots"></div>
          <button class="mo-again" title="명령을 다시 실행하지 않고 움직임만 다시 보여줘요">${icon('reset', 14)}다시 보기</button>
          <button class="mo-all" data-do="says"><span></span>${icon('down', 13)}</button>
        </div>
      </div>
    </section>`);
    this.stage = $('.mo-stage', this.el);
    $('.mo-play', this.el).addEventListener('click', () => this.toggle());
    $('.mo-again', this.el).addEventListener('click', () => this.start(0));
    $('.mo-foot', this.el).addEventListener('click', (e) => { const to = e.target.closest('.mo-dots [data-i], .all .mo-say [data-i]'); if (to) this.start(Number(to.dataset.i)); });
    this.spread(all);
  }

  /* job = { line 명령, os 명령을 친 환경, scenes: [(m, box) => 단계 목록] }. still이면 움직임 없이 끝난 모습만 보여준다. */
  load(job, still = false) {
    this.job = job;
    $('.mo-head', this.el).innerHTML = tokensHtml(job.line || '', job.os);
    if (this.stage.clientWidth) return this.start(still ? Infinity : 0);
    this.stop();
    this.show('b');
  }
  refit(from = Infinity) { if (this.job && this.stage.clientWidth) this.start(from); }
  /* 설명을 지금 단계 한 줄만 보여줄지, 목록으로 모두 펼칠지 정한다. 무대의 크기가 달라져서 보던 단계부터 다시 그린다. */
  spread(all) {
    this.el.classList.toggle('all', all);
    $('.mo-all', this.el).setAttribute('aria-expanded', all);
    $('.mo-all span', this.el).textContent = all ? '설명 접기' : '설명 모두 보기';
    this.refit(this.live.size ? this.now : Infinity);
  }

  async start(from) {
    this.stop();
    const run = this.run;
    this.still = from > 0;
    const build = () => {
      this.stage.replaceChildren(this.fx = el('<div class="fx"></div>'));
      return this.job.scenes.flatMap((scene) => {
        const box = el('<div class="scene"></div>');
        this.stage.insertBefore(box, this.fx);
        const list = scene(this, box);
        this.shrink($('.flow, .center', box));
        return list.map((s) => ({ ...s, box }));
      });
    };
    let steps = build();
    const tall = this.stage.clientHeight;
    const says = $('.mo-say', this.el);
    says.innerHTML = steps.map((s, i) => `<li data-i="${i}">${rich(s.say)}</li>`).join('');
    $('.mo-dots', this.el).innerHTML = steps.length > 1 ? steps.map((s, i) => `<button data-i="${i}" aria-label="${i + 1}단계 보기"></button>`).join('') : '';
    this.el.classList.toggle('idle', steps.length < 2);
    if (this.stage.clientHeight !== tall) steps = build(); // 펼친 설명만큼 무대가 달라졌으면 그 크기에 맞게 다시 놓는다
    this.icon(true);

    let shown = false;
    const commit = () => { if (!shown) { shown = true; this.show('b'); } };
    if (from < steps.length) this.show('a');
    for (const [i, s] of steps.entries()) {
      const skip = i < Math.min(from, steps.length);
      this.fast = skip || this.calm.matches;
      this.stage.classList.toggle('fast', this.fast);
      for (const box of this.stage.children) if (box !== this.fx) box.classList.toggle('on', box === s.box);
      this.now = i;
      for (const x of $$('.mo-foot [data-i]', this.el)) x.className = x.dataset.i < i ? 'past' : Number(x.dataset.i) === i ? 'now' : '';
      says.scrollTop = says.children[i].offsetTop - says.clientHeight / 2; // 설명이 길어 다 안 들어갈 때도 지금 줄은 보이게
      const doing = s.run?.();
      if (s.commit) commit();
      await doing;
      if (run !== this.run) return;
      if (!skip && i < steps.length - 1) await this.wait(Math.min(2400, 700 + s.say.length * 30));
      if (run !== this.run) return;
    }
    commit();
    this.icon(false);
    if (!this.still) this.end();
  }
  /* 위아래로 쌓은 장면이 무대보다 길면 잘리지 않게 통째로 줄인다. */
  shrink(pile) {
    if (!pile) return;
    const { firstElementChild: top, lastElementChild: end } = pile;
    const tall = end.offsetTop + end.offsetHeight - top.offsetTop;
    if (tall > pile.clientHeight) pile.style.transform = `scale(${pile.clientHeight / tall})`;
  }

  stop() {
    this.run++;
    this.paused = false;
    for (const a of this.live) a.cancel();
    this.live.clear();
  }
  toggle() {
    if (!this.live.size) return this.start(0);
    this.paused = !this.paused;
    for (const a of this.live) this.paused ? a.pause() : a.play();
    this.icon(!this.paused);
  }
  icon(playing) {
    const b = $('.mo-play', this.el);
    b.innerHTML = icon(playing ? 'pause' : 'play', 14);
    b.setAttribute('aria-label', playing ? '일시정지' : '재생');
  }

  /* ── 장면이 쓰는 움직임 ── */

  /* 요소 하나를 움직이고, 끝나면 마지막 모습을 스타일로 남긴다. 건너뛸 때는 마지막 모습만 바로 적용한다. */
  to(node, frames, ms = 420, { delay = 0, ease = EASE } = {}) {
    const last = frames.at(-1);
    if (this.fast) { Object.assign(node.style, last); return undefined; }
    return new Promise((done) => {
      const a = node.animate(frames, { duration: ms / SPEED, delay: delay / SPEED, easing: ease, fill: 'both' });
      this.live.add(a);
      a.onfinish = () => { Object.assign(node.style, last); a.cancel(); this.live.delete(a); done(); };
    });
  }
  wait(ms) { // 일시정지가 함께 되도록 기다림도 애니메이션으로 만든다
    const { fast } = this;
    this.fast = false;
    const p = this.to(this.fx, [{ opacity: 1 }, { opacity: 1 }], ms);
    this.fast = fast;
    return p;
  }
  rest(ms) { return this.fast ? undefined : this.wait(ms); }
  pop(node, delay = 0) { return this.to(node, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'none' }], 480, { ease: SPRING, delay }); }
  fade(node, on = 1, ms = 300, delay = 0) { return this.to(node, [{ opacity: 1 - on }, { opacity: on }], ms, { delay }); }
  pulse(node, ms = 420) { return this.to(node, [{ transform: 'none' }, { transform: 'scale(1.1)' }, { transform: 'none' }], ms); }
  shake(node) { return this.to(node, [0, -7, 7, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 400, { ease: 'ease-out' }); }
  async count(node, from, to, ms = 500) {
    for (let i = 1; i <= 12; i++) {
      node.textContent = Math.round(from + ((to - from) * i) / 12).toLocaleString();
      if (i < 12) await this.rest(ms / 12);
    }
  }

  rect(node) {
    const a = node.getBoundingClientRect();
    const b = this.stage.getBoundingClientRect();
    return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
  }
  /* 요소의 복사본을 목적지까지 날려 보낸다. */
  async fly(from, dest, { ms = 640, delay = 0, lift = 28 } = {}) {
    if (this.fast) return;
    const A = this.rect(from);
    const B = this.rect(dest);
    const copy = from.cloneNode(true);
    copy.removeAttribute('style');
    copy.classList.add('flying');
    copy.style.width = from.offsetWidth + 'px';
    this.fx.append(copy);
    const s = A.h / (from.offsetHeight || 1);
    await this.to(copy, arc(A, B, lift, [s, (s * B.h) / A.h]), ms, { delay, ease: 'linear' });
    copy.remove();
  }
  /* 화살촉이 선을 이끌고 나아가 도착한 곳에 남는다. back이면 선의 끝에서 처음으로 간다. */
  arrow(line, { back = false, ms = 420 } = {}) {
    ms *= ARROW;
    line.tip ||= line.ownerSVGElement.parentNode.appendChild(el('<svg class="tip" viewBox="-16 -8 32 16"><path d="M0 0-15-7-11 0-15 7z"/></svg>'));
    Object.assign(line.tip.style, { offsetPath: `path("${line.getAttribute('d')}")`, offsetRotate: back ? 'reverse' : 'auto' });
    const end = back ? -1 : 1;
    const short = Math.min(0.4, 9 / line.getTotalLength()); // 뾰족한 끝 밖으로 선이 나오지 않게 조금 덜 긋는다
    const ease = 'ease-in-out';
    return Promise.all([
      this.to(line.tip, [{ offsetDistance: back ? '100%' : '0%', opacity: 0 }, { opacity: 1, offset: 0.3 }, { offsetDistance: back ? '0%' : '100%', opacity: 1 }], ms, { ease }),
      this.to(line, [{ strokeDashoffset: end }, { strokeDashoffset: end * short }], ms, { ease }),
    ]);
  }
  /* 조각으로 흩어지며 사라진다. */
  burst(node) {
    if (this.fast) return;
    const r = this.rect(node);
    for (let i = 0; i < 16; i++) {
      const bit = this.fx.appendChild(el('<i class="bit"></i>'));
      const x = r.x + Math.random() * r.w;
      const y = r.y + Math.random() * r.h;
      const dx = (x - r.x - r.w / 2) * 0.9;
      this.to(bit, [{ opacity: 1, transform: `translate(${x}px, ${y}px)` }, { opacity: 0, transform: `translate(${x + dx}px, ${y + 20 + Math.random() * 46}px) rotate(${Math.random() * 300}deg) scale(.3)` }], 620 + Math.random() * 320);
    }
  }
}

/* ── 폴더 지도 ───────────────────────────────────────────── */

const NODE_H = 38;

class FolderMap {
  /* open 안의 내용까지 보여줄 폴더, show 꼭 보여야 할 경로, roomy 목록을 다 보여줄 폴더, ghost 찾지 못한 이름 { dir, name } */
  constructor(m, box, { a, b, open, show = [], roomy = [], all, target, ghost, tty }) {
    Object.assign(this, { m, here: a.cwd, items: new Map(), pos: new Map(), edges: new Map() });
    const at = (p) => b.fs.at(p) || a.fs.at(p);
    const isDir = (p) => !!at(p)?.dir;

    // 1. 가지로 그릴 폴더를 고른다: 관련 있는 폴더와 그 위의 모든 폴더
    const folders = new Set(['/']);
    for (const p of [a.cwd, b.cwd, target, ...open, ...show]) if (p && at(p)) chainOf(isDir(p) ? p : upOf(p)).forEach((x) => folders.add(x));
    const lists = new Map();
    for (const p of open) {
      if (!p || !isDir(p) || lists.has(p)) continue;
      lists.set(p, compareDir(p, a, b, all));
      const dirs = lists.get(p).filter((k) => k.n.dir && !(p === '/' && SYS_DIRS.includes(k.n.name)));
      if (dirs.length <= 5) dirs.forEach((k) => folders.add(k.path));
    }

    // 2. 폴더마다 하위 폴더(가지)와 파일 묶음(상자)을 단다
    box.append(this.map = el('<div class="map"><svg class="edges"></svg></div>'));
    this.svg = $('svg', this.map);
    const add = (key, html, kids = []) => {
      const node = { key, kids, el: this.map.appendChild(el(html)) };
      this.items.set(key, node.el);
      return node;
    };
    const chip = (p) => `<span class="chip" tabindex="0" role="button" data-p="${esc(p)}">${fileArt(nameOf(p), isDir(p), 17)}<b>${esc(nameOf(p))}</b></span>`;
    const grow = (path) => {
      const kids = [...folders].filter((p) => p !== '/' && upOf(p) === path).sort((x, y) => byName(nameOf(x), nameOf(y))).map(grow);
      let files = (lists.get(path) || []).map((k) => k.path).filter((p) => !folders.has(p));
      for (const p of show) if (at(p) && !isDir(p) && upOf(p) === path && !files.includes(p)) files.push(p);
      const system = path === '/' && !roomy.includes(path) ? files.filter((p) => SYS_DIRS.includes(nameOf(p)) && !show.includes(p)) : [];
      files = files.filter((p) => !system.includes(p));
      const max = roomy.includes(path) ? 24 : 7;
      const more = files.length - max;
      if (more > 0) files = files.filter((p, i) => i < max || show.includes(p));
      if (files.length || system.length) {
        const tray = add(path + '/*', `<div class="tray ${files.length > 12 ? 'big' : ''}">${files.map(chip).join('')}${more > 0 ? `<span class="chip more">+${more}</span>` : ''}${system.length ? `<span class="chip more">시스템 폴더 ${system.length}개</span>` : ''}</div>`);
        $$('[data-p]', tray.el).forEach((c) => this.items.set(c.dataset.p, c));
        kids.push(tray);
      }
      if (ghost && ghost.dir === path) kids.push(add(ghost.dir + '/?', `<div class="nd ghost"><b>${esc(ghost.name)}</b><em>?</em></div>`));
      return add(path, `<div class="nd" tabindex="0" role="button" data-p="${esc(path)}">${art('folder', 23)}<b>${esc(nameOf(path))}</b>${path === '/' ? '<em>맨 위</em>' : ''}</div>`, kids);
    };
    const root = grow('/');

    // 3. 자리를 정한다: 아래로 갈수록 깊은 폴더, 부모는 자식들의 가운데.
    //    깊이마다 오른쪽 끝을 기억해 두고 겹치지 않는 만큼만 띄워서, 폴더가 많아도 글자가 작아지지 않게 한다.
    if (tty) box.append(this.tty = el(`<div class="tty"><em>화면 출력</em><span>${tty.slice(0, 12).map((x) => `<b style="opacity:0">${esc(x.text)}</b>`).join('')}${tty.length > 12 ? `<i>외 ${tty.length - 12}개</i>` : ''}</span></div>`));
    let gap;
    let bound;
    let floors; // 깊이마다 왼쪽부터 놓이는 것들. 여러 줄인 파일 묶음은 아래층 자리까지 차지한다
    const measure = (n, d) => {
      Object.assign(n, { d, w: n.el.offsetWidth, h: n.el.offsetHeight });
      n.tall = Math.floor((n.h + 10) / (NODE_H + gap));
      for (let i = d; i <= d + n.tall; i++) (floors[i] ||= []).push(n);
      n.kids.forEach((k) => measure(k, d + 1));
    };
    // 펭귄은 같은 층에서 비어 있는 쪽에 선다. 양옆에 모두 무언가 있으면 어느 폴더에 있는지 헷갈리지 않게 폴더 위에 올라선다.
    const side = (n) => (floors[n.d].at(-1) === n ? 'right' : floors[n.d][0] === n ? 'left' : 'top');
    const stands = (n) => n.key === a.cwd || n.key === b.cwd;
    const reach = (n) => { // 가운데에서 왼쪽 끝과 오른쪽 끝까지. 펭귄과 이름표가 설 자리도 남겨 둔다
      const at = stands(n) && side(n);
      return [-n.w / 2 - (at === 'left' ? 78 : 0), at === 'top' ? Math.max(n.w / 2, 100) : n.w / 2 + (at === 'right' ? 78 : 0)];
    };
    const pack = (n) => { // 깊이별 [왼쪽 끝, 오른쪽 끝]을 돌려준다. 기준은 n의 가운데
      const all = [];
      for (const k of n.kids) {
        const rows = pack(k);
        k.dx = Math.max(0, ...rows.map(([l], d) => (all[d] ? all[d][1] + 16 - l : 0)));
        rows.forEach(([l, r], d) => { all[d] = [Math.min(all[d]?.[0] ?? Infinity, l + k.dx), r + k.dx]; });
      }
      const mid = n.kids.length ? (n.kids[0].dx + n.kids.at(-1).dx) / 2 : 0;
      n.kids.forEach((k) => { k.dx -= mid; });
      return [...Array(n.tall + 1).fill(reach(n)), ...all.map((row) => row.map((x) => x - mid))];
    };
    const place = (n, x, y) => {
      n.kids.forEach((k) => place(k, x + k.dx, y + NODE_H + gap));
      Object.assign(n, { x, y });
      const [l, r] = reach(n);
      bound = { l: Math.min(bound.l, x + l), r: Math.max(bound.r, x + r), b: Math.max(bound.b, y + n.h), d: Math.max(bound.d, n.d) };
    };
    const layout = () => { bound = { l: 0, r: 0, b: 0, d: 0 }; floors = []; measure(root, 0); pack(root); place(root, 0, 0); };
    const W = box.clientWidth - 32;
    const head = [a.cwd, b.cwd].includes('/') ? 32 : 16; // 맨 위 폴더 옆에 펭귄이 서면 이름표 자리가 필요하다
    const H = box.clientHeight - (tty ? this.tty.offsetHeight + 28 : 16) - head;
    const fit = (tray) => { // 파일 묶음의 폭을 정하고 배치한 뒤, 무대에 맞는 배율을 구한다
      this.map.style.setProperty('--tray', tray + 'px');
      gap = 36;
      layout();
      if (floors.flat().some((n) => stands(n) && side(n) === 'top')) { gap = 54; layout(); } // 폴더 위에 서면 위층에 머리가 닿지 않게 띄운다
      if (bound.b < H) { gap += Math.min(34, ((H - bound.b) / (bound.d || 1)) * 0.6); layout(); }
      return Math.min(1.12, W / (bound.r - bound.l), H / bound.b);
    };
    const s = fit(fit(240) >= fit(164) ? 240 : 164);
    this.map.style.transform = `translate(${(box.clientWidth - (bound.r + bound.l) * s) / 2}px, ${head + Math.max(0, (H - bound.b * s) / 2)}px) scale(${s})`;

    // 4. 자리에 놓고 부모와 자식을 선으로 잇는다
    const put = (n, up) => {
      n.side = side(n);
      Object.assign(n.el.style, { left: n.x - n.w / 2 + 'px', top: n.y + 'px' });
      this.pos.set(n.key, n);
      if (up) {
        const mid = (up.y + NODE_H + n.y) / 2;
        const d = `M${up.x} ${up.y + NODE_H}C${up.x} ${mid} ${n.x} ${mid} ${n.x} ${n.y}`;
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        line.setAttribute('d', d);
        line.setAttribute('pathLength', 1);
        this.edges.set(n.key, this.svg.appendChild(line));
      }
      n.kids.forEach((k) => put(k, n));
    };
    put(root);
    if (ghost) for (const x of [this.items, this.edges]) x.get(ghost.dir + '/?').style.opacity = 0;

    // 5. 아직 없는 항목은 숨기고, 현재 위치에 펭귄을 세운다
    for (const [p, node] of this.items) if (node.dataset.p === p || folders.has(p)) if (!a.fs.at(p) && b.fs.at(p)) this.see(p, 0);
    if (target && this.items.has(target)) this.map.append(this.at(target, el('<span class="goal">목표</span>'), 0, -17, true));
    this.map.append(this.pen = el(`<div class="pen"><span>${art('penguin', 38, 41)}</span><em>현재 위치</em></div>`));
    this.pen.style.transform = `translate(${this.seat(a.cwd).x}px, ${this.seat(a.cwd).y}px)`;
    this.pen.dataset.side = this.seat(a.cwd).side;
    this.item(a.cwd).classList.add('here');
  }

  item(p) { return this.items.get(p); }
  at(p, node, dx, dy, left) {
    const n = this.pos.get(p);
    Object.assign(node.style, { left: n.x + (left ? -n.w / 2 : n.w / 2) + dx + 'px', top: n.y + dy + 'px' });
    return node;
  }
  /* 펭귄이 설 자리. 폴더의 테두리를 가리지 않게 8px 띄운다. */
  seat(p) {
    const { x, y, w, side } = this.pos.get(p);
    return { side, x: x + { right: w / 2 + 8, left: -w / 2 - 46, top: -8 }[side], y: y - (side === 'top' ? 36 : 2) };
  }
  see(p, on) { for (const x of [this.item(p), this.edges.get(p)]) if (x) x.style.opacity = on; }
  add(p, cls) { this.item(p)?.classList.add(cls); }

  /* 폴더 사이의 선 하나를 칠한다. 지나간 길(hot)에는 가는 방향으로 화살표가 붙는다. */
  draw(p, up, cls = 'hot', ms = 420) {
    const edge = this.edges.get(p) || this.edges.get(upOf(p) + '/*');
    if (!edge) return undefined;
    const line = this.svg.appendChild(edge.cloneNode());
    line.setAttribute('class', cls);
    line.style.opacity = 1;
    return cls === 'hot' ? this.m.arrow(line, { back: up, ms }) : this.m.fade(line);
  }
  /* 경로를 출발점부터 한 칸씩 따라간다. */
  async follow(w) {
    this.add(w.start, 'hit');
    await this.m.pulse(this.item(w.start));
    let at = w.start;
    for (const h of w.hops) {
      await this.draw(h.up ? at : h.path, h.up);
      this.add(h.path, 'hit');
      at = h.path;
    }
  }
  /* 펭귄이 한 곳 또는 여러 곳을 차례로 뛰어간다. */
  async walk(stops) {
    for (const p of stops) {
      const A = this.seat(this.here);
      const B = this.seat(p);
      this.item(this.here).classList.remove('here');
      this.pen.classList.toggle('left', B.x < A.x);
      this.pen.dataset.side = B.side;
      await this.m.to(this.pen, arc(A, B, 30 + Math.hypot(B.x - A.x, B.y - A.y) * 0.16), 500, { ease: 'linear' });
      this.here = p;
      this.add(p, 'here');
      await this.m.to($('span', this.pen), [{ transform: 'scale(1.16,.8)' }, { transform: 'scale(.95,1.06)' }, { transform: 'none' }], 210);
    }
  }
  /* 이름들이 화면 출력 칸으로 날아간다. */
  emit(list, beat = 90) {
    return Promise.all($$('b', this.tty).map(async (word, i) => {
      const src = this.item(list[i].path);
      if (src) { this.add(list[i].path, 'hit'); await this.m.fly($('b', src), word, { delay: i * beat, lift: 8 }); }
      await this.m.fade(word, 1, 140);
    }));
  }
}

/* 스크립트처럼 여러 일을 한 명령에서 새로 생긴 것들(가장 위의 것만) */
function newPaths(a, b, dir = '/') {
  const n = b.fs.at(dir);
  return b.fs.list(n).flatMap((k) => {
    const p = joinOf(dir, k.name);
    return !a.fs.at(p) ? [p] : k.dir ? newPaths(a, b, p) : [];
  });
}

function treeScene(m, box, { a, b, t, target, title }) {
  const acts = (...kinds) => (t ? t.acts.filter((x) => kinds.includes(x.k)) : []);
  const walks = t ? t.walks : [];
  const lost = t && t.code && t.why?.walk; // 길을 잃어서 실패했다면 그 경로. 해설도 같은 기록을 설명한다
  const lists = acts('list');
  const moved = acts('copy', 'move');
  const found = acts('find')[0];
  const script = acts('run')[0];
  const made = script ? newPaths(a, b) : acts('new', 'touch').map((x) => x.path);
  const gone = acts('del').map((x) => x.path);
  const ends = moved.flatMap((x) => [x.from, x.to]);
  const printed = !t || lost || !t.out ? null // 화면에 나온 이름들
    : t.name === 'pwd' ? chainOf(b.cwd).map((p, i) => ({ path: p, text: i > 1 ? '/' + nameOf(p) : nameOf(p) }))
    : lists.length ? lists.flatMap((x) => x.names.map((n) => ({ path: x.one && n === nameOf(x.path) ? x.path : joinOf(x.path, n), text: n })))
    : found ? found.hits.map((p, i) => ({ path: p, text: chunks(t.out).map(plain)[i] || nameOf(p) })) : null;
  const map = new FolderMap(m, box, {
    a, b, target,
    ghost: lost && lost.miss && b.fs.at(lost.stop)?.dir ? { dir: lost.stop, name: lost.miss } : null,
    open: [a.cwd, b.cwd, lost && lost.stop, ...lists.map((x) => x.path), ...[...made, ...gone, ...ends].map(upOf), ...(found ? found.seen : [])],
    show: [...walks.flatMap((w) => [w.start, w.stop, ...w.hops.map((h) => h.path)]), ...made, ...gone, ...ends, ...(found ? found.hits : []), ...(script ? [script.path] : [])].filter(Boolean),
    roomy: lists.map((x) => x.path),
    all: lists.some((x) => x.all) || [...made, ...ends].some((p) => nameOf(p)[0] === '.'),
    tty: printed,
  });
  const steps = [];
  const step = (say, run, commit) => steps.push({ say, run, commit });
  const names = (list) => (list.length > 2 ? `${ticks(nameOf(list[0]))} 등 ${list.length}개` : list.map((p) => ticks(nameOf(p))).join(', '));
  const all = (list, f) => Promise.all(list.map((p, i) => map.item(p) && f(map.item(p), p, i)));
  const start = (w) => (t.words.some((x) => x.raw[0] === '~') ? '`~`는 내 홈 폴더예요. 맨 위에서부터 찾아가요.'
    : w.abs ? '맨 앞이 `/`라서 맨 위 폴더에서 출발해요.' : `맨 앞에 \`/\`가 없어서 현재 위치 ${ticks(nameOf(w.start))}에서 출발해요.`);

  if (!t) {
    step(title, null);
  } else if (lost) {
    step(start(lost), () => map.follow(lost));
    step(map.item(lost.stop + '/?') ? `이 안에는 ${josa(lost.miss, '이', '가')} 없어서 여기서 멈췄어요.` : title, async () => {
      const ghost = map.item(lost.stop + '/?');
      if (!ghost) { map.add(lost.stop, 'bad'); return map.item(lost.stop) && m.shake(map.item(lost.stop)); }
      m.fade(map.edges.get(lost.stop + '/?'));
      await m.pop(ghost);
      return m.shake(ghost);
    });
  } else if (t.name === 'pwd' && t.out) {
    $('span', map.tty).classList.add('glue');
    step('맨 위 `/`부터 현재 위치까지, 지나온 폴더 이름을 차례로 이어 붙여요.', async () => {
      const road = (async () => { for (const { path } of printed.slice(1)) await map.draw(path, false, 'hot', 260); })();
      await map.emit(printed, 260 * ARROW);
      await road;
    });
    step(`${ticks(b.cwd)}, 이것이 지금 위치의 전체 주소예요. 이동한 것은 아니에요.`, () => m.pulse($('span', map.pen)));
  } else if (t.name === 'cd' && !t.code) {
    const w = walks.at(-1);
    const stops = w.abs || !w.hops.length ? [b.cwd] : w.hops.map((h) => h.path);
    step(start(w), () => map.follow(w));
    step(a.cwd === b.cwd ? `같은 자리예요. 지금도 ${ticks(b.cwd)}에 있어요.` : `현재 위치가 ${josa(b.cwd, '으로', '로')} 바뀌었어요. 파일은 그대로예요.`, () => map.walk(stops), true);
    if (target && b.cwd !== target) step(`목표 ${ticks(target)}까지 가는 길과 비교해 보세요. 어디서 갈라졌나요?`, async () => { for (const p of chainOf(target).slice(1)) await map.draw(p, false, 'way'); map.add(target, 'aim'); });
  } else if (lists.length) {
    const w = walks[0];
    const away = lists.some((x) => x.path !== b.cwd);
    if (away) step(start(w), () => map.follow(w));
    step(away ? '이동하지 않고, 그 안에 무엇이 있는지 들여다봐요.' : `현재 폴더 ${ticks(nameOf(b.cwd))} 안을 들여다봐요.`, () => all(lists.map((x) => x.path), (node, p) => { map.add(p, 'look'); return m.pulse(node); }));
    step(printed ? '찾은 이름이 화면에 나와요.' : '안이 비어 있어서 출력도 없어요.', () => printed && map.emit(printed));
    if (away) step(`펭귄은 제자리에 있어요. 현재 위치는 그대로 ${ticks(b.cwd)}예요.`, () => m.pulse($('span', map.pen)));
  } else if (moved.length) {
    const copy = moved[0].k === 'copy';
    const what = moved.some((x) => x.dir) ? '폴더' : '파일';
    const rename = !copy && upOf(moved[0].from) === upOf(moved[0].to);
    step(`${copy ? '원본' : '옮길 것'}을 찾아요: ${names(moved.map((x) => x.from))}`, () => all(moved.map((x) => x.from), (node, p) => { map.add(p, 'hit'); return m.pulse(node); }));
    step(copy ? `내용이 똑같은 ${what === '폴더' ? '폴더를' : '파일을'} 하나 더 만들어요.` : rename ? `같은 폴더 안에서 ${josa(nameOf(moved[0].to), '이라는', '라는')} 이름으로 바꿔 놓아요.` : `${ticks(upOf(moved[0].to))} 폴더로 옮겨요.`, () => Promise.all(moved.map(async ({ from, to, over }, i) => {
      const src = map.item(from);
      const dst = map.item(to);
      if (!src || !dst) return;
      const trip = m.fly(src, dst, { delay: i * 160, lift: 46, ms: 860 });
      if (!copy) { src.classList.add('left'); map.edges.get(from)?.setAttribute('class', 'cut'); }
      await trip;
      map.see(to, 1);
      map.add(to, over ? 'over' : 'new');
      await m.pulse(dst);
    })), true);
    step(copy ? '원본은 제자리에 그대로 있어요.' : rename ? '이름만 바뀌고 내용은 그대로예요.' : '원래 자리에는 더 이상 없어요. 복사와 다른 점이에요.', () => all(moved.map((x) => x.from), (node) => m.pulse(node)));
  } else if (gone.length) {
    step(`지울 것을 찾아요: ${names(gone)}`, () => all(gone, (node, p) => { map.add(p, 'bad'); return m.pulse(node); }));
    step('바로 사라졌어요. 실제로는 휴지통을 거치지 않아서 되돌릴 수 없어요.', () => all(gone, async (node, p, i) => {
      await m.rest(i * 120);
      await m.shake(node);
      m.burst(node);
      const edge = map.edges.get(p);
      await Promise.all([m.to(node, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.7)' }], 300), edge && m.fade(edge, 0)]);
    }), true);
  } else if (found) {
    const from = walks[0];
    step(`${from && from.path !== '.' ? ticks(from.path) : '현재 폴더'}부터 하위 폴더까지 이름을 하나씩 살펴봐요.`, async () => {
      const seen = found.seen.filter((p) => map.item(p));
      for (const p of seen) {
        const node = map.item(p);
        node.classList.add('scan');
        await m.rest(Math.min(130, 1700 / seen.length));
        node.classList.remove('scan');
        if (found.hits.includes(p)) node.classList.add('hit');
      }
    });
    step(found.hits.length ? `맞는 이름 ${found.hits.length}개의 경로가 화면에 나와요.` : '끝까지 봤지만 맞는 이름이 없어요.', () => printed && map.emit(printed));
  } else if (made.length) {
    const old = made.every((p) => a.fs.at(p));
    const dir = upOf(made[0]);
    if (script) step(`${ticks(nameOf(script.path))} 안에 적힌 명령을 위에서부터 차례로 실행해요.`, () => { map.add(script.path, 'hit'); return map.item(script.path) && m.pulse(map.item(script.path)); });
    else if (!old) step(dir === a.cwd ? `경로를 따로 적지 않아서 현재 폴더 ${ticks(nameOf(dir))} 안에 만들어요.` : `${ticks(dir)} 안에 만들어요.`, () => { map.add(dir, 'hit'); return map.item(dir) && m.pulse(map.item(dir)); });
    step(old ? '이미 있는 파일이라 내용은 두고 수정 시각만 지금으로 바꿔요.' : `새로 생겼어요: ${names(made)}`, () => all(made, async (node, p, i) => {
      if (map.edges.get(p)) m.fade(map.edges.get(p));
      map.add(p, 'new');
      await (old ? m.pulse(node) : m.pop(node, i * 150));
    }), true);
  } else if (script) {
    step(`${ticks(nameOf(script.path))} 안에 적힌 명령을 위에서부터 차례로 실행했어요.`, () => { map.add(script.path, 'hit'); return map.item(script.path) && m.pulse(map.item(script.path)); }, true);
  }
  if (t && t.code && t.err && !lost) step(title, () => all([...new Set(walks.map((w) => w.end).filter(Boolean))], (node, p) => { map.add(p, 'bad'); return m.shake(node); }));
  if (!steps.length) step(title);
  return steps;
}

/* ── 데이터 흐름 ─────────────────────────────────────────── */

/* 카드에 보여줄 줄을 고른다. 건너뛴 곳에는 null(⋯)을 넣는다.
 * 살아남는 줄(keep)을 먼저 넣되, 비교할 수 있게 버려지는 첫 줄도 함께 보여준다. */
function pickLines(total, keep, room) {
  if (total <= room) return Array.from({ length: total }, (_, i) => i);
  const k = keep || [];
  let rows = [];
  for (const i of [k[0], 0, k.at(-1), ...k.slice(1, 12), total - 1, 1, total - 2, 2, 3, 4, 5, 6]) {
    if (i === undefined || rows.includes(i)) continue;
    const next = [...rows.filter((x) => x !== null), i].sort((x, y) => x - y).flatMap((x, n, list) => (n && x !== list[n - 1] + 1 ? [null, x] : [x]));
    if (next.length <= room) rows = next;
  }
  return rows;
}

function flowSay(t, input, output, last) {
  const n = (x) => x.toLocaleString();
  const drop = `${n(input)}줄\u00a0→\u00a0${n(output)}줄`;
  const word = t.word || '';
  if (t.code && t.err && !t.out) return `${ticks(t.name)}의 결과 대신 오류가 나왔어요. ${t.errTo === 'pipe' ? '`2>&1`이 오류 글도 다음 명령으로 넘겨줘요.' : last ? '' : '오류 글은 파이프를 타지 않아서, 다음 명령에는 넘어간 글이 없어요.'}`;
  const { how, near, not } = t.acts.find((a) => a.k === 'lines') || {};
  if (t.bytes) return `${josa(t.name, '은', '는')} 줄 대신 바이트 수를 세어서 필요한 만큼만 골라요.`;
  switch (t.name) {
    case 'cat': return '`cat`이 처음부터 끝까지 모두 읽어요.';
    case 'less': return '`less`는 한 화면씩 끊어서 보여줘요.';
    case 'head': return `\`head\`는 맨 위에서부터 필요한 만큼만 골라요. ${drop}`;
    case 'tail': return `\`tail\`은 맨 아래쪽 줄만 남겨요. ${drop}`;
    case 'grep': return how === 'c' ? `${josa(word, '이', '가')} ${not ? '없는' : '들어 있는'} 줄이 몇 개인지 세요.` : how === 'l' || how === 'L' ? `${josa(word, '이', '가')} ${how === 'l' ? '들어 있는' : '없는'} 파일의 이름만 내보내요.`
      : how === 'q' ? `${josa(word, '이', '가')} 들어 있는지 확인만 하고 아무것도 내보내지 않아요.` : how === 'o' ? `${josa(word, '을', '를')} 찾아서 그 글자만 내보내요.`
      : `한 줄씩 확인해서 ${josa(word, '이', '가')} ${how === 'v' ? '없는' : '들어 있는'} ${near ? '줄과 그 둘레의 줄을' : '줄만'} 통과시켜요. ${drop}`;
    case 'wc': return t.kinds.join() === 'l' ? `들어온 줄을 하나씩 세요. ${t.open ? OPEN_END : `모두 ${n(input)}줄이에요.`}` : `들어온 내용의 ${countsOf(t)}를 세요.`;
    case 'sort': return '줄을 순서대로 다시 늘어놓아요.';
    case 'echo': return '`echo`는 뒤에 적은 글자를 그대로 내보내요.';
    default: return `${ticks(t.name)}의 결과가 나와요.`;
  }
}

function flowScene(m, box, { pipe }) {
  const bare = (s) => chunks(s.replace(/\x1b\[[\d;]*m/g, '')).map(plain);
  const last = pipe.at(-1);
  const src = pipe[0].acts.find((k) => k.k === 'lines');
  const { sink } = last;
  const old = sink && sink.old ? bare(sink.old) : [];

  // 카드: 데이터가 머무는 곳. 파일 → (명령) → 중간 결과 → (명령) → 화면이나 파일
  const cards = [];
  if (src && (src.paths[0] || src.lines.length)) {
    const [path] = src.paths;
    cards.push({ kind: 'file', path: src.paths.length === 1 && path, name: !path ? '키보드 입력' : src.paths.length > 1 ? `파일 ${src.paths.length}개` : nameOf(path), art: path ? fileArt(nameOf(path), false, 18) : icon('screen', 15), lines: src.lines });
  }
  pipe.forEach((t, i) => cards.push(i < pipe.length - 1 ? { kind: 'mid', name: '중간 결과', art: icon('motion', 15), lines: bare(t.piped) }
    : { kind: sink ? 'file to' : 'screen', path: sink && sink.path, name: sink ? nameOf(sink.path) : '화면', art: sink ? fileArt(nameOf(sink.path), false, 18) : icon('screen', 15), lines: bare(t.put) }));

  const big = !sink && last.name === 'wc' && cards.at(-1).lines.length === 1; // 숫자 하나는 크게 보여준다
  let spare = Math.max(cards.length * 2, Math.floor((box.clientHeight - 16 - pipe.length * 46 - cards.length * 41) / 20) - (big ? 2 : 0));
  const paged = last.name === 'less' && !last.out && cards.length === 2; // less는 한 화면만 띄워 두고 기다린다
  if (paged) cards[1].lines = src.lines.slice(0, Math.max(1, Math.min(8, Math.floor(spare / 2) - 1)));
  // 무대에 들어가는 줄 수를 카드에 나눈다. 결과가 잘리지 않도록 뒤쪽 카드부터 한 줄씩 준다
  const want = cards.map((c, k) => Math.max(1, Math.min(10, c.lines.length + (k === cards.length - 1 ? old.length : 0))));
  const rooms = cards.map(() => 0);
  while (spare > 0 && rooms.some((r, k) => r < want[k])) for (let k = cards.length - 1; k >= 0; k--) if (spare > 0 && rooms[k] < want[k]) { rooms[k]++; spare--; }
  const watch = pipe[0].name === 'tail' && pipe[0].argv.some((x) => /^-\w*f|^--follow/i.test(x));
  const inputs = cards.length > pipe.length ? cards.slice(0, -1) : [null, ...cards.slice(0, -1)];
  const flow = box.appendChild(el('<div class="flow"></div>'));
  const row = (text, i, re) => `<div class="ln" data-i="${i}">${re ? esc(text).replace(new RegExp(re.source, re.flags), (x) => (x ? `<mark>${x}</mark>` : x)) : esc(text) || '&nbsp;'}</div>`;
  cards.forEach((c, k) => {
    const t = pipe[inputs.indexOf(c)]; // 이 카드를 읽는 명령
    c.act = t && t.acts.find((x) => x.k === 'lines');
    if (paged && !k) c.act = { ...c.act, keep: cards[1].lines.map((_, i) => i) };
    c.rows = pickLines(c.lines.length, c.act && c.act.keep, rooms[k]);
    const past = k === cards.length - 1 && sink ? old.slice(-Math.max(1, rooms[k] - c.rows.length)) : [];
    if (k || !inputs[0]) {
      const by = pipe[k - (inputs[0] ? 1 : 0)];
      const text = by.words.map((w) => w.raw).join(' ');
      flow.append(c.pipe = el(`<div class="fp"><span class="badge"><b>${esc(text.length > 38 ? text.slice(0, 37) + '…' : text)}</b></span></div>`));
    }
    flow.append(c.el = el(`<div class="fc ${c.kind} ${big && k === cards.length - 1 ? 'big' : ''}" ${c.path ? `tabindex="0" role="button" data-p="${esc(c.path)}"` : ''}><header>${c.art}<b>${esc(c.name)}</b>${c.kind === 'mid' ? '<small>화면에는 안 보여요</small>' : ''}<em>${paged && k ? '한 화면' : `<span>${k ? 0 : c.lines.length.toLocaleString()}</span>줄`}</em></header>
      <div class="fl">${past.map((x) => `<div class="ln old">${esc(x)}</div>`).join('')}${c.rows.map((i) => (i === null ? '<div class="ln gap">⋯</div>' : row(c.lines[i], i, c.act && c.act.re))).join('') || '<div class="ln gap none">(내용 없음)</div>'}</div></div>`));
    c.total = $('em span', c.el);
    if (k || !inputs[0]) { c.el.classList.add('wait'); $$('.ln:not(.old)', c.el).forEach((x) => { x.style.opacity = 0; }); }
    if (k === cards.length - 1 && old.length) { c.total.textContent = old.length.toLocaleString(); c.el.classList.remove('wait'); }
  });

  /* 앞 카드의 줄이 파이프를 지나 다음 카드에 쌓인다. */
  const pour = async (from, to) => {
    to.el.classList.remove('wait');
    const keep = from && from.act && from.act.keep;
    const total = to.lines.length + (sink && sink.how === '>>' && to === cards.at(-1) ? old.length : 0);
    if (to.total) m.count(to.total, Number(to.total.textContent.replace(/,/g, '')) || 0, total, 700);
    await Promise.all($$('.ln:not(.old)', to.el).map(async (node, i) => {
      const text = to.lines[node.dataset.i];
      const index = keep && keep.length === to.lines.length ? keep[node.dataset.i] : from ? from.lines.indexOf(text) : -1;
      const home = from && $(`.ln[data-i="${index}"]`, from.el);
      if (home) await m.fly(home, node, { delay: i * 90, lift: 0, ms: 700 });
      else await m.rest(260 + i * 60);
      await m.to(node, [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], 200);
      node.removeAttribute('style'); // 다음 명령이 이 줄을 흐리게 할 수 있게
    }));
  };

  const steps = [];
  if (inputs[0]) {
    const [c] = cards;
    steps.push({ say: src.paths.length > 1 ? `파일 ${src.paths.length}개에 모두 ${c.lines.length.toLocaleString()}줄이 들어 있어요.` : `${ticks(c.name)}에는 ${c.lines.length.toLocaleString()}줄이 들어 있어요.`, run: () => m.pop(c.el), commit: !sink }); // 읽을 때는 파일을 여는 순간 메모장도 함께 열린다
  }
  pipe.forEach((t, i) => {
    const from = inputs[i];
    const to = cards[cards.indexOf(from) + 1];
    const isLast = i === pipe.length - 1;
    steps.push({
      say: flowSay(t, from ? from.lines.length : 0, to.lines.length, isLast),
      run: async () => {
        await m.pop($('.badge', to.pipe));
        const keep = from && from.act && from.act.keep;
        for (const node of from ? $$('.ln', from.el) : []) {
          node.classList.add('scan');
          await m.rest(110);
          node.classList.remove('scan');
          node.classList.add(keep && !keep.includes(Number(node.dataset.i)) ? 'drop' : 'keep');
        }
        if (!isLast) await pour(from, to);
      },
    });
    if (!isLast) return;
    const f = ticks(to.name);
    steps.push({
      say: paged ? '한 화면만 띄워 두고 기다려요. Space를 누르면 다음 화면, `q`를 누르면 끝나요.'
        : watch && pipe.length === 1 ? `지금까지 쌓인 마지막 ${to.lines.length}줄이 먼저 나와요.`
        : sink?.hole ? '`/dev/null`은 받은 글을 모두 버리는 특별한 파일이에요. 그래서 화면에도 파일에도 남지 않아요.'
        : !sink ? (pipe.length > 1 ? '화면에는 마지막 결과만 나와요.' : t.out ? '화면에 나왔어요. 읽기만 했으니 파일은 그대로예요.' : '나올 내용이 없어서 화면도 비어 있어요.')
        : sink.how === '>>' ? `\`>>\`는 ${f}의 원래 내용을 두고 맨 끝에 이어 붙여요.`
        : old.length ? `\`>\`는 ${josa(to.name, '을', '를')} 먼저 비우고 새로 써요. 원래 있던 ${old.length}줄은 사라졌어요.` : `\`>\`가 결과를 화면 대신 ${f}에 담아요.`,
      run: async () => {
        if (sink && sink.how === '>') {
          const gone = $$('.old', to.el);
          await Promise.all(gone.map((x, k) => m.to(x, [{ opacity: 1, transform: 'none', height: '20px' }, { opacity: 0, transform: 'translateX(26px)', height: '20px' }, { opacity: 0, transform: 'translateX(26px)', height: '0px' }], 620, { delay: k * 70 })));
          if (gone.length) to.total.textContent = '0';
        }
        await pour(from, to);
        if (sink) $$('.ln:not(.old)', to.el).forEach((x) => x.classList.add('fresh'));
        if (to.big) await m.pulse($('.fl', to.el));
      },
      commit: true,
    });
  });
  if (watch) steps.push({
    say: `파일 끝에 새 줄이 쌓이면 ${pipe.length > 1 ? '똑같이 걸러서' : '화면에도 바로'} 보여줘요. 멈추려면 Ctrl+C를 누르세요.`,
    run: async () => {
      const [file, screen] = cards;
      const [from, to] = (pipe.length > 1 ? [file] : cards).map((c, k) => { // 윗줄이 밀려나고 맨 아래에 새 줄이 붙는다
        const list = $('.fl', c.el);
        if (list.children.length >= rooms[k]) ($('.gap + .ln', list) || list.firstElementChild).remove();
        return list.appendChild(el('<div class="ln fresh">새로 쌓인 줄</div>'));
      });
      if (to) to.style.opacity = 0;
      file.total.textContent = (file.lines.length + 1).toLocaleString();
      await m.pop(from);
      if (!to) return;
      await m.fly(from, to, { lift: 0, ms: 700 });
      screen.total.textContent = screen.lines.length + 1;
      await m.fade(to, 1, 160);
    },
  });
  return steps;
}

/* ── 권한 ────────────────────────────────────────────────── */

const ROLES = [['u', '소유자', 6], ['g', '그룹', 3], ['o', '그 외', 0]];

function permCard({ path, dir, own, grp, mode }) {
  const letters = ROLES.map(([k, , at]) => `<b class="${k}">${rwx(mode >> at)}</b>`).join('');
  const rows = ROLES.map(([k, label, at]) => `<div class="pr ${k}"><span class="pw">${label}<b>${esc({ u: own, g: grp, o: '나머지 모두' }[k])}</b></span>${[4, 2, 1].map((v) => `<span class="bit ${(mode >> at) & v ? 'on' : ''}" data-v="${v}">${{ 4: 'r', 2: 'w', 1: 'x' }[v]}</span>`).join('')}<span class="sum">${(mode >> at) & 7}</span></div>`).join('');
  return el(`<div class="perm"><header tabindex="0" role="button" data-p="${esc(path)}">${fileArt(nameOf(path), dir, 30)}<b>${esc(nameOf(path))}</b><code><i>${dir ? 'd' : '-'}</i>${letters}</code></header>
    <div class="pr head"><span></span><span>읽기<em>4</em></span><span>쓰기<em>2</em></span><span>실행<em>1</em></span><span>합계</span></div>${rows}</div>`);
}

function permScene(m, box, { t, title, kind }) {
  const act = (k) => t.acts.find((x) => x.k === k);
  const wrap = box.appendChild(el('<div class="center"></div>'));

  if (kind === 'list') return listPerm(m, wrap, t);
  const it = kind === 'deny' ? t.why.act : act('mode') || act('own');
  const card = wrap.appendChild(permCard({ ...it, ...(it.k === 'own' ? it.a : {}), mode: it.a?.toFixed ? it.a : it.mode }));
  const line = (k) => $(`.pr.${k}`, card);

  if (it.k === 'mode') {
    const digits = (n) => ROLES.map(([, , at]) => (n >> at) & 7).join('');
    return [
      { say: `지금 권한은 ${josa(digits(it.a), '이에요', '예요')}. 켜진 칸의 숫자를 가로로 더한 값이에요.`, run: () => m.pop(card) },
      {
        say: it.a === it.b ? '이미 같은 권한이라 바뀐 칸이 없어요.' : `칸을 하나씩 바꿔서 ${josa(digits(it.b), '으로', '로')} 만들어요.`,
        run: async () => {
          for (const [k, , at] of ROLES) {
            const [x, y] = [(it.a >> at) & 7, (it.b >> at) & 7];
            line(k).classList.add('now');
            for (const v of [4, 2, 1]) {
              if ((x & v) === (y & v)) continue;
              const bit = $(`[data-v="${v}"]`, line(k));
              await m.to(bit, [{ transform: 'none' }, { transform: 'rotateY(90deg)' }], 130);
              bit.classList.toggle('on', !!(y & v));
              bit.classList.add('chg');
              await m.to(bit, [{ transform: 'rotateY(90deg)' }, { transform: 'none' }], 200, { ease: SPRING });
            }
            $('.sum', line(k)).textContent = y;
            $(`code .${k}`, card).textContent = rwx(y);
            if (x !== y) await m.pulse($('.sum', line(k)), 300);
            await m.rest(160);
            line(k).classList.remove('now');
          }
        },
        commit: true,
      },
      { say: `이제 할 수 있는 일은 이래요. 소유자 **${canList(it.b >> 6)}** / 그룹 **${canList(it.b >> 3)}** / 그 외 **${canList(it.b)}**`, run: () => m.pulse($('code', card)) },
    ];
  }

  if (it.k === 'own') {
    const swap = async (k, text) => {
      const node = $('.pw b', line(k));
      if (node.textContent === text) return;
      line(k).classList.add('now');
      await m.to(node, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-10px)' }], 220);
      node.textContent = text;
      node.classList.add('chg');
      await m.to(node, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 320, { ease: SPRING });
    };
    return [
      { say: `지금 소유자는 ${ticks(it.a.own)}, 그룹은 ${josa(it.a.grp, '이에요', '예요')}.`, run: () => m.pop(card) },
      { say: `이름표를 바꿔서 소유자는 ${ticks(it.b.own)}, 그룹은 ${josa(it.b.grp, '으로', '로')} 정해요.`, run: async () => { await swap('u', it.b.own); await swap('g', it.b.grp); }, commit: true },
      { say: `권한 칸은 그대로예요. 이제 ${ticks(it.b.grp)} 그룹에 속한 사람에게 가운데 줄이 적용돼요.`, run: () => m.pulse(line('g')) },
    ];
  }

  // 막힌 이유: 위 칸부터 확인해서 처음 해당하는 한 칸만 본다
  const me = el(`<div class="me">${art('penguin', 34, 37)}<span>${esc(it.who.name)}<em>속한 그룹: ${esc(it.who.groups.join(', '))}</em></span></div>`);
  wrap.prepend(me);
  const ask = (k, ok) => async () => {
    line(k).classList.add('now');
    const stamp = $('.pw', line(k)).appendChild(el(`<i class="${ok ? 'yes' : 'no'}">${icon(ok ? 'check' : 'x', 13)}</i>`));
    await m.pop(stamp);
    if (!ok) line(k).classList.replace('now', 'skip');
  };
  const aim = it.bit === 1 && it.dir ? `${ticks(nameOf(it.path))}에 들어가려고` : josa(nameOf(it.path), '을', '를') + { 4: ' 읽으려고', 2: ' 바꾸려고', 1: ' 실행하려고' }[it.bit];
  const steps = [
    { say: `${ticks(it.who.name)} 계정이 ${aim} 해요. 어느 칸에 해당하는지 위에서부터 확인해요.`, run: async () => { await Promise.all([m.pop(me), m.pop(card, 120)]); } },
    { say: it.role === 'u' ? '소유자가 맞아요. 소유자 칸만 봐요.' : `소유자는 ${josa(it.own, '이에요', '예요')}. 내가 아니니 다음 칸으로 가요.`, run: ask('u', it.role === 'u') },
  ];
  if (it.role !== 'u') steps.push({ say: it.role === 'g' ? `${ticks(it.grp)} 그룹에 속해 있어요. 그룹 칸만 봐요.` : `${ticks(it.grp)} 그룹에 속해 있지 않아요. 그래서 ‘그 외’ 칸을 봐요.`, run: ask('g', it.role === 'g') });
  steps.push({
    say: `그 칸의 **${{ 4: '읽기(r)', 2: '쓰기(w)', 1: '실행(x)' }[it.bit]}**가 꺼져 있어서 막혔어요. 고장이 아니라 잠겨 있는 거예요.`,
    run: async () => {
      line(it.role).classList.add('now');
      const bit = $(`[data-v="${it.bit}"]`, line(it.role));
      bit.classList.add('bad');
      await m.shake(bit);
    },
    commit: true,
  });
  return steps;
}

/* ls -l 의 권한 글자 읽는 법 */
function listPerm(m, wrap, t) {
  const rows = t.out.replace(/\x1b\[[\d;]*m/g, '').split('\n').map((l) => /^([-d])(...)(...)(...) +\d+ (\S+) +(\S+) .*? [A-Z][a-z]{2} +\d+ +[\d:]+ (.+)$/.exec(l)).filter((r) => r && !/^\.\.?$/.test(r[7])).slice(0, 6);
  const { path: dir, one } = t.acts.find((x) => x.k === 'list');
  const table = wrap.appendChild(el(`<div class="lp"><div class="lr head"><span></span><span class="k">종류</span><span class="u">소유자</span><span class="g">그룹</span><span class="o">그 외</span><span class="n">소유자 · 그룹</span></div>${rows.map(([, d, u, g, o, own, grp, name]) => (
    `<div class="lr" tabindex="0" role="button" data-p="${esc(one ? dir : joinOf(dir, name))}"><span>${fileArt(name, d === 'd', 20)}<b>${esc(name)}</b></span><code class="k">${d}</code><code class="u">${u}</code><code class="g">${g}</code><code class="o">${o}</code><span class="n">${esc(own)} · ${esc(grp)}</span></div>`)).join('')}</div>`));
  const light = (...keys) => () => { table.dataset.on = keys.join(' '); return Promise.all(keys.flatMap((k) => $$(`.lr:not(.head) .${k}`, table)).map((x) => m.pulse(x))); };
  return [
    { say: '`ls -l`의 맨 앞 열 글자는 권한이에요. 끊어서 읽어 볼게요.', run: () => m.pop(table) },
    { say: '첫 글자는 종류예요. `-`는 파일, `d`는 폴더(디렉터리)예요.', run: light('k') },
    { say: '그다음 세 글자는 **소유자**가 할 수 있는 일이에요. `r` 읽기, `w` 쓰기, `x` 실행, `-`는 꺼져 있다는 뜻이에요.', run: light('u') },
    { say: '가운데 세 글자는 **그룹**, 마지막 세 글자는 **그 외 사용자**의 권한이에요.', run: light('g', 'o') },
    { say: '뒤에 나오는 두 이름이 소유자와 그룹이에요. 나는 어느 칸에 해당할까요?', run: light('n') },
  ];
}

/* ── 서버, 계정, 용량, 모르는 명령 ───────────────────────── */

/* 내 PC에서 어느 서버까지 이어져 있는지. path는 거쳐 온 서버들 */
function hostScene(m, box, { t, hosts, path, was, pc }) {
  const list = pc ? hosts : [path.at(-1)];
  const wrap = box.appendChild(el(`<div class="hosts"><svg class="wires"></svg>${pc ? `<div class="pc">${art('laptop', 92, 69)}<b>${pc}</b></div>` : ''}<div class="racks">${list.map((h) => `<div class="rack ${serverOf(h)}" data-h="${h}">${art('rack', 62, 67)}<b>${h}</b><em>${SERVER[serverOf(h)] || (pc ? '리눅스 서버' : '이 컴퓨터')}</em></div>`).join('')}</div><div class="tty"><em>화면 출력</em><span></span></div></div>`));
  const svg = $('.wires', wrap);
  const anchor = (h, side) => {
    const r = m.rect(h === null ? $('.pc .art', wrap) : $(`[data-h="${h}"]`, wrap));
    return { x: r.x + r.w / 2, y: side === 'top' ? r.y : r.y + r.h };
  };
  const wire = (from, to) => {
    const A = anchor(from, 'bottom');
    const B = anchor(to, from === null ? 'top' : 'bottom');
    const d = from === null ? `M${A.x} ${A.y}C${A.x} ${(A.y + B.y) / 2} ${B.x} ${(A.y + B.y) / 2} ${B.x} ${B.y}` : `M${A.x} ${A.y}C${A.x} ${A.y + 62} ${B.x} ${B.y + 62} ${B.x} ${B.y}`;
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('d', d);
    line.setAttribute('pathLength', 1);
    return svg.appendChild(line);
  };
  const links = (p) => (pc ? p.map((h, i) => wire(i ? p[i - 1] : null, h)) : []);
  const now = path.at(-1) || pc; // 접속한 서버가 없으면 내 컴퓨터(맥)
  const seat = () => $(`[data-h="${now}"]`, wrap) || $('.pc', wrap);
  const light = (h) => $$('.rack', wrap).forEach((r) => r.classList.toggle('on', r.dataset.h === h));
  const go = t && t.acts.find((k) => k.k === 'ssh');
  const lines = links(go && !go.back ? path : go ? was : path);
  lines.slice(0, go && !go.back ? -1 : undefined).forEach((l) => m.arrow(l, { ms: 0 }));
  light(go ? was.at(-1) : now);

  if (go && !go.back) {
    lines.at(-1).style.strokeDashoffset = 1;
    return [
      { say: `${ticks(go.from)}에서 ${josa(go.to, '으로', '로')} 접속을 요청해요.`, run: () => m.arrow(lines.at(-1), { ms: 900 }) },
      { say: `연결됐어요. 이제부터 입력하는 명령은 **${now}**에서 실행돼요.`, run: () => { light(now); return m.pulse(seat()); }, commit: true },
    ];
  }
  if (go) {
    return [
      { say: `${josa(go.from, '과의', '와의')} 연결을 끝내요. 서버가 꺼지는 것은 아니에요.`, run: () => Promise.all([m.fade(lines.at(-1).tip, 0), m.to(lines.at(-1), [{ strokeDashoffset: 0.05 }, { strokeDashoffset: 1 }], 700)]) },
      { say: `원래 있던 ${josa(now, '으로', '로')} 돌아왔어요.`, run: () => { light(now); return m.pulse(seat()); }, commit: true },
    ];
  }
  if (!t && !path.length) return [{ say: '지금은 내 컴퓨터예요. 서버에 접속하지 않아서 명령은 이 컴퓨터에서 실행돼요.' }];
  if (!t) return [{ say: `지금 연결된 곳은 ${josa(now, '이에요', '예요')}. 명령은 내 컴퓨터가 아니라 이 서버에서 실행돼요.` }];
  const os = t.acts.find((k) => k.k === 'os');
  return [
    { say: lines.length ? `${pc}에서 입력한 명령이 연결을 타고 서버로 가요.` : `이 컴퓨터에게 ${os ? '운영체제 ' : ''}이름을 물어봐요.`, run: async () => { for (const l of lines) await m.arrow(l, { ms: 600 }); await m.pulse(seat()); } },
    { say: os ? `운영체제는 ${josa(os.name, '이에요', '예요')}. ${os.name === 'Linux' ? '리눅스' : '맥'} 문법으로 명령을 읽어요.` : `명령을 실행한 컴퓨터는 ${josa(now, '이에요', '예요')}.`,
      run: async () => { const w = $('.tty span', wrap).appendChild(el(`<b>${esc(plain(t.out))}</b>`)); w.style.opacity = 0; await m.fly($('b', seat()), w, { lift: 6 }); await m.fade(w, 1, 120); } },
  ];
}

function whoScene(m, box, { t }) {
  const { name, groups } = t.acts.find((k) => k.k === 'who');
  const card = box.appendChild(el(`<div class="center"><div class="badge-card"><i></i>${art('penguin', 74, 80)}<b>${esc(name)}</b><p>${groups.map((g) => `<span>${esc(g)}</span>`).join('')}</p></div></div>`));
  return [
    { say: `지금 일하고 있는 계정은 ${josa(name, '이에요', '예요')}.`, run: () => m.pop($('.badge-card', card)) },
    { say: name === 'root' ? '`root`는 모든 일을 할 수 있는 관리자 계정이에요. 그만큼 조심해야 해요.' : `속한 그룹은 ${[...groups.slice(0, -1).map(ticks), josa(groups.at(-1), '이에요', '예요')].join(', ')}. 파일을 열 수 있는지는 이 이름표로 판단해요.`, run: () => Promise.all($$('p span', card).map((x, i) => m.pop(x, i * 110))) },
  ];
}

function barScene(m, box, { t }) {
  const df = t.acts.find((k) => k.k === 'df');
  const rows = df ? df.rows.map((d) => ({ name: d.at, value: d.pct, text: `${human(d.size)} 중 ${human(d.used)}`, tag: d.pct + '%' }))
    : t.acts.find((k) => k.k === 'du').rows.slice(-8).map((r) => ({ name: r.path, size: r.size, tag: human(r.size) }));
  const top = Math.max(...rows.map((r) => r.size || 0));
  const max = df ? Math.max(...rows.map((r) => r.value)) : top;
  const hot = (r) => (df ? r.value === max && max >= 80 : r.size === top && rows.length > 1);
  const list = box.appendChild(el(`<div class="center"><div class="bars">${rows.map((r) => `<div class="gauge ${hot(r) ? 'hot' : ''}"><p><b>${esc(r.name)}</b><span>${r.text || ''}</span><em>${r.tag}</em></p><div><i></i></div></div>`).join('')}</div></div>`));
  const most = rows.find(hot);
  return [
    { say: df ? '디스크마다 얼마나 찼는지 막대로 보면 이래요.' : '차지하는 크기를 막대로 비교해 볼게요.', run: async () => { await m.fade($('.bars', list)); await Promise.all($$('.gauge i', list).map((bar, i) => m.to(bar, [{ width: '0%' }, { width: Math.max(0.8, df ? rows[i].value : (rows[i].size / top) * 100) + '%' }], 900, { delay: i * 110 }))); } },
    ...(most ? [{ say: df ? `${josa(most.name, '이', '가')} ${most.tag}로 가장 많이 찼어요. 어떤 폴더가 큰지 찾아볼 차례예요.` : `${josa(most.name, '이', '가')} ${most.tag}로 가장 커요. 다음에는 이 안을 재 보세요.`, run: () => m.pulse($('.hot', list)) }] : []),
  ];
}

function wordScene(m, box, { t, title }) {
  const near = guess(t.name);
  const names = Object.keys(CMDS);
  const wrap = box.appendChild(el(`<div class="center"><div class="word"><code class="ask">${esc(t.name.slice(0, 24))}</code><div class="dict">${names.map((n) => `<code data-n="${n}">${n}</code>`).join('')}</div></div></div>`));
  const word = $('.ask', wrap);
  return [
    { say: '맨 앞 단어는 명령 이름이에요. 셸이 아는 명령 중에 있는지 찾아봐요.', run: async () => { await m.pop(word); for (const x of $$('.dict code', wrap)) { x.classList.add('scan'); await m.rest(34); x.classList.remove('scan'); } } },
    { say: near ? `${josa(t.name, '이라는', '라는')} 명령은 없어요. 혹시 ${josa(near, '을', '를')} 치려고 했나요?` : title, run: async () => { word.classList.add('bad'); await m.shake(word); if (near) { const x = $(`[data-n="${near}"]`, wrap); x.classList.add('hit'); await m.pulse(x); } } },
  ];
}

/* ── 어떤 장면을 보여줄지 고르기 ─────────────────────────── */

const FLOW = ['cat', 'head', 'tail', 'less', 'grep', 'wc', 'sort', 'echo'];

/* 파이프라인 하나에 어울리는 장면. null이면 화면을 바꾸지 않는다(clear, history 등). */
function sceneKind(pipe) {
  const t = pipe.at(-1);
  const bad = pipe.find((x) => x.code && x.err);
  if (t.help) return null;
  if (bad) {
    if (bad.unknown) return 'word';
    if (bad.why?.act?.k === 'deny') return 'deny';
    if (!pipe.some((x) => x.acts.some((k) => k.k === 'lines'))) return 'tree';
  }
  if (pipe.length > 1 || t.sink || t.from || FLOW.includes(t.name)) return t.sim || !t.name ? null : 'flow';
  if (t.acts.some((k) => k.k === 'mode' || k.k === 'own')) return 'perm';
  if (t.acts.some((k) => k.k === 'list' && k.long) && /^[-d][rwx-]{9}/m.test(t.out.replace(/\x1b\[[\d;]*m/g, ''))) return 'list';
  if (t.acts.some((k) => k.k === 'df' || k.k === 'du')) return 'bar';
  if (t.acts.some((k) => ['ssh', 'host', 'os'].includes(k.k))) return 'host';
  if (t.acts.some((k) => k.k === 'who')) return 'who';
  if (['pwd', 'cd', 'ls', 'mkdir', 'touch', 'cp', 'mv', 'rm', 'rmdir', 'find'].includes(t.name) || t.acts.some((k) => k.k === 'run')) return t.sim ? null : 'tree';
  return null;
}

/* 실행 결과 → 재생할 장면들. ctx = { target 미션의 목표 경로, title 해설 제목, was 명령 전에 접속해 있던 서버, 나머지는 app.js의 net() } */
function scenesOf(res, ctx) {
  return res.pipes.slice(-3).map((pipe) => {
    const kind = sceneKind(pipe);
    const bad = pipe.find((x) => x.code && x.err);
    const t = kind === 'deny' || kind === 'word' || (kind === 'tree' && bad) ? bad : pipe.at(-1);
    const data = { ...ctx, pipe, a: pipe.a, b: pipe.b, t, kind };
    const scene = { tree: treeScene, flow: flowScene, perm: permScene, list: permScene, deny: permScene, bar: barScene, host: hostScene, who: whoScene, word: wordScene }[kind];
    return scene && ((m, box) => scene(m, box, data));
  }).filter(Boolean);
}
