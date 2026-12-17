---
title: "Настройка Ubuntu 22.04 GNOME: расширения и gsettings"
date: 2026-04-02 16:00:00
updated: 2026-12-17 13:20:00
tags:
  - Среда Linux
categories:
  - Инструменты Linux
series: ubuntu-gnome
series_index: 1
description: "Настройка Ubuntu 22.04 GNOME 42.9 / X11 и разбор лагов: расширения, gsettings, случайный orca, утечка памяти gnome-shell и замеры GPU с blur."
cover: /img/covers/linux-tools.webp
---

> hippo: После чистой установки Ubuntu рабочий стол всегда кажется немного сырым. В этой заметке — мой полный порядок настройки GNOME: пройдите шаги по очереди, и получите аккуратное и удобное окружение.

---

## 1. О чём это руководство

GNOME — рабочее окружение Ubuntu по умолчанию. Оно работает из коробки, но мелочей не хватает: нет системного монитора на верхней панели, переключение окон выглядит скучно, а расширения приходится настраивать вручную.

Здесь разобраны внешний вид GNOME, установка расширений и базовые параметры системы на моей реальной среде (Ubuntu 22.04 LTS / GNOME 42.9 / X11). Можно воспроизводить шаг за шагом.

<!-- more -->

---

## 2. Проверка параметров системы

Перед началом посмотрим текущую конфигурацию — эти данные пригодятся дальше:

```bash
# Версия ОС
lsb_release -a

# Версия GNOME
gnome-shell --version

# Тип сессии (X11 или Wayland — влияет на совместимость ряда расширений)
echo $XDG_SESSION_TYPE

# Установленные расширения
gnome-extensions list
```

---

## 3. Ускорение анимаций

Анимации окон можно ускорить через переменную окружения коэффициента замедления GNOME Shell / St (значения меньше `1.0` ускоряют анимацию; например, `0.75` сокращает длительность до 75% от исходной) — без сторонних расширений.

Добавьте в `/etc/environment` одну строку:

```ini
GNOME_SHELL_SLOWDOWN_FACTOR=0.75
```

После сохранения выйдите из сессии и войдите снова. Почему именно `/etc/environment`: GNOME Shell запускается дисплейным менеджером GDM и не читает пользовательские профили shell, тогда как `/etc/environment` считывается через PAM для всех сессий. Если предпочитаете полностью отключить анимации, выполните:

```bash
gsettings set org.gnome.desktop.interface enable-animations false
```

---

## 4. Темы и внешний вид

### 4.1 Базовые настройки интерфейса

```bash
# Тема GTK (встроенный синий вариант Ubuntu)
gsettings set org.gnome.desktop.interface gtk-theme 'Yaru-blue'

# Тема значков
gsettings set org.gnome.desktop.interface icon-theme 'Yaru-blue'

# Тёмный режим
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'

# Расположение кнопок окна (слева: значок; справа: свернуть, развернуть, закрыть)
gsettings set org.gnome.desktop.wm.preferences button-layout 'icon:minimize,maximize,close'

# Отображение дня недели и секунд в верхней панели
gsettings set org.gnome.desktop.interface clock-show-weekday true
gsettings set org.gnome.desktop.interface clock-show-seconds true
```

### 4.2 Установка сторонних тем

Для сторонних тем вроде Adw-gtk или Catppuccin сначала включите расширение User Themes (см. следующий раздел). Файлы тем раскладываются по следующим каталогам:

| Тип | Путь | Примечание |
|------|------|------|
| Тема GTK 3 | `~/.themes/<имя-темы>/gtk-3.0/` | Применяется через ключ `gtk-theme` в `gsettings` |
| Тема GTK 4 / libadwaita | `~/.config/gtk-4.0/` | Скопируйте или сделайте симлинки на `gtk.css`, `gtk-dark.css` и `assets/` темы |
| Тема Shell | `~/.themes/<имя-темы>/gnome-shell/` | Требует включённого расширения User Themes |
| Тема значков | `~/.icons/` (или `~/.local/share/icons/`) | Применяется через ключ `icon-theme` |

