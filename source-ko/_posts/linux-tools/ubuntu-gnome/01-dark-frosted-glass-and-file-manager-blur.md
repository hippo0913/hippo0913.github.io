---
title: Ubuntu GNOME 다크 반투명 유리 데스크톱 프레임워크와 듀얼 파일 관리자 투명도 통일 트러블슈팅 (22.04 / 24.04)
date: 2026-12-03 18:10:00
updated: 2026-12-03 22:05:00
tags:
  - Linux 환경
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 2
description: "Ubuntu 22.04와 24.04 듀얼 머신 실측 기반: Fluent-round-Dark + Colloid-Dark + 네이티브 XML 주야간 다이내믹 배경화면 + Blur my Shell 반투명 블러 프레임워크를 구축하고, 단일 창 Nautilus와 듀얼 창 Nemo의 투명도 불일치 문제를 심층 진단해 정량적으로 해결합니다."
cover: /img/ubuntu-gnome/01-blur-cover.webp
---

> hippo: 이전에 입문 성격의 [Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드](/ko/2026/04/02/linux-tools/gnome-setup/)를 작성해 Extension Manager, User Themes, 자주 쓰는 `gsettings` 설정을 정리했습니다. 하지만 기본 청회색 데스크톱을 오래 쓰다 보니 어딘가 통일감이 부족하게 느껴졌습니다. 그래서 아예 메인 머신과 보조 개발 머신을 함께 묶어 **다크 반투명 유리(Dark Frosted Glass) + 석양 섬 주야간 한난 톤 전환** 기반의 풀체인 엔지니어링 커스터마이징을 진행했습니다.

이 글은 전체 워크스테이션 구축 시리즈의 **2번째** 글(풀체인 심화 1편)로, 먼저 데스크톱의 시각 기반을 단단히 다집니다. 원클릭 백업 및 롤백 메커니즘을 구축하고, GTK / Shell / 아이콘 / 커서와 플로팅 Dock을 맞춘 뒤, 상주 프로세스 없는 GNOME 네이티브 XML로 주야간 다이내믹 배경화면을 구현합니다. 이어서 크로스 버전 `Blur my Shell`을 정밀 튜닝하고, 마지막으로 가장 거슬리는 문제인 **단일 창 Nautilus와 듀얼 창 Nemo를 나란히 띄웠을 때 반투명 블러 투명도가 확연히 달라지는 현상**을 심층 추적해 정량적으로 해결합니다.

먼저 이 글에서 다루는 두 대의 실제 테스트 환경을 밝힙니다(이후 모든 설정 차이는 이 두 기준선을 토대로 설명합니다).

| 구분 | 메인 머신 (환경 A) | 보조 개발 머신 (환경 B) |
| :--- | :--- | :--- |
| 운영체제 | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS |
| 데스크톱 세션 | GNOME Shell 42.9 (X11 / Mutter) | GNOME Shell 46.0 (X11) |
| 반투명 블러 확장 | Blur my Shell v47 | Blur my Shell v78 |
| 파일 관리자 | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo |
| 메인 터미널 | Terminator 2.1.1 | Terminator 2.1.3 |

전체 데스크톱의 시각적 방향성은 단순합니다. **낮에는 따뜻한 톤의 잔잔한 바다, 밤에는 청보랏빛 황혼의 섬**을 배경으로 삼고, 상단 바·Dock·파일 관리자·터미널 같은 유틸리티 창은 깊은 차콜 그레이 톤의 반투명 유리로 통일하되 브라우저와 본문 영역은 불투명 단색 배경을 유지해 디자인 완성도와 장시간 코딩 시의 가독성을 모두 챙깁니다.

<!-- more -->

---

## 1. 작업 전 안전장치 마련: 원클릭 스냅샷 백업과 `restore.sh`

GNOME 데스크톱을 커스터마이징할 때 가장 곤란한 상황은 GTK CSS나 `dconf`를 수정하다가 설정이 꼬였는데 원래 상태로 되돌릴 수 없는 경우입니다. 엔지니어링 관점에서 반드시 지켜야 할 원칙은 **어떤 설정을 바꾸기 전에 먼저 스냅샷을 디스크에 저장하고, 스냅샷 디렉터리 안에 실행 가능한 `restore.sh`를 함께 두는 것**입니다.

아래 스크립트는 현재 `/org/gnome/` 전체 `dconf` 설정과 `~/.config/gtk-3.0`, `~/.config/gtk-4.0`, `~/.config/terminator/config`를 `~/.local/share/desktop-theme-backup-<timestamp>/`에 그대로 아카이빙하고(`cp -a`를 사용해 24.04의 `gtk-4.0`에서 흔히 쓰이는 테마 심볼릭 링크를 보존), 경로가 하드코딩되지 않은 `restore.sh`를 자동 생성합니다.

