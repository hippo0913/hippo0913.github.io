---
title: Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드
date: 2026-04-02 16:00:00
updated: 2026-12-17 13:20:00
tags:
  - Linux 환경
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 1
description: "Ubuntu 22.04 GNOME 42.9 X11 설정·성능 점검: 확장·gsettings·orca 오작동·gnome-shell 메모리 가드·블러 GPU 실측."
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

# GNOME Shell 재시작 (X11에서만 유효, systemd가 무손실로 자동 재기동; Wayland는 로그아웃 후 재로그인 필요)
kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"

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

## 7. 시행착오 및 성능 트러블슈팅 (실측 업데이트)

이 데스크톱 구성을 메인 개발 머신(Ubuntu 22.04 LTS / GNOME 42.9 / X11 / RTX 4060 Ti)에서 장기간 사용하다 보면, 데스크톱 반응이 뻑뻑해지거나 창 전환이 버벅이고 GPU 점유율이 높게 유지되는 증상이 가장 자주 나타납니다. 아래에는 실제 트러블슈팅을 통해 찾아낸 세 가지 핵심 원인과 대응 방법을 정리했습니다.

### 7.1 데스크톱이 이유 없이 버벅이고 컨텍스트 스위칭이 급증할 때: 실수로 켜진 `orca` 스크린 리더부터 확인

GNOME은 기본적으로 `Alt+Super+S` 단축키를 스크린 리더 `orca`에 바인딩해 두기 때문에, 평소 단축키를 누르다 실수로 켜지기 쉽습니다. 한 번 활성화되면 `gnome-session-binary`가 로그인할 때마다 `orca`를 자동으로 띄웁니다. 제 머신에서는 이 프로세스가 상시 `768MiB`의 메모리(이 중 `624MiB`가 Swap)를 점유하고 있었고, 데스크톱 전체와 터미널의 AT-SPI 접근성 이벤트를 계속 감시하면서 페이징까지 겹쳐 시스템 전체 컨텍스트 스위칭을 `43k~66k/s`, 하드웨어 인터럽트를 `24k~33k/s` 수준까지 끌어올리고 있었습니다.

먼저 상태를 확인한 뒤 기능을 끄고 오작동 유발 단축키를 비워 줍니다.

```bash
# 스크린 리더가 실수로 켜졌는지, orca 프로세스가 실행 중인지 확인
gsettings get org.gnome.desktop.a11y.applications screen-reader-enabled
pgrep -af orca

# 스크린 리더를 끄고 Alt+Super+S 단축키를 비워 추후 오작동 방지
gsettings set org.gnome.desktop.a11y.applications screen-reader-enabled false
gsettings set org.gnome.settings-daemon.plugins.media-keys screenreader "[]"

# 스크린 리더가 필요 없다면 (접근성 위젯 트리가 필요할 경우) pyatspi를 먼저 고정한 뒤 orca 제거
sudo apt-mark manual python3-pyatspi
sudo apt-get remove -y orca
```

여기서 무심코 밟기 쉬운 함정이 하나 있습니다. 로컬 머신에서 AT-SPI 위젯 트리에 의존하는 데스크톱 자동화 도구나 `pyatspi` 스크립트를 계속 써야 한다면 `org.gnome.desktop.interface toolkit-accessibility`는 `true`로 유지해야 합니다. 위의 `apt-mark manual python3-pyatspi`를 미리 실행해 두면 추후 `apt autoremove` 실행 시 `python3-pyatspi`가 함께 삭제되는 일을 막을 수 있습니다.

### 7.2 GNOME Shell(X11 + NVIDIA) 메모리 지속 증가: 매시간 무중단 자동 리로드

Ubuntu 22.04의 `gnome-shell 42.9 + X11 + NVIDIA` 조합에는 서서히 누적되는 메모리 누수가 존재합니다. 로그아웃 없이 며칠간 켜 두면 `gnome-shell` 프로세스 메모리가 쉽게 `3GiB`를 넘기며(트러블슈팅 직전에는 `3,632MiB`까지 치솟았고, 이 중 `2,985MiB`가 Swap으로 밀려나 있었습니다), 창을 전환할 때마다 잦은 페이징으로 버벅이게 됩니다.

