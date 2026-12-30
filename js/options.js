'use strict';
/* 옵션 사전
 * 명령마다 붙일 수 있는 옵션과 뜻. 명령의 실행, --help, 자유 실습의 명령어 안내판, 긁은 글자의 뜻이 모두 여기를 읽는다.
 * 리눅스는 각 명령의 --help와 man 문서를, 맥은 애플의 man 문서를 보고 적었다. 버전에 따라 없는 것은 아래의 ONLY_IF에 적는다.
 *
 * 한 줄에 하나씩, 뜻 앞은 두 칸 이상 띄운다:  글자 긴이름 =값의 예  뜻
 *   [=값]  긴 이름에 =로 붙여 적을 때만 값을 받는 옵션
 *   >      옵션은 아니지만 같은 자리에 적는 쓰임. cd .. 처럼 쓴다
 *   --     이 줄 아래의 옵션은 뜻만 알려 주고, 이 실습에서는 실행되지 않는다 */

const OPTIONS = {
  pwd: `
    L                     링크를 거쳐 왔다면 거쳐 온 경로 그대로 (원래 이렇게 나옴)
    P                     링크를 모두 풀어서 실제 경로로`,

  cd: `
    > ..                  한 단계 위 폴더로
    > ../..               두 단계 위 폴더로
    > ~                   내 홈 폴더로 (cd만 입력해도 같음)
    > -                   바로 전에 있던 폴더로
    > /                   맨 위 폴더로
    L                     링크를 거쳐 온 경로 그대로 이동 (원래 이렇게 움직임)
    P                     링크를 풀어서 실제 폴더로 이동
    --
    e                     실제 위치를 확인하지 못하면 실패로 알리기 (-P와 함께)`,

  ls: `
    l                     권한, 크기, 시각까지 자세히
    a all                 이름이 .으로 시작하는 숨김 항목까지
    A almost-all          . 과 .. 을 뺀 숨김 항목까지
    h human-readable      크기를 읽기 쉬운 단위로 (-l과 함께)
    t                     최근에 바뀐 순서로
    S                     큰 파일부터
    r reverse             순서를 거꾸로
    R recursive           하위 폴더까지 모두
    d directory           폴더 속이 아니라 폴더 자체를
    F classify            폴더 이름 뒤에 /, 실행 파일 뒤에 별표 표시
    p                     폴더 이름 뒤에 / 표시
    1                     한 줄에 하나씩
    m                     쉼표로 이어서
    C                     세로 방향으로 여러 칸에 나란히 (화면에서는 원래 이렇게 나옴)
    X                     확장자 순서로
    i inode               파일마다 붙은 고유 번호(inode)도 함께
    s size                디스크에서 차지하는 크기도 함께
    n numeric-uid-gid     자세히, 소유자와 그룹은 번호로
    --
    g                     소유자를 빼고 자세히
    o                     그룹을 빼고 자세히
    G no-group            자세한 목록에서 그룹 빼기
    v                     이름 속 숫자의 크기 순서로 (file2가 file10보다 먼저)
    c                     속성이 바뀐 시각을 기준으로
    u                     마지막으로 읽은 시각을 기준으로
    U                     정렬하지 않고 저장된 순서대로
    f                     정렬하지 않고 숨김 항목까지 모두
    x                     가로 방향으로 여러 칸에 나란히
    w width =80           한 줄의 폭 정하기
    T tabsize =4          탭의 폭 정하기
    k kibibytes           차지하는 크기를 1KB 단위로
    B ignore-backups      ~로 끝나는 백업 파일은 빼기
    I ignore ="*.log"     모양이 맞는 이름은 빼기
    L dereference         링크 대신 링크가 가리키는 원본의 정보를
    H dereference-command-line  명령에 직접 적은 링크만 원본의 정보를
    b escape              보이지 않는 글자를 \\n 같은 기호로
    q hide-control-chars  보이지 않는 글자를 ?로
    N literal             이름을 따옴표 없이 그대로
    Q quote-name          이름을 모두 큰따옴표로 감싸서
    D dired               Emacs 편집기가 읽기 좋은 모양으로
    Z context             보안 꼬리표(SELinux)도 함께
    color [=auto]         종류에 따라 색칠하기
    group-directories-first  폴더를 파일보다 먼저
    full-time             시각을 초보다 작은 단위까지 자세히
    time =ctime           어떤 시각을 쓸지 정하기 (속성이 바뀐 시각, 읽은 시각 등)
    time-style =long-iso  시각을 적는 모양 정하기
    sort =size            무엇을 기준으로 늘어놓을지 말로 정하기
    format =commas        늘어놓는 모양을 말로 정하기
    hide ="*.log"         모양이 맞는 이름은 숨기기 (-a를 붙이면 보임)
    author                자세한 목록에 만든 사람도 함께
    block-size =M         크기의 단위 정하기
    si                    크기를 1024 대신 1000씩 묶어서
    file-type             종류를 / 같은 기호로 표시 (실행 파일은 빼고)
    indicator-style =slash  종류를 표시하는 방법 정하기
    quoting-style =shell  이름에 따옴표를 붙이는 방법 정하기
    show-control-chars    보이지 않는 글자를 바꾸지 않고 그대로
    hyperlink [=auto]     이름을 누를 수 있는 링크로
    dereference-command-line-symlink-to-dir  명령에 직접 적은 링크가 폴더를 가리키면 그 폴더를
    zero                  줄바꿈 대신 빈 글자(NUL)로 끊어서`,

  mkdir: `
    p parents             중간 폴더까지 한 번에
    v verbose             한 일을 출력
    m mode =700           만들면서 권한까지 정하기
    --
    Z context             보안 꼬리표(SELinux)를 정해서`,

  touch: `
    c no-create           없는 파일은 만들지 않기
    --
    d date =2026-01-01T09:00:00  지금 대신 적은 시각으로
    t =202601010900       지금 대신 적은 시각으로 (연월일시분을 숫자로 이어서)
    r reference =memo.txt  다른 파일과 같은 시각으로
    a                     읽은 시각만 바꾸기
    m                     수정한 시각만 바꾸기
    h no-dereference      링크가 가리키는 파일 대신 링크 자체의 시각을
    f                     아무 효과 없음 (옛 명령과 맞추려고 남겨 둠)
    time =access          어떤 시각을 바꿀지 말로 정하기`,

  cp: `
    r recursive           폴더를 속까지 통째로
    R                     폴더를 속까지 통째로 (-r과 같음)
    a archive             폴더를 속까지, 권한과 시각도 그대로
    p                     권한과 시각을 유지
    i interactive         덮어쓰기 전에 물어보기
    n no-clobber          이미 있으면 덮어쓰지 않기
    u update              원본이 더 새것일 때만 덮어쓰기
    f force               막혀도 강제로
    v verbose             한 일을 출력
    --
    t target-directory =docs  도착할 폴더를 앞에 먼저 적기
    T no-target-directory  도착할 곳이 폴더여도 그 안에 넣지 않기
    b                     덮어쓰기 전에 원래 파일을 백업
    S suffix =.bak        백업 이름 뒤에 붙일 글자 정하기
    l link                내용을 복사하는 대신 같은 파일을 가리키는 이름(하드 링크) 만들기
    s symbolic-link       복사하는 대신 바로 가기 같은 링크 만들기
    L dereference         링크는 가리키는 원본을 복사
    P no-dereference      링크는 링크 그대로 복사
    d                     링크를 링크 그대로 두고 연결 관계도 유지
    H                     명령에 직접 적은 링크만 원본을 복사
    x one-file-system     다른 디스크로 넘어가지 않기
    Z                     보안 꼬리표(SELinux)를 도착할 곳에 맞추기
    context =CTX          보안 꼬리표(SELinux)를 직접 정하기
    backup [=numbered]    덮어쓰기 전에 원래 파일을 백업하고, 이름 짓는 방법 정하기
    preserve [=mode]      유지할 속성을 골라서 정하기
    no-preserve =mode     유지하지 않을 속성을 골라서 정하기
    parents               원본의 경로를 폴더째 옮겨 와서 복사
    attributes-only       내용은 빼고 권한 같은 속성만
    remove-destination    도착할 곳에 있던 파일을 먼저 지우고 복사
    strip-trailing-slashes  원본 이름 끝의 / 떼고 읽기
    copy-contents         특수 파일은 내용을 읽어서 복사
    reflink [=auto]       내용을 나누어 쓰는 방식으로 빠르게 복사
    sparse =auto          비어 있는 부분의 자리를 아껴서 복사`,

  mv: `
    i interactive         덮어쓰기 전에 물어보기
    n no-clobber          이미 있으면 덮어쓰지 않기 (건너뛴 것을 실패로 알리는지는 버전마다 다름)
    u update              원본이 더 새것일 때만 덮어쓰기
    f force               묻지 않고 덮어쓰기
    v verbose             한 일을 출력
    --
    t target-directory =docs  도착할 폴더를 앞에 먼저 적기
    T no-target-directory  도착할 곳이 폴더여도 그 안에 넣지 않기
    b                     덮어쓰기 전에 원래 파일을 백업
    S suffix =.bak        백업 이름 뒤에 붙일 글자 정하기
    Z context             보안 꼬리표(SELinux)를 도착할 곳에 맞추기
    backup [=numbered]    덮어쓰기 전에 원래 파일을 백업하고, 이름 짓는 방법 정하기
    strip-trailing-slashes  원본 이름 끝의 / 떼고 읽기`,

  rm: `
    r recursive           폴더를 속까지 모두
    R                     폴더를 속까지 모두 (-r과 같음)
    i interactive         지우기 전에 하나씩 물어보기
    f force               묻지 않고, 없어도 오류 없이
    d dir                 빈 폴더도 지우기
    v verbose             한 일을 출력
    --
    I                     세 개보다 많거나 폴더를 통째로 지울 때 한 번만 물어보기
    one-file-system       다른 디스크로 넘어가지 않기
    preserve-root [=all]  맨 위 폴더(/)는 지우지 않기 (원래 이렇게 움직임)
    no-preserve-root      맨 위 폴더(/)를 지키는 안전장치 끄기 (매우 위험)`,

  rmdir: `
    p parents             위쪽 폴더도 비었으면 함께
    v verbose             한 일을 출력
    --
    ignore-fail-on-non-empty  비어 있지 않아서 못 지운 것은 알리지 않기`,

  cat: `
    n number              줄 번호를 붙여서
    b number-nonblank     빈 줄은 빼고 줄 번호를 붙여서
    s squeeze-blank       이어진 빈 줄은 하나로 줄여서
    E show-ends           줄이 끝나는 곳에 $ 표시
    T show-tabs           탭을 ^I로 표시
    v show-nonprinting    보이지 않는 글자를 ^ 기호로 (한글도 기호로 바뀜)
    A show-all            보이지 않는 글자, 줄 끝, 탭을 모두 표시
    e                     보이지 않는 글자와 줄 끝($)을 표시
    t                     보이지 않는 글자와 탭(^I)을 표시
    --
    u                     읽는 대로 바로 출력 (리눅스는 원래 이렇게 움직임)`,

  head: `
    n lines =5            출력할 줄 수
    c bytes =20           줄 대신 출력할 바이트 수
    q quiet silent        여러 파일을 읽어도 파일 이름을 보여주지 않기
    v verbose             파일 이름을 늘 함께
    --
    z zero-terminated     줄바꿈 대신 빈 글자(NUL)를 줄의 끝으로`,

  tail: `
    n lines =5            출력할 줄 수
    f follow              새로 쌓이는 줄도 계속
    F                     새로 쌓이는 줄도 계속, 파일이 새로 만들어져도 이어서
    c bytes =20           줄 대신 출력할 바이트 수
    q quiet silent        여러 파일을 읽어도 파일 이름을 보여주지 않기
    v verbose             파일 이름을 늘 함께
    --
    s sleep-interval =2   몇 초마다 새 줄을 확인할지 (-f와 함께)
    z zero-terminated     줄바꿈 대신 빈 글자(NUL)를 줄의 끝으로
    pid =1234             그 번호의 프로그램이 끝나면 함께 멈추기 (-f와 함께)
    retry                 파일을 열 수 없어도 계속 다시 시도
    max-unchanged-stats =5  바뀌지 않는 파일을 몇 번 본 뒤 다시 열지 (--follow=name과 함께)`,

  less: `
    N LINE-NUMBERS        줄 번호와 함께
    S chop-long-lines     긴 줄을 다음 줄로 넘기지 않고 자르기
    --
    i ignore-case         찾을 때 대소문자 무시 (소문자로만 찾을 때)
    I IGNORE-CASE         찾을 때 대소문자를 언제나 무시
    F quit-if-one-screen  한 화면에 다 들어가면 바로 끝내기
    R RAW-CONTROL-CHARS   색깔을 살려서 보여주기
    r raw-control-chars   특수 기호를 바꾸지 않고 그대로
    X no-init             끝내도 보던 글을 화면에 남겨 두기
    e quit-at-eof         끝까지 본 뒤 한 번 더 내리면 끝내기
    E QUIT-AT-EOF         끝까지 보면 바로 끝내기
    p pattern =ERROR      그 글자가 처음 나오는 곳부터 보기
    s squeeze-blank-lines  이어진 빈 줄은 하나로 줄여서
    m long-prompt         맨 아랫줄에 몇 %를 봤는지 표시
    M LONG-PROMPT         맨 아랫줄에 줄 번호와 %까지 자세히 표시
    P prompt =글          맨 아랫줄에 보여줄 글 정하기
    n line-numbers        줄 번호를 세지 않기 (아주 큰 파일을 빨리 열 때)
    g hilite-search       마지막에 찾은 글자만 강조
    G HILITE-SEARCH       찾은 글자를 강조하지 않기
    J status-column       왼쪽에 찾은 줄을 표시하는 칸 두기
    w hilite-unread       한 화면을 넘긴 뒤 새로 나온 첫 줄을 강조
    W HILITE-UNREAD       조금만 움직여도 새로 나온 첫 줄을 강조
    a search-skip-screen  찾을 때 지금 화면은 건너뛰기
    A SEARCH-SKIP-SCREEN  찾을 때 맨 윗줄 바로 다음부터 찾기
    j jump-target =5      찾은 줄을 화면의 몇 번째 줄에 놓을지
    f force               일반 파일이 아니어도 강제로 열기
    q quiet silent        끝에 닿았을 때 나는 소리 줄이기
    Q QUIET SILENT        소리를 모두 끄기
    K quit-on-intr        Ctrl+C를 누르면 끝내기
    x tabs =4             탭의 폭 정하기
    z window =20          Space를 눌렀을 때 넘어갈 줄 수
    h max-back-scroll =10  뒤로 한 번에 넘길 수 있는 최대 줄 수
    y max-forw-scroll =10  앞으로 한 번에 넘길 수 있는 최대 줄 수
    # shift =10           좌우 방향키로 움직일 칸 수
    u underline-special   밑줄과 뒤로 가기 글자를 화면에 맡기기
    U UNDERLINE-SPECIAL   밑줄과 뒤로 가기 글자를 기호로 표시
    ~ tilde               글이 끝난 뒤의 ~ 표시를 빈 줄로
    c clear-screen        위로 밀어 올리는 대신 화면을 새로 그리기
    C CLEAR-SCREEN        위로 밀어 올리는 대신 화면을 새로 그리기 (-c와 같음)
    d dumb                기능이 적은 터미널에서도 경고하지 않기
    D color =색           화면의 색 정하기
    b buffers =64         글을 담아 둘 메모리 크기
    B auto-buffers        메모리를 저절로 늘리지 않기
    o log-file =log.txt   앞 명령에서 받은 글을 파일에도 저장
    O LOG-FILE =log.txt   앞 명령에서 받은 글을 파일에도 저장 (있던 파일은 덮어씀)
    k lesskey-file =파일  키보드 설정 파일 고르기
    L no-lessopen         여는 도중 끼어드는 LESSOPEN 설정 무시
    t tag =이름           코드 색인에서 이름을 찾아 그 자리부터 보기
    T tag-file =tags      코드 색인 파일 고르기
    quotes =글자          파일 이름을 감쌀 따옴표 정하기
    V version             less의 버전 보기
    follow-name           보던 파일의 이름이 바뀌면 새 파일을 따라가기
    header =1             맨 위 몇 줄을 제목으로 고정
    incsearch             찾을 글자를 치는 동안 바로바로 찾기
    mouse                 마우스로 움직이기
    use-color             색깔 있는 글 켜기
    wordwrap              긴 줄을 단어 사이에서 넘기기
    wheel-lines =3        마우스 휠 한 칸에 움직일 줄 수
    file-size             여는 동안 파일의 크기를 미리 알아 두기
    redraw-on-quit        끝낼 때 마지막 화면을 다시 그려 두기
    exit-follow-on-close  앞 명령이 끝나면 계속 지켜보기(F)도 끝내기
    line-num-width =7     줄 번호 칸의 폭 정하기
    status-col-width =2   왼쪽 표시 칸의 폭 정하기 (-J와 함께)
    status-line           표시한 줄을 한 줄 전체에 색칠하기
    match-shift =10       찾은 글자의 왼쪽으로 보여줄 칸 수
    search-options =W     찾을 때의 기본 방식 정하기
    no-search-headers     찾을 때 고정한 제목은 빼기 (--header와 함께)
    no-search-header-lines  찾을 때 고정한 제목 줄은 빼기 (--header와 함께)
    no-search-header-columns  찾을 때 고정한 제목 칸은 빼기 (--header와 함께)
    no-number-headers     고정한 제목 줄에는 줄 번호를 붙이지 않기 (--header와 함께)
    rscroll =">"          잘린 줄의 끝에 표시할 글자 정하기 (-S와 함께)
    save-marks            표시해 둔 자리를 다음에 열 때도 기억
    no-histdups           찾은 기록에서 같은 것은 하나만 남기기
    modelines =5          파일 안에 적힌 vim 설정을 앞에서 몇 줄까지 읽을지
    use-backslash         뒤에 적는 옵션에서 \\를 특수 글자로 쓰기
    intr =C               읽기를 멈출 때 누를 글자 정하기
    lesskey-src =파일     글로 적은 키보드 설정 파일 고르기
    lesskey-context =글   키보드 설정을 옵션에 바로 적기
    no-keypad             키보드의 숫자판 설정을 건드리지 않기
    no-vbell              끝에 닿았을 때 화면을 깜빡이지 않기
    show-preproc-errors   파일을 바꿔서 보여주는 프로그램이 실패하면 알리기
    proc-backspace        뒤로 가기 글자를 굵은 글자와 밑줄로 보여주기
    PROC-BACKSPACE        뒤로 가기 글자를 기호로 보여주기
    proc-tab              탭을 빈칸으로 보여주기
    PROC-TAB              탭을 기호로 보여주기
    proc-return           줄 끝의 캐리지 리턴 글자를 숨기기
    PROC-RETURN           줄 끝의 캐리지 리턴 글자를 기호로 보여주기`,

  echo: `
    n                     끝에 줄바꿈을 붙이지 않음
    e                     \\n, \\t 같은 표시를 줄바꿈과 탭으로
    E                     \\n, \\t 같은 표시를 적힌 글자 그대로`,

  find: `
    name ="*.txt"         이름 (대소문자 구분)
    iname ="*.txt"        이름 (대소문자 무시)
    type =f               f는 파일, d는 폴더
    size =+1k             크기 (+100M은 100M보다 큰 것)
    mtime =-7             수정한 날 (-7은 7일 안, +7은 7일보다 전)
    mmin =-60             수정한 때를 분으로 (-60은 60분 안)
    newer =memo.txt       적은 파일보다 나중에 바뀐 것
    empty                 비어 있는 파일과 폴더
    user =root            소유자
    group =root           그룹
    path ="*/docs/*"      이름 대신 경로 전체의 모양
    maxdepth =1           몇 단계 아래까지
    mindepth =1           몇 단계 아래부터
    --
    exec =ls -l {} \\;    찾은 것마다 뒤에 적은 명령을 실행 ({}는 찾은 것의 이름)
    ok =rm {} \\;         찾은 것마다 물어보고 뒤에 적은 명령을 실행
    execdir =ls -l {} \\;  찾은 것이 있는 폴더로 가서 명령을 실행
    okdir =rm {} \\;      찾은 것이 있는 폴더로 가서, 물어보고 명령을 실행
    delete                찾은 것을 바로 지우기 (되돌릴 수 없음)
    not                   바로 뒤 조건의 반대
    o                     또는. 앞뒤 조건 가운데 하나만 맞아도
    or                    또는. 앞뒤 조건 가운데 하나만 맞아도 (-o와 같음)
    a                     그리고. 앞뒤 조건이 모두 맞아야 (적지 않아도 같음)
    and                   그리고. 앞뒤 조건이 모두 맞아야 (-a와 같음)
    perm =644             권한
    executable            내가 실행할 수 있는 것
    readable              내가 읽을 수 있는 것
    writable              내가 쓸 수 있는 것
    print                 찾은 경로를 출력 (원래 이렇게 움직임)
    print0                경로를 줄바꿈 대신 빈 글자(NUL)로 끊어서 출력
    printf ="%p %s\\n"    출력할 모양을 직접 정하기
    ls                    찾은 것을 ls -l처럼 자세히 출력
    prune                 이 폴더 속으로는 들어가지 않기
    quit                  찾으면 바로 끝내기
    depth                 폴더보다 그 안의 것을 먼저 처리
    d                     폴더보다 그 안의 것을 먼저 처리 (-depth의 옛 이름)
    regex =".*\\.txt"     경로 전체를 정규식으로
    iregex =".*\\.txt"    경로 전체를 정규식으로 (대소문자 무시)
    regextype =posix-extended  정규식의 종류 정하기
    ipath ="*/docs/*"     경로 전체의 모양 (대소문자 무시)
    wholename ="*/docs/*"  경로 전체의 모양 (-path와 같음)
    iwholename ="*/docs/*"  경로 전체의 모양 (대소문자 무시, -ipath와 같음)
    atime =-7             마지막으로 읽은 날
    amin =-60             마지막으로 읽은 때를 분으로
    anewer =memo.txt      적은 파일이 바뀐 때보다 나중에 읽은 것
    ctime =-7             속성이 바뀐 날
    cmin =-60             속성이 바뀐 때를 분으로
    cnewer =memo.txt      적은 파일이 바뀐 때보다 나중에 속성이 바뀐 것
    newerXY =memo.txt     비교할 시각의 종류를 X와 Y에 골라 적기 (예: -newermt)
    used =+7              속성이 바뀌고 며칠 뒤에 읽었는지
    daystart              24시간 전 대신 오늘 0시를 기준으로
    uid =1000             소유자의 번호
    gid =1000             그룹의 번호
    nouser                소유자가 이 컴퓨터에 없는 계정인 것
    nogroup               그룹이 이 컴퓨터에 없는 그룹인 것
    links =2              같은 파일을 가리키는 이름(하드 링크)의 수
    lname ="*.txt"        링크가 가리키는 이름
    ilname ="*.txt"       링크가 가리키는 이름 (대소문자 무시)
    xtype =l              링크를 따라가서 본 종류 (l은 끊어진 링크)
    samefile =memo.txt    적은 파일과 같은 파일을 가리키는 것
    inum =1234            파일의 고유 번호(inode)
    fstype =ext4          디스크를 정리하는 방식(파일 시스템)의 종류
    context ="*:etc_t:*"  보안 꼬리표(SELinux)
    mount                 다른 디스크로 넘어가지 않기
    xdev                  다른 디스크로 넘어가지 않기 (-mount와 같음)
    follow                링크를 따라가기 (-L의 옛 이름)
    fprint =out.txt       찾은 경로를 화면 대신 파일에
    fprint0 =out.txt      경로를 빈 글자(NUL)로 끊어서 파일에
    fprintf =out.txt "%p\\n"  모양을 정해서 파일에
    fls =out.txt          ls -l처럼 자세히 파일에
    files0-from =list.txt  찾기 시작할 곳들을 파일에서 읽기 (빈 글자(NUL)로 끊어 적은 파일. 찾을 곳은 따로 적지 않음)
    true                  언제나 맞는 조건
    false                 언제나 틀린 조건
    warn                  이상한 점이 있으면 경고하기
    nowarn                경고하지 않기
    noleaf                빠르게 찾는 요령을 쓰지 않기 (특수한 디스크용)
    ignore_readdir_race   찾는 도중 사라진 파일은 알리지 않기
    noignore_readdir_race  찾는 도중 사라진 파일도 알리기 (원래 이렇게 움직임)
    L                     링크가 가리키는 원본을 따라가서 (찾을 곳 앞에 적음)
    P                     링크를 따라가지 않기 (원래 이렇게 움직임, 찾을 곳 앞에 적음)
    H                     명령에 직접 적은 링크만 따라가기 (찾을 곳 앞에 적음)
    O =2                  찾는 순서를 얼마나 똑똑하게 바꿀지 (찾을 곳 앞에 적음)
    D =tree               찾는 과정을 자세히 보기 (찾을 곳 앞에 적음)`,

  grep: `
    i ignore-case         대소문자 무시
    n line-number         줄 번호와 함께
    v invert-match        들어 있지 않은 줄만
    c count               줄 수만
    r recursive           하위 폴더의 모든 파일에서
    R dereference-recursive  하위 폴더의 모든 파일에서 (링크도 따라감)
    l files-with-matches  들어 있는 파일의 이름만
    L files-without-match  들어 있지 않은 파일의 이름만
    w word-regexp         단어 전체가 같을 때만
    x line-regexp         줄 전체가 같을 때만
    o only-matching       줄 대신 찾은 글자만
    A after-context =2    찾은 줄의 아래쪽 몇 줄도 함께
    B before-context =2   찾은 줄의 위쪽 몇 줄도 함께
    C context =2          찾은 줄의 위아래 몇 줄도 함께
    m max-count =3        몇 줄을 찾으면 멈출지
    h no-filename         파일 이름을 붙이지 않기
    H with-filename       파일 이름을 늘 붙이기
    q quiet silent        출력하지 않고 찾았는지만 알리기 (&&, ||와 함께)
    e regexp =ERROR       찾을 글자 (여러 번 적으면 그중 하나라도)
    E extended-regexp     확장 정규식 사용
    F fixed-strings       정규식 기호도 보통 글자로 읽기
    --
    P perl-regexp         Perl 방식의 정규식 사용
    G basic-regexp        기본 정규식 사용 (원래 이렇게 움직임)
    f file =list.txt      찾을 글자를 파일에서 읽기
    s no-messages         없거나 못 여는 파일을 알리지 않기
    include ="*.log"      이름이 맞는 파일에서만 찾기 (-r과 함께)
    exclude ="*.log"      이름이 맞는 파일은 빼고 찾기 (-r과 함께)
    exclude-dir =node_modules  이름이 맞는 폴더는 빼고 찾기 (-r과 함께)
    exclude-from =list.txt  빼고 찾을 이름을 파일에서 읽기
    color colour [=auto]  찾은 글자를 색칠하기
    b byte-offset         찾은 곳이 파일의 몇 번째 바이트인지도 함께
    a text                글이 아닌 파일도 글처럼 읽기
    I                     글이 아닌 파일은 건너뛰기
    binary-files =text    글이 아닌 파일을 어떻게 다룰지 정하기
    d directories =skip   폴더를 만나면 어떻게 할지 정하기
    D devices =skip       장치 파일을 만나면 어떻게 할지 정하기
    T initial-tab         줄 앞에 탭을 넣어 세로로 맞추기
    Z null                파일 이름 뒤에 빈 글자(NUL) 붙이기
    z null-data           줄바꿈 대신 빈 글자(NUL)를 줄의 끝으로
    label =이름           앞 명령에서 받은 글에 붙일 이름 정하기
    line-buffered         한 줄을 찾을 때마다 바로 출력
    no-ignore-case        대소문자 구분 (원래 이렇게 움직임)
    group-separator =글자  떨어진 묶음 사이에 넣을 글자 정하기 (-A, -B, -C와 함께)
    no-group-separator    떨어진 묶음 사이에 아무것도 넣지 않기
    U binary              Windows에서 만든 파일도 줄바꿈 기호를 그대로 두고 읽기
    u unix-byte-offsets   아무 효과 없음 (옛 명령과 맞추려고 남겨 두었고, 새 버전에서는 사라짐)
    y                     대소문자 무시 (-i의 옛 이름)
    V version             grep의 버전 보기`,

  wc: `
    l lines               줄 수만
    w words               단어 수만
    c bytes               바이트 수만
    m chars               글자 수만
    L max-line-length     가장 긴 줄의 길이만
    --
    files0-from =list.txt  셀 파일의 이름들을 파일에서 읽기 (빈 글자(NUL)로 끊어 적은 파일)
    total =never          합계 줄을 언제 보여줄지 정하기`,

  sort: `
    r reverse             거꾸로
    n numeric-sort        숫자 크기 순서로
    h human-numeric-sort  1K, 2G 같은 단위를 이해해서
    u unique              같은 줄은 하나만
    k key =2              몇 번째 칸을 기준으로 할지
    t field-separator =,  칸을 나누는 글자 정하기 (-k와 함께)
    f ignore-case         대소문자 무시
    --
    o output =out.txt     결과를 화면 대신 파일에 저장
    V version-sort        버전 번호 순서로 (1.9가 1.10보다 먼저)
    M month-sort          JAN, FEB 같은 달 이름 순서로
    R random-sort         무작위로 섞기
    b ignore-leading-blanks  줄 앞의 빈칸 무시
    d dictionary-order    글자, 숫자, 빈칸만 보고 비교
    g general-numeric-sort  1e3 같은 표기까지 이해해서 숫자 순서로
    i ignore-nonprinting  보이지 않는 글자 무시
    s stable              기준이 같은 줄은 원래 순서 그대로
    c check               정렬되어 있는지 확인만 하기
    C                     정렬되어 있는지 확인만 하고, 아무 말도 하지 않기
    m merge               이미 정렬된 파일들을 합치기만 하기
    z zero-terminated     줄바꿈 대신 빈 글자(NUL)를 줄의 끝으로
    S buffer-size =100M   쓸 메모리 크기 정하기
    T temporary-directory =/tmp  임시 파일을 둘 폴더 정하기
    sort =numeric         무엇을 기준으로 늘어놓을지 말로 정하기
    parallel =4           동시에 나누어 처리할 수
    batch-size =16        한 번에 합칠 파일 수
    files0-from =list.txt  정렬할 파일의 이름들을 파일에서 읽기 (빈 글자(NUL)로 끊어 적은 파일)
    random-source =파일   무작위로 섞을 때 쓸 재료 파일
    compress-program =gzip  임시 파일을 압축할 프로그램
    debug                 줄의 어느 부분을 비교했는지 표시`,

  chmod: `
    > 644                 소유자는 읽기와 쓰기, 나머지는 읽기만
    > 755                 소유자는 모두, 나머지는 읽기와 실행만
    > 600                 소유자만 읽기와 쓰기
    > u+x                 소유자에게 실행 권한 더하기
    > go-w                그룹과 그 외 사용자에게서 쓰기 권한 빼기
    > a=r                 모두에게 읽기 권한만 주기
    R recursive           폴더 속까지 모두
    v verbose             한 일을 출력
    c changes             정말로 바뀐 것만 출력
    --
    f silent quiet        오류를 거의 알리지 않기
    reference =memo.txt   다른 파일과 같은 권한으로
    preserve-root         맨 위 폴더(/)는 속까지 바꾸지 않기
    no-preserve-root      맨 위 폴더(/)도 다른 폴더처럼 다루기 (원래 이렇게 움직임)`,

  chown: `
    > minsu               소유자만 바꾸기
    > minsu:team          소유자와 그룹을 함께 바꾸기
    > :team               그룹만 바꾸기
    R recursive           폴더 속까지 모두
    v verbose             한 일을 출력
    c changes             정말로 바뀐 것만 출력
    --
    f silent quiet        오류를 거의 알리지 않기
    h no-dereference      링크가 가리키는 파일 대신 링크 자체를
    dereference           링크가 가리키는 파일을 (원래 이렇게 움직임)
    H                     명령에 직접 적은 링크가 폴더면 따라가기 (-R과 함께)
    L                     폴더를 가리키는 링크를 모두 따라가기 (-R과 함께)
    P                     링크를 따라가지 않기 (-R과 함께, 원래 이렇게 움직임)
    from =user:team       지금 소유자와 그룹이 이럴 때만 바꾸기
    reference =memo.txt   다른 파일과 같은 소유자와 그룹으로
    preserve-root         맨 위 폴더(/)는 속까지 바꾸지 않기
    no-preserve-root      맨 위 폴더(/)도 다른 폴더처럼 다루기 (원래 이렇게 움직임)`,

  sudo: `
    u user =minsu whoami  관리자 대신 다른 계정으로 실행
    --
    i login               관리자로 새로 로그인한 것처럼 셸 열기
    s shell               관리자 권한으로 셸 열기
    l list                내가 sudo로 할 수 있는 일 보기
    v validate            명령 없이 비밀번호 확인 시간만 늘리기
    k reset-timestamp     다음에는 비밀번호를 다시 묻게 하기
    K remove-timestamp    비밀번호를 확인한 기록을 모두 지우기
    n non-interactive     비밀번호를 물어야 하면 묻지 않고 실패
    b background          뒤에서 실행
    e edit                관리자 파일을 안전하게 편집
    E preserve-env        지금 셸의 환경변수를 그대로 가지고 실행
    H set-home            홈 폴더를 그 계정의 것으로 바꿔서 실행
    g group =team         그룹을 정해서 실행
    U other-user =minsu   다른 계정이 할 수 있는 일 보기 (-l과 함께)
    S stdin               비밀번호를 키보드 대신 앞 명령에서 받기
    p prompt =글          비밀번호를 물을 때 보여줄 글 정하기
    A askpass             비밀번호를 따로 정한 프로그램으로 묻기
    B bell                비밀번호를 물을 때 소리 내기
    D chdir =/tmp         그 폴더로 가서 실행
    R chroot =/mnt        그 폴더를 맨 위 폴더로 삼아 실행
    T command-timeout =60  그 시간이 지나면 끝내기
    C close-from =3       그 번호부터의 열린 파일을 닫고 실행
    P preserve-groups     지금 계정의 그룹을 그대로 가지고 실행
    N no-update           비밀번호 확인 시간을 늘리지 않고 실행
    h host =서버          적은 서버에서 할 수 있는 일 보기 (-l과 함께)
    r role =역할          보안 역할(SELinux)을 정해서 실행
    t type =종류          보안 종류(SELinux)를 정해서 실행
    V version             sudo의 버전 보기`,

  whoami: '',

  id: `
    u user                계정 번호만
    g group               기본 그룹의 번호만
    G groups              속한 그룹의 번호를 모두
    n name                번호 대신 이름으로 (-u, -g, -G와 함께)
    --
    r real                지금 빌려 쓰는 계정 대신 원래 계정으로 (-u, -g, -G와 함께)
    z zero                빈칸 대신 빈 글자(NUL)로 끊어서
    Z context             보안 꼬리표(SELinux)만
    a                     아무 효과 없음 (다른 명령과 맞추려고 남겨 둠)`,

  groups: '',

  hostname: `
    --
    I all-ip-addresses    이 컴퓨터의 IP 주소를 모두
    i ip-address          이름으로 찾은 IP 주소
    f fqdn long           도메인까지 붙은 전체 이름
    s short               첫 번째 점 앞까지의 짧은 이름
    d domain              도메인 이름만
    A all-fqdns           도메인까지 붙은 이름을 모두
    a alias               별명
    y yp nis              NIS 도메인 이름
    F file =/etc/hostname  파일에 적힌 이름으로 바꾸기
    b boot                컴퓨터를 켤 때처럼 기본 이름 정하기`,

  uname: `
    a all                 아래 정보를 한꺼번에 모두
    s kernel-name         운영체제의 이름 (원래 이것만 나옴)
    r kernel-release      커널(운영체제의 중심 프로그램)의 버전
    v kernel-version      커널을 만든 날과 만든 방식
    n nodename            컴퓨터 이름
    m machine             CPU의 종류
    p processor           프로세서의 종류
    i hardware-platform   하드웨어의 종류
    o operating-system    운영체제의 정식 이름`,

  df: `
    h human-readable      크기를 읽기 쉬운 단위로
    --
    H si                  크기를 1024 대신 1000씩 묶어서 읽기 쉽게
    T print-type          디스크를 정리하는 방식(파일 시스템)도 함께
    i inodes              크기 대신 만들 수 있는 파일 수를
    a all                 평소에 숨기는 가상 디스크까지 모두
    l local               이 컴퓨터에 달린 디스크만
    t type =ext4          적은 종류의 디스크만
    x exclude-type =tmpfs  적은 종류의 디스크는 빼고
    k                     크기를 1KB 단위로 (원래 이렇게 나옴)
    B block-size =M       크기의 단위 정하기
    P portability         어느 컴퓨터에서나 같은 모양으로
    total                 맨 아래에 합계도 함께
    output [=source,pcent]  보여줄 칸 고르기
    sync                  쓰던 것을 디스크에 모두 저장한 뒤 확인
    no-sync               저장을 기다리지 않고 확인 (원래 이렇게 움직임)
    v                     아무 효과 없음 (다른 명령과 맞추려고 남겨 둠)`,

  du: `
    s summarize           합계만
    h human-readable      크기를 읽기 쉬운 단위로
    d max-depth =1        몇 단계 아래까지 보여줄지
    a all                 폴더뿐 아니라 파일까지 모두
    c total               맨 아래에 합계도 함께
    --
    k                     크기를 1KB 단위로 (원래 이렇게 나옴)
    m                     크기를 1MB 단위로
    B block-size =M       크기의 단위 정하기
    b bytes               파일의 실제 크기를 바이트로
    apparent-size         차지한 자리 대신 파일의 실제 크기로
    S separate-dirs       하위 폴더의 크기는 더하지 않기
    t threshold =100M     적은 크기보다 작은 것은 빼기
    x one-file-system     다른 디스크로 넘어가지 않기
    exclude ="*.log"      모양이 맞는 것은 빼기
    X exclude-from =list.txt  뺄 것의 모양을 파일에서 읽기
    time [=atime]         마지막으로 바뀐 시각도 함께
    time-style =long-iso  시각을 적는 모양 정하기
    inodes                크기 대신 파일 수를
    si                    크기를 1024 대신 1000씩 묶어서 읽기 쉽게
    l count-links         같은 파일을 가리키는 이름(하드 링크)도 따로 세기
    L dereference         링크가 가리키는 원본의 크기를
    P no-dereference      링크를 따라가지 않기 (원래 이렇게 움직임)
    D dereference-args    명령에 직접 적은 링크만 따라가기
    H                     명령에 직접 적은 링크만 따라가기 (-D와 같음)
    0 null                줄바꿈 대신 빈 글자(NUL)로 끊어서
    files0-from =list.txt  크기를 잴 곳들을 파일에서 읽기 (빈 글자(NUL)로 끊어 적은 파일)`,

  ssh: `
    p =22                 접속할 포트 번호 (적지 않으면 22)
    l =user               접속할 계정 (계정@서버와 같음)
    --
    i =~/.ssh/id_rsa      비밀번호 대신 쓸 열쇠 파일
    v                     접속하는 과정을 자세히 보기
    q                     경고와 안내를 보여주지 않기
    L =8080:localhost:80  내 컴퓨터의 포트를 서버 쪽으로 이어 주기
    R =8080:localhost:80  서버의 포트를 내 컴퓨터 쪽으로 이어 주기
    D =1080               서버를 거쳐 인터넷을 쓰는 통로 열기
    N                     명령은 실행하지 않고 연결만 (-L, -R과 함께)
    f                     접속한 뒤 뒤에서 실행
    n                     키보드 입력을 받지 않기 (뒤에서 실행할 때)
    J =user@서버          다른 서버를 거쳐서 접속
    A                     내 열쇠를 접속한 서버에서도 쓰게 하기
    a                     내 열쇠를 접속한 서버에서 쓰지 못하게 하기
    X                     서버의 창 프로그램을 내 화면에 띄우기
    x                     서버의 창 프로그램을 띄우지 않기
    Y                     서버의 창 프로그램을 믿고 내 화면에 띄우기
    C                     주고받는 데이터를 압축
    t                     터미널 화면을 꼭 만들기 (top처럼 화면을 쓰는 명령에)
    T                     터미널 화면을 만들지 않기
    o =Port=22            설정 하나를 직접 적기
    F =~/.ssh/config      설정 파일 고르기
    c =aes256-ctr         암호화 방법 고르기
    m =hmac-sha2-256      내용이 바뀌지 않았는지 확인하는 방법 고르기
    4                     IPv4 주소만 쓰기
    6                     IPv6 주소만 쓰기
    b =10.0.0.5           접속할 때 쓸 내 컴퓨터의 주소
    B =eth0               접속할 때 쓸 내 컴퓨터의 네트워크 장치
    e =~                  접속을 끊는 데 쓰는 특수 글자 정하기
    E =ssh.log            안내와 오류를 파일에 저장
    g                     이어 둔 포트를 다른 컴퓨터도 쓰게 하기 (-L과 함께)
    G                     접속하지 않고 적용될 설정만 보기
    I =파일               보안 카드에 든 열쇠 쓰기
    k                     GSSAPI 인증 정보를 넘기지 않기
    K                     GSSAPI 인증을 쓰고 정보도 넘기기
    M                     연결 하나를 여러 접속이 함께 쓰게 하기
    O =check              함께 쓰는 연결에 명령 보내기 (-M과 함께)
    P =이름               설정 파일에서 쓸 이름표 정하기
    Q =cipher             쓸 수 있는 암호화 방법 보기
    s                     명령 대신 서버의 하위 시스템 부르기
    S =경로               함께 쓰는 연결의 파일 위치
    w =0                  가상 네트워크 장치 이어 주기
    W =host:22            입력과 출력을 다른 서버로 그대로 넘기기
    y                     안내를 시스템 기록에 남기기
    V                     ssh의 버전 보기`,

  exit: '',

  clear: `
    --
    x                     위로 올려서 볼 수 있는 지난 글은 남기기
    T =xterm              터미널의 종류 정하기
    V                     버전 보기`,

  history: `
    > 5                   최근 5개만
    c                     명령 기록을 모두 지우기
    --
    d =3                  적은 번호의 기록만 지우기
    w                     지금까지의 기록을 파일에 저장
    a                     이번에 새로 생긴 기록만 파일에 덧붙이기
    r                     파일에 저장된 기록을 읽어 오기
    n                     파일에서 아직 읽지 않은 기록만 읽어 오기
    p =글                 !로 시작하는 줄임말이 무엇으로 바뀌는지만 보기
    s =글                 실행하지 않고 기록에만 넣기`,

  help: '',

  bash: `
    --
    c ="echo hi"          파일 대신 따옴표 안의 명령을 실행
    x                     실행하는 명령을 한 줄씩 보여주면서
    n                     실행하지 않고 문법만 확인
    e                     명령 하나가 실패하면 바로 멈추기
    u                     정하지 않은 변수를 쓰면 오류로 보기
    v verbose             읽은 줄을 그대로 보여주면서
    l login               로그인한 셸처럼 설정을 읽고 시작
    i                     직접 입력하는 셸로 시작
    s                     파일 대신 키보드나 앞 명령에서 명령을 읽기
    r restricted          할 수 있는 일을 제한해서 시작
    norc                  개인 설정 파일(.bashrc)을 읽지 않기
    noprofile             로그인 설정 파일을 읽지 않기
    rcfile init-file =파일  개인 설정 파일을 직접 고르기
    posix                 표준(POSIX) 방식대로 움직이기
    o =pipefail           설정을 이름으로 골라서 켜기 (pipefail은 파이프 가운데 하나만 실패해도 실패로 봄)
    O =globstar           셸의 추가 기능을 이름으로 골라서 켜기
    f                     *와 ? 같은 와일드카드 끄기
    C                     >로 이미 있는 파일을 덮어쓰지 못하게 하기
    a                     새로 정한 변수를 모두 환경변수로 내보내기
    k                     명령 뒤에 적은 변수도 환경변수로 넘기기
    t                     명령 하나만 실행하고 끝내기
    m                     뒤에서 실행하는 작업을 관리하는 기능 켜기
    b                     뒤에서 실행한 작업이 끝나면 바로 알리기
    h                     찾은 명령의 위치를 기억하기 (원래 이렇게 움직임)
    B                     {a,b} 같은 묶음 풀기 (원래 이렇게 움직임)
    H                     !로 지난 명령을 다시 부르는 기능 켜기
    P                     링크를 풀어서 실제 폴더로 이동
    p                     빌려 쓰는 계정의 권한을 그대로 두고 시작
    E                     오류가 났을 때 할 일(ERR trap)을 함수 안에서도 하기
    T                     DEBUG, RETURN 때 할 일(trap)을 함수 안에서도 하기
    D dump-strings        번역할 글자들만 뽑아서 출력
    dump-po-strings       번역할 글자들을 po 파일 모양으로 출력
    debugger              디버거와 함께 시작
    noediting             입력 줄을 고치는 편집 기능 끄기
    pretty-print          실행하지 않고 보기 좋게 정리해서 출력`,
};
OPTIONS.sh = OPTIONS.bash;

