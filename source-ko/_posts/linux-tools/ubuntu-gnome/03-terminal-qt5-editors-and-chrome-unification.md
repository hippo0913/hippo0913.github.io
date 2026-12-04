---
title: "툴킷 간 이질감 해소: 터미널 CLI 도구, Qt5, VS Code/Cursor 및 Chrome 다크 통합"
date: 2026-12-03 18:30:00
updated: 2026-12-04 14:15:00
tags:
  - Linux 환경
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 4
description: "Linux 데스크톱에서 가장 쉽게 통일감이 깨지는 애플리케이션 계층을 완전히 통합합니다. sudo 없이 eza/bat/btop/fastfetch를 배포하고, qt5ct 21색 팔레트와 QSS로 Qt5 이질감을 해소하며, VS Code/Cursor와 Chrome 다크 테마를 무손실 동기화합니다(--restore 안전 스크립트 포함)."
cover: /img/ubuntu-gnome/03-ecosystem-cover.webp
---

앞선 두 편에서 데스크톱 반투명 유리 기반, `fontconfig` 강제 바인딩, `fcitx5` 튜닝까지 마치고 나면 빈 바탕화면만 봐도 상당히 쾌적합니다. 하지만 Linux 데스크톱 커스터마이징에서 통일감이 가장 먼저 무너지는 순간은 실제 작업을 시작하는 바로 그 찰나입니다.

1. 공들여 다듬은 반투명 유리 터미널을 열어 `ls`, `cat`, `top`을 입력하면 여전히 구시대적인 흑백 순수 텍스트만 쏟아집니다.
2. 데이터베이스 클라이언트, 캡처 도구, 미디어 유틸리티 같은 Qt5 앱을 띄우는 순간 눈부신 회백색 배경에 직각 테두리, 깨진 아이콘을 단 창이 튀어나와 다크 데스크톱의 일체감을 단번에 깨뜨립니다.
3. 코딩을 위해 VS Code나 Cursor로 전환하면 에디터와 내장 터미널의 폰트 굵기가 달라지고 영문·중문 정렬이 어긋나며 Nerd 아이콘이 네모 박스로 깨집니다.
4. 자료 검색을 위해 Chrome을 열면 탭 바, 메뉴 바, 웹 기본 폰트가 제각각 따로 놀고, 심지어 검색해서 찾은 방법대로 `Preferences`를 직접 수정해도 브라우저를 재시작하는 순간 변경 사항이 감쪽같이 사라집니다.

이번 편에서는 이처럼 통일감이 가장 쉽게 깨지는 4개 애플리케이션 계층을 한 번에 관통해 정렬합니다. 본 시리즈의 엔지니어링 원칙을 그대로 이어 **모든 설정을 `sudo` 없이 사용자 공간에 배치**(CLI 도구는 `~/.local/bin`, Qt5는 사용자 모드 `qt5ct`, 에디터는 기존 주석을 보존하는 무손실 수정, Chrome은 `--restore` 원클릭 복원이 내장된 안전 스크립트로 캡슐화)하며, 각 단계마다 명확한 검증 기준과 즉시 롤백 경로를 제공합니다.

<!-- more -->

---

## 1. 모던 터미널 CLI 비주얼 스위트 (`sudo` 없이 `~/.local/bin` 배포)

[이전 편](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)에서 이미 터미널 폰트를 `Sarasa Term SC Nerd 14`(엄격한 영문·중문 2:1 고정폭 + Nerd 아이콘)로 확정하고 `Zsh + Powerlevel10k + Terminator`의 짙은 블루그레이 배경(`#131722` + `#89b4fa` 커서)과 투명 배경 구성을 맞췄습니다.

이제 일상에서 가장 자주 쓰는 4가지 터미널 도구인 `eza`, `bat`, `btop`, `fastfetch`를 모두 사전 컴파일된 단일 바이너리 형태로 `~/.local/bin/`에 배치합니다. 이렇게 하면 `sudo`로 시스템 패키지를 건드릴 필요가 없고 Ubuntu 22.04 공식 저장소의 구버전 제약에서도 벗어나며, 듀얼 머신(22.04 / 24.04) 간에 `rsync`로 그대로 동기화할 수 있습니다.

먼저 `~/.zshrc`에서 `~/.local/bin`이 `PATH` 맨 앞에 놓여 있는지 확인합니다.

```bash
export PATH="$HOME/.local/bin:$PATH"
```

### 1.1 `eza`: `ls` 대체, 아이콘·디렉터리 우선 정렬·Git 상태를 한 번에

`eza`는 `exa`의 활발한 커뮤니티 후속 프로젝트입니다. `~/.zshrc`에 존재 여부를 확인한 뒤 자주 쓰는 별칭 4개를 등록합니다.

```bash
if command -v eza >/dev/null 2>&1; then
  alias ls='eza --icons=auto --group-directories-first'
  alias ll='eza -lh --icons=auto --git --group-directories-first'
  alias la='eza -lah --icons=auto --git --group-directories-first'
  alias lt='eza --tree --level=2 --icons=auto --group-directories-first'
fi
```

이 옵션 조합은 일상 개발에서 매우 편리합니다.

- `--icons=auto`: 대화형 터미널에서는 Nerd 파일 타입 아이콘을 자동 렌더링(`Sarasa Term SC Nerd`와 완벽히 호환)하고, 출력이 `grep`/`awk` 등으로 파이프 리다이렉트되면 아이콘과 ANSI 색상 코드를 자동 제거해 스크립트 파싱을 망가뜨리지 않습니다.
- `--group-directories-first`: 디렉터리가 항상 파일보다 먼저 표시되어 소스 트리를 훑는 속도가 크게 빨라집니다.
- `--git`: `ll` / `la` 목록에서 각 파일의 Git 스테이징 및 수정 상태를 즉시 확인할 수 있습니다.
- `lt`: 2단계 디렉터리 트리를 깔끔하게 요약해 주므로 설정 디렉터리 구조를 파악할 때 `tree`보다 훨씬 산뜻합니다.

