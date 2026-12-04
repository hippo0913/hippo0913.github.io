---
title: "Ubuntu 폰트 렌더링, fontconfig 강제 바인딩, fcitx5 커스터마이징 및 단축키 트러블슈팅"
date: 2026-12-03 18:20:00
updated: 2026-12-03 22:05:00
tags:
  - Linux 환경
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 3
description: "Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd 3종 폰트 체계를 구축하고, Ubuntu fontconfig <alias> 무력화, 폰트 크기 체감 튜닝, 듀얼 머신 rsync 동기화, fcitx5 macOS-dark 커스터마이징, Chrome Ctrl+C 먹통 및 Win+D 바탕화면 보기 충돌 문제를 완전히 해결합니다."
cover: /img/ubuntu-gnome/02-fonts-cover.webp
---

이전 편에서는 [다크 반투명 유리 데스크톱 기반과 Nautilus / Nemo 듀얼 파일 관리자 일관성](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)을 완성했습니다. 하지만 실제 일상에서 하루 열 시간씩 눈으로 마주하는 것은 결국 **텍스트 렌더링과 입력 경험**입니다.

본격적으로 코딩하고 문서를 읽고 창을 오가기 시작하면, 아래 네 가지 고빈도 문제가 금세 공들여 꾸민 데스크톱의 완성도를 무너뜨립니다.

1. **영문·중문 폰트 번짐 및 터미널 정렬 어긋남**: 기본 폴백 폰트의 굵기 단계가 끊기고, 터미널에서 중문과 영문의 너비가 맞지 않아 표, 디렉터리 트리, 상태 표시줄 아이콘이 비뚤어지거나 네모 박스로 깨집니다.
2. **`fonts.conf`를 설정했는데도 전혀 반영되지 않음**: 인터넷 가이드를 따라 `~/.config/fontconfig/fonts.conf`에 `<alias>`를 작성하고 `fc-match`로 확인해 보면 시스템이 여전히 `Noto Sans CJK SC`와 `DejaVu Sans Mono`로 폴백합니다.
3. **Chrome 주소창에서 `Ctrl+C`가 갑자기 먹통이 됨**: URL을 선택하고 복사를 눌러도 아무 반응이 없는데 다른 앱으로 전환하면 정상 동작합니다. 한참을 추적해 보면 입력기가 키 입력을 가로채고 있었습니다.
4. **`Win+D` 바탕화면 보기가 동작하지 않음**: 키 바인딩을 손보거나 입력기를 설치한 뒤 습관적으로 `Win+D`를 눌러 창을 정리하려 해도 화면이 꿈쩍하지 않습니다.

이번 편에서는 **「폰트 선정 → `fontconfig` 강제 바인딩 → 폰트 크기 체감 튜닝 → 듀얼 머신 `rsync` 동기화 → `fcitx5` 외관 통일 → 입력기 및 단축키 트러블슈팅」** 순서로 이 네 가지 까다로운 문제를 한 번에 완전히 해결합니다.

<!-- more -->

---

## 1. 3종 폰트 체계 선정 및 렌더링 파라미터

### 1. 무작정 설치하지 말고 로컬 미리보기로 먼저 결정하기

Linux 폰트를 다룰 때 흔히 폰트 세트를 깔고 `gsettings`를 바꾼 뒤 터미널과 브라우저를 껐다 켰다 반복하면서도 확신을 갖지 못하는 경우가 많습니다. 훨씬 효율적인 엔지니어링 방식은 **먼저 후보 폰트를 `~/.local/share/fonts/`에 넣어 두고 로컬 정적 HTML 미리보기 페이지를 작성해** 한 화면에 아래 시나리오를 나란히 띄워 육안으로 비교하는 것입니다.

- UI 제목, 버튼, 사이드바 메뉴(다양한 굵기와 작은 크기에서의 선명도)
- 영문·중문·숫자 혼합 장문 단락(베이스라인 높이와 문자 농도의 조화)
- 코드 및 터미널 표(중문·영문 너비가 정확히 `2:1`인지, 기호와 코딩 합자가 선명한지, Nerd 아이콘이 정상 표시되는지)

여러 차례 비교를 거쳐 최종 확정한 「3종 폰트 체계」의 역할 분담은 매우 명확합니다.

| 역할 | 선정 폰트 | 설치 파일 / 굵기 | 핵심 장점 |
| :--- | :--- | :--- | :--- |
| **UI 영문 / 숫자** | `Inter` | 가변 폰트 `Inter[opsz,wght].ttf` + 이탤릭 `Inter-Italic[opsz,wght].ttf` | 화면 UI 전용으로 설계된 광학 크기와 연속 굵기 지원, 고해상도 모니터와 1080p 모두에서 깔끔하고 안정적 |
| **UI 중문** | `HarmonyOS Sans SC` | `Light` / `Regular` / `Medium` / `Bold` (4종 굵기) | 자면이 시원하고 획이 단정해 `Inter`와 혼용할 때 굵기와 시각 중심 높이가 자연스럽게 이어짐 |
| **터미널 / 코드** | `Sarasa Term SC Nerd` | Sarasa Gothic 터미널 에디션 + Nerd 아이콘 통합본 | 영문·중문 엄격 `2:1` 고정폭 정렬 + 코딩 합자 + 터미널 아이콘을 한 번에 해결해 별도 폴백 조합이 불필요 |