/* 맥에서 다른 점: [리눅스와 뜻이 같은 옵션, 맥에만 있거나 뜻이 다른 옵션]. 여기에 없는 명령은 리눅스와 같다고 본다. */
const MAC_OPTIONS = {
  pwd: [/[LP]/, `
    --
    r                     링크를 모두 풀어서 실제 경로로 (-P와 같음)`],
  cd: [/[LP]/, `
    --
    q                     이동할 때 딸려 실행되는 설정을 건너뛰기
    s                     경로에 링크가 있으면 이동하지 않기`],
  ls: [/[1ACFHLRSabcdfhiklmnopqrstux]/, `
    --
    G                     종류에 따라 색칠하기
    T                     시각을 초와 연도까지 모두 (-l과 함께)
    U                     만든 시각을 기준으로
    @                     딸린 확장 속성도 함께 (-l과 함께)
    e                     세밀한 접근 권한(ACL)도 함께 (-l과 함께)
    O                     숨김, 잠금 같은 파일 깃발(flags)도 함께 (-l과 함께)
    ,                     크기의 세 자리마다 쉼표 (-l과 함께)
    D =%Y-%m-%d           시각을 적는 모양 정하기 (-l과 함께)
    P                     링크가 가리키는 원본 대신 링크 자체를
    y                     시각이 같으면 이름도 시각과 같은 방향으로 (-t와 함께)
    v                     보이지 않는 글자를 바꾸지 않고 그대로
    w                     보이지 않는 글자를 바꾸지 않고 그대로 (-v와 같음)
    B                     보이지 않는 글자를 \\와 숫자로
    X                     하위 폴더를 볼 때 다른 디스크로 넘어가지 않기 (-R과 함께)
    I                     관리자 계정에서도 숨김 항목을 저절로 보여주지 않기
    W                     지워진 자리 표시(whiteout)도 함께
    %                     내용이 아직 내려받아지지 않은 파일에 % 표시 (-l과 함께)
    g                     아무 효과 없음 (옛 명령과 맞추려고 남겨 둠)
    color =auto           종류에 따라 색칠하기`],
  mkdir: [/[mpv]/],
  touch: [/[acdhmrt]/, `
    --
    A =-0100              지금 적힌 시각을 적은 만큼 앞이나 뒤로 옮기기`],
  cp: [/[HLPRafilnprsvx]/, `
    --
    c                     내용을 나누어 쓰는 방식으로 빠르게 복사
    X                     딸린 확장 속성은 빼고
    N                     파일 깃발(flags)은 빼고 (-p와 함께)
    S                     비어 있는 부분의 자리를 아끼지 않고 복사`],
  mv: [/[finv]/, `
    --
    h                     도착할 곳이 폴더를 가리키는 링크여도 따라가지 않기`],
  rm: [/[IRdfirv]/, `
    --
    x                     다른 디스크로 넘어가지 않기
    W                     지운 것을 되살려 보기 (특별한 디스크에서만)
    P                     아무 효과 없음 (옛 명령과 맞추려고 남겨 둠)`],
  rmdir: [/[pv]/],
  cat: [/[bnsu]/, `
    --
    e                     보이지 않는 글자와 줄 끝($)을 표시
    t                     보이지 않는 글자와 탭(^I)을 표시
    v                     보이지 않는 글자를 ^ 기호로
    l                     출력이 끝날 때까지 다른 프로그램이 쓰지 못하게 잠그기`],
  head: [/[cn]/],
  tail: [/[Fcfnqv]/, `
    --
    r                     맨 아랫줄부터 거꾸로
    b blocks =1           줄 대신 512바이트 묶음의 수로`],
  find: [/(?!context|daystart|executable|files0-from|fls|fprint|nowarn|printf|readable|regextype|used|warn|writable|xtype|[DO]$).+/, `
    group =wheel          그룹
    --
    E                     정규식을 확장 정규식으로 읽기 (찾을 곳 앞에 적음)
    d                     폴더보다 그 안의 것을 먼저 처리 (찾을 곳 앞에 적음)
    s                     이름 순서대로 찾기 (찾을 곳 앞에 적음)
    x                     다른 디스크로 넘어가지 않기 (찾을 곳 앞에 적음)
    X                     xargs로 넘기기 곤란한 이름은 건너뛰기 (찾을 곳 앞에 적음)
    f =docs               찾을 곳을 옵션으로 적기 (찾을 곳 앞에 적음)
    Btime =-7             만든 날
    Bmin =-60             만든 때를 분으로
    Bnewer =memo.txt      적은 파일이 바뀐 때보다 나중에 만든 것
    acl                   세밀한 접근 권한(ACL)이 있는 것
    flags =hidden         숨김, 잠금 같은 파일 깃발(flags)
    xattr                 확장 속성이 딸린 것
    xattrname =이름       적은 이름의 확장 속성이 딸린 것
    sparse                비어 있는 부분의 자리를 아낀 파일`],
  grep: [/[ABCDEFGHILRUVabcdefhilmnoqrsuvwxyz]|color|include|exclude|exclude-dir|label|line-buffered|binary-files/, `
    --
    O                     명령에 직접 적은 링크만 따라가기 (-R과 함께)
    S                     링크를 모두 따라가기 (-R과 함께)
    p                     링크를 따라가지 않기 (-R과 함께, 원래 이렇게 움직임)
    Z decompress          압축된 파일을 풀어서 찾기
    X xz                  xz로 압축된 파일을 풀어서 찾기
    J bz2decompress       bzip2로 압축된 파일을 풀어서 찾기
    M lzma                LZMA로 압축된 파일을 풀어서 찾기
    null                  파일 이름 뒤에 빈 글자(NUL) 붙이기
    include-dir =src      이름이 맞는 폴더에서만 찾기 (-r과 함께)`],
  wc: [/[Lclmw]/],
  chmod: [/[Rfv]/, `
    --
    h                     링크가 가리키는 파일 대신 링크 자체를
    H                     명령에 직접 적은 링크만 따라가기 (-R과 함께)
    L                     링크를 모두 따라가기 (-R과 함께)
    P                     링크를 따라가지 않기 (-R과 함께, 원래 이렇게 움직임)
    N                     세밀한 접근 권한(ACL)을 모두 없애기
    C                     세밀한 접근 권한(ACL)의 순서가 올바른지 확인
    E                     세밀한 접근 권한(ACL)을 앞 명령에서 받아 정하기
    i                     물려받은 접근 권한(ACL)을 직접 정한 것으로 바꾸기
    I                     물려받은 접근 권한(ACL)을 모두 없애기`],
  chown: [/[HLPRfhv]/, `
    --
    n                     소유자와 그룹을 번호로 읽기
    x                     다른 디스크로 넘어가지 않기`],
  id: [/[Gagnru]/, `
    --
    p                     읽기 쉬운 모양으로
    F                     계정에 등록된 사람 이름만
    P                     계정 정보를 파일(passwd)에 적는 모양으로
    A                     보안 감사 정보 (관리자 권한 필요)`],
  hostname: [/[dfs]/],
  uname: [/[amnoprsv]/],
  du: [/[BHLPacdhklmstx]|si/, `
    --
    g                     크기를 1GB 단위로
    A                     차지한 자리 대신 파일의 실제 크기로
    I ="*.log"            모양이 맞는 것은 빼기
    n                     백업하지 않기로 표시한 파일은 빼기
    r                     읽지 못한 폴더를 알리기 (원래 이렇게 움직임)`],
  clear: [/(?!)/],
  df: [/[HPalt]/, `
    --
    h                     크기를 읽기 쉬운 단위로 (맥의 df는 표의 모양이 달라서 이 실습에서 실행하지 않음)
    k                     1KB 단위로
    m                     1MB 단위로
    g                     1GB 단위로
    i                     파일의 수(inode)도 함께 (원래 이렇게 나옴)
    b                     512바이트 단위로 (원래 이렇게 나옴)
    c                     합계 줄도 함께
    I                     파일의 수(inode)는 빼고
    Y                     디스크를 정리하는 방식(파일 시스템)의 종류도 함께
    n                     새로 묻지 않고 알고 있던 값을 그대로`],
  history: [/(?!)/, `
    --
    n                     번호 없이
    r                     최근 것부터 거꾸로
    d                     입력한 시각도 함께
    i                     날짜(연-월-일)와 시각도 함께
    f                     날짜(월/일/연)와 시각도 함께
    E                     날짜(일.월.연)와 시각도 함께
    D                     명령마다 걸린 시간도 함께`],
};

