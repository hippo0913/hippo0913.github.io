---
title: "GRUB, Plymouth, GDM и экран блокировки Ubuntu с откатом"
date: 2026-12-03 18:40:00
updated: 2026-12-03 22:05:00
tags:
  - Среда Linux
categories:
  - Инструменты Linux
series: ubuntu-gnome
series_index: 5
description: "Замыкаем цикл от кнопки питания до блокировки: GRUB Tela и фикс progressive JPEG, Plymouth bgrt, безопасный GDM, ловушка Bash trap и полный откат."
cover: /img/ubuntu-gnome/04-boot-loop-cover.webp
---

В предыдущих трёх частях мы довели до идеала 99% того, что происходит после входа в систему: матовое стекло, одинаковую прозрачность файловых менеджеров, шрифты, ввод и прикладной стек от терминала до Chrome. Но стоит перезагрузить машину или нажать `Super+L`, как цельность мгновенно рушится: текстовое меню GRUB, стандартная заставка ядра, фирменный фиолетовый экран входа GDM и чужеродный экран блокировки.

Ошибка в пользовательских настройках чинится откатом `~/.config`, но уровень загрузчика и дисплейного менеджера — совсем другое дело: опечатка способна оставить систему на чёрном экране без графического входа. Поэтому в этой части действует жёсткое правило: **мы не перезаписываем ни один системный файл, принадлежащий пакетам ОС**. Каждый этап идёт через официальные механизмы расширения или отдельные каталоги и снабжён флагом `--restore` для полного возврата к заводскому виду.

<!-- more -->

---

## Архитектура сквозной загрузки и отката

От нажатия кнопки питания до повседневной блокировки сессии система проходит пять этапов: **меню загрузчика GRUB → экран загрузки ядра Plymouth → экран входа GDM → рабочий стол GNOME → пользовательский экран блокировки**.

Чтобы сохранить единую сумеречную сине-фиолетовую эстетику при минимальном риске, схема разделена на независимые слои с собственными точками отката:

{% mermaid %}
flowchart LR
    G["GRUB (Tela Sunset)"] --> P["Plymouth (тёмный bgrt)"]
    P --> GDM["GDM (автономный gresource)"]
    GDM --> D["GNOME Desktop (Fluent + Blur)"]
    D --> L["Lockscreen (unlockDialogBackground)"]
    L --> D

    RB1["Откат: apply-boot-theme.sh --restore"] -.-> G
    RB1 -.-> P
    RB2["Откат: apply-gdm-theme.sh --restore"] -.-> GDM
    RB3["Откат: restore.sh и dconf reset"] -.-> D
    RB3 -.-> L
{% endmermaid %}

Границы слоёв прозрачны:
- Уровень загрузки (GRUB + Plymouth) управляется скриптом `apply-boot-theme.sh`: при первом запуске сохраняет исходное состояние, поддерживает `--keep-plymouth` и полный откат через `--restore`;
- Экран входа (GDM) собирает отдельный `.gresource` в `/usr/local/share/gnome-shell/` и подключает его через `update-alternatives`, не касаясь системных файлов пакетов;
- Пользовательский слой (рабочий стол + блокировка) целиком живёт в `$HOME` и `dconf`, откатываясь через `restore.sh` из 1-й статьи.

Разберём каждый этап и реальные подводные камни.

---

## Этап 1: тема GRUB и ловушка Progressive JPEG

### 1. Выбор темы и изоляция каталога

Для GRUB берём **Tela (1080p)** из `vinceliuice/grub2-themes` (от того же автора, что `Fluent` и `Colloid`): лаконичный центрированный список и плоские иконки ОС. Разворачиваем её в отдельный каталог `/boot/grub/themes/tela-sunset/` и подставляем те же ночные обои `twilight-island-sea.jpg`:

```bash
git clone --depth=1 https://github.com/vinceliuice/grub2-themes.git /tmp/grub2-themes
sudo mkdir -p /boot/grub/themes/tela-sunset
sudo cp -r /tmp/grub2-themes/common/* /boot/grub/themes/tela-sunset/
sudo cp -r /tmp/grub2-themes/config/theme-1080p.txt /boot/grub/themes/tela-sunset/theme.txt
sudo cp -r /tmp/grub2-themes/assets/assets-color/icons-1080p /boot/grub/themes/tela-sunset/icons
sudo cp -r /tmp/grub2-themes/assets/assets-select/select-1080p/* /boot/grub/themes/tela-sunset/
```

### 2. Частая ловушка: почему оригинальные обои дают чёрный экран в GRUB

Просто скопировать `~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg` в `/boot/grub/themes/tela-sunset/background.jpg` кажется логичным, но на практике приводит к провалу по двум причинам:

1. Размер исходника — 11 МБ: GRUB работает до загрузки ядра и видеодрайверов, программно декодируя изображение одним потоком CPU; тяжёлый файл заметно тормозит вывод меню и нагружает фреймбуфер;
2. Главная причина — **Progressive JPEG**: многие качественные фото сохранены с прогрессивным кодированием (`SOF2`, многопроходный рендеринг для веба). Минималистичный модуль `jpeg` внутри GRUB надёжно декодирует только классический **Baseline JPEG (`SOF0`)**; встретив progressive, он тихо падает, и меню висит на глухом чёрном фоне.

Проверить формат можно одной командой `file`:

```bash
file ~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg
# Если в выводе есть слово "progressive", GRUB с высокой вероятностью покажет чёрный экран
```

### 3. Предобработка через Python Pillow: обрезка, затемнение и Baseline JPEG

Надёжнее заранее прогнать картинку через Python Pillow (`PIL`) в три шага:
- обрезать по центру до `1920x1080` ровно под `GRUB_GFXMODE=1920x1080`, чтобы GRUB не масштабировал кадр сам;
- слегка притемнить до `0.78` (`ImageEnhance.Brightness(...).enhance(0.78)`), чтобы белые пункты меню чётко читались поверх заката;
- принудительно сохранить с `progressive=False` (Baseline JPEG) — размер падает с **11 МБ** до ~**246 КБ**, и фон открывается мгновенно.

```python
#!/usr/bin/env python3
"""Подготовка обоев в 1080p Baseline JPEG для безопасного отображения в GRUB."""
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
            progressive=False,      # Важно: принудительно Baseline JPEG, иначе в GRUB будет чёрный экран
            subsampling="4:2:0",
        )

if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Использование: prepare_grub_bg.py <исходные_обои> <путь_вывода>")
    prepare_grub_background(sys.argv[1], sys.argv[2])
```

После конвертации проверьте формат и размер:

```bash
file /boot/grub/themes/tela-sunset/background.jpg
ls -lh /boot/grub/themes/tela-sunset/background.jpg
```

В выводе должно быть слово `baseline`, а размер — около **246 КБ**.

### 4. Проверенные ключи в `/etc/default/grub`

Задайте в `/etc/default/grub` четыре параметра (чтобы меню не скрывалось при одной ОС и фиксировалось разрешение 1080p):

```ini
GRUB_TIMEOUT_STYLE=menu
GRUB_TIMEOUT=3
GRUB_GFXMODE=1920x1080
GRUB_THEME="/boot/grub/themes/tela-sunset/theme.txt"
```

После сохранения обязательно пересоберите `/boot/grub/grub.cfg` командой `sudo update-grub`.

![Меню GRUB с темой Tela 1080p и затемнённым фоном сумеречного острова](/img/ubuntu-gnome/04-grub-tela-sunset.webp)

---

## Этап 2: минималистичный Plymouth `bgrt` и скрипт `apply-boot-theme.sh`

После отсчёта GRUB управление экраном во время загрузки ядра берёт **Plymouth**.

Вместо громоздких сторонних анимаций, которые нередко подтормаживают, лучший и самый чистый вариант — встроенная тема **`bgrt`**. Она берёт логотип производителя материнской платы из таблицы UEFI ACPI BGRT и рисует под ним сдержанный тёмный индикатор загрузки на чёрном фоне — стыкуясь без швов и с тёмным GRUB, и с тёмным GDM.

Вручную это две команды:

```bash
sudo update-alternatives --set default.plymouth /usr/share/plymouth/themes/bgrt/bgrt.plymouth
sudo update-initramfs -u
```

Чтобы объединить подготовку обоев, идемпотентную правку `/etc/default/grub`, переключение Plymouth и бэкап, завернём всё в скрипт `apply-boot-theme.sh`:
- однократный снимок заводского состояния в `/var/backups/ubuntu-gnome-boot-theme/` (повторный запуск не затрёт оригиналы);
- флаг `--keep-plymouth` — меняет только GRUB и не трогает `initramfs`;
- флаг `--restore` — полностью восстанавливает `/etc/default/grub`, удаляет тему, возвращает прежний Plymouth и перезапускает `update-grub` и `update-initramfs -u`.

<details>
<summary>Развернуть полный скрипт apply-boot-theme.sh (с --keep-plymouth и --restore)</summary>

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
Использование:
  sudo ./apply-boot-theme.sh --wallpaper <путь_к_обоям> --theme-src <каталог_темы_tela> [--keep-plymouth]
  sudo ./apply-boot-theme.sh --restore

Параметры:
  --wallpaper <path>   Исходные обои (автоматически затемняются и конвертируются в 1080p baseline JPEG)
  --theme-src <dir>    Подготовленный каталог темы Tela 1080p (с theme.txt, icons/ и т.д.)
  --keep-plymouth      Настроить только GRUB, не менять текущую тему Plymouth
  --restore            Полный откат GRUB и Plymouth к исходному состоянию
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "Ошибка: запустите скрипт через sudo." >&2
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
    echo "Резервная копия ${BACKUP_DIR}/grub.orig не найдена, восстановление GRUB пропущено." >&2
  else
    cp -a "${BACKUP_DIR}/grub.orig" "${GRUB_DEFAULT}"
    rm -rf "${THEME_DIR}"
    update-grub
    echo "[OK] GRUB восстановлен из резервной копии."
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
    echo "[OK] Plymouth и initramfs восстановлены."
  fi
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "Ошибка: укажите существующий файл обоев через --wallpaper." >&2
    exit 1
  fi
  if [[ -z "${THEME_SRC}" || ! -f "${THEME_SRC}/theme.txt" ]]; then
    echo "Ошибка: укажите каталог темы Tela с файлом theme.txt через --theme-src." >&2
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
  echo "[OK] Тема GRUB Tela Sunset применена:"
  file "${THEME_DIR}/background.jpg"

  if [[ "${KEEP_PLYMOUTH}" == "false" ]]; then
    if [[ -f "${BGRT_PLYMOUTH}" ]]; then
      update-alternatives --set default.plymouth "${BGRT_PLYMOUTH}"
      update-initramfs -u
      echo "[OK] Plymouth переключён на тёмный bgrt, initramfs обновлён."
    else
      echo "Примечание: ${BGRT_PLYMOUTH} не найден, текущая тема Plymouth сохранена."
    fi
  else
    echo "[SKIP] Задан --keep-plymouth, текущая заставка Plymouth сохранена."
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
      echo "Неизвестный аргумент: $1" >&2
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

## Этап 3: безопасная настройка экрана входа GDM (`update-alternatives` + изоляция прав)

### 1. Почему нельзя затирать системный `.gresource`

Многие старые инструкции предлагают подменить экран входа в лоб:

```bash
# Антипример: так делать нельзя!
sudo cp custom.gresource /usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource
```

У такого подхода два серьёзных минуса:
1. Сброс при обновлении — `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` принадлежит пакету `yaru-theme-gnome-shell`, и следующий `apt upgrade` молча вернёт фиолетовый экран;
2. Риск сломать вход — синтаксическая ошибка в CSS или потерянный ресурс не дадут GDM запуститься, и чинить придётся через TTY переустановкой пакетов.

В Ubuntu для GDM предусмотрен стандартный механизм **`update-alternatives`** (ссылка `/usr/share/gnome-shell/gdm-theme.gresource`). Мы собираем автономный файл `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource` и регистрируем его с приоритетом выше стандартного. Для отката достаточно `update-alternatives --remove` — система возвращается на стоковый Yaru мгновенно и без следов.

