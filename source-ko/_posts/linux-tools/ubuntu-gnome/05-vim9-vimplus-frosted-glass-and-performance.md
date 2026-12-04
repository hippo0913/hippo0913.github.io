---
title: "Neovim 전환 없이 비침습적으로 클래식 Vim 9 + vimplus를 모던 다크 반투명 유리 에디터로 개조하기"
date: 2026-12-04 10:25:00
updated: 2026-12-04 11:05:00
tags:
  - Linux 환경
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 7
description: "Neovim으로 옮기거나 ~/.vimplus/.vimrc를 건드리지 않고, 사용자 커스텀 파일 3개만으로 클래식 Vim 9 + vimplus를 Catppuccin Mocha 다크 반투명 유리, 둥근 단색 팝업, 캡슐형 상태 표시줄, 130ms 콜드 스타트, 버퍼 단위 대용량 파일 프리징 방지 환경으로 업그레이드합니다."
cover: /img/ubuntu-gnome/05-vim9-cover.webp
---

"Vim을 모던 에디터로 개조하기"라는 주제가 나오면 커뮤니티 글 열 편 중 아홉 편은 첫 문장부터 "일단 Neovim + LazyVim으로 갈아타세요"라고 말합니다. 하지만 이미 Ubuntu에서 **클래식 Vim 9 + `vimplus` + `coc.nvim`** 조합이 손에 완전히 익어 있고 근육 기억이 쉼표(`,`) 리더 키에 맞춰져 있다면, 굳이 처음부터 다시 갈아엎고 Lua 생태계로 옮길 이유는 없습니다.

**사용자 커스텀 파일 3개**만 수정하면(`~/.vimplus/.vimrc` 본체는 절대 건드리지 않습니다) 클래식 Vim 9을 비주얼과 성능 모두 탄탄한 모던 다크 반투명 유리 터미널 에디터로 다듬을 수 있으며, 앞선 편들에서 구축한 Ubuntu 다크 반투명 데스크톱 및 VS Code / Cursor 배색과도 완벽하게 녹아듭니다.

- **일관된 다크 반투명 유리 비주얼**: `Catppuccin Mocha` 24-bit 트루컬러로 터미널의 반투명 블러 배경을 은은하게 비추되, `Pmenu` 자동 완성 메뉴와 `coc.nvim` 호버 문서 팝업은 **다크 단색 배경 + 스카이블루 둥근 테두리**를 유지해 개방감과 가독성을 모두 확보합니다.
- **모던한 인터랙션 디테일**: 둥근 캡슐형 `vim-airline` 상태 표시줄/탭 표시줄, 미니멀한 분할선, 파일 끝 빈 줄의 `~` 물결표 제거, 모드별 터미널 커서 자동 전환, 그리고 기존 `indentLine` 플러그인을 대체하는 **Vim 9 네이티브 `leadmultispace`** 들여쓰기 가이드선을 적용합니다.
- **절제되고 탄탄한 성능 최적화**: 전체 구성의 콜드 스타트 실측 약 **130ms**, 초장문 라인의 구문 강조 및 동기화 스캔 깊이 제한, 그리고 일반 코드 파일로 되돌아와도 부작용이 전혀 남지 않는 **진짜 버퍼 단위의 >2MB 대용량 파일 자동 경량화**를 구현합니다.

먼저 실기기 적용 결과부터 보겠습니다(Ubuntu 22.04 LTS + Terminator 다크 반투명 유리 + Vim 9.2 + `Sarasa Term SC Nerd`).

![Vim 9 + vimplus 다크 반투명 유리 실기기 화면: Catppuccin Mocha 투명 배경, NERDTree 아이콘, Vim 9 네이티브 세로 들여쓰기 가이드선 및 둥근 캡슐형 상태 표시줄](/img/ubuntu-gnome/05-vim9-overview.webp)

<!-- more -->

---

## 1. 실측 기준선과 비침습 3파일 경계

이 구성은 **단독으로 그대로 재현**할 수도 있고, 본 시리즈의 [Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/)를 잇는 비주얼·성능 심화 마무리 편으로 이어서 적용할 수도 있습니다.