/* 우분투와 데비안의 sh는 bash가 아니라 더 작은 셸(dash)이라 아는 옵션이 적다. 모양은 MAC_OPTIONS와 같다. */
const DASH = [/[Cabcefilmnpsuvx]/, `
    --
    o =errexit            설정을 이름으로 골라서 켜기 (errexit은 명령 하나가 실패하면 바로 멈춤)`];

/* 버전에 따라 있거나 없는 옵션: { 명령: [[옵션, 그 환경에 있는가], ...] }. 여기에 없는 옵션은 어디에나 있다고 본다.
 * GNU coreutils, grep, findutils, less의 변경 기록(NEWS)을 보고 적었다. */
const ONLY_IF = {
  ls: [[/^hyperlink$/, (os) => os.core >= 8.28], [/^zero$/, (os) => os.core >= 9]],
  head: [[/^z$/, (os) => os.core >= 8.25]],
  tail: [[/^z$/, (os) => os.core >= 8.25]],
  wc: [[/^total$/, (os) => os.core >= 9.2]],
  find: [[/^files0-from$/, (os) => os.core >= 9]],
  grep: [[/^no-ignore-case$/, (os) => os.core >= 8.32], [/^u$/, (os) => os.id !== 'ubuntu26']],
  less: [
    [/^rscroll$/, 530], [/^(mouse|wheel-lines|no-histdups|save-marks)$/, 551], [/^(D|incsearch|line-num-width|status-col-width|use-color)$/, 581], [/^(lesskey-src|file-size)$/, 590],
    [/^(header|no-number-headers|status-line|redraw-on-quit|search-options|exit-follow-on-close)$/, 608], [/^(wordwrap|no-vbell|no-search-headers|modelines|intr|proc-.*|PROC-.*|show-preproc-errors)$/, 632],
    [/^(match-shift|lesskey-context|no-search-header-(lines|columns))$/, 661],
  ].map(([re, since]) => [re, (os) => os.less >= since]),
};