Применение сторонней темы Shell:

```bash
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'theme-name'
```

---

## 5. Расширения GNOME

### 5.1 Способы установки

**Способ 1: клиент Extension Manager (самый простой, рекомендуется)**

В официальных репозиториях Ubuntu 22.04 есть графический менеджер расширений: он не зависит от браузерных плагинов и не упирается в песочницу Snap у Firefox:

```bash
sudo apt install gnome-shell-extension-manager
```

Откройте **Extension Manager** из меню приложений, перейдите на вкладку **Browse** и устанавливайте нужные расширения в один клик.

**Способ 2: через браузер**

В репозиториях Ubuntu 22.04 пакет-коннектор называется `chrome-gnome-shell` (переименован в `gnome-browser-connector` только начиная с Ubuntu 22.10):

```bash
sudo apt install chrome-gnome-shell
```

Установите в браузер дополнение **GNOME Shell integration**, затем откройте https://extensions.gnome.org и включайте нужные расширения переключателем (если браузер из Snap не видит хост-коннектор, надёжнее использовать способ 1).

**Способ 3: ручная установка из терминала**

```bash
# Скачать архив расширения
wget -O ext.zip "https://extensions.gnome.org/download-extension/UUID.shell-extension.zip?version_tag=TAG"

# Распаковать в локальный каталог расширений
mkdir -p ~/.local/share/gnome-shell/extensions/UUID
unzip ext.zip -d ~/.local/share/gnome-shell/extensions/UUID

# Перезапустить GNOME Shell (только X11, systemd перезапустит без потери окон; в Wayland нужен перелогин)
kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"

# Включить расширение
gnome-extensions enable UUID
```

### 5.2 Основные команды управления расширениями

```bash
gnome-extensions list              # Показать все установленные расширения
gnome-extensions list --enabled    # Только включённые
gnome-extensions info <UUID>       # Подробная информация о расширении
gnome-extensions enable <UUID>     # Включить
gnome-extensions disable <UUID>    # Отключить

# Удаление: просто убрать каталог расширения
rm -rf ~/.local/share/gnome-shell/extensions/<UUID>     # Пользовательское
sudo rm -rf /usr/share/gnome-shell/extensions/<UUID>    # Системное
```

### 5.3 Рекомендуемый список расширений

14 расширений, которыми я пользуюсь на постоянной основе:

| Расширение | Назначение | Источник |
|------|------|------|
| Applications Menu | Классическое меню категорий приложений в верхней панели | Встроенное |
| User Themes | Загрузка сторонних тем GNOME Shell | Встроенное |
| Native Window Placement | Компактная раскладка окон в режиме Overview | Встроенное |
| Ubuntu Dock | Панель задач слева | По умолчанию в Ubuntu |
| Vitals | Мониторинг системы (температура / CPU / RAM) | Ручная установка |
| Coverflow Alt-Tab | 3D-переключение окон по Alt+Tab | Ручная установка |
| AppIndicator Support | Поддержка значков в системном трее | Ручная установка |
| Logo Menu | Меню с логотипом дистрибутива в верхнем левом углу | Ручная установка |
| Lunar Calendar | Отображение лунного календаря в верхней панели | Ручная установка |
| Add to Desktop | Отправка ярлыка приложения на рабочий стол через контекстное меню | Ручная установка |
| Workspace indicator | Индикатор рабочих столов на верхней панели | Ручная установка |
| Compiz windows effect | Эффект «желейных» окон при перетаскивании | Ручная установка |
| Compiz magic lamp | Эффект сворачивания «волшебная лампа» | Ручная установка |
| Lock screen background | Своя картинка для экрана блокировки | Ручная установка |

---

## 6. Полезные настройки gsettings

### 6.1 Управление окнами