### 1.2 `bat`: 구문 강조 열람은 `catp`로, 네이티브 `cat`은 의도적으로 보존

`bat`은 구문 강조, 줄 번호 표시, Git diff 사이드바 표시를 담당합니다. `~/.config/bat/config`를 작성합니다.

```ini
# Modern dark bat configuration
--theme="OneHalfDark"
--style="numbers,changes,header"
--italic-text=always
```

이어서 `~/.zshrc`에 짧은 별칭 `catp`를 등록합니다.

```bash
if command -v bat >/dev/null 2>&1; then
  alias catp='bat --paging=never'
fi
```

> **왜 `alias cat='bat'`으로 바로 덮어쓰지 않는가?**
> 실전에서는 이 부분에서 여러 번 시행착오를 겪었습니다. `cat`을 직접 가로채면 대다수 상황에서는 `bat`이 자동으로 일반 출력으로 내려가지만, 파일을 빠르게 이어 붙이거나 줄 번호·테두리 없이 순수 텍스트를 복사할 때, 혹은 특정 대화형 터미널 래퍼를 쓸 때 오랫동안 몸에 밴 습관이 꼬이기 쉽습니다. 네이티브 `cat`을 그대로 두어 스크립트 호환성을 100% 보장하고, 소스 코드나 설정 파일을 컬러 하이라이트로 보고 싶을 때만 `catp <file>`을 쓰는 편이 가장 안전합니다.

### 1.3 `btop`: 투명 배경과 둥근 모서리 시스템 모니터

전통적인 흑백 `top`이나 투박한 `htop`과 달리 `btop`은 24비트 트루컬러와 둥근 테두리를 완벽히 활용합니다. 실측 `~/.config/btop/btop.conf` 핵심 설정은 다음과 같습니다(테마 파일 `adwaita-dark.theme`은 `~/.config/btop/themes/` 아래에 배치).

```ini
color_theme = "~/.config/btop/themes/adwaita-dark.theme"
theme_background = False
truecolor = True
rounded_corners = True
graph_symbol = "braille"
update_ms = 1000
proc_sorting = "cpu lazy"
proc_tree = False
show_battery = False
```

시각적 완성도를 끌어올리는 핵심은 다음 3줄입니다.

- `theme_background = False`: **핵심 포인트**입니다. 테마 자체의 불투명 배경색을 꺼서 Terminator의 어두운 배경과 반투명 블러가 그대로 비치게 만들므로, 세련된 터미널 위에 뜬금없는 시커먼 네모 패치가 덧씌워지지 않습니다.
- `rounded_corners = True` + `truecolor = True`: 둥근 테두리가 데스크톱의 `Fluent-round-Dark` 스타일과 자연스럽게 호응합니다.
- `graph_symbol = "braille"`: 점자(braille) 도트 매트릭스로 CPU/메모리/네트워크 그래프를 그려 `Sarasa Term SC Nerd` 환경에서 굵은 블록보다 훨씬 세밀한 해상도를 보여 줍니다. 데스크톱 PC라면 `show_battery`를 `False`로 꺼 상단 공간을 아끼고, 노트북이라면 `True`로 바꾸면 됩니다.

### 1.4 `fastfetch`: 스카이블루 미니멀 대시보드 + 크로스 툴킷 검증 프로브

`fastfetch`는 단순히 예쁜 스크린샷을 찍기 위한 도구가 아닙니다. 이 시리즈에서는 **명령어 한 줄로 현재 Qt와 GTK2/3/4의 테마·아이콘·폰트 상태를 동시에 읽어 들이는** 실용적인 엔지니어링 검증 도구로 쓰입니다. 뒤이어 Qt5를 설정한 뒤 바로 이 도구로 정렬 상태를 확인합니다.

`~/.config/fastfetch/config.jsonc`에 다음 설정을 기록합니다.

```jsonc
{
  "$schema": "https://github.com/fastfetch-cli/fastfetch/raw/dev/doc/json_schema.json",
  "logo": {
    "type": "small",
    "padding": {
      "top": 1,
      "left": 2,
      "right": 3
    }
  },
  "display": {
    "separator": "  ",
    "color": {
      "keys": "38;2;98;160;234",
      "title": "38;2;153;193;241"
    }
  },
  "modules": [
    "title",
    "separator",
    { "type": "os", "key": "OS      " },
    { "type": "kernel", "key": "Kernel  " },
    { "type": "uptime", "key": "Uptime  " },
    { "type": "de", "key": "DE      " },
    { "type": "wm", "key": "WM      " },
    { "type": "theme", "key": "Theme   " },
    { "type": "icons", "key": "Icons   " },
    { "type": "font", "key": "Font    " },
    { "type": "terminal", "key": "Term    " },
    { "type": "terminalfont", "key": "TermFont" },
    { "type": "cpu", "key": "CPU     " },
    { "type": "gpu", "key": "GPU     " },
    { "type": "memory", "key": "Memory  " },
    "break",
    "colors"
  ]
}
```

여기서 지정한 두 RGB 색상도 임의로 고른 값이 아닙니다. `keys`의 `38;2;98;160;234`(`#62a0ea`)와 `title`의 `38;2;153;193;241`(`#99c1f1`)은 `Colloid-Dark`의 스카이블루 폴더 및 다음 절 Qt5 21색 팔레트의 링크 강조색과 같은 계열로 맞춰 시각적 일체감을 극대화했습니다.

