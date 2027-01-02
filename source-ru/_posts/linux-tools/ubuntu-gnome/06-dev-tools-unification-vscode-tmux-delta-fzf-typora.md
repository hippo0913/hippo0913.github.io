---
title: "Инструменты Ubuntu: VS Code, Cursor, tmux, delta, fzf, Typora"
date: 2026-12-04 11:05:00
updated: 2026-12-04 14:15:00
tags:
  - Среда Linux
categories:
  - Инструменты Linux
series: ubuntu-gnome
series_index: 8
description: "Единый стиль Catppuccin Mocha в Ubuntu 22.04/24.04: доводка VS Code и Cursor, нативный tmux без плагинов, git-delta, fzf, fd, zoxide и Typora/Guake/gedit."
cover: /img/ubuntu-gnome/06-devtools-cover.webp
---

В [4-й статье](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) мы собрали базу рабочего стола и CLI, а в [7-й](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) довели классический Vim 9 + `vimplus` до тёмного матового стекла. Но за полноценный рабочий день быстро становится видно, где ещё остались швы — в **ежедневных инструментах разработки**:

- В VS Code и Cursor тема уже стоит, но строкам тесно, точки пробелов рябят в глазах, а `clangd` и форматирование в двух редакторах настроены по-разному;
- Внутри `tmux` у Vim 9 внезапно пропадают 24-bit TrueColor и волнистые линии диагностики LSP, а копирование в буфер обмена между локальным X11 и SSH работает через раз;
- `git diff` выводит скучные красно-зелёные полосы, а поиск файлов и переход по проектам всё ещё идут через ручные `find` и `cd`;
- Стоит открыть Typora, вытянуть выпадающий терминал Guake или глянуть конфиг в gedit — и визуальное единство тут же рушится.

В этой статье соберём все четыре блока в единую систему серии: **`Catppuccin Mocha` + `Fluent-round-Dark` + синий акцент `#89b4fa` + `Inter` / `HarmonyOS Sans SC` / `Sarasa Term SC Nerd`**. Все конфигурации проверены на **Ubuntu 22.04 LTS (Vim 9.2 / tmux 3.2a)** и **Ubuntu 24.04 LTS (Vim 9.1 / tmux 3.4)**.

Краткая карта изменений:

| Модуль | Инструменты | Что настраиваем | Куда пишется |
| :--- | :--- | :--- | :--- |
| **Доводка IDE** | VS Code / Cursor | Скоуп-подсветка темы, комфортный интерлиньяж 2:1, защита больших файлов, GPU терминала, общий `clangd` | `~/.config/{Code,Cursor}/User/settings.json` |
| **Нативный мультиплексор** | `tmux` (3.2a / 3.4) | Капсульная панель Catppuccin Mocha без плагинов, проброс TrueColor + undercurl, двойной буфер `xclip` / OSC 52 | `~/.tmux.conf` |
| **Цепочка Git и поиска** | `delta` / `fzf` / `fd` / `zoxide` / `bat` | Статические бинарники без `sudo`, `git diff` в Catppuccin, предпросмотр по `Ctrl+T`/`Alt+C`, быстрый переход `z` | `~/.local/bin/`, `~/.gitconfig`, `~/.zshrc`, `~/.config/bat/config` |
| **Лёгкие утилиты** | Typora / Guake / gedit | Тема Catppuccin Mocha + триада системных шрифтов + 18-цветная 16-bit палитра + стиль GtkSourceView | `~/.config/Typora/`, `dconf`, `~/.local/share/gtksourceview-4/styles/` |

<!-- more -->

---

## 1. VS Code и Cursor: доводка деталей и единый C/C++ стек

После установки `Catppuccin Mocha` и `Material Icon Theme` из 4-й статьи синхронизируем этот блок настроек в `~/.config/Code/User/settings.json` и `~/.config/Cursor/User/settings.json`, чтобы выровнять типографику и поведение `clangd` в обоих редакторах:

```jsonc
{
  // 1. Тема и подсветка строки со скоупом "[Catppuccin Mocha]", чтобы не мешать другим темам
  "workbench.colorTheme": "Catppuccin Mocha",
  "workbench.iconTheme": "material-icon-theme",
  "catppuccin.accentColor": "blue",
  "workbench.colorCustomizations": {
    "[Catppuccin Mocha]": {
      "editor.lineHighlightBackground": "#31324488",
      "editor.lineHighlightBorder": "#45475a66"
    }
  },

  // 2. Типографика, плавный курсор и защита больших файлов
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

  // 3. Производительность и минимальный контраст встроенного терминала
  "terminal.integrated.fontFamily": "'Sarasa Term SC Nerd', monospace",
  "terminal.integrated.gpuAcceleration": "on",
  "terminal.integrated.minimumContrastRatio": 4.5,

  // 4. Тёмный предпросмотр Markdown (если установлен Markdown Preview Enhanced)
  "markdown-preview-enhanced.previewTheme": "github-dark.css",

  // 5. Единый C/C++ на clangd + clang-format (отключаем движок C_Cpp, чтобы не дублировать ошибки)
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

Ключевые мелочи, которые сразу ощущаются в работе:
- **`editor.lineHeight: 1.5` + `fontSize: 16`**: даёт достаточно воздуха для пропорций `Sarasa Term SC Nerd` — длинные функции читаются заметно легче;
- **`editor.renderWhitespace: "boundary"`**: убирает визуальный шум от одиночных пробелов между словами, сохраняя отображение отступов и хвостовых пробелов;
- **Фоновое изображение (опционально)**: если используете расширение с подложкой, указывайте только **локальный путь** и `"opacity": 0.1`, чтобы не портить контраст кода и не зависеть от внешних ссылок.

**Результат (скоуп-подсветка Catppuccin Mocha + лигатуры `Sarasa Term SC Nerd` с `lineHeight: 1.5` + `boundary`-пробелы + семантическая подсветка и Inlay Hints от `clangd`)**:

![VS Code с доработанной темой Catppuccin Mocha, лигатурами Sarasa и семантической подсветкой clangd](/img/ubuntu-gnome/06-devtools-vscode-refine.webp)

**Быстрая проверка**: откройте C++-проект и убедитесь, что в нижней строке статуса активен именно `clangd` без дублей диагностики от `C/C++`, а на крупном логе или JSON сверху включается оптимизация больших файлов без просадки FPS.

---

## 2. `tmux`: капсульная панель Catppuccin Mocha без плагинов и сквозной TrueColor

Ради красивой строки состояния в `tmux` часто ставят TPM и пачку shell-плагинов, которые плодят лишние процессы на каждое обновление статуса. На деле одного чистого `~/.tmux.conf` (без плагинов, нулевой оверхед на старт, совместимость с **tmux 3.2a и 3.4**) хватает для **капсульной строки Catppuccin Mocha, проброса TrueColor + волнистых подчёркиваний в Vim 9 и двойного буфера обмена (X11 + SSH)**:

```tmux
# ~/.tmux.conf (нативная схема без плагинов, совместима с tmux 3.2a / 3.4)

# ─── Префикс ───────────────────────────────────────────────────
set -g prefix C-b
bind C-b send-prefix

# ─── База и проброс TrueColor / undercurl (для Vim 9 + coc.nvim внутри tmux) ───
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

# ─── Удобные сплиты и переключение панелей без префикса ───────
bind r source-file ~/.tmux.conf \; display "Конфиг tmux перезагружен"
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

# ─── Режим копирования и двойной буфер (xclip в X11, OSC 52 в SSH без $DISPLAY) ───
setw -g mode-keys vi
set -g set-clipboard on
bind -T copy-mode-vi v send-keys -X begin-selection
if-shell "command -v xclip >/dev/null 2>&1 && [ -n \"\$DISPLAY\" ]" \
  "bind -T copy-mode-vi y send-keys -X copy-pipe-and-cancel 'xclip -in -selection clipboard'" \
  "bind -T copy-mode-vi y send-keys -X copy-selection-and-cancel"

