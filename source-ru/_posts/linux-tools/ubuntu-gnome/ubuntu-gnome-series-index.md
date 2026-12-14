---
title: "Рабочая станция на Ubuntu · Оглавление серии"
date: 2026-12-03 18:00:00
updated: 2026-12-09 15:30:00
tags:
  - Среда Linux
categories:
  - Инструменты Linux
series: ubuntu-gnome
series_index: 0
sticky: 5
description: "Оглавление серии по настройке Ubuntu 22.04/24.04: тёмный матовый GNOME, шрифты, fcitx5, GRUB/GDM с откатом, Vim 9 и VS Code/Cursor/tmux/Typora."
cover: /img/ubuntu-gnome/series-cover.webp
---

Ранее я написал вводное руководство [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/), которое закрывает базовые задачи после установки: расширения, темы и привычную работу окон. Но стоит попользоваться Ubuntu как основной рабочей станцией пару месяцев, и на первый план выходят куда более раздражающие визуальные и инженерные нестыковки:

- Вы включили тёмное матовое стекло на рабочем столе, а Nautilus внезапно белеет и просвечивает насквозь, полностью расходясь по прозрачности с соседним окном Nemo;
- Вы настроили шрифты, но системные правила `fontconfig` перехватывают приоритет; а когда шрифты наконец заработали, в адресной строке Chrome внезапно перестаёт срабатывать `Ctrl+C`;
- Приложения GTK кое-как приведены к одному виду, но стоит открыть программу на Qt5, терминальные утилиты или браузер — и всё снова живёт своей жизнью;
- Как бы аккуратно ни выглядел рабочий стол, при перезагрузке вас встречают режущее глаза меню GRUB, фиолетовый экран входа GDM и чужеродный экран блокировки — цельность пропадает мгновенно.

Эта серия **«Рабочая станция на Ubuntu»** (8 основных частей плюс шпаргалка по отладке Vim 9) — полный инженерный разбор **сборки повседневной среды разработки: база GNOME, сквозное визуальное единство, глубокий разбор багов, стек терминальных и рабочих инструментов и стопроцентная воспроизводимость с откатом**. Все шаги проверены на двух реальных машинах с **Ubuntu 22.04 LTS** и **Ubuntu 24.04 LTS**: сначала настраиваются расширения и оконные привычки GNOME, затем замыкается цикл **Dark Frosted Glass + дневные/ночные обои с морским закатом**, после чего к той же визуальной и рабочей системе приводятся классический Vim 9 + `vimplus`, VS Code / Cursor / `tmux` / `git-delta` / `fzf` / `zoxide` / Typora / Guake / gedit. Каждое существенное изменение снабжено автоматическим бэкапом и откатом в одну команду.

<!-- more -->

---

## Сопутствующий open-source набор (модульная установка)