![Terminator 한 화면 실측 캡처: fastfetch 스카이블루 대시보드, eza 디렉터리 아이콘, bat OneHalfDark 구문 강조 및 btop 투명 둥근 점자 그래프](/img/ubuntu-gnome/03-terminal-cli-showcase.webp)

---

## 2. Qt5 앱 이질감 해소 (`QT_QPA_PLATFORMTHEME=qt5ct`, `sudo` 불필요)

### 2.1 왜 GNOME의 Qt5 앱은 항상 '회백색 레트로 스타일'로 돌아가는가?

Ubuntu GNOME은 GTK 중심의 데스크톱 환경이므로 KDE Plasma의 플랫폼 통합 서비스가 실행되지 않습니다. Qt5 앱은 시작 시 QPA(Qt Platform Abstraction, Qt 플랫폼 추상화 계층)를 통해 데스크톱에 외관 설정을 질의하는데, 환경 변수에 대응하는 플랫폼 테마 플러그인이 없으면 곧장 투박한 회백색 기본 스킨으로 폴백합니다.

- GNOME의 `Fluent-round-Dark` 다크 테마를 읽지 못합니다.
- `Colloid-Dark` 아이콘 세트를 찾지 못해 툴바가 엉성한 흑백 아이콘으로 바뀝니다.
- 폰트가 `Inter 11`을 따르지 않고, 파일 열기/저장 대화상자도 구시대적인 네이티브 Qt 선택창으로 뜹니다.

가장 가벼운 사용자 공간 해법은 **`qt5ct`**(Qt5 Configuration Tool)입니다. 시스템에 `qt5ct` 플러그인만 설치되어 있으면 이후 모든 설정, 팔레트, QSS, 환경 변수가 전부 사용자 홈 디렉터리에 저장되므로 `sudo`가 전혀 필요 없습니다. 데스크톱 세션에 아래 환경 변수 하나만 주입하면 됩니다.

```text
QT_QPA_PLATFORMTHEME=qt5ct
```

그러면 모든 Qt5 프로그램이 실행될 때 자동으로 `~/.config/qt5ct/qt5ct.conf`를 참조해 렌더링 스타일, 팔레트, 아이콘, 폰트, 파일 대화상자, QSS 스타일시트를 일괄 적용합니다.

### 2.2 핵심 기본 설정: `~/.config/qt5ct/qt5ct.conf`

먼저 디렉터리를 만들고 설정 파일을 준비합니다.

```bash
mkdir -p ~/.config/qt5ct/{colors,qss}
```

실측 검증을 마친 `~/.config/qt5ct/qt5ct.conf` 핵심 내용(외관·폰트·인터랙션 항목만 추린 구성)을 작성합니다.

```ini
[Appearance]
color_scheme_path=/home/<user>/.config/qt5ct/colors/fluent-round-dark.conf
custom_palette=true
icon_theme=Colloid-Dark
standard_dialogs=gtk3
style=Fusion

[Fonts]
fixed="Sarasa Term SC Nerd,13,-1,5,50,0,0,0,0,0"
general="Inter,11,-1,5,50,0,0,0,0,0"

[Interface]
activate_item_on_single_click=1
buttonbox_layout=3
cursor_flash_time=1200
dialog_buttons_have_icons=1
double_click_interval=400
gui_effects=@Invalid()
keyboard_scheme=2
menus_have_icons=true
show_shortcuts_in_context_menus=true
stylesheets=/home/<user>/.config/qt5ct/qss/fluent-round-dark.qss
toolbutton_style=4
underline_shortcut=1
wheel_scroll_lines=3
```

반드시 확인해야 할 4가지 핵심 포인트가 있습니다.

1. **반드시 절대 경로 기입**: `qt5ct.conf`의 `color_scheme_path`와 `stylesheets`는 **`~`나 `$HOME` 확장을 지원하지 않습니다**. 위 `/home/<user>`를 실제 본인의 `$HOME` 절대 경로로 치환해 주세요.
2. **`style=Fusion` + `custom_palette=true`**: `Fusion`은 Qt 크로스 플랫폼 엔진 중 가장 안정적이고 팔레트와 QSS로 정밀 제어가 잘되는 스타일입니다. 커스텀 21색 팔레트와 결합하면 서드파티 GTK2 브리지 테마에서 간헐적으로 발생하는 위젯 어긋남이나 흰 배경에 흰 글씨 같은 깨짐이 생기지 않습니다.
3. **`icon_theme=Colloid-Dark` + `standard_dialogs=gtk3`**: 아이콘을 데스크톱과 완전히 통일하고, `standard_dialogs=gtk3`를 통해 Qt5 앱이 "파일 열기/저장" 창을 띄울 때 GTK3 파일 선택기를 직접 호출하게 만들어 팝업 이질감을 완전히 없앱니다.
4. **GNOME과 폰트 크기 정밀 정렬**: `general="Inter,11,..."`는 GNOME의 `font-name='Inter 11'`에, `fixed="Sarasa Term SC Nerd,13,..."`는 `monospace-font-name='Sarasa Term SC Nerd 13'`에 정확히 대응합니다. 여기에 이전 편의 `fontconfig` 강제 바인딩까지 더해져 Qt5 내부의 중문 UI도 자동으로 `HarmonyOS Sans SC`로 매끄럽게 폴백합니다.

### 2.3 21색 팔레트 + 둥근 모서리 QSS: `Fusion`을 `Fluent-round-Dark`처럼 다듬기

단순히 `Fusion` 다크 모드만 켜는 것으로는 부족합니다. "프로세스 이름을 보지 않으면 GTK인지 Qt인지 구분할 수 없는 수준"으로 만들려면 **팔레트 기반 보정 + QSS 세부 다듬기**의 2계층 조합이 필요합니다.