```bash
# Прилипание окон к краям экрана (полуэкран / на весь экран)
gsettings set org.gnome.mutter edge-tiling true

# Открывать новые окна по центру экрана
gsettings set org.gnome.mutter center-new-windows true

# Зафиксировать 1 рабочий стол (удобно, если редко переключаетесь между столами)
gsettings set org.gnome.mutter dynamic-workspaces false
gsettings set org.gnome.desktop.wm.preferences num-workspaces 1
```

### 6.2 Файловый менеджер (Nautilus)

```bash
# Показывать скрытые файлы
gsettings set org.gnome.nautilus.preferences show-hidden-files true

# Режим списка по умолчанию
gsettings set org.gnome.nautilus.preferences default-folder-viewer 'list-view'
```

### 6.3 Пример своей горячей клавиши

```bash
# Запуск терминала по Ctrl+Alt+T
gsettings set org.gnome.settings-daemon.plugins.media-keys custom-keybindings \
  "['/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/']"
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ name 'Terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ command 'gnome-terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ binding '<Control><Alt>t'
```

---

## 7. Типичные проблемы и диагностика производительности (обновлено по замерам)

Эта конфигурация долго работает на основной рабочей машине (Ubuntu 22.04 LTS / GNOME 42.9 / X11 / RTX 4060 Ti). Со временем чаще всего проявляются подтормаживания интерфейса, рывки при переключении окон и завышенная нагрузка на GPU. Ниже — три реальные причины, найденные в ходе диагностики, и способы их устранить.

### 7.1 Непонятные лаги и скачок переключений контекста: проверьте случайно включённый `orca`

По умолчанию в GNOME на сочетание `Alt+Super+S` назначен экранный диктор `orca`, и его легко задеть при работе с горячими клавишами. После первого срабатывания `gnome-session-binary` начинает автоматически запускать `orca` при каждом входе в систему. На моей машине он постоянно держал `768MiB` памяти (из них `624MiB` в Swap) и непрерывно слушал события доступности AT-SPI по всему рабочему столу и в терминалах — в сумме со свопингом это разгоняло переключения контекста системы до `43k~66k/s`, а аппаратные прерывания — до `24k~33k/s`.

Сначала проверьте состояние, затем отключите экранный диктор и очистите сочетание клавиш:

```bash
# Проверить, не включён ли экранный диктор и запущен ли процесс orca
gsettings get org.gnome.desktop.a11y.applications screen-reader-enabled
pgrep -af orca

# Отключить экранный диктор и убрать привязку Alt+Super+S, чтобы исключить случайный запуск
gsettings set org.gnome.desktop.a11y.applications screen-reader-enabled false
gsettings set org.gnome.settings-daemon.plugins.media-keys screenreader "[]"

# Если диктор не нужен: зафиксировать pyatspi (при использовании дерева AT-SPI) и удалить orca
sudo apt-mark manual python3-pyatspi
sudo apt-get remove -y orca
```

Здесь есть нюанс: если на машине работают скрипты автоматизации рабочего стола на `pyatspi` или другие инструменты, завязанные на дерево доступности AT-SPI, оставьте `org.gnome.desktop.interface toolkit-accessibility` в значении `true`. Команда `apt-mark manual python3-pyatspi` выше не даст `apt autoremove` случайно удалить `python3-pyatspi` вместе с `orca`.

### 7.2 Рост памяти GNOME Shell (X11 + NVIDIA): ежечасная незаметная автоперезагрузка

У связки `gnome-shell 42.9 + X11 + NVIDIA` в Ubuntu 22.04 есть медленная утечка памяти. За несколько дней без перелогина процесс `gnome-shell` легко разрастается свыше `3GiB` (до диагностики у меня он дошёл до `3,632MiB`, из которых `2,985MiB` ушли в Swap), из-за чего переключение окон начинает дёргаться на подкачке страниц.

Первым шагом стоит отключить расширения, чтобы исключить утечку в конкретном плагине:

```bash
# Проверить потребление физической памяти и Swap процессом gnome-shell
pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
grep -E '^(VmRSS|VmSwap):' "/proc/${pid}/status"

# Если подозреваете конкретное расширение, отключите все и проверяйте по одному
gnome-extensions list --enabled | while read -r ext; do gnome-extensions disable "$ext"; done
```