```bash
#!/usr/bin/env bash
set -euo pipefail

BDIR="$HOME/.local/share/desktop-theme-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BDIR"

dconf dump /org/gnome/ > "$BDIR/gnome.dconf"
[ -e "$HOME/.config/gtk-3.0" ] && cp -a "$HOME/.config/gtk-3.0" "$BDIR/gtk-3.0"
[ -e "$HOME/.config/gtk-4.0" ] && cp -a "$HOME/.config/gtk-4.0" "$BDIR/gtk-4.0"
[ -f "$HOME/.config/terminator/config" ] && mkdir -p "$BDIR/terminator" && cp -a "$HOME/.config/terminator/config" "$BDIR/terminator/config"

cat > "$BDIR/restore.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
BDIR="$(cd "$(dirname "$0")" && pwd)"

dconf load /org/gnome/ < "$BDIR/gnome.dconf"
for dir in gtk-3.0 gtk-4.0; do
  if [ -e "$BDIR/$dir" ]; then
    rm -rf "$HOME/.config/$dir"
    cp -a "$BDIR/$dir" "$HOME/.config/$dir"
  fi
done
if [ -f "$BDIR/terminator/config" ]; then
  mkdir -p "$HOME/.config/terminator"
  cp -a "$BDIR/terminator/config" "$HOME/.config/terminator/config"
fi
echo "$BDIR 경로에서 GNOME / GTK / Terminator 설정을 복원했습니다. nautilus -q 실행 또는 재로그인을 권장합니다."
EOF

chmod +x "$BDIR/restore.sh"
echo "스냅샷 완료: $BDIR"
```

위 내용을 `backup-desktop.sh`로 저장해 한 번 실행해 두면, 언제든 원래 상태로 되돌릴 수 있는 안전줄을 확보한 셈입니다.

---

## 2. 기본 외관 3종 세트와 플로팅 Dock

앞선 글 [Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드](/ko/2026/04/02/linux-tools/gnome-setup/)에서 Extension Manager를 통해 **User Themes**와 **Dash to Dock**을 활성화하는 방법을 이미 다루었습니다. 여기서는 최종 확정한 다크 외관 3종 세트를 바로 설치합니다(시스템 영역 `/usr/share`를 건드리지 않고 모두 사용자 디렉터리에 설치합니다).

### 2.1 외관 3종 세트 설치

**1. GTK / GNOME Shell 테마: `Fluent-round-Dark`**

`vinceliuice/Fluent-gtk-theme` 프로젝트의 테마로, 둥근 모서리와 은은한 하이라이트 테두리가 다크 반투명 유리의 바탕에 매우 잘 어울립니다.

```bash
git clone --depth=1 https://github.com/vinceliuice/Fluent-gtk-theme.git /tmp/Fluent-gtk-theme
cd /tmp/Fluent-gtk-theme
# 22.04: 둥근 모서리 다크 테마를 ~/.themes/에 설치
./install.sh -c dark --tweaks round
# 24.04: GTK4 / libadwaita까지 함께 적용하려면 -l 옵션 추가
```

**2. 아이콘 테마: `Colloid-Dark` (기본 클래식 스카이블루 폴더)**

`vinceliuice/Colloid-icon-theme` 프로젝트의 아이콘으로, 의도적으로 `-t default` 옵션을 사용해 기본 스카이블루 폴더 색상을 유지했습니다. 깊은 차콜 그레이 반투명 창 위에서 시인성이 뛰어나고, 이어질 터미널 및 Qt5의 스카이블루 포인트 컬러와도 자연스럽게 이어집니다.

```bash
git clone --depth=1 https://github.com/vinceliuice/Colloid-icon-theme.git /tmp/Colloid-icon-theme
cd /tmp/Colloid-icon-theme
./install.sh -t default
```

**3. 커서 테마: `Bibata-Modern-Ice` (32px)**

`ful1e5/Bibata_Cursor` Release에서 `Bibata-Modern-Ice.tar.xz`를 내려받아 `~/.icons/`(또는 `~/.local/share/icons/`)에 압축을 풉니다. 흰 테두리에 아이스 블루 질감이 어우러져 어두운 배경화면과 다크 에디터 위에서 눈에 잘 들어오며, `cursor-size=32`로 설정하면 시각적 균형이 딱 맞습니다.

### 2.2 테마 적용과 Dash to Dock 세밀 조정

3종 세트가 준비되었다면 `gsettings`로 테마, 아이콘, 커서, 플로팅 Dock 구성을 한 번에 적용합니다.

```bash
# 다크 선호 설정 및 3종 테마 세트 활성화
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'
gsettings set org.gnome.desktop.interface gtk-theme 'Fluent-round-Dark'
gsettings set org.gnome.desktop.interface icon-theme 'Colloid-Dark'
gsettings set org.gnome.desktop.interface cursor-theme 'Bibata-Modern-Ice'
gsettings set org.gnome.desktop.interface cursor-size 32

# User Themes 활성화 및 Shell 테마 적용
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'Fluent-round-Dark'

# Dash to Dock 플로팅 쿨그레이 반투명 캡슐 파라미터
DOCK="org.gnome.shell.extensions.dash-to-dock"
gsettings set $DOCK dock-position 'BOTTOM'
gsettings set $DOCK extend-height false
gsettings set $DOCK dash-max-icon-size 36
gsettings set $DOCK running-indicator-style 'DOTS'
gsettings set $DOCK transparency-mode 'FIXED'
gsettings set $DOCK custom-background-color true
gsettings set $DOCK background-color '#141720'
gsettings set $DOCK background-opacity 0.25
```