### 2. Сборка и подключение за три шага

#### Шаг 1: распаковка Yaru, патч CSS и сборка отдельного `.gresource`

Стили GDM упакованы в бинарный архив GResource. Извлекаем исходный `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` во временную папку утилитой `gresource`, добавляем подготовленные обои `gdm-sunset-bg.jpg` и дописываем в конец стилей правила для `#lockDialogGroup` и `.login-dialog`:

```css
/* Добавляется в конец распакованного CSS темы GDM */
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

Затем формируем манифест `.gresource.xml` со всеми исходными файлами плюс `gdm-sunset-bg.jpg` и собираем `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource` утилитой `glib-compile-resources` (пакет `libglib2.0-dev-bin`).

#### Шаг 2: регистрация через `update-alternatives` и проверка

Регистрируем собранный архив с приоритетом **`50`** (выше Yaru с **`15`** и дефолтного GNOME Shell с **`10`**):

```bash
sudo update-alternatives --install \
  /usr/share/gnome-shell/gdm-theme.gresource \
  gdm-theme.gresource \
  /usr/local/share/gnome-shell/gdm-sunset-theme.gresource 50
```

Проверяем результат:

```bash
update-alternatives --display gdm-theme.gresource
```

В выводе автоматический режим должен указывать на наш файл, при этом системные варианты `15` и `10` остаются нетронутыми:

```text
gdm-theme.gresource - автоматический режим
  лучшая версия ссылки — /usr/local/share/gnome-shell/gdm-sunset-theme.gresource.
 Ссылка сейчас указывает на /usr/local/share/gnome-shell/gdm-sunset-theme.gresource
  ссылка gdm-theme.gresource указывает на /usr/share/gnome-shell/gdm-theme.gresource
/usr/local/share/gnome-shell/gdm-sunset-theme.gresource - приоритет 50
/usr/share/gnome-shell/gnome-shell-theme.gresource - приоритет 10
/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource - приоритет 15
```

#### Шаг 3: изоляция прав пользователя `gdm` и отдельная база dconf

После сборки `.gresource` многие удивляются, почему на экране входа остался стандартный чёрный курсор и дефолтный шрифт. Причина в **изоляции прав**: GDM работает от системного пользователя `gdm`, а домашние каталоги `/home/<user>` в Ubuntu имеют права `750`, поэтому `gdm` не может читать `~/.local/share/icons` и `~/.local/share/fonts`.

Решение простое — копируем нужный минимум в общесистемные каталоги только для чтения:
1. **Курсор**: копируем `Bibata-Modern-Ice` в `/usr/share/icons/Bibata-Modern-Ice`;
2. **Шрифты**: копируем `Inter` (2 вариативных файла) и `HarmonyOS Sans SC` (4 начертания) в `/usr/local/share/fonts/gdm-ui/` с правами `0644`/`0755` и выполняем `sudo fc-cache -fv`;
3. **База dconf для GDM**: записываем 6 строк в `/etc/dconf/db/gdm.d/01-custom-theme`:

```ini
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
```

Убедитесь, что в `/etc/dconf/profile/gdm` указано `system-db:gdm`, и пересоберите бинарную базу командой `sudo dconf update`.

### 3. Инженерная ловушка в Bash: `set -u` + `local` + `trap RETURN`

Во время автоматизации сборки GDM я наткнулся на хитрый баг Bash, который стоит разобрать отдельно.

**Симптом**: в скрипте включён строгий режим `set -euo pipefail`, а в функции сборки `.gresource` написана на вид аккуратная автоочистка временного каталога:

```bash
# Ошибка: после возврата из функции может возникнуть "workdir: unbound variable"
build_gresource() {
  local workdir
  workdir="$(mktemp -d)"
  trap 'rm -rf "$workdir"' RETURN
  # ... распаковка, патч CSS, сборка ...
}