점검의 첫 단계로 우선 확장을 모두 비활성화해 개별 확장의 메모리 누수 여부를 배제할 수 있습니다.

```bash
# gnome-shell의 물리 메모리(RSS)와 Swap 점유량 확인
pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
grep -E '^(VmRSS|VmSwap):' "/proc/${pid}/status"

# 특정 확장의 누수가 의심되면 먼저 전부 비활성화한 뒤 하나씩 점검
gnome-extensions list --enabled | while read -r ext; do gnome-extensions disable "$ext"; done
```

확장을 끈 상태에서도 `gnome-shell` 자체 메모리가 계속 서서히 늘어난다면, X11 환경에 `systemd --user` 기반 주기적 가드 스크립트를 붙여 두는 것이 좋습니다. `VmRSS + VmSwap >= 1536MiB`이면서 화면이 잠겨 있거나 키보드·마우스 유휴 상태가 5분 이상 이어질 때만 리로드를 실행하므로, 평소 코딩할 때는 거의 체감되지 않습니다.

여기서 흔히 쓰는 `killall -HUP`이나 `kill -9` 대신 의도적으로 `kill -TERM <MainPID>`를 사용했습니다. 실측 결과 GNOME 42.9에서는 `org.gnome.Shell.Eval`이 비활성화되어 있고 `SIGHUP`도 리로드 시그널로 처리하지 않습니다. 반면 `SIGTERM`을 보내면 정상 종료(exit 0)된 직후 `org.gnome.Shell@x11.service`(기본 설정 `Restart=always`, `RestartSec=0ms`)가 무손실로 즉시 재기동해 주며, coredump가 남지 않고 터미널 프로세스도 끊기지 않으며 `OnFailure`가 발동해 전체 확장이 비활성화되는 일도 없습니다.

`~/.local/bin/gnome-shell-mem-guard.sh` 파일을 생성하고 실행 권한(`chmod +x`)을 부여합니다.

```bash
#!/usr/bin/env bash
# X11 환경에서만 동작: gnome-shell의 VmRSS+VmSwap이 임계치를 넘고 잠금/유휴 상태일 때 무손실 리로드
set -euo pipefail

readonly THRESHOLD_MB="${THRESHOLD_MB:-1536}"
readonly MIN_IDLE_SEC="${MIN_IDLE_SEC:-300}"
DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
fi

log() { printf '[gnome-shell-mem-guard] %s\n' "$*"; }

# Wayland에서는 자동 건너뛰기(세션 강제 종료로 모든 창이 닫히는 사고 방지)
if ! systemctl --user is-active --quiet org.gnome.Shell@x11.service; then
  log "Skip: org.gnome.Shell@x11.service is not active (non-X11 session)."
  exit 0
fi

pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service 2>/dev/null || true)"
if [[ -z "$pid" || "$pid" == "0" || ! -r "/proc/${pid}/status" ]]; then
  log "Skip: unable to locate active gnome-shell PID."
  exit 0
fi

total_mb="$(awk '/^VmRSS:/{r=$2} /^VmSwap:/{s=$2} END{printf "%d\n", int((r+s)/1024)}' "/proc/${pid}/status")"
if (( total_mb < THRESHOLD_MB )); then
  log "OK: gnome-shell (PID=${pid}) total=${total_mb}MiB < threshold=${THRESHOLD_MB}MiB."
  exit 0
fi

# D-Bus 조회 실패 시 "잠금 해제, 유휴 0s"로 보수적으로 간주하고 건너뛰어 작업을 방해하지 않음
locked=0
lock_out="$(gdbus call --session --dest org.gnome.ScreenSaver --object-path /org/gnome/ScreenSaver --method org.gnome.ScreenSaver.GetActive 2>/dev/null || true)"
if [[ "$lock_out" == *"(true,"* ]]; then
  locked=1
fi

idle_out="$(gdbus call --session --dest org.gnome.Mutter.IdleMonitor --object-path /org/gnome/Mutter/IdleMonitor/Core --method org.gnome.Mutter.IdleMonitor.GetIdletime 2>/dev/null || true)"
idle_ms="$(printf '%s' "$idle_out" | sed -En 's/.*uint64 ([0-9]+).*/\1/p')"
idle_sec=$(( ${idle_ms:-0} / 1000 ))

if (( locked == 0 && idle_sec < MIN_IDLE_SEC )); then
  log "Defer: total=${total_mb}MiB >= ${THRESHOLD_MB}MiB, user active (idle=${idle_sec}s)."
  exit 0
fi

if (( DRY_RUN == 1 )); then
  log "DRY-RUN: would send SIGTERM to PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
  exit 0
fi

log "Reloading gnome-shell PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
kill -TERM "$pid"
```

