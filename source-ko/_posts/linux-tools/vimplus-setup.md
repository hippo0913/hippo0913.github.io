---
title: Ubuntu vimplus 설치 및 설정 가이드
date: 2026-04-01 15:30:00
updated: 2026-11-30 21:35:00
tags:
  - Linux 환경
categories:
  - Linux 도구
series: ubuntu-gnome
series_index: 6
description: Ubuntu 환경에서 vimplus를 기반으로 Vim C/C++ 개발 환경을 구축하고 커스터마이징하는 가이드입니다. 기본 YCM을 coc.nvim + clangd로 교체하고 markdown-preview.nvim과 glow를 연동하며, 의존성 설치부터 커스텀 설정, 시행착오 해결, 검증 체크리스트까지 정리했습니다.
cover: /img/covers/linux-tools.webp
---

> hippo: Vim으로 C/C++ 개발을 하고 싶지만 플러그인을 처음부터 하나씩 설정하기는 번거로우신가요? `vimplus`를 기반으로 두고 자동 완성 엔진을 더 가벼운 `coc.nvim + clangd`로 교체한 뒤, Markdown 미리보기 기능까지 함께 구성해 보았습니다. 이 글에서는 전체 설치 및 커스터마이징 과정을 정리합니다.

---

## 1. vimplus란 무엇인가

