---
title: "Шрифты Ubuntu, fontconfig, fcitx5 и горячие клавиши"
date: 2026-12-03 18:20:00
updated: 2026-12-03 22:05:00
tags:
  - Среда Linux
categories:
  - Инструменты Linux
series: ubuntu-gnome
series_index: 3
description: "Триада шрифтов Inter + HarmonyOS Sans SC + Sarasa в Ubuntu, жёсткая привязка fontconfig, rsync-синхронизация, fcitx5 macOS-dark и фиксы Ctrl+C/Win+D."
cover: /img/ubuntu-gnome/02-fonts-cover.webp
---

В предыдущей статье мы собрали [тёмный матовый каркас GNOME и выровняли прозрачность Nautilus и Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/). Но по десять часов в день глаза смотрят не на обои, а на **текст и ввод**.

Стоит плотно сесть за код и документацию, и четыре повседневные проблемы быстро испортят впечатление от рабочего стола:

1. Мыльные шрифты и «поехавший» терминал — стандартные фоллбэки рвут начертания, ширина CJK и латиницы не совпадает, таблицы плывут, а значки строки состояния превращаются в пустые квадратики;
2. `fonts.conf` словно игнорируется — вы прописали `<alias>` в `~/.config/fontconfig/fonts.conf` по популярным гайдам, а `fc-match` всё равно выдаёт `Noto Sans CJK SC` и `DejaVu Sans Mono`;
3. `Ctrl+C` в адресной строке Chrome срабатывает через раз или вообще не копирует URL — виновником оказывается перехват со стороны IME;
4. Перестаёт работать `Win+D` для сворачивания всех окон — после настройки клавиш или IME рабочий стол перестаёт показываться.

Пройдём всю цепочку по порядку: «выбор шрифтов → жёсткая привязка `fontconfig` → калибровка кеглей → `rsync` на вторую машину → единая тема `fcitx5` → починка конфликтов клавиш».

<!-- more -->

---

## 1. Триада шрифтов и параметры рендеринга

### 1.1 Сначала сравнение на локальной странице, потом установка

Многие настраивают шрифты методом тыка: ставят пакет, меняют `gsettings`, перезапускают терминал и браузер и всё равно сомневаются. Проще сделать по-инженерному: **сложить кандидаты в `~/.local/share/fonts/` и открыть простую локальную HTML-страницу**, чтобы сравнить на одном экране сразу три сценария:

- заголовки интерфейса, кнопки и боковые меню (читаемость мелких кеглей и разные начертания);
- длинные абзацы со смешанной латиницей, цифрами и CJK (единая базовая линия и плотность штриха);
- код и терминальные таблицы (строгое соотношение ширины `2:1`, читаемость символов/лигатур и глифы Nerd Font).

После нескольких раундов сравнения закрепилась чёткая «триада шрифтов»:

| Роль | Шрифт | Файлы / начертания | Ключевое преимущество |
| :--- | :--- | :--- | :--- |
| **Латиница / цифры в UI** | `Inter` | Вариативные `Inter[opsz,wght].ttf` + `Inter-Italic[opsz,wght].ttf` | Оптические размеры и плавные веса под экранный UI; чёткий и на HiDPI, и на 1080p |
| **CJK в UI** | `HarmonyOS Sans SC` | `Light` / `Regular` / `Medium` / `Bold` (4 веса) | Открытые пропорции и чистые штрихи; по весу и высоте гармонично стыкуется с `Inter` |
| **Терминал / код** | `Sarasa Term SC Nerd` | Терминальная версия Sarasa Gothic + набор Nerd Icons | Строгое выравнивание `2:1` + лигатуры + иконки терминала в одном файле без ручных фоллбэков |

### 1.2 Каталог установки и глобальные параметры рендеринга

Все пользовательские шрифты кладём в `~/.local/share/fonts/` по отдельным подпапкам (без `sudo` и удобно для `rsync`):

```bash
mkdir -p ~/.local/share/fonts/{Inter,HarmonyOS-Sans-SC,Sarasa-Term-SC-Nerd}
# После копирования соответствующих .ttf проверьте наличие файлов
ls -lh ~/.local/share/fonts/Inter ~/.local/share/fonts/HarmonyOS-Sans-SC
```

Размытость, цветная бахрома и «лесенка» в Linux чаще всего вызваны настройками **FreeType / fontconfig**. Зададим сбалансированный набор параметров:

- `antialias=true` — сглаживание диагоналей и кривых;
- `hinting=true` + `hintstyle=hintslight` — мягкая привязка к пиксельной сетке без искажения пропорций (`hintfull` делает иероглифы и штрихи слишком жёсткими);
- `rgba=rgb` + `lcdfilter=lcddefault` — субпиксельный рендеринг RGB и фильтр LCD для чёткости на обычных мониторах;
- раздельное управление `embeddedbitmap` по атрибуту `color`: для обычных шрифтов (`color=false`) отключаем встроенные растры, чтобы мелкий текст не сваливался в пиксельную «лесенку», а для цветных (`color=true`) явно оставляем `embeddedbitmap=true`, чтобы не исчезли глифы `Noto Color Emoji`.

---

## 2. Проблема №2: почему `<alias>` в `fonts.conf` не работает в Ubuntu

### 2.1 Симптом: конфиг на месте, но `fc-match` не меняется

Вы разложили шрифты, прописали классический `<alias><prefer>...</prefer></alias>` для `sans-serif` и `monospace` в `~/.config/fontconfig/fonts.conf`, прогнали `fc-cache -fv` и запускаете проверку — а система всё равно отдаёт старые шрифты:

```bash
fc-match sans-serif
# По-прежнему возвращает Noto Sans CJK SC / DejaVu Sans

fc-match monospace
# По-прежнему возвращает DejaVu Sans Mono
```

Синтаксис валиден, права в порядке, `fc-list` видит новые файлы. Почему приоритет не сработал?

### 2.2 Причина: системный `64-language-selector-prefer.conf` перебивает слабую привязку

Виновник — системный файл Ubuntu `/etc/fonts/conf.d/64-language-selector-prefer.conf` (из пакета `language-selector`, который навязывает предпочтительные шрифты под локаль вроде `zh-cn`).

В правилах `fontconfig`:
- классический `<alias><prefer>` создаёт **слабую привязку (`binding="weak"`)**;
- когда срабатывают языковые правила из `/etc/fonts/conf.d/64-language-selector-prefer.conf`, системные `Noto Sans CJK SC` и `DejaVu Sans Mono` вставляются в начало очереди и **перебивают пользовательские слабые привязки**.

Схема сопоставления и перехвата в `fontconfig`:

{% mermaid %}
flowchart TD
    A["Запрос семейства шрифтов"] --> C{"Режим привязки fontconfig"}
    C -- "alias (weak)" --> D["Перехват 64-language-selector"]
    D --> E["Откат на Noto Sans CJK / DejaVu"]
    C -- "binding=strong" --> F["Вставка в начало очереди"]
    F --> G["sans-serif → Inter + HarmonyOS Sans SC"]
    F --> H["Inter → сильный фоллбэк HarmonyOS Sans SC"]
    F --> I["monospace → Sarasa Term Nerd"]
{% endmermaid %}

### 2.3 Решение: три правила `<match target="pattern">` с `binding="strong"`

Надёжный способ обойти системный приоритет — отказаться от `<alias>` и перейти на `<match target="pattern">` с `binding="strong"`. Достаточно трёх правил:

1. Принудительный CJK-фоллбэк для `Inter` — когда GNOME Shell, Qt5 или `fcitx5` запрашивают `Inter`, правило `mode="append" binding="strong"` сразу прицепляет `HarmonyOS Sans SC`, так что латиница идёт из `Inter`, а иероглифы — из `HarmonyOS Sans SC`;
2. Глобальный перехват `sans-serif` и `system-ui` — `mode="prepend" binding="strong"` ставит `Inter` и `HarmonyOS Sans SC` в самое начало очереди для браузеров и приложений GTK/Electron;
3. Глобальный перехват `monospace` — `mode="prepend" binding="strong"` ставит на первое место `Sarasa Term SC Nerd` для терминалов, блоков кода и системного моноширинного текста.

Ниже — полный `~/.config/fontconfig/fonts.conf`, проверенный на Ubuntu 22.04 и 24.04 (перед заменой сделайте бэкап старого файла):

<details>
<summary>Развернуть полный ~/.config/fontconfig/fonts.conf (рендеринг + защита эмодзи + три strong-привязки)</summary>

