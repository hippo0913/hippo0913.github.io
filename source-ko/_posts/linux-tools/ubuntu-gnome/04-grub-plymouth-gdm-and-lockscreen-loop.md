---
title: "전원 버튼부터 잠금 화면까지 풀체인 완결 루프: GRUB, Plymouth, GDM 무손실 커스터마이징과 원클릭 롤백"
date: 2026-12-03 18:40:00
updated: 2026-12-03 22:05:00
tags:
  - Linux 환경
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 5
description: "부팅부터 잠금 화면까지의 마지막 퍼즐을 완성합니다. GRUB Tela 석양 테마와 progressive JPEG 렌더링 트러블슈팅, Plymouth bgrt 다크 부팅, GDM update-alternatives 무손실 개조, Bash trap RETURN 스크립트 트러블슈팅, 잠금 화면 연결 및 전역 원클릭 롤백 매트릭스를 다룹니다."
cover: /img/ubuntu-gnome/04-boot-loop-cover.webp
---

앞선 세 편에서 로그인 이후 데스크톱 경험의 99%를 다듬었습니다. 데스크톱 반투명 유리, 듀얼 파일 관리자 일관성, 영문·중문 혼합 폰트와 입력기, 터미널/Qt5/에디터/Chrome까지 모두 하나의 다크 반투명 시각 기반 위로 통일했습니다. 하지만 PC를 재부팅하거나 `Super+L`을 눌러 화면을 잠그는 순간 이질감이 곧바로 밀려옵니다. 새까만 문자 화면의 GRUB 메뉴, 뜬금없이 튀어나오는 기본 부팅 애니메이션, 변함없는 Ubuntu 보라색 GDM 로그인 창, 그리고 블러 연결 없이 딱딱하게 뜨는 잠금 화면이 흐름을 깨뜨립니다.

사용자 공간 커스터마이징은 잘못 건드려도 테마를 되돌리거나 `~/.config`만 복원하면 그만이지만, 부트 로더와 디스플레이 매니저 계층은 이야기가 다릅니다. 설정이 하나만 어긋나도 검은 화면에 멈추거나 그래픽 로그인 화면에 진입하지 못할 수 있습니다. 따라서 시리즈 1부의 마지막 장인 이 글에서는 시스템 수준 개조의 최우선 철칙을 먼저 세웁니다. **패키지 관리자가 관리하는 시스템 원본 파일은 절대 덮어쓰지 않으며, 모든 변경은 공식 확장 경로 또는 독립 경로로만 적용하고 전부 `--restore` 원클릭 출고 상태 롤백으로 감쌉니다.**

<!-- more -->

---

## 풀체인 부팅 및 롤백 아키텍처

전원 버튼을 누르는 순간부터 일상적인 잠금·해제까지, Linux 데스크톱은 **GRUB 부팅 메뉴 → Plymouth 커널 부팅 화면 → GDM 시스템 로그인 화면 → GNOME 사용자 데스크톱 → 사용자 공간 잠금 화면**의 다섯 단계를 차례로 거칩니다.

시각적 톤을 동일한 청보랏빛 석양 섬 다크 분위기로 끝까지 이어 가면서 시스템 리스크는 최소화하기 위해, 풀체인 전체에 "정방향 계층 적층 + 독립 진입점 상시 롤백" 아키텍처를 적용합니다.

{% mermaid %}
flowchart LR
    G["GRUB (Tela Sunset)"] --> P["Plymouth (bgrt 다크 부팅)"]
    P --> GDM["GDM (update-alternatives 독립 gresource)"]
    GDM --> D["GNOME Desktop (Fluent + Blur)"]
    D --> L["Lockscreen (unlockDialogBackground)"]
    L --> D

    RB1["롤백 진입점: apply-boot-theme.sh --restore"] -.-> G
    RB1 -.-> P
    RB2["롤백 진입점: apply-gdm-theme.sh --restore"] -.-> GDM
    RB3["롤백 진입점: restore.sh 및 dconf reset"] -.-> D
    RB3 -.-> L
{% endmermaid %}

각 계층의 경계는 명확합니다.
- **부팅 계층 (GRUB + Plymouth)**: `apply-boot-theme.sh`가 일괄 관리합니다. 변경 전 원본 백업을 보존하며, 기존 애니메이션을 유지하는 `--keep-plymouth` 옵션과 완전 복원용 `--restore` 옵션을 제공합니다.
- **시스템 로그인 계층 (GDM)**: 독립 `.gresource` 파일을 컴파일해 `/usr/local/share/gnome-shell/`에 두고 Ubuntu 네이티브 `update-alternatives` 메커니즘으로 마운트합니다. 시스템 패키지 원본 파일은 단 한 바이트도 건드리지 않습니다.
- **사용자 세션 계층 (데스크톱 + 잠금 화면)**: 전부 `$HOME`과 사용자 `dconf` 안에서만 동작하므로, 1편에서 만들어 둔 `restore.sh`와 `dconf` 백업으로 즉시 복원할 수 있습니다.

이제 단계별 실전 절차와 실제 검증 과정에서 만난 함정들을 하나씩 살펴보겠습니다.

---

## 1단계: GRUB 부팅 메뉴 커스터마이징과 Progressive JPEG 렌더링 함정

### 1. 테마 선정과 디렉터리 격리

GRUB 테마는 앞선 글의 `Fluent`, `Colloid`와 같은 제작자가 만든 `vinceliuice/grub2-themes`의 **Tela (1080p)**를 사용합니다. 정갈한 중앙 정렬 목록과 플랫한 OS 아이콘이 과하지 않고 깔끔합니다. 시스템 기본 디렉터리와 섞이지 않도록 독립 경로인 `/boot/grub/themes/tela-sunset/`에 배포하고, 배경 이미지를 데스크톱과 같은 석양 섬 야경 이미지 `twilight-island-sea.jpg`로 교체합니다.

```bash
git clone --depth=1 https://github.com/vinceliuice/grub2-themes.git /tmp/grub2-themes
sudo mkdir -p /boot/grub/themes/tela-sunset
sudo cp -r /tmp/grub2-themes/common/* /boot/grub/themes/tela-sunset/
sudo cp -r /tmp/grub2-themes/config/theme-1080p.txt /boot/grub/themes/tela-sunset/theme.txt
sudo cp -r /tmp/grub2-themes/assets/assets-color/icons-1080p /boot/grub/themes/tela-sunset/icons
sudo cp -r /tmp/grub2-themes/assets/assets-select/select-1080p/* /boot/grub/themes/tela-sunset/
```