| 항목 | 실기기 측정 기준선 |
| :--- | :--- |
| 시스템 및 에디터 | Ubuntu 22.04 LTS + Vim 9.2 + `vimplus` + `coc.nvim` (`clangd`) |
| 터미널 및 폰트 | Terminator (반투명 유리 배경) + `Sarasa Term SC Nerd` |
| 배색 체계 | `Catppuccin Mocha` (VS Code / Cursor와 동일한 팔레트 유지) |
| 기동 속도 | 콜드 스타트 실측 약 **131.8ms** (`NERDTree` / `Airline` / `LeaderF` / `Tagbar` / `coc.nvim` 포함) |

추후 업그레이드나 롤백 시 부담이 전혀 없도록 모든 변경은 아래 **사용자 계층 파일 3개** 안으로 엄격히 제한하며, `~/.vimplus/.vimrc` 본체는 수정하지 않습니다.

1. `~/.vimrc.custom.plugins`: `catppuccin/vim` 테마 플러그인 1줄만 추가합니다.
2. `~/.vimrc.custom.config`: 트루컬러, 계층형 투명 배경, 캡슐형 상태 표시줄, Vim 9 네이티브 들여쓰기 가이드선, 성능 및 대용량 파일 훅을 담습니다.
3. `~/.vim/coc-settings.json`: `coc.nvim`의 자동 완성, 호버 문서, 진단 팝업에 둥근 테두리를 활성화합니다.

---

## 2. 1단계: `catppuccin/vim` 테마 플러그인 설치

`~/.vimrc.custom.plugins`에 공식 Vim 테마 플러그인(`catppuccin_mocha` 배색과 전용 `vim-airline` 테마 포함)을 한 줄 추가합니다.

```vim
" ~/.vimrc.custom.plugins
Plug 'catppuccin/vim', { 'as': 'catppuccin' }
```

Vim에서 `,s`로 설정을 다시 불러온 뒤 `,,i`(또는 `:PlugInstall`)를 실행해 설치합니다. 터미널에서 GitHub 직접 연결이 간헐적으로 타임아웃된다면 아래의 얕은 클론 명령 한 줄로 `vim-plug` 디렉터리에 바로 내려받을 수도 있습니다.

```bash
git clone --depth=1 https://github.com/catppuccin/vim.git ~/.vim/plugged/catppuccin
```

---

## 3. 2단계: 핵심 커스터마이징 및 성능 최적화 설정 (`~/.vimrc.custom.config`)

`~/.vimrc.custom.config` 맨 아래에 통째로 붙여 넣을 수 있는 전체 설정입니다. 자주 밟는 함정을 피할 수 있도록 주요 결정의 이유도 함께 정리해 두었습니다.