[vimplus](https://github.com/chxuan/vimplus)는 chxuan이 개발한 원클릭 Vim C/C++ 설정 프레임워크로, NERDTree(파일 트리 탐색기), LeaderF(퍼지 검색), Tagbar(심볼 아웃라인) 같은 기본 플러그인이 사전 설치되어 있습니다.

> **참고 (업스트림 원본과의 차이점)**: 업스트림 `chxuan/vimplus`는 오랫동안 활발한 유지보수가 중단된 상태이며, **원본의 기본 자동 완성 엔진은 YouCompleteMe(YCM)**로 `coc.nvim`이나 Markdown 미리보기 플러그인은 기본 포함되어 있지 않습니다. 이 글에서는 **vimplus의 기본 프레임워크와 키 바인딩 구조만 활용**하고, `~/.vimrc.custom.plugins`와 `~/.vimrc.custom.config`를 통해 **`coc.nvim` + `clangd`** 및 **`markdown-preview.nvim` + `glow`**를 연동합니다. 이를 통해 최신 Ubuntu 환경에서 YCM을 컴파일할 때 발생하는 수많은 의존성 문제를 피할 수 있습니다.

이 글에서는 의존성 설치, 프레임워크 클론, 커스텀 플러그인 설정부터 최종 검증까지 전체 과정을 다루며, 실제 사용 중 겪었던 시행착오와 해결 방법도 함께 정리합니다.

<!-- more -->

---

## 2. 시스템 의존성 설치

먼저 기본 의존성 패키지를 설치합니다. 이는 vimplus와 관련 플러그인 실행에 필수적인 패키지들입니다.

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim terminator
```

각 의존성 패키지의 용도는 다음과 같습니다.

| 패키지명 | 용도 |
|---|---|
| build-essential | 컴파일 도구 체인(gcc, make 등). 일부 Vim 플러그인의 로컬 컴파일에 필요 |
| cmake | 빌드 시스템. C/C++ 프로젝트 빌드 및 로컬 컴파일이 필요한 일부 Vim 플러그인에서 의존 |
| python3-dev | Python 개발 헤더 파일. 일부 플러그인 컴파일 시 필요 |
| fontconfig | 폰트 관리 도구. Nerd Font 설치 후 폰트 캐시 갱신에 사용 |
| universal-ctags | 코드 심볼 인덱싱 엔진. tagbar 플러그인이 함수/변수 목록을 생성할 때 의존 |
| ack-grep | 코드 검색 도구. LeaderF 등 플러그인이 프로젝트 단위 검색을 수행할 때 호출 |
| git | 버전 관리 도구. vimplus 플러그인은 git으로 관리 |
| vim | 에디터 본체 |
| terminator | 터미널 에뮬레이터(선택 사항이지만 기본 터미널 대체용으로 권장) |

---

## 3. Node.js, yarn, clangd, glow 설치

vimplus의 핵심 플러그인 몇 가지는 추가 런타임 의존성이 필요합니다.

```bash
# 安装 Node.js v22 LTS（通过 NodeSource）
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 安装 yarn（markdown-preview.nvim 插件依赖它构建）
sudo npm install -g yarn

# 安装 clangd（C/C++ 语言服务器，提供智能补全、跳转、诊断）
sudo apt install -y clangd

# 安装 glow（终端 Markdown 渲染器，,mp 和 ,mv 快捷键依赖）
sudo snap install glow
```

설치를 마친 뒤 각 도구의 버전을 확인합니다.

```bash
node --version    # 应该是 v22.x
yarn --version    # 1.x 或 4.x 均可
clangd --version  # 任意版本即可
glow --version    # 任意版本即可
```

---

## 4. vimplus 설치

### 4.1 원클릭 설치 스크립트 실행

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

설치 스크립트는 다음 작업을 자동으로 수행합니다.
- `~/.vimplus` 디렉터리에 플러그인 설정 생성
- `~/.vimrc` 심볼릭 링크를 생성하여 `~/.vimplus/.vimrc` 연결
- `.vimrc.custom.config`와 `.vimrc.custom.plugins` 두 개의 커스텀 설정 파일 생성

스크립트 실행이 끝나면 Vim의 플러그인 관리 프레임워크 구성이 완료됩니다. 이제 플러그인 본체를 설치할 차례입니다.

### 4.2 커스텀 설정에 coc.nvim 및 Markdown 미리보기 플러그인 선언

원본 `vimplus`에는 `coc.nvim`과 `markdown-preview.nvim`이 포함되어 있지 않으므로, 설치 스크립트가 생성한 커스텀 설정 파일에 명시적으로 선언해야 합니다.

```vim
" 追加到 ~/.vimrc.custom.plugins
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
```

원본에 포함된 YouCompleteMe를 사용하지 않으려면(시간이 오래 걸리는 로컬 C++ 컴파일 생략), `~/.vimrc.custom.plugins`에 `UnPlug 'ycm-core/YouCompleteMe'`를 추가해 비활성화할 수 있습니다(또는 `~/.vimplus/.vimrc`에서 YCM 관련 줄을 직접 주석 처리합니다).

이와 함께 `~/.vimrc.custom.config`에 `,mp`(브라우저 미리보기), `,mv`(터미널 `glow` 렌더링), 그리고 `coc.nvim` 탐색 단축키를 바인딩합니다.

```vim
" 追加到 ~/.vimrc.custom.config
" coc.nvim 常用跳转（gd 跳转定义、gr 查看引用）
nmap <silent> gd <Plug>(coc-definition)
nmap <silent> gr <Plug>(coc-references)

" Markdown 预览快捷键（默认 leader 为逗号 ,）
nnoremap <leader>mp :MarkdownPreview<CR>
nnoremap <leader>mv :!glow %<CR>
```

### 4.3 Vim 플러그인 설치

```bash
# 批量安装所有插件
vim -c "PlugInstall" -c "q" -c "q"
```

이 명령어를 실행하면 Vim이 열리면서 `:PlugInstall`을 자동 수행하여 `.vimrc`와 `.vimrc.custom.plugins`에 선언된 모든 플러그인을 설치한 뒤 자동으로 종료합니다.

### 4.4 Nerd Font 설치

vimplus는 Nerd Font(프로그래밍 아이콘이 패치된 고정폭 폰트)를 사용합니다. 사용자 폰트 디렉터리에 설치합니다.

```bash
# 安装 Nerd Font 到用户字体目录
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

설치 후 터미널 환경 설정에서 폰트를 `Droid Sans Mono Nerd Font`로 변경합니다. 설정하지 않으면 파일 트리와 상태 표시줄의 아이콘이 네모 박스로 깨져 보입니다.

---

## 5. coc.nvim 설정

[coc.nvim](https://github.com/neoclide/coc.nvim)은 Vim용 LSP(Language Server Protocol, 에디터와 언어 서버를 연결하는 표준 프로토콜) 클라이언트입니다. clangd와 연동하여 C/C++의 지능형 자동 완성, 정의로 이동, 실시간 진단 등의 기능을 제공합니다.

먼저 coc 설정 파일을 생성합니다(설치 스크립트가 자동으로 생성하지 않은 경우).

```bash
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

이어서 Vim에서 `coc-clangd` 확장을 설치합니다(`-sync` 옵션을 지정하여 설치가 완료된 후 종료되도록 합니다).

```bash
# 打开任意文件，同步安装 coc-clangd 后退出
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

설치가 완료되면 C/C++ 파일을 열어 clangd가 정상 동작하는지 확인합니다.

```bash
vim test.c
# 在 Vim 中输入 :CocInfo 查看 coc 状态
# 输入 :CocCommand clangd.workspace.diagnostic 检查 clangd 连接
```

---

## 6. 시행착오 및 해결 방법

### 6.1 markdown-preview.nvim에서 yarn 오류 발생

`PlugInstall`로 markdown-preview.nvim을 설치할 때 다음과 같은 오류가 발생할 가능성이 높습니다.

```text
yarn install v1.22.x
error An unexpected error occurred
```

이 플러그인은 설치 후 yarn으로 수동 빌드해야 하기 때문입니다. 다음과 같이 해결할 수 있습니다.

```bash
# 手动进入插件目录执行 yarn install
cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
```

빌드가 완료되면 `,mp` 단축키를 누르거나 Vim에서 `:MarkdownPreview`를 입력해 브라우저에서 Markdown 파일을 미리 볼 수 있습니다.

### 6.2 폰트가 적용되지 않는 문제

Nerd Font를 설치하고 터미널 설정에서 폰트를 선택했는데도 아이콘이 여전히 네모 박스로 표시된다면 다음 두 가지를 확인해야 합니다.

1. `fc-cache -vf ~/.local/share/fonts`를 실행했는지 확인합니다(폰트 캐시 갱신).
2. **터미널을 완전히 닫았다가 다시 실행합니다**(터미널은 시작 시점에 폰트를 로드하므로 실행 도중 설정을 바꿔도 즉시 반영되지 않습니다).

---

## 7. 검증 체크리스트

설치를 마친 뒤 C/C++ 파일을 열어 각 항목이 정상 동작하는지 순서대로 검증합니다.

| 기능 | 단축키/명령어 | 기대 결과 |
|---|---|---|
| 파일 트리 | `,n` | 왼쪽에 NERDTree 파일 탐색기 열림 |
| 파일 퍼지 검색 | `,f` | LeaderF 파일 검색 창 표시 |
| 코드 자동 완성 | 코드 입력 시 자동 트리거 | 자동 완성 메뉴가 뜨며 함수/변수 후보 표시 |
| 정의로 이동 | `gd` | 커서가 함수/변수의 정의 위치로 이동 |
| 참조 조회 | `gr` | 현재 심볼의 모든 참조 위치 표시 |
| 실시간 진단 | 오류가 있는 파일 열기 | 오류 위치에 빨간 물결 밑줄 표시 |
| Tagbar | `,t` | 오른쪽에 코드 심볼 목록(함수, 변수, 매크로) 열림 |
| Markdown 미리보기 | `,mp` | 브라우저에서 Markdown 실시간 미리보기 열림 |
| 터미널 Markdown | `,mv` | 터미널 내부에서 glow로 Markdown 렌더링 |
| 멀티 커서 편집 | `Ctrl+n` 선택 → `c` 수정 | 멀티 커서 동시 편집 지원 |

위 기능이 모두 정상 동작한다면 개발 환경 구축이 완료된 것입니다.

---

## 8. 다른 언어 지원 확장

다른 언어를 추가로 지원하고 싶다면 해당하는 coc 확장만 설치하면 됩니다.

| 확장명 | 언어 | 설치 명령어 |
|---|---|---|
| coc-pyright | Python | `:CocInstall coc-pyright` |
| coc-json | JSON | `:CocInstall coc-json` |
| coc-html | HTML | `:CocInstall coc-html` |
| coc-css | CSS | `:CocInstall coc-css` |
| coc-sh | Bash | `:CocInstall coc-sh` |

---

## 9. 백업 및 마이그레이션

설정을 마친 뒤 아래 파일들을 백업해 두면 새 머신에서도 빠르게 동일한 환경을 복원할 수 있습니다.

```bash
# 打包 vimplus 主目录
tar czf vimplus-backup.tar.gz -C ~ .vimplus

# 备份自定义配置和 coc 配置
cp ~/.vimrc.custom.config ~/vimplus-custom-config.backup
cp ~/.vimrc.custom.plugins ~/vimplus-custom-plugins.backup
cp ~/.vim/coc-settings.json ~/coc-settings.backup
```

복원할 때는 압축을 풀고 심볼릭 링크를 다시 연결해 주면 됩니다.

```bash
tar xzf vimplus-backup.tar.gz -C ~
rm -f ~/.vimrc && ln -s ~/.vimplus/.vimrc ~/.vimrc
cp ~/vimplus-custom-plugins.backup ~/.vimrc.custom.plugins
cp ~/vimplus-custom-config.backup ~/.vimrc.custom.config
mkdir -p ~/.vim
ln -sf ~/.vimplus/colors ~/.vim/colors
ln -sf ~/.vimplus/ftplugin ~/.vim/ftplugin
ln -sf ~/.vimplus/autoload ~/.vim/autoload
cp ~/coc-settings.backup ~/.vim/coc-settings.json
vim -c "PlugInstall" -c "q" -c "q"
```

---

*최종 업데이트: 2026-11-30*