- **21색 팔레트(`fluent-round-dark.conf`)**: `QPalette`의 표준 21개 색상 슬롯에 맞춰 `active_colors`(창 활성), `inactive_colors`(창 비활성), `disabled_colors`(컨트롤 비활성) 세 가지 상태를 모두 정의합니다. 창 메인 배경 `#202020`, 입력 영역 `#262626`, 교차 행 `#2b2b2b`, 버튼 면 `#323232`는 2편에서 실측한 `Fluent-round-Dark` 그레이스케일과 정확히 일치시켰습니다. 선택 강조색은 `Colloid-Dark` 기본 스카이블루와 같은 `#3584e4`로 고정하고 비활성 시 채도를 낮춘 `#2c68b0`으로 전환되며, 링크 색상 `#62a0ea` / `#99c1f1`은 `fastfetch`와 동일한 색조입니다. 팔레트가 저수준 `QPalette`에 직접 작용하므로 커스텀 위젯이 많은 Qt5 앱에서도 글자가 안 보이는 색 반전 사고가 발생하지 않습니다.
- **둥근 모서리 스타일시트(`fluent-round-dark.qss`)**: `Fusion` 기본 컨트롤은 다소 각져 있고 스크롤바가 두껍습니다. QSS로 `QToolTip`, `QMenu`, `QPushButton`, `QLineEdit` / `QComboBox`, `QTabBar::tab`을 일괄적으로 `6px`~`8px` 둥근 모서리로 다듬고, 포커스된 입력창 테두리·기본 주 버튼·선택된 탭 하단에 `#3584e4` 포인트를 주었으며, 수직/수평 스크롤바를 `8px` 투명 트랙 + `4px` 둥근 플로팅 얇은 바로 개조했습니다.

실측 검증을 마친 전체 팔레트와 QSS는 아래에서 펼쳐 바로 복사해 적용할 수 있습니다.

<details>
<summary>전체 21색 팔레트 설정 펼치기: ~/.config/qt5ct/colors/fluent-round-dark.conf</summary>

```ini
[ColorScheme]
active_colors=#ffeceff4, #ff323232, #ff484848, #ff3c3c3c, #ff1e1e1e, #ff282828, #ffeceff4, #ffffffff, #ffeceff4, #ff262626, #ff202020, #ff141414, #ff3584e4, #ffffffff, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffeceff4, #ff2c2c2c, #ffeceff4, #80eceff4
disabled_colors=#ff7a7a7a, #ff2b2b2b, #ff3c3c3c, #ff333333, #ff1a1a1a, #ff232323, #ff7a7a7a, #ffaaaaaa, #ff7a7a7a, #ff222222, #ff202020, #ff141414, #ff2b4c75, #ffaaaaaa, #ff4b72a3, #ff6c87a8, #ff272727, #ff7a7a7a, #ff2c2c2c, #ff999999, #50eceff4
inactive_colors=#ffd8dee9, #ff303030, #ff454545, #ff3a3a3a, #ff1e1e1e, #ff282828, #ffd8dee9, #ffffffff, #ffd8dee9, #ff262626, #ff202020, #ff141414, #ff2c68b0, #ffeceff4, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffd8dee9, #ff2c2c2c, #ffeceff4, #70eceff4
```

</details>

<details>
<summary>전체 둥근 모서리 스타일시트 펼치기: ~/.config/qt5ct/qss/fluent-round-dark.qss</summary>

```css
/* Fluent-round-Dark aligned Qt5 stylesheet (qt5ct) */

QToolTip {
  color: #eceff4;
  background-color: #2c2c2c;
  border: 1px solid #444444;
  border-radius: 6px;
  padding: 4px 8px;
}

QMenu {
  background-color: #262626;
  border: 1px solid #3c3c3c;
  border-radius: 8px;
  padding: 4px;
}

QMenu::item {
  padding: 6px 20px 6px 12px;
  border-radius: 6px;
}

QMenu::item:selected {
  background-color: #3584e4;
  color: #ffffff;
}

QPushButton {
  background-color: #323232;
  border: 1px solid #424242;
  border-radius: 6px;
  padding: 5px 12px;
  min-height: 20px;
}

QPushButton:hover {
  background-color: #3c3c3c;
  border-color: #525252;
}

QPushButton:pressed {
  background-color: #2a2a2a;
}

QPushButton:default {
  background-color: #3584e4;
  border-color: #3584e4;
  color: #ffffff;
}

QLineEdit, QPlainTextEdit, QTextEdit, QSpinBox, QDoubleSpinBox, QComboBox {
  background-color: #262626;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
  padding: 4px 8px;
}

QLineEdit:focus, QPlainTextEdit:focus, QTextEdit:focus, QSpinBox:focus, QDoubleSpinBox:focus, QComboBox:focus {
  border: 1px solid #3584e4;
}

QTabBar::tab {
  background-color: #282828;
  border: 1px solid #383838;
  border-bottom: none;
  border-top-left-radius: 6px;
  border-top-right-radius: 6px;
  padding: 6px 14px;
  margin-right: 2px;
}

QTabBar::tab:selected {
  background-color: #323232;
  border-bottom: 2px solid #3584e4;
}

QScrollBar:vertical {
  background: transparent;
  width: 8px;
  margin: 2px;
}

QScrollBar:horizontal {
  background: transparent;
  height: 8px;
  margin: 2px;
}

QScrollBar::handle:vertical, QScrollBar::handle:horizontal {
  background: #4e4e4e;
  border-radius: 4px;
  min-height: 24px;
  min-width: 24px;
}

QScrollBar::handle:hover {
  background: #6a6a6a;
}

QScrollBar::add-line, QScrollBar::sub-line, QScrollBar::add-page, QScrollBar::sub-page {
  background: none;
  border: none;
  width: 0px;
  height: 0px;
}
```