```vim
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 현대 터미널 커스터마이징 및 성능 최적화 (Catppuccin Mocha + 프로스트 배경 투과 + Buffer 단위 대용량 파일 보호)
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""

" 1. 24-bit 트루컬러 (tmux / screen 중첩 터미널 호환, 256색으로의 색상 저하 방지)
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif

" 2. 계층형 투명 정책: 메인 편집 영역은 터미널 프로스트 배경을 투과하고, 자동완성 메뉴와 coc 팝업 창은 어두운 불투명 단색 유지
function! s:ApplyTransparentCatppuccin() abort
    for l:grp in ['Normal', 'NonText', 'LineNr', 'SignColumn', 'EndOfBuffer', 'Folded', 'FoldColumn', 'StatusLineNC', 'TabLineFill']
        execute 'highlight ' . l:grp . ' ctermbg=NONE guibg=NONE'
    endfor
    highlight VertSplit ctermbg=NONE guibg=NONE guifg=#45475a
    highlight CursorLine ctermbg=NONE guibg=#2a2b3d
    highlight CursorLineNr ctermbg=NONE guibg=NONE guifg=#89b4fa gui=bold
    highlight LineNr guifg=#6c7086
    highlight SpecialKey guifg=#45475a
    highlight Whitespace guifg=#3b3d52
    " 자동완성과 LSP 팝업 창은 Catppuccin Base 불투명 배경 + 스카이블루 테두리를 유지해 배경 글자가 비쳐 가독성이 떨어지는 것을 방지
    highlight Pmenu guibg=#1e1e2e guifg=#cdd6f4
    highlight PmenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight PmenuSbar guibg=#313244
    highlight PmenuThumb guibg=#585b70
    highlight CocFloating guibg=#1e1e2e guifg=#cdd6f4
    highlight CocMenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight FloatBorder guibg=#1e1e2e guifg=#89b4fa
endfunction

" colorscheme 실행 전에 ColorScheme 자동 명령을 먼저 등록해야 최초 테마 로드 시 즉시 배경 투과가 적용됨
augroup ModernVimBeautify
    autocmd!
    autocmd ColorScheme * call s:ApplyTransparentCatppuccin()
augroup END

" Catppuccin Mocha 안전 전환: 새 머신에서 플러그인 설치가 아직 끝나지 않았을 때 onedark로 우아하게 폴백하여 시작 오류 중단 방지
try
    colorscheme catppuccin_mocha
    let g:airline_theme = 'catppuccin_mocha'
catch /^Vim\%((\a\+)\)\=:E185/
    colorscheme onedark
    let g:airline_theme = 'onedark'
endtry

" 3. 미니멀 분할 세로선 & 파일 끝 빈 줄의 ~ 물결표 제거
set fillchars+=eob:\ ,vert:│

" 4. 둥근 캡슐 스타일 Airline 상태 표시줄 (Sarasa Term SC Nerd 등 Nerd Font 필요)
"    순수 ASCII Unicode 이스케이프 표기를 사용해 웹 복사 시 깨짐이 없으며, Vim 9에서 원본 리터럴과 바이트 단위로 동일
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
let g:airline#extensions#tabline#left_sep = "\ue0b4"
let g:airline#extensions#tabline#left_alt_sep = "\ue0b5"

" 모드별 터미널 커서 모양 자동 전환 (Normal 블록 / Insert 얇은 세로선 / Replace 밑줄)
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"

" 5. 인터랙션 감각 및 Vim 9 네이티브 얇은 세로선 들여쓰기 가이드 (플러그인 없이 indentLine 대체)
set ttimeoutlen=10
set scrolloff=5
set sidescrolloff=5
set mouse=a
set number
set norelativenumber
set list
set listchars=tab:▸\ ,trail:·,leadmultispace:│\ \ \ 

" 추후 상대 줄 번호 점프(예: 6j / 8k)에 익숙해지면 아래 주석만 해제하면 됨
" set relativenumber

" 6. 렌더링 성능 및 >2MB 대용량 파일 Buffer 단위 프리징 방지 보호
set synmaxcol=300
syntax sync maxlines=200
let g:NERDTreeExactMatchHighlightFullName = 0
let g:NERDTreePatternMatchHighlightFullName = 0

function! s:RestoreLargeFileEventIgnore() abort
    if exists('s:large_file_saved_ei')
        let &eventignore = s:large_file_saved_ei
        unlet s:large_file_saved_ei
    endif
endfunction

function! s:HandleLargeFilePre() abort
    let l:file = expand('<afile>')
    if empty(l:file)
        return
    endif
    let l:size = getfsize(l:file)
    if l:size > 2 * 1024 * 1024 || l:size == -2
        let b:large_file = 1
        let b:coc_enabled = 0
        let b:current_syntax = 'largefile'
        if !exists('s:large_file_saved_ei')
            let s:large_file_saved_ei = &eventignore
        endif
        " 대용량 파일을 읽는 순간에만 FileType/Syntax를 차단하고 읽기 직후 복원하여 다른 Buffer를 절대 오염시키지 않음
        set eventignore+=FileType,Syntax
        setlocal noswapfile undolevels=-1 bufhidden=unload
    endif
endfunction

function! s:ApplyLargeFileLocal() abort
    call s:RestoreLargeFileEventIgnore()
    if get(b:, 'large_file', 0)
        noautocmd setlocal filetype=largefile
        setlocal syntax=OFF foldmethod=manual nowrap nolist nocursorline
        let w:large_file_win_dirty = 1
    elseif exists('w:large_file_win_dirty')
        unlet w:large_file_win_dirty
        setlocal foldmethod< wrap< list< cursorline<
    endif
endfunction

augroup LargeFileOptimize
    autocmd!
    autocmd BufReadPre * call s:HandleLargeFilePre()
    autocmd BufReadPost,BufWinEnter * call s:ApplyLargeFileLocal()
    autocmd BufEnter * call s:RestoreLargeFileEventIgnore()
augroup END
```