### 2. 설치 디렉터리 및 전역 렌더링 파라미터

사용자 영역 폰트는 모두 `~/.local/share/fonts/` 아래에 통일해 배치합니다(하위 디렉터리로 나누어 두면 `sudo`가 필요 없고 추후 머신 간 동기화도 간편합니다).

```bash
mkdir -p ~/.local/share/fonts/{Inter,HarmonyOS-Sans-SC,Sarasa-Term-SC-Nerd}
# 다운로드한 해당 .ttf 파일들을 위 디렉터리에 각각 배치한 뒤 파일 존재 여부 먼저 검증
ls -lh ~/.local/share/fonts/Inter ~/.local/share/fonts/HarmonyOS-Sans-SC
```

좋은 폰트만으로는 충분하지 않습니다. Linux에서 글자가 흐릿하거나 번지고 색 번짐이나 픽셀 계단 현상이 생기는 원인은 대부분 **FreeType / fontconfig 렌더링 파라미터**에 있습니다. 여기서는 선명도와 부드러움의 균형을 맞춘 파라미터를 통일해 적용합니다.

- `antialias=true`: 안티앨리어싱을 켜 사선과 곡선의 계단 현상을 제거합니다.
- `hinting=true` + `hintstyle=hintslight`: 픽셀 그리드에 미세 정렬하되 자형을 과도하게 왜곡하지 않습니다(`hintfull`은 한자 획이 뻣뻣해지기 쉽습니다).
- `rgba=rgb` + `lcdfilter=lcddefault`: 표준 RGB 서브픽셀 렌더링과 LCD 필터를 켜 일반 LCD 모니터에서 선명도를 크게 높입니다.
- **`color` 속성 기준으로 `embeddedbitmap` 분리 적용**: `color=false`인 일반 폰트는 내장 비트맵을 꺼 작은 크기에서 거친 도트 폰트로 떨어지는 현상을 막고, `color=true`에는 `embeddedbitmap=true`를 명시적으로 유지해 `Noto Color Emoji` 같은 컬러 비트맵 폰트가 빈칸으로 깨지지 않도록 보호합니다.

---

## 2. 심층 트러블슈팅 2: 왜 Ubuntu에서는 `fonts.conf`의 `<alias>`가 전혀 적용되지 않는가?

### 1. 증상: 설정을 바꿨는데도 `fc-match`가 꿈쩍하지 않음

3종 폰트를 모두 설치하고 흔히 알려진 가이드대로 `~/.config/fontconfig/fonts.conf`에서 `sans-serif`와 `monospace`에 `<alias><prefer>...</prefer></alias>`를 작성한 뒤 `fc-cache -fv`를 실행합니다. 기대를 안고 검증 명령어를 쳐 보면 십중팔구 다음과 같은 찬물을 맞게 됩니다.

```bash
fc-match sans-serif
# 여전히 Noto Sans CJK SC / DejaVu Sans로 폴백됨

fc-match monospace
# 여전히 DejaVu Sans Mono로 폴백됨
```

분명 XML 문법에도 오류가 없고 권한도 정상이며 `fc-list`에서도 새로 설치한 폰트가 조회되는데 왜 전혀 먹히지 않을까요?

### 2. 근본 원인 분석: Ubuntu의 `64-language-selector-prefer.conf`가 약한 바인딩을 덮어씀

원인은 Ubuntu 데스크톱에 기본 포함된 시스템 전역 폰트 설정 파일 `/etc/fonts/conf.d/64-language-selector-prefer.conf`에 있습니다(`language-selector` 패키지가 생성하며 `zh-cn` 등 로캘 환경의 기본 우선 폰트를 지정합니다).

`fontconfig`의 규칙 평가 메커니즘은 다음과 같이 동작합니다.
- 전통적인 `<alias><prefer>`는 **약한 바인딩(`binding="weak"`)**으로 등록됩니다.
- 시스템 로캘이 중문 선호 규칙에 매칭되면 `/etc/fonts/conf.d/64-language-selector-prefer.conf`가 `Noto Sans CJK SC`, `DejaVu Sans Mono` 같은 시스템 기본 폰트를 매칭 큐 앞쪽에 삽입해 **사용자 계층의 약한 바인딩을 그대로 눌러 버립니다**.

`fontconfig`의 매칭 및 가로채기 흐름을 다이어그램으로 정리하면 다음과 같습니다.