# ─── Капсульная панель Catppuccin Mocha (при Ctrl+B левая капсула меняет цвет на #fab387) ───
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

# ─── Границы панелей и строка сообщений ────────────────────────
set -g pane-border-style "fg=#313244"
set -g pane-active-border-style "fg=#89b4fa"
set -g message-style "bg=#313244,fg=#89b4fa,bold"
set -g message-command-style "bg=#313244,fg=#fab387,bold"
setw -g mode-style "bg=#45475a,fg=#cdd6f4,bold"
```

> **Примечание**: для капсул (``/``) и иконок нужен шрифт Nerd Font v3 (`Sarasa Term SC Nerd`). Для локального буфера X11 установите `xclip` (`sudo apt install -y xclip`); на удалённых SSH-хостах без `$DISPLAY` копирование автоматически пойдёт через OSC 52.

**Результат (слева — цветной `git-delta`, справа — `bat` в Catppuccin Mocha + дерево `eza`, снизу — нативная капсульная строка `tmux`)**:

![Нативная капсульная панель tmux без плагинов, diff через git-delta и сплит с bat и eza](/img/ubuntu-gnome/06-devtools-tmux-delta.webp)

**Быстрая проверка**:

```bash
# Перезагрузить конфиг (или в tmux нажать Ctrl+B, затем r)
tmux source-file ~/.tmux.conf

# Проверить в tmux проброс 24-bit TrueColor и красной волнистой линии (undercurl)
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

Должна отобразиться надпись `Curly Undercurl OK` с красным волнистым подчёркиванием, а при нажатии `Ctrl+B` синяя капсула сессии в левом нижнем углу сменится на персиковую `#fab387`.

---

## 3. Цепочка Git и современного терминального поиска (`delta` + `fzf` + `fd` + `zoxide` + `bat`)

Версии этих утилит в стандартных репозиториях `apt` Ubuntu 22.04 / 24.04 сильно устарели (в старом `fzf` нет даже флага `fzf --zsh`). Ставим **статические бинарники в `~/.local/bin/`** — без `sudo`, без мусора в системе и с одинаковым поведением на обоих LTS.

### 1. Установка бинарников без `sudo` и единая тема `bat`

На стенде проверены версии `delta 0.23.0`, `fzf 0.75.0`, `fd 10.5.2`, `zoxide 0.11.0`, `bat 0.27.0`. Убедитесь, что `~/.local/bin` стоит в начале `PATH`, распакуйте релизы `x86_64-unknown-linux-musl` (`linux_amd64` для `fzf`) в `~/.local/bin/` и настройте общую палитру:

```bash
mkdir -p ~/.local/bin ~/.config/delta ~/.config/bat

# Скачать официальную палитру Catppuccin для delta
curl -fsSL https://raw.githubusercontent.com/catppuccin/delta/main/catppuccin.gitconfig \
  -o ~/.config/delta/catppuccin.gitconfig

# Перевести bat на встроенную тему Catppuccin Mocha (в тон syntax-theme у delta)
cat > ~/.config/bat/config << 'EOF'
# Modern dark bat configuration
--theme="Catppuccin Mocha"
--style="numbers,changes,header"
--italic-text=always
EOF
```

Проверяем версии:

```bash
delta --version && fzf --version && fd --version && zoxide --version && bat --version
```

### 2. Подключение `git-delta` в `~/.gitconfig`

Добавьте следующие секции в `~/.gitconfig` (заодно включаем удобный формат конфликтов `zdiff3` и подсветку перенесённых блоков):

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

> Флаг `navigate = true` позволяет в длинных `git diff` и `git log -p` прыгать между файлами и чанками клавишами `n` и `N`.

### 3. Связка `fzf` + `fd` + `bat` + `eza` + `zoxide` в `~/.zshrc`

Добавьте этот блок в конец `~/.zshrc` (каждая утилита обёрнута в `command -v`, поэтому оболочка стартует без ошибок даже при частичной установке):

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
  # Удаляем возможный старый alias z='zshz 2>&1' из Oh-My-Zsh, чтобы не перекрывал функцию zoxide
  unalias z 2>/dev/null
  eval "$(zoxide init zsh)"