이 설정 안에는 **함정을 원천 차단하는 5가지 설계 포인트**가 숨어 있습니다.

1. **왜 `autocmd ColorScheme *`를 `colorscheme` 호출보다 먼저 등록해야 할까?**
   많은 설정이 파일 끝부분에 `colorscheme xxx`를 먼저 쓰고 그 아래에 `highlight Normal guibg=NONE`을 나열합니다. 이렇게 하면 중간에 테마를 바꾸거나 설정을 리로드하는 순간 투명 하이라이트가 바로 풀려 버립니다. `ColorScheme` 훅을 먼저 등록한 뒤 `try/catch`로 테마를 전환하면 첫 로딩부터 즉시 적용되고, 새 머신에 아직 `catppuccin`을 설치하지 않았더라도 `onedark`로 안전하게 폴백됩니다.
2. **왜 "메인 배경 투명 + 팝업 단색 배경" 계층형 설계가 필수일까?**
   `Pmenu`와 `CocFloating`까지 투명하게 만들어 버리면 자동 완성 메뉴와 호버 문서가 코드 위에 겹쳤을 때 뒤쪽의 알록달록한 코드가 비쳐 글자가 뭉개집니다. 팝업에만 Catppuccin Base 다크 단색(`#1e1e2e`), 스카이블루 테두리(`#89b4fa`), 고대비 선택 막대(`#3584e4`)를 고정하면 데스크톱의 반투명 감성과 IDE 수준의 가독성을 동시에 지킬 수 있습니다.
3. **왜 Airline 캡슐 구분자를 문자 그대로 붙이지 않고 `"\ue0b4"`–`"\ue0b7"`로 적었을까?**
   Powerline 확장 둥근 문자는 Private Use Area(사용자 정의 영역)에 속해 웹 블로그에 원문 그대로 올리면 네모 기호 `□`로 깨지거나 복사 시 엉뚱한 문자가 섞이기 쉽습니다. Vim 9에서 큰따옴표 유니코드 이스케이프 `"\ue0b4"`는 리터럴 문자와 **바이트 단위로 완전히 동일**하므로 복사해도 깨질 일이 없습니다.
4. **왜 `indentLine` 대신 Vim 9 네이티브 `leadmultispace`를 쓰고 `ttimeoutlen=10`으로 잡았을까?**
   - `indentLine`은 `conceal` 메커니즘으로 버퍼 표시를 덮어쓰기 때문에 JSON/Markdown 따옴표 표시를 방해하기 쉽고 대용량 파일 스크롤 시 다시 그리는 비용도 큽니다. 반면 Vim 9 네이티브 `listchars=...,leadmultispace:│\ \ \ `는 C 코어가 직접 렌더링하므로 플러그인 없이 빠르고 텍스트를 훼손하지 않습니다.
   - `vimplus` 기본값은 기본 키코드 타임아웃이나 `0`을 쓸 수 있는데, `ttimeoutlen=10`으로 지정하면 `Esc`로 Insert 모드를 빠져나올 때 체감 지연이 사라지면서도 `0`보다 안정적이어서 SSH / tmux 고지연 환경에서 방향키 이스케이프 시퀀스가 쪼개지는 문제를 피할 수 있습니다.
