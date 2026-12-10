---
title: "Ubuntu Fcitx5 중국어 입력기 트러블슈팅"
date: 2026-12-10 20:15:00
updated: 2026-12-10 20:15:00
tags:
  - Linux 환경
  - 워크플로우 및 입문
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 10
description: "Ubuntu 22.04/24.04·Wayland Fcitx5 트러블슈팅: 환경 변수, 프런트엔드, Chrome/VS Code/Qt5 먹통, Rime 오류 해결."
cover: /img/ubuntu-gnome/08-fcitx5-troubleshooting-cover.webp
---

Ubuntu GNOME 데스크톱에 `fcitx5`를 설치하고 나면 가장 흔히 겪는 문제는 "아예 안 되는 것"이 아니라 **앱을 가리는 현상**입니다. 터미널이나 텍스트 편집기에서는 중국어가 잘 입력되는데, Chrome, VS Code, Qt5, Snap/AppImage 앱으로 넘어가면 `Ctrl+Space`를 눌러도 아무 반응이 없거나 후보 창이 화면 왼쪽 아래로 날아가 버립니다.

이 글에서는 폰트 선정이나 다크 스킨 꾸미기는 다루지 않습니다(관련 내용은 [Ubuntu 폰트 렌더링과 fcitx5 커스터마이징](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) 참고). 아래에서는 **증상 → 근본 원인 → 최소 수정 명령 → 검증 방법** 순으로 언제든 바로 찾아볼 수 있는 트러블슈팅 빠른 참조표를 정리했습니다. 본문의 패키지명, 경로, 진단 출력은 모두 **Ubuntu 22.04.5 LTS(`fcitx5 5.0.14` + `fcitx5-rime 5.0.11` + GNOME X11)** 실기기에서 확인했으며, **Ubuntu 24.04 / Wayland**와의 차이점도 함께 표시했습니다. 관련 설정 템플릿은 [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)(`--only fonts-ime`)에 정리되어 있습니다.

