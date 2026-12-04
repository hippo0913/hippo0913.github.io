---
title: Ubuntu vimplus 설치 및 설정 가이드
date: 2026-04-01 15:30:00
updated: 2026-12-04 10:20:00
tags:
  - Linux 환경
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 6
description: "Ubuntu에서 비침습적으로 vimplus를 개조해 모던 Vim 9 터미널 개발 환경을 구축하는 가이드입니다. YCM 대신 coc.nvim + clangd를 도입해 자동 완성/정의 이동/호버 문서/심볼 이름 변경과 glow + 브라우저 듀얼 모드 Markdown 미리보기를 한 번에 구성합니다."
cover: /img/covers/linux-tools.webp
---

> hippo: Ubuntu 터미널에서 Vim으로 C/C++와 Markdown을 편하게 작성하고 싶지만 플러그인 구성을 처음부터 직접 짜기는 번거로우신가요? 저는 `vimplus`로 기본 뼈대를 잡고, 자동 완성 엔진만 컴파일이 필요 없고 응답이 빠른 `coc.nvim + clangd`로 교체한 뒤 모든 변경 사항을 사용자 커스텀 파일에 모아 두었습니다. 여기에 브라우저와 터미널 듀얼 모드 Markdown 미리보기까지 함께 연동했습니다. 이 글에서는 그대로 재현할 수 있는 전체 구축 과정을 정리합니다.

---

## 1. 구성 방향과 비침습 원칙