여기서 짚고 넘어갈 세 가지 디테일이 있습니다.
- `transparency-mode='FIXED'`: 기본 동적 투명도 모드에서는 창을 최대화하는 순간 Dock이 갑자기 불투명한 단색으로 변해 시각적으로 튀어 보입니다. 고정 반투명으로 잠근 뒤 이어서 `Blur my Shell`을 얹으면 훨씬 안정적인 인상을 줍니다.
- `background-color='#141720'` + `background-opacity=0.25`: 완전한 검은색 대신 절제된 차가운 블루그레이 색조를 아주 옅게 섞어 밤바다 톤과 어우러지게 하면서도 뒤쪽 배경화면을 지나치게 가리지 않습니다.
- `extend-height=false` + `dash-max-icon-size=36` + `running-indicator-style='DOTS'`: 하단 중앙 플로팅 캡슐 형태와 미니멀한 원형 실행 표시기로 화면 세로 코딩 영역을 최대한 넓게 확보합니다.

![Fluent-round-Dark와 Colloid-Dark 기본 스카이블루 폴더 실기기 적용 화면](/img/ubuntu-gnome/01-colloid-dark-folders.webp)

---

## 3. 백그라운드 프로세스 0, CPU 점유 0: GNOME 네이티브 XML 주야간 다이내믹 배경화면

주야간 다이내믹 배경화면을 만들 때 별도의 서드파티 데몬을 설치하거나 `cron`으로 주기적으로 배경화면을 교체하는 경우가 많습니다. 하지만 실제로 GNOME의 `gnome-desktop` 계층은 **타임라인 XML 배경화면**을 네이티브로 지원합니다. 데스크톱 컴포지터가 시스템 시계에 맞춰 정적 이미지와 페이드 전환을 직접 스케줄링하므로, **평소 상주 백그라운드 프로세스가 전혀 없고 추가 CPU 점유도 0**입니다.

먼저 `~/Pictures/Wallpapers/Sunset/` 디렉터리에 같은 구도의 한난 톤 배경화면 두 장을 준비합니다.
- `sunset-calm-sea.jpg`: 낮 시간대에 사용할 따뜻한 톤의 잔잔한 바다
- `twilight-island-sea.jpg`: 밤 시간대에 사용할 청보랏빛 황혼의 섬

그다음 같은 디렉터리에 `~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml` 파일을 작성합니다.

```xml
<background>
  <starttime>
    <year>2026</year>
    <month>01</month>
    <day>01</day>
    <hour>06</hour>
    <minute>00</minute>
    <second>00</second>
  </starttime>

  <!-- 06:00 - 17:30: 낮 시간대의 따뜻한 잔잔한 바다 (11.5h = 41400s) -->
  <static>
    <duration>41400.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</file>
  </static>

  <!-- 17:30 - 18:30: 황혼 노을 부드러운 전환 (1h = 3600s) -->
  <transition type="overlay">
    <duration>3600.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</to>
  </transition>

  <!-- 18:30 - 05:30: 밤 시간대의 청보랏빛 황혼 섬 (11h = 39600s) -->
  <static>
    <duration>39600.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</file>
  </static>

  <!-- 05:30 - 06:00: 이른 새벽에서 낮으로 부드럽게 전환 (0.5h = 1800s) -->
  <transition type="overlay">
    <duration>1800.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</to>
  </transition>
</background>
```

{% note warning %}
**주의사항**: GNOME의 XML 배경화면 파서는 **`~`나 `$HOME` 확장을 지원하지 않으므로** `<file>` / `<from>` / `<to>`에 반드시 절대 경로를 기입해야 합니다. 위 템플릿을 복사한 뒤 `/home/<user>/`를 본인의 `$HOME` 경로로 치환해 주세요(예: `sed -i "s|/home/<user>|$HOME|g" ~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml`).
{% endnote %}

### 타임라인과 `<transition type="overlay">` 동작 원리

네 구간의 시간을 모두 더하면 정확히 24시간 순환 구조가 됩니다(`41400.0 + 3600.0 + 39600.0 + 1800.0 = 86400.0`초).
- `<starttime>`을 과거 특정 날짜의 `06:00:00`으로 잡아 두면, GNOME이 현재 시각에서 시작 시각을 뺀 뒤 86400으로 나눈 나머지를 계산해 현재 시간대에 맞는 구간을 자동으로 선택합니다.
- `<transition type="overlay">`는 전환 구간 동안 컴포지터가 경과 시간 비율에 따라 `<from>`과 `<to>` 두 텍스처를 선형 블렌딩하도록 지시합니다. 매일 저녁 17:30부터 18:30까지 코딩하다 보면, 창밖의 바다가 어느새 따뜻한 금빛에서 깊은 황혼의 청보랏빛으로 서서히 바뀌는 모습을 자연스럽게 볼 수 있습니다.

데스크톱에 적용할 때는 반드시 `picture-uri`와 `picture-uri-dark`를 동시에 설정해야 합니다(`prefer-dark` 다크 모드에서는 GNOME이 `picture-uri-dark`만 읽습니다).

