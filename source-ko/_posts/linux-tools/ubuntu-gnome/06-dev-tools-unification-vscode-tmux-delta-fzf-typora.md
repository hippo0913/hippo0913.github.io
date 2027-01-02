---
title: "Ubuntu 핵심 개발 소프트웨어 풀체인 커스터마이징 및 생산성 정렬: VS Code / Cursor / tmux / Git Delta / fzf / Typora 올인원 실전"
date: 2026-12-04 11:05:00
updated: 2026-12-04 14:15:00
tags:
  - Linux 환경
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 8
description: "Ubuntu 22.04 / 24.04 듀얼 머신 실측: Catppuccin Mocha + Fluent-round-Dark + Inter / HarmonyOS Sans SC / Sarasa를 기준으로 VS Code, Cursor, 무플러그인 tmux, git-delta, fzf/fd/zoxide, Typora, Guake 및 gedit를 일관되게 다듬습니다."
cover: /img/ubuntu-gnome/06-devtools-cover.webp
---

앞서 [4편](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)에서 데스크톱과 기본 CLI 기반을 연결했고, [7편](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)에서는 클래식 Vim 9 + `vimplus`를 다크 반투명 유리 에디터로 개조했습니다. 하지만 메인 개발 머신에서 하루 종일 코드를 작성하다 보면 마지막 퍼즐 한 조각이 비어 있음을 곧바로 느끼게 됩니다. 매일 수시로 오가는 **핵심 개발 소프트웨어**들입니다.

- VS Code와 Cursor에 테마를 적용하긴 했지만 줄 간격이 빡빡하고 공백 문자 점이 지나치게 산만하며, 양쪽의 `clangd` 자동 완성과 포맷팅도 제각각 동작합니다.
- `tmux` 분할 창에 들어가기만 하면 Vim 9의 24-bit 트루컬러와 LSP 진단 물결 밑줄이 바로 저하되고, X11과 SSH를 넘나드는 텍스트 복사도 됐다 안 됐다 합니다.
- `git diff`는 여전히 밋밋한 빨강·초록 줄이고, 파일 검색과 디렉터리 이동은 일일이 `find`와 `cd`를 입력해야 합니다.
- 문서를 쓰려고 Typora를 열거나, 단축키로 Guake 드롭다운 터미널을 내리거나, 설정 파일을 잠깐 보려고 gedit를 열면 시각적 통일감이 한순간에 깨집니다.

이 글에서는 위 4가지 모듈을 시리즈 전체의 통일된 비주얼 언어인 **`Catppuccin Mocha` + `Fluent-round-Dark` + 강조 블루 `#89b4fa` + `Inter` / `HarmonyOS Sans SC` / `Sarasa Term SC Nerd`**로 한 번에 정렬합니다. 모든 설정은 **Ubuntu 22.04 LTS (Vim 9.2 / tmux 3.2a)**와 **Ubuntu 24.04 LTS (Vim 9.1 / tmux 3.4)** 듀얼 머신 실측을 통과했으며, 함정 회피 디테일을 최종 설정에 그대로 녹여 바로 적용할 수 있도록 구성했습니다.

먼저 전체 개조 요약표를 살펴보겠습니다.

| 모듈 | 대상 도구 | 핵심 적용 내용 | 저장 경로 |
| :--- | :--- | :--- | :--- |
| **양쪽 IDE 세부 다듬기** | VS Code / Cursor | 테마 스코프 한정 하이라이트, 영문·한자 2:1 여유로운 타이포그래피, 대용량 파일 보호, 내장 터미널 GPU 가속, 양쪽 통합 `clangd` | `~/.config/{Code,Cursor}/User/settings.json` |
| **무플러그인 터미널 멀티플렉서** | `tmux` (3.2a / 3.4) | 네이티브 Catppuccin Mocha 캡슐형 상태 바, TrueColor + 물결 밑줄 패스스루, `xclip` / OSC 52 듀얼 채널 클립보드 | `~/.tmux.conf` |
| **Git & 검색 생산성 체인** | `delta` / `fzf` / `fd` / `zoxide` / `bat` | `sudo` 없는 정적 바이너리, Catppuccin `git diff`, `Ctrl+T`/`Alt+C` 구문·트리 미리보기, `z` 스마트 디렉터리 이동 | `~/.local/bin/`, `~/.gitconfig`, `~/.zshrc`, `~/.config/bat/config` |
| **경량 도구 비주얼 마무리** | Typora / Guake / gedit | Catppuccin Mocha 테마 + 시스템 3종 폰트 오버라이드 + 18색 16-bit 팔레트 + GtkSourceView 스타일 | `~/.config/Typora/`, `dconf`, `~/.local/share/gtksourceview-4/styles/` |

