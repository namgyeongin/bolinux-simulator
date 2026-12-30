# 리눅스 CLI 실습 시뮬레이터

리눅스 명령어를 입력하면 바로 옆에서 그 동작을 눈으로 확인하는 웹앱입니다. 무엇을 왜 만드는지는 [기획서.md](기획서.md)에 있습니다.

## 여는 방법

`index.html`을 더블클릭하면 브라우저에서 바로 열립니다. 설치, 빌드, 인터넷 연결이 필요 없습니다. 편집기나 채팅 앱의 미리보기는 스크립트를 실행하지 않을 수 있으니 Chrome이나 Edge로 여세요.

웹에 올릴 때는 `index.html`과 `css`, `js`, `fonts` 폴더를 그대로 올리면 됩니다.

모든 명령은 브라우저 안의 가상 환경에서만 동작하며, 실제 컴퓨터의 파일은 건드리지 않습니다. 진행 기록은 그 브라우저에만 저장됩니다.

## 실습 구성

| 과정 | 화면 | 내용 |
|---|---|---|
| 기초 실습 | 우분투 터미널 + Windows 탐색기 | 1~7단계와 종합 미션. 처음이라면 여기부터 |
| 개발자용 | VS Code로 개발 서버에 접속 | 프로젝트 준비, 코드 검색, 스크립트 실행, 빌드 결과물 정리 |
| 운영자용 | MobaXterm으로 운영·개발·테스트 서버에 접속 | 접속 서버 확인, 로그 분석, 디스크 용량, 권한 안에서 변경 |

과정마다 목표 없이 실험하는 **자유 실습**이 있습니다. 터미널에 `help`를 입력하면 쓸 수 있는 명령이 나옵니다.

## 파일 구조

```text
index.html
css/  app.css 전체 배치와 가이드 · screens.css 터미널, 탐색기, VS Code, MobaXterm · motion.css 모션그래픽
js/
  fs.js          가상 파일 시스템과 권한
  shell.js       입력한 줄을 해석하고 실행
  commands.js    명령어
  coach.js       실행 결과의 한국어 해설
  lesson.js      시작 상태와 채점
  courses/       실습 문제 (basic, dev, ops)
  dom.js, icons.js            화면 도구와 그림
  terminal.js, gui.js         터미널, 탐색기 화면
  motion.js                   모션그래픽
  app.js                      홈과 실습 화면을 연결
tests/           엔진과 모든 문제의 자동 검사
```

명령을 실행하면 엔진이 "어떤 경로를 거쳐 무엇을 했는지"를 기록합니다. 모션그래픽, 탐색기, 해설, 채점은 모두 이 기록 하나만 읽습니다. 그래서 다시 보기를 눌러도 명령이 다시 실행되지 않습니다.

## 문제 추가하기

`js/courses/`의 파일에서 원하는 단원의 `steps`에 추가합니다. 쓸 수 있는 항목은 `js/courses/basic.js` 맨 위에 적혀 있습니다.

```js
{
  title: '사진만 골라서 옮기기',
  home: { downloads: { 'cat.jpg': 'jpg', 'todo.txt': '장보기\n' } },      // 시작할 때 홈 폴더에 있는 것
  story: '`photos` 폴더를 만들고 **사진만** 그리로 옮기세요.',
  goals: [{ t: '`photos` 폴더에 사진이 있다', ok: (x) => x.has('/home/user/photos/cat.jpg'), now: () => '아직 옮기지 않았어요' }],
  hints: ['폴더를 먼저 만드세요.', '`mkdir photos` 다음에 `mv downloads/cat.jpg photos/`를 입력하세요.'],
  answer: ['mkdir photos', 'mv downloads/*.jpg photos/'],
  after: '`*.jpg`는 `.jpg`로 끝나는 파일을 모두 고릅니다.',
}
```

`goals`는 결과를, `rules`는 풀이 방법을 확인합니다. 정답 문장과 비교하지 않으므로 다른 방법으로 풀어도 통과합니다.

## 검사하기

Node.js가 있다면 다음 명령으로 엔진과 모든 문제의 풀이를 검사합니다. 추가로 설치할 것은 없습니다.

```powershell
node tests/test.mjs
```

## 알아 둘 점

- 출력과 오류 문구는 GNU 도구를 실제로 실행한 결과에 맞췄습니다. 다만 `rm`, 권한 오류, 잘못된 옵션의 문구는 실행해 보지 않고 널리 알려진 문구를 따랐습니다.
- 지원하지 않는 명령이나 옵션을 쓰면 터미널에 **시뮬레이터 안내**가 나옵니다.
- 우분투, Windows, VS Code, MobaXterm 화면은 학습을 위해 비슷하게 그린 것이며 각 회사와 관련이 없습니다.
- 터미널 글꼴은 Canonical의 [Ubuntu Sans Mono](https://ubuntu.com/legal/font-licence)(Ubuntu Font Licence 1.0)입니다.