```bash
XML_URI="file://$HOME/Pictures/Wallpapers/Sunset/sunset-dynamic.xml"
gsettings set org.gnome.desktop.background picture-uri "$XML_URI"
gsettings set org.gnome.desktop.background picture-uri-dark "$XML_URI"
gsettings set org.gnome.desktop.background picture-options 'zoom'
```

![GNOME 네이티브 XML 주야간 다이내믹 배경화면 비교: 낮의 따뜻한 바다와 밤의 청보랏빛 황혼의 섬](/img/ubuntu-gnome/01-sunset-day-night.webp)

---

## 4. `Blur my Shell` 크로스 버전 정밀 튜닝 (22.04 v47 vs 24.04 v78)

반투명 블러 데스크톱의 핵심은 **Blur my Shell**입니다. 먼저 상단 바(`panel`), Dock(`dash-to-dock`), 오버뷰(`overview`), 앱 폴더(`appfolder`), 잠금 화면(`lockscreen`), 그리고 앱 창(`applications`) 블러를 모두 활성화합니다.

### 왜 브라우저를 제외하고 화이트리스트(`enable-all=false`)를 써야 하는가?

앱 창 블러를 켤 때 습관적으로 '모든 창 블러(`enable-all`)'를 켜면 안 됩니다. 실제 테스트해 보면 모든 창에 블러가 적용되는 순간 Chrome / Firefox, 이미지 뷰어, 동영상 플레이어까지 일괄적으로 투명해집니다. 흰 배경 문서 뒤로 따뜻한 바다가 비치고, 어두운 영상 장면에 바탕화면 아이콘이 겹쳐 보여 눈이 금세 피로해질 뿐 아니라 색상 판단에도 방해가 됩니다.

합리적인 엔지니어링 경계는 **파일 관리자, 터미널, 시스템 유틸리티 창에만 반투명 블러를 적용**하고, 브라우저와 IDE는 선명한 불투명 단색 배경으로 유지하는 것입니다. 듀얼 머신에서 장기간 검증한 정밀 화이트리스트는 다음과 같습니다.

```bash
WHITELIST="['org.gnome.Nautilus', 'Org.gnome.Nautilus', 'Nemo', 'nemo', 'X-terminal-emulator', 'gnome-terminal-server', 'Gnome-terminal', 'Terminator', 'terminator', 'org.gnome.Settings', 'org.gnome.TextEditor', 'org.gnome.Tweaks', 'org.gnome.Calculator', 'org.gnome.Software', 'ExtensionManager', 'com.mattjakeman.ExtensionManager']"

BMS="/org/gnome/shell/extensions/blur-my-shell"
dconf write $BMS/panel/blur true
dconf write $BMS/dash-to-dock/blur true
dconf write $BMS/overview/blur true
dconf write $BMS/appfolder/blur true
dconf write $BMS/lockscreen/blur true

dconf write $BMS/applications/blur true
dconf write $BMS/applications/enable-all false
dconf write $BMS/applications/whitelist "$WHITELIST"
```

### 22.04 (v47) vs 24.04 (v78) 파라미터 대조 및 차이 원인

두 Ubuntu LTS 버전에 대응하는 `Blur my Shell`은 무려 30여 개 버전 차이가 나기 때문에 내부 렌더링 파이프라인과 파라미터 체감이 상당히 다릅니다. 따라서 동일한 수치를 그대로 복사해 쓰면 안 됩니다.

| 파라미터 / 메커니즘 | Ubuntu 22.04 (Blur my Shell v47) | Ubuntu 24.04 (Blur my Shell v78) | 튜닝 이유 |
| :--- | :--- | :--- | :--- |
| `applications/opacity` | `190` (약 74.5%) | `205` (약 80.4%) | v78은 블러 배경 이미지의 밝기를 낮추므로 텍스트 대비를 유지하려면 창 자체의 불투명도를 높여야 함 |
| `brightness` | `1.0` | `pipeline_default`를 `0.6`으로 설정 | v47은 창의 어두운 바탕색 자체로 어둡게 눌리고, v78은 재사용 가능한 렌더링 파이프라인을 도입해 배경을 어둡게 누를수록 반투명 유리의 깊이감이 살아남 |
| `sigma` (블러 반경) | `30` | `30` | 30px 정도가 배경화면의 고주파 디테일을 부드럽게 지우고 은은한 빛과 색감만 남기기에 적절함 |
| `hacks-level` | **`3`** (부분 클리핑 재그리기 비활성화) | 기본값 | GNOME 42 + X11 + NVIDIA 환경에서 앱 블러 활성화 시 세로줄 아티팩트와 잔상을 근본적으로 제거(`gnome-shell#2857`); 슬림 노트북은 필요에 따라 `2` 사용 |
| `dynamic-opacity` | — | `false` (비활성화) | 비활성화하면 창 포커스 전환 시 투명도가 깜빡이며 튀는 현상을 방지할 수 있음 |

각 버전에 맞는 `applications` 핵심 파라미터를 빠르게 기록합니다.

```bash
# --- Ubuntu 22.04 (Blur my Shell v47) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 190
dconf write /org/gnome/shell/extensions/blur-my-shell/brightness 1.0
dconf write /org/gnome/shell/extensions/blur-my-shell/sigma 30
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 3

# --- Ubuntu 24.04 (Blur my Shell v78) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 205
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/dynamic-opacity false
# v78의 sigma=30과 brightness=0.6은 Extension Manager -> Blur my Shell -> Pipelines -> pipeline_default에 위치
```