```xml
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
  <!-- Сглаживание и субпиксельный рендеринг -->
  <match target="font">
    <edit name="antialias" mode="assign"><bool>true</bool></edit>
    <edit name="hinting" mode="assign"><bool>true</bool></edit>
    <edit name="hintstyle" mode="assign"><const>hintslight</const></edit>
    <edit name="rgba" mode="assign"><const>rgb</const></edit>
    <edit name="lcdfilter" mode="assign"><const>lcddefault</const></edit>
  </match>

  <!-- Отключаем встроенные растры только для нецветных шрифтов, сохраняя Noto Color Emoji -->
  <match target="font">
    <test name="color" compare="eq"><bool>false</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>false</bool></edit>
  </match>
  <match target="font">
    <test name="color" compare="eq"><bool>true</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>true</bool></edit>
  </match>

  <!-- Когда приложение запрашивает Inter, CJK-символы уходят в HarmonyOS Sans SC -->
  <match target="pattern">
    <test name="family" qual="any"><string>Inter</string></test>
    <edit name="family" mode="append" binding="strong">
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- Глобальный sans-serif: strong-привязка перекрывает правила Ubuntu language-selector -->
  <match target="pattern">
    <test name="family" qual="any"><string>sans-serif</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- Глобальный system-ui -->
  <match target="pattern">
    <test name="family" qual="any"><string>system-ui</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- Глобальный monospace: Sarasa Term SC Nerd (строгий 2:1 + иконки Nerd) -->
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
**Почему нельзя глобально выключать `embeddedbitmap=false`?** `Noto Color Emoji` — чисто растровый цветной шрифт (`outline: False, color: True`). Глобальный запрет `embeddedbitmap` превращает все цветные эмодзи в заголовках окон, терминале и GTK-приложениях в пустоту. Разделение по тегу `color` решает проблему сразу и без побочных эффектов.
{% endnote %}

### 2.4 Проверка командами

Обновите кэш шрифтов и проверьте результат четырьмя вызовами `fc-match`:

```bash
fc-cache -fv

# 1. Первый шрифт и CJK-фоллбэк для sans-serif
fc-match -s sans-serif | head -n 6

# 2. Первый шрифт для monospace
fc-match -s monospace | head -n 6

# 3. Цепочка фоллбэка для Inter с языковой меткой zh-cn
fc-match -s "Inter:lang=zh-cn" | head -n 5

# 4. Проверка, что Noto Color Emoji не сломан (оба поля должны быть True)
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'
```

Критерии приёмки:
- `sans-serif` на первом месте выдаёт `Inter`, на CJK-позиции — `HarmonyOS Sans SC`;
- `monospace` сразу выдаёт `Sarasa Term SC Nerd`;
- `Inter:lang=zh-cn` сразу за `Inter` подставляет `HarmonyOS Sans SC`, без перехвата `Noto Sans CJK SC`;
- у `Noto Color Emoji` оба флага (`color: True` и `embeddedbitmap: True`) остаются включёнными.

![Проверка трёх жёстких привязок fontconfig через fc-match -s](/img/ubuntu-gnome/02-fc-match-verification.webp)

---

## 3. Подбор кеглей под глаза: не копируйте чужие числа вслепую

Даже удачные шрифты утомляют, если промахнуться с размером. На первом заходе я получил два неприятных сюрприза:

- Сначала по привычке выставил `Inter 10` для UI GNOME и `Sarasa Term SC Nerd 11` в Terminator.
- Проблема 1 (мелкие вкладки Chrome): в Linux GNOME Chrome наследует шрифт вкладок, закладок и меню напрямую из `org.gnome.desktop.interface font-name`. В настройках GNOME `Inter 10` ещё терпим, но на панели вкладок Chrome текст сбивается в мелкую кашу и через полчаса утомляет глаза.
- Проблема 2 (узкие пропорции терминального шрифта): `Sarasa Term SC Nerd` держит жёсткое соотношение `1 CJK = 2 латинских знака`, поэтому латинские глифы у него выше и уже обычных моноширинных шрифтов — при `11pt` он визуально заметно мельче привычных шрифтов.

После нескольких дней реальной работы закрепилась следующая **таблица комфортных размеров**:

| Область / параметр | Первая неудачная проба | Итоговый размер | Почему так лучше |
| :--- | :--- | :--- | :--- |
| Системный UI GNOME (`font-name`) | `Inter 10` | **`Inter 11`** | Чёткие меню, верхняя панель и вкладки Chrome |
| Документы GNOME (`document-font-name`) | `Inter 11` | **`Inter 12`** | Комфортное чтение справок и длинных текстов |
| Системный моноширинный (`monospace-font-name`) | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 13`** | Компенсирует узкие `2:1`-пропорции Sarasa |
| Заголовки окон (`titlebar-font`) | `Inter Bold 10` | **`Inter Semi-Bold 11`** | `Semi-Bold` даёт акцент без тяжеловесности `Bold` |
| Основной текст Terminator (`font`) | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 14`** | Золотой размер для логов и разделённых панелей |
| Заголовок панели Terminator (`title_font`) | Системный | **`Inter Semi-Bold 10`** | Компактный и не отвлекает от вывода |

### Применение размеров и сглаживания в GNOME

```bash
gsettings set org.gnome.desktop.interface font-name 'Inter 11'
gsettings set org.gnome.desktop.interface document-font-name 'Inter 12'
gsettings set org.gnome.desktop.interface monospace-font-name 'Sarasa Term SC Nerd 13'
gsettings set org.gnome.desktop.wm.preferences titlebar-font 'Inter Semi-Bold 11'
gsettings set org.gnome.desktop.interface font-antialiasing 'rgba'
gsettings set org.gnome.desktop.interface font-hinting 'slight'
```

### Фрагмент настроек шрифта Terminator

В `~/.config/terminator/config` внутри `[profiles]` → `[[default]]` укажите эти четыре строки (цвета и прозрачность не трогаем):

```ini
[profiles]
  [[default]]
    use_system_font = False
    font = Sarasa Term SC Nerd 14
    title_use_system_font = False
    title_font = Inter Semi-Bold 10