</details>

### 2.4 사용자 환경 변수 주입 및 `fastfetch` 실측 검증

GNOME GUI 런처와 터미널 모두에서 이 환경 변수를 상속받도록 systemd 사용자 환경 변수 디렉터리에 기록(`sudo` 불필요)하고 `~/.profile`에도 백업 한 줄을 추가합니다.

```bash
mkdir -p ~/.config/environment.d
printf 'QT_QPA_PLATFORMTHEME=qt5ct\n' > ~/.config/environment.d/qt5ct.conf

grep -q 'QT_QPA_PLATFORMTHEME=qt5ct' ~/.profile 2>/dev/null || \
  printf '\nexport QT_QPA_PLATFORMTHEME=qt5ct\n' >> ~/.profile
```

GNOME에서 로그아웃 후 다시 로그인하거나(또는 현재 터미널에서 임시로 `export QT_QPA_PLATFORMTHEME=qt5ct` 실행) `fastfetch`를 실행했을 때 아래 3줄이 출력된다면 GTK와 Qt5가 빈틈없이 정렬된 것입니다.

```text
Theme     Fusion [Qt], Fluent-round-Dark [GTK2/3/4]
Icons     Colloid-Dark [Qt], Colloid-Dark [GTK2/3/4]
Font      Inter (11pt) [Qt], Inter (11pt) [GTK2/3/4]
```

![Qt5 설정 도구(qt5ct)에 Fluent-round-Dark 팔레트와 둥근 모서리 QSS를 적용한 뒤 fastfetch의 [Qt]/[GTK2/3/4] 정렬을 검증한 실기기 캡처](/img/ubuntu-gnome/03-qt5-before-after.webp)

---

## 3. 에디터 연동: VS Code & Cursor 무손실 동기화

일상적인 데스크톱 사용 시간의 절반 이상은 코드 에디터에서 보냅니다. 에디터가 여전히 기본 `Dark+` 배색이나 다른 고정폭 폰트를 쓰고 있다면, Terminator에서 VS Code / Cursor로 창을 전환할 때마다 시각적 단절감이 크게 느껴집니다.

### 3.1 명령어 한 번으로 양쪽 에디터에 테마 및 파일 아이콘 확장 설치

VS Code와 Cursor는 각각 독립된 확장 디렉터리를 유지하므로 CLI로 핵심 확장 2종을 양쪽에 한 번에 설치합니다.

```bash
# VS Code
code --install-extension catppuccin.catppuccin-vsc
code --install-extension pkief.material-icon-theme

# Cursor (cursor CLI가 설치된 경우)
cursor --install-extension catppuccin.catppuccin-vsc
cursor --install-extension pkief.material-icon-theme
```

`Catppuccin Mocha` + `Material Icon Theme`을 선택한 이유는 분명합니다. `Mocha`의 짙은 블루그레이 배경과 부드러운 전경색은 데스크톱의 `Fluent-round-Dark` 및 Terminator 팔레트(`#131722` + `#89b4fa`)와 동일한 저채도 다크 색역에 속해 몇 시간씩 화면을 봐도 눈부시지 않습니다. `Material Icon Theme`의 플랫 컬러 파일 아이콘 역시 터미널의 `eza`와 시스템의 `Colloid-Dark` 스타일과 자연스럽게 이어집니다.

### 3.2 `settings.json` 무손실 수정 (주의: JSONC를 `jq`로 덮어쓰지 말 것)

VS Code 사용자 설정은 `~/.config/Code/User/settings.json`, Cursor 사용자 설정은 `~/.config/Cursor/User/settings.json`에 위치합니다.

여기서 숙련자들은 자주 경고하지만 초보자가 흔히 밟는 함정이 있습니다. **두 `settings.json`은 실제로 JSONC(JSON with Comments) 형식**이므로 `//` 한 줄 주석, `/* */` 블록 주석, 후행 쉼표가 포함될 수 있습니다. 습관적으로 `jq '. + {...}' settings.json`으로 일괄 덮어쓰기를 시도하면 주석 때문에 파싱 오류가 나거나, 어렵게 남겨 둔 설정 주석이 통째로 날아갈 수 있습니다.

가장 안전한 방법은 먼저 원본 파일을 백업한 뒤 에디터 안에서 아래 실측 설정만 직접 병합하는 것입니다(기존 주석과 플러그인 설정은 그대로 유지).

```bash
# 수정 전 간편 백업
cp ~/.config/Code/User/settings.json ~/.config/Code/User/settings.json.bak 2>/dev/null || true
cp ~/.config/Cursor/User/settings.json ~/.config/Cursor/User/settings.json.bak 2>/dev/null || true
```

`settings.json`에 병합할 핵심 필드는 다음과 같습니다.

```jsonc
{
  "workbench.colorTheme": "Catppuccin Mocha",
  "workbench.iconTheme": "material-icon-theme",
  "editor.fontFamily": "'Sarasa Term SC Nerd', 'JetBrains Mono', Consolas, monospace",
  "terminal.integrated.fontFamily": "'Sarasa Term SC Nerd', monospace",
  "editor.fontWeight": "400",
  "editor.fontLigatures": true
}
```

실측으로 다듬은 몇 가지 디테일은 다음과 같습니다.