fi
# <<< modern-cli-efficiency <<<
```

Сразу появляются четыре быстрые привычки:
- **`Ctrl+T`** — мгновенный нечёткий поиск файлов через `fd` (без `.git`) с живым предпросмотром кода в `bat` (Catppuccin Mocha);
- **`Alt+C`** — поиск подкаталогов с деревом предпросмотра через `eza --tree` и мгновенным переходом по `Enter`;
- **`Ctrl+R`** — поиск по всей истории команд Zsh в скруглённом тёмном окне;
- **`z <часть-имени>` / `zi`** — прыжок в частые каталоги проектов (`zi` открывает интерактивный выбор в `fzf`).

**Результат (скруглённое окно `fzf` в Catppuccin Mocha + поиск `fd` + подсветка `bat`)**:

![Окно fzf в теме Catppuccin Mocha с фильтрацией fd и предпросмотром кода через bat](/img/ubuntu-gnome/06-devtools-fzf-preview.webp)

**Быстрая проверка**:

```bash
source ~/.zshrc
# Убедиться, что z — это функция zoxide (ожидается "z: function", а не alias)
whence -w z
# Проверить работу delta в любом репозитории с изменениями
git diff
```

---

## 4. Финальный штрих для настольных утилит (Typora / Guake / gedit)

Подтянем под ту же палитру и триаду шрифтов последние три часто открываемых инструмента, чтобы нигде не проскакивал слепящий белый фон.

### 1. Typora: Catppuccin Mocha + системные шрифты

1. Скачайте `catppuccin-mocha.css` и `catppuccin/{catppuccin-base,mocha}.css` из [stephanlamoureux/typora-catppuccin](https://github.com/stephanlamoureux/typora-catppuccin) в `~/.config/Typora/themes/`;
2. Допишите в конец `~/.config/Typora/themes/catppuccin-mocha.css` переопределение системных шрифтов:

```css
@import url('./catppuccin/catppuccin-base.css');
@import url('./catppuccin/mocha.css');

/* Выравнивание с системными шрифтами: Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd */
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

3. Обновите блок `defaultFontFamily` в `~/.config/Typora/conf/conf.user.json`:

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

4. Перезапустите Typora и выберите в меню **Темы → Catppuccin Mocha**.

**Результат (Typora в Catppuccin Mocha со шрифтами `Inter` / `HarmonyOS Sans SC` в тексте и `Sarasa Term SC Nerd` в блоках кода)**:

![Typora в тёмной теме Catppuccin Mocha с системной триадой шрифтов](/img/ubuntu-gnome/06-devtools-typora-mocha.webp)

### 2. Guake (выпадающий терминал): тема и 18-цветная палитра через `dconf`

Guake хранит 18 цветов (16 ANSI + текст `#cdd6f4` + фон `#1e1e2e`) в 16-битном hex-формате GTK. Применяем всё разом:

```bash
dconf write /apps/guake/general/gtk-theme-name "'Fluent-round-Dark'"
dconf write /apps/guake/general/use-default-font false
dconf write /apps/guake/style/background/transparency 77
dconf write /apps/guake/style/font/style "'Sarasa Term SC Nerd 13'"
dconf write /apps/guake/style/font/palette-name "'Catppuccin Mocha'"
dconf write /apps/guake/style/font/palette "'#454547475A5A:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#BABAC2C2DEDE:#58585B5B7070:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#A6A6ADADC8C8:#CDCDD6D6F4F4:#1E1E1E1E2E2E'"
```

Проверка: `dconf dump /apps/guake/style/` должен показать `palette-name='Catppuccin Mocha'` и `style='Sarasa Term SC Nerd 13'`.

### 3. gedit (лёгкий редактор): схема GtkSourceView 4 Catppuccin

Ставим официальную схему `catppuccin/gedit` и моноширинный шрифт:

```bash
mkdir -p ~/.local/share/gtksourceview-4/styles
curl -fsSL https://raw.githubusercontent.com/catppuccin/gedit/main/themes/catppuccin-mocha.xml \
  -o ~/.local/share/gtksourceview-4/styles/catppuccin-mocha.xml

dconf write /org/gnome/gedit/preferences/editor/use-default-font false
dconf write /org/gnome/gedit/preferences/editor/editor-font "'Sarasa Term SC Nerd 13'"
dconf write /org/gnome/gedit/preferences/editor/scheme "'catppuccin-mocha'"
```

Проверка: `dconf dump /org/gnome/gedit/preferences/editor/` должен показать `scheme='catppuccin-mocha'` и `editor-font='Sarasa Term SC Nerd 13'`.

### 4. Важное дополнение: две родственные проблемы контрастности под полупрозрачной темой GTK3 (`Fluent-round-Dark`)

С полупрозрачными темами GTK3 вроде `Fluent-round-Dark` два графических приложения сталкиваются с похожими сбоями рендеринга — лучше сразу учесть их заранее:

1. **Просвечивающий gedit / GNOME Text Editor и разные каталоги схем**
   - **Причина**: в апстримном XML `catppuccin/gedit` может не хватать атрибута `version="1.0"`, из-за чего `libgtksourceview-4` в Ubuntu 22.04 молча отклоняет схему и откатывается к светлой `classic`; в паре с полупрозрачным `textview` темы `Fluent-round-Dark` область редактирования начинает просвечивать, а текущая строка слепит белым.
   - **Отличия каталогов 22.04 и 24.04**:
     - Ubuntu 22.04 (gedit 41): XML с `version="1.0"` кладётся в `~/.local/share/gtksourceview-4/styles/`;
     - Ubuntu 24.04 (gedit 46 + GNOME Text Editor): gedit 46 использует `libgedit-gtksourceview-300`, поэтому путь — `~/.local/share/libgedit-gtksourceview-300/styles/`; для `gnome-text-editor` нужен XML с `kind="dark" version="1.0"` в `~/.local/share/gtksourceview-5/styles/`.
   - **Страховка плотным фоном**: добавьте в `~/.config/gtk-3.0/gtk.css` непрозрачный фон `#1e1e2e` для `window.gedit-window` и `textview`, чтобы полностью убрать просвечивание.

2. **Серая панель вкладок и нечитаемые неактивные вкладки в Chrome**
   - **Причина**: при включённой интеграции **GTK (`system_theme = 1`)** под полупрозрачной GTK3 Chrome неверно читает полупрозрачный `headerbar`, делая неактивные вкладки и группы вкладок тёмно-серыми на сером фоне.
   - **Решение**: держите в Chrome **Classic (`system_theme = 0`) + Dark (`color_scheme2 = 2`)**, синхронизируя только веб-шрифты (`Inter` / `HarmonyOS Sans SC` / `Sarasa Term SC Nerd`).

---

## 5. Бэкап, откат и синхронизация между Ubuntu 22.04 и 24.04

Все изменения этой статьи на 100% живут в домашнем каталоге — резервное копирование, откат и перенос выполняются в пару команд.

### 1. Снимок перед правками и быстрый откат

```bash
# Резервная копия
BACKUP_DIR=~/.local/share/devtools-beautify-backup
mkdir -p "$BACKUP_DIR"
cp -a ~/.tmux.conf ~/.gitconfig ~/.zshrc ~/.config/bat/config "$BACKUP_DIR/" 2>/dev/null || true
cp -a ~/.config/Code/User/settings.json "$BACKUP_DIR/vscode-settings.json" 2>/dev/null || true
cp -a ~/.config/Cursor/User/settings.json "$BACKUP_DIR/cursor-settings.json" 2>/dev/null || true
dconf dump /apps/guake/ > "$BACKUP_DIR/guake.dconf" 2>/dev/null || true
dconf dump /org/gnome/gedit/ > "$BACKUP_DIR/gedit.dconf" 2>/dev/null || true

# Для частичного или полного отката верните нужные файлы и дампы dconf:
# cp -a "$BACKUP_DIR/.tmux.conf" ~/.tmux.conf && tmux source-file ~/.tmux.conf
# dconf load /apps/guake/ < "$BACKUP_DIR/guake.dconf"
# dconf load /org/gnome/gedit/ < "$BACKUP_DIR/gedit.dconf"
```

