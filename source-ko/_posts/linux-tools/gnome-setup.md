---
title: Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드
date: 2026-04-02 16:00:00
updated: 2026-11-30 21:35:00
tags:
  - Linux 환경
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 1
description: Ubuntu 22.04 / GNOME 42.9 / X11 기반의 데스크톱 환경 설정 가이드입니다. 추천 GNOME 확장, 테마 및 외관 커스터마이징, 자주 쓰는 gsettings 설정과 실전 시행착오를 정리했습니다.
cover: /img/covers/linux-tools.webp
---

> hippo: Ubuntu 데스크톱을 설치하고 그대로 쓰기에는 어딘가 살짝 아쉽습니다. 이 글에서는 제가 직접 GNOME 데스크톱을 세팅한 전체 과정을 정리했습니다. 순서대로 따라 하면 손에 익고 보기에도 깔끔한 데스크톱 환경을 바로 완성할 수 있습니다.

---

## 1. GNOME 데스크톱 환경이란

GNOME은 Ubuntu의 기본 데스크톱 환경으로, 설치 직후 바로 사용할 수 있지만 기본 상태에서는 다소 아쉬운 점이 있습니다. 시스템 모니터링 기능이 없고, 창 전환 효과도 밋밋하며, 확장 관리 역시 직접 챙겨야 합니다.

이 글은 실제 사용 환경(Ubuntu 22.04 LTS / GNOME 42.9 / X11)을 기준으로 GNOME 데스크톱의 외관 커스터마이징, 확장 설치, 자주 쓰는 설정까지 한 번에 정리합니다. 순서대로 따라 하면 쓰기 편한 데스크톱 환경을 손쉽게 구성할 수 있습니다.

<!-- more -->

---

## 2. 시스템 정보 확인

작업을 시작하기 전에 먼저 현재 환경 정보를 확인합니다. 이후 단계에서 이 값들을 참고하게 됩니다.

```bash
# OS 버전
lsb_release -a

# GNOME 버전
gnome-shell --version

# 세션 타입 (X11 또는 Wayland, 일부 확장 호환성에 영향)
echo $XDG_SESSION_TYPE

# 설치된 확장 목록
gnome-extensions list
```

---

## 3. 애니메이션 가속

별도의 확장을 설치하지 않아도 GNOME Shell / St가 지원하는 감속 계수(slowdown factor) 환경 변수를 이용해 창 애니메이션 속도를 높일 수 있습니다(`1.0`보다 작은 값을 지정하면 가속되며, 예를 들어 `0.75`는 애니메이션 소요 시간을 기존의 75%로 단축합니다).

`/etc/environment` 파일을 열어 다음 한 줄을 추가합니다.

```ini
GNOME_SHELL_SLOWDOWN_FACTOR=0.75
```

수정 후 로그아웃했다가 다시 로그인하면 적용됩니다. `/etc/environment`를 사용하는 이유는 GNOME Shell이 디스플레이 매니저인 GDM에 의해 실행되어 셸 설정 파일을 거치지 않는 반면, `/etc/environment`는 PAM이 직접 읽어 들여 모든 로그인 세션에 적용되기 때문입니다. 애니메이션을 아예 깔끔하게 끄고 싶다면 다음 명령을 바로 실행하면 됩니다.

```bash
gsettings set org.gnome.desktop.interface enable-animations false
```

---

## 4. 테마와 외관

### 4.1 기본 외관 설정

```bash
# GTK 테마 (Ubuntu 기본 내장 블루 변형)
gsettings set org.gnome.desktop.interface gtk-theme 'Yaru-blue'

# 아이콘 테마
gsettings set org.gnome.desktop.interface icon-theme 'Yaru-blue'

# 다크 모드
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'

# 창 버튼 레이아웃 (좌측 상단: 아이콘 + 최소화 + 최대화 + 닫기)
gsettings set org.gnome.desktop.wm.preferences button-layout 'icon:minimize,maximize,close'

# 상단 바에 요일과 초 표시
gsettings set org.gnome.desktop.interface clock-show-weekday true
gsettings set org.gnome.desktop.interface clock-show-seconds true
```

### 4.2 서드파티 테마 설치

Adw-gtk, Catppuccin 같은 서드파티 테마를 사용하려면 먼저 User Themes 확장을 활성화해야 합니다(다음 절 참고). 테마 파일은 아래 디렉터리에 배치합니다.