### 2. 반드시 만나게 되는 함정: 원본 이미지를 GRUB에 그대로 넣으면 왜 검은 화면이 뜰까?

`~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg`를 `/boot/grub/themes/tela-sunset/background.jpg`로 그대로 복사하는 것이 가장 간편해 보이지만, 실측해 보면 바로 문제가 터집니다.

1. **원본 파일 용량이 11 MB에 달함**: GRUB은 커널이 아직 하드웨어 가속을 넘겨받기 전의 부팅 단계에서 실행됩니다. 순수 CPU 단일 스레드 소프트웨어 디코딩으로 11 MB 고해상도 이미지를 처리하면 메뉴가 뜨는 속도가 느려질 뿐 아니라 프레임버퍼 메모리 부담도 커집니다.
2. **더 치명적인 근본 원인 — Progressive JPEG (점진적 인코딩)**: 많은 고해상도 사진 배경화면은 웹 로딩 체감을 위해 점진적 JPEG(`SOF2` 프레임 헤더, 다중 스캔 렌더링)로 저장되어 있습니다. 반면 GRUB 내장 경량 디코더(`jpeg` 모듈)는 표준 베이스라인 인코딩인 **Baseline JPEG (`SOF0`)**만 안정적으로 지원합니다. progressive JPEG를 만나면 디코딩에 실패해 메뉴 글자만 새까만 화면 위에 둥둥 뜨거나 테마 배경 전체가 사라져 버립니다.

`file` 명령으로 인코딩 형식을 바로 확인할 수 있습니다.

```bash
file ~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg
# 출력에 "progressive"가 포함되어 있으면 GRUB에 그대로 넣을 경우 높은 확률로 검은 화면 발생
```

### 3. Python Pillow 전처리: 크롭 + 밝기 낮추기 + Baseline 강제 출력

가장 확실한 해법은 Python Pillow(`PIL`)로 배경화면에 3단계 표준화 전처리를 거치는 것입니다.
- **`1920x1080` 비율 유지 중앙 크롭**: `GRUB_GFXMODE=1920x1080`과 픽셀 단위로 정확히 일치시켜 부팅 단계의 저품질 스케일링을 없앱니다.
- **밝기를 `0.78`배로 살짝 낮추기**: `ImageEnhance.Brightness(...).enhance(0.78)`로 하이라이트를 눌러 주면 황혼 섬의 한난 색감은 살리면서도 GRUB 흰색 부팅 항목 글자가 눈부시지 않고 선명하게 읽힙니다.
- **`progressive=False`로 Baseline JPEG 강제 출력**: 실측 결과 원본 **11 MB**가 약 **246 KB**로 줄어들며, 콜드 부팅 시 배경이 지연 없이 즉시 표시됩니다.

```python
#!/usr/bin/env python3
"""고해상도 배경화면을 GRUB에서 안전하게 읽을 수 있는 1080p Baseline JPEG로 전처리합니다."""
import sys
from pathlib import Path
from PIL import Image, ImageEnhance, ImageOps

def prepare_grub_background(src: str, dst: str, size=(1920, 1080), brightness=0.78):
    with Image.open(src) as img:
        img = img.convert("RGB")
        resample = getattr(Image, "Resampling", Image).LANCZOS
        fitted = ImageOps.fit(img, size, method=resample, centering=(0.5, 0.5))
        darkened = ImageEnhance.Brightness(fitted).enhance(brightness)
        Path(dst).parent.mkdir(parents=True, exist_ok=True)
        darkened.save(
            dst,
            format="JPEG",
            quality=88,
            optimize=True,
            progressive=False,      # 핵심: Baseline JPEG 강제로 GRUB 디코딩 검은 화면 방지
            subsampling="4:2:0",
        )

if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("사용법: prepare_grub_bg.py <원본 배경화면> <출력 경로>")
    prepare_grub_background(sys.argv[1], sys.argv[2])
```

변환이 끝나면 인코딩 방식과 파일 크기를 바로 검증합니다.

```bash
file /boot/grub/themes/tela-sunset/background.jpg
ls -lh /boot/grub/themes/tela-sunset/background.jpg
```

출력에 `baseline`이 표시되고 크기가 **246 KB** 안팎이면 정상 통과입니다.

### 4. `/etc/default/grub` 실측 설정

이제 `/etc/default/grub`에서 아래 4개 핵심 파라미터를 확인합니다. 단일 OS 환경에서 Ubuntu가 메뉴를 기본 숨김 처리하는 동작을 끄고, 1080p 그래픽 프레임버퍼 해상도를 고정합니다.

```ini
GRUB_TIMEOUT_STYLE=menu
GRUB_TIMEOUT=3
GRUB_GFXMODE=1920x1080
GRUB_THEME="/boot/grub/themes/tela-sunset/theme.txt"
```

저장 후 반드시 `sudo update-grub`을 실행해 `/boot/grub/grub.cfg`를 재생성해야 적용됩니다.

![GRUB Tela 1080p 석양 섬 테마 적용 화면 (실제 /boot/grub/themes/tela-sunset/ 에셋 및 레이아웃 기반 재현)](/img/ubuntu-gnome/04-grub-tela-sunset.webp)

---

## 2단계: Plymouth 미니멀 다크 부팅 애니메이션 & `apply-boot-theme.sh`

GRUB 카운트다운이 끝나고 커널 초기화로 넘어가면 화면을 넘겨받는 서비스가 **Plymouth**(Linux 부팅 단계의 그래픽 버퍼 애니메이션 서비스)입니다.

화려하지만 프레임 드롭이 잦은 서드파티 부팅 애니메이션을 붙이는 것보다, 실측해 보면 가장 질리지 않고 비침습적인 선택은 시스템 기본 내장 **`bgrt`** 테마입니다. 메인보드 UEFI ACPI BGRT(Boot Graphics Resource Table)의 제조사 로고를 그대로 띄우고 아래쪽에 미니멀한 다크 로딩 스피너만 보여 주므로, 순수 검은 배경이 앞뒤의 다크 GRUB 및 다크 GDM과 자연스럽게 이어집니다.

수동으로 전환할 때 필요한 명령은 단 두 줄입니다.

```bash
sudo update-alternatives --set default.plymouth /usr/share/plymouth/themes/bgrt/bgrt.plymouth
sudo update-initramfs -u
```