```

![Строгое выравнивание таблиц 2:1, лигатуры и значки eza в Terminator с Sarasa Term SC Nerd](/img/ubuntu-gnome/02-font-preview-and-terminal-2to1.webp)

---

## 4. Быстрая синхронизация двух машин по локальной сети (Ubuntu 22.04 → 24.04)

Если у вас, как у меня, две машины (основная Ubuntu 22.04 и вторая Ubuntu 24.04), незачем качать шрифты и иконки повторно — инкрементальный `rsync` по локальной сети перенесёт всё за пару секунд.

Подставьте вместо `<user>@<ubuntu-2404-host>` ваш SSH-логин и адрес целевой машины:

```bash
# 1. Создать каталоги на целевой машине
ssh <user>@<ubuntu-2404-host> "mkdir -p ~/.local/share/fonts ~/.local/share/icons ~/.config/fontconfig"

# 2. Перенести пользовательские шрифты, значки Colloid и правила fontconfig
rsync -avz --delete ~/.local/share/fonts/ <user>@<ubuntu-2404-host>:~/.local/share/fonts/
rsync -avz --delete ~/.local/share/icons/Colloid* <user>@<ubuntu-2404-host>:~/.local/share/icons/
rsync -avz ~/.config/fontconfig/fonts.conf <user>@<ubuntu-2404-host>:~/.config/fontconfig/fonts.conf
```

После копирования пересоберите кэши шрифтов и значков на второй машине и проверьте `fc-match` с `gsettings`:

```bash
ssh <user>@<ubuntu-2404-host> '
  fc-cache -fv
  for d in ~/.local/share/icons/Colloid*; do
    [ -f "$d/index.theme" ] && gtk-update-icon-cache -f -t "$d"
  done

  # Синхронизировать размеры шрифтов GNOME
  gsettings set org.gnome.desktop.interface font-name "Inter 11"
  gsettings set org.gnome.desktop.interface document-font-name "Inter 12"
  gsettings set org.gnome.desktop.interface monospace-font-name "Sarasa Term SC Nerd 13"
  gsettings set org.gnome.desktop.wm.preferences titlebar-font "Inter Semi-Bold 11"
  gsettings set org.gnome.desktop.interface font-antialiasing "rgba"
  gsettings set org.gnome.desktop.interface font-hinting "slight"

  # Двойная проверка
  echo "=== fc-match ==="
  fc-match -s sans-serif | head -n 4
  fc-match -s monospace | head -n 3
  echo "=== gsettings ==="
  gsettings get org.gnome.desktop.interface font-name
  gsettings get org.gnome.desktop.interface monospace-font-name
