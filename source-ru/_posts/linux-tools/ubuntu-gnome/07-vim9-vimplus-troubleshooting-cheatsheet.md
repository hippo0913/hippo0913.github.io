---
title: "Vim 9 + vimplus: шпаргалка по TrueColor, CoC и blur"
date: 2026-12-09 15:45:00
updated: 2026-12-09 15:45:00
tags:
  - Среда Linux
  - Рабочие процессы
categories:
  - Инструменты Linux
series: ubuntu-gnome
series_index: 9
description: "Шпаргалка по Vim 9 + vimplus в Ubuntu 22.04/24.04: TrueColor и undercurl в tmux, слетающая прозрачность, окна coc.nvim, большие файлы и скорость старта."
cover: /img/ubuntu-gnome/07-vim9-troubleshooting-cover.webp
---

Сама по себе связка **Vim 9 + `vimplus` + `coc.nvim`** в Ubuntu работает стабильно. Но стоит наложить поверх вложенный `tmux`, 24-bit TrueColor, прозрачность матового стекла и защиту для файлов `>2 МБ`, как регулярно вылезают одни и те же семь-восемь сбоев.

Здесь нет установки с нуля (базовая настройка — в [Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/), полное оформление — в [Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)). Это быстрая шпаргалка в формате **симптом → причина → минимальный фикс**. Все команды проверены на **Ubuntu 22.04 (Vim 9.2 Huge + `coc.nvim` + `tmux 3.2a`)** и **Ubuntu 24.04 (Vim 9.1 + `tmux 3.4`)**, а готовые модули лежат в [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit) (`--only vim9-frosted`).