GRUB 배경화면 전처리, `/etc/default/grub` 멱등 갱신, Plymouth 전환, 그리고 백업·롤백까지 완전히 엔지니어링화하기 위해 이 과정을 `apply-boot-theme.sh` 스크립트 하나로 묶었습니다.
- **최초 실행 시 자동 스냅샷**: 원본 `/etc/default/grub`과 기존 `default.plymouth` 대상 경로를 `/var/backups/ubuntu-gnome-boot-theme/`에 저장하며, 스크립트를 여러 번 실행해도 최초 백업을 덮어쓰지 않습니다.
- **`--keep-plymouth` 옵션**: 기존 부팅 애니메이션을 유지하고 싶거나 UEFI BGRT 로고가 없는 환경이라면 이 옵션으로 GRUB만 적용하고 initramfs는 건드리지 않을 수 있습니다.
- **`--restore` 원클릭 롤백**: `/etc/default/grub`을 복원하고 커스텀 테마 디렉터리를 정리한 뒤 원래 Plymouth 대안을 되돌리며, `update-grub`과 `update-initramfs -u`까지 자동으로 다시 실행합니다.

<details>
<summary>전체 apply-boot-theme.sh 펼쳐 보기 (--keep-plymouth 및 --restore 포함)</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/var/backups/ubuntu-gnome-boot-theme"
GRUB_DEFAULT="/etc/default/grub"
THEME_DIR="/boot/grub/themes/tela-sunset"
BGRT_PLYMOUTH="/usr/share/plymouth/themes/bgrt/bgrt.plymouth"

KEEP_PLYMOUTH=false
RESTORE_MODE=false
WALLPAPER=""
THEME_SRC=""

usage() {
  cat <<'EOF'
사용법:
  sudo ./apply-boot-theme.sh --wallpaper <배경화면 경로> --theme-src <tela 테마 디렉터리> [--keep-plymouth]
  sudo ./apply-boot-theme.sh --restore

옵션:
  --wallpaper <path>   원본 노을 배경화면 경로 (자동으로 어둡게 조정 후 1080p baseline JPEG 변환)
  --theme-src <dir>    준비된 Tela 1080p 테마 디렉터리 (theme.txt, icons/ 등 포함)
  --keep-plymouth      GRUB만 설정하고 현재 Plymouth 부팅 애니메이션은 변경하지 않음
  --restore            GRUB와 Plymouth를 수정 전 상태로 원클릭 롤백
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "오류: 이 스크립트는 sudo로 실행해 주세요." >&2
    exit 1
  fi
}

upsert_grub_kv() {
  local key="$1"
  local value="$2"
  if grep -qE "^#?${key}=" "${GRUB_DEFAULT}"; then
    sed -i -E "s|^#?${key}=.*|${key}=${value}|" "${GRUB_DEFAULT}"
  else
    printf '\n%s=%s\n' "${key}" "${value}" >> "${GRUB_DEFAULT}"
  fi
}

backup_state_once() {
  mkdir -p "${BACKUP_DIR}"
  if [[ ! -f "${BACKUP_DIR}/grub.orig" ]]; then
    cp -a "${GRUB_DEFAULT}" "${BACKUP_DIR}/grub.orig"
  fi
  if [[ ! -f "${BACKUP_DIR}/plymouth.orig" ]]; then
    if [[ -e /etc/alternatives/default.plymouth ]]; then
      readlink -f /etc/alternatives/default.plymouth > "${BACKUP_DIR}/plymouth.orig"
    else
      : > "${BACKUP_DIR}/plymouth.orig"
    fi
  fi
}

prepare_baseline_jpeg() {
  local src="$1"
  local dst="$2"
  python3 - "$src" "$dst" <<'PY'
import sys
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as img:
    img = img.convert("RGB")
    resample = getattr(Image, "Resampling", Image).LANCZOS
    fitted = ImageOps.fit(img, (1920, 1080), method=resample, centering=(0.5, 0.5))
    darkened = ImageEnhance.Brightness(fitted).enhance(0.78)
    darkened.save(
        dst,
        format="JPEG",
        quality=88,
        optimize=True,
        progressive=False,
        subsampling="4:2:0",
    )
PY
}

do_restore() {
  if [[ ! -f "${BACKUP_DIR}/grub.orig" ]]; then
    echo "백업 파일 ${BACKUP_DIR}/grub.orig을(를) 찾을 수 없어 GRUB 복원을 건너뜁니다." >&2
  else
    cp -a "${BACKUP_DIR}/grub.orig" "${GRUB_DEFAULT}"
    rm -rf "${THEME_DIR}"
    update-grub
    echo "[OK] GRUB가 백업 상태로 복원되었습니다."
  fi

  if [[ -f "${BACKUP_DIR}/plymouth.orig" ]]; then
    local orig_plymouth
    orig_plymouth="$(cat "${BACKUP_DIR}/plymouth.orig")"
    if [[ -n "${orig_plymouth}" && -f "${orig_plymouth}" ]]; then
      update-alternatives --set default.plymouth "${orig_plymouth}"
    else
      update-alternatives --auto default.plymouth || true
    fi
    update-initramfs -u
    echo "[OK] Plymouth와 initramfs가 복원되었습니다."
  fi
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "오류: --wallpaper 옵션으로 유효한 배경화면 파일을 지정해 주세요." >&2
    exit 1
  fi
  if [[ -z "${THEME_SRC}" || ! -f "${THEME_SRC}/theme.txt" ]]; then
    echo "오류: --theme-src 옵션으로 theme.txt가 포함된 Tela 테마 디렉터리를 지정해 주세요." >&2
    exit 1
  fi

  backup_state_once

  rm -rf "${THEME_DIR}"
  mkdir -p "${THEME_DIR}"
  cp -r "${THEME_SRC}/." "${THEME_DIR}/"

  prepare_baseline_jpeg "${WALLPAPER}" "${THEME_DIR}/background.jpg"
  chmod 0644 "${THEME_DIR}/background.jpg"

  upsert_grub_kv "GRUB_TIMEOUT_STYLE" "menu"
  upsert_grub_kv "GRUB_TIMEOUT" "3"
  upsert_grub_kv "GRUB_GFXMODE" "1920x1080"
  upsert_grub_kv "GRUB_THEME" "\"${THEME_DIR}/theme.txt\""

  update-grub
  echo "[OK] GRUB Tela Sunset 테마가 적용되었습니다:"
  file "${THEME_DIR}/background.jpg"

  if [[ "${KEEP_PLYMOUTH}" == "false" ]]; then
    if [[ -f "${BGRT_PLYMOUTH}" ]]; then
      update-alternatives --set default.plymouth "${BGRT_PLYMOUTH}"
      update-initramfs -u
      echo "[OK] Plymouth를 미니멀 다크 bgrt로 전환하고 initramfs를 업데이트했습니다."
    else
      echo "안내: ${BGRT_PLYMOUTH}을(를) 찾지 못해 현재 Plymouth 테마를 유지합니다."
    fi
  else
    echo "[SKIP] --keep-plymouth가 지정되어 기존 부팅 애니메이션을 유지합니다."
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --wallpaper)
      WALLPAPER="${2:-}"
      shift 2
      ;;
    --theme-src)
      THEME_SRC="${2:-}"
      shift 2
      ;;
    --keep-plymouth)
      KEEP_PLYMOUTH=true
      shift
      ;;
    --restore)
      RESTORE_MODE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "알 수 없는 옵션: $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_root