함께 동작할 `~/.config/systemd/user/gnome-shell-mem-guard.service`와 `.timer` 유닛 파일을 작성합니다.

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.service
[Unit]
Description=Reload GNOME Shell (X11) when memory exceeds threshold while idle/locked
After=graphical-session.target

[Service]
Type=oneshot
Environment=THRESHOLD_MB=1536
Environment=MIN_IDLE_SEC=300
ExecStart=%h/.local/bin/gnome-shell-mem-guard.sh
```

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.timer
[Unit]
Description=Hourly GNOME Shell (X11) memory leak guard timer

[Timer]
OnCalendar=hourly
RandomizedDelaySec=120
Persistent=false

[Install]
WantedBy=timers.target
```

타이머를 활성화하고 `--dry-run`으로 한 번 동작을 검증합니다.

```bash
systemctl --user daemon-reload
systemctl --user enable --now gnome-shell-mem-guard.timer
~/.local/bin/gnome-shell-mem-guard.sh --dry-run
# 실제 출력 예시:
# [gnome-shell-mem-guard] OK: gnome-shell (PID=1544621) total=454MiB < threshold=1536MiB.

# 매시간 실행 로그 확인
journalctl --user -u gnome-shell-mem-guard.service -n 20
```

이 방식에는 실제로 주의해야 할 두 가지 경계 조건이 있습니다. 첫째, **X11 세션에서만 적용 가능**합니다(Wayland에서 `gnome-shell`에 `SIGTERM`을 보내면 모든 GUI 프로세스가 즉시 종료되므로 스크립트 도입부에서 강제 검증 후 건너뛰도록 했습니다). 둘째, X11 리로드는 열려 있는 창과 터미널 프로세스를 끊지 않지만 화면이 `1~2`초 정도 깜빡이므로, 화면 녹화나 코딩 중에 방해받지 않도록 위의 잠금 화면 또는 5분 유휴 보호 조건을 반드시 유지해야 합니다.

### 7.3 `Blur my Shell` GPU 점유율 과다: `hacks-level=3`의 비용과 절충안

`Blur my Shell` 확장을 설치하고(아래 실측은 GNOME 42.9 환경의 v47 기준이며, GNOME 45+ 최신 버전은 내부 구현이 다릅니다) 반투명 블러 터미널을 위해 `hacks-level=3`을 켜 두었다면, 확장 소스 코드 `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/extension.js`의 `_update_clipped_redraws`를 확인해 볼 필요가 있습니다. `HACKS_LEVEL === 3`일 때 이 확장은 `Meta.add_clutter_debug_flags(..., DISABLE_CLIPPED_REDRAWS, null)`를 호출해 컴포지터의 부분 다시 그리기(clipped redraw)를 비활성화하므로, 화면에서 커서 하나만 깜빡여도 전체 화면을 매번 다시 그리게 됩니다.