{% note info %}
**왜 22.04 (GNOME 42 X11 + NVIDIA)에서는 바로 `hacks-level = 3`을 권장하는가?** `Blur my Shell` v47에서 `hacks-level=1/2`는 `PaintSignals`로 3프레임마다 한 번씩 보강 갱신할 뿐, Mutter/Clutter의 부분 클리핑 재그리기(clipped redraws, 업스트림 `gnome-shell#2857`)를 끄지 않습니다. 게다가 새 블러 창을 열 때 기존 창의 보강 갱신 시그널을 초기화해 버리므로, 입력기 후보 창이 가로로 이동하거나 터미널 커서가 깜빡이는 부분 갱신 상황에서 창 뒤에 세로 방향 블러 줄무늬 잔상이 그대로 굳어 남을 수 있습니다. 반면 `hacks-level=3`은 `Clutter.DrawDebugFlag.DISABLE_CLIPPED_REDRAWS`를 직접 설정해 컴포지터 저수준에서 부분 클리핑 재그리기를 완전히 끄므로, **모든 동적 반투명 블러 효과를 그대로 유지한 채** 아티팩트를 근절합니다.

**하드웨어별 선택 가이드**: 외장 GPU가 달린 데스크톱이라면 `hacks-level=3`을 바로 사용하는 것이 추가 부하도 적고 화면이 가장 깔끔합니다. 슬림 노트북이나 배터리 지속 시간이 중요한 환경에서 clipped redraws 절전 효과를 유지하고 싶다면 `hacks-level=2`를 유지하되, 부분 갱신이 잦은 터미널은 `applications` 블러 화이트리스트에서 제외하고(터미널 자체 반투명 또는 어두운 배경 사용), 상단 바는 필요에 따라 정적 블러(`panel/static-blur=true`)를 켜는 방식을 권장합니다.
{% endnote %}

### 22.04 v47 실측 소규모 패치: `blur-actor` 명명 일관성

Ubuntu 22.04 + `Blur my Shell` v47 환경에서 앱 창 블러를 검증하다가 확장 소스 코드 속에 숨어 있던 디테일도 하나 발견했습니다. `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js`에서 `set_window_opacity()` 구현을 확인해 보면, `child.name !== "blur-actor"` 조건으로 블러 배경 레이어를 건너뛰어 창 본체의 투명도만 낮추고 하단 블러 효과 레이어까지 함께 흐려지지 않도록 보호합니다.

현재 설치된 v47 사본에서 블러 레이어를 생성하는 `new Clutter.Actor({ ... })`에 `name: "blur-actor"`가 명시되어 있지 않거나(또는 조건문과 이름이 다르다면), 창 투명도를 낮출 때 블러 레이어 자체도 함께 약해져 반투명 효과가 뿌옇게 무너집니다. 아래처럼 이름을 일치시켜 보완하면 됩니다.

```javascript
// ~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js
// 블러 컨테이너 생성 시 set_window_opacity()의 필터 이름과 엄격히 일치하도록 보장
let blur_actor = new Clutter.Actor({
    name: "blur-actor",
    // ...기존 속성 유지
});

// set_window_opacity() 내부에서 child.name !== "blur-actor"로 블러 레이어의 투명도가 잘못 낮아지지 않도록 보호
```

수정 후 X11 세션에서 `Alt + F2`를 누르고 `r`을 입력한 뒤 Enter를 눌러 GNOME Shell을 핫 리스타트하면 즉시 반영됩니다(추후 Extension Manager에서 확장을 업데이트한 뒤에는 이 부분을 다시 점검해야 합니다).

---

## 5. 심층 트러블슈팅: 단일 창 Nautilus와 듀얼 창 Nemo의 반투명 블러 투명도 불일치

시각 프레임워크를 다 세우고 나자, 전체 커스터마이징 과정에서 가장 흥미로우면서도 가장 직관에 반하는 함정을 바로 만났습니다.

### 5.1 증상

평소 두 가지 파일 관리자를 병행해서 사용합니다. 시스템 기본 단일 창 **Nautilus**는 디렉터리를 빠르게 훑어볼 때 쓰고, 듀얼 창 **Nemo**(`F3` 한 번으로 듀얼 패널 전환)는 디렉터리 간 파일 정리에 씁니다. 그런데 `Blur my Shell` 설정을 마치고 두 창을 석양 바다 배경화면 위에 나란히 띄워 보니 이질감이 극심했습니다.

- **Nemo**는 차분하고 깊이 있는 진한 차콜 그레이 반투명 질감을 보여 주며 텍스트도 선명했습니다.
- **Nautilus**는 22.04에서 처음엔 아예 **반투명 블러가 전혀 적용되지 않았고**, 가까스로 블러가 먹도록 만든 뒤에도 22.04와 24.04 모두에서 옆의 Nemo보다 **눈에 띄게 더 투명하고 하얗게 들뜬 회색빛**을 띠어 배경화면의 따뜻한 반사광이 파일 목록 전체를 그대로 투과해 버렸습니다.