if [[ "${RESTORE_MODE}" == "true" ]]; then
  do_restore
else
  do_apply
fi
```

</details>

---

## 3단계: GDM 로그인 화면 무손실 개조 (`update-alternatives` + 권한 격리)

### 1. 핵심 철칙: 왜 시스템 패키지 안의 `.gresource`를 절대 덮어쓰면 안 될까?

인터넷의 오래된 Ubuntu 로그인 화면 커스터마이징 글들을 보면 시작부터 아래와 같은 명령을 안내하는 경우가 많습니다.

```bash
# ❌ 잘못된 예시: 절대 이렇게 하지 마세요!
sudo cp custom.gresource /usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource
```

이처럼 원본을 덮어쓰는 방식에는 치명적인 문제가 두 가지 있습니다.
1. **업데이트 한 번으로 초기화**: `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource`는 `yaru-theme-gnome-shell` 시스템 패키지가 관리하므로, 다음번 `apt upgrade`가 실행되면 조용히 기본 보라색 테마로 되돌아갑니다.
2. **오류 발생 시 로그인 화면 진입 불가**: 컴파일해 넣은 CSS에 문법 오류가 있거나 리소스 목록에서 아이콘 하나라도 빠지면 GDM 프로세스가 뜨지 못해 TTY로 전환해 deb 패키지를 재설치해야 합니다.

사실 Ubuntu는 이미 GDM을 위한 표준 **`update-alternatives`** 전환 경로(대상 링크 `/usr/share/gnome-shell/gdm-theme.gresource`)를 마련해 두고 있습니다. 커스텀 테마를 완전히 독립된 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`로 컴파일한 뒤 시스템 기본 항목보다 높은 우선순위를 부여하면 됩니다. 롤백하고 싶을 때도 `update-alternatives --remove` 한 줄이면 잔여물 없이 순정 Yaru로 돌아가며, 패키지 업데이트에도 덮어쓰이지 않습니다.

### 2. 무손실 개조 3단계

#### 1단계: 원본 Yaru 리소스 언팩, 스타일 주입 및 독립 컴파일

GDM 스타일은 바이너리 형식의 GResource(GLib 바이너리 리소스 아카이브)로 묶여 있습니다. 시스템 기본 `gresource` 도구로 원본 `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource`를 임시 디렉터리에 모두 풀고, 전처리한 석양 섬 이미지 `gdm-sunset-bg.jpg`를 추가한 다음, 스타일시트 끝에 `#lockDialogGroup`과 `.login-dialog` 다크 반투명 규칙을 덧붙입니다.

```css
/* 언패킹된 GDM 테마 스타일시트 끝에 추가 */
#lockDialogGroup {
  background: #141720 url(resource:///org/gnome/shell/theme/gdm-sunset-bg.jpg);
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center;
}

.login-dialog {
  background-color: rgba(20, 23, 32, 0.42);
}

.login-dialog .login-dialog-user-list-view,
.login-dialog .login-dialog-prompt-layout {
  background-color: rgba(24, 28, 38, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 20px 24px;
}

.login-dialog StEntry {
  background-color: rgba(16, 19, 27, 0.85);
  border: 1px solid rgba(153, 193, 241, 0.35);
  border-radius: 10px;
}
```

이어서 기존 파일 전체와 `gdm-sunset-bg.jpg`를 포함하는 `.gresource.xml` 매니페스트를 자동 생성하고, `glib-compile-resources`(`libglib2.0-dev-bin` 패키지 포함)로 독립 파일 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`를 컴파일합니다.

#### 2단계: `update-alternatives` 마운트 및 검증

컴파일한 결과물을 `gdm-theme.gresource`의 최우선 후보로 등록합니다(우선순위 **`50`**으로 설정해 Yaru의 **`15`** 및 기본 GNOME Shell 테마의 **`10`**보다 높게 지정).

```bash
sudo update-alternatives --install \
  /usr/share/gnome-shell/gdm-theme.gresource \
  gdm-theme.gresource \
  /usr/local/share/gnome-shell/gdm-sunset-theme.gresource 50
```

곧바로 `--display`로 연결 상태를 확인합니다.

```bash
update-alternatives --display gdm-theme.gresource
```

자동 모드가 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`를 가리키면서 원본 `15`와 `10`도 온전히 남아 있으면 정상입니다.

```text
gdm-theme.gresource - 자동 모드
  최적 링크 버전은 /usr/local/share/gnome-shell/gdm-sunset-theme.gresource입니다.
 링크는 현재 /usr/local/share/gnome-shell/gdm-sunset-theme.gresource을(를) 가리킵니다
  링크 gdm-theme.gresource은(는) /usr/share/gnome-shell/gdm-theme.gresource을(를) 가리킵니다
/usr/local/share/gnome-shell/gdm-sunset-theme.gresource - 우선순위 50
/usr/share/gnome-shell/gnome-shell-theme.gresource - 우선순위 10
/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource - 우선순위 15
```

#### 3단계: 권한 격리 해결 + GDM 독립 dconf 데이터베이스

`.gresource`를 적용하고 나면 로그인 화면에서 커서가 기본 검은 화살표로 돌아가고 폰트도 `Inter`가 적용되지 않는 현상을 자주 겪게 됩니다. 원인은 **Linux 권한 격리**입니다. GDM은 제한된 시스템 계정 `gdm`으로 실행되는데, Ubuntu는 일반 사용자 홈 디렉터리 `/home/<user>` 권한을 기본 `750`으로 잠가 두므로 `gdm` 프로세스가 `~/.local/share/icons`와 `~/.local/share/fonts`를 읽을 수 없습니다.

