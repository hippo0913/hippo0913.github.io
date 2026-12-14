---
title: "Тёмная тема Ubuntu: CLI, Qt5, VS Code/Cursor и Chrome"
date: 2026-12-03 18:30:00
updated: 2026-12-04 14:15:00
tags:
  - Среда Linux
categories:
  - Инструменты Linux
series: ubuntu-gnome
series_index: 4
description: "Установка eza/bat/btop/fastfetch без sudo, тёмные приложения Qt5 через qt5ct и QSS, выравнивание VS Code/Cursor и безопасный скрипт для Chrome."
cover: /img/ubuntu-gnome/03-ecosystem-cover.webp
---

После первых двух статей с матовым стеклом, жёсткой привязкой `fontconfig` и тёмным `fcitx5` пустой рабочий стол выглядит отлично. Но иллюзия цельности обычно рушится в первую же минуту реальной работы:

1. Вы открываете аккуратный матовый терминал, вводите `ls`, `cat`, `top` — и получаете монохромный вывод из девяностых;
2. Запускаете Qt5-приложение (клиент БД, скриншотер или медиаутилиту) — и на тёмный рабочий стол выпрыгивает ослепительно светлое окно с острыми углами и битыми иконками;
3. Переключаетесь в VS Code или Cursor — толщина шрифта и ширина символов не совпадают с терминалом, а во встроенной консоли иконки Nerd рассыпаются на квадраты;
4. Открываете Chrome — панель вкладок, меню и веб-шрифты живут вразнобой, а ручные правки в `Preferences` таинственно пропадают после перезапуска браузера.

В этой статье закроем все четыре прикладных слоя за один проход. Принцип прежний — **никакого `sudo` для конфигов**: CLI-бинарники ставим в `~/.local/bin`, Qt5 ведём через пользовательский `qt5ct`, настройки редакторов правим с сохранением комментариев JSONC, а для Chrome делаем безопасный скрипт с откатом `--restore`.

<!-- more -->

---

## 1. Современный CLI-набор для терминала (без `sudo`, в `~/.local/bin`)

В [предыдущей статье](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) мы настроили терминальный шрифт `Sarasa Term SC Nerd 14` в связке `Zsh + Powerlevel10k + Terminator` с глубоким сине-серым фоном (`#131722` и курсор `#89b4fa`).

Теперь разложим четыре самых частых CLI-инструмента — `eza`, `bat`, `btop` и `fastfetch` — как готовые статические бинарники в `~/.local/bin/`. Так мы не трогаем системные пакеты, не упираемся в устаревшие версии из репозиториев Ubuntu 22.04 и можем синхронизировать обе машины (22.04 / 24.04) через `rsync`.

Убедитесь, что в `~/.zshrc` каталог `~/.local/bin` стоит в начале `PATH`:

```bash
export PATH="$HOME/.local/bin:$PATH"
```

### 1.1 `eza`: замена `ls` с иконками, папками сверху и статусом Git

`eza` — активно развивающийся преемник `exa`. Пропишем в `~/.zshrc` четыре алиаса с проверкой наличия бинарника:

```bash
if command -v eza >/dev/null 2>&1; then
  alias ls='eza --icons=auto --group-directories-first'
  alias ll='eza -lh --icons=auto --git --group-directories-first'
  alias la='eza -lah --icons=auto --git --group-directories-first'
  alias lt='eza --tree --level=2 --icons=auto --group-directories-first'
fi
```

Почему именно эти флаги:

- `--icons=auto` — в интерактивном терминале рисует иконки типов файлов Nerd (отлично сочетаются с `Sarasa Term SC Nerd`), а при перенаправлении в пайп `grep`/`awk` автоматически убирает цвета и глифы, не ломая скрипты;
- `--group-directories-first` — каталоги всегда сверху, ориентироваться в исходниках быстрее;
- `--git` — в `ll` / `la` сразу виден статус каждого файла в Git;
- `lt` — компактное дерево на 2 уровня, нагляднее обычного `tree`.