- **`editor.fontFamily` 1순위에 `Sarasa Term SC Nerd` 고정**: 코드 주석의 중문과 코드 본문의 영문이 정확히 2:1 고정폭으로 정렬되며(Markdown 표, ASCII 아키텍처 다이어그램, 한영·중영 혼합 주석 정렬 시 특히 쾌적함), `'JetBrains Mono', Consolas, monospace`를 폴백 체인으로 유지합니다.
- **`terminal.integrated.fontFamily` 별도 선언**: 에디터 하단 통합 터미널에서 Powerlevel10k, `eza`, `btop`을 실행할 때도 아이콘과 그래프가 깨지지 않고 정상 렌더링되도록 보장합니다.
- **`editor.fontWeight: "400"` + `editor.fontLigatures: true`**: 일반 400 굵기로 고정해 일부 Linux 렌더링 환경에서 글자가 흐려 보이는 현상을 방지하고 `=>`, `!==`, `->`, `<=` 등 코딩 합자를 활성화합니다.

![VS Code에 Catppuccin Mocha, Material Icon Theme 및 Sarasa Term SC Nerd 코딩 합자를 적용한 실기기 캡처](/img/ubuntu-gnome/03-vscode-cursor-mocha.webp)

---

## 4. Chrome 다크 통합 (덮어쓰기 방지 + `--restore` 안전 스크립트)

터미널, Qt5, 에디터까지 모두 정리하고 나면 마지막으로 통일감을 깨는 핵심 앱이 바로 Chrome입니다. 많은 사용자가 Chrome 다크 모드를 맞추기 위해 `~/.config/google-chrome/Default/Preferences`를 직접 수정했다가 브라우저를 재시작하면 변경 내용이 전부 초기화되는 일을 겪습니다. 먼저 이 원인을 정확히 파헤친 뒤, 한 번에 끝내는 안전 스크립트를 제공합니다.

### 4.1 트러블슈팅: 실행 중에 `Preferences`를 수정하면 반드시 초기화되는 이유

Chrome은 실행 시 `~/.config/google-chrome/Default/Preferences` 전체를 메모리에 올려 관리합니다. 만약 Chrome이 실행 중인 상태(창만 닫고 백그라운드 확장 프로세스가 살아 있는 경우 포함)에서 디스크의 `Preferences` 파일을 직접 편집하면, **Chrome이 다음 주기적 저장이나 정상 종료 시점에 메모리 속 기존 상태로 디스크 파일을 그대로 덮어써 버리므로** 방금 기록한 테마와 폰트 키가 순식간에 증발합니다.

따라서 Chrome 설정 수정에는 단 하나의 철칙이 있습니다. **먼저 Chrome 프로세스가 완전히 종료되었는지 확인한 뒤 백업하고 디스크에 원자적으로 기록하는 것**입니다.

### 4.2 Chromium Linux 핵심 키와 열거형 값 분석

Linux 데스크톱에서 Chrome이 GNOME 다크 외관과 폰트 스택을 완벽히 따르도록 만들려면 `Preferences` JSON 내부의 정확한 3개 경로만 수정하면 됩니다(북마크, 확장, 계정, 쿠키는 전혀 건드리지 않습니다).

1. **`extensions.theme.system_theme`** (Chromium Linux 시스템 테마 통합 열거형):
   - `0` = **`Classic`** (Chromium 기본 클래식 테마, GTK 셸 미추종)
   - `1` = **`GTK`** (현재 GNOME GTK 테마 추종)
   - `2` = **`QT`** (Qt 테마 추종)
   **주의 팁**: `Fluent-round-Dark`처럼 반투명 `headerbar`가 포함된 GTK3 테마 환경에서 GTK 통합(`system_theme = 1`)을 켜면 Chrome이 반투명 상단 바를 회색 배경에 어두운 글자로 잘못 매핑해 **비활성 탭과 탭 그룹 글자의 대비가 무너져 알아보기 어려워집니다**. 따라서 가장 좋은 방법은 **`0` (Classic 클래식 테마) + `color_scheme2 = 2` (다크 모드)**를 유지하고 웹 3종 폰트만 동기화하며 GTK 셸 통합은 켜지 않는 것입니다.
2. **`browser.theme.color_scheme2 = 2`**:
   브라우저 다크 배색 스킴을 명시적으로 고정(`2` = 다크)해 탭 바, 주소창 및 내장 설정 페이지 모두 높은 대비의 네이티브 다크 외관을 유지하며, 데스크톱 세션 변수 전환 시 화면이 하얗게 번쩍이는 현상을 막습니다.
3. **`webkit.webprefs.fonts`**:
   웹 기본 폰트 패밀리를 본 시리즈의 폰트 스택에 맞춥니다.
   - `standard` / `sansserif`: 공통 스크립트(`Zyyy`)는 `Inter`, 간체 중문(`Hans`)은 `HarmonyOS Sans SC`
   - `fixed` (코드 블록 / 고정폭): `Zyyy`와 `Hans` 모두 `Sarasa Term SC Nerd`

### 4.3 `apply-chrome-theme.sh`: 덮어쓰기 방지 게이트 + 원자적 기록 + `--restore`

한 줄로 압축된 수만 자 분량의 `Preferences` 파일을 손으로 편집하다가는 JSON 문법이 깨지거나 백업을 깜빡하기 쉽습니다. 아래에는 외부 의존성 없이(Bash + 시스템 기본 Python 3) 동작하는 스크립트 `~/.local/bin/apply-chrome-theme.sh`를 준비했습니다. 핵심 보호 장치는 4계층입니다.

1. **프로세스 덮어쓰기 방지 검사**: 정확한 프로세스명 매칭(`pgrep -x chrome` / `pgrep -x google-chrome`, 스크립트 파일명 자체에 오탐되지 않도록 `pgrep -f chrome`은 의도적으로 회피)을 사용해 Chrome이 실행 중이면 즉시 오류를 내고 중단합니다.
2. **자동 타임스탬프 백업**: 매 수정 전 원본 `Preferences`를 `~/.local/share/chrome-theme-backups/`에 백업하고 `latest` 심볼릭 링크를 갱신합니다.
3. **동일 디렉터리 임시 파일 + `os.replace()` 원자적 교체**: Python 표준 라이브러리 `json`으로 3개 대상 노드만 정밀 병합한 뒤 같은 디렉터리의 임시 파일에 완전히 쓰고 `os.replace()`로 원자적으로 교체하므로, 도중 예외가 발생해도 `Preferences`가 반쯤 깨지는 일이 없습니다.
4. **내장 `--restore` 원클릭 롤백**: 마음에 들지 않으면 언제든 Chrome을 종료한 뒤 `--restore`만 실행해 수정 전 상태로 원상 복구할 수 있습니다.