해결 방법은 깔끔합니다. GDM에 필요한 최소한의 폰트와 커서만 시스템 공용 읽기 전용 디렉터리로 복사하면 됩니다.
1. **커서 테마**: `Bibata-Modern-Ice`를 `/usr/share/icons/Bibata-Modern-Ice`로 복사합니다.
2. **영문·중문 폰트**: `Inter`(가변 폰트 2종: `Inter[opsz,wght].ttf`, `Inter-Italic[opsz,wght].ttf`)와 `HarmonyOS Sans SC`(`Light` / `Regular` / `Medium` / `Bold` 4종 굵기)를 `/usr/local/share/fonts/gdm-ui/`로 복사하고, 권한을 `0644`/`0755`로 맞춘 뒤 `sudo fc-cache -fv`로 시스템 폰트 캐시를 갱신합니다.
3. **GDM 전용 dconf 오버라이드 파일 작성**: `/etc/dconf/db/gdm.d/01-custom-theme`에 실측 검증된 6줄을 기록합니다.

```ini
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
```

`/etc/dconf/profile/gdm`에 `system-db:gdm`이 들어 있는지 확인한 뒤 `sudo dconf update`를 실행해 `/etc/dconf/db/gdm` 바이너리 DB로 컴파일하면 바로 적용됩니다.

### 3. 스크립트 엔지니어링 포스트모텀: Bash `set -u`와 `local` + `trap RETURN`의 충돌

위 GDM 빌드 절차를 자동화 스크립트로 작성하면서 아주 미묘한 Bash 함정을 하나 밟았습니다. 실무에서 자주 만나기 쉬운 문제라 따로 짚고 넘어가겠습니다.

**발생 현상**: 엔지니어링 관례에 따라 스크립트 상단에 엄격 모드 `set -euo pipefail`을 켜 두고, `.gresource`를 컴파일하는 함수 안에 그럴듯해 보이는 임시 디렉터리 자동 정리 코드를 넣었습니다.

```bash
# ❌ 시행착오 패턴: 함수 종료 후 "workdir: 바인딩되지 않은 변수" 오류가 발생하기 쉬움
build_gresource() {
  local workdir
  workdir="$(mktemp -d)"
  trap 'rm -rf "$workdir"' RETURN
  # ... 언패킹, 스타일 주입, 컴파일 ...
}

build_gresource && install_alternative && update_gdm_dconf
```

막상 실행해 보니 `build_gresource` 자체는 `.gresource`를 정상 컴파일했는데도, 이어지는 다음 함수가 반환되는 시점에 스크립트 전체가 갑작스럽게 오류를 내며 종료되었습니다.

```text
./apply-gdm-theme.sh: line 42: workdir: 바인딩되지 않은 변수
```

영문 로케일에서는 `workdir: unbound variable`로 출력되며, 뒤따르는 `&& install_alternative && update_gdm_dconf` 체인 전체를 중간에 끊어 버립니다.

**근본 원인**:
1. Bash의 `trap`은 렉시컬 클로저가 아니라 **트리거 시점의 동적 스코프에서 평가**됩니다.
2. `trap '...' RETURN`은 Shell 프로세스 전체에 전역 슬롯이 하나뿐이며, **함수가 처음 반환된 뒤 자동으로 해제되지 않습니다**. 이후 다른 함수를 호출하거나 하위 함수에서 반환될 때 앞서 등록된 `RETURN` trap이 다시 실행됩니다.
3. 이때 원래의 `local workdir`는 이미 스코프를 벗어나 소멸한 상태이므로, `set -u`(`nounset`)가 켜져 있으면 Bash가 `"$workdir"`를 다시 확장하는 순간 미바인딩 변수 오류로 스크립트를 강제 종료합니다.

**완전한 해법**:
- **권장 방식 (명확하고 부작용 없음)**: `RETURN` trap을 함수 내부 `local` 변수에 묶지 말고, **함수 내에서 명시적으로 정리**하면서 스크립트 전역 변수 `WORK_DIR=""`와 프로세스 수준 `trap cleanup EXIT`로 최종 안전망을 둡니다.
- **대안 (꼭 지역 `RETURN` trap을 써야 하는 경우)**: 정리 구문에 방어적 확장 `${workdir:-}`를 사용하고, 첫 실행 직후 `trap - RETURN`으로 스스로를 해제해야 합니다.

```bash
# ✅ 권장 패턴: 스크립트 레벨 전역 변수 + EXIT 폴백으로 RETURN trap 스코프 함정 회피
WORK_DIR=""
cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

build_gresource() {
  WORK_DIR="$(mktemp -d)"
  # ... 언패킹, 스타일 주입, 컴파일 ...
  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}
```

### 4. 전체 GDM 무손실 배포 및 `--restore` 롤백 스크립트

위 안전 원칙을 모두 반영해 바로 재사용할 수 있도록 정리한 `apply-gdm-theme.sh` 전체 스크립트입니다.

<details>
<summary>전체 GDM 무손실 배포 및 --restore 롤백 스크립트 펼쳐 보기</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

YARU_GRESOURCE="/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource"
CUSTOM_GRESOURCE="/usr/local/share/gnome-shell/gdm-sunset-theme.gresource"
ALT_LINK="/usr/share/gnome-shell/gdm-theme.gresource"
ALT_NAME="gdm-theme.gresource"
ALT_PRIORITY="50"

GDM_DCONF_PROFILE="/etc/dconf/profile/gdm"
GDM_DCONF_FILE="/etc/dconf/db/gdm.d/01-custom-theme"
GDM_FONT_DIR="/usr/local/share/fonts/gdm-ui"
SYS_ICON_DIR="/usr/share/icons/Bibata-Modern-Ice"

WALLPAPER=""
USER_HOME=""
RESTORE_MODE=false
WORK_DIR=""

cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

usage() {
  cat <<'EOF'
사용법:
  sudo ./apply-gdm-theme.sh --wallpaper <배경화면 경로> [--user-home <사용자 홈 디렉터리>]
  sudo ./apply-gdm-theme.sh --restore

설명:
  - 시스템 패키지에 기본 포함된 어떤 .gresource 파일도 수정하지 않습니다.
  - 빌드 결과물을 /usr/local/share/gnome-shell/gdm-sunset-theme.gresource에 기록하고 update-alternatives로 마운트합니다.
  - Bibata-Modern-Ice 커서와 Inter / HarmonyOS Sans SC 폰트를 시스템 읽기 전용 디렉터리로 자동 복사해 gdm 권한 격리 문제를 해결합니다.
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "오류: 이 스크립트는 sudo로 실행해 주세요." >&2
    exit 1
  fi
}

check_deps() {
  local cmd
  for cmd in gresource glib-compile-resources update-alternatives dconf fc-cache python3; do
    if ! command -v "${cmd}" >/dev/null 2>&1; then
      echo "필수 의존 명령이 없습니다: ${cmd} (먼저 libglib2.0-dev-bin, dconf-cli, fontconfig, python3-pil을 설치해 주세요)" >&2
      exit 1
    fi
  done
}