5. **왜 대용량 파일 훅에 단순히 `syntax off`를 쓰거나 `BufReadPre`에서만 `filetype=largefile`을 지정하면 안 될까?**
   - 인터넷에 널리 퍼진 한 줄짜리 대용량 파일 스니펫은 흔히 `autocmd BufReadPre * ... | setlocal eventignore+=FileType foldmethod=manual noswapfile | syntax off`처럼 작성합니다. 여기에는 전역 부작용이 두 개 숨어 있습니다. `eventignore`는 전역 전용 옵션이라 `setlocal eventignore+=FileType`을 써도 전역 `&eventignore`가 영구 변경되어 같은 Vim 인스턴스에서 이어서 여는 작은 파일들까지 `FileType`이 동작하지 않게 되며, `syntax off`는 Vim 인스턴스 전체의 구문 강조를 꺼 버립니다.
   - 그렇다고 `eventignore`와 `syntax off`만 빼고 `BufReadPre`에서 `setlocal filetype=largefile`만 설정하면, Vim 코어의 `readfile()`이 `BufRead` 진입 시 `did_filetype`을 초기화하기 때문에 `filetypedetect`가 여전히 `*.cpp -> setf cpp`를 실행해 버립니다. 그 결과 `tagbar`가 수 MB짜리 `.cpp` 파일에 동기적으로 `ctags`를 돌려 에디터가 멈춥니다.
   - 위의 3단 훅은 `~/.vimrc.custom.config`에 등록되므로 실행 순서가 정확히 **`filetypedetect` 뒤이자 `coc_nvim` 및 `TagbarAutoCmds` 앞**에 놓입니다. `BufReadPre`는 파일을 읽어 들이는 순간에만 `FileType,Syntax`를 잠시 막고, `BufReadPost / BufWinEnter`(`BufEnter` 안전망 포함)에서 즉시 전역 `&eventignore`를 복구하는 동시에 대용량 파일 버퍼에만 `noautocmd setlocal filetype=largefile` + `syntax=OFF`를 적용해 `coc.nvim`과 `tagbar`가 `0ms`로 건너뛰게 합니다. 또 창 더티 플래그 `w:large_file_win_dirty = 1`을 두어 일반 작은 파일로 전환될 때 `setlocal foldmethod< wrap< list< cursorline<`로 창 로컬 옵션을 원상 복구하므로, **대용량 파일은 즉시 열고 작은 파일에는 부작용이 전혀 남지 않습니다**.

---

## 4. 3단계: `coc.nvim` 둥근 단색 팝업 활성화 (`~/.vim/coc-settings.json`)

앞서 정의한 `CocFloating`과 `FloatBorder` 하이라이트 그룹에 맞춰 `~/.vim/coc-settings.json`에서 호버 문서, 자동 완성 팝업, 진단 팝업 모두에 둥근 테두리를 켭니다.

```json
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false,
  "hover.floatConfig": {
    "border": true,
    "rounded": true
  },
  "suggest.floatConfig": {
    "border": true,
    "rounded": true
  },
  "diagnostic.floatConfig": {
    "border": true,
    "rounded": true
  }
}
```

저장 후 `compile_commands.json`이 있는 C++ 파일을 열어 자주 쓰는 두 가지 팝업 시나리오를 확인해 봅니다.

1. **`K` 키로 심볼 호버 문서 조회**: 다크 단색 `#1e1e2e` 팝업과 `#89b4fa` 얇은 둥근 테두리가 반투명 코드 위에 선명하게 떠서 함수 시그니처, 매개변수 타입, 문서 주석이 뒤쪽 글자와 겹치지 않고 깔끔하게 읽힙니다.