/* 사전의 글 → [{ key 글자, long 긴 이름들, val 값의 예, maybe 값을 =로 붙일 때만 받는가, note 뜻, runs 이 실습에서 실행되는가, form 옵션이 아닌 쓰임 }] */
function readOptions(name, text = '') {
  let runs = true;
  return text.split('\n').flatMap((row) => {
    if (!row.trim()) return [];
    if (row.trim() === '--') { runs = false; return []; }
    const [, form, names, maybe, val, note] = /^ *(> )?(.+?)(?: (\[?)=(.+?)\]?)? {2,}(.+)$/.exec(row);
    if (form) return [{ form: names, long: [], note, runs }];
    const words = name === 'find' ? [names] : names.split(' '); // find의 조건은 -name처럼 -가 하나인데도 이름이 길다
    const key = name === 'find' ? names : words.find((w) => w.length === 1);
    return [{ key, long: words.filter((w) => w !== key), val, maybe: !!maybe, note, runs }];
  });
}
const HELP = readOptions('', `
    --
    help                  쓰는 방법 보기 (명령 이름 바로 뒤에 적기)
    version               버전 보기`);

/* 그 환경(os)에서 쓸 수 있는 옵션들. 환경을 적지 않으면 리눅스의 어느 버전에든 있는 것을 모두 돌려준다. */
const optionLists = {};
function optionsOf(name, os) {
  const id = `${name} ${os?.id}`;
  if (optionLists[id] || !OPTIONS[name]) return optionLists[id] || [];
  const rules = os ? ONLY_IF[name] || [] : [];
  const list = readOptions(name, OPTIONS[name]).filter((x) => rules.every(([re, has]) => !re.test(x.key || x.long[0]) || has(os)));
  const own = os?.mac ? MAC_OPTIONS[name] : name === 'sh' && os?.family === 'debian' && DASH;
  if (!own) return (optionLists[id] = list);
  const [same, text] = own;
  const only = new RegExp(`^(?:${same.source})$`);
  const long = [...GNU_LIKE, 'head', 'tail'].includes(name); // 맥의 기본 명령과 dash는 대개 긴 이름을 모른다
  const rest = readOptions(name, text);
  return (optionLists[id] = [
    ...list.filter((x) => (x.form ? name !== 'history' : only.test(x.key || x.long[0]) && !rest.some((y) => y.key === x.key && x.key))).map((x) => (long ? x : { ...x, long: x.key ? [] : x.long })),
    ...rest,
  ]);
}