resolve_user_home() {
  if [[ -n "${USER_HOME}" ]]; then
    return
  fi
  if [[ -n "${SUDO_USER:-}" ]]; then
    USER_HOME="$(getent passwd "${SUDO_USER}" | cut -d: -f6)"
  else
    USER_HOME="${HOME}"
  fi
}

prepare_gdm_wallpaper() {
  local src="$1"
  local dst="$2"
  python3 - "$src" "$dst" <<'PY'
import sys
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as img:
    img = img.convert("RGB")
    resample = getattr(Image, "Resampling", Image).LANCZOS
    fitted = ImageOps.fit(img, (1920, 1080), method=resample, centering=(0.5, 0.5))
    darkened = ImageEnhance.Brightness(fitted).enhance(0.78)
    darkened.save(dst, format="JPEG", quality=90, optimize=True, progressive=False)
PY
}

build_gresource() {
  if [[ ! -f "${YARU_GRESOURCE}" ]]; then
    echo "오류: 기본 Yaru 리소스 파일 ${YARU_GRESOURCE}을(를) 찾을 수 없습니다" >&2
    exit 1
  fi

  WORK_DIR="$(mktemp -d)"
  local theme_root="${WORK_DIR}/theme"
  mkdir -p "${theme_root}"

  while IFS= read -r res_path; do
    local rel_path="${res_path#/org/gnome/shell/theme/}"
    mkdir -p "${theme_root}/$(dirname "${rel_path}")"
    gresource extract "${YARU_GRESOURCE}" "${res_path}" > "${theme_root}/${rel_path}"
  done < <(gresource list "${YARU_GRESOURCE}")

  prepare_gdm_wallpaper "${WALLPAPER}" "${theme_root}/gdm-sunset-bg.jpg"

  local css_patch
  css_patch="$(cat <<'CSS'

/* === Sunset Dark Frosted Glass GDM Patch === */
#lockDialogGroup {
  background: #141720 url(resource:///org/gnome/shell/theme/gdm-sunset-bg.jpg);
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center;
}

.login-dialog {
  background-color: rgba(20, 23, 32, 0.42);
}

.login-dialog .login-dialog-user-list-view,
.login-dialog .login-dialog-prompt-layout {
  background-color: rgba(24, 28, 38, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 20px 24px;
}

.login-dialog StEntry {
  background-color: rgba(16, 19, 27, 0.85);
  border: 1px solid rgba(153, 193, 241, 0.35);
  border-radius: 10px;
}
CSS
)"

  local target_css
  for target_css in gdm.css gdm3.css gnome-shell.css gnome-shell-dark.css; do
    if [[ -f "${theme_root}/${target_css}" ]]; then
      printf '%s\n' "${css_patch}" >> "${theme_root}/${target_css}"
    fi
  done

  local xml_file="${theme_root}/gdm-sunset-theme.gresource.xml"
  {
    echo '<?xml version="1.0" encoding="UTF-8"?>'
    echo '<gresources>'
    echo '  <gresource prefix="/org/gnome/shell/theme">'
    (cd "${theme_root}" && find . -type f ! -name "gdm-sunset-theme.gresource.xml" | sed 's|^\./||' | sort) | while IFS= read -r f; do
      printf '    <file>%s</file>\n' "${f}"
    done
    echo '  </gresource>'
    echo '</gresources>'
  } > "${xml_file}"

  mkdir -p "$(dirname "${CUSTOM_GRESOURCE}")"
  glib-compile-resources \
    --sourcedir="${theme_root}" \
    --target="${CUSTOM_GRESOURCE}" \
    "${xml_file}"
  chmod 0644 "${CUSTOM_GRESOURCE}"

  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}

sync_gdm_assets() {
  resolve_user_home

  # 1. 커서 테마를 시스템 디렉터리로 동기화하여 gdm의 /home/<user> 접근 제한 우회
  local src_cursor=""
  if [[ -d "${USER_HOME}/.local/share/icons/Bibata-Modern-Ice" ]]; then
    src_cursor="${USER_HOME}/.local/share/icons/Bibata-Modern-Ice"
  elif [[ -d "${USER_HOME}/.icons/Bibata-Modern-Ice" ]]; then
    src_cursor="${USER_HOME}/.icons/Bibata-Modern-Ice"
  fi
  if [[ -n "${src_cursor}" ]]; then
    rm -rf "${SYS_ICON_DIR}"
    cp -r "${src_cursor}" "${SYS_ICON_DIR}"
    chmod -R a+rX "${SYS_ICON_DIR}"
  fi

  # 2. Inter(가변 폰트 2종)와 HarmonyOS Sans SC(4개 굵기)를 시스템 폰트 디렉터리로 동기화
  local src_fonts="${USER_HOME}/.local/share/fonts"
  if [[ -d "${src_fonts}" ]]; then
    mkdir -p "${GDM_FONT_DIR}"
    find "${src_fonts}" -type f \( \
      -name 'Inter[[]opsz,wght[]].ttf' -o \
      -name 'Inter-Italic[[]opsz,wght[]].ttf' -o \
      -name 'HarmonyOS_Sans_SC_Light.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Regular.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Medium.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Bold.ttf' \
    \) -exec cp -f {} "${GDM_FONT_DIR}/" \;
    chmod -R a+rX "${GDM_FONT_DIR}"
    fc-cache -fv >/dev/null
  fi
}

apply_gdm_dconf() {
  mkdir -p "$(dirname "${GDM_DCONF_PROFILE}")" "$(dirname "${GDM_DCONF_FILE}")"
  if [[ ! -f "${GDM_DCONF_PROFILE}" ]]; then
    cat > "${GDM_DCONF_PROFILE}" <<'EOF'
user-db:user
system-db:gdm
file-db:/usr/share/gdm/greeter-dconf-defaults
EOF
  fi

  cat > "${GDM_DCONF_FILE}" <<'EOF'
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
EOF
  chmod 0644 "${GDM_DCONF_FILE}"
  dconf update
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "오류: --wallpaper 옵션으로 유효한 배경화면 파일을 지정해 주세요." >&2
    exit 1
  fi

  check_deps
  build_gresource
  update-alternatives --install "${ALT_LINK}" "${ALT_NAME}" "${CUSTOM_GRESOURCE}" "${ALT_PRIORITY}"
  update-alternatives --auto "${ALT_NAME}"
  sync_gdm_assets
  apply_gdm_dconf

  echo "[OK] GDM 무손실 노을 프로스트 테마 배포가 완료되었습니다:"
  update-alternatives --display "${ALT_NAME}"
}