![coc.nvim 호버 문서 둥근 다크 단색 팝업 실기기 화면 (#1e1e2e 단색 배경 + #89b4fa 테두리)](/img/ubuntu-gnome/05-vim9-coc-hover.webp)

2. **Insert 모드에서 `cache_.` 입력 시 `clangd` 자동 완성**: 왼쪽 아래 상태 표시줄이 민트 그린 `INSERT` 캡슐로 매끄럽게 바뀌고 커서가 얇은 세로선(`\e[6 q`)으로 자동 전환되며, 또렷한 둥근 다크 단색 자동 완성 후보 창이 뜹니다.

![coc.nvim Insert 모드 둥근 자동 완성 팝업 및 세로선 커서 실기기 화면](/img/ubuntu-gnome/05-vim9-coc-completion.webp)

---

## 5. 4단계: 기동 시간, 설정 상태 및 대용량 파일 격리 검증

설정을 마친 뒤 감에만 의존하지 말고, 아래 세 가지 실측 명령으로 속도, 옵션 적용 여부, 대용량 파일 격리를 전부 검증합니다.

### 1. 콜드 스타트 소요 시간 측정

```bash
vim --startuptime /tmp/vim-startup.log +q && tail -n 15 /tmp/vim-startup.log
```

실기기 측정 마지막 줄은 아래와 같습니다(총 **131.8ms**로 일상에서 `vim`을 입력하면 체감 지연 없이 즉시 열립니다).

```text
078.115  002.935  002.935: sourcing ~/.vim/plugged/vim-fugitive/autoload/fugitive.vim
079.517  000.961  000.961: sourcing ~/.vim/plugged/tagbar/autoload/tagbar.vim
094.370  000.292  000.292: sourcing ~/.vim/plugged/tagbar/autoload/tagbar/types/uctags.vim
130.744  080.976: opening buffers
130.884  000.043  000.043: sourcing ~/.vim/plugged/LeaderF/autoload/lfMru.vim
131.598  000.811: BufEnter autocommands
131.600  000.002: editing files in windows
131.792  000.031  000.031: sourcing ~/.vim/plugged/vim-airline/autoload/airline/extensions/tabline/buflist.vim
```

### 2. 테마 및 핵심 옵션 확인

Vim 명령줄에서 다음을 실행합니다.

```vim
:echo g:colors_name &termguicolors &number &relativenumber
```

차례대로 테마 이름, 24-bit 트루컬러 활성화, 절대 줄 번호 활성화, 상대 줄 번호 비활성화가 아래처럼 출력되면 정상입니다.

```text
catppuccin_mocha 1 1 0
```

### 3. >2MB 대용량 파일 버퍼 단위 격리 듀얼 머신 실측

**Ubuntu 22.04**와 **Ubuntu 24.04** 두 대의 실기기에서 각각 3MB+ 초대형 `.cpp` 파일과 일반 소형 `.cpp` 파일을 만들어 `:edit large.cpp -> :edit small.cpp` 경로와 명령줄 직접 실행 `vim large.cpp -> :edit small.cpp` 경로를 모두 테스트했으며, 결과는 완전히 일치했습니다.

| 실측 환경 | 테스트 샘플 | 대용량 파일 로딩 상태 | 같은 창에서 작은 `.cpp`로 복귀 시 상태 |
| :--- | :--- | :--- | :--- |
| **Ubuntu 22.04** + Vim 9.2 + `coc.nvim` + `tagbar` | `3.2MB` (38,000줄) `.cpp` → `88B` `.cpp` | **`0.0337s` (33.7ms 즉시 열기)**<br>`b:large_file=1`, `b:coc_enabled=0`, `ft=largefile`, `syn=OFF`, `synID=` (비어 있음), `ul=-1`, `foldmethod=manual`, `list=0`, `cursorline=0` | `b:large_file=0`, `ft=cpp`, `syn=cpp`; 구문 강조 그룹 완전 정상 (`#include → cInclude`, `int → cType`, 문자열 `→ cppString`); `list=1`, `cursorline=1` 자동 복원; `&g:eventignore` 비어 있음 및 `g:syntax_on=1` |
| **Ubuntu 24.04** + Vim 9.1 + `YouCompleteMe` | `3.3MB` (100,000줄) `.cpp` → 작은 `.cpp` | `ft=largefile`, `syn=OFF`, 무거운 파싱 건너뛰고 즉시 열기 | `ft=cpp`, `syn=cpp`, `cInclude`/`cType` 강조 및 `list=1` 완전 복원, 전역 잔여 영향 없음 |

---

## 6. 필요에 따른 미세 조정 및 원클릭 백업·롤백

### 1. 자주 쓰는 선택형 토글 3가지

| 원하는 동작 | 수정 위치 (`~/.vimrc.custom.config`) |
| :--- | :--- |
| **반투명 유리 대신 순수 다크 단색 배경을 원할 때** | `augroup ModernVimBeautify` 블록 전체(약 4줄)를 주석 처리하면 `catppuccin_mocha` 기본 `#1e1e2e` 다크 단색 배경이 그대로 유지됩니다. |
| **`6j` / `8k` 같은 상대 줄 번호 이동에 익숙할 때** | `" set relativenumber`의 주석을 해제하면 `set number`와 결합된 하이브리드 줄 번호(현재 줄은 절대 번호, 위아래는 상대 거리)가 활성화됩니다. |
| **줄 끝 공백의 작은 점(`·`)을 숨기고 싶을 때** | `listchars`에서 `trail:·,`를 제거해 `set listchars=tab:▸\ ,leadmultispace:│\ \ \ `로 바꿉니다. |

### 2. 원클릭 백업과 무손실 롤백

작업 전 백업 습관을 들여 두면 좋습니다. 명령어 한 줄로 사용자 계층 파일 3개의 스냅샷을 남기고, 언제든 원래 상태로 흔적 없이 되돌릴 수 있습니다.

```bash
# 원클릭 백업
mkdir -p ~/.local/share/vim-beautify-backup && \
cp -a ~/.vimrc.custom.plugins ~/.vimrc.custom.config ~/.vim/coc-settings.json ~/.local/share/vim-beautify-backup/

# 원클릭 롤백 (플러그인 디렉터리까지 함께 정리하려면 rm -rf ~/.vim/plugged/catppuccin 추가)
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.plugins ~/.vimrc.custom.plugins && \
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.config ~/.vimrc.custom.config && \
cp -a ~/.local/share/vim-beautify-backup/coc-settings.json ~/.vim/coc-settings.json
```

여기까지 완료하면 클래식 Vim 9 + `vimplus`가 비주얼과 성능 모두 데스크톱 다크 반투명 유리 체계에 완전히 정렬됩니다. 매일 손에서 놓지 않는 **VS Code / Cursor 세부 다듬기, 무플러그인 `tmux` 캡슐형 상태 바(Vim 트루컬러 및 LSP 물결 밑줄 패스스루 포함), `git-delta` / `fzf` / `fd` / `zoxide` 터미널 생산성 체인, 그리고 Typora / Guake / gedit**까지 모두 동일한 `Catppuccin Mocha` 언어로 맞추고 싶다면 다음 완결 실전 편을 이어서 읽어 보세요 👉 [Ubuntu 핵심 개발 소프트웨어 풀체인 커스터마이징 및 생산성 정렬: VS Code / Cursor / tmux / Git Delta / fzf / Typora 올인원 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/).

---

## 시리즈 내비게이션

| 번호 | 글 제목 | 핵심 내용 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 개발 워크스테이션 구축 · 목차](/ko/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 풀체인 아키텍처 청사진, 듀얼 머신 기준선 및 읽기 로드맵 |
| `#1` | [Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드](/ko/2026/04/02/linux-tools/gnome-setup/) | 기본 입문: GNOME 확장 설치, 창 동작 습관 및 X11/Wayland 선택 |
| `#2` | [Ubuntu GNOME 다크 반투명 유리 데스크톱 프레임워크와 듀얼 파일 관리자 투명도 통일 트러블슈팅 (22.04 / 24.04)](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + 다이내믹 배경화면, Blur my Shell 튜닝 및 Nautilus/Nemo 트러블슈팅 |
| `#3` | [Ubuntu 폰트 렌더링, fontconfig 강제 바인딩, fcitx5 커스터마이징 및 단축키 트러블슈팅](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, 강제 바인딩 및 입력기 트러블슈팅 |
| `#4` | [툴킷 간 이질감 해소: 터미널 CLI 도구, Qt5, VS Code/Cursor 및 Chrome 다크 통합](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, qt5ct 통합 배색, 에디터 및 Chrome 무손실 스크립트 |
| `#5` | [전원 버튼부터 잠금 화면까지 풀체인 완결 루프: GRUB, Plymouth, GDM 무손실 커스터마이징과 원클릭 롤백](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | GRUB baseline JPEG, Plymouth bgrt, 무손실 GDM 및 전역 롤백 매트릭스 |
| `#6` | [Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/) | 비침습 vimplus 개조: coc.nvim + clangd, 완전한 LSP 키 바인딩 및 듀얼 모드 Markdown 미리보기 |
| **`#7`** | **[Neovim 전환 없이 비침습적으로 클래식 Vim 9 + vimplus를 모던 다크 반투명 유리 에디터로 개조하기](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)** (현재 편) | **Catppuccin Mocha 투명 배경, 둥근 단색 팝업, 캡슐형 상태 표시줄, Vim 9 네이티브 들여쓰기 가이드선 및 버퍼 단위 대용량 파일 최적화** |
| `#8` | [Ubuntu 핵심 개발 소프트웨어 풀체인 커스터마이징 및 생산성 정렬: VS Code / Cursor / tmux / Git Delta / fzf / Typora 올인원 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 세부 다듬기, 무플러그인 tmux 캡슐형 상태 바, delta/fzf/fd/zoxide 생산성 체인 및 Typora/Guake/gedit 마무리 |