/* 옵션 한 단어를 나눈다: -la → -l과 -a, -n5 → 값이 5인 -n, --lines=5 → 값이 5인 --lines
 * → [{ word, opt 사전에 없으면 undefined, value 붙여 적은 값 }] */
function splitOption(name, text, os) {
  const list = optionsOf(name, os);
  if (name === 'find') return [{ word: text, opt: list.find((x) => x.key === text.slice(1).replace(/^newer[aBcm][aBcmt]$/, 'newerXY').replace(/^O\d+$/, 'O')) }];
  if (text.startsWith('--')) {
    const [, long, value] = /^--([^=]*)=?(.*)$/s.exec(text);
    const near = [...list, ...HELP].filter((x) => x.long.some((w) => w.startsWith(long))); // 긴 이름은 구분되는 데까지만 적어도 된다
    return [{ word: '--' + long, opt: near.find((x) => x.long.includes(long)) || (near.length === 1 ? near[0] : undefined), value: text.includes('=') ? value : undefined }];
  }
  const out = [];
  for (let i = 1; i < text.length; i++) {
    const opt = list.find((x) => x.key === text[i]);
    out.push({ word: '-' + text[i], opt, value: opt?.val && !opt.maybe && text.slice(i + 1) || undefined });
    if (out.at(-1).value) break;
  }
  return out;
}

const optionName = ({ key, long, form }) => form || (key ? '-' + key : '--' + long[0]);
/* 안내판에 보여줄 모양: ls -l, head -n 5, ls --sort=size, find . -name "*.txt" */
const optionLine = (name, opt) => {
  if (name === 'id' && opt.key === 'n') return 'id -un'; // 혼자서는 쓸 수 없는 옵션
  const at = name === 'find' && !/^([^ao]|files0-from)$/.test(opt.key) ? 'find .' : name; // find의 한 글자 옵션은 찾을 곳보다 앞에 적는다
  const gap = opt.key === 'O' && name === 'find' ? '' : opt.key || ['bash', 'sh'].includes(name) ? ' ' : '='; // find -O2는 붙여 적고, bash --rcfile 파일은 띄어 적는다
  return `${at} ${optionName(opt).replace('newerXY', 'newermm')}${opt.val ? gap + opt.val : ''}`;
};