### 5.2 진단 도구 실전: 데이터로 원인 확인하기

CSS를 감으로 추측하기 전에 X11 저수준 도구부터 꺼내 사실 관계를 확인했습니다.

```bash
# 1. Nautilus와 Nemo 창을 각각 클릭해 X11 WM_CLASS 확인 (두 번째 항목인 res_class 주의)
xprop WM_CLASS

# 2. 두 창을 각각 클릭해 X11 색상 깊이 확인 (24-bit 불투명 배경 vs 32-bit ARGB 알파 채널)
xwininfo | grep -E "Window id:|Depth:"
```

두 머신의 실측 결과에서 단서가 바로 드러났습니다.

```text
# Ubuntu 22.04 (GTK3 Nautilus 42 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "Org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24

# Ubuntu 24.04 (GTK4 Nautilus 46 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24
```

"눈으로 보기에 하얗게 들뜨고 회색빛이 돈다"는 느낌을 정량화하기 위해, `libX11`의 `XGetImage`로 같은 석양 배경화면의 동일한 화면 좌표에서 두 가지 샘플링도 수행했습니다. 하나는 Root 창이 최종 합성한 화면 픽셀 `RGB`(실제 눈에 보이는 밝기와 색 편차 정량화)를 읽는 것이고, 다른 하나는 대상 창 자체 Pixmap의 `ARGB` 픽셀(상위 8비트 알파 채널을 추출해 블러 파이프라인에 들어가기 전에 창 본체 자체가 이미 반투명한지 판별)을 직접 읽는 것이었습니다. 그 결과 겹쳐 있던 두 가지 근본 원인이 단번에 밝혀졌습니다.

### 5.3 이중 근본 원인 분석

1. **근본 원인 A (화이트리스트 대소문자 구분)**:
   `Blur my Shell`은 앱 화이트리스트를 매칭할 때 X11 `WM_CLASS`의 두 번째 항목인 `res_class`를 참조하며 **대소문자를 엄격히 구분**합니다. Ubuntu 22.04의 GTK3 기반 Nautilus 42는 `res_class`가 대문자 `O`로 시작하는 **`Org.gnome.Nautilus`**이고, 24.04의 GTK4 기반 Nautilus 46에 와서야 소문자 **`org.gnome.Nautilus`**로 통일되었습니다. 소문자만 적어 두면 22.04의 Nautilus는 애초에 화이트리스트에 걸리지 않습니다.
2. **근본 원인 B (Depth 24 vs Depth 32로 인한 '이중 반투명 중첩')**:
   Nemo는 `Depth: 24` 색 깊이를 사용해 자체 알파 투명 채널이 없습니다. 따라서 100% 불투명 단색 배경으로 렌더링된 뒤 `Blur my Shell`이 일괄적으로 **단일 계층** 반투명과 블러를 적용합니다.
   반면 Nautilus는 `Depth: 32`의 ARGB 창(창 단위 반투명을 네이티브 지원)인데, 하필 `Fluent-round-Dark` 테마가 GTK3와 GTK4 스타일시트 모두에서 `.nautilus-window`에 `rgba(..., 0.5)` 반투명 배경을 깔아 두었습니다. 결국 Nautilus는 **테마 자체 반투명 × 확장 불투명도 감소**라는 이중 감쇠를 겪으면서 최종 유효 불투명도가 절반 가까이 떨어졌고, 배경화면의 밝은 영역이 그대로 비쳐 화면이 하얗게 들뜨게 된 것입니다.

렌더링 파이프라인 비교 다이어그램으로 보면 차이와 해결 전략이 한눈에 들어옵니다.

{% mermaid %}
flowchart LR
    subgraph NEMO["Nemo 정상 경로 (Depth: 24)"]
        N1["Depth 24 불투명 단색 배경"] --> N2["Blur my Shell 단일 반투명 + 블러"] --> N3["차분한 다크 반투명 질감"]
    end

    subgraph BEFORE["수정 전 Nautilus (Depth: 32 ARGB)"]
        B1["Depth 32 ARGB + Fluent 테마 rgba(..., 0.5)"] --> B2["Blur my Shell 2차 반투명 + 블러"] --> B3["이중 반투명 중첩: 배경 직투과 및 백탁 현상"]
    end

    subgraph AFTER["수정 후 Nautilus (CSS 단색 오버라이드)"]
        A1["Depth 32 ARGB + GTK CSS 단색 Alpha 255"] --> A2["Blur my Shell 단일 반투명 + 블러"] --> A3["Nemo와 시각적 투명도 완전 통일"]
    end
{% endmermaid %}

### 5.4 완전 해결 방안

근본적인 해법은 매우 깔끔합니다. **화이트리스트에 대소문자를 모두 등록하고, 동시에 사용자 수준 GTK CSS에서 Nautilus 자체의 반투명 배경색을 불투명한 어두운 단색 배경으로 덮어써**, 투명도 제어를 오직 `Blur my Shell` 단일 계층만 담당하도록 만드는 것입니다.

#### 1단계: 화이트리스트 대소문자 병기

4장에서 기록한 `whitelist`에 `'Org.gnome.Nautilus'`와 `'org.gnome.Nautilus'`가 모두 포함되어 있는지 확인합니다(앞서 제공한 화이트리스트 명령어에 이미 둘 다 포함되어 있으므로 그대로 사용하면 됩니다).

