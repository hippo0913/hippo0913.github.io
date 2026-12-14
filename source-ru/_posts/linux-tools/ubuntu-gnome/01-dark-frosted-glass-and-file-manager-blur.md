---
title: "Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo"
date: 2026-12-03 18:10:00
updated: 2026-12-03 22:05:00
tags:
  - Среда Linux
categories:
  - Инструменты Linux
series: ubuntu-gnome
series_index: 2
description: "Тёмное матовое стекло в Ubuntu 22.04/24.04 GNOME: нативные XML-обои день/ночь, Blur my Shell v47/v78 и выравнивание прозрачности Nautilus и Nemo."
cover: /img/ubuntu-gnome/01-blur-cover.webp
---

> hippo: Ранее я писал вводную заметку [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/) про Extension Manager, User Themes и базовые ключи `gsettings`. Но спустя время стандартной сине-серой оболочке стало не хватать визуальной цельности — поэтому я перевёл основную и вспомогательную машины на единую инженерную схему **тёмного матового стекла (Dark Frosted Glass) + динамической смены тёплых и холодных морских обоев**.

Это **2-я** статья серии (1-я из блока сквозного оформления). Сначала заложим фундамент: скрипт резервного копирования и отката, темы GTK / Shell / значков / курсора и парящий Dock. Затем настроим динамические обои на нативном XML GNOME без фоновых процессов и откалибруем `Blur my Shell` под обе версии Ubuntu. В финале разберём с цифрами навязчивый баг: **почему однопанельный Nautilus и двухпанельный Nemo рядом на одном экране имеют разную прозрачность размытия**.

Сначала зафиксируем два реальных тестовых стенда (все дальнейшие отличия привязаны именно к ним):

| Параметр | Основная машина (Среда A) | Вспомогательная машина (Среда B) |
| :--- | :--- | :--- |
| ОС | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS |
| Сессия | GNOME Shell 42.9 (X11 / Mutter) | GNOME Shell 46.0 (X11) |
| Расширение размытия | Blur my Shell v47 | Blur my Shell v78 |
| Файловые менеджеры | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo |
| Основной терминал | Terminator 2.1.1 | Terminator 2.1.3 |

Визуальная идея проста: **днём — тёплое спокойное море, ночью — сине-фиолетовый вечерний остров**; верхняя панель, Dock, файловые менеджеры, терминалы и системные утилиты уходят в тёмное графитовое матовое стекло, а браузер и редакторы остаются с плотным непрозрачным фоном ради комфорта при долгом чтении кода.

<!-- more -->

---

## 1. Сначала страховка: снимок конфигурации и скрипт `restore.sh`

Главная ошибка при тюнинге GNOME — править GTK CSS и `dconf` вживую без возможности быстро вернуться назад. Наше правило: **до любых правок создаём снимок состояния с готовым исполняемым `restore.sh` внутри**.

Скрипт ниже сохраняет весь `/org/gnome/` из `dconf`, а также `~/.config/gtk-3.0`, `~/.config/gtk-4.0` и `~/.config/terminator/config` в каталог `~/.local/share/desktop-theme-backup-<timestamp>/` (флаг `cp -a` сохраняет симлинки `gtk-4.0`, типичные для 24.04) и генерирует переносной `restore.sh` без захардкоженных путей:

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
echo "Восстановлены настройки GNOME / GTK / Terminator из $BDIR. Выполните nautilus -q или перелогиньтесь."
EOF