### 1.2 `bat`: подсветка конфигов без подмены нативного `cat`

`bat` даёт подсветку синтаксиса, номера строк и отметки изменений Git. Создадим `~/.config/bat/config`:

```ini
# Modern dark bat configuration
--theme="OneHalfDark"
--style="numbers,changes,header"
--italic-text=always
```

И заведём в `~/.zshrc` отдельный короткий алиас `catp`:

```bash
if command -v bat >/dev/null 2>&1; then
  alias catp='bat --paging=never'
fi
```

> **Почему не стоит писать `alias cat='bat'`?**
> Подмена системного `cat` на практике регулярно мешает: при быстром склеивании файлов, копировании чистого текста без рамок и номеров строк или в нестандартных обёртках терминала привычное поведение ломается. Надёжнее оставить оригинальный `cat` нетронутым, а для чтения конфигов и кода с подсветкой вызывать `catp <file>`.

### 1.3 `btop`: прозрачный системный монитор со скруглёнными рамками

В отличие от спартанского `top` и угловатого `htop`, `btop` поддерживает 24-bit TrueColor и скруглённые рамки. Базовый `~/.config/btop/btop.conf` (тема `adwaita-dark.theme` лежит в `~/.config/btop/themes/`):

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

Главный визуальный эффект дают три опции:

- `theme_background = False` — ключевая строка: отключает собственный непрозрачный фон темы, пропуская матовый фон Terminator вместо глухой чёрной «заплатки»;
- `rounded_corners = True` + `truecolor = True` — скругления в унисон с `Fluent-round-Dark`;
- `graph_symbol = "braille"` — графики CPU/RAM/сети шрифтом Брайля заметно детальнее блочных графиков. На ноутбуке просто поменяйте `show_battery` обратно на `True`.

### 1.4 `fastfetch`: минималистичная панель и инструмент проверки GTK/Qt

`fastfetch` здесь нужен не только для красивых скриншотов — это удобная диагностическая проба: **одна команда одновременно выводит темы, значки и шрифты и для Qt, и для GTK2/3/4**, по чему удобно проверять следующий раздел.

Запишем `~/.config/fastfetch/config.jsonc`:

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

Оттенки `38;2;98;160;234` (`#62a0ea`) для ключей и `38;2;153;193;241` (`#99c1f1`) для заголовка взяты из той же палитры, что голубые папки `Colloid-Dark` и цвета ссылок в 21-ролевой палитре Qt5 ниже.

![Terminator в работе: fastfetch, иконки eza, подсветка bat OneHalfDark и прозрачный btop с графиками Брайля](/img/ubuntu-gnome/03-terminal-cli-showcase.webp)

---

## 2. Единый облик приложений Qt5 (`QT_QPA_PLATFORMTHEME=qt5ct`, без `sudo`)

### 2.1 Почему Qt5 в GNOME выглядит как привет из прошлого

В Ubuntu GNOME нет служб интеграции KDE Plasma. При запуске приложение Qt5 запрашивает тему через QPA (Qt Platform Abstraction), не находит подходящего платформенного плагина и откатывается к стандартному светло-серому виду:

- игнорирует тёмную `Fluent-round-Dark`;
- не подхватывает значки `Colloid-Dark`, показывая куцые монохромные иконки;
- не использует `Inter 11` и открывает старые диалоги выбора файлов Qt вместо GTK3.

Самый лёгкий способ без `sudo` — плагин **`qt5ct`** (достаточно убедиться, что сам пакет `qt5ct` установлен; все палитры, стили QSS и переменные лежат в домашнем каталоге). Прописываем в сессию переменную:

```text
QT_QPA_PLATFORMTHEME=qt5ct
```

После этого каждое приложение Qt5 читает `~/.config/qt5ct/qt5ct.conf` и получает единый стиль, палитру, иконки, шрифты, диалоги и QSS.