#### 2단계 (Ubuntu 22.04 / GTK3): `~/.config/gtk-3.0/gtk.css` 작성

실측 검증을 마친 아래 오버라이드 규칙을 `~/.config/gtk-3.0/gtk.css`에 추가합니다(마우스 호버 및 파일 선택 하이라이트를 덮어쓰지 않도록 `:not(:hover):not(:active):not(:selected)` 의사 클래스를 유지합니다).

```css
.nautilus-window.background.csd,
.nautilus-window.background.csd.unified {
  background-color: #303030;
}

.nautilus-window.background.csd headerbar.titlebar,
.nautilus-window.background.csd.unified headerbar.titlebar {
  background-color: #202020;
}

.nautilus-window.background.csd headerbar.titlebar:backdrop,
.nautilus-window.background.csd.unified headerbar.titlebar:backdrop {
  background-color: #2c2c2c;
}

.nautilus-window.background.csd placessidebar.sidebar,
.nautilus-window.background.csd.unified placessidebar.sidebar {
  background-color: #303030;
}

.nautilus-window.background.csd notebook > stack,
.nautilus-window.background.csd .nautilus-list-view,
.nautilus-window.background.csd .nautilus-canvas-view,
.nautilus-window.background.csd .nautilus-list-view treeview.view:not(:hover):not(:active):not(:selected),
.nautilus-window.background.csd notebook scrolledwindow > .view:not(:selected):not(:hover):not(:checked) {
  background-color: #2b2b2b;
}
```

#### 3단계 (Ubuntu 24.04 / GTK4): `~/.config/gtk-4.0/gtk.css` 무손실 래핑

Ubuntu 24.04의 Nautilus 46은 GTK4 / libadwaita 기반이며, `Fluent-round-Dark`를 설치하면 `~/.config/gtk-4.0/gtk.css`가 보통 `~/.themes/Fluent-round-Dark/gtk-4.0/gtk.css`를 가리키는 심볼릭 링크로 생성됩니다. **절대 심볼릭 링크에 직접 내용을 덧붙이면 안 됩니다.** 그렇게 하면 테마 원본 파일이 직접 수정되어 추후 테마를 업데이트하거나 전환할 때 문제가 생깁니다.

올바른 방법은 먼저 기존 심볼릭 링크를 백업한 뒤, 일반 파일을 새로 만들어 `@import`로 원본 테마 CSS를 불러오고 파일 끝부분에서 `.nautilus-window` 각 영역만 불투명 단색 배경으로 덮어쓰는 것입니다.

```bash
# 먼저 기존 심볼릭 링크 백업 (심볼릭 링크라면 링크만 이동하고 테마 디렉터리의 원본은 건드리지 않음)
if [ -L "$HOME/.config/gtk-4.0/gtk.css" ]; then
  cp -P "$HOME/.config/gtk-4.0/gtk.css" "$HOME/.config/gtk-4.0/gtk.css.symlink.bak"
  rm "$HOME/.config/gtk-4.0/gtk.css"
fi
```

그다음 `~/.config/gtk-4.0/gtk.css`에 아래 내용을 기록합니다(CSS `@import url()` 역시 `~`를 지원하지 않으므로 `/home/<user>`를 실제 홈 디렉터리 경로로 치환해 주세요).

```css
@import url("file:///home/<user>/.themes/Fluent-round-Dark/gtk-4.0/gtk.css");

/* Nautilus 46의 반투명 배경색을 불투명 단색으로 덮어써 Blur my Shell과의 이중 투명 중첩 제거 */
window.nautilus-window,
window.nautilus-window.background {
  background-color: #303030;
}

window.nautilus-window headerbar {
  background-color: #202020;
}

window.nautilus-window headerbar:backdrop {
  background-color: #2c2c2c;
}

window.nautilus-window .navigation-sidebar,
window.nautilus-window .sidebar-pane {
  background-color: #303030;
}

window.nautilus-window .nautilus-list-view,
window.nautilus-window .nautilus-grid-view,
window.nautilus-window .view:not(:selected):not(:hover):not(:active) {
  background-color: #2b2b2b;
}
```

#### 4단계: Nautilus 완전 종료 후 재시작

Nautilus는 기본적으로 백그라운드에 상주하므로 우측 상단 닫기 버튼만 눌러서는 GTK CSS가 다시 로드되지 않습니다. 반드시 `-q` 옵션으로 백그라운드 인스턴스를 완전히 종료한 뒤 다시 실행해야 합니다.

```bash
nautilus -q
```

### 5.5 정량 검증: X11 `XGetImage` 샘플링 비교

`nautilus -q`로 재시작한 뒤 Nautilus와 Nemo를 다시 동일한 석양 배경화면의 같은 위치에 배치하고, X11 `XGetImage`로 배경 RGB와 창 본체 ARGB 알파 값을 재측정했습니다.