{% mermaid %}
flowchart TD
    A["앱이 폰트 패밀리 요청 (sans-serif / Inter / monospace)"] --> B["fontconfig가 시스템 및 사용자 규칙 로드"]
    B --> C{"사용자 규칙의 바인딩 방식은?"}
    C -->|"기존 alias (weak 약한 바인딩)"| D["/etc/fonts/conf.d/64-language-selector-prefer.conf에 의해 밀림"]
    D --> E["Noto Sans CJK SC / DejaVu Sans Mono로 폴백"]
    C -->|"match target=pattern + binding=strong 강제 바인딩"| F["매칭 큐 최상단에 강제 전치 / 강제 추가"]
    F --> G["sans-serif / system-ui → Inter + HarmonyOS Sans SC"]
    F --> H["Inter → HarmonyOS Sans SC 강제 추가로 중문 폴백"]
    F --> I["monospace → Sarasa Term SC Nerd"]
{% endmermaid %}

### 3. 해결책: `<match target="pattern">` + `binding="strong"` 핵심 규칙 3세트

시스템 로캘 우선 규칙의 압박을 우회하는 정석 해법은 `<alias>`를 버리고 모두 `<match target="pattern">`과 `binding="strong"` 조합으로 작성하는 것입니다. 핵심은 다음 3세트 규칙입니다.

1. **`Inter`에 중문 폴백 강제 추가**: GNOME Shell, Qt5, `fcitx5` 등 앱이 `Inter`를 직접 지정할 때 `mode="append" binding="strong"`으로 바로 뒤에 `HarmonyOS Sans SC`를 붙여 영문·숫자는 `Inter`, 중문은 자동으로 `HarmonyOS Sans SC`가 렌더링되도록 보장합니다.
2. **전역 `sans-serif` 및 `system-ui` 장악**: `mode="prepend" binding="strong"`으로 `Inter`와 `HarmonyOS Sans SC`를 매칭 큐 최상단에 강제 배치해 웹 페이지와 폰트를 별도 지정하지 않은 GTK/Electron 앱까지 모두 덮어씁니다.
3. **전역 `monospace` 장악**: `mode="prepend" binding="strong"`으로 `Sarasa Term SC Nerd`를 최상단에 배치해 터미널, 코드 블록, 시스템 고정폭 텍스트를 하나로 통일합니다.

듀얼 머신(Ubuntu 22.04 / 24.04)에서 실측 검증을 통과한 전체 `~/.config/fontconfig/fonts.conf` 설정은 다음과 같습니다(수정 전 기존 파일 백업을 권장합니다).

<details>
<summary>전체 ~/.config/fontconfig/fonts.conf 펼치기 (렌더링 튜닝 + Emoji 보호 + 강제 바인딩 3세트 포함)</summary>

```xml
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
  <!-- 안티앨리어싱 및 서브픽셀 렌더링 튜닝 -->
  <match target="font">
    <edit name="antialias" mode="assign"><bool>true</bool></edit>
    <edit name="hinting" mode="assign"><bool>true</bool></edit>
    <edit name="hintstyle" mode="assign"><const>hintslight</const></edit>
    <edit name="rgba" mode="assign"><const>rgb</const></edit>
    <edit name="lcdfilter" mode="assign"><const>lcddefault</const></edit>
  </match>

  <!-- 비컬러 폰트에만 내장 비트맵을 비활성화하고 Noto Color Emoji 등 컬러 비트맵 폰트는 유지 -->
  <match target="font">
    <test name="color" compare="eq"><bool>false</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>false</bool></edit>
  </match>
  <match target="font">
    <test name="color" compare="eq"><bool>true</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>true</bool></edit>
  </match>

  <!-- 앱에서 Inter를 지정할 때 CJK 문자는 자동으로 HarmonyOS Sans SC로 우선 폴백 -->
  <match target="pattern">
    <test name="family" qual="any"><string>Inter</string></test>
    <edit name="family" mode="append" binding="strong">
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- 전역 sans-serif: strong 바인딩으로 Ubuntu language-selector 기본 규칙 덮어쓰기 -->
  <match target="pattern">
    <test name="family" qual="any"><string>sans-serif</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- 전역 system-ui 매핑 -->
  <match target="pattern">
    <test name="family" qual="any"><string>system-ui</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- 전역 monospace: Sarasa Term SC Nerd (Sarasa 고정폭 + Nerd 아이콘 + CJK/영문 2:1) -->
  <match target="pattern">
    <test name="family" qual="any"><string>monospace</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Sarasa Term SC Nerd</string>
    </edit>
  </match>
</fontconfig>
```

</details>

{% note info %}
**왜 전역에 일괄적으로 `embeddedbitmap=false`를 걸지 않는가?** `Noto Color Emoji`는 순수 비트맵 컬러 폰트(`outline: False, color: True`)이기 때문에 전역 `<match target="font">`에서 일괄적으로 `embeddedbitmap`을 꺼 버리면 창 제목 표시줄, 터미널, GTK 앱의 컬러 Emoji가 전부 빈칸으로 사라집니다. 위 템플릿처럼 `color` 속성으로 분기해 처리하면 컬러 Emoji를 한 번에 안전하게 보존할 수 있습니다.
{% endnote %}