do_restore() {
  if [[ -e "${CUSTOM_GRESOURCE}" ]]; then
    update-alternatives --remove "${ALT_NAME}" "${CUSTOM_GRESOURCE}" || true
    rm -f "${CUSTOM_GRESOURCE}"
  fi
  update-alternatives --auto "${ALT_NAME}" || true

  rm -f "${GDM_DCONF_FILE}"
  dconf update

  if [[ -d "${GDM_FONT_DIR}" ]]; then
    rm -rf "${GDM_FONT_DIR}"
    fc-cache -fv >/dev/null
  fi

  echo "[OK] GDM이 시스템 기본 Yaru 테마로 무손실 롤백되었습니다:"
  update-alternatives --display "${ALT_NAME}" || true
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --wallpaper)
      WALLPAPER="${2:-}"
      shift 2
      ;;
    --user-home)
      USER_HOME="${2:-}"
      shift 2
      ;;
    --restore)
      RESTORE_MODE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "알 수 없는 옵션: $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_root
if [[ "${RESTORE_MODE}" == "true" ]]; then
  do_restore
else
  do_apply
fi
```

</details>

![GDM 다크 반투명 석양 로그인 화면 효과 (실제 gdm-sunset-theme.gresource 배경 및 CSS 기반 재현)](/img/ubuntu-gnome/04-gdm-login-frosted.webp)

---

## 4단계: 사용자 공간 잠금 화면 매끄러운 연결

GDM을 마친 뒤 일상적으로 `Super+L`로 화면을 잠글 때 놓치기 쉬운 지점이 하나 있습니다. **GDM 로그인 화면**은 부팅 및 로그아웃 시 `gdm` 시스템 사용자가 띄우는 반면, 자리를 비울 때 띄우는 **잠금 화면**은 현재 로그인한 사용자의 GNOME Shell 프로세스 안에서 실행됩니다.

잠금 화면도 데스크톱 배경화면, GDM 로그인 창과 똑같은 청보랏빛 황혼 반투명 분위기로 통일하기 위해 두 가지 설정을 맞물립니다.

1. **잠금 화면 배경 확장 `unlockDialogBackground` 바인딩**(`dconf` 경로 `/org/gnome/shell/extensions/unlock-dialog-background/`): 라이트·다크 두 URI를 모두 동일한 석양 섬 야경 이미지로 지정합니다(명령어의 `/home/<user>`는 본인의 `$HOME` 절대 경로로 바꿔 입력합니다).

```bash
dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"

dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri-dark \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"
```

2. **앞선 글에서 켜 둔 `Blur my Shell` 잠금 화면 블러 확인**:

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/lockscreen/blur true
```

적용 직후 두 `dconf` 상태를 검증합니다.

```bash
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/
```

이제 `Super+L`을 눌러 보면 데스크톱이 동일한 석양 섬의 부드러운 반투명 유리 잠금 화면으로 자연스럽게 전환되고, 비밀번호를 입력하는 순간 선명한 데스크톱으로 복귀합니다. 전원 버튼부터 잠금 화면까지의 시각적 루프가 비로소 완전히 닫혔습니다.

![사용자 공간 잠금 화면 반투명 블러 연결 효과 (실제 twilight-island-sea.jpg 및 Blur my Shell 가우시안 블러 기반 재현)](/img/ubuntu-gnome/04-lockscreen-blur.webp)

---

## 시리즈 총정리: 전역 롤백 빠른 참조 매트릭스 & 듀얼 머신 복제 최종 체크리스트

지금까지 데스크톱, 폰트, 입력기, 터미널, Qt5, 브라우저, 그리고 부팅·로그인 계층까지 전체 4단계의 풀체인 작업을 마쳤습니다. 언제든 "원하는 계층만 골라 되돌리고, 새 머신에서도 10분 안에 그대로 복제"할 수 있도록 두 가지 핵심 정리표를 남깁니다.

### 1. 풀체인 계층별 원클릭 롤백 빠른 참조표

| 계층 | 관련 컴포넌트 및 변경 경로 | 원클릭 롤백 방법 | 롤백 반영 시점 |
| :--- | :--- | :--- | :--- |
| **1. 데스크톱 / GTK / dconf** | `Fluent-round-Dark`, `Colloid-Dark`, `Blur my Shell`, `~/.config/gtk-3.0/gtk.css`, `~/.config/gtk-4.0/gtk.css` | 1편에서 생성한 백업 디렉터리의 `~/.local/share/desktop-theme-backup-<timestamp>/restore.sh` 실행 | `nautilus -q` 후 로그아웃·재로그인 |
| **2. 폰트 / fontconfig / 입력기 / 단축키** | `~/.config/fontconfig/fonts.conf`, `~/.config/fcitx5/`, `show-desktop` 단축키 | `fonts.conf` 제거 후 `fc-cache -fv`; `~/.config/fcitx5/` 백업 복원 후 `fcitx5-remote -r`; `gsettings reset org.gnome.desktop.wm.keybindings show-desktop` | 즉시 반영 (앱 재시작 시 기본 폰트 복원) |
| **3. 터미널 CLI / Qt5 / 에디터** | `eza` / `bat` / `btop` / `fastfetch`, `QT_QPA_PLATFORMTHEME=qt5ct`, `~/.config/qt5ct/`, VS Code & Cursor `settings.json` | `.zshrc`의 CLI alias와 `QT_QPA_PLATFORMTHEME` 주석 처리, `~/.config/qt5ct/` 제거, 에디터 `settings.json` 백업 복원 | 새 터미널 열기 / 해당 앱 재시작 |
| **4. Chrome 다크 통합** | `~/.config/google-chrome/Default/Preferences` | 모든 Chrome 프로세스 종료 후 `./apply-chrome-theme.sh --restore` 실행 | Chrome 재실행 |
| **5. GDM 로그인 화면** | `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`, `/etc/dconf/db/gdm.d/01-custom-theme`, `/usr/local/share/fonts/gdm-ui/` | `sudo ./apply-gdm-theme.sh --restore` 실행 (alternatives 등록 및 dconf 오버라이드 제거 후 캐시 재빌드) | 다음 로그아웃 또는 GDM 재시작 |
| **6. GRUB / Plymouth** | `/etc/default/grub`, `/boot/grub/themes/tela-sunset/`, `default.plymouth` | `sudo ./apply-boot-theme.sh --restore` 실행 (`/etc/default/grub` 및 Plymouth 자동 복원 후 `update-grub`과 `update-initramfs -u` 재실행) | 다음 재부팅 시 반영 |