동일한 RTX 4060 Ti 환경에서 확장 옵션만 단독 테스트한 결과, `hacks-level=3`을 끄고 정적 상단 바/Dock 블러로 전환하자 GPU 사용률이 `37% / 1211MiB`에서 `17~20% / 979MiB`로 내려갔습니다. 터미널 반투명 블러 효과를 유지하면서도 GPU 부하를 절반 가까이 줄이고 싶다면 `hacks-level`을 `3`에서 `1`로 낮추고 애플리케이션 블러만 켜 두는 절충안이 가장 간편합니다.

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 1
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/blur true
```

본래의 동적 반투명 블러 효과를 우선시하고 GPU 여유도 충분하다면, `hacks-level=3`을 그대로 유지하면서 7.2절의 매시간 메모리 가드로만 관리해도 무방합니다.

### 7.4 최적화 전후 14.5시간 야간 연속 가동 실측 비교

아래는 `orca`를 제거하고 7.2절의 메모리 가드를 적용한 상태에서 **`Blur my Shell`의 전체 동적 블러 효과는 그대로 유지한 채** 14.5시간 동안 밤새 연속 가동한 시스템 전체 재측정 결과입니다(시스템 평소 상시 부하 기준이며, 7.3절의 블러 단계 단독 전환 테스트와는 측정 기준이 다릅니다).

| 실측 지표 | 최적화 전 | 최적화 후 실측 |
| :--- | :--- | :--- |
| 컨텍스트 스위칭 `cs` | `43k~66k/s` | `23k~26k/s` (절반 이하로 감소) |
| 시스템 인터럽트 `in` | `24k~33k/s` | `15k~16.5k/s` |
| CPU 유휴율 / 15분 로드 평균 | `82%~84%` / `2.37` | `90%~91%` / `1.58` |
| `gnome-shell` 총 메모리 (RSS+Swap) | `3,632MiB` | `451MiB` (14.5시간 연속 가동 후) |
| GPU 점유율 / 온도 (블러 유지) | `40%` / `55°C` | `36%` / `50°C` |
| `zram0` Swap 사용률 | `98%` (`15.3/15.6GiB`) | `88%` (`13.7/15.6GiB`) |

덧붙여 데스크톱을 정리한 뒤에도 `zram0` Swap 사용률이 여전히 80%를 넘는다면, 대부분 더 이상 `gnome-shell` 때문이 아닙니다. 먼저 `ps`나 `smem`으로 상시 여러 창을 띄워 둔 브라우저, IDE, 로컬 컨테이너 서비스의 메모리 점유율을 점검하는 편이 빠릅니다.

### 7.5 X11 vs Wayland 및 확장 수동 리로드

Ubuntu 22.04는 기본적으로 Wayland를 사용하지만, 일부 시각 효과 확장과 구형 도구는 X11 환경에서 호환성이 더 좋습니다(로그인 화면 우측 하단의 톱니바퀴 아이콘에서 전환 가능). 확장을 수동으로 설치했거나 데스크톱을 즉시 리로드하고 싶을 때는 세션에 따라 다음과 같이 처리합니다.

- **X11**: `SIGTERM`을 보내 systemd가 무손실로 자동 재기동하도록 합니다(열려 있는 모든 창과 터미널 프로세스 유지).
  ```bash
  kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
  ```
- **Wayland**: 제자리에서 Shell만 리로드하는 기능을 지원하지 않으므로, 하위 확장을 변경한 뒤에는 로그아웃했다가 다시 로그인해야 합니다.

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

> **관련 심화 연재(풀스택 커스터마이징 시리즈)**: 이 구성을 바탕으로 **GRUB 부트 메뉴, Plymouth, GDM 로그인 화면, 다크 반투명 유리 데스크톱, 중·영문 고정폭 폰트와 `fcitx5` 입력기, 터미널 CLI / Qt5 / VS Code & Cursor / Chrome**까지 아우르는 크로스 버전(Ubuntu 22.04 / 24.04) 통합 테마를 구축하고 듀얼 파일 관리자 투명도 불일치, `fontconfig` 우선순위 충돌 같은 깊은 함정까지 해결하고 싶다면 연재 시리즈를 이어서 읽어 보세요 👉 [Ubuntu GNOME 다크 반투명 유리 풀스택 커스터마이징 실전 · 목차](/ko/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/).

---

*최종 업데이트: 2026-12-17*
---

## 시리즈 안내

- 목차: [Ubuntu 개발 워크스테이션 구축 · 목차](/ko/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- 다음 글: [Ubuntu GNOME 다크 반투명 유리 데스크톱 프레임워크와 듀얼 파일 관리자 투명도 통일 트러블슈팅 (22.04 / 24.04)](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