chmod +x "$BDIR/restore.sh"
echo "Снимок создан: $BDIR"
```

Сохраните скрипт как `backup-desktop.sh` и запустите — теперь есть гарантированная точка отката.

---

## 2. Базовая тройка тем и парящий Dock

Как включить **User Themes** и **Dash to Dock** через Extension Manager, уже разобрано в первой статье [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/). Переходим сразу к финальной тройке оформления (всё ставится в домашний каталог без мусора в `/usr/share`):

### 2.1 Установка трёх компонентов темы

**1. Тема GTK / GNOME Shell: `Fluent-round-Dark`**

Из репозитория `vinceliuice/Fluent-gtk-theme`: мягкие скругления и тонкая светлая обводка отлично работают как основа под тёмное матовое стекло:

```bash
git clone --depth=1 https://github.com/vinceliuice/Fluent-gtk-theme.git /tmp/Fluent-gtk-theme
cd /tmp/Fluent-gtk-theme
# Для 22.04: установка тёмной скруглённой темы в ~/.themes/
./install.sh -c dark --tweaks round
# Для 24.04: если нужно подключить GTK4 / libadwaita, добавьте флаг -l
```

**2. Тема значков: `Colloid-Dark` (классические небесно-голубые папки)**

Из `vinceliuice/Colloid-icon-theme` с ключом `-t default`, чтобы сохранить классические небесно-голубые папки — они отлично читаются на тёмно-графитовом стекле и перекликаются с акцентами терминала и Qt5:

```bash
git clone --depth=1 https://github.com/vinceliuice/Colloid-icon-theme.git /tmp/Colloid-icon-theme
cd /tmp/Colloid-icon-theme
./install.sh -t default
```

**3. Тема курсора: `Bibata-Modern-Ice` (32px)**

Скачайте `Bibata-Modern-Ice.tar.xz` из релизов `ful1e5/Bibata_Cursor` и распакуйте в `~/.icons/` (или `~/.local/share/icons/`). Светлый контур с ледяным оттенком хорошо заметен и на тёмных обоях, и в редакторах, а размер `cursor-size=32` сбалансирован по пропорциям.

### 2.2 Применение тем и тонкая настройка Dash to Dock

Применяем всю связку и настраиваем парящую нижнюю панель одной серией команд `gsettings`:

```bash
# Тёмная схема и базовая тройка тем
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'
gsettings set org.gnome.desktop.interface gtk-theme 'Fluent-round-Dark'
gsettings set org.gnome.desktop.interface icon-theme 'Colloid-Dark'
gsettings set org.gnome.desktop.interface cursor-theme 'Bibata-Modern-Ice'
gsettings set org.gnome.desktop.interface cursor-size 32

# Включение User Themes и темы GNOME Shell
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'Fluent-round-Dark'

# Параметры парящей полупрозрачной капсулы Dash to Dock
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

Три важных нюанса:
- `transparency-mode='FIXED'`: динамическая прозрачность по умолчанию резко делает Dock непрозрачным при разворачивании любого окна; фиксированная прозрачность вместе с `Blur my Shell` выглядит гораздо стабильнее.
- `background-color='#141720'` + `background-opacity=0.25`: лёгкий холодный сине-серый оттенок вместо глухого чёрного подчёркивает вечерние обои и не съедает фон.
- `extend-height=false` + `dash-max-icon-size=36` + `running-indicator-style='DOTS'`: компактная парящая капсула внизу с точками активных окон оставляет больше вертикального пространства под код.

![Вид темы Fluent-round-Dark с классическими голубыми папками Colloid-Dark](/img/ubuntu-gnome/01-colloid-dark-folders.webp)

---

## 3. Динамические обои день/ночь на нативном XML GNOME (0 фоновых процессов, 0% CPU)

Для смены обоев по времени суток часто ставят отдельные демоны или задачи в `cron`, хотя библиотека `gnome-desktop` из коробки умеет работать с **XML-таймлайнами обоев**. Композитор сам переключает кадры и плавные переходы по системным часам — **без лишних фоновых процессов и нагрузки на CPU**.

Положим в `~/Pictures/Wallpapers/Sunset/` две фотографии одной сцены в разном освещении:
- `sunset-calm-sea.jpg` — тёплое спокойное дневное море;
- `twilight-island-sea.jpg` — сине-фиолетовый вечерний остров.

В том же каталоге создадим `~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml`:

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

  <!-- 06:00 - 17:30: тёплое спокойное море днём (11.5 ч = 41400 с) -->
  <static>
    <duration>41400.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</file>
  </static>

  <!-- 17:30 - 18:30: плавный закатный переход (1 ч = 3600 с) -->
  <transition type="overlay">
    <duration>3600.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</to>
  </transition>

  <!-- 18:30 - 05:30: ночной сине-фиолетовый остров (11 ч = 39600 с) -->
  <static>
    <duration>39600.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</file>
  </static>

  <!-- 05:30 - 06:00: рассветный переход обратно к дневному фону (0.5 ч = 1800 с) -->
  <transition type="overlay">
    <duration>1800.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</to>
  </transition>
