---
title: "Vim 9 + vimplus 트러블슈팅 빠른 참조"
date: 2026-12-09 15:45:00
updated: 2026-12-09 15:45:00
tags:
  - Linux 환경
  - 워크플로우 및 입문
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 9
description: "Ubuntu 22.04/24.04 실측 Vim 9 + vimplus 트러블슈팅: tmux 트루컬러, 반투명 깨짐, coc.nvim 팝업, 대용량 파일 오염과 기동 진단."
cover: /img/ubuntu-gnome/07-vim9-troubleshooting-cover.webp
---

Ubuntu에서 클래식 **Vim 9 + `vimplus` + `coc.nvim`**을 운영할 때 기본 구성 자체는 매우 안정적입니다. 하지만 `tmux` 중첩, 24-bit 트루컬러, 터미널 반투명 유리 배경, `>2MB` 대용량 파일 보호까지 겹치기 시작하면 현장에서 가장 자주 부딪히는 7~8가지 장애가 나타납니다.

이 글에서는 처음부터 설치하는 과정은 다루지 않습니다(설치는 [Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/), 커스터마이징 적용은 [Vim 9 다크 반투명 유리 개조 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)을 참고합니다). 본문 전체를 **증상 → 근본 원인 → 최소 수정 명령** 순으로 바로 검색해 볼 수 있는 트러블슈팅 빠른 참조표로 정리했습니다. 모든 명령어는 **Ubuntu 22.04(Vim 9.2 Huge + `coc.nvim` + `tmux 3.2a`)**와 **Ubuntu 24.04(Vim 9.1 + `tmux 3.4`)** 듀얼 머신 환경에서 실측 검증했으며, 관련 모듈 스크립트는 [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)(`--only vim9-frosted`)에 오픈소스로 공개되어 있습니다.