| 테스트 머신 | 측정 항목 | 수정 전 | 수정 후 | 비교 기준 (Nemo) |
| :--- | :--- | :--- | :--- | :--- |
| Ubuntu 22.04 | 동일 좌표 석양 배경화면 위 파일 목록 배경 RGB | `RGB(241, 185, 158)` (과도하게 밝고 붉은 백탁) | **`RGB(90, 77, 71)`** | `RGB(91, 78, 70)` (3채널 오차 ≤ 1) |
| Ubuntu 24.04 | Nautilus 창 본체 ARGB 알파 채널 | `130` / `192` (테마 자체 반투명) | **`255`** (완전 불투명 단색, 블러 단일 계층 렌더링) | Depth 24 단색 + 단일 계층 블러 |

`RGB(241, 185, 158)`에서 `RGB(90, 77, 71)`로 수렴하며 Nemo의 `RGB(91, 78, 70)`과 사실상 일치했습니다. 나란히 놓고 육안으로 보아도 이제 두 파일 관리자가 마치 같은 디자인 시스템에서 태어난 형제처럼 자연스럽게 어우러집니다.

![수정 후 동일한 석양 섬 배경화면 위에서 Nemo(왼쪽)와 Nautilus(오른쪽)의 반투명 블러 투명도가 통일된 실기기 촬영 화면](/img/ubuntu-gnome/01-nautilus-vs-nemo-before-after.webp)

---

## 6. 본편 원클릭 롤백과 다음 편 예고

어느 단계에서든 튜닝 결과를 작업 전 상태로 완전히 되돌리고 싶다면, 1장에서 생성해 둔 백업 복원 스크립트를 실행하면 됩니다.

```bash
# <timestamp>를 실제로 생성된 백업 타임스탬프 디렉터리로 치환
~/.local/share/desktop-theme-backup-<timestamp>/restore.sh
nautilus -q
```

여기까지 마치면 Ubuntu 22.04 / 24.04 듀얼 머신의 다크 반투명 유리 골격, 석양 주야간 다이내믹 배경화면, 그리고 듀얼 파일 관리자 투명도 통일이 모두 안정적으로 자리 잡습니다. 하지만 이제 터미널과 브라우저를 열어 본격적으로 코딩을 시작하려는 순간 다음 난관이 곧바로 튀어나옵니다. **중문 폰트가 흐릿하게 번지고, 영문·중문 고정폭 정렬이 어긋나며, 시스템 기본 설정이 우선순위를 가로채 `fonts.conf`가 적용되지 않고, 심지어 Chrome 주소창에서 `Ctrl+C` 복사가 먹통이 되는 문제**입니다.

다음 편에서는 폰트 렌더링 체계, `fontconfig` 강제 바인딩, `fcitx5` 다크 테마, 그리고 단축키 충돌 문제를 한 번에 해결합니다: [Ubuntu GNOME 폰트, fontconfig 강제 바인딩, fcitx5 입력기 및 단축키 트러블슈팅 실전](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/).

---

## 시리즈 내비게이션

| 번호 | 글 제목 | 설명 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 개발 워크스테이션 구축 · 목차](/ko/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 시리즈 전체 목차, 듀얼 머신 기준선 및 풀체인 아키텍처 다이어그램 |
| `#1` | [Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드](/ko/2026/04/02/linux-tools/gnome-setup/) | 기본 입문: GNOME 확장 설치, 창 동작 습관 및 X11/Wayland 선택 |
| `#2` | **Ubuntu GNOME 다크 반투명 유리 데스크톱 프레임워크와 듀얼 파일 관리자 투명도 통일 트러블슈팅 (22.04 / 24.04)** | **현재 편**: 외관 3종 세트, 네이티브 XML 주야간 배경화면, Blur my Shell 및 Nautilus/Nemo 트러블슈팅 |
| `#3` | [Ubuntu 폰트 렌더링, fontconfig 강제 바인딩, fcitx5 커스터마이징 및 단축키 트러블슈팅](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd, 강제 바인딩 및 입력기 트러블슈팅 |
| `#4` | [툴킷 간 이질감 해소: 터미널 CLI 도구, Qt5, VS Code/Cursor 및 Chrome 다크 통합](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, qt5ct, 에디터 및 Chrome 통합 스크립트 |
| `#5` | [전원 버튼부터 잠금 화면까지 풀체인 완결 루프: GRUB, Plymouth, GDM 무손실 커스터마이징과 원클릭 롤백](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | 부팅 메뉴, 로그인 화면 무손실 마운트, 잠금 화면 일체화 및 전역 롤백 매트릭스 |
| `#6` | [Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/) | 터미널 개발 환경: vimplus + coc.nvim + clangd 및 Markdown 미리보기 |
| `#7` | [Neovim 전환 없이 비침습적으로 클래식 Vim 9 + vimplus를 모던 다크 반투명 유리 에디터로 개조하기](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 투명 배경, 둥근 단색 팝업, 캡슐형 상태 표시줄 및 대용량 파일 프리징 방지 |
| `#8` | [Ubuntu 핵심 개발 소프트웨어 풀체인 커스터마이징 및 생산성 정렬: VS Code / Cursor / tmux / Git Delta / fzf / Typora 올인원 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 세부 다듬기, 무플러그인 tmux 캡슐형 상태 바, delta/fzf/fd/zoxide 생산성 체인 및 Typora/Guake/gedit 마무리 통일 |