</background>
```

{% note warning %}
**Важная ловушка**: парсер XML-обоев GNOME **не раскрывает `~` и `$HOME`** — в тегах `<file>`, `<from>` и `<to>` нужны только абсолютные пути. После копирования шаблона замените `/home/<user>` на свой фактический `$HOME` (например, `sed -i "s|/home/<user>|$HOME|g" ~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml`).
{% endnote %}

### Как работают таймлайн и `<transition type="overlay">`

Сумма четырёх интервалов точно равна суткам: `41400.0 + 3600.0 + 39600.0 + 1800.0 = 86400.0` секунд.
- `<starttime>` задаёт опорную точку `06:00:00` в прошлом; GNOME берёт остаток от деления разницы текущего времени на 86400 и попадает в нужный отрезок.
- `<transition type="overlay">` линейно смешивает текстуры `<from>` и `<to>` пропорционально прошедшему времени: с 17:30 до 18:30 фон за окнами незаметно перетекает из тёплого золота в глубокий сумеречный сине-фиолетовый.

При установке обоев обязательно задавайте оба ключа — `picture-uri` и `picture-uri-dark` (в тёмном режиме `prefer-dark` GNOME читает именно `picture-uri-dark`):

```bash
XML_URI="file://$HOME/Pictures/Wallpapers/Sunset/sunset-dynamic.xml"
gsettings set org.gnome.desktop.background picture-uri "$XML_URI"
gsettings set org.gnome.desktop.background picture-uri-dark "$XML_URI"
gsettings set org.gnome.desktop.background picture-options 'zoom'
```

![Сравнение динамических XML-обоев GNOME: тёплое дневное море и ночной сумеречный остров](/img/ubuntu-gnome/01-sunset-day-night.webp)

---

## 4. Точная настройка `Blur my Shell` по версиям (22.04 v47 против 24.04 v78)

За эффект матового стекла отвечает **Blur my Shell**. Включаем размытие для верхней панели (`panel`), Dock (`dash-to-dock`), обзора (`overview`), папок приложений (`appfolder`), экрана блокировки (`lockscreen`) и окон приложений (`applications`).

### Почему нужен белый список (`enable-all=false`) без браузеров

Не включайте опцию «размывать все окна» (`enable-all`). В этом режиме полупрозрачными становятся Chrome / Firefox, просмотрщики изображений и видеоплееры: сквозь светлые страницы просвечивают обои, а в тёмных сценах видео видны ярлыки рабочего стола — это быстро утомляет глаза и искажает цвета.

Практичная граница: **размытие получают только файловые менеджеры, терминалы и системные утилиты**, а браузеры и IDE остаются плотными. Проверенный белый список для обеих машин:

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

### Отличия параметров 22.04 (v47) и 24.04 (v78)

Между версиями расширения для двух LTS прошло больше тридцати релизов — конвейер рендеринга изменился, поэтому одинаковые числа дают разную картинку:

| Параметр / механизм | Ubuntu 22.04 (Blur my Shell v47) | Ubuntu 24.04 (Blur my Shell v78) | Причина настройки |
| :--- | :--- | :--- | :--- |
| `applications/opacity` | `190` (~74.5%) | `205` (~80.4%) | В v78 затемнена размытая подложка, поэтому непрозрачность окна чуть выше для контрастности текста |
| `brightness` | `1.0` | `0.6` в `pipeline_default` | В v47 затемнение даёт сам тёмный фон окна; v78 использует переиспользуемые пайплайны с притемнением подложки |
| `sigma` (радиус размытия) | `30` | `30` | 30px полностью убирает мелкие детали обоев, оставляя мягкие цветовые пятна |
| `hacks-level` | **`3`** (отключение clipped redraws) | По умолчанию | На GNOME 42 + X11 + NVIDIA полностью убирает вертикальные полосы и шлейфы (`gnome-shell#2857`); для ноутбуков подойдёт `2` |
| `dynamic-opacity` | — | `false` (выключено) | Убирает мигание прозрачности при переключении фокуса между окнами |

Применение ключевых параметров под нужную версию Ubuntu:

```bash
# --- Ubuntu 22.04 (Blur my Shell v47) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 190
dconf write /org/gnome/shell/extensions/blur-my-shell/brightness 1.0
dconf write /org/gnome/shell/extensions/blur-my-shell/sigma 30
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 3

# --- Ubuntu 24.04 (Blur my Shell v78) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 205
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/dynamic-opacity false
# В v78 параметры sigma=30 и brightness=0.6 задаются в Extension Manager -> Blur my Shell -> Pipelines -> pipeline_default
```