### 4. 실측 검증 명령어

`~/.config/fontconfig/fonts.conf`를 저장한 뒤 폰트 캐시를 갱신하고 네 가지 `fc-match` 명령어로 항목별 검증을 수행합니다.

```bash
fc-cache -fv

# 1. 전역 sans-serif 1순위 및 CJK 폴백 검증
fc-match -s sans-serif | head -n 6

# 2. 전역 monospace 1순위 검증
fc-match -s monospace | head -n 6

# 3. 언어 태그와 함께 Inter를 명시적으로 지정했을 때의 폴백 체인 검증
fc-match -s "Inter:lang=zh-cn" | head -n 5

# 4. Noto Color Emoji가 비트맵 규칙에 의해 손상되지 않았는지 검증 (color와 embeddedbitmap 모두 True여야 함)
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'
```

검증 통과 기준은 명확합니다.
- `sans-serif` 1순위가 `Inter`로, 중문 폴백이 `HarmonyOS Sans SC`로 매칭됨
- `monospace` 1순위가 곧바로 `Sarasa Term SC Nerd`로 매칭됨
- `Inter:lang=zh-cn`에서 `Inter` 바로 다음 순위를 `HarmonyOS Sans SC`가 이어받고 더 이상 `Noto Sans CJK SC`가 끼어들지 않음
- `Noto Color Emoji`가 `color: True` 및 `embeddedbitmap: True`를 반환해 터미널, 창 제목 표시줄, GTK 앱의 컬러 Emoji가 정상 출력됨

![fc-match -s로 강제 바인딩 3세트 적용을 검증한 터미널 실측 캡처](/img/ubuntu-gnome/02-fc-match-verification.webp)

---

## 3. 폰트 크기 체감 튜닝: 남의 수치를 그대로 복사하지 마라

폰트를 제대로 골랐더라도 **폰트 크기를 잘못 잡으면 여전히 불편합니다**. 이 단계에서도 실제로 두 가지 체감 함정을 겪었습니다.

- **1차 초안 설정**: 기존 습관대로 GNOME 시스템 UI를 `Inter 10`, Terminator를 `Sarasa Term SC Nerd 11`로 잡았습니다.
- **실측 문제점 1 (Chrome 탭 글자가 지나치게 작음)**: Linux GNOME 환경에서는 Chrome 상단 탭 제목, 북마크 바, 우클릭 메뉴가 시스템의 `org.gnome.desktop.interface font-name`을 그대로 상속합니다. `Inter 10`은 GNOME 설정 창에서는 그럭저럭 볼 만하지만 Chrome 탭 바에 작은 글씨가 줄줄이 붙어 있으면 30분만 봐도 눈이 피로해집니다.
- **실측 문제점 2 (터미널 자형이 세로로 길고 좁아 작게 보임)**: `Sarasa Term SC Nerd`는 「한자 1글자 = 영문 2글자 너비」라는 엄격한 `2:1` 규칙을 지키기 위해 영문 글자 폭이 일반 고정폭 폰트보다 자연스럽게 좁고 세로로 긴 비율을 가집니다. 같은 `11pt`라도 Terminator에서 체감 크기가 기존 고정폭 폰트보다 확실히 한 단계 작게 보입니다.

며칠간 실제 코딩을 하며 미세 조정을 거듭한 끝에 수렴한 **최종 쾌적 폰트 크기표**는 다음과 같습니다.

| 영역 / 설정 항목 | 초안 시행착오 값 | 최종 쾌적 값 | 튜닝 이유 |
| :--- | :--- | :--- | :--- |
| GNOME 시스템 UI (`font-name`) | `Inter 10` | **`Inter 11`** | 상단 바, 메뉴, Chrome 탭 가독성을 동시에 확보 |
| GNOME 문서 폰트 (`document-font-name`) | `Inter 11` | **`Inter 12`** | 도움말 및 긴 문서 열람 시 여유로운 가독성 |
| 시스템 고정폭 폰트 (`monospace-font-name`) | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 13`** | `Sarasa` `2:1` 슬림 자형의 시각적 축소감 보정 |
| 창 제목 표시줄 (`titlebar-font`) | `Inter Bold 10` | **`Inter Semi-Bold 11`** | `Semi-Bold`는 위계감을 주면서도 `Bold`처럼 뭉개지지 않음 |
| Terminator 본문 (`font`) | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 14`** | 장시간 로그 모니터링과 다중 분할 화면에 최적화된 황금 크기 |
| Terminator 분할 제목 표시줄 (`title_font`) | 시스템 기본값 | **`Inter Semi-Bold 10`** | 제목 표시줄은 컴팩트하게 유지해 시선을 빼앗지 않음 |

### GNOME 폰트 및 렌더링 설정 원클릭 적용