### 2. 듀얼 머신 (Ubuntu 22.04 LTS / 24.04 LTS) 최종 점검 명령 체크리스트

**Ubuntu 22.04.5 LTS (GNOME 42.9 + Blur my Shell v47 + GTK3 Nautilus)**든 **Ubuntu 24.04.5 LTS (GNOME 46.0 + Blur my Shell v78 + GTK4 Nautilus)**든 복제를 마친 뒤 아래 읽기 전용 점검 명령 세트를 한 번 실행하면 모든 핵심 상태를 한눈에 확인할 수 있습니다.

```bash
# 1. 데스크톱 외관, 커서 및 폰트 gsettings 기준선
gsettings get org.gnome.desktop.interface gtk-theme
gsettings get org.gnome.desktop.interface icon-theme
gsettings get org.gnome.desktop.interface cursor-theme
gsettings get org.gnome.desktop.interface font-name
gsettings get org.gnome.desktop.interface monospace-font-name
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# 2. fontconfig 강제 바인딩 및 컬러 Emoji 유지 검증 (Inter + HarmonyOS Sans SC와 Sarasa가 1순위이고 Noto Color Emoji가 embeddedbitmap=True인지 확인)
fc-match -s sans-serif | head -n 6
fc-match -s monospace | head -n 6
fc-match -s "Inter:lang=zh-cn" | head -n 5
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'

# 3. GTK / Qt5 통합 검증 대시보드
fastfetch

# 4. 잠금 화면 확장 및 잠금 화면 블러 상태
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/

# 5. GDM 무손실 마운트 및 독립 dconf 검증
update-alternatives --display gdm-theme.gresource
cat /etc/dconf/db/gdm.d/01-custom-theme

# 6. GRUB 테마, Baseline JPEG 인코딩 및 Plymouth 검증
grep -E '^GRUB_(TIMEOUT_STYLE|TIMEOUT|GFXMODE|THEME)=' /etc/default/grub
file /boot/grub/themes/tela-sunset/background.jpg
update-alternatives --display default.plymouth | head -n 5
```

> 💡 **크로스 버전 복제 메모**: 22.04와 24.04 두 머신을 동기화할 때 폰트, 아이콘, `fontconfig`, 입력기, 터미널 CLI, `qt5ct`, Chrome, GRUB/Plymouth, GDM 설정은 그대로 재사용할 수 있습니다. 다만 아래 두 가지만 OS 버전에 맞게 조정합니다.
> - **Nautilus 단색 배경 오버라이드 경로**: 22.04는 `~/.config/gtk-3.0/gtk.css`, 24.04는 `~/.config/gtk-4.0/gtk.css`(원본 심볼릭 링크를 해치지 않도록 `@import`로 래핑)를 수정합니다.
> - **Blur my Shell 파라미터**: 22.04 (v47)는 `opacity=190` / `brightness=1.0` / `hacks-level=3`(GNOME 42 X11 + 외장 GPU 환경의 세로 줄무늬 아티팩트 완전 방지, 경량 노트북은 필요 시 `2`), 24.04 (v78)는 `opacity=205` / `pipeline_default` `brightness=0.6`을 사용하고 `dynamic-opacity`를 비활성화합니다.

여기까지 완료하면 전원 버튼을 눌렀을 때 나타나는 밝기를 낮춘 Tela 석양 GRUB 메뉴부터, 미니멀한 `bgrt` 로딩 애니메이션, 다크 반투명 GDM 로그인 창, 낮의 따뜻한 바다와 밤의 청보랏빛 황혼이 자연스럽게 전환되는 반투명 데스크톱과 크로스 툴킷 앱 생태계까지 Ubuntu GNOME 풀체인 엔지니어링 커스터마이징이 완전히 닫히게 됩니다.

> **터미널 개발 스위트 확장**: 일상적으로 터미널에서 Vim으로 C/C++ 코드를 작성하거나 Markdown을 미리 보기 한다면, 이어지는 6편 👉 [Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/) (`vimplus` + `coc.nvim` + `clangd` 및 `glow` 기반 경량 터미널 IDE 구축)를 계속 확인해 보세요.

---

## 시리즈 내비게이션

| 번호 | 글 제목 | 핵심 내용 |
| :-: | :--- | :--- |
| `#0` | [Ubuntu 개발 워크스테이션 구축 · 목차](/ko/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 풀체인 아키텍처 청사진, 비주얼 기조 및 듀얼 머신 엔지니어링 기준선 |
| `#1` | [Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드](/ko/2026/04/02/linux-tools/gnome-setup/) | 기본 확장, Extension Manager 및 초기 데스크톱 환경 구축 |
| `#2` | [Ubuntu GNOME 다크 반투명 유리 데스크톱 프레임워크와 듀얼 파일 관리자 투명도 통일 트러블슈팅 (22.04 / 24.04)](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + 다이내믹 배경화면, Blur my Shell 튜닝 및 Nautilus/Nemo 트러블슈팅 |
| `#3` | [Ubuntu 폰트 렌더링, fontconfig 강제 바인딩, fcitx5 커스터마이징 및 단축키 트러블슈팅](/ko/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, 강제 바인딩 오버라이드 및 Chrome Ctrl+C / Win+D 수정 |
| `#4` | [툴킷 간 이질감 해소: 터미널 CLI 도구, Qt5, VS Code/Cursor 및 Chrome 다크 통합](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, qt5ct 통합 배색, 에디터 및 Chrome 무손실 스크립트 |
| **`#5`** | **[전원 버튼부터 잠금 화면까지 풀체인 완결 루프: GRUB, Plymouth, GDM 무손실 커스터마이징과 원클릭 롤백](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/)** (현재 편) | **GRUB progressive JPEG 트러블슈팅, Plymouth bgrt, GDM 무손실 개조, 잠금 화면 연결 및 전역 롤백 매트릭스** |
| `#6` | [Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/) | 터미널 개발 스위트: vimplus + coc.nvim + clangd 및 Markdown 미리보기 |
| `#7` | [Neovim 전환 없이 비침습적으로 클래식 Vim 9 + vimplus를 모던 다크 반투명 유리 에디터로 개조하기](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 투명 배경, 둥근 단색 팝업, 캡슐형 상태 표시줄 및 대용량 파일 프리징 방지 |
| `#8` | [Ubuntu 핵심 개발 소프트웨어 풀체인 커스터마이징 및 생산성 정렬: VS Code / Cursor / tmux / Git Delta / fzf / Typora 올인원 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 세부 다듬기, 무플러그인 tmux 캡슐형 상태 바, delta/fzf/fd/zoxide 생산성 체인 및 Typora/Guake/gedit 마무리 |