{% note info %}
**Зачем на 22.04 (GNOME 42 X11 + NVIDIA) ставить `hacks-level = 3`?** В `Blur my Shell` v47 уровни `hacks-level=1/2` лишь форсируют перерисовку каждые 3 кадра через `PaintSignals`, не отключая частичную обрезку перерисовки Mutter/Clutter (`gnome-shell#2857`), а открытие нового размытого окна сбрасывает сигналы старых. В итоге при движении окна кандидатов IME или мигании курсора терминала на фоне застывают вертикальные полосы. Уровень `hacks-level=3` выставляет `Clutter.DrawDebugFlag.DISABLE_CLIPPED_REDRAWS`, отключая clipped redraws на уровне композитора и убирая артефакты **при полном сохранении динамического размытия**.

**Выбор под железо**: на десктопе с дискретной видеокартой смело ставьте `hacks-level=3` — накладные расходы минимальны, а картинка идеальна. На ноутбуках, где важна автономность, оставьте `hacks-level=2`, исключите терминалы из белого списка `applications` (используйте встроенную прозрачность терминала) и при желании включите статическое размытие панели (`panel/static-blur=true`).
{% endnote %}

### Небольшой фикс для v47 в 22.04: согласованность имени `blur-actor`

При проверке `Blur my Shell` v47 на Ubuntu 22.04 нашлась тонкость в исходнике `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js`: метод `set_window_opacity()` пропускает слой размытия по условию `child.name !== "blur-actor"`, чтобы снижать непрозрачность только самого окна, не затрагивая подложку размытия.

Проверьте в своей копии v47, указано ли явно `name: "blur-actor"` при создании `new Clutter.Actor({ ... })` и совпадает ли строка с проверкой. Если имя отсутствует или отличается, вместе с окном тускнеет и сам слой blur, из-за чего стекло выглядит мутным:

```javascript
// ~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js
// Имя контейнера размытия должно строго совпадать с фильтром в set_window_opacity()
let blur_actor = new Clutter.Actor({
    name: "blur-actor",
    // ...остальные свойства без изменений
});

// В set_window_opacity() проверка child.name !== "blur-actor" защищает слой размытия от лишнего затухания
```

После правки перезапустите GNOME Shell в X11 через `Alt + F2` → `r` → `Enter` (после обновлений расширения в Extension Manager стоит проверить этот участок повторно).

---

## 5. Глубокий разбор бага: разная прозрачность Nautilus и Nemo

Как только каркас был собран, вылез самый показательный и неочевидный дефект всей настройки.

### 5.1 Симптом

Я ежедневно пользуюсь обоими файловыми менеджерами: встроенным **Nautilus** для быстрого просмотра папок и двухпанельным **Nemo** (`F3`) для переноса файлов. Когда оба окна встали рядом на фоне закатных обоев, разница бросалась в глаза сразу:

- **Nemo** давал ровное плотное графитовое матовое стекло с чётким текстом;
- **Nautilus** на 22.04 поначалу вообще **не размывался**; а когда размытие заработало, на обеих версиях Ubuntu он оказался **заметно прозрачнее и белёсее** соседнего Nemo — тёплые блики обоев пробивали список файлов насквозь.

### 5.2 Диагностика: смотрим факты через утилиты X11

Вместо гадания по CSS проверим оба окна тремя инструментами X11:

```bash
# 1. Кликните по очереди по окнам Nautilus и Nemo, чтобы узнать WM_CLASS (важен второй элемент res_class)
xprop WM_CLASS

# 2. Проверьте глубину цвета X11 (24-bit без альфы против 32-bit ARGB с каналом прозрачности)
xwininfo | grep -E "Window id:|Depth:"
```

Вывод на обеих машинах сразу указал на причину:

```text
# Ubuntu 22.04 (GTK3 Nautilus 42 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "Org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24

# Ubuntu 24.04 (GTK4 Nautilus 46 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24
```

Чтобы перевести ощущение «выглядит белёсым» в числа, я снял два замера через `XGetImage` из `libX11` в одних и тех же координатах экрана поверх тех же обоев: итоговые композитные пиксели `RGB` корневого окна (реальная яркость и оттенок) и сырые `ARGB`-пиксели Pixmap самого окна (старший байт альфа-канала — полупрозрачно ли окно ещё до попадания в `Blur my Shell`). Обе наложившиеся причины стали очевидны.