Если после отключения расширений сам `gnome-shell` продолжает понемногу расти, в X11 можно добавить подстраховочный таймер `systemd --user`. Скрипт запускает перезагрузку только когда `VmRSS + VmSwap >= 1536MiB`, а экран заблокирован либо клавиатура и мышь не трогались 5 минут — в обычной работе это не ощущается.

Здесь намеренно используется `kill -TERM <MainPID>`, а не привычные `killall -HUP` или `kill -9`: по проверке в GNOME 42.9 интерфейс `org.gnome.Shell.Eval` уже отключён, а `SIGHUP` не воспринимается как сигнал перезагрузки. Зато на `SIGTERM` процесс завершается штатно (exit 0), после чего `org.gnome.Shell@x11.service` (по умолчанию с `Restart=always` и `RestartSec=0ms`) тут же поднимает его без потерь: без coredump, без обрыва терминальных процессов и без срабатывания `OnFailure`, которое отключает все расширения.

Создайте `~/.local/bin/gnome-shell-mem-guard.sh` и выдайте права на выполнение (`chmod +x`):

```bash
#!/usr/bin/env bash
# Только для X11: мягкий перезапуск gnome-shell при превышении VmRSS+VmSwap и блокировке/простое
set -euo pipefail

readonly THRESHOLD_MB="${THRESHOLD_MB:-1536}"
readonly MIN_IDLE_SEC="${MIN_IDLE_SEC:-300}"
DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
fi

log() { printf '[gnome-shell-mem-guard] %s\n' "$*"; }

# В Wayland выходим сразу, чтобы не закрыть всю графическую сессию и окна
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

# При ошибке D-Bus считаем сессию активной (idle=0s) и пропускаем перезапуск, чтобы не мешать работе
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

Создайте парные юниты `~/.config/systemd/user/gnome-shell-mem-guard.service` и `.timer`:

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

Включите таймер и проверьте работу в режиме `--dry-run`:

```bash
systemctl --user daemon-reload
systemctl --user enable --now gnome-shell-mem-guard.timer
~/.local/bin/gnome-shell-mem-guard.sh --dry-run
# Пример реального вывода:
# [gnome-shell-mem-guard] OK: gnome-shell (PID=1544621) total=454MiB < threshold=1536MiB.

# Проверить журнал ежечасных запусков
journalctl --user -u gnome-shell-mem-guard.service -n 20
```

У такого подхода есть два важных ограничения. Во-первых, он **подходит только для сессии X11** (в Wayland сигнал `SIGTERM` для `gnome-shell` завершит все GUI-процессы, поэтому в начале скрипта стоит обязательная проверка). Во-вторых, хотя в X11 окна и процессы в терминалах сохраняются, экран всё равно мигнёт чёрным на `1~2` секунды — поэтому условие блокировки экрана или 5-минутного простоя необходимо, чтобы перезапуск не вмешался во время работы или записи экрана.

### 7.3 Высокая нагрузка GPU от `Blur my Shell`: цена `hacks-level=3` и компромисс

Если вы установили `Blur my Shell` (замеры ниже сняты на версии v47 под GNOME 42.9; в версиях для GNOME 45+ внутренняя реализация отличается) и включили `hacks-level=3` ради матового размытия терминала, загляните в функцию `_update_clipped_redraws` файла `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/extension.js`. При `HACKS_LEVEL === 3` расширение вызывает `Meta.add_clutter_debug_flags(..., DISABLE_CLIPPED_REDRAWS, null)`, отключая частичную перерисовку композитора: даже мигающий курсор начинает вызывать перерисовку всего экрана целиком.

Отдельный замер параметров расширения на той же RTX 4060 Ti показал: после отключения `hacks-level=3` и перехода на статическое размытие верхней панели и Dock нагрузка GPU упала с `37% / 1211MiB` до `17~20% / 979MiB`. Если хочется сохранить размытие терминала и при этом вдвое снизить нагрузку на видеокарту, самый простой компромисс — снизить `hacks-level` с `3` до `1`, оставив размытие окон приложений включённым:

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 1
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/blur true
```

