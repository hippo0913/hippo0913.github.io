---
title: "Vim 9 + vimplus без Neovim: матовое стекло и скорость"
date: 2026-12-04 10:25:00
updated: 2026-12-04 11:05:00
tags:
  - Среда Linux
categories:
  - Инструменты Linux
series: ubuntu-gnome
series_index: 7
description: "Прокачка Vim 9 + vimplus без миграции на Neovim через 3 файла: прозрачный Catppuccin Mocha, скруглённые окна CoC, старт 130 мс и защита файлов >2 МБ."
cover: /img/ubuntu-gnome/05-vim9-cover.webp
---

Когда речь заходит о «современном Vim», девять из десяти статей начинаются с совета «переезжайте на Neovim + LazyVim». Но если у вас в Ubuntu уже отлажен классический **Vim 9 + `vimplus` + `coc.nvim`**, а пальцы на автомате работают с привязками через запятую (`,`), сносить всё ради экосистемы Lua совсем не обязательно.

Достаточно отредактировать ровно **3 пользовательских файла** (не трогая `~/.vimplus/.vimrc`), чтобы превратить классический Vim 9 в современный быстрый редактор с тёмным матовым стеклом, в точности совпадающий по палитре с рабочим столом Ubuntu и VS Code / Cursor:

- **Послойная прозрачность**: 24-bit `Catppuccin Mocha` пропускает матовый фон терминала в области кода, тогда как меню `Pmenu` и всплывающие окна `coc.nvim` остаются **плотными тёмными со скруглённой голубой рамкой** — текст не смешивается с фоном;
- **Современные детали UI**: капсульная строка состояния и вкладок `vim-airline`, тонкий разделитель сплитов, убранные тильды `~` в пустых строках, автоматическая смена формы курсора по режиму и **нативные линии отступа `leadmultispace` Vim 9** вместо плагина `indentLine`;
- **Честная оптимизация скорости**: холодный старт ~**130 мс**, ограничение подсветки длинных строк и глубины синхронизации, а также **буферная защита для файлов >2 МБ**, которая не ломает подсветку при возврате к обычным файлам.

Результат на реальной системе (Ubuntu 22.04 LTS + Terminator с матовым стеклом + Vim 9.2 + `Sarasa Term SC Nerd`):

![Vim 9 + vimplus в тёмном матовом стиле: прозрачный Catppuccin Mocha, иконки NERDTree, нативные линии отступа Vim 9 и капсульный Airline](/img/ubuntu-gnome/05-vim9-overview.webp)

<!-- more -->

---

## 1. Тестовый стенд и граница трёх пользовательских файлов

Схема работает и автономно, и как визуально-скоростное продолжение [Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/).

| Параметр | Реальный тестовый стенд |
| :--- | :--- |
| ОС и редактор | Ubuntu 22.04 LTS + Vim 9.2 + `vimplus` + `coc.nvim` (`clangd`) |
| Терминал и шрифт | Terminator (матовое стекло) + `Sarasa Term SC Nerd` |
| Цветовая схема | `Catppuccin Mocha` (единая палитра с VS Code / Cursor) |
| Скорость старта | Холодный запуск **~131,8 мс** (включая `NERDTree`, `Airline`, `LeaderF`, `Tagbar` и `coc.nvim`) |

Чтобы обновления и откат не доставляли хлопот, все правки ограничены **тремя файлами**; `~/.vimplus/.vimrc` остаётся нетронутым:

1. `~/.vimrc.custom.plugins` — одна строка для темы `catppuccin/vim`;
2. `~/.vimrc.custom.config` — TrueColor, послойная прозрачность, капсульный Airline, нативные линии отступа Vim 9 и защита больших файлов;
3. `~/.vim/coc-settings.json` — скруглённые рамки для всплывающих окон автодополнения, документации и диагностики `coc.nvim`.

---

## 2. Шаг 1: установка плагина темы `catppuccin/vim`

Добавьте в `~/.vimrc.custom.plugins` официальный порт темы для Vim (включает `catppuccin_mocha` и одноимённую тему для `vim-airline`):

```vim
" ~/.vimrc.custom.plugins
Plug 'catppuccin/vim', { 'as': 'catppuccin' }
```