### 2. Синхронизация Ubuntu 22.04 и 24.04 одной командой

Статические бинарники (`~/.local/bin/{delta,fzf,fd,zoxide,bat}`) и все конфиги лежат в `$HOME`, а `~/.tmux.conf` без правок работает и на **tmux 3.2a (22.04)**, и на **tmux 3.4 (24.04)**. Для выравнивания второй машины достаточно перенести список ниже и выполнить `source ~/.zshrc`:

```bash
# Пример переноса с сохранением структуры домашнего каталога (замените <remote-host> на нужный хост)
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

(При совпадении архитектуры Linux можно сразу перекинуть и `~/.local/bin/{delta,fzf,fd,zoxide,bat}`, чтобы не качать релизы заново.)

### 3. Развёртывание в одну команду и open-source репозиторий

Все конфигурации терминала, редакторов, IDE, оформления рабочего стола и список базового софта собраны в открытый модульный репозиторий без внешних зависимостей (чистая стандартная библиотека Python 3), проверенный на **Ubuntu 22.04 (GNOME 42 / Python 3.10)** и **Ubuntu 24.04 (GNOME 46 / Python 3.12)**:

- Репозиторий: **https://github.com/hippo0913/dotfiles**
- Поддерживает интерактивное меню (`./run.py`), CLI-профиль (`--profile cli`), полный десктопный профиль (`--profile desktop`), диагностику (`--check`), предпросмотр без записи (`--dry-run`), офлайн-пакет (`--assets-tar`), автоматические бэкапы с меткой времени и скрипт отката (`restore.sh`).

```bash
git clone https://github.com/hippo0913/dotfiles.git ~/dotfiles
cd ~/dotfiles
./run.py --check                  # Диагностика без изменений
./run.py --dry-run --profile cli  # Предпросмотр изменений
./run.py                          # Интерактивное меню выборочной установки
```

На этом вся цепочка — от загрузчика GRUB / Plymouth / GDM, тёмного матового GNOME, шрифтов и IME до Vim 9, VS Code, Cursor, tmux, Git Delta, fzf, Typora, Guake и gedit — полностью собрана и согласована.

---

## Навигация по серии

| № | Статья | Основное содержание |
| :---: | :--- | :--- |
| `#0` | [Рабочая станция на Ubuntu · Оглавление серии](/ru/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Общая архитектура, стенды и маршрут чтения |
| `#1` | [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/) | Базовый старт: расширения GNOME, окна и X11/Wayland |
| `#2` | [Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + XML-обои, Blur my Shell и фикс Nautilus/Nemo |
| `#3` | [Шрифты Ubuntu, fontconfig, fcitx5 и горячие клавиши](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, strong-привязка и фиксы IME |
| `#4` | [Тёмная тема Ubuntu: CLI, Qt5, VS Code/Cursor и Chrome](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, палитра qt5ct, редакторы и скрипт Chrome |
| `#5` | [GRUB, Plymouth, GDM и экран блокировки Ubuntu с откатом](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | Baseline JPEG, Plymouth bgrt, безопасный GDM и матрица отката |
| `#6` | [Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/) | Неинвазивный vimplus: coc.nvim + clangd и двойной предпросмотр Markdown |
| `#7` | [Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Прозрачный Catppuccin Mocha, плотные окна, капсульный Airline и защита больших файлов |
| **`#8`** | **[Инструменты Ubuntu: VS Code, Cursor, tmux, delta, fzf, Typora](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/)** (эта статья) | **Доводка VS Code/Cursor, нативный tmux без плагинов, delta/fzf/fd/zoxide и Typora/Guake/gedit** |