'
```

{% note info %}
Этот `rsync` работает строго в пределах домашнего каталога (`~/.local/share/` и `~/.config/`) и не зависит от версий пакетов ОС, поэтому безболезненно переносится между Ubuntu 22.04 и 24.04.
{% endnote %}

---

## 5. Единый стиль и шрифты для `fcitx5` + `fcitx5-rime`

Когда вся оболочка уже в тёмном стекле и `Inter` / `HarmonyOS Sans SC`, вылетающая при наборе текста светло-серая рамка кандидатов (или кривой фоллбэк от несуществующего в Linux шрифта `SF Pro`) сразу выбивается из общей картины.

Моя основная связка ввода — **`fcitx5` + `fcitx5-rime`**, вся конфигурация лежит в трёх файлах внутри `~/.config/fcitx5/`.

### 5.1 Список раскладок (`~/.config/fcitx5/profile`)

Ничего лишнего: только американская клавиатура (`keyboard-us`) и `rime`:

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

### 5.2 Поведение и горячие клавиши (`~/.config/fcitx5/config`)

Четыре практичных параметра:

- `TriggerKeys=Control+space` — привычное переключение без пересечений с клавишами `Super` в GNOME;
- `ActiveByDefault=False` — новые окна терминала и редактора всегда открываются в английской раскладке;
- `ShareInputState=No` — независимое состояние для каждого окна: можно переписываться в браузере и переключаться в терминал без сюрпризов;
- `PreeditEnabledByDefault=False` — отключает встроенный preedit (разбор ниже в проблеме №3).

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

### 5.3 Тема и шрифты (`~/.config/fcitx5/conf/classicui.conf`)

Используем тёмную тему `macOS-dark` (кладётся в `~/.local/share/fcitx5/themes/`), горизонтальную полосу кандидатов и `PerScreenDPI=True` для корректного масштабирования на нескольких мониторах.

Важная мелочь: в готовых примерах для тем в стиле macOS часто остаётся `SF Pro`, которого нет в Linux. Меняем его на **`Inter 11` / `Inter 10` / `Inter Semi-Bold 10`**: благодаря нашей сильной привязке в `fonts.conf`, латиница и номера кандидатов рендерятся через `Inter`, а иероглифы автоматически подтягивают `HarmonyOS Sans SC`:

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

Перелогиниваться не нужно — достаточно перезагрузить конфигурацию на лету:

```bash
fcitx5-remote -r
```

![Горизонтальная панель кандидатов fcitx5 в теме macOS-dark со шрифтами Inter и HarmonyOS Sans SC](/img/ubuntu-gnome/02-fcitx5-macos-dark.webp)

---

## 6. Проблемы №3 и №4: конфликты IME и горячих клавиш

После настройки шрифтов и темы сразу закроем два раздражающих бага взаимодействия.

### Проблема №3: в адресной строке Chrome не работает `Ctrl+C`

- Симптом: в адресной строке Chrome (Omnibox) вы нажимаете `Ctrl+L`, затем `Ctrl+C`, вставляете в терминал по `Ctrl+V` — а в буфере остаётся старый текст. Иногда копирование срабатывает с третьей попытки, но при переключении на чистую латиницу или в других программах всё работает нормально.
- Причина: в `fcitx5` по умолчанию включён **строчный предпросмотр (Preedit)** — неподтверждённый ввод рендерится прямо внутри поля ввода целевого приложения. У Omnibox Chrome свой механизм автодополнения и выделения, который конфликтует с событиями фокуса и выделения Preedit, в результате чего `Ctrl+C` перехватывается фронтендом IME и не доходит до браузера.
- Решение: отключите Preedit по умолчанию в секции `[Behavior]` файла `~/.config/fcitx5/config` (горячую клавишу `TogglePreedit=Control+Alt+P` можно оставить для отладки):

```ini
[Behavior]
PreeditEnabledByDefault=False
```

Сохраните файл и перезагрузите `fcitx5`; если Chrome уже был запущен до правки, перезапустите демон `fcitx5`, чтобы клиент заново установил соединение:

```bash
fcitx5-remote -r
# Если уже открытое окно Chrome сохраняет старое поведение, перезапустите демон:
fcitx5 -dr
```

- Проверка: вернитесь в адресную строку Chrome и выполните 5 раз подряд `Ctrl+L` → `Ctrl+C` → вставка; затем проверьте переключение по `Control+space` — окно кандидатов появляется под курсором как обычно (строка набора отображается в его шапке, а не внутри Omnibox), а `Ctrl+C` больше не пропадает.

### Проблема №4: перестало работать `Win+D` (`Super+d`) для показа рабочего стола

- **Симптом**: после перехода с Windows / macOS или перенастройки IME нажатие `Win+D` больше не сворачивает окна.
- **Причина**: за показ рабочего стола отвечает ключ `show-desktop` в `org.gnome.desktop.wm.keybindings`. По умолчанию Ubuntu может привязывать только `<Primary><Alt>d` (`Ctrl+Alt+D`), либо `<Super>d` пропадает при изменении раскладок и сочетаний.
- **Решение**: проверьте текущее значение и пропишите `<Super>d` вместе с резервными сочетаниями:

```bash
# Проверить текущую привязку
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# Назначить Win+D и стандартные альтернативы
gsettings set org.gnome.desktop.wm.keybindings show-desktop "['<Super>d', '<Primary><Alt>d', '<Primary><Super>d']"
```

Распределение клавиш получается чистым и без конфликтов:
- переключение раскладки — `Ctrl+Space`;
- свернуть / вернуть все окна — `Win+D` (`Super+d`).

- **Проверка**: повторите `gsettings get org.gnome.desktop.wm.keybindings show-desktop`, убедитесь в наличии `'<Super>d'` и дважды нажмите `Win+D` — окна должны мгновенно свернуться и вернуться обратно.

---

## 7. Откат изменений и анонс следующей части

Все изменения этой статьи лежат в домашнем каталоге и легко откатываются по отдельности:

```bash
# 1. Откатить strong-привязку fontconfig (или вернуть резервную копию)
mv ~/.config/fontconfig/fonts.conf ~/.config/fontconfig/fonts.conf.bak
fc-cache -fv