<!-- more -->

---

## 1. VS Code & Cursor: 단순 테마 변경을 넘어 세부 다듬기와 양쪽 정렬까지

4편에서 `Catppuccin Mocha`와 `Material Icon Theme`를 설치한 뒤, 아래의 세부 설정을 `~/.config/Code/User/settings.json`과 `~/.config/Cursor/User/settings.json`에 동일하게 반영하면 가독성과 양쪽 IDE의 C/C++ 엔지니어링 동작을 깔끔하게 일치시킬 수 있습니다.

```jsonc
{
  // 1. 테마 및 스코프 한정 하이라이트 ("[Catppuccin Mocha]"로 스코프를 고정해 추후 테마 전환 시 색상 간섭 방지)
  "workbench.colorTheme": "Catppuccin Mocha",
  "workbench.iconTheme": "material-icon-theme",
  "catppuccin.accentColor": "blue",
  "workbench.colorCustomizations": {
    "[Catppuccin Mocha]": {
      "editor.lineHighlightBackground": "#31324488",
      "editor.lineHighlightBorder": "#45475a66"
    }
  },

  // 2. 타이포그래피, 커서 애니메이션 및 대용량 파일 보호
  "editor.fontFamily": "'Sarasa Term SC Nerd', 'JetBrains Mono', Consolas, monospace",
  "editor.fontLigatures": true,
  "editor.fontSize": 16,
  "editor.lineHeight": 1.5,
  "editor.cursorSmoothCaretAnimation": "on",
  "editor.smoothScrolling": true,
  "editor.cursorSurroundingLines": 5,
  "editor.stickyScroll.enabled": true,
  "editor.renderWhitespace": "boundary",
  "editor.largeFileOptimizations": true,

  // 3. 내장 터미널 성능 및 대비 안전장치
  "terminal.integrated.fontFamily": "'Sarasa Term SC Nerd', monospace",
  "terminal.integrated.gpuAcceleration": "on",
  "terminal.integrated.minimumContrastRatio": 4.5,

  // 4. Markdown 미리보기 다크 테마 정렬 (Markdown Preview Enhanced 설치 시)
  "markdown-preview-enhanced.previewTheme": "github-dark.css",

  // 5. 양쪽 환경의 C/C++을 clangd + clang-format으로 통일 (이중 진단 충돌 방지를 위해 C_Cpp 내장 엔진 비활성화)
  "C_Cpp.intelliSenseEngine": "disabled",
  "C_Cpp.autocomplete": "disabled",
  "C_Cpp.formatting": "disabled",
  "clangd.arguments": [
    "--background-index",
    "--clang-tidy",
    "--completion-style=detailed",
    "--header-insertion=iwyu",
    "--pch-storage=memory"
  ]
}
```

체감 효과가 바로 드러나는 핵심 선택 포인트는 다음과 같습니다.
- **`editor.lineHeight: 1.5` + `fontSize: 16`**: `Sarasa Term SC Nerd`의 영문·한자 2:1 비율 글자에 충분한 상하 여백을 확보해 긴 함수를 오래 읽어도 눈이 쉽게 피로해지지 않습니다.
- **`editor.renderWhitespace: "boundary"`**: `"all"`과 달리 영문 단어 사이의 자잘한 점 노이즈를 없애면서 들여쓰기 공백과 줄 끝 불필요한 공백은 그대로 또렷하게 표시합니다.
- **배경 이미지 (선택 사항)**: 에디터 배경 이미지 확장을 사용한다면 반드시 **로컬 배경화면 경로**로 지정하고 `"opacity"`를 **`0.1`** 수준으로 억제해야 외부 링크 만료도 막고 다크 코드 대비도 해치지 않습니다.

**실기기 화면 (Catppuccin Mocha 스코프 하이라이트 + `Sarasa Term SC Nerd` 합자 및 `lineHeight: 1.5` + `boundary` 공백 표시 + `clangd` 시맨틱 컬러링 및 Inlay Hints)**:

![VS Code Catppuccin Mocha 테마 세부 다듬기, Sarasa 합자 타이포그래피 및 clangd 시맨틱 하이라이트 실기기 화면](/img/ubuntu-gnome/06-devtools-vscode-refine.webp)