### 2.2 Основной конфиг: `~/.config/qt5ct/qt5ct.conf`

Создадим подкаталоги:

```bash
mkdir -p ~/.config/qt5ct/{colors,qss}
```

Запишем проверенный `~/.config/qt5ct/qt5ct.conf`:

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

Четыре обязательных момента:

1. Поля `color_scheme_path` и `stylesheets` **не понимают `~` и `$HOME`** — замените `/home/<user>` на свой абсолютный путь.
2. `style=Fusion` + `custom_palette=true`: движок `Fusion` предсказуемее всего реагирует на кастомные палитры и QSS, без глюков сторонних GTK2-мостов вроде белого текста на белом фоне.
3. `icon_theme=Colloid-Dark` и `standard_dialogs=gtk3`: значки совпадают с GNOME, а окна «Открыть/Сохранить» вызывают нативный диалог GTK3.
4. Полное совпадение шрифтов с GNOME: `general="Inter,11,..."` и `fixed="Sarasa Term SC Nerd,13,..."`, а CJK автоматически подтягивает `HarmonyOS Sans SC` через правила `fontconfig` из предыдущей статьи.

### 2.3 Палитра из 21 роли + скруглённый QSS: подгоняем `Fusion` под `Fluent-round-Dark`

Чтобы приложения Qt5 визуально не отличались от GTK, комбинируем два уровня:

- **Палитра из 21 цветовой роли (`fluent-round-dark.conf`)**: задаёт все роли `QPalette` для состояний `active_colors`, `inactive_colors` и `disabled_colors`. Основной фон окна `#202020`, поля ввода `#262626`, чередующиеся строки `#2b2b2b` и кнопки `#323232` сняты прямо с `Fluent-round-Dark`; акцент выделения `#3584e4` совпадает с `Colloid-Dark` (в неактивном окне приглушается до `#2c68b0`), ссылки `#62a0ea` / `#99c1f1` — как в `fastfetch`. Так даже кастомные виджеты гарантированно остаются читаемыми.
- **Таблица стилей QSS (`fluent-round-dark.qss`)**: сглаживает прямоугольные виджеты и широкие скроллбары `Fusion` — скругление `6px`–`8px` для `QToolTip`, `QMenu`, `QPushButton`, полей ввода и вкладок, синяя обводка фокуса `#3584e4` и тонкие `8px` полосы прокрутки с прозрачным треком.

Готовые файлы конфигурации под спойлерами:

<details>
<summary>Развернуть 21-ролевую палитру: ~/.config/qt5ct/colors/fluent-round-dark.conf</summary>

```ini
[ColorScheme]
active_colors=#ffeceff4, #ff323232, #ff484848, #ff3c3c3c, #ff1e1e1e, #ff282828, #ffeceff4, #ffffffff, #ffeceff4, #ff262626, #ff202020, #ff141414, #ff3584e4, #ffffffff, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffeceff4, #ff2c2c2c, #ffeceff4, #80eceff4
disabled_colors=#ff7a7a7a, #ff2b2b2b, #ff3c3c3c, #ff333333, #ff1a1a1a, #ff232323, #ff7a7a7a, #ffaaaaaa, #ff7a7a7a, #ff222222, #ff202020, #ff141414, #ff2b4c75, #ffaaaaaa, #ff4b72a3, #ff6c87a8, #ff272727, #ff7a7a7a, #ff2c2c2c, #ff999999, #50eceff4
inactive_colors=#ffd8dee9, #ff303030, #ff454545, #ff3a3a3a, #ff1e1e1e, #ff282828, #ffd8dee9, #ffffffff, #ffd8dee9, #ff262626, #ff202020, #ff141414, #ff2c68b0, #ffeceff4, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffd8dee9, #ff2c2c2c, #ffeceff4, #70eceff4
```

</details>

