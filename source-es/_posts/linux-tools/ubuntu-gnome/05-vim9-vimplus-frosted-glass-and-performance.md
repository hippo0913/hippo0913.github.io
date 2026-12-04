---
title: "Sin migrar a Neovim: transforma Vim 9 + vimplus en un editor moderno con cristal esmerilado oscuro sin cambios invasivos"
date: 2026-12-04 10:25:00
updated: 2026-12-04 11:05:00
tags:
  - Entorno Linux
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 7
description: "Sin migrar a Neovim ni modificar ~/.vimplus/.vimrc: editando únicamente 3 archivos personalizados de usuario, convierte el clásico Vim 9 + vimplus en un editor con cristal esmerilado oscuro Catppuccin Mocha, ventanas flotantes sólidas con bordes redondeados, barra de estado en cápsula, arranque en frío de 130 ms y protección por buffer frente a bloqueos con archivos grandes."
cover: /img/ubuntu-gnome/05-vim9-cover.webp
---

Cuando se habla de «convertir Vim en un editor moderno», nueve de cada diez tutoriales de la comunidad empiezan con la misma frase: «primero migra a Neovim + LazyVim». Pero si ya llevas tiempo trabajando cómodamente en Ubuntu con **el clásico Vim 9 + `vimplus` + `coc.nvim`** y tu memoria muscular vive en la tecla coma (`,`), no necesitas tirar todo por la borda para pasarte al ecosistema Lua.

Modificando únicamente **3 archivos personalizados de usuario** (sin tocar jamás `~/.vimplus/.vimrc`), puedes transformar el clásico Vim 9 en un editor en terminal moderno, elegante y rápido con estética de cristal esmerilado oscuro, completamente integrado con el escritorio Ubuntu GNOME y la paleta de VS Code / Cursor configurados en las entregas anteriores:

- **Estética coherente de cristal esmerilado oscuro**: el color verdadero de `Catppuccin Mocha` deja traslucir el fondo esmerilado de la terminal, mientras que el menú de autocompletado `Pmenu` y la documentación flotante de `coc.nvim` mantienen **fondo oscuro sólido + borde redondeado azul cielo**, logrando a la vez ligereza visual y máxima legibilidad;
- **Detalles modernos de interacción**: barra de estado y barra de pestañas `vim-airline` en cápsula con extremos redondeados, separadores de división minimalistas, eliminación de las virgulillas `~` en líneas vacías, cambio automático de la forma del cursor según el modo y guías de indentación nativas **`leadmultispace` de Vim 9** en lugar del clásico plugin `indentLine`;
- **Optimización de rendimiento sobria y sólida**: arranque en frío medido en unos **130 ms**, límite de resaltado sintáctico en líneas muy largas y profundidad de sincronización, además de una **degradación real por buffer para archivos >2 MB** sin dejar ningún residuo al volver a archivos de código normales.

Veamos primero el resultado real en equipo local (Ubuntu 22.04 LTS + Terminator con cristal esmerilado oscuro + Vim 9.2 + `Sarasa Term SC Nerd`):

![Resultado real de Vim 9 + vimplus con cristal esmerilado oscuro: fondo transparente Catppuccin Mocha, iconos de NERDTree, guías verticales de indentación nativas de Vim 9 y barra de estado en cápsula redondeada](/img/ubuntu-gnome/05-vim9-overview.webp)

<!-- more -->

---

## 1. Línea base validada y frontera no invasiva de tres archivos

Esta solución se puede **replicar de forma independiente** o utilizar como continuación directa de estética y rendimiento tras [Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/).

| Dimensión | Línea base medida en equipo real |
| :--- | :--- |
| Sistema y editor | Ubuntu 22.04 LTS + Vim 9.2 + `vimplus` + `coc.nvim` (`clangd`) |
| Terminal y fuente | Terminator (fondo esmerilado translúcido) + `Sarasa Term SC Nerd` |
| Paleta de color | `Catppuccin Mocha` (idéntica a la de VS Code / Cursor) |
| Velocidad de arranque | Arranque en frío medido en **131.8 ms** (con `NERDTree` / `Airline` / `LeaderF` / `Tagbar` / `coc.nvim`) |

Para que futuras actualizaciones o reversiones no supongan ninguna carga mental, todos los cambios se confinan estrictamente a estos **3 archivos de usuario**, sin tocar jamás el archivo base `~/.vimplus/.vimrc`:

1. `~/.vimrc.custom.plugins`: solo se añade 1 línea para el plugin de tema `catppuccin/vim`;
2. `~/.vimrc.custom.config`: concentra el color verdadero, la transparencia por capas, la barra de estado en cápsula, las líneas de indentación nativas de Vim 9 y los ganchos de rendimiento / archivos grandes;
3. `~/.vim/coc-settings.json`: activa bordes redondeados en las ventanas flotantes de autocompletado, documentación al pasar el cursor y diagnósticos de `coc.nvim`.

---

## 2. Paso 1: instalar el plugin de tema `catppuccin/vim`

Añade una línea en `~/.vimrc.custom.plugins` para el plugin oficial de tema de Vim (que incluye tanto el esquema `catppuccin_mocha` como su tema correspondiente para `vim-airline`):

```vim
" ~/.vimrc.custom.plugins
Plug 'catppuccin/vim', { 'as': 'catppuccin' }
```

Dentro de Vim, pulsa `,s` para recargar la configuración y ejecuta `,,i` (o directamente `:PlugInstall`) para instalarlo. Si la conexión a GitHub desde la terminal sufre tiempos de espera ocasionales, también puedes clonarlo en un paso directamente en el directorio de `vim-plug`:

```bash
git clone --depth=1 https://github.com/catppuccin/vim.git ~/.vim/plugged/catppuccin
```

---

## 3. Paso 2: configuración principal de estética y optimización de rendimiento (`~/.vimrc.custom.config`)

Aquí tienes el bloque completo listo para añadir al final de `~/.vimrc.custom.config` (cada decisión técnica crítica incluye su justificación para evitar errores típicos):

```vim
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" Estética moderna de terminal y optimización de rendimiento (Catppuccin Mocha + transparencia esmerilada + protección por buffer para archivos grandes)
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""

" 1. Color verdadero de 24-bit (compatible con terminales anidados tmux / screen para evitar degradación a 256 colores)
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif

" 2. Estrategia de transparencia por capas: el área principal muestra el cristal esmerilado del terminal; el menú de autocompletado y ventanas flotantes de coc mantienen fondo oscuro opaco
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
    " Mantener fondo sólido Catppuccin Base + borde azul cielo en menús de completado y ventanas flotantes LSP para evitar pérdida de legibilidad
    highlight Pmenu guibg=#1e1e2e guifg=#cdd6f4
    highlight PmenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight PmenuSbar guibg=#313244
    highlight PmenuThumb guibg=#585b70
    highlight CocFloating guibg=#1e1e2e guifg=#cdd6f4
    highlight CocMenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight FloatBorder guibg=#1e1e2e guifg=#89b4fa
endfunction

" Registrar el autocomando ColorScheme antes de ejecutar colorscheme para aplicar transparencia desde la primera carga del tema
augroup ModernVimBeautify
    autocmd!
    autocmd ColorScheme * call s:ApplyTransparentCatppuccin()
augroup END

" Cambio seguro a Catppuccin Mocha: recurrir con elegancia a onedark si los plugins aún no están instalados en una máquina nueva, evitando errores al iniciar
try
    colorscheme catppuccin_mocha
    let g:airline_theme = 'catppuccin_mocha'
catch /^Vim\%((\a\+)\)\=:E185/
    colorscheme onedark
    let g:airline_theme = 'onedark'
endtry

" 3. Separador vertical minimalista en divisiones y eliminación de virgulillas ~ al final del archivo
set fillchars+=eob:\ ,vert:│

" 4. Barra de estado Airline con estilo cápsula redondeada (requiere una Nerd Font como Sarasa Term SC Nerd)
"    Usa secuencias de escape Unicode en ASCII puro: cero caracteres corruptos al copiar desde la web y equivalente byte a byte al literal en Vim 9
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
let g:airline#extensions#tabline#left_sep = "\ue0b4"
let g:airline#extensions#tabline#left_alt_sep = "\ue0b5"

" Cambiar automáticamente la forma del cursor del terminal según el modo (bloque en Normal / barra fina en Insert / subrayado en Replace)
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"

" 5. Tacto interactivo y guías de sangría nativas de Vim 9 con líneas finas (reemplaza indentLine sin plugins)
set ttimeoutlen=10
set scrolloff=5
set sidescrolloff=5
set mouse=a
set number
set norelativenumber
set list
set listchars=tab:▸\ ,trail:·,leadmultispace:│\ \ \ 

" Si prefieres saltos con números de línea relativos (p. ej., 6j / 8k), descomenta la línea inferior
" set relativenumber

" 6. Rendimiento de renderizado y protección anti-bloqueo por buffer para archivos grandes (>2MB)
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
        " Desactivar FileType/Syntax solo durante la lectura del archivo grande y restaurarlo de inmediato sin afectar otros buffers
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

En esta configuración hay **5 decisiones de diseño pensadas para evitar errores de raíz** que conviene explicar:

1. **¿Por qué declarar `autocmd ColorScheme *` antes de `colorscheme`?**
   Es muy común poner primero `colorscheme xxx` y después varias líneas sueltas `highlight Normal guibg=NONE` al final del archivo; sin embargo, en cuanto cambias de tema o recargas la configuración, la transparencia desaparece. Al registrar primero el evento `ColorScheme` y ejecutar después el bloque `try/catch`, la transparencia se aplica desde la primera carga y, si aún no has instalado `catppuccin` en un equipo nuevo, el editor retrocede limpiamente a `onedark` sin errores al iniciar.
2. **¿Por qué aplicar una estrategia por capas de «fondo principal transparente + ventanas flotantes sólidas»?**
   Si también hicieras transparentes `Pmenu` y `CocFloating`, al superponerse sobre el código fuente las letras de color del fondo se mezclarían con el texto de la ventana flotante. Al fijar el fondo sólido oscuro Catppuccin Base (`#1e1e2e`), un borde azul cielo (`#89b4fa`) y una barra de selección de alto contraste (`#3584e4`), disfrutas del ambiente esmerilado del escritorio sin renunciar a una legibilidad de nivel IDE.