| Частый симптом | Типичная причина | Раздел |
| :--- | :--- | :-: |
| Внутри `tmux` цвета блёкнут или падают до 256 цветов | Нет `t_8f`/`t_8b` или `tmux` не пробрасывает `RGB` | [2. TrueColor и tmux](#2-Искажение-TrueColor-и-деградация-undercurl-в-tmux) |
| Прописан `guibg=NONE`, но фон плотный или сбрасывается после перезагрузки | `highlight` стоит после `:colorscheme` без хука `ColorScheme` | [3. Прозрачность и окна](#3-Пропажа-прозрачности-и-просвечивающие-всплывающие-окна) |
| На новой машине при старте падает `E185: Cannot find color scheme` | Плагин темы ещё не поставлен через `:PlugInstall`, нет `try/catch` | [3. Прозрачность и окна](#3-Пропажа-прозрачности-и-просвечивающие-всплывающие-окна) |
| Капсулы Airline показывают `□`, курсор не меняется, пропадают кавычки JSON | Нет глифов Nerd Font, не заданы `t_SI`/`t_EI`, мешает `conceal` от `indentLine` | [4. Статус-бар и отступы](#4-Битые-глифы-Airline-форма-курсора-и-тормоза-линий-отступа) |
| У `coc.nvim` нет подсказок, красные заголовки или квадратные окна | Нет `compile_commands.json`, старый Node или не включён `floatConfig` | [5. Ошибки coc.nvim](#5-Частые-ошибки-coc-nvim-clangd-и-отсутствие-скруглённых-рамок) |
| Старт >500 мс или после большого файла пропадает подсветка в маленьких | Регулярки имён `NERDTree`; однострочник больших файлов ломает глобальные `eventignore`/`syntax off` | [6. Старт и большие файлы](#6-Медленный-холодный-старт-и-глобальные-утечки-больших-файлов) |

<!-- more -->

---

## 1. Проверка базы: флаги сборки Vim 9

До правки конфигов убедитесь, что в системе стоит не урезанный `vim-tiny` и не старый Vim 8.x, и что включены все 5 групп флагов сборки, нужных для современной темы и LSP:

```bash
vim --version | head -n 4
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u
```

Эталонный вывод на Ubuntu 22.04 (Vim 9.2 Huge):

```text
VIM - Vi IMproved 9.2 (2026 Feb 14)
+clipboard
+popupwin
+python3/dyn
+termguicolors
+timers
+xterm_clipboard
```

Что ломается при отсутствии каждого флага:

| Флаг сборки | Что не работает без него | Как исправить |
| :--- | :--- | :--- |
| `+termguicolors` | Нет 24-bit TrueColor, палитра Catppuccin Mocha искажена | В Ubuntu 24.04 достаточно `apt install vim-gtk3` (Vim 9.1); в 22.04 стандартный пакет — 8.2, нужна сборка из исходников или PPA Vim 9 |
| `+popupwin` | Не открываются всплывающие окна документации и подсказок `coc.nvim` | Поставить `vim-gtk3` или собрать с `--with-features=huge` |
| `+timers` | Асинхронный цикл событий `coc.nvim` отказывается запускаться | То же — нужна сборка Normal / Huge и выше |
| `+clipboard` / `+xterm_clipboard` | `"+y` / `"+p` не видят системный буфер обмена X11 | Установить `vim-gtk3` (включает поддержку буфера X11) |
| `+python3/dyn` или `+python3` | Падают плагины `vimplus` на Python 3 (включая `LeaderF`) | Собрать с `--enable-python3interp=dynamic` (дистрибутивные пакеты обычно имеют статический `+python3`) |

---

## 2. Искажение TrueColor и деградация undercurl в `tmux`

### 1. Симптом: в голом терминале цвета точные, а в `tmux` тускнеют

Когда Vim видит `$TMUX` или `&term`, начинающийся на `screen`/`tmux`, он по умолчанию не шлёт 24-bit RGB-последовательности, даже если включён `set termguicolors`, откатываясь на 256 цветов.

### 2. Минимальный фикс (с обеих сторон: Vim + `tmux`)

Добавьте явные RGB-коды в начало `~/.vimrc.custom.config` до `set termguicolors`:

```vim
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif
```

Затем проверьте `~/.tmux.conf` (совместим с tmux 3.2a / 3.4), чтобы пробросить в терминал хоста и TrueColor, и цветные волнистые подчёркивания (undercurl):

```tmux
set -g default-terminal "tmux-256color"
set -as terminal-features ",xterm-256color:RGB"
set -ga terminal-overrides ",*256col*:Tc"
set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'
set -sg escape-time 10
```

> **Важно**: `terminal-features` и `terminal-overrides` согласовываются при подключении клиента tmux. Одной команды `tmux source-file ~/.tmux.conf` недостаточно для уже открытых сессий — выполните detach и подключитесь заново (или перезапустите сервер tmux), затем откройте новую панель.

### 3. Проверка результата

```bash
# Убедиться, что tmux подхватил возможности RGB/Tc/Smulx/Setulc
tmux info | grep -E 'RGB|Tc|Smulx|Setulc'

# Проверить 24-bit TrueColor и красную волнистую линию
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

На экране должна появиться чёткая красная волнистая линия под `Curly Undercurl OK`. Внутри Vim команда `:echo &term &termguicolors` должна вывести `tmux-256color 1` (в обычном терминале — `xterm-256color 1`).

---

## 3. Пропажа прозрачности и просвечивающие всплывающие окна

### 1. Симптом A: задан `highlight Normal guibg=NONE`, но после перезагрузки фон снова плотный

Любой вызов `:colorscheme` сбрасывает группы подсветки. Выполните `:verbose hi Normal` и `:verbose hi Pmenu` в Vim — сразу увидите файл и строку, которые перебивают фон.

Правильное решение — объединить **прозрачность редактора** и **плотный фон всплывающих окон** в одной функции, повесить её на `autocmd ColorScheme *` ДО вызова `colorscheme` и завернуть переключение в `try/catch` (защита от `E185` на свежей машине):

```vim
function! s:ApplyTransparentCatppuccin() abort
    for l:grp in ['Normal', 'NonText', 'LineNr', 'SignColumn', 'EndOfBuffer']
        execute 'highlight ' . l:grp . ' ctermbg=NONE guibg=NONE'
    endfor
    " Плотная подложка и голубая рамка для окон CoC и Pmenu, чтобы не просвечивал код снизу
    highlight Pmenu guibg=#1e1e2e guifg=#cdd6f4
    highlight PmenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight CocFloating guibg=#1e1e2e guifg=#cdd6f4
    highlight CocMenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight FloatBorder guibg=#1e1e2e guifg=#89b4fa
endfunction

augroup ModernVimBeautify
    autocmd!
    autocmd ColorScheme * call s:ApplyTransparentCatppuccin()
augroup END

try
    colorscheme catppuccin_mocha
    let g:airline_theme = 'catppuccin_mocha'
catch /^Vim\%((\a\+)\)\=:E185/
    colorscheme onedark
    let g:airline_theme = 'onedark'
endtry
```

Если сам терминал остаётся непрозрачным, проверьте уровень рабочего стола: в Terminator должна быть включена прозрачность фона, а в GNOME — белый список *Blur my Shell* (см. [Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)). Учтите, что `guibg=NONE` наследует фон терминала: в светлом терминале или SSH-клиенте без тёмной подложки светлый текст Catppuccin Mocha станет нечитаемым — просто закомментируйте `augroup ModernVimBeautify`, чтобы вернуться к родному `#1e1e2e`.

### 2. Симптом B: сквозь меню автодополнения и документацию просвечивает код

Так происходит, если по ошибке добавить `Pmenu` и `CocFloating` в цикл очистки `guibg=NONE`. Зафиксируйте для них плотный фон `#1e1e2e` как в функции выше и проверьте источник через `:verbose hi CocFloating`.

---

## 4. Битые глифы Airline, форма курсора и тормоза линий отступа

### 1. Вместо капсул строки состояния отображаются квадраты `□`

Причины всего две: в терминале не выбран шрифт Nerd Font v3 (или терминал не перезапускали полностью), либо символы из Private Use Area повредились при копировании из браузера.

Исправление в два шага:
1. Выберите `Sarasa Term SC Nerd` (или любой Nerd Font v3) в настройках терминала и **закройте все его окна, затем откройте заново**;
2. Пропишите разделители в `~/.vimrc.custom.config` через ASCII Unicode-escape:

```vim
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
```

### 2. Задержка по `Esc` или курсор не сужается в режиме Insert

- **Задержка выхода из Insert**: добавьте в `~/.vimrc.custom.config` `set ttimeoutlen=10` (не `0`, иначе по SSH / в `tmux` последовательности стрелок могут рваться на `Esc` + букву);
- **Неизменная форма курсора**: добавьте DECSCUSR-коды (блок в Normal, вертикальная линия в Insert, подчёркивание в Replace):

```vim
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"
```

### 3. `indentLine` прячет кавычки в JSON / Markdown и тормозит прокрутку

Плагин `indentLine` работает через `conceal`, поэтому скрывает двойные кавычки и бэктики и замедляет перерисовку больших файлов. Если раньше ставили `Yggdroot/indentLine`, уберите его и выполните `:PlugClean`, перейдя на встроенный в Vim 9 `leadmultispace` (синтаксис `let &listchars` защищает хвостовые пробелы от случайной обрезки редактором и ошибки `E474`):

```vim
set list
let &listchars = 'tab:▸ ,trail:·,leadmultispace:│   '
```

> **Примечание**: паттерн `│   ` (вертикальная черта + 3 пробела) рассчитан на 4-пробельные отступы (C/C++, Python, Go). Для файлов с отступом 2 пробела (YAML/JSON/TypeScript) добавьте `autocmd FileType yaml,json,typescript let &l:listchars = 'tab:▸ ,trail:·,leadmultispace:│ '`.

---

## 5. Частые ошибки `coc.nvim` + `clangd` и отсутствие скруглённых рамок

Если пропали подсказки, не работают переходы или всё красное от ошибок, проверяйте по цепочке **рантайм → база компиляции → конфликты плагинов → настройки окон**:

1. **Запустите `:CocInfo` и `:CocOpenLog`**: `coc.nvim` требует Node.js `>= 16.18` (лучше Node.js 22 LTS), а сервис `clangd` должен быть в статусе `running`. Если `node -v` работает в shell, но Vim его не видит (типично для `nvm`), явно укажите `let g:coc_node_path = '/path/to/node'` в `~/.vimrc.custom.config`; проверьте `which clangd` и выполните `:CocInstall -sync coc-clangd`.
2. **Красные ошибки на стандартных и проектных заголовках**: почти всегда отсутствует `compile_commands.json` в корне проекта. В CMake добавьте `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` и симлинк в корень; для Makefile установите `bear` и прогоните `bear -- make`.
3. **Конфликт старого `YouCompleteMe` с `coc.nvim`**: проверьте `grep -n YouCompleteMe ~/.vimplus/.vimrc`. Пишите `UnPlug 'ycm-core/YouCompleteMe'` в `~/.vimrc.custom.plugins` **только если старая версия `vimplus` действительно подключает YCM** — в новых сборках `vimplus` уже используется `coc.nvim`, и лишний `UnPlug` вызывает `E716: Key not present in Dictionary: YouCompleteMe`.
4. **Квадратные рамки у всплывающих окон**: проверьте флаги `border` и `rounded` в `~/.vim/coc-settings.json` (при наличии `+popupwin` из раздела 1):

```json
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false,
  "hover.floatConfig": { "border": true, "rounded": true },
  "suggest.floatConfig": { "border": true, "rounded": true },
  "diagnostic.floatConfig": { "border": true, "rounded": true }
}
```

---

## 6. Медленный холодный старт и глобальные утечки больших файлов

### 1. Поиск тормозящих плагинов через `--startuptime`

Не отключайте плагины наугад — снимите профиль запуска и отсортируйте по времени загрузки (`self+sourced`); последние 15 строк покажут главных виновников:

```bash
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q
sort -k2 -n /tmp/vim-startup.log | tail -n 15
```

Норма для `vimplus` с `NERDTree`, `Airline`, `LeaderF`, `Tagbar` и `coc.nvim` — около **131,8 мс**. Если у вас больше **350 мс**, проверьте две частые причины:
- **Регулярки подсветки полных имён в NERDTree**: отключите `g:NERDTreeExactMatchHighlightFullName = 0` и `g:NERDTreePatternMatchHighlightFullName = 0`;
- **Длинные минифицированные строки**: ограничьте подсветку `set synmaxcol=300` и синхронизацию `syntax sync maxlines=200`.

### 2. Скрытая ловушка популярных однострочников для больших файлов

В сети часто встречается такой рецепт:

```vim
" Антипример: не копируйте эту строку!
autocmd BufReadPre * if getfsize(expand('<afile>')) > 2097152 | setlocal eventignore+=FileType | syntax off | endif
```

У него два фатальных побочных эффекта для всей сессии:
- `eventignore` — **чисто глобальная опция**: даже `setlocal eventignore+=FileType` навсегда отключает события `FileType` для всего экземпляра Vim;
- `syntax off` тоже действует глобально — после просмотра 5-мегабайтного лога при `:edit main.cpp` обычный исходник открывается без подсветки и LSP.

С другой стороны, если просто поставить `setlocal filetype=largefile` в `BufReadPre`, ядро Vim сбрасывает `did_filetype` на входе в `BufRead`, `filetypedetect` всё равно распознаёт `.cpp` как C++, и `Tagbar` вешает интерфейс синхронным запуском `ctags`.

Надёжная схема — **трёхступенчатая буферная изоляция** (полный код — в [Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) и файле `modules/vim9-frosted/vimrc.custom.config` репозитория [`ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)):
- `BufReadPre`: на момент чтения файла `>2 МБ` сохраняет и дополняет `eventignore+=FileType,Syntax`, ставит `b:large_file = 1` и `b:coc_enabled = 0`;
- `BufReadPost,BufWinEnter` (плюс страховка `BufEnter`): немедленно восстанавливает `&eventignore`, применяет к большому файлу `noautocmd setlocal filetype=largefile` и `syntax=OFF` и помечает окно флагом `w:large_file_win_dirty = 1`;
- при переключении на обычный файл: видит `w:large_file_win_dirty` и возвращает оконные опции через `setlocal foldmethod< wrap< list< cursorline<`.

На Ubuntu 22.04 (Vim 9.2 + `coc.nvim`) файл `.cpp` на `3.2MB` (38 000 строк) открывается за **33,7 мс**, на Ubuntu 24.04 (Vim 9.1) `.cpp` на `3.3MB` (100 000 строк) — также мгновенно; при переходе обратно к обычному `.cpp` полностью возвращаются `ft=cpp`, подсветка и автодополнение. Помните только, что режим ставит `noswapfile` и `undolevels=-1` (без истории отмен и swap), поэтому подходит для чтения логов и крупных исходников, а не для долгого редактирования.

---

## 7. Минутный чек-лист диагностики и границы применимости

### 1. Сводная проверка одной серией команд

```bash
# 1. Проверить версию Vim и ключевые флаги сборки
vim --version | head -n 2
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u

# 2. Замерить холодный старт (норма 120–220 мс)
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q && tail -n 5 /tmp/vim-startup.log

# 3. Неинтерактивно проверить тему, TrueColor и ttimeoutlen (ожидается: catppuccin_mocha 1 10)
vim --not-a-term -Nu ~/.vimrc -es -X \
  -c 'call writefile([printf("%s %d %d", get(g:, "colors_name", "none"), &termguicolors, &ttimeoutlen)], "/dev/stdout")' \
  -c 'qa!'
```

Если не хочется править 3 файла вручную, примените модуль из репозитория (с `--dry-run` и автобэкапом `--restore`):

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run --only vim9-frosted
./apply.sh --only vim9-frosted
```

### 2. Когда лучше сразу перейти на Neovim вместо тюнинга Vim 9 + `vimplus`

Эта схема идеально подходит тем, кто уже привык к привязкам `vimplus` через запятую, пишет на C/C++ / Go / Python / Shell и не хочет переписывать окружение. Но переезд на Neovim (`lazy.nvim` + `nvim-lspconfig`) будет разумнее, если выполняется хотя бы одно из условий:

- критичен **Tree-sitter** с инкрементальным AST, семантическими текстовыми объектами и точной подсветкой встроенных языков;
- на целевом сервере нельзя поставить Node.js 22 LTS (`coc.nvim` требует Node.js, тогда как у Neovim встроен нативный Lua LSP-клиент);
- нужны плагины, существующие только под Neovim (`telescope.nvim`, `oil.nvim`, современные AI inline-diff плагины).

---

## Навигация по серии

| № | Статья | Основное содержание |
| :---: | :--- | :--- |
| `#0` | [Рабочая станция на Ubuntu · Оглавление серии](/ru/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Архитектура серии, open-source набор и маршрут чтения |
| `#6` | [Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/) | Неинвазивный vimplus: coc.nvim + clangd и двойной предпросмотр Markdown |
| `#7` | [Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Прозрачный Catppuccin Mocha, плотные окна, капсульный Airline и защита больших файлов |
| `#8` | [Инструменты Ubuntu: VS Code, Cursor, tmux, delta, fzf, Typora](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Доводка VS Code/Cursor, нативный tmux без плагинов и современная цепочка CLI |
| **`#9`** | **[Vim 9 + vimplus: шпаргалка по TrueColor, CoC и blur](/ru/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)** (эта статья) | **Флаги сборки, TrueColor/undercurl в tmux, слетающая прозрачность, ошибки coc.nvim и большие файлы** |