В Vim перезагрузите конфиг через `,s` и выполните `,,i` (или `:PlugInstall`). Если прямое подключение к GitHub подвисает, можно склонировать тему напрямую в каталог `vim-plug`:

```bash
git clone --depth=1 https://github.com/catppuccin/vim.git ~/.vim/plugged/catppuccin
```

---

## 3. Шаг 2: основной блок оформления и скорости (`~/.vimrc.custom.config`)

Готовый блок для добавления в конец `~/.vimrc.custom.config` (все тонкие решения прокомментированы прямо в коде):

```vim
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" Современное оформление и оптимизация (Catppuccin Mocha + blur + защита больших файлов)
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""

" 1. 24-bit TrueColor (с поддержкой вложенного tmux / screen без деградации до 256 цветов)
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif

" 2. Послойная прозрачность: фон кода прозрачный, а Pmenu и окна CoC остаются плотными
function! s:ApplyTransparentCatppuccin() abort
    for l:grp in ['Normal', 'NonText', 'LineNr', 'SignColumn', 'EndOfBuffer', 'Folded', 'FoldColumn', 'StatusLineNC', 'TabLineFill']
        execute 'highlight ' . l:grp . ' ctermbg=NONE guibg=NONE'
    endfor
    highlight VertSplit ctermbg=NONE guibg=NONE guifg=#45475a
    highlight CursorLine ctermbg=NONE guibg=#2a2b3d
    highlight CursorLineNr ctermbg=NONE guibg=NONE guifg=#89b4fa gui=bold
    highlight LineNr guifg=#6c7086
    highlight SpecialKey guifg=#45475a
    highlight Whitespace guifg=#3b3d52
    " Плотная подложка Catppuccin Base + голубая рамка, чтобы фоновый код не мешал чтению
    highlight Pmenu guibg=#1e1e2e guifg=#cdd6f4
    highlight PmenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight PmenuSbar guibg=#313244
    highlight PmenuThumb guibg=#585b70
    highlight CocFloating guibg=#1e1e2e guifg=#cdd6f4
    highlight CocMenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight FloatBorder guibg=#1e1e2e guifg=#89b4fa
endfunction

" Регистрируем ColorScheme ДО вызова colorscheme, чтобы прозрачность сработала сразу
augroup ModernVimBeautify
    autocmd!
    autocmd ColorScheme * call s:ApplyTransparentCatppuccin()
augroup END

" Безопасное включение Catppuccin Mocha с откатом на onedark, если плагин ещё не установлен
try
    colorscheme catppuccin_mocha
    let g:airline_theme = 'catppuccin_mocha'
catch /^Vim\%((\a\+)\)\=:E185/
    colorscheme onedark
    let g:airline_theme = 'onedark'
endtry

" 3. Тонкий вертикальный разделитель сплитов и скрытие тильд ~ в конце буфера
set fillchars+=eob:\ ,vert:│

" 4. Капсульный стиль Airline (требует Nerd Font, например Sarasa Term SC Nerd)
"    Используем ASCII Unicode-escape, чтобы при копировании из браузера символы не бились
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
let g:airline#extensions#tabline#left_sep = "\ue0b4"
let g:airline#extensions#tabline#left_alt_sep = "\ue0b5"

" Автоматическая форма курсора по режиму (Normal — блок, Insert — линия, Replace — подчёркивание)
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"

" 5. Отзывчивость и нативные линии отступа Vim 9 (без плагина indentLine)
set ttimeoutlen=10
set scrolloff=5
set sidescrolloff=5
set mouse=a
set number
set norelativenumber
set list
set listchars=tab:▸\ ,trail:·,leadmultispace:│\ \ \ 

" Если привыкли к относительной нумерации (6j / 8k), раскомментируйте строку ниже
" set relativenumber

" 6. Оптимизация рендеринга и буферная защита файлов >2 МБ от зависания
set synmaxcol=300
syntax sync maxlines=200
let g:NERDTreeExactMatchHighlightFullName = 0
let g:NERDTreePatternMatchHighlightFullName = 0

function! s:RestoreLargeFileEventIgnore() abort
    if exists('s:large_file_saved_ei')
        let &eventignore = s:large_file_saved_ei
        unlet s:large_file_saved_ei
    endif
endfunction

function! s:HandleLargeFilePre() abort
    let l:file = expand('<afile>')
    if empty(l:file)
        return
    endif
    let l:size = getfsize(l:file)
    if l:size > 2 * 1024 * 1024 || l:size == -2
        let b:large_file = 1
        let b:coc_enabled = 0
        let b:current_syntax = 'largefile'
        if !exists('s:large_file_saved_ei')
            let s:large_file_saved_ei = &eventignore
        endif
        " Временно глушим FileType/Syntax только на момент чтения большого файла и сразу возвращаем
        set eventignore+=FileType,Syntax
        setlocal noswapfile undolevels=-1 bufhidden=unload
    endif
endfunction

function! s:ApplyLargeFileLocal() abort
    call s:RestoreLargeFileEventIgnore()
    if get(b:, 'large_file', 0)
        noautocmd setlocal filetype=largefile
        setlocal syntax=OFF foldmethod=manual nowrap nolist nocursorline
        let w:large_file_win_dirty = 1
    elseif exists('w:large_file_win_dirty')
        unlet w:large_file_win_dirty
        setlocal foldmethod< wrap< list< cursorline<
    endif
endfunction

augroup LargeFileOptimize
    autocmd!
    autocmd BufReadPre * call s:HandleLargeFilePre()
    autocmd BufReadPost,BufWinEnter * call s:ApplyLargeFileLocal()
    autocmd BufEnter * call s:RestoreLargeFileEventIgnore()
augroup END
```

