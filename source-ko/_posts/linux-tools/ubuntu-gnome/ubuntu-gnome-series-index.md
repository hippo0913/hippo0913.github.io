---
title: "Ubuntu 개발 워크스테이션 구축 · 목차"
date: 2026-12-03 18:00:00
updated: 2026-12-09 15:30:00
tags:
  - Linux 환경
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 0
sticky: 5
description: "Ubuntu 22.04 / 24.04 메인 개발 워크스테이션을 처음부터 구축하는 연재 목차: GNOME 기본 설정, 다크 반투명 유리(Dark Frosted Glass) 풀체인 커스터마이징, 폰트/입력기/터미널/Qt5/에디터/Chrome 엔지니어링 통합, GRUB부터 잠금 화면까지의 완결 루프, 그리고 Vim 9, VS Code/Cursor, tmux, delta/fzf/zoxide 및 Typora 생산성·비주얼 통합 풀체인을 다룹니다."
cover: /img/ubuntu-gnome/series-cover.webp
---

이전에 입문 성격의 [Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드](/ko/2026/04/02/linux-tools/gnome-setup/)를 작성해 시스템 설치 직후 확장 설치, 테마 변경, 기본 작업 환경 구성 같은 초반 세팅 문제를 해결했습니다. 하지만 Ubuntu를 일상적인 메인 개발 머신으로 오래 사용하다 보면, 금세 훨씬 더 성가신 또 다른 종류의 경험 단절에 부딪히게 됩니다.

- 데스크톱에 다크 반투명 블러를 적용했는데, Nautilus로 전환하면 배경이 하얗게 뜨고 지나치게 투명해져 옆의 Nemo와 투명도가 전혀 맞지 않습니다.
- 영문·중문 혼합 폰트를 설정했는데도 `fontconfig` 우선순위를 시스템 기본 설정에 계속 빼앗기고, 폰트를 겨우 맞추고 나니 Chrome 주소창에서 `Ctrl+C`가 갑자기 먹통이 됩니다.
- GTK 앱은 간신히 통일했지만, Qt5 프로그램과 터미널 도구, 브라우저를 열면 또 제각각 따로 놉니다.
- 데스크톱을 아무리 정교하게 꾸며도 재부팅하는 순간 눈부신 기본 GRUB, 보라색 GDM 로그인 화면, 따로 노는 잠금 화면 배경이 튀어나오면서 일체감이 단번에 깨집니다.

이 **Ubuntu 개발 워크스테이션 구축** 시리즈(본문 총 8편)는 **"처음부터 메인 Linux 개발 머신 완성하기: 기본 인프라 + 풀체인 시각 통일 + 저수준 엔지니어링 트러블슈팅 + 터미널 및 핵심 개발 도구 스위트 + 재현 및 롤백 가능"**을 중심으로 정리한 완전한 구축 포스트모텀입니다. **Ubuntu 22.04 LTS**와 **Ubuntu 24.04 LTS** 듀얼 머신 실측을 바탕으로, 신규 설치 직후의 GNOME 확장 및 창 동작 초기화와 **다크 반투명 유리(Dark Frosted Glass) + 석양 섬 주야간 한난 톤 비주얼** 풀체인 완결 루프는 물론, 클래식 Vim 9 + `vimplus`와 VS Code / Cursor / `tmux` / `git-delta` / `fzf` / `zoxide` / Typora / Guake / gedit의 풀스택 커스터마이징과 생산성 정렬까지 모두 다루며, 모든 핵심 변경 사항에는 백업과 원클릭 롤백 방안을 마련해 두었습니다.

<!-- more -->

---

## 함께 제공되는 오픈소스 툴킷 (모듈별 선택 적용)