**빠른 검증**: 동일한 C++ 프로젝트를 열었을 때 하단 상태 표시줄에 언어 서버가 `clangd`로 표시되고 `C/C++` 중복 경고가 없어야 합니다. 초대형 로그나 대용량 JSON을 열었을 때는 상단에 대용량 파일 최적화 모드 안내가 자동으로 뜨며 프레임 저하 없이 열려야 합니다.

---

## 2. `tmux`: 무플러그인 네이티브 Catppuccin Mocha 캡슐형 상태 바 및 풀체인 패스스루

`tmux`를 꾸미기 위해 TPM과 수많은 Shell 플러그인을 얹는 경우가 많지만, 유지보수 계층이 하나 더 늘어나고 상태 바를 갱신할 때마다 여러 자식 프로세스를 fork하게 됩니다. 사실 순수 네이티브 `~/.tmux.conf` 파일 하나만으로(외부 플러그인 없음, 기동 오버헤드 없음, **tmux 3.2a / 3.4** 호환) **Catppuccin Mocha 캡슐형 상태 바 + Vim 9 트루컬러/물결 밑줄 패스스루 + 로컬/SSH 듀얼 채널 클립보드**를 모두 구현할 수 있습니다.

```tmux
# ~/.tmux.conf (무플러그인 네이티브 구성, tmux 3.2a / 3.4 호환)

# ─── 프리픽스 키 ─────────────────────────────────────────────
set -g prefix C-b
bind C-b send-prefix

# ─── 기본 설정 및 트루컬러 / 물결 밑줄 패스스루 (tmux 내부 Vim 9 + coc.nvim 무손실 보장) ───
set -g default-terminal "tmux-256color"
set -as terminal-features ",xterm-256color:RGB"
set -ga terminal-overrides ",*256col*:Tc"
set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'

set -g focus-events on
set -sg escape-time 10
set -g history-limit 50000
set -g mouse on
set -g base-index 1
setw -g pane-base-index 1
set -g renumber-windows on
set -g set-titles on

# ─── 자주 쓰는 화면 분할 및 프리픽스 없는 전환 단축키 ────────────
bind r source-file ~/.tmux.conf \; display "tmux 설정을 다시 불러왔습니다"
bind | split-window -h -c "#{pane_current_path}"
bind - split-window -v -c "#{pane_current_path}"
bind c new-window -c "#{pane_current_path}"

bind h select-pane -L
bind j select-pane -D
bind k select-pane -U
bind l select-pane -R

bind -n M-Left select-pane -L
bind -n M-Right select-pane -R
bind -n M-Up select-pane -U
bind -n M-Down select-pane -D
bind -n S-Left previous-window
bind -n S-Right next-window

# ─── 복사 모드 및 시스템 클립보드 이중 채널 호환 (로컬 X11은 xclip, SSH 무 $DISPLAY 환경은 OSC 52 폴백) ───
setw -g mode-keys vi
set -g set-clipboard on
bind -T copy-mode-vi v send-keys -X begin-selection
if-shell "command -v xclip >/dev/null 2>&1 && [ -n \"\$DISPLAY\" ]" \
  "bind -T copy-mode-vi y send-keys -X copy-pipe-and-cancel 'xclip -in -selection clipboard'" \
  "bind -T copy-mode-vi y send-keys -X copy-selection-and-cancel"

# ─── Catppuccin Mocha 네이티브 캡슐 상태 표시줄 (Nerd Font 필요, Ctrl+B 입력 시 좌측 캡슐이 피치 오렌지 #fab387로 변경) ───
set -g status-position bottom
set -g status-interval 5
set -g status-justify left
set -g status-style "bg=#181825,fg=#cdd6f4"

set -g status-left-length 40
set -g status-left "#{?client_prefix,#[fg=#fab387]#[bg=#181825]#[fg=#1e1e2e]#[bg=#fab387]#[bold] 󰘳 #S #[fg=#fab387]#[bg=#181825] ,#[fg=#89b4fa]#[bg=#181825]#[fg=#1e1e2e]#[bg=#89b4fa]#[bold]  #S #[fg=#89b4fa]#[bg=#181825] }"

set -g status-right-length 80
set -g status-right "#[fg=#313244,bg=#181825]#[fg=#cdd6f4,bg=#313244] 󰒋 #H #[fg=#313244,bg=#181825] #[fg=#cba6f7,bg=#181825]#[fg=#1e1e2e,bg=#cba6f7,bold] 󰥔 %m-%d %H:%M #[fg=#cba6f7,bg=#181825]"

set -g window-status-separator " "
setw -g window-status-format "#[fg=#313244,bg=#181825]#[fg=#a6adc8,bg=#313244]#I:#W#[fg=#313244,bg=#181825]"
setw -g window-status-current-format "#[fg=#a6e3a1,bg=#181825]#[fg=#1e1e2e,bg=#a6e3a1,bold]#I:#W#[fg=#a6e3a1,bg=#181825]"

# ─── 패널 테두리 및 명령줄 프롬프트 스타일 ────────────────────
set -g pane-border-style "fg=#313244"
set -g pane-active-border-style "fg=#89b4fa"
set -g message-style "bg=#313244,fg=#89b4fa,bold"
set -g message-command-style "bg=#313244,fg=#fab387,bold"
setw -g mode-style "bg=#45475a,fg=#cdd6f4,bold"
```