<details>
<summary>Развернуть скруглённый QSS: ~/.config/qt5ct/qss/fluent-round-dark.qss</summary>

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

### 2.4 Проброс переменной окружения и проверка через `fastfetch`

Чтобы переменную видели и графический запуск из меню GNOME, и терминал, пропишем её в `environment.d` пользовательского systemd и продублируем в `~/.profile`:

```bash
mkdir -p ~/.config/environment.d
printf 'QT_QPA_PLATFORMTHEME=qt5ct\n' > ~/.config/environment.d/qt5ct.conf

grep -q 'QT_QPA_PLATFORMTHEME=qt5ct' ~/.profile 2>/dev/null || \
  printf '\nexport QT_QPA_PLATFORMTHEME=qt5ct\n' >> ~/.profile
```

Перелогиньтесь в GNOME (или для быстрой проверки выполните `export QT_QPA_PLATFORMTHEME=qt5ct` в текущем терминале) и запустите `fastfetch`. Вот такой вывод означает полное выравнивание Qt5 и GTK:

```text
Theme     Fusion [Qt], Fluent-round-Dark [GTK2/3/4]
Icons     Colloid-Dark [Qt], Colloid-Dark [GTK2/3/4]
Font      Inter (11pt) [Qt], Inter (11pt) [GTK2/3/4]
```

![Окно qt5ct с палитрой Fluent-round-Dark и скруглённым QSS рядом с выводом fastfetch [Qt]/[GTK2/3/4]](/img/ubuntu-gnome/03-qt5-before-after.webp)

---

## 3. Синхронизация редакторов: VS Code и Cursor без потери комментариев

Большую часть дня разработчик проводит в редакторе, поэтому стандартная `Dark+` или другой шрифт сразу создают диссонанс при переключении из Terminator.

### 3.1 Установка темы и иконок в оба редактора

VS Code и Cursor хранят расширения раздельно — ставим оба пакета через CLI:

```bash
# VS Code
code --install-extension catppuccin.catppuccin-vsc
code --install-extension pkief.material-icon-theme

# Cursor (если установлен CLI cursor)
cursor --install-extension catppuccin.catppuccin-vsc
cursor --install-extension pkief.material-icon-theme
```

`Catppuccin Mocha` попадает в ту же спокойную тёмную гамму с мягким контрастом, что `Fluent-round-Dark` и Terminator (`#131722` + `#89b4fa`), а плоские цветные иконки `Material Icon Theme` хорошо сочетаются с `eza` и `Colloid-Dark`.

### 3.2 Аккуратная правка `settings.json` (не прогоняйте JSONC через `jq`)

Конфиги лежат в `~/.config/Code/User/settings.json` и `~/.config/Cursor/User/settings.json`.

Частая ошибка: **оба файла имеют формат JSONC (JSON с комментариями)** — в них допустимы `//`, `/* */` и висячие запятые. Попытка перезаписать их через `jq '. + {...}'` либо сразу упадёт с синтаксической ошибкой, либо молча сотрёт все ваши заметки.

Сделайте бэкап и добавьте нужные поля вручную в редакторе:

```bash
# Резервная копия перед правкой
cp ~/.config/Code/User/settings.json ~/.config/Code/User/settings.json.bak 2>/dev/null || true
cp ~/.config/Cursor/User/settings.json ~/.config/Cursor/User/settings.json.bak 2>/dev/null || true
```

Ключевые поля для объединения в `settings.json`:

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

Что дают эти настройки:

- `editor.fontFamily` ставит `Sarasa Term SC Nerd` на первое место (ровные таблицы и комментарии 2:1, плюс запасная цепочка `'JetBrains Mono', Consolas, monospace`);
- `terminal.integrated.fontFamily` гарантирует корректные глифы Powerlevel10k, `eza` и `btop` во встроенном терминале;
- `editor.fontWeight: "400"` и `editor.fontLigatures: true` удерживают стабильную толщину шрифта в Linux и включают лигатуры `=>`, `!==`, `->`, `<=`.