### 5.3 Две наложившиеся причины

1. **Причина A (чувствительность белого списка к регистру)**:
   `Blur my Shell` сверяет белый список со вторым полем `WM_CLASS` (`res_class`) **с учётом регистра**. У GTK3-версии Nautilus 42 в Ubuntu 22.04 класс начинается с заглавной `O` — **`Org.gnome.Nautilus`**, и только в GTK4 Nautilus 46 (Ubuntu 24.04) его привели к нижнему регистру **`org.gnome.Nautilus`**. При указании только строчного имени 22.04 вообще не применяла blur к Nautilus.
2. **Причина B (`Depth 24` против `Depth 32` — «двойная полупрозрачность»)**:
   Nemo рисует в `Depth: 24` без альфа-канала: его окно на 100% непрозрачно, и `Blur my Shell` применяет **один слой** прозрачности и размытия.
   Nautilus же — окно `Depth: 32` (ARGB), а тема `Fluent-round-Dark` в таблицах стилей GTK3 и GTK4 задаёт для `.nautilus-window` полупрозрачный фон `rgba(..., 0.5)`. В итоге прозрачность перемножается дважды (**альфа темы × opacity расширения**): итоговая непрозрачность падает почти вдвое, светлые участки обоев просвечивают напрямую, и окно выглядит белёсым.

Сравнительная схема цепочки рендеринга и решения:

{% mermaid %}
flowchart LR
    subgraph NEMO["Штатная цепочка Nemo (Depth: 24)"]
        N1["Depth 24 плотный фон"] --> N2["Blur my Shell: 1 слой прозрачности + blur"] --> N3["Ровное тёмное матовое стекло"]
    end

    subgraph BEFORE["Nautilus до фикса (Depth: 32 ARGB)"]
        B1["Depth 32 ARGB + Fluent rgba(..., 0.5)"] --> B2["Blur my Shell: 2-й слой прозрачности + blur"] --> B3["Двойное просвечивание: белёсый фон"]
    end

    subgraph AFTER["Nautilus после фикса (плотный CSS)"]
        A1["Depth 32 ARGB + GTK CSS Alpha 255"] --> A2["Blur my Shell: 1 слой прозрачности + blur"] --> A3["Полное совпадение с Nemo"]
    end
{% endmermaid %}

### 5.4 Полное решение

Исправление простое и чистое: **добавляем оба регистра в белый список и переопределяем фон Nautilus в пользовательском GTK CSS на полностью непрозрачный тёмный цвет**, отдавая управление прозрачностью целиком слою `Blur my Shell`.

#### Шаг 1: оба регистра в белом списке

Убедитесь, что в `whitelist` из раздела 4 указаны и `'Org.gnome.Nautilus'`, и `'org.gnome.Nautilus'` (в команде выше они уже прописаны).

#### Шаг 2 (Ubuntu 22.04 / GTK3): запись в `~/.config/gtk-3.0/gtk.css`

Добавьте проверенные правила в `~/.config/gtk-3.0/gtk.css` (псевдоклассы `:not(:hover):not(:active):not(:selected)` сохраняют штатную подсветку наведения и выделения файлов):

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

#### Шаг 3 (Ubuntu 24.04 / GTK4): аккуратная обёртка `~/.config/gtk-4.0/gtk.css`

В Ubuntu 24.04 Nautilus 46 работает на GTK4 / libadwaita, а `~/.config/gtk-4.0/gtk.css` после установки `Fluent-round-Dark` обычно является симлинком на `~/.themes/Fluent-round-Dark/gtk-4.0/gtk.css`. **Не дописывайте правила напрямую в симлинк**, иначе измените исходник самой темы.

Правильный способ — сохранить копию симлинка, удалить ссылку и создать обычный файл с `@import` базовой темы и переопределениями внизу:

```bash
# Бэкапим симлинк, не трогая исходный файл внутри каталога темы
if [ -L "$HOME/.config/gtk-4.0/gtk.css" ]; then
  cp -P "$HOME/.config/gtk-4.0/gtk.css" "$HOME/.config/gtk-4.0/gtk.css.symlink.bak"
  rm "$HOME/.config/gtk-4.0/gtk.css"
fi
```