> **참고**: 위 설정의 캡슐 양 끝 문자(``/``)와 아이콘은 터미널에 `Sarasa Term SC Nerd`(또는 임의의 Nerd Font v3)가 활성화되어 있어야 정상 표시됩니다. 로컬 X11 클립보드에는 `xclip`(`sudo apt install -y xclip`)이 필요하며, `$DISPLAY`가 없는 원격 SSH 환경에서는 오류 없이 네이티브 OSC 52로 자동 폴백됩니다.

**실기기 화면 (왼쪽: `git-delta` 컬러 diff, 오른쪽: `bat` Catppuccin Mocha + `eza` 디렉터리 트리, 하단: `tmux` 무플러그인 네이티브 캡슐형 상태 바)**:

![tmux 무플러그인 네이티브 Catppuccin Mocha 캡슐형 상태 바, git-delta 구문 강조 diff 및 bat/eza 분할 창 실기기 화면](/img/ubuntu-gnome/06-devtools-tmux-delta.webp)

**빠른 검증**:

```bash
# 설정 다시 불러오기 (또는 tmux 내부에서 Ctrl+B 후 r 입력)
tmux source-file ~/.tmux.conf

# tmux 내부에서 24-bit 트루컬러 및 빨간색 물결 밑줄 패스스루 검증
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

빨간색 물결 밑줄이 쳐진 `Curly Undercurl OK`가 출력되고, `Ctrl+B`를 눌렀을 때 왼쪽 아래 파란색 세션 캡슐이 즉시 피치 오렌지(`#fab387`)로 전환되면 성공입니다.

---

## 3. Git 및 모던 터미널 검색·이동 생산성 체인 (`delta` + `fzf` + `fd` + `zoxide` + `bat`)

Ubuntu 22.04 / 24.04 공식 `apt` 저장소의 터미널 도구들은 버전이 오래된 경우가 많습니다(심지어 `fzf --zsh` 통합 옵션조차 없는 버전이 있습니다). 모두 **사전 컴파일된 정적 바이너리를 `~/.local/bin/`에 설치**하면 `sudo` 없이 시스템을 깨끗하게 유지하면서 두 세대의 Ubuntu에서 100% 동일한 동작을 보장할 수 있습니다.

### 1. `sudo` 없는 최신 정적 바이너리 설치 및 `bat` 테마 정렬

실측 버전(`delta 0.23.0`, `fzf 0.75.0`, `fd 10.5.2`, `zoxide 0.11.0`, `bat 0.27.0`)을 기준으로, `~/.local/bin`이 `PATH` 앞쪽에 포함되어 있는지 확인한 뒤 각 프로젝트의 GitHub Releases에서 `x86_64-unknown-linux-musl`(`fzf`는 `linux_amd64`) 아카이브를 받아 바이너리를 `~/.local/bin/`에 풀고 실행 권한을 부여합니다.

```bash
mkdir -p ~/.local/bin ~/.config/delta ~/.config/bat

# 공식 Catppuccin delta 테마 팔레트 다운로드
curl -fsSL https://raw.githubusercontent.com/catppuccin/delta/main/catppuccin.gitconfig \
  -o ~/.config/delta/catppuccin.gitconfig

# bat 테마를 내장 Catppuccin Mocha로 통일 (delta의 syntax-theme과 완벽히 일치)
cat > ~/.config/bat/config << 'EOF'
# Modern dark bat configuration
--theme="Catppuccin Mocha"
--style="numbers,changes,header"
--italic-text=always
EOF
```

설치 후 버전을 한꺼번에 확인합니다.

```bash
delta --version && fzf --version && fd --version && zoxide --version && bat --version
```

### 2. `~/.gitconfig`에 `git-delta` 연동