3. **¿Por qué escribir los separadores en cápsula de Airline con `"\ue0b4"`–`"\ue0b7"` en vez de pegar el glifo directamente?**
   Los glifos redondeados extendidos de Powerline pertenecen al área de uso privado (*Private Use Area*) de Unicode; al pegarlos literalmente en una página web suelen mostrarse como cuadros `□` y corromperse al copiar. En Vim 9, las secuencias escapadas entre comillas dobles `"\ue0b4"` son **idénticas byte a byte** a los caracteres literales y se copian siempre sin errores.
4. **¿Por qué reemplazar `indentLine` con el `leadmultispace` nativo de Vim 9 y fijar `ttimeoutlen=10`?**
   - `indentLine` se apoya en `conceal` para alterar el renderizado del buffer, lo que suele ocultar comillas en JSON o Markdown y ralentizar el desplazamiento en archivos grandes; el parámetro nativo de Vim 9 `listchars=...,leadmultispace:│\ \ \ ` se dibuja directamente desde el núcleo en C, sin plugins, sin lag y sin tocar el texto;
   - `vimplus` puede dejar el tiempo de espera de secuencias de teclas en el valor predeterminado o en `0`; usar `ttimeoutlen=10` elimina el retardo perceptible al pulsar `Esc` para salir del modo inserción y resulta mucho más fiable que `0` (evita partir secuencias de flechas en conexiones SSH o `tmux` con latencia variable).
5. **¿Por qué el gancho de archivos grandes no puede usar simplemente `syntax off`, ni limitarse a fijar `filetype=largefile` en `BufReadPre`?**
   - El típico truco de una línea que circula por internet (`autocmd BufReadPre * ... | setlocal eventignore+=FileType foldmethod=manual noswapfile | syntax off`) esconde dos trampas globales: `eventignore` es estrictamente global, por lo que `setlocal eventignore+=FileType` modifica permanentemente `&eventignore` e impide que los archivos pequeños abiertos después disparen `FileType`; además, `syntax off` apaga el resaltado sintáctico de toda la instancia de Vim.
   - Por otro lado, si simplemente quitas `eventignore` y `syntax off` dejando solo `setlocal filetype=largefile` en `BufReadPre`, el núcleo de Vim reinicia `did_filetype` dentro de `readfile()` al entrar en `BufRead`, así que `filetypedetect` vuelve a ejecutar `*.cpp -> setf cpp` y `tagbar` acaba invocando `ctags` de forma síncrona sobre un `.cpp` de varios megabytes, congelando el editor.
   - El gancho en tres fases anterior, registrado en `~/.vimrc.custom.config`, se ejecuta exactamente **después de `filetypedetect` y antes de `coc_nvim` y `TagbarAutoCmds`**: `BufReadPre` suprime `FileType,Syntax` únicamente durante la lectura del archivo; `BufReadPost / BufWinEnter` (con `BufEnter` como respaldo) restaura al instante el `&eventignore` global, aplica `noautocmd setlocal filetype=largefile` + `syntax=OFF` al archivo grande para que `coc.nvim` y `tagbar` lo omitan en `0 ms`, y marca la ventana con `w:large_file_win_dirty = 1` para ejecutar `setlocal foldmethod< wrap< list< cursorline<` al volver a un archivo normal. Así se logra **apertura instantánea de archivos grandes y cero efectos colaterales en archivos pequeños**.