<details>
<summary>전체 apply-chrome-theme.sh 펼치기</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

PROFILE="Default"
MODE="apply"
RESTORE_TARGET=""

usage() {
  cat <<'EOF'
Usage:
  apply-chrome-theme.sh [--profile <ProfileName>]
  apply-chrome-theme.sh --restore [backup_file] [--profile <ProfileName>]

Options:
  --profile <name>   Chrome profile directory under ~/.config/google-chrome (default: Default)
  --restore [file]   Restore Preferences from latest backup (or a specific backup file)
  -h, --help         Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile)
      [[ $# -ge 2 ]] || { echo "[ERROR] --profile requires an argument." >&2; exit 1; }
      PROFILE="$2"
      shift 2
      ;;
    --restore)
      MODE="restore"
      if [[ $# -ge 2 && "$2" != --* ]]; then
        RESTORE_TARGET="$2"
        shift 2
      else
        shift
      fi
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown argument: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

CHROME_DIR="$HOME/.config/google-chrome"
PREFS_FILE="$CHROME_DIR/$PROFILE/Preferences"
BACKUP_DIR="$HOME/.local/share/chrome-theme-backups/$PROFILE"
LATEST_LINK="$BACKUP_DIR/latest.bak"

ensure_chrome_stopped() {
  if pgrep -x chrome >/dev/null 2>&1 || pgrep -x google-chrome >/dev/null 2>&1; then
    echo "[ERROR] Detected running Google Chrome process." >&2
    echo "        Please close all Chrome windows (and background apps) first so your changes are not overwritten." >&2
    exit 1
  fi
}

ensure_chrome_stopped

if [[ "$MODE" == "restore" ]]; then
  SRC="${RESTORE_TARGET:-$LATEST_LINK}"
  if [[ ! -f "$SRC" ]]; then
    echo "[ERROR] Backup file not found: $SRC" >&2
    exit 1
  fi
  mkdir -p "$(dirname "$PREFS_FILE")"
  cp -a "$SRC" "$PREFS_FILE"
  echo "[OK] Restored $PREFS_FILE from $(readlink -f "$SRC")"
  exit 0
fi

if [[ ! -f "$PREFS_FILE" ]]; then
  echo "[ERROR] Preferences file not found: $PREFS_FILE" >&2
  echo "        Launch Chrome once with profile '$PROFILE', close it, then re-run this script." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/Preferences.$STAMP.bak"
cp -a "$PREFS_FILE" "$BACKUP_FILE"
ln -sfn "$BACKUP_FILE" "$LATEST_LINK"
echo "[OK] Backed up original Preferences -> $BACKUP_FILE"

python3 - "$PREFS_FILE" <<'PY'
import json
import os
import sys
import tempfile

prefs_path = sys.argv[1]

with open(prefs_path, "r", encoding="utf-8") as f:
    data = json.load(f)

# 1. Chromium Linux system theme enum: 0 = Classic, 1 = GTK, 2 = QT
# Keep Classic (0) under translucent GTK3 themes like Fluent-round-Dark to avoid gray/low-contrast inactive tabs
ext_theme = data.setdefault("extensions", {}).setdefault("theme", {})
ext_theme["system_theme"] = 0

# 2. Explicit dark color scheme: 2 = Dark
browser_theme = data.setdefault("browser", {}).setdefault("theme", {})
browser_theme["color_scheme2"] = 2

# 3. Align web fallback fonts with Inter / HarmonyOS Sans SC / Sarasa Term SC Nerd
fonts = data.setdefault("webkit", {}).setdefault("webprefs", {}).setdefault("fonts", {})
fonts.setdefault("standard", {}).update({
    "Zyyy": "Inter",
    "Hans": "HarmonyOS Sans SC",
})
fonts.setdefault("sansserif", {}).update({
    "Zyyy": "Inter",
    "Hans": "HarmonyOS Sans SC",
})
fonts.setdefault("fixed", {}).update({
    "Zyyy": "Sarasa Term SC Nerd",
    "Hans": "Sarasa Term SC Nerd",
})

# Atomic write in the same directory to prevent partial writes
prefs_dir = os.path.dirname(prefs_path)
fd, tmp_path = tempfile.mkstemp(prefix=".Preferences.", suffix=".tmp", dir=prefs_dir)
try:
    with os.fdopen(fd, "w", encoding="utf-8") as tmp_f:
        json.dump(data, tmp_f, ensure_ascii=False, separators=(",", ":"))
        tmp_f.flush()
        os.fsync(tmp_f.fileno())
    os.replace(tmp_path, prefs_path)
except Exception:
    if os.path.exists(tmp_path):
        os.unlink(tmp_path)
    raise
PY

echo "[OK] Updated Chrome Classic dark theme & web fonts in: $PREFS_FILE"
echo "     Re-open Chrome to verify. To roll back later, close Chrome and run:"
echo "     $0 --restore --profile $PROFILE"
```

</details>

실행 권한을 부여한 뒤 두 단계로 사용합니다.

```bash
chmod +x ~/.local/bin/apply-chrome-theme.sh

# 1. 먼저 Chrome을 완전히 종료한 뒤 적용 실행
~/.local/bin/apply-chrome-theme.sh

# 언제든 롤백이 필요할 때 (마찬가지로 Chrome 먼저 종료)
~/.local/bin/apply-chrome-theme.sh --restore
```

Chrome을 다시 실행한 뒤 아래 3가지를 확인하면 검증 통과입니다.
1. 탭 바, 주소창, 탭 그룹이 선명하고 대비가 뚜렷한 네이티브 다크 외관으로 표시됨(반투명 GTK 매핑으로 인한 회색 배경·어두운 글자 현상 없음)
2. `chrome://settings/appearance`를 열어 테마가 클래식(Classic) + 다크 모드로 설정되어 있고 표준/산세리프/고정폭 폰트가 정렬되어 있는지 확인함
3. 임의의 기술 문서나 코드 페이지를 열어 영문·중문 텍스트가 선명하고 고정폭 코드 블록이 깔끔하게 정렬되는지 확인함

![Chrome에 GTK 다크 프레임과 Inter / HarmonyOS Sans SC / Sarasa 통합 폰트를 적용한 실기기 화면](/img/ubuntu-gnome/03-chrome-dark-gtk.webp)

---

## 5. 본편 원클릭 롤백 및 다음 편 예고

이번 편의 모든 변경 사항은 사용자 홈 디렉터리에만 저장되며 4개 모듈이 서로 완전히 디커플링되어 있어, 어느 항목이든 몇 초 만에 개별 복원할 수 있습니다.

| 모듈 | 빠른 롤백 방법 |
| :--- | :--- |
| 터미널 CLI 도구 | `~/.zshrc`에서 `eza`/`catp` alias 삭제, `~/.config/{bat,btop,fastfetch}` 및 `~/.local/bin/{eza,bat,btop,fastfetch}` 이동 또는 삭제 |
| Qt5 외관 | `~/.config/environment.d/qt5ct.conf` 삭제 및 `~/.profile`에서 `QT_QPA_PLATFORMTHEME=qt5ct` 제거(또는 `~/.config/qt5ct/` 백업 이동) 후 재로그인 |
| VS Code / Cursor | 수정 전 백업한 `settings.json.bak`으로 `settings.json` 복원, 필요 시 `--uninstall-extension` 실행 |
| Chrome 다크 테마 | Chrome을 완전히 종료한 뒤 `~/.local/bin/apply-chrome-theme.sh --restore` 실행 |

여기까지 마치면 GNOME 데스크톱에 진입한 순간부터 상단 바, Dock, 듀얼 파일 관리자, 폰트, 입력기, 터미널 CLI, Qt5 도구, VS Code / Cursor, Chrome까지 이질감 없는 다크 엔지니어링 작업 환경이 완성됩니다.

하지만 아직 마지막 십여 초의 몰입감을 깨뜨리는 구간이 남아 있습니다. 바로 **전원 버튼을 누르고 로그인 비밀번호를 입력해 데스크톱에 진입하기 직전까지의 과정**입니다. 기본 보랏빛 GRUB 메뉴, 따로 노는 부팅 애니메이션, 보라색 회색 톤의 GDM 로그인 화면, 그리고 어울리지 않는 잠금 화면 배경입니다. 다음 편에서는 무손실·롤백 가능 방식으로 **GRUB → Plymouth → GDM → 잠금 화면**의 마지막 1마일 완결 루프를 완성하고, 전체 시리즈의 전역 롤백 빠른 참조 매트릭스를 제공합니다.

---

## 시리즈 내비게이션

| 번호 | 글 제목 | 핵심 내용 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 개발 워크스테이션 구축 · 목차](/ko/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 풀체인 아키텍처 설계, 듀얼 머신 기준선 및 전체 시리즈 읽기 로드맵 |
| `#1` | [Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드](/ko/2026/04/02/linux-tools/gnome-setup/) | 기본 입문: GNOME 확장 설치, 창 동작 습관 및 X11/Wayland 선택 |
| `#2` | [데스크톱 시각 기반, 주야간 배경화면 및 듀얼 파일 관리자 반투명 블러 트러블슈팅](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent-round-Dark, Colloid-Dark, Blur my Shell 및 Nautilus/Nemo 트러블슈팅 |
| `#3` | [폰트 체계, fontconfig 강제 바인딩, fcitx5 및 단축키 트러블슈팅](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, strong 바인딩, fcitx5 및 Win+D 수정 |
| **`#4`** | **👉 현재 편: [툴킷 간 이질감 해소: 터미널 CLI 도구, Qt5, VS Code/Cursor 및 Chrome 다크 통합](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)** | **모던 터미널 CLI, qt5ct 21색 팔레트 + QSS, 에디터 무손실 설정, Chrome 안전 스크립트** |
| `#5` | [전원 버튼부터 잠금 화면까지: GRUB, Plymouth, GDM 및 잠금 화면 풀체인 완결 루프](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | 부팅 풀체인 다크 일체화, update-alternatives 무손실 GDM 및 전체 시리즈 롤백 매트릭스 |
| `#6` | [Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/) | 터미널 개발 환경: vimplus + coc.nvim + clangd 및 Markdown 미리보기 |
| `#7` | [Neovim 전환 없이 비침습적으로 클래식 Vim 9 + vimplus를 모던 다크 반투명 유리 에디터로 개조하기](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 투명 배경, 둥근 단색 팝업, 캡슐형 상태 표시줄 및 대용량 파일 프리징 방지 |
| `#8` | [Ubuntu 핵심 개발 소프트웨어 풀체인 커스터마이징 및 생산성 정렬: VS Code / Cursor / tmux / Git Delta / fzf / Typora 올인원 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 세부 다듬기, 무플러그인 tmux 캡슐형 상태 바, delta/fzf/fd/zoxide 생산성 체인 및 Typora/Guake/gedit 마무리 통일 |