Пять инженерных деталей, которые предотвращают типовые баги:

1. **Почему `autocmd ColorScheme *` объявлен до `colorscheme`?**
   Если сначала вызвать `colorscheme`, а потом просто написать `highlight Normal guibg=NONE`, любая смена или перезагрузка темы сбрасывает прозрачность. Зарегистрированный заранее автокомандный хук вместе с `try/catch` срабатывает с первого запуска и не роняет старт на чистой машине без установленного плагина.
2. **Зачем нужна послойная схема «прозрачный фон + плотные всплывающие окна»?**
   Если сделать прозрачными `Pmenu` и `CocFloating`, цветной код под окном автодополнения смешивается с текстом подсказки. Плотный фон `#1e1e2e`, тонкая рамка `#89b4fa` и выделение `#3584e4` сохраняют читаемость уровня полноценной IDE.
3. **Почему разделители Airline заданы через `"\ue0b4"`–`"\ue0b7"`, а не сырыми символами?**
   Скруглённые глифы Powerline лежат в области Private Use Area и при копировании со страниц часто превращаются в `□`. В Vim 9 escape-последовательности в двойных кавычках побайтово эквивалентны литералам и никогда не бьются при копировании.
4. **Почему нативный `leadmultispace` лучше `indentLine`, а `ttimeoutlen=10` лучше `0`?**
   - `indentLine` опирается на `conceal`, из-за чего скрывает кавычки в JSON/Markdown и тормозит прокрутку больших файлов; нативный `leadmultispace` в Vim 9 рисуется самим ядром на C без плагинов и побочных эффектов.
   - `ttimeoutlen=10` убирает заметную задержку выхода по `Esc`, но не разрывает escape-последовательности стрелок по SSH или в `tmux`, как это бывает при `0`.
5. **Почему для больших файлов нельзя писать `syntax off` и недостаточно одного `filetype=largefile` в `BufReadPre`?**
   - Популярные однострочники с `setlocal eventignore+=FileType | syntax off` на самом деле ломают всю сессию: `eventignore` — глобальная опция (даже с `setlocal`), а `syntax off` отключает подсветку для всех остальных буферов.
   - А если ограничиться `setlocal filetype=largefile` в `BufReadPre`, ядро Vim при чтении файла сбрасывает `did_filetype`, `filetypedetect` всё равно определяет `*.cpp` как C++, и `Tagbar` синхронно запускает `ctags` на многомегабайтном файле, замораживая редактор.
   - Трёхступенчатый хук выше в `~/.vimrc.custom.config` выполняется строго **после `filetypedetect` и до `coc_nvim` / `TagbarAutoCmds`**: `BufReadPre` глушит `FileType,Syntax` лишь на миг чтения, `BufReadPost / BufWinEnter` (плюс страховка `BufEnter`) мгновенно возвращают `&eventignore` и ставят локальные `filetype=largefile` и `syntax=OFF`, а флаг `w:large_file_win_dirty` чисто восстанавливает оконные опции при возврате в обычный файл.

