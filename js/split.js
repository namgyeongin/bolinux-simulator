'use strict';
/* 화면 사이의 구분선
 * Windows의 스냅 구분선처럼, 끌면 맞닿은 두 화면의 크기가 함께 바뀐다.
 * 방향키로도 움직일 수 있고, 두 번 누르거나 Enter를 치면 처음 크기로 돌아간다. */

/* key 구분선 이름, sides 양옆에 있는 화면 이름, lie 가로로 누운 선인가 */
const cutEl = (key, sides, lie) => el(`<div class="cut cut-${key}" data-cut="${key}" role="separator" tabindex="0" aria-orientation="${lie ? 'horizontal' : 'vertical'}" aria-label="${sides} 크기 조절" title="끌어서 ${sides}의 크기를 바꿔요. 두 번 누르면 처음 크기로 돌아가요."></div>`);

/* box 안의 구분선을 모두 움직이게 한다.
 * find(key) → { pair: [앞 화면, 뒤 화면], min: [앞, 뒤 최소 크기], put(앞 크기, 뒤 크기) → { CSS 변수: 값 } }
 * moved(변수들)는 움직일 때마다, reset(key)은 처음 크기로 돌릴 때, done(마우스인가)은 놓았을 때 불린다. */
function dividers(box, { find, moved, reset, done }) {
  const cutOf = (e) => e.target.closest?.('.cut');
  const lying = (bar) => bar.getAttribute('aria-orientation') === 'horizontal';
  /* 구분선을 잡는다: 잡은 순간의 크기에서 by만큼 옮기는 함수를 돌려준다. */
  const grab = (bar) => {
    const { pair, min, put } = find(bar.dataset.cut);
    const [a, b] = pair.map((x) => x.getBoundingClientRect()[lying(bar) ? 'height' : 'width']);
    const tell = (n) => bar.setAttribute('aria-valuenow', Math.round((n / (a + b)) * 100));
    tell(a);
    return (by) => {
      const n = Math.max(min[0], Math.min(a + b - min[1], a + by));
      tell(n);
      moved(put(n, a + b - n));
    };
  };

  box.addEventListener('focusin', (e) => { if (cutOf(e)) grab(cutOf(e)); });
  box.addEventListener('pointerdown', (e) => {
    const bar = cutOf(e);
    if (!bar || e.button) return;
    const at = (x) => (lying(bar) ? x.clientY : x.clientX);
    const from = at(e);
    const move = grab(bar);
    const go = (x) => move(at(x) - from);
    bar.setPointerCapture(e.pointerId); // 손잡이 밖으로 나가도 놓을 때까지 따라온다
    bar.addEventListener('pointermove', go);
    bar.addEventListener('lostpointercapture', () => { bar.removeEventListener('pointermove', go); done(true); }, { once: true });
  });
  box.addEventListener('dblclick', (e) => { if (cutOf(e)) { reset(cutOf(e).dataset.cut); done(true); } });
  box.addEventListener('keydown', (e) => {
    const bar = cutOf(e);
    const by = bar && { ArrowLeft: -24, ArrowUp: -24, ArrowRight: 24, ArrowDown: 24 }[e.key];
    if (by) grab(bar)(by);
    else if (bar && e.key === 'Enter') reset(bar.dataset.cut);
    else return;
    e.preventDefault();
    done(false);
  });
}