Затем запишите `~/.config/gtk-4.0/gtk.css` (`@import url()` также не понимает `~` — замените `/home/<user>` на свой путь):

```css
@import url("file:///home/<user>/.themes/Fluent-round-Dark/gtk-4.0/gtk.css");

/* Делаем фон Nautilus 46 непрозрачным, чтобы исключить двойное просвечивание с Blur my Shell */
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

#### Шаг 4: полный перезапуск Nautilus

Nautilus остаётся висеть в фоне после закрытия окна крестиком и не перечитывает GTK CSS. Завершите фоновый процесс ключом `-q` и откройте менеджер заново:

```bash
nautilus -q
```

### 5.5 Количественная проверка через X11 `XGetImage`

После `nautilus -q` снова ставим Nautilus и Nemo поверх того же участка обоев и повторяем замеры `XGetImage`:

| Стенд | Измеряемый параметр | До фикса | После фикса | Эталон (Nemo) |
| :--- | :--- | :--- | :--- | :--- |
| Ubuntu 22.04 | RGB фона списка файлов в одних координатах | `RGB(241, 185, 158)` (белёсый, тёплый засвет) | **`RGB(90, 77, 71)`** | `RGB(91, 78, 70)` (разница ≤ 1 на канал) |
| Ubuntu 24.04 | Альфа-канал ARGB самого окна Nautilus | `130` / `192` (полупрозрачность темы) | **`255`** (плотный фон, размытие только от blur) | Depth 24 + один слой blur |

От `RGB(241, 185, 158)` значения сошлись к `RGB(90, 77, 71)` — практически один в один с `RGB(91, 78, 70)` у Nemo. Визуально оба окна теперь выглядят частью одной дизайн-системы.

![Nemo (слева) и Nautilus (справа) рядом поверх одних закатных обоев после выравнивания прозрачности](/img/ubuntu-gnome/01-nautilus-vs-nemo-before-after.webp)

---

## 6. Откат в одну команду и анонс следующей части

Если захочется полностью откатить все правки этой части, просто запустите скрипт из первого шага:

```bash
# Замените <timestamp> на фактическую метку времени вашего бэкапа
~/.local/share/desktop-theme-backup-<timestamp>/restore.sh
nautilus -q
```

Тёмный матовый каркас, динамические обои и одинаковая прозрачность файловых менеджеров на Ubuntu 22.04 / 24.04 готовы. Но стоит открыть терминал и браузер для работы, как выплывут следующие проблемы: **мыльный рендеринг шрифтов, съехавшее выравнивание таблиц, игнорирование `fonts.conf` системой и неработающий `Ctrl+C` в адресной строке Chrome**.

В следующей статье закроем типографику, жёсткую привязку `fontconfig`, тёмную тему `fcitx5` и конфликты горячих клавиш: [Шрифты Ubuntu, fontconfig, fcitx5 и горячие клавиши](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/).

---

## Навигация по серии

| № | Статья | Описание |
| :---: | :--- | :--- |
| `#0` | [Рабочая станция на Ubuntu · Оглавление серии](/ru/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Сводная карта серии, стенды и архитектура |
| `#1` | [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/) | Базовый старт: расширения GNOME, окна и X11/Wayland |
| `#2` | **Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo** | **Эта статья**: тройка тем, XML-обои, Blur my Shell и фикс Nautilus/Nemo |
| `#3` | [Шрифты Ubuntu, fontconfig, fcitx5 и горячие клавиши](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, strong-привязка и фиксы IME |
| `#4` | [Тёмная тема Ubuntu: CLI, Qt5, VS Code/Cursor и Chrome](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, qt5ct, редакторы и скрипт Chrome |
| `#5` | [GRUB, Plymouth, GDM и экран блокировки Ubuntu с откатом](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | Загрузчик, безопасная тема GDM, экран блокировки и матрица отката |
| `#6` | [Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/) | Терминальная IDE: vimplus + coc.nvim + clangd и предпросмотр Markdown |
| `#7` | [Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Прозрачный Catppuccin Mocha, плотные окна, капсульный статус-бар и защита больших файлов |
| `#8` | [Инструменты Ubuntu: VS Code, Cursor, tmux, delta, fzf, Typora](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor, нативный tmux без плагинов, delta/fzf/fd/zoxide и Typora/Guake/gedit |