![VS Code с темой Catppuccin Mocha, иконками Material Icon Theme и лигатурами Sarasa Term SC Nerd](/img/ubuntu-gnome/03-vscode-cursor-mocha.webp)

---

## 4. Тёмный Chrome (защита от перезаписи `Preferences` + скрипт с `--restore`)

Последний частый источник визуального разрыва — Google Chrome. Многие пытаются править `~/.config/google-chrome/Default/Preferences` вручную, но после перезапуска браузера всё слетает. Разберём причину и автоматизируем правку безопасно.

### 4.1 Почему редактирование `Preferences` при запущенном Chrome бесполезно

При старте Chrome загружает `~/.config/google-chrome/Default/Preferences` целиком в память. Если править файл, пока браузер работает (даже если окна закрыты, а фоновый процесс расширений ещё жив), **Chrome при следующем периодическом сбросе или выходе перезапишет файл старым состоянием из памяти**, и ваши настройки исчезнут.

Правило жёсткое: **сначала убедиться, что все процессы Chrome завершены, затем сделать бэкап и выполнить атомарную запись**.

### 4.2 Три целевых узла в `Preferences`

Чтобы настроить тему и веб-шрифты Chrome под нашу систему (не касаясь закладок, расширений, аккаунтов и cookies), нужны только три пути в JSON:

1. **`extensions.theme.system_theme`** (интеграция темы Chromium в Linux):
   - `0` = **`Classic`** (классическая тема Chromium, без привязки к GTK)
   - `1` = **`GTK`** (следование теме GTK GNOME)
   - `2` = **`QT`** (следование теме Qt)
   **Важное предостережение**: под полупрозрачными темами GTK3 вроде `Fluent-round-Dark` режим `system_theme = 1` ломает контрастность панели вкладок — Chrome неверно интерпретирует полупрозрачный `headerbar`, превращая **неактивные вкладки и группы вкладок в тёмный текст на сером фоне**. Поэтому правильный выбор — **`0` (Classic) + `color_scheme2 = 2` (Dark)**, с синхронизацией только веб-шрифтов.
2. **`browser.theme.color_scheme2 = 2`**:
   Явно фиксирует тёмную схему браузера (`2` = Dark): вкладки, адресная строка и системные страницы остаются тёмными и контрастными.
3. **`webkit.webprefs.fonts`**:
   Подключает нашу триаду шрифтов на уровне веб-страниц:
   - `standard` / `sansserif`: `Inter` для `Zyyy` и `HarmonyOS Sans SC` для `Hans`;
   - `fixed` (моноширинный код): `Sarasa Term SC Nerd` для `Zyyy` и `Hans`.

### 4.3 `apply-chrome-theme.sh`: защита от перезаписи, атомарная запись и `--restore`

Редактировать руками сжатый в одну строку многотысячный JSON неудобно и опасно. Оформим всё в скрипт `~/.local/bin/apply-chrome-theme.sh` без внешних зависимостей (Bash + стандартный Python 3) с четырьмя уровнями защиты:

1. Строгая проверка процессов (`pgrep -x chrome` / `pgrep -x google-chrome` вместо `pgrep -f`, чтобы скрипт не сработал на собственное имя) — немедленный выход при запущенном браузере;
2. Автоматический бэкап с меткой времени в `~/.local/share/chrome-theme-backups/` и симлинк `latest.bak`;
3. Временный файл в том же каталоге + `os.replace()` — при любом сбое оригинал `Preferences` не повредится;
4. Флаг `--restore` для мгновенного отката.

<details>
<summary>Развернуть полный скрипт apply-chrome-theme.sh</summary>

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

Делаем скрипт исполняемым и запускаем:

```bash
chmod +x ~/.local/bin/apply-chrome-theme.sh

# 1. Полностью закройте Chrome, затем примените настройки
~/.local/bin/apply-chrome-theme.sh

# Для отката в любой момент (также при закрытом Chrome)
~/.local/bin/apply-chrome-theme.sh --restore
```