build_gresource && install_alternative && update_gdm_dconf
```

При запуске `build_gresource` успешно собирает файл, но на возврате из следующей функции скрипт внезапно падает:

```text
./apply-gdm-theme.sh: line 42: workdir: unbound variable
```

Вся цепочка `&& install_alternative && update_gdm_dconf` обрывается на полпути.

**Причина**:
1. `trap` в Bash не является лексическим замыканием — выражение вычисляется **в динамической области видимости в момент срабатывания**;
2. `trap '...' RETURN` занимает один глобальный слот на процесс shell и **не сбрасывается сам после первого возврата** — он повторно срабатывает при выходе из следующих функций;
3. К этому моменту локальная переменная `workdir` уже уничтожена, и при включённом `set -u` (`nounset`) подстановка `"$workdir"` валит скрипт.

**Надёжное решение**:
- **Предпочтительно**: не вешать `RETURN`-trap на `local`-переменные; завести глобальную переменную уровня скрипта `WORK_DIR=""` с единым `trap cleanup EXIT` и чистить её явно в конце функции;
- **Альтернатива**: если всё же нужен `RETURN`-trap, использовать безопасное раскрытие `${workdir:-}` и сразу снимать обработчик через `trap - RETURN`.

```bash
# Рекомендуемый вариант: глобальная переменная скрипта + обработчик EXIT
WORK_DIR=""
cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

build_gresource() {
  WORK_DIR="$(mktemp -d)"
  # ... распаковка, патч CSS, сборка ...
  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}
```

### 4. Готовый скрипт установки и отката `apply-gdm-theme.sh`

Ниже — полный очищенный скрипт с безопасной очисткой временного каталога и флагом `--restore`:

<details>
<summary>Развернуть полный скрипт apply-gdm-theme.sh (установка и откат --restore)</summary>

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
Использование:
  sudo ./apply-gdm-theme.sh --wallpaper <путь_к_обоям> [--user-home <домашний_каталог>]
  sudo ./apply-gdm-theme.sh --restore

Примечания:
  - Системные пакетные файлы .gresource не изменяются;
  - Ресурс собирается в /usr/local/share/gnome-shell/gdm-sunset-theme.gresource и подключается через update-alternatives;
  - Курсор Bibata-Modern-Ice и шрифты Inter / HarmonyOS Sans SC копируются в системные каталоги для обхода изоляции прав gdm.
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "Ошибка: запустите скрипт через sudo." >&2
    exit 1
  fi
}

check_deps() {
  local cmd
  for cmd in gresource glib-compile-resources update-alternatives dconf fc-cache python3; do
    if ! command -v "${cmd}" >/dev/null 2>&1; then
      echo "Не найдена команда: ${cmd} (установите libglib2.0-dev-bin, dconf-cli, fontconfig, python3-pil)" >&2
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
    echo "Ошибка: не найден базовый файл Yaru ${YARU_GRESOURCE}" >&2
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

  # 1. Копируем курсор в системный каталог, чтобы обойти ограничения доступа gdm к /home/<user>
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

  # 2. Копируем Inter (2 вариативных файла) и HarmonyOS Sans SC (4 веса) в системный каталог шрифтов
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
    echo "Ошибка: укажите существующий файл обоев через --wallpaper." >&2
    exit 1
  fi

  check_deps
  build_gresource
  update-alternatives --install "${ALT_LINK}" "${ALT_NAME}" "${CUSTOM_GRESOURCE}" "${ALT_PRIORITY}"
  update-alternatives --auto "${ALT_NAME}"
  sync_gdm_assets
  apply_gdm_dconf

  echo "[OK] Безопасная тёмная тема GDM установлена:"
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

  echo "[OK] GDM безопасно возвращён к системной теме Yaru:"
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
      echo "Неизвестный аргумент: $1" >&2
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

![Экран входа GDM в тёмном матовом стиле с закатным фоном из gdm-sunset-theme.gresource](/img/ubuntu-gnome/04-gdm-login-frosted.webp)

---

## Этап 4: бесшовный пользовательский экран блокировки

Важно не путать два разных экрана: **GDM** запускается пользователем `gdm` при включении и выходе из сессии, а **экран блокировки** по `Super+L` рисуется вашим текущим процессом GNOME Shell.

Чтобы экран блокировки полностью совпадал по атмосфере с рабочим столом и GDM, задаём две настройки:

1. **Фон через расширение `unlockDialogBackground`** (`/org/gnome/shell/extensions/unlock-dialog-background/`), указав те же сумеречные обои для светлого и тёмного URI (замените `/home/<user>` на свой путь):

```bash
dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"

dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri-dark \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"
```

2. **Размытие экрана блокировки в `Blur my Shell`** (включённое ещё в 1-й статье):

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/lockscreen/blur true
```

Сразу проверим обе ветки `dconf`:

```bash
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/
```

Нажмите `Super+L`: рабочий стол мягко размоется в те же сумеречные обои, а после ввода пароля мгновенно вернётся обратно. Цикл от кнопки питания до повседневной блокировки замкнут.

![Пользовательский экран блокировки с twilight-island-sea.jpg и гауссовым размытием Blur my Shell](/img/ubuntu-gnome/04-lockscreen-blur.webp)

---

## Итоги блока: глобальная матрица отката и чек-лист проверки для 22.04 / 24.04

За эти четыре части мы прошли рабочий стол, шрифты, IME, терминал, Qt5, браузер и цепочку загрузки. Чтобы любой слой можно было откатить за секунду, а новую машину проверить одной прогонкой, сводим всё в две таблицы.

### 1. Послойная матрица отката в одну команду

| Слой | Компоненты и затронутые пути | Команда отката | Как вступает в силу |
| :--- | :--- | :--- | :--- |
| **1. Рабочий стол / GTK / dconf** | `Fluent-round-Dark`, `Colloid-Dark`, `Blur my Shell`, `~/.config/gtk-3.0/gtk.css`, `~/.config/gtk-4.0/gtk.css` | Запустить `~/.local/share/desktop-theme-backup-<timestamp>/restore.sh` | `nautilus -q` + перелогин |
| **2. Шрифты / fontconfig / IME / клавиши** | `~/.config/fontconfig/fonts.conf`, `~/.config/fcitx5/`, `show-desktop` | Убрать `fonts.conf` и выполнить `fc-cache -fv`; вернуть бэкап `~/.config/fcitx5/` и `fcitx5-remote -r`; `gsettings reset org.gnome.desktop.wm.keybindings show-desktop` | Сразу (перезапуск приложений) |
| **3. Терминал CLI / Qt5 / редакторы** | `eza` / `bat` / `btop` / `fastfetch`, `QT_QPA_PLATFORMTHEME=qt5ct`, `~/.config/qt5ct/`, `settings.json` VS Code и Cursor | Убрать алиасы из `.zshrc` и `QT_QPA_PLATFORMTHEME`, удалить `~/.config/qt5ct/`, вернуть бэкапы `settings.json` | Новое окно терминала / перезапуск приложения |
| **4. Тёмный Chrome** | `~/.config/google-chrome/Default/Preferences` | Закрыть все процессы Chrome и выполнить `./apply-chrome-theme.sh --restore` | Повторный запуск Chrome |
| **5. Экран входа GDM** | `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`, `/etc/dconf/db/gdm.d/01-custom-theme`, `/usr/local/share/fonts/gdm-ui/` | Выполнить `sudo ./apply-gdm-theme.sh --restore` (удалит запись alternatives, dconf и пересоберёт кэш) | При следующем выходе или перезапуске GDM |
| **6. GRUB / Plymouth** | `/etc/default/grub`, `/boot/grub/themes/tela-sunset/`, `default.plymouth` | Выполнить `sudo ./apply-boot-theme.sh --restore` (вернёт конфиги и выполнит `update-grub` и `update-initramfs -u`) | При следующей перезагрузке |

### 2. Сводный чек-лист проверки для Ubuntu 22.04 LTS / 24.04 LTS

Прогоните этот набор read-only команд на **Ubuntu 22.04.5 LTS (GNOME 42.9 + Blur my Shell v47 + GTK3 Nautilus)** или **Ubuntu 24.04.5 LTS (GNOME 46.0 + Blur my Shell v78 + GTK4 Nautilus)** — он сразу покажет статус всех слоёв:

```bash
# 1. Темы, курсор, шрифты и горячие клавиши в gsettings
gsettings get org.gnome.desktop.interface gtk-theme
gsettings get org.gnome.desktop.interface icon-theme
gsettings get org.gnome.desktop.interface cursor-theme
gsettings get org.gnome.desktop.interface font-name
gsettings get org.gnome.desktop.interface monospace-font-name
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# 2. Сильная привязка fontconfig и защита цветных эмодзи (Inter + HarmonyOS Sans SC, Sarasa, embeddedbitmap=True)
fc-match -s sans-serif | head -n 6
fc-match -s monospace | head -n 6
fc-match -s "Inter:lang=zh-cn" | head -n 5
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'

# 3. Сводная панель проверки GTK / Qt5
fastfetch

# 4. Фон и размытие экрана блокировки
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/

# 5. Регистрация GDM в update-alternatives и база dconf
update-alternatives --display gdm-theme.gresource
cat /etc/dconf/db/gdm.d/01-custom-theme

# 6. Тема GRUB, кодировка Baseline JPEG и Plymouth
grep -E '^GRUB_(TIMEOUT_STYLE|TIMEOUT|GFXMODE|THEME)=' /etc/default/grub
file /boot/grub/themes/tela-sunset/background.jpg
update-alternatives --display default.plymouth | head -n 5
```

> 💡 **Памятка по переносу между 22.04 и 24.04**: шрифты, иконки, `fontconfig`, `fcitx5`, CLI-стек, `qt5ct`, Chrome, GRUB/Plymouth и GDM переносятся 1:1. Отличаются ровно две точки:
> - **Путь CSS для плотного фона Nautilus**: в 22.04 — `~/.config/gtk-3.0/gtk.css`, в 24.04 — `~/.config/gtk-4.0/gtk.css` (обёртка через `@import` без порчи симлинка);
> - **Параметры Blur my Shell**: на 22.04 (v47) — `opacity=190` / `brightness=1.0` / `hacks-level=3` (для десктопа на X11 + дискретной карте; на ноутбуке `2`), на 24.04 (v78) — `opacity=205` / `pipeline_default` `brightness=0.6` и выключенный `dynamic-opacity`.

Теперь от нажатия кнопки питания до работы в приложениях система проходит единый визуальный маршрут: затемнённый GRUB Tela, минималистичный `bgrt`, тёмный GDM, динамические обои и сквозная тёмная оболочка.

> **Продолжение для терминальной разработки**: если пишете C/C++ или Markdown прямо в терминальном Vim, переходите к 6-й части серии 👉 [Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/).

---

## Навигация по серии

| № | Статья | Основное содержание |
| :-: | :--- | :--- |
| `#0` | [Рабочая станция на Ubuntu · Оглавление серии](/ru/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Архитектура, эстетика и базовые стенды |
| `#1` | [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/) | Расширения, Extension Manager и стартовая настройка |
| `#2` | [Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + XML-обои, Blur my Shell и фикс Nautilus/Nemo |
| `#3` | [Шрифты Ubuntu, fontconfig, fcitx5 и горячие клавиши](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, strong-привязка и фиксы Ctrl+C / Win+D |
| `#4` | [Тёмная тема Ubuntu: CLI, Qt5, VS Code/Cursor и Chrome](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, палитра qt5ct, редакторы и скрипт Chrome |
| **`#5`** | **[GRUB, Plymouth, GDM и экран блокировки Ubuntu с откатом](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/)** (эта статья) | **Фикс progressive JPEG, Plymouth bgrt, безопасный GDM, блокировка и матрица отката** |
| `#6` | [Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/) | Терминальная IDE: vimplus + coc.nvim + clangd и предпросмотр Markdown |
| `#7` | [Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Прозрачный Catppuccin Mocha, плотные скруглённые окна, капсульный статус-бар и защита больших файлов |
| `#8` | [Инструменты Ubuntu: VS Code, Cursor, tmux, delta, fzf, Typora](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Доводка VS Code/Cursor, нативный tmux без плагинов, delta/fzf/fd/zoxide и Typora/Guake/gedit |