```bash
gsettings set org.gnome.desktop.interface font-name 'Inter 11'
gsettings set org.gnome.desktop.interface document-font-name 'Inter 12'
gsettings set org.gnome.desktop.interface monospace-font-name 'Sarasa Term SC Nerd 13'
gsettings set org.gnome.desktop.wm.preferences titlebar-font 'Inter Semi-Bold 11'
gsettings set org.gnome.desktop.interface font-antialiasing 'rgba'
gsettings set org.gnome.desktop.interface font-hinting 'slight'
```

### Terminator 폰트 설정 스니펫

`~/.config/terminator/config`를 열어 `[profiles]` 아래 `[[default]]` 섹션에서 다음 4줄만 조정하면 됩니다(배색, 투명도 등 기존 설정은 그대로 유지).

```ini
[profiles]
  [[default]]
    use_system_font = False
    font = Sarasa Term SC Nerd 14
    title_use_system_font = False
    title_font = Inter Semi-Bold 10
```

![Terminator에서 Sarasa Term SC Nerd의 엄격한 중영 2:1 표 정렬, 코딩 합자 및 eza Nerd 아이콘 실기기 캡처](/img/ubuntu-gnome/02-font-preview-and-terminal-2to1.webp)

---

## 4. 듀얼 머신 LAN 빠른 동기화 (Ubuntu 22.04 → 24.04)

메인 머신(Ubuntu 22.04)과 보조 개발 머신(Ubuntu 24.04)을 함께 운용한다면, 두 번째 머신에서 폰트와 아이콘 패키지를 다시 내려받아 압축을 풀 필요가 없습니다. LAN에서 `rsync` 증분 동기화를 돌리면 단 몇 초 만에 시각 자산을 똑같이 맞출 수 있습니다.

아래 명령어의 `<user>@<ubuntu-2404-host>`는 대상 머신의 실제 SSH 사용자명과 호스트명 또는 IP 주소로 치환해 실행합니다.

```bash
# 1. 대상 머신에 해당 디렉터리가 존재하는지 확인 및 생성
ssh <user>@<ubuntu-2404-host> "mkdir -p ~/.local/share/fonts ~/.local/share/icons ~/.config/fontconfig"

# 2. 사용자 레벨 폰트, Colloid 아이콘 세트 및 fontconfig 규칙 동기화
rsync -avz --delete ~/.local/share/fonts/ <user>@<ubuntu-2404-host>:~/.local/share/fonts/
rsync -avz --delete ~/.local/share/icons/Colloid* <user>@<ubuntu-2404-host>:~/.local/share/icons/
rsync -avz ~/.config/fontconfig/fonts.conf <user>@<ubuntu-2404-host>:~/.config/fontconfig/fonts.conf
```

동기화가 끝나면 대상 머신에서 폰트와 아이콘 캐시를 재생성하고 `fc-match` + `gsettings` 이중 검증을 수행합니다.

```bash
ssh <user>@<ubuntu-2404-host> '
  fc-cache -fv
  for d in ~/.local/share/icons/Colloid*; do
    [ -f "$d/index.theme" ] && gtk-update-icon-cache -f -t "$d"
  done

  # GNOME 폰트 및 글꼴 크기 설정 동기화
  gsettings set org.gnome.desktop.interface font-name "Inter 11"
  gsettings set org.gnome.desktop.interface document-font-name "Inter 12"
  gsettings set org.gnome.desktop.interface monospace-font-name "Sarasa Term SC Nerd 13"
  gsettings set org.gnome.desktop.wm.preferences titlebar-font "Inter Semi-Bold 11"
  gsettings set org.gnome.desktop.interface font-antialiasing "rgba"
  gsettings set org.gnome.desktop.interface font-hinting "slight"

  # 이중 검증
  echo "=== fc-match ==="
  fc-match -s sans-serif | head -n 4
  fc-match -s monospace | head -n 3
  echo "=== gsettings ==="
  gsettings get org.gnome.desktop.interface font-name
  gsettings get org.gnome.desktop.interface monospace-font-name
'
```

{% note info %}
이 `rsync` 절차는 사용자 홈 디렉터리(`~/.local/share/`와 `~/.config/`)만 다루며 시스템 패키지 관리자 버전에 의존하지 않으므로 Ubuntu 22.04와 24.04 사이에서 충돌 없이 바로 동기화할 수 있습니다.
{% endnote %}

---

## 5. `fcitx5` + `fcitx5-rime` 테마 및 폰트 통일

데스크톱, 상단 바, 파일 관리자, 터미널까지 모두 다크 반투명 유리와 `Inter` / `HarmonyOS Sans SC`로 통일해 두었는데, 막상 중문을 입력할 때 기본 연회색 사각형 후보 창이 뜨거나 테마 설정에 Linux에는 존재하지도 않는 `SF Pro` 폰트가 남아 있어 자형이 어색하게 폴백된다면 일상적인 타이핑 몰입감이 순식간에 깨집니다.