| 빈발 증상 | 주요 원인 | 바로 이동 |
| :--- | :--- | :-: |
| `tmux`에 들어가면 색이 바래거나 256색으로 저하됨 | `t_8f`/`t_8b` 누락 또는 `tmux`의 `RGB` 패스스루 미설정 | [2. 트루컬러와 tmux](#2-트루컬러-왜곡과-tmux-중첩-색상-및-물결-밑줄-저하) |
| `guibg=NONE`을 넣어도 불투명하거나 다시 열면 풀림 | `highlight`를 `:colorscheme` 뒤에 두고 `ColorScheme` 훅을 걸지 않음 | [3. 반투명 유리와 팝업](#3-다크-반투명-유리-깨짐과-팝업-배경-비침) |
| 새 머신에서 실행 시 `E185: Cannot find color scheme` 발생 | 테마 플러그인 `:PlugInstall` 미완료 및 `try/catch` 폴백 부재 | [3. 반투명 유리와 팝업](#3-다크-반투명-유리-깨짐과-팝업-배경-비침) |
| 상태 바 캡슐이 `□`로 깨짐, 커서 미전환, JSON 따옴표 사라짐 | Nerd Font 글리프 부재, `t_SI`/`t_EI` 미설정, `indentLine` conceal 간섭 | [4. 상태 바와 들여쓰기선](#4-Airline-깨짐-커서-형태-및-들여쓰기선-끊김) |
| `coc.nvim` 자동 완성 불능, 헤더 빨간 줄, 둥근 팝업 미적용 | `compile_commands.json` 누락, 구버전 Node 또는 `floatConfig` 미설정 | [5. coc.nvim 진단](#5-coc-nvim-clangd-주요-오류와-둥근-테두리-미적용) |
| 기동 시간이 500ms 초과하거나 대용량 파일 후 구문 강조 사라짐 | `NERDTree` 전체 이름 정규식 지연, 대용량 한 줄 훅의 `eventignore`/`syntax off` 전역 누수 | [6. 기동과 대용량 파일 함정](#6-콜드-스타트-지연과-대용량-파일-훅의-전역-오염) |

<!-- more -->

---

## 1. 환경 기본기 점검: Vim 9 컴파일 특성 확인

설정을 건드리기 전에 먼저 현재 `vim` 바이너리가 Ubuntu 경량판(`vim-tiny`)이거나 8.x 구버전에 머물러 있지 않은지, 그리고 모던 비주얼과 LSP 구동에 필수인 5개 핵심 컴파일 특성 그룹이 모두 포함되어 있는지 확인합니다.

```bash
vim --version | head -n 4
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u
```

로컬 Ubuntu 22.04(Vim 9.2 Huge 빌드) 기준 정상 출력은 다음과 같습니다.

```text
VIM - Vi IMproved 9.2 (2026 Feb 14)
+clipboard
+popupwin
+python3/dyn
+termguicolors
+timers
+xterm_clipboard
```

각 특성 플래그가 빠졌을 때 발생하는 대표 증상과 해결 방향은 아래와 같습니다.

| 특성 플래그 | 누락 시 발생 증상 | 해결 방향 |
| :--- | :--- | :--- |
| `+termguicolors` | 24-bit 트루컬러 사용 불가, Catppuccin Mocha 색상이 심하게 틀어짐 | Ubuntu 24.04는 `apt install vim-gtk3`만으로 Vim 9.1이 설치됩니다. 22.04 기본 저장소는 8.2이므로 소스 컴파일하거나 Vim 9 PPA를 사용합니다. |
| `+popupwin` | `coc.nvim` 호버 문서와 둥근 자동 완성 팝업이 뜨지 않음 | `vim-gtk3`를 설치하거나 `--with-features=huge` 옵션으로 소스 컴파일합니다. |
| `+timers` | `coc.nvim` 비동기 이벤트 루프가 시작 자체를 거부함 | 위와 동일하게 Huge 또는 Normal 이상 빌드가 필요합니다. |
| `+clipboard` / `+xterm_clipboard` | `"+y` / `"+p`로 시스템 클립보드나 X11 선택 영역과 연동되지 않음 | `vim-gtk3`를 설치해 X11 클립보드 지원을 함께 확보합니다. |
| `+python3/dyn` 또는 `+python3` | `LeaderF` 등 Python 3에 의존하는 `vimplus` 플러그인에서 오류 발생 | 컴파일 시 `--enable-python3interp=dynamic` 옵션을 추가합니다(배포판 패키지는 정적 `+python3`로 빌드된 경우가 많습니다). |

---

## 2. 트루컬러 왜곡과 `tmux` 중첩 색상 및 물결 밑줄 저하

### 1. 증상: 일반 터미널에서는 정상이지만 `tmux`에 들어가면 색이 바래거나 흐려짐

Vim은 `$TMUX` 환경 변수가 있거나 `&term`이 `screen` 또는 `tmux`로 시작하면 기본적으로 24-bit RGB 이스케이프 시퀀스를 직접 전송하지 않습니다. `set termguicolors`를 켜 두어도 색상이 256색으로 되돌아갈 수 있습니다.

### 2. 최소 수정 (Vim + `tmux` 양쪽 정렬)

먼저 `~/.vimrc.custom.config` 상단에 명시적 RGB 시퀀스를 보강한 뒤 `termguicolors`를 활성화합니다.

```vim
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif
```

이어서 `~/.tmux.conf`(tmux 3.2a / 3.4 호환)를 점검해 트루컬러와 LSP 진단 물결 밑줄(Undercurl)을 호스트 터미널까지 함께 전달합니다.

```tmux
set -g default-terminal "tmux-256color"
set -as terminal-features ",xterm-256color:RGB"
set -ga terminal-overrides ",*256col*:Tc"
set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'
set -sg escape-time 10
```

> **주의**: `terminal-features`와 `terminal-overrides`는 tmux 클라이언트 기능 협상 옵션이므로 `tmux source-file ~/.tmux.conf`만 실행해서는 이미 연결된 클라이언트와 기존 팬에 반영되지 않습니다. 먼저 detach 후 재연결(또는 tmux 서버 재시작)하고 새 팬을 연 뒤 아래 검증 명령을 실행합니다.

### 3. 기대 검증 출력

```bash
# tmux에 RGB/Tc/Smulx/Setulc 기능이 로드되었는지 확인
tmux info | grep -E 'RGB|Tc|Smulx|Setulc'

# 24-bit 트루컬러와 붉은 물결 밑줄 검증
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

터미널에 붉은 물결 밑줄이 그어진 `Curly Undercurl OK`가 선명하게 표시되어야 합니다. 이어서 Vim 안에서 `:echo &term &termguicolors`를 실행했을 때 tmux 내부라면 `tmux-256color 1`(일반 터미널이라면 `xterm-256color 1`)이 출력되면 정상입니다.

---

## 3. 다크 반투명 유리 깨짐과 팝업 배경 비침

### 1. 증상 A: `highlight Normal guibg=NONE`을 넣었지만 다시 불러오면 불투명 배경으로 복귀함

`vimplus` 사용자가 가장 자주 겪는 함정입니다. `:colorscheme`을 실행할 때마다 기존 하이라이트 그룹이 모두 초기화됩니다. Vim 안에서 `:verbose hi Normal`과 `:verbose hi Pmenu`를 먼저 실행하면 배경색을 마지막으로 덮어쓴 스크립트와 줄 번호를 바로 확인할 수 있습니다.

올바른 방법은 **메인 편집 영역 투명 배경**과 **팝업 다크 단색 배경**을 하나의 함수에 통합하고, `autocmd ColorScheme *`를 먼저 등록한 뒤 폴백이 포함된 `colorscheme`을 실행하는 것입니다(이렇게 작성하면 새 머신에서 `catppuccin` 플러그인을 아직 설치하지 않은 상태에서도 `E185` 오류로 기동이 중단되지 않습니다).

```vim
function! s:ApplyTransparentCatppuccin() abort
    for l:grp in ['Normal', 'NonText', 'LineNr', 'SignColumn', 'EndOfBuffer']
        execute 'highlight ' . l:grp . ' ctermbg=NONE guibg=NONE'
    endfor
    " 자동 완성과 LSP 팝업은 다크 단색 배경과 스카이블루 테두리를 유지해 배경 비침 방지
    highlight Pmenu guibg=#1e1e2e guifg=#cdd6f4
    highlight PmenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight CocFloating guibg=#1e1e2e guifg=#cdd6f4
    highlight CocMenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight FloatBorder guibg=#1e1e2e guifg=#89b4fa
endfunction

augroup ModernVimBeautify
    autocmd!
    autocmd ColorScheme * call s:ApplyTransparentCatppuccin()
augroup END

try
    colorscheme catppuccin_mocha
    let g:airline_theme = 'catppuccin_mocha'
catch /^Vim\%((\a\+)\)\=:E185/
    colorscheme onedark
    let g:airline_theme = 'onedark'
endtry
```

터미널 자체가 여전히 단색 불투명 배경으로 보인다면 호스트 데스크톱 계층을 점검해야 합니다. Terminator에서는 배경 투명도를 켜야 하며, GNOME 환경에서는 *Blur my Shell* 화이트리스트가 블러 처리를 담당합니다(자세한 내용은 [Ubuntu GNOME 다크 반투명 유리와 듀얼 파일 관리자 트러블슈팅](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) 참고). 또한 `guibg=NONE`은 터미널 배경을 그대로 상속하므로, 밝은 테마 터미널이나 어두운 배경이 없는 SSH 클라이언트에서는 Catppuccin Mocha의 밝은 글자가 읽기 어려워집니다. 이 경우 `augroup ModernVimBeautify`를 주석 처리하면 기본 `#1e1e2e` 단색 배경으로 되돌릴 수 있습니다.

### 2. 증상 B: 자동 완성 메뉴와 호버 문서 뒤로 코드가 비쳐 글자가 뭉개짐

`Pmenu`와 `CocFloating`까지 `guibg=NONE` 반복문에 함께 넣으면 자동 완성 창이 코드를 덮을 때 앞뒤 글자가 겹쳐 알아보기 어려워집니다. 위 `s:ApplyTransparentCatppuccin()`처럼 팝업 그룹을 `#1e1e2e` 단색 배경으로 고정하고, `:verbose hi CocFloating`으로 실제 적용 출처를 확인합니다.

---

## 4. Airline 깨짐, 커서 형태 및 들여쓰기선 끊김

### 1. 상태 바 캡슐이 네모 `□`로 깨져 보임

원인은 대개 두 가지뿐입니다. 터미널에 Nerd Font v3 폰트를 지정하지 않았거나(또는 변경 후 터미널을 완전히 종료·재시작하지 않았거나), 웹페이지에서 Private Use Area 문자를 직접 복사해 오면서 인코딩이 손상된 경우입니다.

두 단계로 해결합니다.
1. 터미널 환경설정에서 고정폭 폰트를 `Sarasa Term SC Nerd`(또는 임의의 Nerd Font v3)로 지정한 뒤 **모든 터미널 창을 닫고 다시 실행**합니다.
2. `~/.vimrc.custom.config`에서 캡슐 구분자를 순수 ASCII 유니코드 이스케이프로 선언해 인코딩 오염을 원천 차단합니다.

```vim
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
```

### 2. `Esc` 반응이 눈에 띄게 느리거나 Insert 모드 커서가 계속 두꺼운 블록 형태임

- **Insert 모드 종료 지연**: `~/.vimrc.custom.config`에 `set ttimeoutlen=10`을 추가합니다(`0`으로 두면 SSH나 `tmux`처럼 지연 편차가 큰 구간에서 방향키 이스케이프 시퀀스가 `Esc` + 알파벳으로 쪼개질 수 있습니다).
- **모드별 커서 형태 미전환**: DECSCUSR 시퀀스를 추가해 Normal은 블록, Insert는 얇은 세로 막대, Replace는 밑줄 커서로 자동 전환합니다.

```vim
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"
```

### 3. `indentLine`이 JSON / Markdown 따옴표를 숨기고 스크롤 프레임을 떨어뜨림

기존 `indentLine` 플러그인은 `conceal` 기능에 의존하므로 JSON이나 Markdown을 편집할 때 큰따옴표와 백틱을 감춰 버리는 문제가 잦으며 대용량 파일에서 다시 그리기도 느려집니다. 이전에 `Yggdroot/indentLine`을 수동 설치했다면 설정에서 제거하고 `:PlugClean`을 실행한 뒤, Vim 9 코어가 기본 제공하는 `leadmultispace`로 교체합니다(`let &listchars` 형식을 쓰면 줄 끝 이스케이프 공백이 에디터에 의해 자동 삭제되어 `E474` 오류가 나는 문제를 피할 수 있습니다).

```vim
set list
let &listchars = 'tab:▸ ,trail:·,leadmultispace:│   '
```

> **적용 범위 안내**: 위의 `│   `(세로선 + 공백 3칸)는 4칸 들여쓰기 기반의 C/C++, Python, Go에 맞춰져 있습니다. 2칸 들여쓰기를 쓰는 YAML, JSON, TypeScript 파일에서는 `autocmd FileType yaml,json,typescript let &l:listchars = 'tab:▸ ,trail:·,leadmultispace:│ '` 한 줄을 추가해 파일 형식별로 맞춥니다.

---

## 5. `coc.nvim` + `clangd` 주요 오류와 둥근 테두리 미적용

자동 완성이 뜨지 않거나 정의 이동이 실패하거나 진단 경고가 화면을 뒤덮을 때는 **런타임 → 컴파일 데이터베이스 → 플러그인 충돌 → 팝업 설정** 4단계로 계층별로 좁혀 나갑니다.

1. **먼저 `:CocInfo`와 `:CocOpenLog`로 런타임 확인**: `coc.nvim`은 Node.js `>= 16.18`(Node.js 22 LTS 권장)을 요구하며 `clangd` 서비스 상태가 `running`인지 확인해야 합니다. 터미널에서는 `node -v`가 정상인데 Vim만 `node`를 찾지 못한다면(`nvm` 환경에서 빈번함) `~/.vimrc.custom.config`에 `let g:coc_node_path = '/path/to/node'`를 명시합니다. 언어 서버가 없다면 셸에서 `which clangd`를 확인한 뒤 `:CocInstall -sync coc-clangd`를 실행합니다.
2. **표준 라이브러리나 프로젝트 헤더 전체에 빨간 줄 표시**: 거의 대부분 프로젝트 루트에 `compile_commands.json`이 빠져 있습니다. CMake 프로젝트라면 `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON`을 켜고 생성된 파일을 프로젝트 루트에 심볼릭 링크합니다. Makefile 프로젝트라면 `bear`를 설치한 뒤 `bear -- make`를 한 번 실행합니다.
3. **구 `YouCompleteMe`와 `coc.nvim` 충돌**: 먼저 `grep -n YouCompleteMe ~/.vimplus/.vimrc`를 실행합니다. **구버전 `vimplus`가 실제로 YCM을 선언하고 있을 때만** `~/.vimrc.custom.plugins`에 `UnPlug 'ycm-core/YouCompleteMe'`를 넣습니다. 최신 `vimplus`는 이미 `coc.nvim`을 기본값으로 쓰므로 무작정 추가하면 `E716: Key not present in Dictionary: YouCompleteMe` 오류가 발생합니다.
4. **호버 문서에 둥근 테두리가 나타나지 않음**: `~/.vim/coc-settings.json`에서 세 종류의 팝업 모두에 `border`와 `rounded`를 명시적으로 켰는지 확인합니다(1절에서 확인한 `+popupwin` 지원이 선행 조건입니다).

```json
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false,
  "hover.floatConfig": { "border": true, "rounded": true },
  "suggest.floatConfig": { "border": true, "rounded": true },
  "diagnostic.floatConfig": { "border": true, "rounded": true }
}
```

---

## 6. 콜드 스타트 지연과 대용량 파일 훅의 전역 오염

### 1. `--startuptime`으로 기동을 늦추는 플러그인을 정확히 추적하기

감으로 플러그인을 지우지 말고 먼저 이전 로그를 삭제한 뒤 콜드 스타트 시간을 기록합니다. 하위 스크립트 포함 소요 시간(`self+sourced`) 오름차순으로 정렬하면 마지막 15줄이 가장 느린 항목입니다.

```bash
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q
sort -k2 -n /tmp/vim-startup.log | tail -n 15
```

`vimplus` 구성에서 `NERDTree`, `Airline`, `LeaderF`, `Tagbar`, `coc.nvim`을 모두 포함한 로컬 기준 콜드 스타트 시간은 **131.8ms**입니다. 측정치가 **350ms**를 넘는다면 흔한 원인 두 곳부터 점검합니다.
- **NERDTree 전체 파일명 정규식 하이라이트**: `g:NERDTreeExactMatchHighlightFullName = 0`과 `g:NERDTreePatternMatchHighlightFullName = 0`을 꺼 줍니다.
- **초장문 압축 라인 구문 강조 지연**: 한 줄 최대 강조 열 수 `set synmaxcol=300`과 동기화 줄 수 `syntax sync maxlines=200`으로 상한을 둡니다.

### 2. 널리 퍼진 대용량 파일 한 줄 훅의 치명적 함정

인터넷에서 가장 흔히 볼 수 있는 대용량 파일 보호 코드는 다음과 같습니다.

```vim
" 잘못된 예시: 이 코드를 그대로 복사하지 마세요!
autocmd BufReadPre * if getfsize(expand('<afile>')) > 2097152 | setlocal eventignore+=FileType | syntax off | endif
```

이 한 줄에는 같은 Vim 인스턴스의 이후 작업을 망가뜨리는 치명적인 함정 두 가지가 숨어 있습니다.
- `eventignore`는 **완전한 전역 옵션**이므로 `setlocal eventignore+=FileType`으로 작성해도 Vim 인스턴스 전체의 `FileType` 이벤트가 영구적으로 차단됩니다.
- `syntax off` 역시 전역으로 동작합니다. 결과적으로 5MB 로그 파일을 한 번 열어 본 뒤 같은 Vim에서 `:edit main.cpp`로 일반 소스 파일을 열면 구문 강조와 LSP가 완전히 사라집니다.

또한 `BufReadPre`에서만 `setlocal filetype=largefile`을 지정하면, Vim 코어가 파일을 다 읽고 `BufRead`로 넘어가는 시점에 `did_filetype`을 초기화하므로 `filetypedetect`가 여전히 `.cpp`를 C++로 판별해 `Tagbar`가 `ctags`를 동기 실행하면서 화면이 멈춰 버립니다.

올바른 해법은 **3단계 버퍼 단위 격리**입니다(전체 코드는 [Vim 9 다크 반투명 유리 개조 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)과 오픈소스 저장소 [`ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)의 `modules/vim9-frosted/vimrc.custom.config`에 수록되어 있습니다).
- `BufReadPre`: `>2MB` 파일을 읽는 순간에만 기존 `&eventignore`를 저장하고 `eventignore+=FileType,Syntax`를 임시 추가하며 `b:large_file = 1`, `b:coc_enabled = 0`을 설정합니다.
- `BufReadPost,BufWinEnter`(`BufEnter` 폴백 포함): 즉시 원래 `&eventignore`를 복원하고, 대용량 버퍼에 대해서만 `noautocmd setlocal filetype=largefile`과 `syntax=OFF`를 적용한 뒤 창 더티 플래그 `w:large_file_win_dirty = 1`을 표시합니다.
- 일반 소형 파일로 전환 시: `w:large_file_win_dirty`가 감지되면 `setlocal foldmethod< wrap< list< cursorline<`로 창 로컬 옵션을 원상 복구합니다.

실측 결과 Ubuntu 22.04(Vim 9.2 + `coc.nvim`)에서 `3.2MB`(38,000줄) `.cpp` 파일을 여는 데 **33.7ms**만 걸렸으며, Ubuntu 24.04(Vim 9.1)에서도 `3.3MB`(100,000줄) `.cpp` 파일이 즉시 열렸습니다. 일반 `.cpp` 파일로 돌아온 뒤에도 `ft=cpp`, 구문 강조, 자동 완성이 전역 오염 없이 온전히 복원되었습니다. 단, 이 모드는 대용량 버퍼에 `noswapfile`과 `undolevels=-1`을 적용해 실행 취소 이력과 크래시 복구를 비활성화하므로 대형 로그나 소스 열람에 적합하며 장시간 집중 편집에는 권장하지 않습니다.

---

## 7. 1분 자가 점검 체크리스트와 적용 경계

### 1. 수정 후 원샷 자가 점검 명령

```bash
# 1. Vim 버전과 핵심 컴파일 특성 확인
vim --version | head -n 2
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u

# 2. 콜드 스타트 소요 시간 확인 (기대 범위: 120ms~220ms)
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q && tail -n 5 /tmp/vim-startup.log

# 3. 비대화형으로 현재 테마, 트루컬러, 타임아웃 옵션 검증 (기대 출력: catppuccin_mocha 1 10)
vim --not-a-term -Nu ~/.vimrc -es -X \
  -c 'call writefile([printf("%s %d %d", get(g:, "colors_name", "none"), &termguicolors, &ttimeoutlen)], "/dev/stdout")' \
  -c 'qa!'
```

설정 파일 3개를 일일이 수동 편집하고 싶지 않다면 함께 제공하는 오픈소스 저장소로 모듈 단위 안전 배포를 진행할 수 있습니다(`--dry-run` 미리보기와 `--restore` 자동 스냅샷 롤백 내장).

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run --only vim9-frosted
./apply.sh --only vim9-frosted
```

### 2. 어떤 상황에서는 클래식 Vim 9 + `vimplus`에 머무르지 않는 편이 좋을까?

이 구성은 이미 `vimplus`의 쉼표(`,`) 키 바인딩에 익숙하고 C/C++, Go, Python, Shell을 주로 다루며 재구축 비용 없이 현대화하고 싶은 기존 사용자에게 가장 잘 맞습니다. 반면 아래 항목 중 하나라도 해당한다면 Neovim(`lazy.nvim` + `nvim-lspconfig` 등)으로 전환하는 편이 훨씬 수월합니다.

- **Tree-sitter** 증분 구문 트리 파싱, 시맨틱 텍스트 오브젝트, 정교한 다국어 인젝션 하이라이트에 강하게 의존하는 경우
- 서버 환경에 Node.js 22 LTS를 설치하기 어려운 경우(`coc.nvim`은 Node.js에 강하게 의존하지만 Neovim은 네이티브 Lua LSP 클라이언트를 내장하고 있습니다)
- Neovim 전용 생태계 플러그인(`telescope.nvim`, `oil.nvim`, AI 인라인 diff 플러그인 등)을 본격적으로 활용할 계획인 경우

---

## 시리즈 내비게이션

| 번호 | 글 제목 | 핵심 내용 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 개발 워크스테이션 구축 · 목차](/ko/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 풀체인 아키텍처 청사진, 오픈소스 툴킷 및 읽기 로드맵 |
| `#6` | [Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/) | 비침습 vimplus 개조: coc.nvim + clangd, 완전한 LSP 키 바인딩 및 듀얼 모드 Markdown 미리보기 |
| `#7` | [Neovim 전환 없이 비침습적으로 클래식 Vim 9 + vimplus를 모던 다크 반투명 유리 에디터로 개조하기](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 투명 배경, 둥근 단색 팝업, 캡슐형 상태 표시줄, Vim 9 네이티브 들여쓰기 가이드선 및 버퍼 단위 대용량 파일 최적화 |
| `#8` | [Ubuntu 핵심 개발 소프트웨어 풀체인 커스터마이징 및 생산성 정렬: VS Code / Cursor / tmux / Git Delta / fzf / Typora 올인원 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 세부 다듬기, 무플러그인 tmux 캡슐형 상태 바 및 모던 터미널 생산성 체인 |
| **`#9`** | **[Vim 9 + vimplus 트러블슈팅 빠른 참조](/ko/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)** (현재 편) | **컴파일 특성 점검, tmux 트루컬러·물결 밑줄 패스스루, 반투명 깨짐, coc.nvim 오류 및 대용량 파일 전역 오염 해결** |