`~/.gitconfig`에 아래 섹션을 추가하고, `zdiff3` 병합 충돌 컨텍스트 표시와 이동된 코드 블록 강조도 함께 활성화합니다.

```ini
[core]
    autocrlf = input
    pager = delta

[interactive]
    diffFilter = delta --color-only

[include]
    path = ~/.config/delta/catppuccin.gitconfig

[delta]
    features = catppuccin-mocha
    navigate = true
    line-numbers = true
    side-by-side = false

[diff]
    tool = vimdiff
    colorMoved = default

[merge]
    conflictStyle = zdiff3
```

> `navigate = true`를 켜 두면 긴 `git diff`나 `git log -p` 출력에서 `n` / `N` 키만으로 파일과 변경 블록 사이를 빠르게 이동할 수 있습니다.

### 3. `~/.zshrc`에서 `fzf` + `fd` + `bat` + `eza` + `zoxide` 연결

아래 블록을 `~/.zshrc` 맨 끝에 추가합니다(모든 도구에 `command -v` 존재 여부 가드를 두었으므로 일부 도구가 빠져 있어도 Shell 시작 시 오류가 나지 않습니다).

```zsh
# >>> modern-cli-efficiency >>>
if command -v fzf >/dev/null 2>&1; then
  export FZF_DEFAULT_OPTS="\
--height=60% --layout=reverse --border=rounded --margin=1 --padding=1 \
--color=bg+:#313244,bg:#1e1e2e,spinner:#f5e0dc,hl:#f38ba8 \
--color=fg:#cdd6f4,header:#f38ba8,info:#cba6f7,pointer:#f5e0dc \
--color=marker:#b4befe,fg+:#cdd6f4,prompt:#cba6f7,hl+:#f38ba8 \
--color=selected-bg:#45475a,border:#6c7086,label:#cdd6f4"

  if command -v fd >/dev/null 2>&1; then
    export FZF_DEFAULT_COMMAND='fd --type f --hidden --follow --exclude .git'
    export FZF_CTRL_T_COMMAND="$FZF_DEFAULT_COMMAND"
    export FZF_ALT_C_COMMAND='fd --type d --hidden --follow --exclude .git'
  fi
  if command -v bat >/dev/null 2>&1; then
    export FZF_CTRL_T_OPTS="--preview 'bat -n --color=always --line-range :300 {}'"
  fi
  if command -v eza >/dev/null 2>&1; then
    export FZF_ALT_C_OPTS="--preview 'eza --tree --level=2 --icons=always --color=always {}'"
  fi

  source <(fzf --zsh)
fi

if command -v zoxide >/dev/null 2>&1; then
  # Oh-My-Zsh 구형 zsh-z 플러그인이 남긴 alias z='zshz 2>&1'을 먼저 제거하여 zoxide 함수 가림 방지
  unalias z 2>/dev/null
  eval "$(zoxide init zsh)"
fi
# <<< modern-cli-efficiency <<<
```

설정이 끝나면 네 가지 고빈도 단축키가 즉시 손에 붙습니다.
- **`Ctrl+T`**: `fd`로 파일을 즉시 퍼지 검색(`.git` 자동 제외)하고, 오른쪽에서 `bat`으로 Catppuccin Mocha 구문 강조 코드 미리보기를 실시간 표시합니다.
- **`Alt+C`**: 하위 디렉터리를 퍼지 검색하며 오른쪽에서 `eza --tree`로 디렉터리 트리를 미리 보고, Enter로 바로 `cd` 이동합니다.
- **`Ctrl+R`**: 둥근 다크 팝업에서 전체 Zsh 명령어 히스토리를 퍼지 검색합니다.
- **`z <키워드>` / `zi`**: 방문 빈도와 최근 사용 기록을 기준으로 깊은 프로젝트 디렉터리로 즉시 점프하며, `zi`는 `fzf` 대화형 목록을 띄웁니다.

**실기기 화면 (`fzf` Catppuccin Mocha 둥근 팝업 + `fd` 퍼지 필터링 + `bat` 실시간 코드 미리보기)**:

![fzf Catppuccin Mocha 둥근 팝업 연동 fd 필터링 및 bat 구문 강조 미리보기 실기기 화면](/img/ubuntu-gnome/06-devtools-fzf-preview.webp)

**빠른 검증**:

```bash
source ~/.zshrc
# z가 zoxide 함수로 제어되는지 확인 (alias가 아닌 z: function 출력이 정상)
whence -w z
# 변경 사항이 있는 임의의 Git 저장소에서 delta 적용 여부 검증
git diff
```

---