---

## 4. Шаг 3: скруглённые плотные окна для `coc.nvim` (`~/.vim/coc-settings.json`)

В пару к группам `CocFloating` и `FloatBorder` включаем скруглённые рамки для hover-документации, автодополнения и диагностики в `~/.vim/coc-settings.json`:

```json
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false,
  "hover.floatConfig": {
    "border": true,
    "rounded": true
  },
  "suggest.floatConfig": {
    "border": true,
    "rounded": true
  },
  "diagnostic.floatConfig": {
    "border": true,
    "rounded": true
  }
}
```

Откройте C++-файл в проекте с `compile_commands.json` и проверьте оба сценария:

1. **Нажатие `K` для всплывающей документации**: плотное окно `#1e1e2e` с тонкой скруглённой рамкой `#89b4fa` чётко отделяется от матового фона кода:

![Всплывающая документация coc.nvim с плотным фоном #1e1e2e и скруглённой рамкой #89b4fa](/img/ubuntu-gnome/05-vim9-coc-hover.webp)

2. **Ввод `cache_.` в режиме Insert**: слева внизу появляется мятная капсула `INSERT`, курсор сужается в вертикальную линию (`\e[6 q`), а рядом открывается аккуратное скруглённое меню подсказок `clangd`:

![Автодополнение coc.nvim в режиме Insert со скруглённой рамкой и тонким вертикальным курсором](/img/ubuntu-gnome/05-vim9-coc-completion.webp)

---

## 5. Шаг 4: замеры старта, проверка опций и тест больших файлов

Проверим результат фактами, а не на глаз.

### 1. Замер холодного старта

```bash
vim --startuptime /tmp/vim-startup.log +q && tail -n 15 /tmp/vim-startup.log
```

Хвост лога на моей машине — итого **131,8 мс** (запуск ощущается мгновенным):

```text
078.115  002.935  002.935: sourcing ~/.vim/plugged/vim-fugitive/autoload/fugitive.vim
079.517  000.961  000.961: sourcing ~/.vim/plugged/tagbar/autoload/tagbar.vim
094.370  000.292  000.292: sourcing ~/.vim/plugged/tagbar/autoload/tagbar/types/uctags.vim
130.744  080.976: opening buffers
130.884  000.043  000.043: sourcing ~/.vim/plugged/LeaderF/autoload/lfMru.vim
131.598  000.811: BufEnter autocommands
131.600  000.002: editing files in windows
131.792  000.031  000.031: sourcing ~/.vim/plugged/vim-airline/autoload/airline/extensions/tabline/buflist.vim
```

### 2. Проверка темы и ключевых опций

В командной строке Vim выполните:

```vim
:echo g:colors_name &termguicolors &number &relativenumber
```

Ожидаемый вывод (имя темы, 24-bit TrueColor, абсолютные номера строк, относительные выключены):

```text
catppuccin_mocha 1 1 0
```

### 3. Проверка буферной изоляции файлов >2 МБ на двух машинах

На **Ubuntu 22.04** и **Ubuntu 24.04** протестированы оба сценария (`:edit large.cpp -> :edit small.cpp` и `vim large.cpp -> :edit small.cpp`):

| Стенд | Тестовые файлы | Состояние на большом файле | Возврат в маленький `.cpp` в том же окне |
| :--- | :--- | :--- | :--- |
| **Ubuntu 22.04** + Vim 9.2 + `coc.nvim` + `tagbar` | `3.2MB` (38 000 строк) `.cpp` → `88B` `.cpp` | **`0.0337s` (33,7 мс)**<br>`b:large_file=1`, `b:coc_enabled=0`, `ft=largefile`, `syn=OFF`, `synID=` (пусто), `ul=-1`, `foldmethod=manual`, `list=0`, `cursorline=0` | `b:large_file=0`, `ft=cpp`, `syn=cpp`; подсветка полностью активна (`#include → cInclude`, `int → cType`, строки `→ cppString`); `list=1`, `cursorline=1` восстановлены; `&g:eventignore` пуст и `g:syntax_on=1` |
| **Ubuntu 24.04** + Vim 9.1 + `YouCompleteMe` | `3.3MB` (100 000 строк) `.cpp` → маленький `.cpp` | `ft=largefile`, `syn=OFF`, мгновенное открытие без тяжёлого парсинга | `ft=cpp`, `syn=cpp`, группы `cInclude`/`cType` и `list=1` полностью восстановлены без глобальных утечек |

---

## 6. Быстрые переключатели и откат в одну команду

### 1. Три частых варианта настройки под себя

| Задача | Что изменить в `~/.vimrc.custom.config` |
| :--- | :--- |
| **Нужен плотный тёмный фон без прозрачности** | Закомментируйте блок `augroup ModernVimBeautify` (4 строки) — останется родной `#1e1e2e` из `catppuccin_mocha` |
| **Привыкли к относительной нумерации (`6j` / `8k`)** | Раскомментируйте `" set relativenumber` для гибридных номеров строк |
| **Не хотите видеть точки хвостовых пробелов** | Уберите `trail:·,` из `listchars`: `set listchars=tab:▸\ ,leadmultispace:│\ \ \ ` |

### 2. Резервная копия и мгновенный откат

Сделайте снимок трёх файлов до правок, чтобы в любой момент вернуться к исходному виду:

```bash
# Бэкап в одну команду
mkdir -p ~/.local/share/vim-beautify-backup && \
cp -a ~/.vimrc.custom.plugins ~/.vimrc.custom.config ~/.vim/coc-settings.json ~/.local/share/vim-beautify-backup/

# Откат (если нужно убрать и плагин темы, добавьте rm -rf ~/.vim/plugged/catppuccin)
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.plugins ~/.vimrc.custom.plugins && \
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.config ~/.vimrc.custom.config && \
cp -a ~/.local/share/vim-beautify-backup/coc-settings.json ~/.vim/coc-settings.json
```

Теперь классический Vim 9 + `vimplus` полностью вписывается в тёмную матовую систему. Следующий шаг — довести до такого же уровня **VS Code / Cursor, нативный `tmux` без плагинов (с пробросом TrueColor и undercurl), цепочку `git-delta` / `fzf` / `fd` / `zoxide` и Typora / Guake / gedit**. Об этом — в следующей статье 👉 [Инструменты Ubuntu: VS Code, Cursor, tmux, delta, fzf, Typora](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/).

---

## Навигация по серии

| № | Статья | Основное содержание |
| :---: | :--- | :--- |
| `#0` | [Рабочая станция на Ubuntu · Оглавление серии](/ru/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Общая архитектура, стенды и маршрут чтения |
| `#1` | [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/) | Расширения GNOME, привычки окон и X11/Wayland |
| `#2` | [Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + XML-обои, Blur my Shell и фикс Nautilus/Nemo |
| `#3` | [Шрифты Ubuntu, fontconfig, fcitx5 и горячие клавиши](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, strong-привязка и фиксы IME |
| `#4` | [Тёмная тема Ubuntu: CLI, Qt5, VS Code/Cursor и Chrome](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, палитра qt5ct, редакторы и скрипт Chrome |
| `#5` | [GRUB, Plymouth, GDM и экран блокировки Ubuntu с откатом](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | Baseline JPEG, Plymouth bgrt, безопасный GDM и матрица отката |
| `#6` | [Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/) | Неинвазивный vimplus: coc.nvim + clangd и двойной предпросмотр Markdown |
| **`#7`** | **[Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)** (эта статья) | **Прозрачный Catppuccin Mocha, плотные скруглённые окна, капсульный Airline и буферная защита больших файлов** |
| `#8` | [Инструменты Ubuntu: VS Code, Cursor, tmux, delta, fzf, Typora](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Доводка VS Code/Cursor, нативный tmux без плагинов, delta/fzf/fd/zoxide и Typora/Guake/gedit |