| 유형 | 경로 | 설명 |
|------|------|------|
| GTK 3 테마 | `~/.themes/<테마명>/gtk-3.0/` | `gsettings`의 `gtk-theme` 설정으로 적용 |
| GTK 4 / libadwaita 테마 | `~/.config/gtk-4.0/` | 테마의 `gtk.css`, `gtk-dark.css`, `assets/`를 이 디렉터리로 복사하거나 심볼릭 링크 연결 |
| Shell 테마 | `~/.themes/<테마명>/gnome-shell/` | User Themes 확장을 활성화해야 적용 |
| 아이콘 테마 | `~/.icons/` (또는 `~/.local/share/icons/`) | `icon-theme` 설정으로 적용 |

서드파티 Shell 테마를 적용하는 명령은 다음과 같습니다.

```bash
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name '테마 이름'
```

---

## 5. GNOME 확장

### 5.1 설치 방법

**방법 1: Extension Manager 클라이언트(가장 간편하며 권장)**

Ubuntu 22.04 공식 저장소에 그래픽 기반 확장 관리자가 기본 포함되어 있습니다. 브라우저 플러그인에 의존하지 않으며, Firefox Snap 샌드박스 통신 제약도 받지 않습니다.

```bash
sudo apt install gnome-shell-extension-manager
```

설치 후 애플리케이션 메뉴에서 **Extension Manager**를 열고 **Browse** 탭으로 이동하면 원하는 확장을 바로 검색해 원클릭으로 설치할 수 있습니다.

**방법 2: 브라우저를 통한 설치**

Ubuntu 22.04 공식 저장소의 호스트 커넥터 패키지 이름은 `chrome-gnome-shell`입니다(참고: Ubuntu 22.10 이후부터 `gnome-browser-connector`로 이름이 변경되었습니다).

```bash
sudo apt install chrome-gnome-shell
```

설치 후 브라우저에 **GNOME Shell integration** 확장 프로그램을 추가하고 https://extensions.gnome.org 에 접속해 원하는 확장을 검색한 뒤 토글 스위치를 켜면 됩니다(Snap 버전 브라우저에서 연결 불가 안내가 뜬다면 방법 1을 사용하는 편이 훨씬 안정적입니다).

**방법 3: 명령줄 수동 설치**

```bash
# 확장 zip 다운로드
wget -O ext.zip "https://extensions.gnome.org/download-extension/UUID.shell-extension.zip?version_tag=TAG"

# 로컬 확장 디렉터리에 압축 해제
mkdir -p ~/.local/share/gnome-shell/extensions/UUID
unzip ext.zip -d ~/.local/share/gnome-shell/extensions/UUID

# GNOME Shell 재시작 (X11에서만 유효, Wayland는 로그아웃 후 재로그인 필요)
killall -HUP gnome-shell

# 활성화
gnome-extensions enable UUID
```

### 5.2 자주 쓰는 확장 관리 명령

```bash
gnome-extensions list              # 설치된 모든 확장 나열
gnome-extensions list --enabled    # 활성화된 확장만 표시
gnome-extensions info <UUID>       # 확장 상세 정보 확인
gnome-extensions enable <UUID>     # 활성화
gnome-extensions disable <UUID>    # 비활성화

# 제거: 디렉터리 직접 삭제
rm -rf ~/.local/share/gnome-shell/extensions/<UUID>     # 사용자 설치
sudo rm -rf /usr/share/gnome-shell/extensions/<UUID>    # 시스템 설치
```

### 5.3 추천 확장 목록

제가 실제로 사용 중인 확장 14종입니다.

| 확장 | 용도 | 출처 |
|------|------|------|
| Applications Menu | 상단 표시줄 애플리케이션 카테고리 메뉴 | 시스템 기본 포함 |
| User Themes | 서드파티 Shell 테마 로드 허용 | 시스템 기본 포함 |
| Native Window Placement | Overview 화면에서 창을 촘촘하게 배치 | 시스템 기본 포함 |
| Ubuntu Dock | 좌측 작업 표시줄(독) | Ubuntu 기본 제공 |
| Vitals | 시스템 모니터링(온도/CPU/메모리) | 수동 설치 |
| Coverflow Alt-Tab | Alt+Tab 3D 창 전환 효과 | 수동 설치 |
| AppIndicator Support | 시스템 트레이 아이콘 지원 | 수동 설치 |
| Logo Menu | 좌측 상단 배포판 아이콘 메뉴 | 수동 설치 |
| Lunar Calendar (음력) | 상단 표시줄에 음력 날짜 표시 | 수동 설치 |
| Add to Desktop | 우클릭으로 앱 바로가기를 바탕화면에 추가 | 수동 설치 |
| Workspace indicator | 상단 표시줄 워크스페이스 표시기 | 수동 설치 |
| Compiz windows effect | 창 흔들림(워블) 효과 | 수동 설치 |
| Compiz magic lamp | 창 최소화 시 램프(젤리) 애니메이션 효과 | 수동 설치 |
| Lock screen background | 잠금 화면 배경화면 커스터마이징 | 수동 설치 |