메인 입력기 조합은 **`fcitx5` + `fcitx5-rime`**(Rime의 Linux 네이티브 프론트엔드)이며, 설정은 `~/.config/fcitx5/` 아래 파일 3개에 집중되어 있습니다.

### 1. 입력기 목록 (`~/.config/fcitx5/profile`)

군더더기를 없애고 미국 키보드(`keyboard-us`)와 `rime` 두 가지만 남깁니다.

```ini
[Groups/0]
# Group Name
Name=Default
# Layout
Default Layout=us
# Default Input Method
DefaultIM=rime

[Groups/0/Items/0]
# Name
Name=keyboard-us
Layout=

[Groups/0/Items/1]
# Name
Name=rime
Layout=

[GroupOrder]
0=Default
```

### 2. 핵심 동작 및 단축키 (`~/.config/fcitx5/config`)

실전 엔지니어링 습관은 다음 4가지 파라미터에 담겨 있습니다.

- `TriggerKeys`에 `Control+space` 바인딩: 손에 익은 클래식 조합이면서 GNOME의 `Super` 계열 창 단축키와 완전히 격리됩니다.
- `ActiveByDefault=False`: 새로 연 터미널, 에디터, 검색창은 기본 영문 상태로 시작하므로 명령어를 치다 실수로 중문이 입력되는 일을 막습니다.
- `ShareInputState=No`: 창마다 독립적인 입력 상태를 유지합니다. 브라우저에서 중문으로 대화하다 터미널로 돌아와도 터미널은 여전히 영문 상태를 유지합니다.
- `PreeditEnabledByDefault=False`: 인라인 사전 편집(Preedit)을 비활성화합니다(아래 트러블슈팅 3에서 이 옵션이 왜 결정적인지 상세히 설명합니다).

```ini
[Hotkey]
EnumerateWithTriggerKeys=True
EnumerateSkipFirst=False

[Hotkey/TriggerKeys]
0=Control+space

[Hotkey/EnumerateGroupForwardKeys]
0=Super+space

[Hotkey/EnumerateGroupBackwardKeys]
0=Shift+Super+space

[Hotkey/PrevPage]
0=Up
1=minus

[Hotkey/NextPage]
0=Down
1=equal

[Hotkey/PrevCandidate]
0=Shift+Tab

[Hotkey/NextCandidate]
0=Tab

[Hotkey/TogglePreedit]
0=Control+Alt+P

[Behavior]
ActiveByDefault=False
ShareInputState=No
PreeditEnabledByDefault=False
ShowInputMethodInformation=True
showInputMethodInformationWhenFocusIn=False
CompactInputMethodInformation=True
ShowFirstInputMethodInformation=True
DefaultPageSize=9
PreloadInputMethod=True
```

### 3. 외관 및 폰트 통일 (`~/.config/fcitx5/conf/classicui.conf`)

스킨은 다크 계열의 `macOS-dark`를 선택하고(`~/.local/share/fcitx5/themes/`에 배치하면 설정에서 바로 참조 가능), 가로형 후보 창에 다중 모니터 스케일링 대응을 위해 `PerScreenDPI=True`를 켭니다.

여기서 놓치기 쉬운 디테일이 하나 있습니다. 많은 macOS 스타일 테마의 권장 설정에 `SF Pro`가 적혀 있는데, Linux에서는 해당 폰트를 찾지 못해 엉뚱한 폰트로 폴백됩니다. 따라서 모든 폰트를 **`Inter 11` / `Inter 10` / `Inter Semi-Bold 10`**으로 일괄 변경합니다. 앞서 `fonts.conf`에서 `Inter`에 `HarmonyOS Sans SC`를 강제 바인딩해 두었기 때문에 후보 창의 번호와 병음은 `Inter`로, 중문 후보 단어는 자동으로 `HarmonyOS Sans SC`로 렌더링되어 시스템 UI와 완벽하게 어우러집니다.

```ini
Vertical Candidate List=False
PerScreenDPI=True
WheelForPaging=True
Font="Inter 11"
MenuFont="Inter 10"
TrayFont="Inter Semi-Bold 10"
TrayOutlineColor=#000000
TrayTextColor=#ffffff
PreferTextIcon=False
ShowLayoutNameInIcon=True
UseInputMethodLangaugeToDisplayText=True
Theme=macOS-dark
ForceWaylandDPI=0
```

수정한 뒤 로그아웃할 필요 없이 핫 리로드하면 새 후보 창이 바로 반영됩니다.

```bash
fcitx5-remote -r
```

![fcitx5 macOS-dark 가로형 후보 창과 Inter + HarmonyOS Sans SC 폰트 통일 적용 화면 (로컬 테마 및 폰트 기반 재현)](/img/ubuntu-gnome/02-fcitx5-macos-dark.webp)

---

## 6. 빈발 트러블슈팅 3 & 4: 입력기와 단축키 충돌