Не хочется вручную копировать конфиги из каждой статьи? Ключевые модули серии (`gnome-blur`, `fonts-ime`, `vim9-frosted`, `dev-tools-theme`) собраны в открытом MIT-репозитории **[`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)** с поддержкой `--dry-run`, выборочной установки `--only` и автоматического отката `--restore`:

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run            # Сначала просмотреть все изменения (без записи)
./apply.sh --only vim9-frosted  # Или применить только один выбранный модуль
```

---

## Итоговый рецепт за 10 секунд: сводная таблица

Полная карта того, что ложится на диск — удобно окинуть взглядом весь стек до начала работ:

| Слой | Компонент / область | Проверенный итоговый рецепт и ключевые параметры | Часть |
| :--- | :--- | :--- | :-: |
| **Два тестовых стенда** | ОС и стек рабочего стола | Основная машина: Ubuntu 22.04.5 LTS + GNOME 42.9 (X11) + Blur my Shell v47<br>Вспомогательная машина: Ubuntu 24.04.5 LTS + GNOME 46.0 (X11) + Blur my Shell v78 | Вся серия |
| **База и расширения GNOME** | Анимации, расширения, окна | `GNOME_SHELL_SLOWDOWN_FACTOR=0.75`, `Extension Manager`, 14 расширений, `edge-tiling` / `center-new-windows` / `list-view` и выбор X11/Wayland | [#1](/ru/2026/04/02/linux-tools/gnome-setup/) |
| **Тема GTK / Shell** | Общий облик рабочего стола | `Fluent-round-Dark` (плюс непрозрачный CSS-переопределитель для Nautilus против двойного просвечивания) | [#2](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Тема значков** | Папки и системные иконки | `Colloid-Dark` (классические небесно-голубые папки через `./install.sh -t default`) | [#2](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Тема курсора** | Стиль и размер указателя | `Bibata-Modern-Ice` (`cursor-size=32`, синхронизирован между сессией и GDM) | [#2](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) / [#5](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Динамические обои** | Автосмена день / ночь | Нативный XML GNOME `sunset-dynamic.xml` (без фоновых демонов): тёплое дневное море `sunset-calm-sea.jpg` ↔ сине-фиолетовый вечерний остров `twilight-island-sea.jpg` | [#2](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Blur my Shell** | Тюнинг размытия по версиям | Режим белого списка `enable-all=false` (браузеры исключены);<br>22.04 (v47): `opacity=190` / `brightness=1.0` / `sigma=30` / `hacks-level=3` + фикс имени `blur-actor`;<br>24.04 (v78): `opacity=205` / `brightness=0.6` / `sigma=30` / отключён `dynamic-opacity` | [#2](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Dash to Dock** | Нижняя парящая панель | `dock-position='BOTTOM'`, `extend-height=false`, `dash-max-icon-size=36`, `transparency-mode='FIXED'`, `background-opacity=0.25`, `background-color='#141720'`, `running-indicator-style='DOTS'` | [#2](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Шрифты и кегли** | Типографика и рендеринг | Латиница `Inter` (вариативный) + CJK `HarmonyOS Sans SC` (4 начертания) + моноширинный `Sarasa Term SC Nerd`; `fontconfig` с `binding="strong"`; размеры: UI `Inter 11` / Документы `Inter 12` / Заголовки `Inter Semi-Bold 11` / Моноширинный `13` / Terminator `14` | [#3](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **Метод ввода** | IME и тёмная тема | `fcitx5` + `fcitx5-rime` (`keyboard-us` + `rime`), `Theme=macOS-dark`, `Font="Inter 11"`, `TriggerKeys=Control+space`, `PreeditEnabledByDefault=False` (чинит `Ctrl+C` в Chrome) | [#3](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **CLI-стек терминала** | Повседневные утилиты shell | `Zsh + Powerlevel10k + Terminator`, без `sudo` в `~/.local/bin`: `eza`, `bat` (`OneHalfDark` + `catp`), `btop` (`adwaita-dark` с прозрачным фоном), `fastfetch` (небесно-голубая панель проверки) | [#4](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Приложения Qt5** | Устранение визуального разрыва | `QT_QPA_PLATFORMTHEME=qt5ct` + `Fusion` + `Colloid-Dark` + `standard_dialogs=gtk3` + палитра из 21 роли `fluent-round-dark.conf` + скруглённый QSS | [#4](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **VS Code / Cursor** | Тема и шрифты редактора | `Catppuccin Mocha` + `Material Icon Theme` + `Sarasa Term SC Nerd` (лигатуры включены, `fontWeight=400`), правки без потери комментариев JSONC | [#4](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Chrome** | Тёмный браузер без конфликтов | Офлайн-скрипт `apply-chrome-theme.sh`: проверяет закрытие процессов → бэкапит `Preferences` → пишет `system_theme=0` (Classic без серой полосы вкладок от полупрозрачной GTK3), `color_scheme2=2` (Dark) и 3 семейства шрифтов; поддерживает `--restore` | [#4](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **GRUB** | Меню загрузчика | `vinceliuice/grub2-themes` (`Tela` 1080p, `/boot/grub/themes/tela-sunset/`) + затемнённый через Pillow `1920x1080` baseline JPEG (`~246 КБ`, `progressive=False`) | [#5](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Plymouth** | Экран загрузки ядра | Минималистичный тёмный нативный `bgrt` (логотип материнской платы + тёмный спиннер) + `update-initramfs -u`, флаги `--keep-plymouth` и `--restore` | [#5](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **GDM** | Экран входа в систему | Пересобранный из Yaru автономный `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`, подключённый через `update-alternatives` (приоритет `50`) + `/etc/dconf/db/gdm.d/01-custom-theme` | [#5](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Экран блокировки** | Замыкание цикла блокировки | `unlockDialogBackground` (на `twilight-island-sea.jpg`) + размытие экрана блокировки в `Blur my Shell` (`blur=true`) | [#5](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Терминальная Vim IDE** | База для C/C++ и Markdown | Каркас `vimplus` + `coc.nvim` + `clangd` вместо YCM + предпросмотр Markdown в браузере (`<F7>/<F8>`) и через `glow` в терминале | [#6](/ru/2026/04/01/linux-tools/vimplus-setup/) |
| **Вид и скорость Vim 9** | Матовое стекло и большие файлы | 3 пользовательских файла: прозрачный `Catppuccin Mocha` + плотные скруглённые окна `#1e1e2e` + капсульный Airline + нативные линии отступа Vim 9 + старт ~130 мс + буферная защита >2 МБ (33,7 мс) | [#7](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) |
| **Инструменты разработки** | IDE / tmux / Git / утилиты | Доводка VS Code и Cursor с единым `clangd`, нативный `tmux` без плагинов (TrueColor / undercurl / двойной буфер обмена), цепочка `delta` / `fzf` / `fd` / `zoxide` / `bat` и оформление Typora / Guake / gedit | [#8](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) |

---

## Сквозная архитектура визуальных слоёв

Настройка построена не как хаотичный набор плагинов, а как послойная архитектура вдоль жизненного цикла загрузки и работы — у каждого слоя свои границы, конфиги и точка отката:

{% mermaid %}
flowchart TD
    BOOT["Цепочка загрузки (#4)<br/>GRUB → Plymouth → GDM"] --> SHELL["Оболочка (#1)<br/>GNOME + Fluent-Dark + Blur"]
    SHELL --> TEXT["Шрифты и ввод (#2)<br/>fontconfig + fcitx5"]
    TEXT --> CLI["CLI и редакторы (#3/#5/#6)<br/>Zsh · Vim 9 · VS Code · tmux"]
    TEXT --> GUI["Qt5 и браузер (#3)<br/>qt5ct Fusion · Chrome Dark"]
    SHELL --> LOCK["Блокировка (#4)<br/>gdm-gresource + размытие"]
    LOCK -.->|"Разблокировка"| SHELL
{% endmermaid %}

---

## Итоговый вид рабочего стола

![Готовый рабочий стол Ubuntu GNOME в стиле тёмного матового стекла: закатные обои, Terminator с fastfetch и eza, а также Nautilus с выровненной плотной основой](/img/ubuntu-gnome/00-desktop-hero.webp)

---

## Базовые стенды и три инженерных правила

### 1. Сравнение двух тестовых стендов

Схема проверена параллельно на основной рабочей станции с **Ubuntu 22.04 LTS** и вспомогательной машине с **Ubuntu 24.04 LTS**. Эти два LTS-выпуска разделяет переход с GTK3 на GTK4/libadwaita, обновление GNOME Shell с 42 до 46 и крупная переработка `Blur my Shell`, поэтому в статьях отличия версий всегда выделены отдельно:

| Параметр | Основная машина (Среда A) | Вспомогательная машина (Среда B) | Ключевые отличия и нюансы |
| :--- | :--- | :--- | :--- |
| **Версия ОС** | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS | Обе проверены в сессии **X11** |
| **GNOME Shell** | `42.9` (Mutter) | `46.0` | Часть API расширений и путей dconf отличается |
| **Blur my Shell** | `v47` | `v78` | В v47 нужна проверка имени `blur-actor`; в v78 параметры переехали в `pipeline_default` |
| **Файловые менеджеры** | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo | В 22.04 класс окна `Org.gnome.Nautilus` (заглавная `O`), в 24.04 — `org.gnome.Nautilus`; CSS пишется в `gtk-3.0` и `gtk-4.0` соответственно |
| **Терминал** | Terminator `2.1.1` | Terminator `2.1.3` | Шрифты, цвета и `Zsh + P10k` синхронизируются между машинами через `rsync` |

### 2. Три инженерных правила (кастомизация без риска сломать систему)

Главный страх при тюнинге Linux-десктопа — остаться без графического входа после одной неудачной правки или очередного обновления. С первой команды в серии действуют три жёстких ограничения:

1. **Единый снимок перед правками и автогенерация `restore.sh`**
   До изменения настроек рабочего стола, GTK CSS, Terminator и `dconf` сохраняется снимок в `~/.local/share/desktop-theme-backup-<timestamp>/` вместе с исполняемым `restore.sh` (выполняет `dconf load` и возвращает `gtk-3.0` / `gtk-4.0` / `terminator/config`). Никаких правок вслепую.
2. **Никакой перезаписи системных файлов из пакетов — только официальные точки расширения и пользовательское пространство**
   - Тема GDM не затирает `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource`: собирается отдельный ресурс в `/usr/local/share/gnome-shell/` и подключается через нативный `update-alternatives` с приоритетом `50`;
   - В Ubuntu 24.04 исходный файл темы по симлинку `~/.config/gtk-4.0/gtk.css` не правится: симлинк бэкапится, а новый файл подключает исходный CSS через `@import` и дописывает точечные переопределения ниже;
   - CLI-утилиты и палитра Qt5 устанавливаются без `sudo` в домашний каталог (`~/.local/bin`, `~/.config/qt5ct`), так что `apt upgrade` их не затронет.
3. **Встроенный флаг `--restore` для всех критичных скриптов**
   Скрипты для Chrome `Preferences`, загрузчика GRUB/Plymouth и экрана входа GDM содержат автоматическое резервное копирование и режим `--restore`. Даже после обновления ядра или при желании вернуться к стоковой Ubuntu откат выполняется одной командой.

---

## Оглавление серии (8 частей + шпаргалка)

Статьи разделены на два блока — **«База рабочего стола и сквозная визуальная система»** и **«Терминал и стек инструментов разработки»** — от чистой установки системы до отлаженной ежедневной среды:

### Часть 1 · База рабочего стола и сквозная визуальная система (#1–#5)

| # | Статья | Слой и ключевые инженерные задачи | Статус |
| :-: | :--- | :--- | :-: |
| 01 | [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/) | **Базовая инфраструктура**: старт после установки — `GNOME_SHELL_SLOWDOWN_FACTOR`, 3 способа установки расширений с `Extension Manager`, список 14 расширений, `gsettings` окон, X11 vs Wayland и диагностика утечек памяти | ✅ Опубликовано |
| 02 | [Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | **Каркас рабочего стола**: `Fluent-round-Dark` + `Colloid-Dark` + `Bibata-Modern-Ice` + `Dash to Dock` + нативные XML-обои; тюнинг `Blur my Shell` v47/v78 (включая `hacks-level=3`); глубокий разбор **разной прозрачности Nautilus и Nemo** (регистр `WM_CLASS` + X11 `Depth 24` vs `Depth 32`, замеры RGB через `XGetImage`) | ✅ Опубликовано |
| 03 | [Шрифты Ubuntu, fontconfig, fcitx5 и горячие клавиши](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | **Типографика и ввод**: подбор `Inter` + `HarmonyOS Sans SC` + `Sarasa Term SC Nerd` и размеров; обход **перехвата `<alias>` системным `64-language-selector-prefer.conf`** (`binding="strong"` с сохранением цветных эмодзи); настройка `fcitx5-rime` с `macOS-dark`; починка **`Ctrl+C` в адресной строке Chrome** (отключение Preedit) и **`Win+D`**; синхронизация двух машин по `rsync` | ✅ Опубликовано |
| 04 | [Тёмная тема Ubuntu: CLI, Qt5, VS Code/Cursor и Chrome](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | **Экосистема приложений**: установка `eza` / `bat` / `btop` / `fastfetch` без `sudo`; выравнивание Qt5 через `qt5ct` + `Fusion` + 21-ролевую палитру + скруглённый QSS (проверка через `fastfetch`); синхронизация `Catppuccin Mocha` и лигатур в VS Code и Cursor без удаления комментариев JSONC; офлайн-скрипт `apply-chrome-theme.sh` **против перезаписи `Preferences`** с флагом `--restore` | ✅ Опубликовано |
| 05 | [GRUB, Plymouth, GDM и экран блокировки Ubuntu с откатом](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | **Загрузка и блокировка**: тема GRUB `Tela` (обход **чёрного экрана из-за 11 МБ progressive JPEG** через Pillow → `246 КБ` baseline JPEG); минималистичный Plymouth `bgrt`; **безопасный тюнинг GDM** (пересборка `.gresource` + `update-alternatives` + права `gdm`); разбор ловушки Bash `set -euo pipefail` + `trap RETURN`; бесшовный экран блокировки + **глобальная матрица отката и итоговый чек-лист** | ✅ Опубликовано |

### Часть 2 · Терминал и стек инструментов разработки (#6–#9)

| # | Статья | Слой и ключевые инженерные акценты | Статус |
| :-: | :--- | :--- | :-: |
| 06 | [Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/) | **Терминальная IDE для C/C++**: неинвазивная модернизация `vimplus`, замена YCM на `coc.nvim` + `clangd`, привязки LSP (дополнение, переходы, hover, rename) и двойной предпросмотр Markdown (`<F7>/<F8>` в браузере и `glow` в терминале) | ✅ Опубликовано |
| 07 | [Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | **Визуал и скорость редактора**: правка всего 3 пользовательских файлов — прозрачный `Catppuccin Mocha`, плотные скруглённые окна `coc.nvim`, капсульный Airline, нативные линии отступа `leadmultispace`, старт ~130 мс и буферная защита файлов >2 МБ за 33,7 мс | ✅ Опубликовано |
| 08 | [Инструменты Ubuntu: VS Code, Cursor, tmux, delta, fzf, Typora](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | **Выравнивание рабочих инструментов**: доводка VS Code и Cursor с общим `clangd`, нативный `tmux` без плагинов (TrueColor / undercurl / двойной буфер обмена), связка `delta`/`fzf`/`fd`/`zoxide`/`bat` и оформление Typora / Guake / gedit | ✅ Опубликовано |
| 09 | [Vim 9 + vimplus: шпаргалка по TrueColor, CoC и blur](/ru/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/) | **Шпаргалка по диагностике Vim 9**: проверка флагов сборки, проброс 24-bit TrueColor и undercurl в `tmux`, слетающая прозрачность и плотные окна, битые глифы Airline, ошибки `coc.nvim` + `clangd` и утечки глобальных опций на больших файлах | ✅ Опубликовано |

---

## Как читать и воспроизводить серию

- **Настраиваете свежую Ubuntu с нуля**: идите последовательно `#1 → #2 → #3 → #4 → #5` — сначала расширения и окна GNOME, затем матовый каркас, шрифты/IME, приложения и цикл загрузки с проверкой по чек-листу из `#5`; далее переходите к `#6` (`vimplus`), `#7` (вид и скорость Vim 9) и `#8` (основные инструменты разработки).
- **Нужно решить одну конкретную проблему**: переходите сразу к нужному разделу:
  - **Свежая система: какие расширения выбрать, X11 или Wayland, высокая память GNOME** → [#1](/ru/2026/04/02/linux-tools/gnome-setup/).
  - **Разная прозрачность Nautilus и Nemo, нет blur у Nautilus в 22.04 или полосы-артефакты** → [#2](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) (регистр `WM_CLASS`, глубина цвета X11 и `hacks-level=3`).
  - **Не работает `<alias>` в `fonts.conf`, пропали цветные эмодзи, сломались `Ctrl+C` в Chrome или `Win+D`** → [#3](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/).
  - **Белые окна Qt5 или Chrome сбрасывает правки `Preferences` после перезапуска** → [#4](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) (палитра `qt5ct` и офлайн-скрипт Chrome).
  - **Чёрный экран после смены обоев GRUB, безопасная тема GDM или ошибка unbound variable с `trap RETURN`** → [#5](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/).
  - **Быстрый Vim для C/C++ и Markdown без компиляции YCM** → [#6](/ru/2026/04/01/linux-tools/vimplus-setup/).
  - **Остаться на классическом Vim 9 + `vimplus` с тёмным матовым Catppuccin и защитой больших файлов** → [#7](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/).
  - **Привести к одному стилю VS Code / Cursor, нативный `tmux`, `git-delta` / `fzf` / `zoxide` и Typora / Guake / gedit** → [#8](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/).

👉 Начать с базовой настройки: [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/) | Или сразу перейти к визуальному каркасу: [Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)

---

## Развёртывание в одну команду и open-source репозиторий

Все конфигурации терминала, редакторов, IDE, оформления рабочего стола и список базового софта из серии собраны в модульный репозиторий миграции без сторонних зависимостей (только стандартная библиотека Python 3) и проверены на **Ubuntu 22.04 (GNOME 42 / Python 3.10)** и **Ubuntu 24.04 (GNOME 46 / Python 3.12)**:

- Репозиторий: **https://github.com/hippo0913/dotfiles**
- Поддерживает интерактивное меню (`./run.py`), чисто консольный профиль (`--profile cli`), полный десктопный профиль (`--profile desktop`), диагностику без изменений (`--check`), предпросмотр без записи (`--dry-run`), офлайн-архив ресурсов (`--assets-tar`), а также автоматические бэкапы с меткой времени и скрипт отката (`restore.sh`).

```bash
git clone https://github.com/hippo0913/dotfiles.git ~/dotfiles
cd ~/dotfiles
./run.py --check                  # Сначала прогнать диагностику (только чтение)
./run.py --dry-run --profile cli  # Предпросмотр изменений без записи
./run.py                          # Интерактивное меню выборочной установки
```

---

*Журнал изменений: 2026-12-04 добавлены разбор проблем контрастности gedit / Chrome под полупрозрачной темой GTK3 и репозиторий без зависимостей (`hippo0913/dotfiles`). Все 8 основных статей проверены на реальном железе с Ubuntu 22.04 и 24.04.*