---

## 4. Paso 3: activar ventanas flotantes con bordes redondeados y fondo sólido en `coc.nvim` (`~/.vim/coc-settings.json`)

En combinación con los grupos de resaltado `CocFloating` y `FloatBorder` definidos arriba, activa bordes redondeados en `~/.vim/coc-settings.json` para la documentación al pasar el cursor, el menú de sugerencias y las ventanas de diagnóstico:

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

Tras guardar, abre un archivo C++ con `compile_commands.json` y prueba los dos escenarios más habituales de ventanas flotantes:

1. **Pulsar `K` para consultar la documentación flotante de un símbolo**: la ventana flotante con fondo sólido oscuro `#1e1e2e` y borde redondeado `#89b4fa` flota sobre el código esmerilado con una separación limpia entre firma, tipos de parámetros y comentarios, sin transparencia molesta:

![Resultado real de la ventana flotante de documentación de coc.nvim con bordes redondeados y fondo oscuro sólido (#1e1e2e + borde #89b4fa)](/img/ubuntu-gnome/05-vim9-coc-hover.webp)

2. **Entrar en modo Insert y escribir `cache_.` para disparar el autocompletado de `clangd`**: la barra de estado inferior cambia al instante a la cápsula verde menta `INSERT`, el cursor adopta forma de barra vertical fina (`\e[6 q`) y se despliega un menú de candidatos nítido sobre fondo oscuro sólido:

![Resultado real del menú emergente redondeado de autocompletado de coc.nvim en modo Insert junto con cursor vertical fino](/img/ubuntu-gnome/05-vim9-coc-completion.webp)

---

## 5. Paso 4: verificación de tiempo de arranque, estado de configuración y aislamiento de archivos grandes

No te fíes solo de las sensaciones: ejecuta tres comprobaciones objetivas para validar la velocidad de arranque, el estado real de las opciones y el aislamiento de archivos grandes.

### 1. Prueba de arranque en frío

```bash
vim --startuptime /tmp/vim-startup.log +q && tail -n 15 /tmp/vim-startup.log
```

Las últimas líneas medidas en mi equipo muestran un total de **131.8 ms** (prácticamente instantáneo al escribir `vim`):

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

### 2. Verificación del tema y opciones principales

Ejecuta en la línea de comandos de Vim:

```vim
:echo g:colors_name &termguicolors &number &relativenumber
```

La salida esperada (nombre del esquema, color verdadero de 24 bits activo, numeración absoluta activa y numeración relativa desactivada) es:

```text
catppuccin_mocha 1 1 0
```

### 3. Validación en ambos equipos del aislamiento por buffer para archivos >2 MB

En los dos equipos reales (**Ubuntu 22.04** y **Ubuntu 24.04**) generamos un `.cpp` gigante de más de 3 MB junto a un `.cpp` pequeño habitual, probando tanto `:edit large.cpp -> :edit small.cpp` como la apertura directa desde CLI `vim large.cpp -> :edit small.cpp`. Los resultados fueron completamente coherentes:

| Entorno de prueba | Muestra | Estado al abrir archivo grande | Estado al volver al `.cpp` pequeño en la misma ventana |
| :--- | :--- | :--- | :--- |
| **Ubuntu 22.04** + Vim 9.2 + `coc.nvim` + `tagbar` | `.cpp` de `3.2 MB` (38 000 líneas) → `.cpp` de `88 B` | **`0.0337 s` (apertura en 33.7 ms)**<br>`b:large_file=1`, `b:coc_enabled=0`, `ft=largefile`, `syn=OFF`, `synID=` (vacío), `ul=-1`, `foldmethod=manual`, `list=0`, `cursorline=0` | `b:large_file=0`, `ft=cpp`, `syn=cpp`; grupos sintácticos restaurados al completo (`#include → cInclude`, `int → cType`, cadenas `→ cppString`); `list=1` y `cursorline=1` recuperados automáticamente; `&g:eventignore` vacío y `g:syntax_on=1` |
| **Ubuntu 24.04** + Vim 9.1 + `YouCompleteMe` | `.cpp` de `3.3 MB` (100 000 líneas) → `.cpp` pequeño | `ft=largefile`, `syn=OFF`, omite el análisis pesado y abre al instante | `ft=cpp`, `syn=cpp`, resaltado `cInclude`/`cType` y `list=1` restaurados íntegramente sin residuos globales |

---

## 6. Ajustes opcionales y copia de seguridad / reversión en un paso

### 1. Tres interruptores frecuentes bajo demanda

| Necesidad | Cambio en `~/.vimrc.custom.config` |
| :--- | :--- |
| **Prefieres fondo oscuro sólido sin transparencia esmerilada** | Comenta el bloque completo `augroup ModernVimBeautify` (4 líneas) para conservar el fondo sólido nativo `#1e1e2e` de `catppuccin_mocha` |
| **Sueles saltar con números relativos (`6j` / `8k`)** | Descomenta `" set relativenumber` para combinarlo con `set number` en modo híbrido (número absoluto en la línea actual y distancia relativa arriba y abajo) |
| **No quieres ver puntos en espacios sobrantes al final de línea** | Elimina `trail:·,` de `listchars` dejándolo como `set listchars=tab:▸\ ,leadmultispace:│\ \ \ ` |

### 2. Copia de seguridad y reversión sin pérdidas en un solo comando

Antes de tocar nada, toma una instantánea de los 3 archivos de usuario implicados; si alguna vez quieres volver exactamente al estado previo, restaura todo con una sola instrucción:

```bash
# Copia de seguridad en un comando
mkdir -p ~/.local/share/vim-beautify-backup && \
cp -a ~/.vimrc.custom.plugins ~/.vimrc.custom.config ~/.vim/coc-settings.json ~/.local/share/vim-beautify-backup/

# Reversión en un comando (si también quieres limpiar el directorio del plugin, añade rm -rf ~/.vim/plugged/catppuccin)
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.plugins ~/.vimrc.custom.plugins && \
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.config ~/.vimrc.custom.config && \
cp -a ~/.local/share/vim-beautify-backup/coc-settings.json ~/.vim/coc-settings.json
```

Con esto, el clásico Vim 9 + `vimplus` queda completamente alineado en estética y rendimiento con tu escritorio Ubuntu de cristal esmerilado oscuro. Si además quieres llevar al mismo lenguaje `Catppuccin Mocha` el **ajuste fino de VS Code / Cursor, una barra de estado en cápsula nativa de `tmux` sin plugins (con paso transparente de color verdadero y subrayado ondulado LSP para Vim), la cadena de productividad `git-delta` / `fzf` / `fd` / `zoxide` y Typora / Guake / gedit**, continúa con la entrega final 👉 [Personalización integral y alineación de productividad en herramientas de desarrollo de Ubuntu: guía completa para VS Code / Cursor / tmux / Git Delta / fzf / Typora](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/).

---

## Navegación de la serie

| # | Artículo | Contenido clave |
| :---: | :--- | :--- |
| `#0` | [Configuración de Estación Ubuntu · Índice](/es/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Arquitectura integral, línea base en doble equipo y guía de lectura |
| `#1` | [Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/) | Base inicial: extensiones GNOME, hábitos de ventanas y elección entre X11 y Wayland |
| `#2` | [Ubuntu GNOME: cristal esmerilado oscuro y unificación de transparencia en gestores de archivos duales (22.04 / 24.04)](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + fondo dinámico, ajuste de Blur my Shell y solución en Nautilus/Nemo |
| `#3` | [Sistema de fuentes, vinculación estricta en `fontconfig`, `fcitx5` y solución de atajos](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, vinculación estricta y solución del método de entrada |
| `#4` | [CLI de terminal, unificación de Qt5, VS Code/Cursor y Chrome](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, paleta qt5ct unificada, editores y script seguro para Chrome |
| `#5` | [Ciclo visual completo de GRUB, Plymouth y GDM hasta la pantalla de bloqueo](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | JPEG baseline en GRUB, Plymouth bgrt, GDM no destructivo y matriz global de reversión |
| `#6` | [Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/) | Transformación no invasiva de vimplus: coc.nvim + clangd, atajos LSP y vista previa dual de Markdown |
| **`#7`** | **[Sin migrar a Neovim: transforma Vim 9 + vimplus en un editor moderno con cristal esmerilado oscuro sin cambios invasivos](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)** (artículo actual) | **Fondo transparente Catppuccin Mocha, ventanas flotantes sólidas con bordes redondeados, barra en cápsula, guías nativas de Vim 9 y optimización por buffer para archivos grandes** |
| `#8` | [Personalización integral y alineación de productividad en herramientas de desarrollo de Ubuntu: guía completa para VS Code / Cursor / tmux / Git Delta / fzf / Typora](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Ajuste fino de VS Code/Cursor, barra en cápsula nativa de tmux sin plugins, cadena delta/fzf/fd/zoxide y cierre visual de Typora/Guake/gedit |