폰트와 입력기 외관을 마쳤다면, 평소에는 조용히 숨어 있다가 한 번 걸리면 작업 흐름을 완전히 끊어 놓는 아래 두 가지 인터랙션 버그도 함께 해결해 두는 것이 좋습니다.

### 트러블슈팅 3: Chrome 주소창에서 `Ctrl+C` 복사 먹통

- **증상**: Chrome 주소창(Omnibox)에서 `Ctrl+L`로 URL 전체를 선택한 뒤 `Ctrl+C`를 눌러 복사하고, 터미널이나 문서에 `Ctrl+V`로 붙여 넣으면 직전 클립보드 내용이 그대로 나옵니다. 두세 번 연타해야 간신히 복사될 때도 있지만, 순수 영문 상태로 전환하거나 일반 앱에서는 전혀 문제가 없습니다.
- **근본 원인**: `fcitx5`는 기본적으로 **인라인 사전 편집(Preedit)**을 활성화해 아직 확정하지 않은 병음을 대상 앱의 입력 필드 안에 직접 렌더링합니다. Chrome / Chromium 주소창은 자체 자동 완성 및 선택 영역 하이라이트 메커니즘을 갖고 있어 Preedit 프로토콜이 켜져 있으면 입력 필드의 포커스·선택 이벤트와 경쟁 상태(race condition)가 발생하고, 그 결과 `Ctrl+C` 조합 키를 입력기 프론트엔드가 삼켜 버려 브라우저 복사 동작까지 전달되지 않습니다.
- **해결책**: `~/.config/fcitx5/config`의 `[Behavior]` 섹션에서 기본 Preedit를 끕니다(임시 디버깅이 필요할 때를 대비해 `TogglePreedit=Control+Alt+P`는 남겨 둡니다).

```ini
[Behavior]
PreeditEnabledByDefault=False
```

저장 후 입력기 설정을 다시 로드합니다. 설정 변경 전에 이미 Chrome을 실행해 둔 상태라면 `fcitx5` 데몬을 한 번 완전히 재시작해 IM 클라이언트가 다시 핸드셰이크하도록 만드는 것이 확실합니다.

```bash
fcitx5-remote -r
# 이미 열려 있던 Chrome 창에 이전 상태가 남아 있다면 아래 한 줄로 fcitx5 재시작:
fcitx5 -dr
```

- **검증**: Chrome 주소창으로 돌아가 임의의 전체 URL을 선택한 뒤 `Ctrl+L` → `Ctrl+C` → 붙여넣기를 5회 연속 테스트합니다. 이어서 `Control+space`로 중문 입력으로 전환해 입력해 보면 후보 창은 커서 아래에 그대로 정상 표시되며(병음이 주소창 내부 대신 후보 창 상단에 표시될 뿐) `Ctrl+C` 키 유실이 완전히 사라집니다.

### 트러블슈팅 4: `Win+D` (`Super+d`) 바탕화면 보기 먹통

- **증상**: Windows나 macOS에서 Ubuntu로 넘어왔거나 입력기 및 창 단축키를 손본 직후, 습관처럼 `Win+D`를 눌러 모든 창을 한 번에 내리고 바탕화면을 보려 해도 화면이 전혀 반응하지 않습니다.
- **근본 원인**: GNOME의 바탕화면 보기 단축키는 `org.gnome.desktop.wm.keybindings`의 `show-desktop` 키로 제어됩니다. Ubuntu 기본값에는 `<Primary><Alt>d`(`Ctrl+Alt+D`)만 등록되어 있거나, 데스크톱·단축키 설정을 변경하는 과정에서 `<Super>d`가 누락되거나 다른 바인딩과 충돌한 경우가 많습니다.
- **해결책**: 먼저 현재 바인딩 값을 확인한 뒤 `<Super>d`와 기존 `<Primary><Alt>d`, `<Primary><Super>d`를 한 번에 모두 등록합니다.

```bash
# 현재 키 바인딩 확인
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# Win+D와 자주 쓰는 대체 조합을 한 번에 보완
gsettings set org.gnome.desktop.wm.keybindings show-desktop "['<Super>d', '<Primary><Alt>d', '<Primary><Super>d']"
```

이 구성은 앞서 설정한 `fcitx5`의 `TriggerKeys=Control+space`와 경계가 깔끔하게 분리됩니다.
- **입력 언어 전환**: `Ctrl+Space`
- **바탕화면 보기 / 창 복원**: `Win+D` (`Super+d`)
- 서로 키를 빼앗지 않아 보지 않고 눌러도 오작동이 없습니다.

- **검증**: 다시 `gsettings get org.gnome.desktop.wm.keybindings show-desktop`을 실행해 출력에 `'<Super>d'`가 포함되었는지 확인하고, 실제로 `Win+D`를 두 번 눌러 모든 창이 즉시 최소화되었다가 원상 복구되는지 확인합니다.

---

## 7. 본편 롤백 방법 및 다음 편 예고