각 글에서 설정을 일일이 복사하는 대신, 이 시리즈의 핵심 4개 모듈(`gnome-blur`, `fonts-ime`, `vim9-frosted`, `dev-tools-theme`)을 MIT 라이선스로 패키징한 **[`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)**을 바로 적용할 수 있습니다. `--dry-run` 미리보기, `--only` 개별 모듈 설치, 자동 백업 기반 `--restore` 롤백을 지원합니다.

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run            # 변경 사항 먼저 미리보기 (디스크 수정 없음)
./apply.sh --only vim9-frosted  # 원하는 모듈 하나만 선택 적용 가능
```

---

## 10초 만에 보는 최종 커스터마이징 레시피 총정리

먼저 전체 솔루션의 최종 적용 목록을 한눈에 살펴보겠습니다. 작업을 시작하기 전에 풀체인 의존성 구조를 전체적으로 파악하는 데 도움이 됩니다.

| 계층 | 컴포넌트 / 항목 | 최종 실측 레시피 및 핵심 파라미터 | 해당 편 |
| :--- | :--- | :--- | :-: |
| **듀얼 머신 환경** | 운영체제 및 데스크톱 스택 | 메인 머신: Ubuntu 22.04.5 LTS + GNOME 42.9 (X11) + Blur my Shell v47<br>보조 개발 머신: Ubuntu 24.04.5 LTS + GNOME 46.0 (X11) + Blur my Shell v78 | 전체 시리즈 |
| **GNOME 기본 및 확장** | 애니메이션, 확장 및 창 습관 | `GNOME_SHELL_SLOWDOWN_FACTOR=0.75`, `Extension Manager`, 자주 쓰는 기능 확장 14종, `edge-tiling` / `center-new-windows` / `list-view` 및 X11/Wayland 선택 | [#1](/ko/2026/04/02/linux-tools/gnome-setup/) |
| **GTK / Shell 테마** | 데스크톱 전역 외관 | `Fluent-round-Dark`(Nautilus 불투명 단색 배경 CSS 오버라이드를 병행해 이중 반투명 해결) | [#2](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **아이콘 테마** | 폴더 및 시스템 아이콘 | `Colloid-Dark`(기본 클래식 스카이블루 폴더, `./install.sh -t default`) | [#2](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **커서 테마** | 포인터 스타일 및 크기 | `Bibata-Modern-Ice`(`cursor-size=32`, 데스크톱과 GDM 전역 통일) | [#2](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) / [#5](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **다이내믹 배경화면** | 주야간 자동 전환 | GNOME 네이티브 XML `sunset-dynamic.xml`(백그라운드 프로세스 없음): 낮에는 따뜻한 바다 `sunset-calm-sea.jpg` ↔ 밤에는 청보랏빛 섬 `twilight-island-sea.jpg` | [#2](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Blur my Shell** | 크로스 버전 블러 튜닝 | 화이트리스트 모드 `enable-all=false`(브라우저 제외);<br>22.04 (v47): `opacity=190` / `brightness=1.0` / `sigma=30` / `hacks-level=3` + `blur-actor` 명명 수정;<br>24.04 (v78): `opacity=205` / `brightness=0.6` / `sigma=30` / `dynamic-opacity` 비활성화 | [#2](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Dash to Dock** | 하단 플로팅 Dock | `dock-position='BOTTOM'`, `extend-height=false`, `dash-max-icon-size=36`, `transparency-mode='FIXED'`, `background-opacity=0.25`, `background-color='#141720'`, `running-indicator-style='DOTS'` | [#2](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **폰트 체계 및 크기** | 혼합 배치 및 렌더링 파라미터 | 영문 `Inter`(가변 폰트) + 중문 `HarmonyOS Sans SC`(4종 굵기) + 고정폭 `Sarasa Term SC Nerd`; `fontconfig` 강제 바인딩 `binding="strong"`; 크기: UI `Inter 11` / 문서 `Inter 12` / 제목 표시줄 `Inter Semi-Bold 11` / 고정폭 `13` / Terminator 본문 `14` | [#3](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **입력기** | 중문 입력 및 테마 | `fcitx5` + `fcitx5-rime`(`keyboard-us` + `rime`), `Theme=macOS-dark`, `Font="Inter 11"`, `TriggerKeys=Control+space`, `PreeditEnabledByDefault=False`(Chrome `Ctrl+C` 오류 수정) | [#3](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **터미널 CLI 도구** | 일상 Shell 생태계 | `Zsh + Powerlevel10k + Terminator`, `sudo` 없이 `~/.local/bin`에 배포: `eza`, `bat`(`OneHalfDark` + `catp`), `btop`(`adwaita-dark` 투명 배경), `fastfetch`(스카이블루 배색 검증 패널) | [#4](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Qt5 앱** | 크로스 툴킷 이질감 해소 | `QT_QPA_PLATFORMTHEME=qt5ct` + `Fusion` + `Colloid-Dark` + `standard_dialogs=gtk3` + 21색 팔레트 `fluent-round-dark.conf` + 둥근 모서리 QSS | [#4](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **VS Code / Cursor** | 에디터 폰트 및 배색 | `Catppuccin Mocha` + `Material Icon Theme` + `Sarasa Term SC Nerd`(합자 활성화, `fontWeight=400`), 기존 JSONC 주석을 보존하는 무손실 수정 | [#4](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Chrome** | 브라우저 다크 통합 | 오프라인 안전 스크립트 `apply-chrome-theme.sh`: 프로세스 완전 종료 검증 → `Preferences` 백업 → `system_theme=0`(Classic, 반투명 GTK3 탭 바 회색 배경·어두운 글자 회피), `color_scheme2=2`(다크 모드) 및 3종 폰트 패밀리 기록, `--restore` 지원 | [#4](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **GRUB** | 부팅 로더 메뉴 | `vinceliuice/grub2-themes`(`Tela` 1080p, `/boot/grub/themes/tela-sunset/`) + Pillow로 밝기를 낮춰 변환한 `1920x1080` baseline JPEG(`~246 KB`, `progressive=False`) | [#5](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Plymouth** | 부팅 전환 애니메이션 | 미니멀 다크 네이티브 `bgrt`(메인보드 로고 + 다크 로딩 스피너) + `update-initramfs -u`, 스크립트에서 `--keep-plymouth` 및 `--restore` 지원 | [#5](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **GDM** | 시스템 로그인 화면 | Yaru 언팩 후 독립 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource` 재컴파일, `update-alternatives`(우선순위 `50`)로 무손실 마운트 + `/etc/dconf/db/gdm.d/01-custom-theme` | [#5](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **잠금 화면** | 세션 잠금 화면 루프 | `unlockDialogBackground`(`twilight-island-sea.jpg` 지정) + `Blur my Shell` 잠금 화면 블러(`blur=true`) | [#5](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **터미널 Vim IDE** | C/C++ 및 Markdown 기반 | `vimplus` 프레임워크 기반 + YCM을 대체하는 `coc.nvim` + `clangd` + `<F7>/<F8>` 브라우저 및 `glow` 터미널 듀얼 모드 미리보기 | [#6](/ko/2026/04/01/linux-tools/vimplus-setup/) |
| **Vim 9 커스터마이징 및 성능** | 다크 반투명 유리 및 대용량 파일 프리징 방지 | 비침습 3파일 구성: `Catppuccin Mocha` 투명 배경 + `#1e1e2e` 둥근 단색 팝업 + 캡슐형 Airline + Vim 9 네이티브 들여쓰기 가이드선 + ~130ms 콜드 스타트 + >2MB 버퍼 단위 경량화(33.7ms 즉시 열기) | [#7](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) |
| **개발 도구 생산성 정렬** | IDE / tmux / Git / 경량 도구 | VS Code & Cursor 세부 다듬기 및 양쪽 `clangd` 정렬, 무플러그인 네이티브 `tmux` 캡슐형 상태 바(트루컬러/물결 밑줄/듀얼 채널 클립보드 포함), `delta` / `fzf` / `fd` / `zoxide` / `bat` 생산성 체인 및 Typora / Guake / gedit 마무리 통일 | [#8](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) |

---

## 풀체인 시각 계층 아키텍처 다이어그램

이 전체 커스터마이징은 플러그인을 무작정 쌓아 올린 것이 아니라, 부팅과 인터랙션 수명 주기에 따라 계층별로 디커플링한 구조입니다. 각 계층에는 명확한 경계, 독립적인 설정 파일, 그리고 대응하는 롤백 진입점이 있습니다.

{% mermaid %}
flowchart TD
    BOOT["부팅 체인 (#4)<br/>GRUB → Plymouth → GDM"] --> SHELL["시각 골격 (#1)<br/>GNOME + Fluent-Dark + Blur"]
    SHELL --> TEXT["폰트 및 입력 (#2)<br/>fontconfig 강제 바인딩 + fcitx5"]
    TEXT --> CLI["터미널 및 에디터 (#3/#5/#6)<br/>Zsh · Vim 9 · VS Code · tmux"]
    TEXT --> GUI["Qt5 및 브라우저 (#3)<br/>qt5ct Fusion · Chrome 다크"]
    SHELL --> LOCK["잠금 화면 루프 (#4)<br/>gdm-gresource + 잠금 화면 블러"]
    LOCK -.->|"잠금 해제 복귀"| SHELL
{% endmermaid %}

---

## 실기기 완성 화면 미리보기

![Ubuntu GNOME 다크 반투명 블러 풀체인 커스터마이징 실기기 데스크톱 캡처 (석양 섬 배경화면 + Terminator fastfetch/eza + Nautilus 반투명 단색 배경)](/img/ubuntu-gnome/00-desktop-hero.webp)

---

## 듀얼 머신 정렬 기준선과 3가지 엔지니어링 철칙

### 1. 듀얼 머신 실측 기준선 비교

이 솔루션은 **Ubuntu 22.04 LTS** 메인 머신 한 대와 **Ubuntu 24.04 LTS** 보조 개발 머신 한 대에 동시에 적용해 검증했습니다. 두 LTS 버전 사이에는 GTK3에서 GTK4 / libadwaita로의 전환, GNOME Shell 42에서 46으로의 업그레이드, 그리고 `Blur my Shell`의 대규모 리팩터링이 걸쳐 있으므로, 이어지는 각 편에서 버전 차이가 발생하는 지점은 모두 명확히 구분해 설명합니다.

| 비교 항목 | 메인 머신 (환경 A) | 보조 개발 머신 (환경 B) | 핵심 차이 및 처리 포인트 |
| :--- | :--- | :--- | :--- |
| **시스템 버전** | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS | 모두 **X11** 세션 기반으로 실측 |
| **GNOME Shell** | `42.9` (Mutter) | `46.0` | 일부 확장 API 및 dconf 키 경로 상이 |
| **Blur my Shell** | `v47` | `v78` | v47은 `blur-actor` 명명 보완 필요; v78은 `pipeline_default` 파라미터 사용 |
| **파일 관리자** | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo | 22.04의 창 클래스명은 `Org.gnome.Nautilus`(대문자 `O`), 24.04는 `org.gnome.Nautilus`; CSS 오버라이드는 각각 `gtk-3.0`과 `gtk-4.0`에 배치 |
| **터미널 도구** | Terminator `2.1.1` | Terminator `2.1.3` | 폰트, 배색 및 `Zsh + P10k` 설정을 `rsync`로 머신 간 동기화 |

### 2. 3가지 엔지니어링 철칙 (커스터마이징 실패 방지)

Linux 데스크톱 커스터마이징에서 가장 우려되는 상황은 "수정할 때는 즐거웠는데, 시스템 업데이트나 한 번의 설정 실수로 데스크톱에 진입하지 못하게 되는 일"입니다. 이 시리즈는 첫 번째 명령어부터 3가지 엔지니어링 원칙을 고정했습니다.

1. **수정 전 일괄 백업 및 `restore.sh` 자동 생성**
   모든 데스크톱, GTK, 터미널 및 `dconf` 설정을 변경하기 전에 먼저 `~/.local/share/desktop-theme-backup-<timestamp>/` 디렉터리에 일괄 스냅샷을 남기고, 실행 가능한 `restore.sh`(원클릭 `dconf load` 및 `gtk-3.0` / `gtk-4.0` / `terminator/config` 복원)를 함께 생성합니다. 백업 없는 직접 수정은 절대 하지 않습니다.
2. **시스템 패키지 파일 강제 덮어쓰기 금지, 공식 확장 포인트 및 사용자 공간 격리 활용**
   - GDM 로그인 테마는 `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource`를 직접 덮어쓰지 않고, 독립 리소스 패키지를 컴파일해 `/usr/local/share/gnome-shell/`에 배치한 뒤 Ubuntu 네이티브 `update-alternatives`의 우선순위 `50`으로 적용합니다.
   - 24.04의 `~/.config/gtk-4.0/gtk.css`는 원본 테마 파일을 훼손하지 않고 심볼릭 링크 백업을 유지한 채 `@import`로 원본 CSS를 감싸고 필요한 부분만 추가 오버라이드합니다.
   - 터미널 CLI 도구와 Qt5 배색은 모두 `sudo` 없이 사용자 디렉터리(`~/.local/bin`, `~/.config/qt5ct`)에 배치하므로 시스템 업그레이드 시에도 커스터마이징이 초기화되지 않습니다.
3. **핵심 변경 사항 전반에 `--restore` 원클릭 롤백 내장**
   Chrome `Preferences`, GRUB/Plymouth 부팅 설정, GDM 로그인 화면을 다루는 스크립트에는 모두 전체 백업과 `--restore` 옵션을 내장했습니다. 커널을 업그레이드하거나 기본 데스크톱으로 되돌리고 싶을 때도 명령어 한 줄로 흔적 없이 원복할 수 있습니다.

---

## 본문 8편 연재 목차

이 시리즈는 총 8편의 본문으로 구성되며, **"데스크톱 기반 및 풀체인 비주얼"**과 **"터미널 및 개발 도구 생산성 스위트"**의 두 모듈로 나뉘어 신규 설치부터 일상적인 메인 개발 환경까지의 흐름을 따라 단계적으로 전개됩니다.

### 제1부 · 데스크톱 기반 및 풀체인 비주얼 (#1~#5)

| # | 글 제목 | 해결 계층 및 핵심 엔지니어링 트러블슈팅 | 상태 |
| :-: | :--- | :--- | :-: |
| 01 | [Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드](/ko/2026/04/02/linux-tools/gnome-setup/) | **기본 인프라 계층**: 신규 설치 데스크톱 초기 세팅 — `GNOME_SHELL_SLOWDOWN_FACTOR` 애니메이션 가속, `Extension Manager` 확장 설치 3가지 방법, 자주 쓰는 기능 확장 14종 목록, 창 습관 `gsettings`, X11 vs Wayland 선택 및 메모리 점검 | ✅ 발행됨 |
| 02 | [데스크톱 시각 기반, 반투명 블러 및 듀얼 파일 관리자 트러블슈팅](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | **데스크톱 골격 계층**: `Fluent-round-Dark` + `Colloid-Dark` + `Bibata-Modern-Ice` + `Dash to Dock` + 네이티브 XML 주야간 배경화면; `Blur my Shell` v47/v78 크로스 버전 튜닝(`hacks-level=3` 포함); **Nautilus vs Nemo 반투명 블러 투명도 불일치** 심층 분석(`WM_CLASS` 대소문자 구분 + X11 `Depth 24` vs `Depth 32` 이중 반투명, `XGetImage` RGB 정량 검증) | ✅ 발행됨 |
| 03 | [폰트 체계, `fontconfig` 강제 바인딩, `fcitx5` 및 단축키 트러블슈팅](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | **텍스트 및 인터랙션 계층**: `Inter` + `HarmonyOS Sans SC` + `Sarasa Term SC Nerd` 혼합 선정 및 쾌적한 폰트 크기 튜닝; **Ubuntu `64-language-selector-prefer.conf`로 인한 `<alias>` 무력화** 해결(`binding="strong"` 적용 + 컬러 Emoji 분리 보존); `fcitx5-rime` `macOS-dark` 적용; **Chrome 주소창 `Ctrl+C` 먹통**(Preedit 비활성화) 및 **`Win+D` 바탕화면 보기 먹통** 완전 해결; `rsync` 듀얼 머신 동기화 | ✅ 발행됨 |
| 04 | [터미널 CLI, Qt5 이질감 해소, VS Code/Cursor 및 Chrome 통합](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | **앱 생태계 계층**: `sudo` 없이 `eza` / `bat` / `btop` / `fastfetch` 모던 터미널 도구 배포; `qt5ct` + `Fusion` + 21색 팔레트 + 둥근 모서리 QSS로 Qt5 이질감 해소(`fastfetch` 정렬 검증); VS Code 및 Cursor 주석 보존 무손실 동기화로 `Catppuccin Mocha` 및 코딩 합자 적용; **Chrome 메모리 덮어쓰기 방지** 오프라인 안전 스크립트 `apply-chrome-theme.sh`(`--restore` 포함) | ✅ 발행됨 |
| 05 | [GRUB, Plymouth, GDM부터 잠금 화면까지의 풀체인 완결 루프](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | **부팅 및 잠금 화면 계층**: GRUB `Tela` 테마 교체(**11MB progressive JPEG 렌더링 실패** 회피, Pillow로 밝기 낮춘 `246 KB` baseline JPEG 변환); Plymouth `bgrt` 미니멀 다크 전환; **무손실 GDM 커스터마이징**(`.gresource` 재컴파일 + `update-alternatives` + `gdm` 권한 격리); Bash `set -euo pipefail` 환경에서 `trap RETURN` 로컬 변수 오류 분석; 잠금 화면 완결 루프 + **전체 롤백 빠른 참조표 및 듀얼 머신 복제 최종 체크리스트** | ✅ 발행됨 |

### 제2부 · 터미널 및 개발 도구 생산성 스위트 (#6~#8)

| # | 글 제목 | 해결 계층 및 핵심 엔지니어링 포인트 | 상태 |
| :-: | :--- | :--- | :-: |
| 06 | [Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/) | **터미널 C/C++ IDE 계층**: 비침습 방식으로 `vimplus`를 개조해 오래된 YCM 대신 `coc.nvim` + `clangd`를 도입하고, 자동 완성/정의 이동/호버 문서/이름 변경과 `<F7>/<F8>` 브라우저 및 `glow` 터미널 듀얼 모드 Markdown 미리보기를 통합 | ✅ 발행됨 |
| 07 | [Neovim 전환 없이 비침습적으로 클래식 Vim 9 + vimplus를 모던 다크 반투명 유리 에디터로 개조하기](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | **터미널 에디터 비주얼 및 성능 계층**: 사용자 커스텀 파일 3개만 수정해 `Catppuccin Mocha` 계층형 투명 배경, 둥근 다크 단색 `coc.nvim` 팝업, 둥근 캡슐형 Airline, Vim 9 네이티브 `leadmultispace` 들여쓰기 가이드선, ~130ms 콜드 스타트 및 듀얼 머신 실측 >2MB 버퍼 단위 대용량 파일 33.7ms 즉시 열기 보호 적용 | ✅ 발행됨 |
| 08 | [Ubuntu 핵심 개발 소프트웨어 풀체인 커스터마이징 및 생산성 정렬: VS Code / Cursor / tmux / Git Delta / fzf / Typora 올인원 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | **풀스택 개발 도구 생산성 마무리 계층**: VS Code & Cursor 세부 다듬기 및 양쪽 `clangd` 정렬, 무플러그인 네이티브 `tmux` 캡슐형 상태 바 및 트루컬러/물결 밑줄/듀얼 채널 클립보드, `delta`/`fzf`/`fd`/`zoxide`/`bat` 터미널 생산성 체인, 그리고 Typora / Guake / gedit 비주얼 통일 | ✅ 발행됨 |
| 09 | [Vim 9 + vimplus 트러블슈팅 빠른 참조](/ko/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/) | **Vim 9 트러블슈팅 빠른 참조 계층**: 컴파일 특성 점검, `tmux` 24-bit 트루컬러 및 물결 밑줄 패스스루, 반투명 유리 깨짐과 단색 팝업, Airline 깨짐, `coc.nvim` + `clangd` 오류 및 대용량 파일 전역 오염 해결 | ✅ 발행됨 |
| 10 | [Ubuntu Fcitx5 중국어 입력기 트러블슈팅](/ko/2026/12/10/linux-tools/ubuntu-gnome/08-fcitx5-chinese-ime-troubleshooting-cheatsheet/) | **입력기 장애 트러블슈팅 빠른 참조 계층**: 30초 `fcitx5-diagnose` / `im-config` 진단, IBus 점유, GTK/Qt 프런트엔드 패키지와 내장 Qt5 라이브러리 심볼릭 링크, Chrome/VS Code X11·Wayland 대응, Preedit 키 씹힘 및 Rime 재배포 | ✅ 발행됨 |

---

## 읽기 및 따라 하기 가이드

- **Ubuntu를 막 설치해 메인 개발 워크스테이션 전체를 처음부터 세팅하려는 경우**: `#1 → #2 → #3 → #4 → #5` 순서로 진행하는 것을 권장합니다. 먼저 GNOME 확장과 창 습관을 잡아 둔 뒤 데스크톱 비주얼, 폰트와 입력기, 앱 생태계, 부팅/종료 완결 루프를 차례로 연결하고, 마지막에 `#5` 말미의 듀얼 머신 최종 체크리스트로 항목별 검증을 마치면 됩니다. 이어서 `#6 vimplus`, `#7 Vim 9 커스터마이징 및 성능 편`, `#8 핵심 개발 소프트웨어 생산성 정렬`까지 차례로 갖추면 됩니다.
- **당장 겪고 있는 특정 골칫거리 버그만 빠르게 해결하려는 경우**: 처음부터 전부 따라 할 필요 없이 증상에 맞는 편으로 바로 이동하면 됩니다.
  - **시스템을 막 설치했는데 어떤 확장을 깔아야 할지, X11/Wayland 중 무엇을 고를지, GNOME 메모리 사용량이 높을 때** → 바로 [#1](/ko/2026/04/02/linux-tools/gnome-setup/)로 이동
  - **Nautilus와 Nemo의 반투명 블러 농도가 다르거나, 22.04에서 Nautilus에 블러가 아예 안 먹거나 상단 바에 잔상이 남을 때** → 바로 [#2](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)의 `WM_CLASS` 대소문자, X11 색 깊이 및 `hacks-level=3` 트러블슈팅으로 이동
  - **`fonts.conf`에서 `<alias>`를 수정했는데도 계속 `Noto Sans CJK SC`로 폴백되거나 컬러 Emoji가 빈칸으로 깨지거나 Chrome `Ctrl+C` 또는 `Win+D`가 먹통일 때** → 바로 [#3](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)로 이동
  - **Qt5 프로그램이 여전히 눈부신 흰 배경으로 뜨거나, Chrome `Preferences`를 직접 수정해도 재시작하면 원상 복구될 때** → 바로 [#4](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)의 `qt5ct` 팔레트 방안 및 오프라인 스크립트로 이동
  - **GRUB에 고해상도 배경화면을 넣었더니 검은 화면이 뜨거나, GDM을 바꾸고 싶지만 시스템 업데이트로 망가질까 걱정되거나, Shell 스크립트의 `trap RETURN`에서 미바인딩 변수 오류가 날 때** → 바로 [#5](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/)로 이동
  - **YCM 컴파일 없이 빠르게 Vim C/C++ + Markdown 환경을 구축하고 싶을 때** → 바로 [#6](/ko/2026/04/01/linux-tools/vimplus-setup/)으로 이동
  - **Neovim으로 옮기지 않고 클래식 Vim 9 + `vimplus`를 Catppuccin 다크 반투명 유리 스타일로 개조하면서 대용량 파일 프리징까지 방지하고 싶을 때** → 바로 [#7](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)로 이동
  - **VS Code / Cursor 세부 설정, 무플러그인 `tmux` 캡슐형 상태 바, `git-delta` / `fzf` / `zoxide` 생산성 체인, 그리고 Typora / Guake / gedit까지 한 번에 정렬하고 싶을 때** → 바로 [#8](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/)로 이동

👉 기초편부터 시작하기: [Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드](/ko/2026/04/02/linux-tools/gnome-setup/) | 또는 풀체인 심화로 바로 이동: [데스크톱 시각 기반, 반투명 블러 및 듀얼 파일 관리자 트러블슈팅](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)

---

## 원클릭 복제 및 오픈소스 저장소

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

---

*업데이트 기록: 2026-12-04 반투명 GTK3 테마 환경에서의 gedit / Chrome 대비 문제 트러블슈팅과 무의존성 원클릭 복제 오픈소스 저장소(`hippo0913/dotfiles`)를 추가했습니다. 전체 시리즈 총 8편 본문 모두 Ubuntu 22.04 / 24.04 듀얼 머신 실측 검증을 완료했습니다.*
