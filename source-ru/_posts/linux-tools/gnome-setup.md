---
title: "Настройка Ubuntu 22.04 GNOME: расширения и gsettings"
date: 2026-04-02 16:00:00
updated: 2026-11-30 21:35:00
tags:
  - Среда Linux
categories:
  - Инструменты Linux
series: ubuntu-gnome
series_index: 1
description: "Пошаговая настройка Ubuntu 22.04 / GNOME 42.9 / X11: ускорение анимаций, темы, 14 расширений, полезные gsettings, X11 vs Wayland и бэкап dconf."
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

# Перезапустить GNOME Shell (работает только в X11; в Wayland нужен перелогин)
killall -HUP gnome-shell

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

## 7. Типичные проблемы и решения

### 7.1 Высокое потребление памяти GNOME Shell

```bash
# Проверить потребление памяти
ps aux | grep gnome-shell

# Поиск конфликтующего расширения: отключить все и включать по одному
gnome-extensions list --enabled | while read ext; do gnome-extensions disable "$ext"; done
# Затем включайте по одному, пока не найдёте источник утечки
```

### 7.2 X11 против Wayland

По умолчанию Ubuntu 22.04 использует Wayland, но часть расширений (включая эффекты семейства Compiz) стабильнее работает под X11. Переключить сессию можно через шестерёнку в правом нижнем углу экрана входа:

- **X11**: можно перезапустить Shell командой `killall -HUP gnome-shell`, высокая совместимость расширений.
- **Wayland**: более безопасный и плавный, но не все расширения совместимы, а при падении Shell приходится заново входить в систему.

Если используете расширения Compiz, лучше выбрать X11.

### 7.3 Расширение не появляется после установки

После ручной установки расширений GNOME Shell нужно перезапустить:
- X11: `killall -HUP gnome-shell`
- Wayland: завершить сеанс и войти заново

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

*Последнее обновление: 2026-12-03*
---

## Навигация по серии

- Оглавление: [Рабочая станция на Ubuntu · Оглавление серии](/ru/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- Следующая статья: [Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
