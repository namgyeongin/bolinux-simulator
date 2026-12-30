'use strict';
/* 화면을 만드는 작은 도구 */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* HTML 글에서 요소 하나를 만든다. 파일 이름이나 입력한 글자는 반드시 esc()나 rich()를 거쳐서 넣는다. */
function el(html) {
  const box = document.createElement('template');
  box.innerHTML = html.trim();
  return box.content.firstElementChild;
}

/* 학습 글에서 쓰는 세 가지 표시만 꾸민다: `코드` **강조** *영어 원말* */
function rich(text) {
  const codes = [];
  return esc(text)
    .replace(/`([^`]+)`/g, (_, code) => `\u0001${codes.push(code) - 1}\u0002`)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.+?)\*/g, '<i>$1</i>')
    .replace(/\u0001(\d+)\u0002/g, (_, i) => `<code>${codes[i].replace(/\S+/g, (w) => (w.length < 24 ? `<u>${w}</u>` : w))}</code>`); // -h나 rw-r--r--가 줄 끝에서 쪼개지지 않게
}