# 2. Сбросить шрифты, сглаживание и Win+D к значениям дистрибутива
gsettings reset org.gnome.desktop.interface font-name
gsettings reset org.gnome.desktop.interface document-font-name
gsettings reset org.gnome.desktop.interface monospace-font-name
gsettings reset org.gnome.desktop.wm.preferences titlebar-font
gsettings reset org.gnome.desktop.interface font-antialiasing
gsettings reset org.gnome.desktop.interface font-hinting
gsettings reset org.gnome.desktop.wm.keybindings show-desktop

# 3. Вернуть настройки fcitx5 (если делали бэкап по схеме из 1-й статьи)
# cp -a ~/.local/share/desktop-theme-backup-<timestamp>/fcitx5/* ~/.config/fcitx5/
# fcitx5-remote -r
```

С типографикой, IME и базовыми клавишами покончено. Но стоит открыть в терминале `ls`/`cat`/`top`, запустить приложение на Qt5, открыть VS Code / Cursor или Chrome — и визуальная целостность снова рассыпается.

В следующей статье объединим прикладной стек: **[Тёмная тема Ubuntu: CLI, Qt5, VS Code/Cursor и Chrome](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)**.

---

## Навигация по серии

| № | Статья | Основное содержание |
| :-: | :--- | :--- |
| `#0` | [Рабочая станция на Ubuntu · Оглавление серии](/ru/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Архитектура, стенды и маршрут чтения |
| `#1` | [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/) | Расширения GNOME, привычки окон и X11/Wayland |
| `#2` | [Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Тема Fluent, XML-обои, Blur my Shell и разбор глубины цвета X11 |
| **`#3` (эта статья)** | **Шрифты Ubuntu, fontconfig, fcitx5 и горячие клавиши** | **Триада шрифтов, `binding="strong"`, кегли, `rsync`, `fcitx5` и фиксы Chrome / `Win+D`** |
| `#4` | [Тёмная тема Ubuntu: CLI, Qt5, VS Code/Cursor и Chrome](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | `eza`/`bat`/`btop`/`fastfetch`, 21-ролевая палитра `qt5ct`, редакторы и скрипт Chrome |
| `#5` | [GRUB, Plymouth, GDM и экран блокировки Ubuntu с откатом](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | Baseline JPEG 1080p, безопасный GDM через `update-alternatives`, блокировка и матрица отката |
| `#6` | [Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/) | Терминальная IDE: vimplus + coc.nvim + clangd и предпросмотр Markdown |
| `#7` | [Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Прозрачный Catppuccin Mocha, плотные скруглённые окна, капсульный статус-бар и защита больших файлов |
| `#8` | [Инструменты Ubuntu: VS Code, Cursor, tmux, delta, fzf, Typora](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Доводка VS Code/Cursor, нативный tmux без плагинов, delta/fzf/fd/zoxide и Typora/Guake/gedit |