| 빈발 증상 | 흔한 원인 | 바로 이동 |
| :--- | :--- | :-: |
| 설치 직후 트레이 아이콘은 보이는데 모든 앱에서 전환 불가 | `im-config`가 여전히 `ibus`를 가리키거나 세션 환경 변수가 미적용 | [2. 환경 변수와 IBus 점유](#2-설치-후-중국어-전환-불가-im-config와-IBus-점유) |
| 터미널에서는 입력되지만 GTK / Qt5 앱에서 전혀 무반응 | `fcitx5-frontend-gtk3/gtk4/qt5` 프런트엔드 누락 또는 앱 내장 Qt 라이브러리 | [3. GTK와 Qt 프런트엔드 누락](#3-일부-앱-입력-불가-GTK와-Qt-프런트엔드-모듈-및-내장-라이브러리) |
| Wayland에서 Chrome / VS Code / Electron 입력 불가 또는 후보 창 이탈 | Electron / Chromium의 Wayland IME 프로토콜 미활성화 또는 Snap 샌드박스 제약 | [4. Chrome과 VS Code 대응](#4-Chrome-VS-Code와-Electron-앱의-X11-및-Wayland-트러블슈팅) |
| Chrome 주소창 `Ctrl+C` 먹통 또는 창 전환 시 한영·중영 상태 꼬임 | 기본 활성화된 인라인 `Preedit`의 선택 영역 충돌 또는 `ShareInputState` 미해제 | [5. Preedit과 단축키 충돌](#5-Preedit-키-씹힘-창-전환-상태-꼬임과-단축키-충돌) |
| `fcitx5-rime` 스키마 수정 후 미반영 또는 재시작 후 기본 병음으로 복귀 | Rime 재배포 미실행 또는 YAML 들여쓰기 오류로 인한 폴백 | [6. Rime과 핫 리로드](#6-fcitx5-rime-배포-미반영과-데몬-재시작) |

<!-- more -->

---

## 1. 먼저 30초 상태 진단 실행하기

입력기 문제를 해결할 때 가장 피해야 할 행동은 처음부터 `/etc/profile`과 `~/.bashrc`를 무작정 건드리는 것입니다. Fcitx5 기본 진단 도구인 `fcitx5-diagnose`와 `im-config`, 환경 변수 점검을 함께 돌리면 30초 안에 프로세스, 환경 변수, 프런트엔드 모듈 중 어디가 문제인지 특정할 수 있습니다.

```bash
# 1. 현재 세션 타입과 핵심 IM 환경 변수 확인
echo "SESSION=$XDG_SESSION_TYPE"
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS|SDL_IM_MODULE)=' | sort

# 2. 시스템에 활성화된 입력기 프레임워크 확인 (1행: 시스템 기본값, 2행: 현재 사용자 적용값)
im-config -m | head -n 2

# 3. 로컬에 설치된 fcitx5 프런트엔드 패키지 확인
dpkg -l 'fcitx5-frontend-*' 2>/dev/null | awk '/^ii/{print $2, $3}'

# 4. fcitx5-diagnose 핵심 진단 출력 (Fcitx 상태 및 GTK3/Qt5 프런트엔드 항목 중점 확인)
LC_ALL=C fcitx5-diagnose | grep -E '^#|not running|Cannot find'
```

정상적인 Ubuntu 22.04 X11 데스크톱이라면 앞의 세 명령 출력이 다음과 비슷하게 나옵니다.

```text
SESSION=x11
GTK_IM_MODULE=fcitx
QT_IM_MODULE=fcitx
XMODIFIERS=@im=fcitx
---
default
fcitx5
---
fcitx5-frontend-gtk2:amd64 5.0.12-1
fcitx5-frontend-gtk3:amd64 5.0.12-1
fcitx5-frontend-gtk4:amd64 5.0.12-1
fcitx5-frontend-qt5 5.0.10-1build1
```

여기서 이미 항목이 비어 있거나 값이 `ibus`이거나, `fcitx5-diagnose`가 바로 `Fcitx5 is not running`을 출력한다면 아래 해당 섹션으로 바로 넘어가면 됩니다. 참고로 Ubuntu 22.04에서는 `fcitx5-diagnose`가 Qt4 모듈과 GTK4 `immodules.cache`를 찾을 수 없다고 항상 경고합니다(22.04에는 Qt4가 없고 GTK4는 캐시 파일을 쓰지 않음). 이 두 줄은 알려진 노이즈이므로 무시해도 됩니다.

---

## 2. 설치 후 중국어 전환 불가: im-config와 IBus 점유

### 1. 증상과 근본 원인

Ubuntu GNOME에는 기본적으로 `ibus`가 탑재되어 있습니다. `apt`로 `fcitx5`를 설치하고 수동 실행하면 트레이 아이콘은 보이지만, 다시 로그인해 보면 `GTK_IM_MODULE`과 `QT_IM_MODULE`이 비어 있거나 여전히 `ibus`를 가리켜 전환 키를 눌러도 아무 반응이 없는 경우가 흔합니다.

### 2. 최소 수정

먼저 사용자 단위 입력기 프레임워크를 `fcitx5`로 전환한 뒤, 그래픽 세션 시작 전에 환경 변수가 로드되도록 맞춥니다. **`IM_MODULE`을 `~/.bashrc`에 넣으면 안 됩니다.** `.bashrc`는 대화형 터미널에만 적용되므로 데스크톱 런처로 띄운 Chrome이나 VS Code는 해당 변수를 전혀 읽지 못합니다.

```bash
# 1. 현재 사용자의 입력기 프레임워크를 fcitx5로 지정
im-config -n fcitx5

# 2. ~/.xinputrc에 정상 기록되었는지 확인
cat ~/.xinputrc
```

로그인 세션(특히 커스텀 데스크톱이나 일부 Wayland 세션)에서 여전히 `env`에 변수가 잡히지 않는다면, `~/.config/environment.d/fcitx5.conf`에 systemd 사용자 환경 변수를 추가합니다(로그아웃 후 재로그인 시 반영).

```ini
# X11 세션은 세 항목 모두 유지 권장; 순수 Wayland 세션은 4절 참고
GTK_IM_MODULE=fcitx
QT_IM_MODULE=fcitx
XMODIFIERS=@im=fcitx
SDL_IM_MODULE=fcitx
```

{% note info %}
**환경 변수 값은 `fcitx5`가 아니라 `fcitx`로 적어야 합니다**: Fcitx5의 GTK/Qt 프런트엔드 모듈은 호환성을 위해 의도적으로 `fcitx` 모듈명을 유지합니다(`/usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules.cache`를 보면 `im-fcitx5.so`가 `fcitx`와 `fcitx5`를 모두 등록해 두었습니다). `fcitx`로 지정하는 편이 호환성이 가장 안정적입니다.
{% endnote %}

### 3. `apt purge ibus`로 삭제해도 될까?

**`ibus`와 그 의존 패키지를 직접 삭제하면 안 됩니다.** Ubuntu GNOME에서는 `ubuntu-desktop`과 `gnome-shell`이 일부 `ibus` 라이브러리에 강하게 의존하므로, `purge ibus`를 실행하면 데스크톱 구성 요소까지 함께 제거될 수 있습니다. `im-config -n fcitx5`로 프레임워크만 전환하고, `pgrep -a ibus-daemon`으로 입력을 가로채고 있지 않은지만 확인하면 충분합니다.

---

## 3. 일부 앱 입력 불가: GTK와 Qt 프런트엔드 모듈 및 내장 라이브러리

### 1. 배포판 프런트엔드 패키지 누락

터미널(GNOME Terminal / Terminator 등)은 GTK3를 쓰지만, 구형 앱은 GTK2, 최신 GNOME 앱은 GTK4, 다양한 유틸리티는 Qt5나 Qt6을 사용합니다. 이 중 빠진 프런트엔드 패키지가 있으면 해당 툴킷 기반 앱에서만 중국어 입력이 막힙니다.

```bash
# Ubuntu 22.04에서 주요 프런트엔드 일괄 설치
sudo apt update
sudo apt install -y \
  fcitx5-frontend-gtk2 \
  fcitx5-frontend-gtk3 \
  fcitx5-frontend-gtk4 \
  fcitx5-frontend-qt5

# Ubuntu 24.04는 Qt6 프런트엔드 추가 설치 (22.04 공식 저장소에는 없음)
sudo apt install -y fcitx5-frontend-qt6
```

설치 후 핵심 `.so` 파일이 제자리에 있는지 확인합니다.

```bash
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

### 2. 서드파티 Qt 앱의 자체 내장 Qt 라이브러리 (AppImage / 상용 도구 빈발)

Linux 개발자가 가장 자주 걸리는 함정입니다. 시스템에 `fcitx5-frontend-qt5`를 분명히 설치했는데도 단독 패키징된 일부 Qt 앱(클로즈드 소스 클라이언트, 구버전 시각화 도구, 커스텀 Qt5 소프트웨어)에서 여전히 중국어가 입력되지 않습니다.

원인은 단순합니다. 해당 앱이 설치 디렉터리 안에 자체 `libQt5Core.so`와 `plugins/platforminputcontexts/`를 번들링해 두어 시스템 경로 `/usr/lib/x86_64-linux-gnu/qt5/plugins/`를 아예 읽지 않기 때문입니다.

진단과 수정은 두 단계면 됩니다.

```bash
# 1. 대상 앱 내부의 platforminputcontexts 디렉터리 탐색 (실제 설치 경로로 교체)
find /opt/<app-dir> -type d -name platforminputcontexts 2>/dev/null

# 2. 바이너리 버전 호환 확인 후 시스템 fcitx5 Qt5 플러그인을 심볼릭 링크로 연결해 테스트
ln -s /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so \
  /opt/<app-dir>/plugins/platforminputcontexts/
```

대상 앱에 내장된 Qt 버전이 시스템 `libQt5Core`와 ABI 호환이 되지 않으면 터미널 실행 시 `Cannot mix incompatible Qt library` 오류가 발생합니다. 이 경우 먼저 심볼릭 링크를 지우고 버전이 맞는 플러그인을 쓰거나, 임시로 `QT_IM_MODULE=xim`으로 폴백합니다(응급 입력은 가능하지만 후보 창이 커서를 따라오지 않음). Qt5 전반의 배색과 환경 변수 연동은 [Qt5와 개발 도구 체인 다크 모드 통일](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)을 참고합니다.

---

## 4. Chrome, VS Code와 Electron 앱의 X11 및 Wayland 트러블슈팅

### 1. 현재 세션이 X11인지 Wayland인지 먼저 확인

```bash
echo "$XDG_SESSION_TYPE"
```

- **X11(Ubuntu 22.04 기본 구성 또는 GPU 드라이버 X11 폴백)**: 앞의 세 환경 변수(`GTK_IM_MODULE=fcitx`, `QT_IM_MODULE=fcitx`, `XMODIFIERS=@im=fcitx`)가 그래픽 세션에 반영되어 있고 Snap 샌드박스 버전이 아니라면, 공식 `.deb` 패키지 Chrome과 VS Code는 대부분 별도 설정 없이 바로 동작합니다.
- **Wayland(Ubuntu 24.04 기본 데스크톱)**: Chromium / Electron 앱이 기본적으로 XWayland로 뜨거나, 네이티브 Wayland로 실행되면서 `text-input` 입력기 프로토콜을 켜지 않아 **영문만 입력되고 중국어 전환이 안 되거나 후보 창이 왼쪽 상단에 고정**되는 증상이 나타납니다.

### 2. Wayland 환경의 Electron / Chromium 실행 플래그

아래 Wayland 대응 항목은 Chromium/Fcitx5 공식 문서와 커뮤니티 빈발 사례를 기준으로 정리했습니다(실측 메인 머신은 GNOME X11이며, 컴포지터마다 동작이 다를 수 있으므로 터미널에서 먼저 단발 테스트한 뒤 고정하는 것을 권장합니다).

```bash
# 터미널에서 VS Code 임시 테스트 (동작 확인 후 .desktop에 반영)
code --ozone-platform=wayland --enable-wayland-ime

# 터미널에서 Google Chrome 임시 테스트 (네이티브 Wayland 구동 시 ozone-platform 함께 지정 필수)
google-chrome --ozone-platform=wayland --enable-wayland-ime
```

`text-input-v3`를 지원하는 최신 Chromium / Electron이라면 `--wayland-text-input-version=3`을 함께 추가할 수 있습니다. 동작을 확인했다면, Ubuntu 공식 `.deb` 패키지는 Arch Linux처럼 `~/.config/chrome-flags.conf`나 `code-flags.conf`를 읽지 않으므로 시스템 `.desktop` 파일을 사용자 디렉터리로 복사해 `Exec=` 줄을 수정합니다.

```bash
mkdir -p ~/.local/share/applications
cp /usr/share/applications/google-chrome.desktop ~/.local/share/applications/
cp /usr/share/applications/code.desktop ~/.local/share/applications/
# 위 사용자 .desktop 파일을 열어 Exec= 명령 뒤에 --ozone-platform=wayland --enable-wayland-ime 추가
```

Chrome은 주소창에 `chrome://flags`를 입력해 `Preferred Ozone platform`(`#ozone-platform-hint`)을 `Auto` 또는 `Wayland`로 직접 설정할 수도 있습니다.

{% note warning %}
**GNOME Wayland와 KDE / wlroots의 차이**: **KDE Plasma(KWin) / Sway / Hyprland**처럼 `zwp_input_method` 프로토콜을 지원하는 Wayland 컴포지터에서는 보통 전역 `GTK_IM_MODULE=fcitx`를 빼고 `XMODIFIERS=@im=fcitx`만 남겨 네이티브 앱이 Wayland `text-input`을 쓰도록 권장합니다. 반면 **Ubuntu 24.04 GNOME(Mutter)**은 기본적으로 서드파티 입력기에 해당 프로토콜을 개방하지 않으므로, 무작정 `GTK_IM_MODULE`을 지우면 오히려 입력이 끊길 수 있습니다. GNOME Wayland에서 후보 창 위치가 어긋난다면 보통 **Input Method Panel(Kimpanel)** 확장을 설치하거나, Electron / VS Code를 `--ozone-platform=wayland` 없이 XWayland + 환경 변수 조합으로 실행하는 편이 안정적입니다.
{% endnote %}

### 3. Snap 버전 VS Code / 브라우저에서 입력 불가

Ubuntu 소프트웨어 센터에서 기본 설치되는 앱 중 상당수가 Snap 패키지입니다. `.deb` 버전은 정상인데 Snap 버전만 먹통이라면 먼저 설치 출처를 확인합니다.

```bash
snap list | grep -E 'code|chromium|firefox'
```

주력 개발 도구(VS Code, Chrome)는 공식 `.deb` 저장소 설치로 교체해 두면 샌드박스 격리 때문에 생기는 입력기·폰트·프록시 환경 변수 유실 문제를 절반 이상 줄일 수 있습니다.

---

## 5. Preedit 키 씹힘, 창 전환 상태 꼬임과 단축키 충돌

이 유형은 아예 입력이 안 되는 장애는 아니지만 코딩할 때 매우 거슬리는 문제들이며, 대부분 `~/.config/fcitx5/` 설정만 조정하면 해결됩니다.

| 증상 | 원인 | 해당 설정 항목 |
| :--- | :--- | :--- |
| Chrome 주소창에서 `Ctrl+C` 복사가 간헐적으로 실패 | 인라인 조합(Preedit)과 Omnibox 선택 이벤트 간 포커스 충돌 | `config` `[Behavior]`에서 `PreeditEnabledByDefault=False` 설정 |
| 브라우저에서 중국어 입력 후 터미널로 돌아오면 명령어가 중국어로 입력됨 | 창 간 입력 상태 공유 또는 새 창 기본 중국어 활성화 | `config` `[Behavior]`에서 `ActiveByDefault=False` 및 `ShareInputState=No` 설정 |
| `Ctrl+Space`를 VS Code 코드 자동 완성이 가로챔 | VS Code 기본 `Trigger Suggest` 단축키가 `Ctrl+Space` | 택일: VS Code 자동 완성 키 변경 또는 Fcitx5 전환 키를 `Super+Space`로 변경 |
| 후보 창 폰트가 흐릿하거나 네모로 깨짐, 창 전환 시 알림 반복 | 테마에 Linux 미설치 폰트 지정, 포커스 알림 기본 활성화 | `conf/classicui.conf`에 `Font="Inter 11"` 지정; `config` `[Behavior]`에 `showInputMethodInformationWhenFocusIn=False` 설정 |

`~/.config/fcitx5/config`를 수정한 뒤 그래픽 데스크톱 터미널에서 핫 리로드를 실행하면 바로 반영됩니다.

```bash
fcitx5-remote -r
```

> 참고: 그래픽 세션이 없는 순수 SSH나 헤드리스 샌드박스에서 `fcitx5-remote`를 실행하면 데스크톱 DBus에 연결하지 못해 `Failed to create dbus connection` 오류가 납니다. 반드시 현재 데스크톱 터미널 안에서 실행해야 합니다.

---

## 6. fcitx5-rime 배포 미반영과 데몬 재시작

`fcitx5-rime`(Rime Ice / Clover 등 스키마)을 쓰다 보면 `~/.local/share/fcitx5/rime/default.custom.yaml`을 수정했는데 아무 변화가 없거나, 재시작 후 갑자기 기본 번체 Luna Pinyin으로 되돌아가는 경우가 잦습니다.

점검 순서는 간단합니다.

```bash
# 1. Rime 설정 디렉터리의 YAML 기본 문법 검증 (python3 + PyYAML 환경)
python3 -c 'import os, glob, yaml; [yaml.safe_load(open(f)) for f in glob.glob(os.path.expanduser("~/.local/share/fcitx5/rime/*.yaml"))]; print("YAML OK")'

# 2. 최근 Rime 빌드 로그 확인 (error / invalid 키워드 중심 점검)
ls -lt /tmp/rime.fcitx-rime.* 2>/dev/null | head -n 5

# 3. 핫 리로드 실행; 트레이가 멈추거나 전환 키가 먹통이면 데몬 강제 재시작
fcitx5-remote -r
# 여전히 이상하면 프로세스 재생성 (-d 백그라운드 실행, -r 기존 인스턴스 교체)
fcitx5 -dr
```

자주 빠지는 함정 두 가지도 함께 확인해 둡니다.
- **`*.custom.yaml`은 들여쓰기를 반드시 공백 2칸으로 통일하고 Tab을 섞지 말 것**: 커스텀 YAML 파일 하나라도 파싱 오류가 나면 Rime은 해당 패치를 조용히 건너뛰므로 겉보기에는 "설정이 먹히지 않는 것"처럼 보입니다.
- **스키마 수정 후 반드시 Rime "재배포(Deploy)" 실행**: `fcitx5-remote -r`은 Fcitx5 자체 설정(`ReloadConfig`)만 다시 읽고 Rime의 `.bin` 사전 파일을 재컴파일하지 않습니다. 스키마를 바꿨다면 트레이 아이콘 우클릭 메뉴에서 "배포(Deploy)"를 한 번 누르거나, `qdbus`/`dbus-send`로 `org.fcitx.Fcitx.Rime1.Deploy`를 호출해야 합니다.

---

## 7. 원클릭 최종 검증과 롤백

설정을 마치고 로그아웃 후 다시 로그인했다면, 마무리 점검으로 아래 4가지가 모두 정상인지 확인합니다.

```bash
# 1. fcitx5 프로세스 실행 상태, DBus 응답 (1 또는 2 반환), ibus 충돌 여부 확인
pgrep -a fcitx5
fcitx5-remote
pgrep -a ibus-daemon || echo "no ibus-daemon conflict"

# 2. 세션 환경 변수와 입력기 프레임워크 일치 확인
im-config -m | head -n 2
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS)=' | sort

# 3. 핵심 GTK3 및 Qt5 프런트엔드 모듈 파일 존재 확인
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

변경 후 오히려 기존보다 불안정해졌다면 모든 수정이 사용자 디렉터리 안에 있으므로 아래 순서대로 기본 상태로 되돌릴 수 있습니다.

```bash
# 1. 시스템 기본 입력기 프레임워크로 복귀 (Ubuntu 기본값 ibus)
im-config -n default

# 2. 커스텀 환경 변수 및 사용자 .desktop 오버라이드 제거 (이번에 생성한 경우)
rm -f ~/.config/environment.d/fcitx5.conf \
  ~/.local/share/applications/google-chrome.desktop \
  ~/.local/share/applications/code.desktop

# 3. fcitx5 백업 설정 복원 (수정 전 ~/.config/fcitx5를 백업해 둔 경우)
# rm -rf ~/.config/fcitx5 && cp -a ~/.config/fcitx5.bak ~/.config/fcitx5
```

---

**관련 글**

- [Ubuntu 개발 워크스테이션 구축 · 목차](/ko/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- [Ubuntu 폰트 렌더링, fontconfig 강제 바인딩, fcitx5 커스터마이징 및 단축키 트러블슈팅](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)
- [Vim 9 + vimplus 트러블슈팅 빠른 참조](/ko/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)
- [오픈소스 툴킷: hippo0913/ubuntu-dev-workstation-kit](https://github.com/hippo0913/ubuntu-dev-workstation-kit)