[vimplus](https://github.com/chxuan/vimplus)는 클래식한 Vim C/C++ 원클릭 설정 프레임워크로, `NERDTree`(파일 트리), `LeaderF`(퍼지 검색), `Tagbar`(심볼 아웃라인), `vim-airline`(상태 표시줄), 그리고 손에 잘 익는 쉼표(`,`) 리더 키 단축키 세트를 기본 제공합니다.

하지만 원본 문서 그대로 최신 Ubuntu(22.04 / 24.04)에 적용하면 피할 수 없는 두 가지 불편함이 있습니다.
1. 원본의 기본 자동 완성 엔진은 **YouCompleteMe(YCM)**로, 무거운 C++ 의존성을 로컬에서 내려받아 컴파일해야 하므로 시간이 오래 걸리고 Python / Clang 버전 충돌 오류를 만나기 쉽습니다.
2. 원본에는 Markdown 실시간 미리보기가 없고, 최신 LSP(Language Server Protocol, 언어 서버 프로토콜)가 제공하는 호버 문서, 심볼 이름 변경, 원클릭 Quickfix 기능도 빠져 있습니다.

따라서 이 글에서는 **"프레임워크 기반 + 비침습 사용자 계층 오버라이드"** 엔지니어링 방식을 채택합니다.
- `~/.vimplus/.vimrc`는 기본 골격으로 유지하고 **직접 수정하지 않습니다**.
- 플러그인 추가·비활성화는 `~/.vimrc.custom.plugins`, 키 바인딩과 동작은 `~/.vimrc.custom.config`, LSP 옵션은 `~/.vim/coc-settings.json`에 분리해 작성합니다.
- YCM 대신 **`coc.nvim` + `clangd`**를 사용하고 **`markdown-preview.nvim` + `glow`**를 통합함으로써 컴파일 함정을 피하고, 이후 비주얼 커스터마이징과 성능 최적화를 계속 덧입히기 쉬운 구조를 만듭니다.

<!-- more -->

---

## 2. 시스템 및 런타임 의존성 설치

먼저 컴파일 도구 체인, 심볼 인덱싱, Node.js(`coc.nvim` 런타임), `clangd`, 그리고 터미널 Markdown 렌더러 `glow`를 한 번에 설치합니다.

```bash
# 1. 기본 시스템 의존성
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim clangd terminator

# 2. Node.js 22 LTS (coc.nvim 및 markdown-preview.nvim 런타임)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 3. yarn (markdown-preview.nvim 빌드에 필요)
sudo npm install -g yarn

# 4. glow (터미널에서 Markdown 직접 렌더링)
sudo snap install glow
```

핵심 의존성별 역할은 다음과 같습니다.

| 컴포넌트 | 역할 |
| :--- | :--- |
| `vim` | Ubuntu 22.04/24.04 기본 제공 또는 업그레이드된 Vim 9.x 권장 (`vim --version \| head -n 1`로 확인) |
| `universal-ctags` / `ack-grep` | 각각 `Tagbar` 심볼 아웃라인과 `LeaderF` 전체 검색을 구동 |
| `nodejs` + `yarn` | `coc.nvim` 비동기 LSP 프로세스 실행 및 `markdown-preview.nvim` 빌드에 사용 |
| `clangd` | C/C++ 언어 서버. 자동 완성, 정의로 이동, 참조 조회, 실시간 진단 제공 |
| `glow` | 경량 터미널 Markdown 렌더러. 독립 창 또는 Vim 내장 터미널 분할 창에서 문서 열람 지원 |

설치를 마친 뒤 버전을 확인합니다.

```bash
vim --version | head -n 1
node --version    # 기대값 v22.x
yarn --version
clangd --version
glow --version
```

---

## 3. vimplus 설치 및 커스텀 플러그인 계층 구성

### 3.1 vimplus 클론 및 초기화

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

스크립트가 `~/.vimrc -> ~/.vimplus/.vimrc` 심볼릭 링크를 자동으로 만들고, 홈 디렉터리에 두 개의 사용자 커스텀 진입 파일을 생성합니다.
- `~/.vimrc.custom.plugins`: 추가 설치하거나 비활성화할 플러그인을 전용으로 관리합니다.
- `~/.vimrc.custom.config`: 기본 옵션, 키 매핑, 테마 설정을 전용으로 오버라이드합니다.

### 3.2 `~/.vimrc.custom.plugins`에 coc.nvim 및 Markdown 미리보기 선언

`~/.vimrc.custom.plugins`를 열어 원본 YCM을 비활성화하고 `coc.nvim`과 `markdown-preview.nvim`을 추가합니다.

```vim
" ~/.vimrc.custom.plugins
" 무겁고 컴파일이 까다로운 YouCompleteMe를 비활성화하고 coc.nvim + clangd로 대체
UnPlug 'ycm-core/YouCompleteMe'

" 현대 LSP 클라이언트 및 브라우저 Markdown 실시간 미리보기
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
```

### 3.3 플러그인 일괄 설치

```bash
vim -c "PlugInstall" -c "q" -c "q"
```

> **팁**: `:PlugInstall` 단계에서 `markdown-preview.nvim`이 `yarn install` 오류를 낸다면 전체 플러그인을 다시 설치할 필요 없이 해당 디렉터리로 들어가 수동으로 한 번만 실행하면 됩니다.
> ```bash
> cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
> ```

---

## 4. coc.nvim 인터랙션 경험 및 듀얼 모드 Markdown 미리보기 설정

### 4.1 `~/.vimrc.custom.config`에 LSP 및 미리보기 단축키 일괄 구성

`coc.nvim`을 설치한 뒤 "자동 완성에서 `Enter`를 눌러도 확정되지 않는다", "`gd` 정의 이동이 가끔 먹히지 않는다"고 느끼는 경우가 많습니다. 원인은 편리한 인터랙션 매핑이 빠졌고, `gd`/`gr` 키를 `vimplus` 기본 매핑이 먼저 점유하고 있기 때문입니다. 아래 내용을 `~/.vimrc.custom.config`에 기록하면 한 번에 해결됩니다.

```vim
" ~/.vimrc.custom.config

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 1. coc.nvim 자동완성, 점프 및 진단 경험 강화
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 좌측 사인 컬럼을 항상 유지하여 빨강/노랑 진단 아이콘 표시 시 코드가 좌우로 흔들리는 현상 방지
set signcolumn=yes
" CursorHold 트리거 시간을 기본 4000ms에서 300ms로 줄여 진단 및 하이라이트 반응 속도 향상
set updatetime=300

" Tab / Shift-Tab으로 자동완성 후보 탐색, Enter로 선택 항목 확정
inoremap <silent><expr> <TAB>
      \ coc#pum#visible() ? coc#pum#next(1) :
      \ CheckBackspace() ? "\<Tab>" :
      \ coc#refresh()
inoremap <expr><S-TAB> coc#pum#visible() ? coc#pum#prev(1) : "\<C-h>"
inoremap <silent><expr> <CR> coc#pum#visible() ? coc#pum#confirm()
                              \: "\<C-g>u\<CR>\<c-r>=coc#on_enter()\<CR>"

function! CheckBackspace() abort
  let col = col('.') - 1
  return !col || getline('.')[col - 1]  =~# '\s'
endfunction

" K로 커서 아래 심볼의 호버 문서 확인 (LSP가 없으면 자동으로 Vim 내장 도움말로 폴백)
nnoremap <silent> K :call <SID>show_documentation()<CR>
function! s:show_documentation()
  if CocAction('hasProvider', 'hover')
    call CocActionAsync('doHover')
  else
    call feedkeys('K', 'in')
  endif
endfunction

" 심볼 이름 변경 (,rn) 및 원클릭 빠른 수정 제안 (,qf)
nmap <leader>rn <Plug>(coc-rename)
nmap <leader>qf <Plug>(coc-fix-current)

" vimplus 기본 키 매핑에 선점되지 않도록 VimEnter 단계에서 gd/gy/gi/gr 바인딩
autocmd VimEnter * nmap <silent> gd <Plug>(coc-definition)
autocmd VimEnter * nmap <silent> gy <Plug>(coc-type-definition)
autocmd VimEnter * nmap <silent> gi <Plug>(coc-implementation)
autocmd VimEnter * nmap <silent> gr <Plug>(coc-references)

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 2. Markdown 듀얼 모드 미리보기 (브라우저 실시간 동기화 + glow 터미널 렌더링)
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" <F7> 브라우저 실시간 미리보기 시작, <F8> 중지
nmap <silent> <F7> <Plug>MarkdownPreview
nmap <silent> <F8> <Plug>MarkdownPreviewStop

" Markdown 파일에서만 활성화되는 glow 터미널 미리보기 (기본 leader는 쉼표 ,)
" ,mp: 별도 Terminator 창을 띄워 읽기 / ,mv: Vim 9 내장 :terminal 분할 창으로 미리보기
autocmd FileType markdown nnoremap <buffer> <leader>mp :silent !terminator -x 'cd %:h && glow %:t'<CR>
autocmd FileType markdown nnoremap <buffer> <leader>mv :terminal glow %:p<CR>A
```

### 4.2 `~/.vim/coc-settings.json` 및 `coc-clangd` 초기화

기본 `coc.nvim` 설정을 작성합니다(첫 번째 자동 완성 후보를 자동 선택하지 않고 저장 시 강제 포매팅을 꺼서 팀 기존 코드의 무관한 서식이 바뀌지 않도록 합니다).

```bash
mkdir -p ~/.vim
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

이어서 C/C++ 언어 서버 확장 `coc-clangd`를 동기 방식으로 설치합니다.

```bash
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

> **C/C++ 프로젝트 자동 완성 정확도를 높이는 핵심 팁**: `clangd`가 헤더 파일 경로와 매크로 정의를 정확히 해석하려면 프로젝트 루트 디렉터리에 `compile_commands.json`이 있어야 합니다.
> - **CMake 프로젝트**: 빌드 시 `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` 옵션을 추가하고 `build/compile_commands.json`을 프로젝트 루트 디렉터리에 심볼릭 링크로 연결합니다.
> - **Makefile 프로젝트**: `sudo apt install bear`로 설치한 뒤 `bear -- make`를 한 번 실행하면 자동으로 생성됩니다.

---

## 5. Nerd Font 폰트 설정

`NERDTree`와 `vim-airline`은 Nerd Font의 아이콘 글리프에 의존합니다.

- **권장(이 시리즈의 데스크톱 폰트와 통일)**: 3편에서 설정한 **`Sarasa Term SC Nerd`**를 그대로 사용하는 것을 권장합니다. 영문·중문이 정확히 2:1 고정폭으로 정렬되며, 모든 Powerline·캡슐·파일 타입 아이콘을 네이티브로 지원합니다.
- **영문 코드 위주의 경량 대안**: 아직 `Sarasa Term SC Nerd`를 설치하지 않았다면 우선 `vimplus`에 내장된 폰트로 대체할 수 있습니다.

```bash
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

Terminator / GNOME Terminal 환경 설정에서 해당 Nerd Font를 선택한 뒤 **터미널을 완전히 닫았다가 다시 실행**하면 아이콘이 정상적으로 렌더링됩니다(터미널은 시작 시점에만 폰트를 로드하므로 실행 도중 설정을 바꿔도 기존 창에 즉시 반영되지 않습니다).

---

## 6. 기능 검증 체크리스트 및 다국어 확장

`compile_commands.json`이 있는 C/C++ 파일과 `.md` 문서를 각각 열어 항목별로 검증합니다.

| 기능 | 단축키 / 명령어 | 기대 결과 |
| :--- | :--- | :--- |
| 파일 트리 | `,n` | 왼쪽에 `NERDTree` 파일 탐색기 토글, 아이콘이 네모 박스로 깨지지 않음 |
| 파일 퍼지 검색 | `,f` | `LeaderF` 퍼지 검색 팝업 표시 |
| 코드 자동 완성 | `.` / `->` 또는 문자 입력 | `coc.nvim`이 `clangd` 후보 목록 표시, `Tab` 이동·`Enter` 확정 |
| 호버 문서 | `K` | 커서 아래 함수/타입의 시그니처와 주석 설명 팝업 표시 |
| 정의 및 참조 이동 | `gd` / `gr` | 정의 위치로 정확히 이동하거나 모든 참조 위치 목록 표시 |
| 이름 변경 및 빠른 수정 | `,rn` / `,qf` | 파일 간 안전한 심볼 이름 변경 / 진단 빠른 수정(Quickfix) 제안 표시 |
| 심볼 아웃라인 | `,t` | 오른쪽에 `Tagbar` 함수/구조체 아웃라인 토글 |
| 브라우저 Markdown 미리보기 | `<F7>` / `<F8>` | 브라우저 실시간 동기화 미리보기 시작 및 중지 |
| 터미널 Markdown 미리보기 | `,mp` / `,mv` | 독립 터미널 창 또는 Vim 9 `:terminal` 분할 창에서 `glow`로 렌더링 |
| LSP 상태 점검 | `:CocInfo` | `clangd` 서비스 상태가 `running`으로 표시됨 |

Python, JSON, Shell 또는 프론트엔드 언어 지원을 확장하고 싶다면 해당 확장만 바로 설치하면 됩니다.

| 확장명 | 대상 언어 | 설치 명령어 |
| :--- | :--- | :--- |
| `coc-pyright` | Python | `:CocInstall coc-pyright` |
| `coc-json` | JSON / JSONC | `:CocInstall coc-json` |
| `coc-sh` | Bash / Zsh | `:CocInstall coc-sh` |
| `coc-html` / `coc-css` | HTML / CSS | `:CocInstall coc-html coc-css` |

---

## 7. 백업 및 머신 간 마이그레이션

모든 커스텀 자산은 사용자 파일 3개와 `~/.vimplus` 디렉터리뿐이므로 백업과 복원이 매우 가볍습니다.

```bash
# 백업
tar czf ~/vimplus-backup.tar.gz -C ~ .vimplus .vimrc.custom.plugins .vimrc.custom.config .vim/coc-settings.json

# 새 머신 복원 (먼저 시스템 의존성, Node.js, clangd 설치 필요)
tar xzf ~/vimplus-backup.tar.gz -C ~
ln -sf ~/.vimplus/.vimrc ~/.vimrc
mkdir -p ~/.vim
ln -sf ~/.vimplus/colors ~/.vim/colors
ln -sf ~/.vimplus/ftplugin ~/.vim/ftplugin
ln -sf ~/.vimplus/autoload ~/.vim/autoload
vim -c "PlugInstall" -c "q" -c "q"
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

여기까지 마치면 로컬 컴파일 없이 완전한 LSP와 듀얼 모드 Markdown 미리보기를 갖춘 Vim 9 터미널 IDE가 완성됩니다.

> **다음 단계(모던 비주얼 및 성능 튜닝)**: 기본 구성을 마친 `vimplus`도 이미 충분히 실용적이지만, 외관과 성능 면에서는 아직 "구세대 터미널 스타일"에 머물러 있습니다. 불투명 단색 배색이 데스크톱 다크 반투명 유리와 이질감을 만들고, 자동 완성 팝업에 둥근 테두리가 없으며, 대용량 파일에서 쉽게 멈춥니다. 다음 편에서도 똑같이 **비침습 3파일 원칙**을 지켜 이 클래식 Vim 9 + `vimplus` 환경을 **Catppuccin Mocha 다크 반투명 유리 + 캡슐형 상태 표시줄 + Vim 9 네이티브 들여쓰기 가이드선 + 130ms 콜드 스타트 + >2MB 버퍼 단위 대용량 파일 프리징 방지**를 갖춘 모던 터미널 에디터로 업그레이드합니다 👉 [Neovim 전환 없이 비침습적으로 클래식 Vim 9 + vimplus를 모던 다크 반투명 유리 에디터로 개조하기](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/).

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
| **`#6`** | **[Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/)** (현재 편) | **비침습 vimplus 개조: coc.nvim + clangd, 완전한 LSP 키 바인딩 및 듀얼 모드 Markdown 미리보기** |
| `#7` | [Neovim 전환 없이 비침습적으로 클래식 Vim 9 + vimplus를 모던 다크 반투명 유리 에디터로 개조하기](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 투명 배경, 단색 둥근 팝업, 캡슐형 상태 표시줄, Vim 9 네이티브 들여쓰기 가이드선 및 버퍼 단위 대용량 파일 최적화 |
| `#8` | [Ubuntu 핵심 개발 소프트웨어 풀체인 커스터마이징 및 생산성 정렬: VS Code / Cursor / tmux / Git Delta / fzf / Typora 올인원 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 세부 다듬기, 무플러그인 tmux 캡슐형 상태 바, delta/fzf/fd/zoxide 생산성 체인 및 Typora/Guake/gedit 마무리 통일 |