После запуска Chrome проверьте три пункта:
1. Панель вкладок, адресная строка и группы вкладок имеют чёткий тёмный контраст без «серого провала» от GTK3;
2. На странице `chrome://settings/appearance` выбраны Classic + Dark mode, а в настройках шрифтов стоят наши три семейства;
3. На технических сайтах и страницах с кодом текст и моноширинные блоки выглядят резко и ровно.

![Chrome в тёмной теме со шрифтами Inter, HarmonyOS Sans SC и Sarasa](/img/ubuntu-gnome/03-chrome-dark-gtk.webp)

---

## 5. Откат по модулям и анонс следующей части

Все четыре блока этой статьи независимы и находятся в домашнем каталоге — любой из них откатывается за пару секунд:

| Модуль | Быстрый откат |
| :--- | :--- |
| CLI-набор терминала | Убрать алиасы `eza`/`catp` из `~/.zshrc`, удалить `~/.config/{bat,btop,fastfetch}` и `~/.local/bin/{eza,bat,btop,fastfetch}` |
| Приложения Qt5 | Удалить `~/.config/environment.d/qt5ct.conf` и строку `QT_QPA_PLATFORMTHEME=qt5ct` из `~/.profile` (при желании убрать `~/.config/qt5ct/`), перелогиниться |
| VS Code / Cursor | Вернуть `settings.json.bak` поверх `settings.json`, при необходимости удалить расширения через `--uninstall-extension` |
| Тёмный Chrome | Полностью закрыть Chrome и запустить `~/.local/bin/apply-chrome-theme.sh --restore` |

Теперь после входа в систему вся среда — от панели, Dock и файловых менеджеров до терминала, Qt5, VS Code / Cursor и Chrome — работает в единой тёмной системе.

Остаются последние пятнадцать секунд, которые выбиваются из картины: **от нажатия кнопки питания до ввода пароля**. Фиолетово-чёрный GRUB, стандартная заставка ядра, фиолетовый экран входа GDM и чужеродный экран блокировки. В следующей статье закроем всю цепочку **GRUB → Plymouth → GDM → Lockscreen** без перезаписи системных файлов и соберём итоговую матрицу отката.

---

## Навигация по серии

| № | Статья | Основное содержание |
| :---: | :--- | :--- |
| `#0` | [Рабочая станция на Ubuntu · Оглавление серии](/ru/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Архитектура, стенды и маршрут чтения |
| `#1` | [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/) | Базовый старт: расширения GNOME, окна и X11/Wayland |
| `#2` | [Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent-round-Dark, Colloid-Dark, Blur my Shell и фикс Nautilus/Nemo |
| `#3` | [Шрифты Ubuntu, fontconfig, fcitx5 и горячие клавиши](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, strong-привязка, fcitx5 и Win+D |
| **`#4`** | **👉 Эта статья: [Тёмная тема Ubuntu: CLI, Qt5, VS Code/Cursor и Chrome](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)** | **CLI-стек, 21-ролевая палитра qt5ct + QSS, редакторы и безопасный скрипт Chrome** |
| `#5` | [GRUB, Plymouth, GDM и экран блокировки Ubuntu с откатом](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | Тёмная загрузка, безопасный GDM через update-alternatives и матрица отката |
| `#6` | [Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/) | Терминальная IDE: vimplus + coc.nvim + clangd и предпросмотр Markdown |
| `#7` | [Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Прозрачный Catppuccin Mocha, плотные скруглённые окна, капсульный статус-бар и защита больших файлов |
| `#8` | [Инструменты Ubuntu: VS Code, Cursor, tmux, delta, fzf, Typora](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Доводка VS Code/Cursor, нативный tmux без плагинов, delta/fzf/fd/zoxide и Typora/Guake/gedit |