Если в приоритете полноценное динамическое размытие и запаса по видеокарте хватает, можно оставить `hacks-level=3`, подстраховавшись ежечасным контролем памяти из раздела 7.2.

### 7.4 Сравнение до и после оптимизации (14,5 часа ночного прогона)

Ниже приведены повторные замеры системы после удаления `orca` и включения таймера контроля памяти из раздела 7.2 при **полностью сохранённом динамическом размытии `Blur my Shell`** спустя 14,5 часа ночной работы (измерялась обычная фоновая нагрузка всей системы, в отличие от изолированного теста уровней размытия в разделе 7.3):

| Показатель | До оптимизации | После оптимизации |
| :--- | :--- | :--- |
| Переключения контекста `cs` | `43k~66k/s` | `23k~26k/s` (снижение более чем вдвое) |
| Системные прерывания `in` | `24k~33k/s` | `15k~16.5k/s` |
| Простой CPU / load average (15m) | `82%~84%` / `2.37` | `90%~91%` / `1.58` |
| Суммарная память `gnome-shell` (RSS+Swap) | `3,632MiB` | `451MiB` (после 14,5 ч работы) |
| Нагрузка GPU / температура (с blur) | `40%` / `55°C` | `36%` / `50°C` |
| Заполнение Swap `zram0` | `98%` (`15.3/15.6GiB`) | `88%` (`13.7/15.6GiB`) |

Небольшое замечание напоследок: если после наведения порядка в рабочем столе `zram0` Swap всё равно держится выше 80%, причина уже не в `gnome-shell`. В первую очередь проверьте через `ps` или `smem` потребление памяти браузерами с множеством вкладок, IDE и локальными контейнерами.

### 7.5 X11 против Wayland и ручная перезагрузка расширений

По умолчанию Ubuntu 22.04 использует Wayland, но часть визуальных расширений и старых утилит стабильнее работает под X11 (переключить сессию можно через шестерёнку в правом нижнем углу экрана входа). Когда нужно подхватить вручную установленное расширение или сразу перезагрузить оболочку:

- **X11**: отправляйте `SIGTERM`, чтобы `systemd` мягко перезапустил Shell без закрытия окон и процессов в терминалах:
  ```bash
  kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
  ```
- **Wayland**: перезапуск Shell на месте не поддерживается — после изменения системных расширений нужно выйти из сессии и войти заново.

---

## 8. Резервное копирование и восстановление настроек

После настройки сохраните всю конфигурацию GNOME через `dconf dump` (это полнее, чем разрозненные вызовы `gsettings get`, и позволяет мгновенный откат) вместе со списком активных расширений:

```bash
# Сохранить список включённых расширений
gnome-extensions list --enabled > ~/gnome-extensions.list

# Выгрузить все настройки рабочего стола и расширений из /org/gnome/
dconf dump /org/gnome/ > ~/gnome-dconf.ini
```

На новой системе установите те же расширения и восстановите все настройки внешнего вида, клавиш и окон одной командой:

```bash
dconf load /org/gnome/ < ~/gnome-dconf.ini
```

---

> **Что читать дальше (полная серия)**: если хотите пойти дальше и построить единую тёмную систему для Ubuntu 22.04 / 24.04 — от **GRUB, Plymouth и GDM, тёмного матового стекла, шрифтов с `fontconfig` и `fcitx5` до CLI-инструментов, Qt5, VS Code / Cursor и Chrome**, включая разбор рассинхрона прозрачности Nautilus/Nemo и приоритетов `fontconfig` — переходите к оглавлению серии 👉 [Рабочая станция на Ubuntu · Оглавление серии](/ru/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/).

---

*Последнее обновление: 2026-12-17*
---

## Навигация по серии

- Оглавление: [Рабочая станция на Ubuntu · Оглавление серии](/ru/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- Следующая статья: [Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