## 4. 자주 쓰는 데스크톱 도구 비주얼 마무리 (Typora / Guake / gedit)

마지막으로 일상에서 가끔씩 열어 쓰는 데스크톱 도구 3종까지 동일한 팔레트와 폰트로 맞춰, "갑자기 눈부신 흰 배경이나 따로 노는 글꼴이 튀어나오는" 경험 단절을 완전히 없앱니다.

### 1. Typora: Catppuccin Mocha + 시스템 3종 폰트 오버라이드

1. 커뮤니티 포트 [stephanlamoureux/typora-catppuccin](https://github.com/stephanlamoureux/typora-catppuccin) 저장소에서 `catppuccin-mocha.css`와 `catppuccin/{catppuccin-base,mocha}.css`를 받아 `~/.config/Typora/themes/`에 배치합니다.
2. `~/.config/Typora/themes/catppuccin-mocha.css` 끝에 시스템 폰트 오버라이드를 추가해 본문과 코드 블록을 데스크톱 3종 폰트와 완전히 일치시킵니다.

```css
@import url('./catppuccin/catppuccin-base.css');
@import url('./catppuccin/mocha.css');

/* 시스템 데스크톱 및 코드 폰트 정렬: Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd */
:root {
  --font-family-sans: "Inter", "HarmonyOS Sans SC", "Noto Sans CJK SC", sans-serif;
  --font-family-mono: "Sarasa Term SC Nerd", "JetBrains Mono", monospace;
}

body,
#write {
  font-family: var(--font-family-sans) !important;
  line-height: 1.75;
}

code,
pre,
tt,
.CodeMirror,
.md-fences {
  font-family: var(--font-family-mono) !important;
}
```

3. `~/.config/Typora/conf/conf.user.json`의 `defaultFontFamily` 섹션도 함께 맞춰 줍니다.

```json
{
  "defaultFontFamily": {
    "standard": "Inter",
    "serif": "HarmonyOS Sans SC",
    "sansSerif": "Inter",
    "monospace": "Sarasa Term SC Nerd"
  }
}
```

4. Typora를 재시작한 뒤 메뉴에서 **테마 → Catppuccin Mocha**를 선택하면 적용됩니다.

**실기기 화면 (Typora Catppuccin Mocha + `Inter` / `HarmonyOS Sans SC` 본문·표 및 `Sarasa Term SC Nerd` 코드 블록)**:

![Typora Catppuccin Mocha 다크 테마 및 시스템 3종 폰트 오버라이드 실기기 화면](/img/ubuntu-gnome/06-devtools-typora-mocha.webp)

### 2. Guake (드롭다운 터미널): `dconf` 테마 및 18색 팔레트 원클릭 적용

Guake는 GTK 16-bit hex 형식으로 18색 팔레트(ANSI 16색 + 전경색 `#cdd6f4` + 배경색 `#1e1e2e`)를 저장합니다. 실기기 검증을 마친 아래 `dconf write` 명령 세트를 그대로 실행하면 한 번에 동기화됩니다.

```bash
dconf write /apps/guake/general/gtk-theme-name "'Fluent-round-Dark'"
dconf write /apps/guake/general/use-default-font false
dconf write /apps/guake/style/background/transparency 77
dconf write /apps/guake/style/font/style "'Sarasa Term SC Nerd 13'"
dconf write /apps/guake/style/font/palette-name "'Catppuccin Mocha'"
dconf write /apps/guake/style/font/palette "'#454547475A5A:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#BABAC2C2DEDE:#58585B5B7070:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#A6A6ADADC8C8:#CDCDD6D6F4F4:#1E1E1E1E2E2E'"
```

검증: `dconf dump /apps/guake/style/` 출력에 `palette-name='Catppuccin Mocha'`와 `style='Sarasa Term SC Nerd 13'`이 정확히 나타나면 정상입니다.

### 3. gedit (경량 텍스트 에디터): GtkSourceView 4 Catppuccin 스타일

공식 `catppuccin/gedit` 배색 파일을 설치하고 고정폭 폰트를 통일합니다.

```bash
mkdir -p ~/.local/share/gtksourceview-4/styles
curl -fsSL https://raw.githubusercontent.com/catppuccin/gedit/main/themes/catppuccin-mocha.xml \
  -o ~/.local/share/gtksourceview-4/styles/catppuccin-mocha.xml

dconf write /org/gnome/gedit/preferences/editor/use-default-font false
dconf write /org/gnome/gedit/preferences/editor/editor-font "'Sarasa Term SC Nerd 13'"
dconf write /org/gnome/gedit/preferences/editor/scheme "'catppuccin-mocha'"
```

검증: `dconf dump /org/gnome/gedit/preferences/editor/`에서 `scheme='catppuccin-mocha'`와 `editor-font='Sarasa Term SC Nerd 13'`이 확인되면 완료입니다.

### 4. 추가 트러블슈팅: 반투명 GTK3 테마(`Fluent-round-Dark`)에서 발생하는 동일 원인의 대비 문제 2가지

`Fluent-round-Dark`처럼 반투명 배경이 포함된 GTK3 테마를 사용할 때 아래 두 GUI 앱에서 같은 원인의 렌더링 문제가 발생합니다. 처음부터 모범 사례대로 설정해 근본적으로 피하는 것을 권장합니다.

1. **gedit / GNOME Text Editor 투명 비침 현상 및 버전별 디렉터리 차이**
   - **원인**: 업스트림 `catppuccin/gedit` XML에 `version="1.0"` 속성이 빠져 있어 Ubuntu 22.04의 `libgtksourceview-4`가 조용히 로드를 거부하고 밝은 `classic` 테마로 폴백합니다. 여기에 `Fluent-round-Dark`의 `0.5` 투명도 `textview`가 겹치면 편집 영역 뒤로 아래 창이 비치고 현재 줄이 눈부시게 하얗게 뜹니다.
   - **Ubuntu 22.04 vs 24.04 디렉터리 차이**:
     - Ubuntu 22.04(gedit 41): `version="1.0"`이 포함된 배색 XML을 `~/.local/share/gtksourceview-4/styles/`에 배치합니다.
     - Ubuntu 24.04(gedit 46 + GNOME Text Editor): gedit 46은 실제로 `libgedit-gtksourceview-300`에 링크되므로 `~/.local/share/libgedit-gtksourceview-300/styles/`에 배치해야 하며, `gnome-text-editor`는 `kind="dark" version="1.0"`이 포함된 XML을 `~/.local/share/gtksourceview-5/styles/`에 배치해야 합니다.
   - **불투명 단색 배경 안전장치**: `~/.config/gtk-3.0/gtk.css`에 `window.gedit-window`와 `textview`의 `#1e1e2e` 불투명 배경 오버라이드를 추가해 배경 비침을 원천 차단합니다.

2. **Chrome 탭 바가 회색으로 변하고 비활성 탭 글자가 잘 보이지 않는 문제**
   - **원인**: 반투명 GTK3 테마 환경에서 Chrome의 **GTK 테마 통합(`system_theme = 1`)**을 켜면 Chrome이 GTK3 `headerbar`의 반투명 색상을 회색 배경에 어두운 글자로 잘못 매핑해 비활성 탭과 탭 그룹 글자의 대비가 무너집니다.
   - **모범 사례**: Chrome 외관은 **Classic(클래식 테마, `system_theme = 0`) + 다크 모드(`color_scheme2 = 2`)**를 유지하고, 웹 폰트(`Inter` / `HarmonyOS Sans SC` / `Sarasa Term SC Nerd`)만 동기화하며 GTK 셸 통합은 켜지 않습니다.

---

## 5. 원클릭 백업, 롤백 및 Ubuntu 22.04 / 24.04 듀얼 머신 동기화

이 글의 모든 변경 사항은 100% 사용자 홈 디렉터리 안에서 이루어지며 시스템 패키지 파일을 전혀 건드리지 않습니다. 따라서 백업, 롤백, 머신 간 복제 모두 명령어 한 줄로 깔끔하게 끝낼 수 있습니다.

### 1. 변경 전 원클릭 스냅샷 및 무손실 롤백

```bash
# 원클릭 백업
BACKUP_DIR=~/.local/share/devtools-beautify-backup
mkdir -p "$BACKUP_DIR"
cp -a ~/.tmux.conf ~/.gitconfig ~/.zshrc ~/.config/bat/config "$BACKUP_DIR/" 2>/dev/null || true
cp -a ~/.config/Code/User/settings.json "$BACKUP_DIR/vscode-settings.json" 2>/dev/null || true
cp -a ~/.config/Cursor/User/settings.json "$BACKUP_DIR/cursor-settings.json" 2>/dev/null || true
dconf dump /apps/guake/ > "$BACKUP_DIR/guake.dconf" 2>/dev/null || true
dconf dump /org/gnome/gedit/ > "$BACKUP_DIR/gedit.dconf" 2>/dev/null || true

# 부분 또는 전체 롤백이 필요할 때 해당 파일과 dconf만 선택적으로 복원하면 됨:
# cp -a "$BACKUP_DIR/.tmux.conf" ~/.tmux.conf && tmux source-file ~/.tmux.conf
# dconf load /apps/guake/ < "$BACKUP_DIR/guake.dconf"
# dconf load /org/gnome/gedit/ < "$BACKUP_DIR/gedit.dconf"
```

### 2. Ubuntu 22.04 / 24.04 듀얼 머신 원클릭 동기화

정적 바이너리(`~/.local/bin/{delta,fzf,fd,zoxide,bat}`)와 모든 설정 파일이 사용자 디렉터리에 있고 `~/.tmux.conf` 역시 **tmux 3.2a (22.04)**와 **tmux 3.4 (24.04)** 사이에서 차이 없이 호환되므로, 머신을 교체하거나 두 대를 맞출 때는 아래 경로들만 동기화하고 `source ~/.zshrc`를 실행하면 끝납니다.

```bash
# 예시: 홈 디렉터리 상대 구조를 유지한 채 다른 Ubuntu 개발 머신으로 동기화 (<remote-host>를 대상 호스트명으로 치환)
(cd ~ && rsync -avzR \
  .tmux.conf \
  .gitconfig \
  .config/bat/config \
  .config/delta/catppuccin.gitconfig \
  .config/Typora/themes/catppuccin-mocha.css \
  .config/Typora/themes/catppuccin \
  .local/share/gtksourceview-4/styles/catppuccin-mocha.xml \
  <remote-host>:~/)
```

(양쪽이 같은 아키텍처의 Linux라면 `~/.local/bin/{delta,fzf,fd,zoxide,bat}`까지 함께 동기화해 중복 다운로드를 생략할 수 있습니다.)

### 3. 원클릭 복제 및 오픈소스 저장소

본 시리즈에서 다룬 모든 터미널, 에디터, IDE, 데스크톱 커스터마이징 설정 및 핵심 소프트웨어 목록을 서드파티 의존성 없는(순수 Python 3 표준 라이브러리) 모듈형 마이그레이션 저장소로 정리해 오픈소스로 공개했습니다. **Ubuntu 22.04(GNOME 42 / Python 3.10)**와 **Ubuntu 24.04(GNOME 46 / Python 3.12)** 두 버전에서 모두 실측 검증을 통과했습니다.

- 오픈소스 저장소: **https://github.com/hippo0913/dotfiles**
- 대화형 메뉴(`./run.py`), 순수 CLI 스위트(`--profile cli`), 전체 데스크톱 스위트(`--profile desktop`), 읽기 전용 상태 점검(`--check`), 무변경 미리보기(`--dry-run`), 오프라인 에셋 패키지(`--assets-tar`), 자동 타임스탬프 백업 및 원클릭 롤백 스크립트(`restore.sh`)를 지원합니다.

```bash
git clone https://github.com/hippo0913/dotfiles.git ~/dotfiles
cd ~/dotfiles
./run.py --check                  # 먼저 읽기 전용 상태 점검 실행
./run.py --dry-run --profile cli  # 적용 전 변경 사항 미리보기
./run.py                          # 대화형 메뉴에서 필요한 항목만 선택 설치
```

여기까지 부팅 로더(GRUB / Plymouth / GDM), GNOME 다크 반투명 유리 데스크톱, 폰트와 입력기, 클래식 Vim 9을 거쳐 VS Code / Cursor / tmux / Git Delta / fzf / Typora / Guake / gedit에 이르기까지 Ubuntu 개발 워크스테이션 전체가 **커널 부팅부터 마지막 고빈도 개발 도구까지 풀체인 시각 통일과 생산성 완결 루프**를 완성했습니다.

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
| `#7` | [Neovim 전환 없이 비침습적으로 클래식 Vim 9 + vimplus를 모던 다크 반투명 유리 에디터로 개조하기](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 투명 배경, 둥근 단색 팝업, 캡슐형 상태 표시줄, Vim 9 네이티브 들여쓰기 가이드선 및 버퍼 단위 대용량 파일 최적화 |
| **`#8`** | **[Ubuntu 핵심 개발 소프트웨어 풀체인 커스터마이징 및 생산성 정렬: VS Code / Cursor / tmux / Git Delta / fzf / Typora 올인원 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/)** (현재 편) | **VS Code/Cursor 세부 다듬기, 무플러그인 tmux 캡슐형 상태 바, delta/fzf/fd/zoxide 생산성 체인 및 Typora/Guake/gedit 마무리** |