---

## 6. 자주 쓰는 gsettings 설정

### 6.1 창 관리

```bash
# 창 스냅 (화면 가장자리로 드래그 시 자동 반화면/최대화)
gsettings set org.gnome.mutter edge-tiling true

# 새 창 중앙 배치
gsettings set org.gnome.mutter center-new-windows true

# 작업 공간 1개로 고정 (다중 작업 공간을 자주 쓰지 않으면 동적 작업 공간 해제 권장)
gsettings set org.gnome.mutter dynamic-workspaces false
gsettings set org.gnome.desktop.wm.preferences num-workspaces 1
```

### 6.2 파일 관리자(Nautilus)

```bash
# 숨김 파일 표시
gsettings set org.gnome.nautilus.preferences show-hidden-files true

# 기본 목록 보기
gsettings set org.gnome.nautilus.preferences default-folder-viewer 'list-view'
```

### 6.3 사용자 지정 단축키 예시

```bash
# Ctrl+Alt+T로 터미널 열기
gsettings set org.gnome.settings-daemon.plugins.media-keys custom-keybindings \
  "['/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/']"
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ name 'Terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ command 'gnome-terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ binding '<Control><Alt>t'
```

---

## 7. 시행착오 및 트러블슈팅

### 7.1 GNOME Shell 메모리 점유율이 과도하게 높을 때

```bash
# 메모리 점유량 확인
ps aux | grep gnome-shell

# 확장 충돌 점검: 먼저 모두 비활성화한 뒤 하나씩 활성화
gnome-extensions list --enabled | while read ext; do gnome-extensions disable "$ext"; done
# 이후 하나씩 활성화하며 메모리를 많이 점유하는 확장 식별
```

### 7.2 X11 vs Wayland

Ubuntu 22.04는 기본적으로 Wayland를 사용하지만, Compiz 효과 계열 등 일부 확장은 X11 환경에서 호환성이 더 좋습니다. 로그인 화면 우측 하단의 톱니바퀴 아이콘에서 세션을 전환할 수 있습니다.

- **X11**: `killall -HUP gnome-shell`로 Shell만 재시작할 수 있으며 확장 호환성이 우수합니다.
- **Wayland**: 보안성과 부드러운 렌더링이 장점이지만 일부 확장이 호환되지 않으며, Shell이 충돌하면 다시 로그인해야 합니다.

Compiz 계열 확장을 사용한다면 X11로 전환하는 것을 권장합니다.

### 7.3 확장을 설치했는데 적용되지 않을 때

수동으로 설치한 확장은 GNOME Shell을 재시작해야 정상적으로 인식됩니다.
- X11: `killall -HUP gnome-shell`
- Wayland: 로그아웃 후 다시 로그인

---

## 8. 설정 백업과 복원

설정을 마친 뒤에는 `dconf dump`로 GNOME 설정 전체를 한 번에 내보내고(개별적으로 `gsettings get`을 실행하는 것보다 완전하며 바로 다시 불러올 수 있습니다), 확장 목록과 함께 보관해 둡니다.

```bash
# 현재 활성화된 확장 목록 내보내기
gnome-extensions list --enabled > ~/gnome-extensions.list

# /org/gnome/ 아래의 데스크톱 및 확장 설정 전체 내보내기
dconf dump /org/gnome/ > ~/gnome-dconf.ini
```

새 환경에 동일한 확장을 설치한 뒤 아래 명령 한 줄만 실행하면 모든 외관, 단축키, 창 설정을 그대로 복원할 수 있습니다.

```bash
dconf load /org/gnome/ < ~/gnome-dconf.ini
```

---

*최종 업데이트: 2026-11-30*
---

## 시리즈 안내

- 목차: [Ubuntu 개발 워크스테이션 구축 · 목차](/ko/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- 다음 글: [Ubuntu GNOME 다크 반투명 유리 데스크톱 프레임워크와 듀얼 파일 관리자 투명도 통일 트러블슈팅 (22.04 / 24.04)](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
