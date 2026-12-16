---
title: "Установка и настройка vimplus в Ubuntu с coc.nvim"
date: 2026-04-01 15:30:00
updated: 2026-12-16 18:10:00
tags:
  - Среда Linux
categories:
  - Инструменты Linux
series: ubuntu-gnome
series_index: 6
description: "Неинвазивная модернизация vimplus в Ubuntu под Vim 9: замена YCM на coc.nvim + clangd, настройка LSP-клавиш и двойной предпросмотр Markdown с glow."
cover: /img/covers/linux-tools.webp
---

> hippo: Хотите комфортно писать C/C++ и Markdown в терминальном Vim под Ubuntu, не собирая конфигурацию плагинов с нуля? Я взял за основу `vimplus`, заменил тяжёлый движок автодополнения на быстрый и не требующий компиляции `coc.nvim + clangd`, вынес все правки в пользовательские файлы и подключил предпросмотр Markdown в браузере и терминале. Ниже — полный воспроизводимый пошаговый план.

---

## 1. Идея решения и принцип неинвазивности

[vimplus](https://github.com/chxuan/vimplus) — классическая сборка Vim для C/C++: из коробки она даёт `NERDTree` (дерево файлов), `LeaderF` (нечёткий поиск), `Tagbar` (структуру символов), `vim-airline` (строку состояния) и удобные хоткеи с префиксом-запятой (`,`).

Но при установке «в лоб» на современные Ubuntu (22.04 / 24.04) быстро вылезают две проблемы:
1. По умолчанию используется **YouCompleteMe (YCM)**, которому нужны тяжёлые C++-зависимости и долгая локальная сборка, часто ломающаяся из-за несовпадения версий Python / Clang;
2. Нет предпросмотра Markdown в реальном времени и современных возможностей LSP (Language Server Protocol) — всплывающей документации, переименования символов и быстрых исправлений (Quickfix).

Поэтому применяем схему **«базовый фреймворк + неинвазивные пользовательские слои»**:
- `~/.vimplus/.vimrc` оставляем нетронутым как каркас;
- список плагинов правим только в `~/.vimrc.custom.plugins`, привязки и опции — в `~/.vimrc.custom.config`, настройки LSP — в `~/.vim/coc-settings.json`;
- заменяем YCM на **`coc.nvim` + `clangd`** и добавляем **`markdown-preview.nvim` + `glow`** — без мучительной компиляции и с удобной базой для дальнейшего тюнинга внешности и производительности.

<!-- more -->

---

## 2. Установка системных зависимостей и окружения

Поставим за один заход компилятор, индексатор символов, Node.js (среду выполнения `coc.nvim`), `clangd` и терминальный рендерер Markdown `glow`:

```bash
# 1. Базовые системные пакеты
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim clangd terminator

# 2. Node.js 22 LTS (нужен для coc.nvim и markdown-preview.nvim)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 3. yarn (для сборки markdown-preview.nvim)
sudo npm install -g yarn

# 4. glow v3.1.0 (официальный статический бинарник в ~/.local/bin, без ограничений песочницы Snap)
mkdir -p ~/.local/bin /tmp/glow-dl
curl -fsSL https://github.com/charmbracelet/glow/releases/download/v3.1.0/glow_3.1.0_Linux_x86_64.tar.gz \
  | tar -xz -C /tmp/glow-dl
install -m 755 "$(find /tmp/glow-dl -type f -name glow | head -n 1)" ~/.local/bin/glow
rm -rf /tmp/glow-dl
```

> **Почему не `sudo snap install glow`?** Snap-версия `glow` ограничена песочницей: она не может читать скрытые каталоги с точкой в начале (например, `~/.config/`, `.agents/`) и временные файлы в `/tmp`, а на headless-серверах и в контейнерах Snap часто вообще недоступен. Проще и надёжнее положить официальный статический бинарник в `~/.local/bin/glow` (убедившись, что `~/.local/bin` указан в начале `PATH`).

За что отвечает каждый компонент:

| Компонент | Назначение |
| :--- | :--- |
| `vim` | Рекомендуется Vim 9.x из Ubuntu 22.04/24.04 или обновлённый (`vim --version \| head -n 1`) |
| `universal-ctags` / `ack-grep` | Дерево символов `Tagbar` и глобальный поиск `LeaderF` |
| `nodejs` + `yarn` | Асинхронный LSP-процесс `coc.nvim` и сборка `markdown-preview.nvim` |
| `clangd` | Языковой сервер C/C++: автодополнение, переход к определению, поиск ссылок и диагностика |
| `glow` | Лёгкий терминальный рендерер Markdown (статический бинарник v3.1.0) для отдельного окна или встроенного сплита Vim |

Сразу проверим версии:

```bash
vim --version | head -n 1
node --version    # Ожидается v22.x
yarn --version
clangd --version
glow --version
```

---

## 3. Установка vimplus и пользовательского слоя плагинов

### 3.1 Клонирование и инициализация vimplus

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

Установщик создаст симлинк `~/.vimrc -> ~/.vimplus/.vimrc` и два пользовательских файла в домашнем каталоге:
- `~/.vimrc.custom.plugins` — добавление и отключение плагинов;
- `~/.vimrc.custom.config` — переопределение опций, клавиш и темы оформления.

### 3.2 Подключение coc.nvim и предпросмотра Markdown в `~/.vimrc.custom.plugins`

Откройте `~/.vimrc.custom.plugins`, отключите YCM и добавьте `coc.nvim` вместе с `markdown-preview.nvim`:

```vim
" ~/.vimrc.custom.plugins
" Отключаем тяжёлый YouCompleteMe и передаём автодополнение coc.nvim + clangd
UnPlug 'ycm-core/YouCompleteMe'

" Современный LSP-клиент, живой предпросмотр в браузере и встроенное скрытие разметки Markdown (ленивая загрузка по filetype)
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
Plug 'preservim/vim-markdown', { 'for': 'markdown' }
```

### 3.3 Пакетная установка плагинов

```bash
vim -c "PlugInstall" -c "q" -c "q"
```

> **Совет**: если на этапе `:PlugInstall` плагин `markdown-preview.nvim` упадёт с ошибкой `yarn install`, не нужно переустанавливать всё заново — достаточно выполнить сборку вручную в его каталоге:
> ```bash
> cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
> ```

---

## 4. Настройка взаимодействия с coc.nvim и двойного предпросмотра Markdown

### 4.1 Привязки LSP и предпросмотра в `~/.vimrc.custom.config`

После установки `coc.nvim` часто жалуются, что `Enter` не подтверждает выбранную подсказку, а `gd` срабатывает через раз. Причина — отсутствие базовых привязок и конфликт с дефолтными маппингами `vimplus` на `gd`/`gr`. Добавьте этот блок в `~/.vimrc.custom.config`:

```vim
" ~/.vimrc.custom.config

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 1. Улучшение автодополнения, переходов и диагностики coc.nvim
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" Всегда держать колонку значков открытой, чтобы текст не прыгал при появлении ошибок
set signcolumn=yes
" Снижаем задержку CursorHold с 4000ms до 300ms для отзывчивой диагностики
set updatetime=300

" Переключение кандидатов по Tab / Shift-Tab, подтверждение по Enter
inoremap <silent><expr> <TAB>
      \ coc#pum#visible() ? coc#pum#next(1) :
      \ CheckBackspace() ? "\<Tab>" :
      \ coc#refresh()
inoremap <expr><S-TAB> coc#pum#visible() ? coc#pum#prev(1) : "\<C-h>"
inoremap <silent><expr> <CR> coc#pum#visible() ? coc#pum#confirm()
                              \: "\<C-g>u\<CR>\<c-r>=coc#on_enter()\<CR>"

function! CheckBackspace() abort
  let col = col('.') - 1
  return !col || getline('.')[col - 1]  =~# '\s'
endfunction

" K — показать документацию по символу под курсором (без LSP падает на встроенный help)
nnoremap <silent> K :call <SID>show_documentation()<CR>
function! s:show_documentation()
  if CocAction('hasProvider', 'hover')
    call CocActionAsync('doHover')
  else
    call feedkeys('K', 'in')
  endif
endfunction

" Переименование символа (,rn) и быстрое исправление (,qf)
nmap <leader>rn <Plug>(coc-rename)
nmap <leader>qf <Plug>(coc-fix-current)

" Привязываем gd/gy/gi/gr на VimEnter, чтобы не перебились биндами vimplus
autocmd VimEnter * nmap <silent> gd <Plug>(coc-definition)
autocmd VimEnter * nmap <silent> gy <Plug>(coc-type-definition)
autocmd VimEnter * nmap <silent> gi <Plug>(coc-implementation)
autocmd VimEnter * nmap <silent> gr <Plug>(coc-references)

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 2. Предпросмотр Markdown (браузер + сплит/отдельное окно glow + скрытие разметки)
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" <F7> запускает живой предпросмотр в браузере, <F8> останавливает
nmap <silent> <F7> <Plug>MarkdownPreview
nmap <silent> <F8> <Plug>MarkdownPreviewStop

" vim-markdown: отключить автосвёртывание, скрывать синтаксис и раскрывать исходник на строке с курсором
let g:vim_markdown_folding_disabled = 1
let g:vim_markdown_conceal = 2
let g:vim_markdown_conceal_code_blocks = 1
let g:vim_markdown_math = 1
let g:vim_markdown_frontmatter = 1
let g:vim_markdown_strikethrough = 1

function! s:ResolveGlowBin() abort
  let l:local_glow = expand('~/.local/bin/glow')
  return executable(l:local_glow) ? l:local_glow : exepath('glow')
endfunction

function! s:ToggleGlowPreview() abort
  for l:w in range(1, winnr('$'))
    if getbufvar(winbufnr(l:w), 'is_glow_preview', 0)
      execute 'silent! bwipeout! ' . winbufnr(l:w)
      return
    endif
  endfor

  let l:glow = s:ResolveGlowBin()
  let l:file = expand('%:p')
  if empty(l:glow) || empty(l:file) || !filereadable(l:file)
    echohl WarningMsg | echom '[Markdown] Сначала установите ~/.local/bin/glow и сохраните текущий файл' | echohl None
    return
  endif
  if &modified | silent! update | endif

  let l:buf = term_start([l:glow, '-s', 'dark', '-p', l:file], {
        \ 'term_finish': 'close',
        \ 'term_name': 'Glow: ' . expand('%:t'),
        \ 'vertical': (&columns >= 120 ? 1 : 0),
        \ 'env': {'PAGER': 'less -R', 'LESS': '-R'},
        \ })
  if l:buf > 0
    call setbufvar(l:buf, 'is_glow_preview', 1)
    execute 'tnoremap <buffer> <silent> ' . g:mapleader . 'mv <C-w>:bwipeout!<CR>'
  endif
endfunction

function! s:OpenGlowTerminator() abort
  let l:glow = s:ResolveGlowBin()
  let l:file = expand('%:p')
  if !executable('terminator') || empty($DISPLAY) || empty(l:glow) || !filereadable(l:file)
    echohl WarningMsg | echom '[Markdown] Нет окружения Terminator или файл не сохранён — используйте сплит-предпросмотр ,mv' | echohl None
    return
  endif
  if &modified | silent! update | endif
  call job_start(['terminator', '-x', l:glow, '-s', 'dark', '-p', l:file], {
        \ 'env': {'PAGER': 'less -R', 'LESS': '-R'},
        \ })
endfunction

function! s:ToggleMarkdownConceal() abort
  if &l:conceallevel > 0
    setlocal conceallevel=0
    echo '[Markdown] Режим исходника (conceallevel=0)'
  else
    setlocal conceallevel=2 concealcursor=
    echo '[Markdown] Режим скрытия разметки (conceallevel=2, строка под курсором раскрывается автоматически)'
  endif
endfunction

augroup MarkdownPreview
  autocmd!
  autocmd FileType markdown setlocal conceallevel=2 concealcursor=
  autocmd FileType markdown nnoremap <buffer> <silent> <leader>mv :call <SID>ToggleGlowPreview()<CR>
  autocmd FileType markdown inoremap <buffer> <silent> <leader>mv <Esc>:call <SID>ToggleGlowPreview()<CR>
  autocmd FileType markdown nnoremap <buffer> <silent> <leader>mp :call <SID>OpenGlowTerminator()<CR>
  autocmd FileType markdown inoremap <buffer> <silent> <leader>mp <Esc>:call <SID>OpenGlowTerminator()<CR>
  autocmd FileType markdown nnoremap <buffer> <silent> <leader>mc :call <SID>ToggleMarkdownConceal()<CR>
  autocmd FileType markdown inoremap <buffer> <silent> <leader>mc <Esc>:call <SID>ToggleMarkdownConceal()<CR>
augroup END
```

Эти функции закрывают две типовые проблемы, с которыми сталкиваются при однострочных привязках:
- **Почему `,mv` использует `term_start` вместо `:terminal glow %:p`**: без флага `-p` и `PAGER=less -R` утилита `glow` завершается сразу после вывода и закрывает сплит либо вызывает ошибку `E21` в буфере только для чтения. Обёртка `ToggleGlowPreview()` автоматически выбирает вертикальный сплит на широком экране и горизонтальный на узком, а повторное нажатие `,mv` закрывает окно на месте.
- **Почему `,mp` передаёт массив аргументов в `terminator -x`**: строка вида `terminator -x 'cd %:h && glow %:t'` воспринимается `terminator` как имя одного исполняемого файла и завершается с ошибкой; вызов `job_start(['terminator', '-x', l:glow, '-s', 'dark', '-p', l:file], ...)` исключает ошибку разбора аргументов.

Если вы часто пишете в Vim документацию с локальными скриншотами, из файла `.vimrc.custom.config` в [hippo0913/dotfiles](https://github.com/hippo0913/dotfiles) можно взять ещё два готовых набора привязок: `gx` / `,mo` открывают встроенные изображения, локальные `file://` и веб-ссылки прямо со строки под курсором, а `,mb` автоматически переписывает относительные пути к картинкам и открывает полный просмотр в Typora (при отсутствии графического окружения автоматически переключаясь на `,mv`).

### 4.2 Инициализация `~/.vim/coc-settings.json` и установка `coc-clangd`

Создадим базовый конфиг `coc.nvim` (без автовыбора первого варианта и без принудительного автоформатирования при сохранении, чтобы не портить чужой код лишними диффами):

```bash
mkdir -p ~/.vim
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

Затем синхронно ставим расширение `coc-clangd` для C/C++:

```bash
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

> **Ключевой момент для точности подсказок в C/C++**: `clangd` нужен файл `compile_commands.json` в корне проекта, чтобы знать пути к заголовочным файлам и макросы.
> - **Проекты CMake**: добавьте при сборке `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` и сделайте симлинк `build/compile_commands.json` в корень проекта;
> - **Проекты Makefile**: установите `sudo apt install bear` и один раз запустите `bear -- make`.

---

## 5. Настройка шрифта Nerd Font

Иконкам в `NERDTree` и `vim-airline` нужны глифы Nerd Font.

- **Рекомендуемый вариант (единый со всей серией)**: используйте **`Sarasa Term SC Nerd`**, настроенный в 3-й статье. Он даёт ровную моноширинную сетку и из коробки включает глифы Powerline, скруглённые капсулы и значки типов файлов;
- **Лёгкая альтернатива для чистого английского кода**: если Sarasa ещё не установлен, можно временно взять встроенный шрифт из `vimplus`:

```bash
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

Выберите установленный Nerd Font в настройках Terminator / GNOME Terminal и **полностью закройте и заново откройте терминал** (терминал подхватывает шрифты только при старте, открытые окна не обновятся).

---

## 6. Чек-лист проверки и расширения для других языков

Откройте C/C++-файл в проекте с `compile_commands.json` и любой `.md`-файл и пройдитесь по пунктам:

| Функция | Клавиша / команда | Ожидаемый результат |
| :--- | :--- | :--- |
| Дерево файлов | `,n` | Слева открывается/закрывается `NERDTree`, значки отображаются без «квадратиков» |
| Нечёткий поиск файлов | `,f` | Появляется всплывающее окно `LeaderF` |
| Автодополнение | Ввод `.` / `->` или символов | `coc.nvim` показывает подсказки `clangd`, `Tab` листает, `Enter` вставляет |
| Всплывающая документация | `K` | Показывается сигнатура и комментарии функции/типа под курсором |
| Переход к определению и ссылкам | `gd` / `gr` | Переход к объявлению или список всех использований |
| Переименование и исправление | `,rn` / `,qf` | Безопасный рефакторинг по проекту / список быстрых исправлений |
| Структура символов | `,t` | Справа открывается/закрывается `Tagbar` со списком функций и структур |
| Предпросмотр Markdown в браузере | `<F7>` / `<F8>` | Запуск и остановка синхронизированного предпросмотра |
| Предпросмотр Markdown в терминале | `,mv` / `,mp` | `,mv` открывает и закрывает встроенный сплит Vim с `glow -p`; `,mp` открывает отдельное окно Terminator |
| Переключение скрытия разметки | `,mc` | Переключение между `conceallevel=2` (скрытие синтаксиса с авторазворачиванием текущей строки) и режимом исходника |
| Открытие скриншотов и просмотр в Typora (опционально) | `gx` / `,mo` / `,mb` | С расширенными привязками из dotfiles: быстрое открытие картинок/ссылок или полный просмотр в Typora |
| Диагностика LSP | `:CocInfo` | В статусе сервиса `clangd` указано `running` |

При необходимости поддержку Python, JSON, Shell или фронтенда легко доустановить:

| Расширение | Языки | Команда установки |
| :--- | :--- | :--- |
| `coc-pyright` | Python | `:CocInstall coc-pyright` |
| `coc-json` | JSON / JSONC | `:CocInstall coc-json` |
| `coc-sh` | Bash / Zsh | `:CocInstall coc-sh` |
| `coc-html` / `coc-css` | HTML / CSS | `:CocInstall coc-html coc-css` |

---

## 7. Резервное копирование и перенос на другую машину

Вся кастомизация сводится к трём пользовательским файлам и каталогу `~/.vimplus`, поэтому бэкап и миграция занимают секунды:

```bash
# Резервная копия
tar czf ~/vimplus-backup.tar.gz -C ~ .vimplus .vimrc.custom.plugins .vimrc.custom.config .vim/coc-settings.json

# Восстановление на новой машине (предварительно поставьте системные пакеты, Node.js и clangd)
tar xzf ~/vimplus-backup.tar.gz -C ~
ln -sf ~/.vimplus/.vimrc ~/.vimrc
mkdir -p ~/.vim
ln -sf ~/.vimplus/colors ~/.vim/colors
ln -sf ~/.vimplus/ftplugin ~/.vim/ftplugin
ln -sf ~/.vimplus/autoload ~/.vim/autoload
vim -c "PlugInstall" -c "q" -c "q"
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

На этом базовая терминальная IDE на Vim 9 с полноценным LSP и двойным предпросмотром Markdown готова к работе.

> **Следующий шаг (современный вид и оптимизация производительности)**: по умолчанию `vimplus` выглядит по-старинке — непрозрачный фон выбивается из тёмного матового рабочего стола, всплывающие окна без скруглённых рамок, а крупные файлы тормозят редактор. В следующей статье, не нарушая **принцип трёх пользовательских файлов**, мы доведём Vim 9 + `vimplus` до **тёмного матового Catppuccin Mocha + капсульной строки состояния + нативных линий отступа Vim 9 + холодного старта за ~130 мс + буферной защиты от зависаний на файлах >2 МБ** 👉 [Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/).

---

## Навигация по серии

| № | Статья | Основное содержание |
| :---: | :--- | :--- |
| `#0` | [Рабочая станция на Ubuntu · Оглавление серии](/ru/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Общая архитектура, стенды 22.04/24.04 и маршрут чтения |
| `#1` | [Настройка Ubuntu 22.04 GNOME: расширения и gsettings](/ru/2026/04/02/linux-tools/gnome-setup/) | Базовый старт: расширения GNOME, привычки окон и выбор X11/Wayland |
| `#2` | [Ubuntu GNOME: тёмное матовое стекло и Nautilus/Nemo](/ru/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + динамические обои, тюнинг Blur my Shell и разбор Nautilus/Nemo |
| `#3` | [Шрифты Ubuntu, fontconfig, fcitx5 и горячие клавиши](/ru/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, жёсткая привязка fontconfig и фиксы IME |
| `#4` | [Тёмная тема Ubuntu: CLI, Qt5, VS Code/Cursor и Chrome](/ru/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, палитра qt5ct, редакторы и безопасный скрипт Chrome |
| `#5` | [GRUB, Plymouth, GDM и экран блокировки Ubuntu с откатом](/ru/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | Baseline JPEG для GRUB, Plymouth bgrt, безопасный GDM и матрица отката |
| **`#6`** | **[Установка и настройка vimplus в Ubuntu с coc.nvim](/ru/2026/04/01/linux-tools/vimplus-setup/)** (эта статья) | **Неинвазивный vimplus: coc.nvim + clangd, LSP-клавиши и двойной предпросмотр Markdown** |
| `#7` | [Vim 9 + vimplus без Neovim: матовое стекло и скорость](/ru/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Прозрачный Catppuccin Mocha, плотные скруглённые окна, капсульный Airline и защита больших файлов |
| `#8` | [Инструменты Ubuntu: VS Code, Cursor, tmux, delta, fzf, Typora](/ru/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Тюнинг VS Code/Cursor, нативный tmux без плагинов, цепочка delta/fzf/fd/zoxide и Typora/Guake/gedit |