전체 시리즈의 「모든 변경 사항은 원클릭으로 롤백 가능해야 한다」는 원칙에 따라, 이번 편의 모든 변경은 사용자 디렉터리에만 기록되므로 복원 비용이 매우 낮습니다.

```bash
# 1. fontconfig 강제 바인딩 롤백 (또는 백업 파일로 덮어쓰기 복원)
mv ~/.config/fontconfig/fonts.conf ~/.config/fontconfig/fonts.conf.bak
fc-cache -fv

# 2. GNOME 폰트, 렌더링 및 바탕화면 보기 단축키를 배포판 기본값으로 롤백
gsettings reset org.gnome.desktop.interface font-name
gsettings reset org.gnome.desktop.interface document-font-name
gsettings reset org.gnome.desktop.interface monospace-font-name
gsettings reset org.gnome.desktop.wm.preferences titlebar-font
gsettings reset org.gnome.desktop.interface font-antialiasing
gsettings reset org.gnome.desktop.interface font-hinting
gsettings reset org.gnome.desktop.wm.keybindings show-desktop

# 3. fcitx5 설정 롤백 (수정 전 1편 가이드대로 디렉터리 백업을 해둔 경우)
# cp -a ~/.local/share/desktop-theme-backup-<timestamp>/fcitx5/* ~/.config/fcitx5/
# fcitx5-remote -r
```

폰트 렌더링, 입력기, 핵심 단축키까지 깔끔하게 정리되면 일상적인 텍스트 입력 기반은 완전히 탄탄해집니다. 하지만 이 상태에서 터미널의 `ls`/`cat`/시스템 모니터를 실행하거나 Qt5 앱, VS Code / Cursor, Chrome 브라우저를 열어 보면 여전히 생태계마다 배색과 스타일이 제각각 따로 노는 모습을 보게 됩니다.

다음 편에서는 개발 도구 체인 전체를 하나로 꿰뚫습니다: **[툴킷 간 이질감 해소: 터미널 CLI 도구, Qt5, VS Code/Cursor 및 Chrome 다크 통합](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)**. 터미널 CLI, Qt5, 에디터, 브라우저까지 모두 같은 시각 체계로 정렬합니다.

---

## 시리즈 내비게이션

| 번호 | 제목 | 핵심 내용 |
| :-: | :--- | :--- |
| `#0` | [Ubuntu 개발 워크스테이션 구축 · 목차](/ko/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 풀체인 아키텍처, 듀얼 머신 실측 기준선 및 읽기 로드맵 |
| `#1` | [Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드](/ko/2026/04/02/linux-tools/gnome-setup/) | 기본 입문: GNOME 확장 설치, 창 동작 습관 및 X11/Wayland 선택 |
| `#2` | [Ubuntu GNOME 다크 반투명 유리 데스크톱 프레임워크와 듀얼 파일 관리자 투명도 통일 트러블슈팅 (22.04 / 24.04)](/ko/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent 테마, XML 주야간 배경화면, Blur my Shell 크로스 버전 튜닝 및 X11 색 깊이 트러블슈팅 |
| **`#3` (현재 편)** | **Ubuntu 폰트 렌더링, fontconfig 강제 바인딩, fcitx5 커스터마이징 및 단축키 트러블슈팅** | **3종 폰트 체계, `binding="strong"`, 폰트 크기 튜닝, 듀얼 머신 동기화, `fcitx5` 및 Chrome / `Win+D` 트러블슈팅** |
| `#4` | [툴킷 간 이질감 해소: 터미널 CLI 도구, Qt5, VS Code/Cursor 및 Chrome 다크 통합](/ko/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | `eza`/`bat`/`btop`/`fastfetch`, `qt5ct` 21색 팔레트, 에디터 및 Chrome 자동화 스크립트 |
| `#5` | [전원 버튼부터 잠금 화면까지 풀체인 완결 루프: GRUB, Plymouth, GDM 무손실 커스터마이징과 원클릭 롤백](/ko/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | 1080p baseline JPEG 함정 회피, `update-alternatives` 무손실 GDM, 잠금 화면 연계 및 전역 롤백 매트릭스 |
| `#6` | [Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/) | 터미널 개발 환경: vimplus + coc.nvim + clangd 및 Markdown 미리보기 |
| `#7` | [Neovim 전환 없이 비침습적으로 클래식 Vim 9 + vimplus를 모던 다크 반투명 유리 에디터로 개조하기](/ko/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 투명 배경, 둥근 단색 팝업, 캡슐형 상태 표시줄 및 대용량 파일 프리징 방지 |
| `#8` | [Ubuntu 핵심 개발 소프트웨어 풀체인 커스터마이징 및 생산성 정렬: VS Code / Cursor / tmux / Git Delta / fzf / Typora 올인원 실전](/ko/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 세부 다듬기, 무플러그인 tmux 캡슐형 상태 바, delta/fzf/fd/zoxide 생산성 체인 및 Typora/Guake/gedit 마무리 통일 |
