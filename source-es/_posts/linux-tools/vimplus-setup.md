---
title: "Guía de instalación y configuración de vimplus en Ubuntu"
date: 2026-04-01 15:30:00
updated: 2026-12-16 18:10:00
tags:
  - Entorno Linux
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 6
description: "Instala y configura vimplus en Ubuntu con Vim 9: sustituye YCM por coc.nvim + clangd, autocompletado LSP y vista previa de Markdown con glow."
cover: /img/covers/linux-tools.webp
---

> hippo: ¿Quieres programar en C/C++ y escribir Markdown cómodamente con Vim en la terminal de Ubuntu sin reinventar una configuración de plugins desde cero? Tomo `vimplus` como base, reemplazo el motor de autocompletado por `coc.nvim + clangd` (sin compilación local y con respuesta mucho más rápida), encapsulo todos los cambios en los archivos personalizados del usuario y dejo lista una vista previa dual de Markdown en navegador y terminal. Aquí documento el flujo completo y directamente reproducible.

---

## 1. Enfoque de la solución y principio no invasivo

[vimplus](https://github.com/chxuan/vimplus) es un framework clásico de configuración rápida de Vim para C/C++, que viene de serie con `NERDTree` (árbol de archivos), `LeaderF` (búsqueda difusa), `Tagbar` (esquema de símbolos), `vim-airline` (barra de estado) y un cómodo conjunto de atajos con coma (`,`) como tecla líder.

Sin embargo, seguir la documentación original directamente en versiones modernas de Ubuntu (22.04 / 24.04) presenta dos problemas difíciles de evitar:
1. El motor de autocompletado predeterminado es **YouCompleteMe (YCM)**, que exige descargar dependencias pesadas de C++ y compilarlas localmente: tarda mucho y suele fallar por incompatibilidades de versiones de Python o Clang;
2. No incluye vista previa en tiempo real de Markdown y carece de la experiencia moderna de LSP (Language Server Protocol, protocolo de servidor de lenguaje), como documentación flotante, renombrado de símbolos y Quickfix en un paso.

Por eso, en esta guía aplicamos el enfoque de ingeniería **«framework como base + sobrescritura no invasiva en la capa de usuario»**:
- Mantener `~/.vimplus/.vimrc` como esqueleto base **sin modificarlo directamente**;
- Gestionar altas y bajas de plugins en `~/.vimrc.custom.plugins`, atajos y comportamiento en `~/.vimrc.custom.config`, y opciones LSP en `~/.vim/coc-settings.json`;
- Reemplazar YCM por **`coc.nvim` + `clangd`** e integrar **`markdown-preview.nvim` + `glow`**, evitando los problemas de compilación y dejando el terreno listo para añadir después mejoras visuales y de rendimiento.

<!-- more -->

---

## 2. Instalar dependencias del sistema y del entorno de ejecución

Primero instala de una vez la cadena de herramientas de compilación, el indexador de símbolos, Node.js (entorno de ejecución de `coc.nvim`), `clangd` y el renderizador de Markdown en terminal `glow`:

```bash
# 1. Dependencias base del sistema
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim clangd terminator

# 2. Node.js 22 LTS (entorno de ejecución para coc.nvim y markdown-preview.nvim)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 3. yarn (necesario para compilar markdown-preview.nvim)
sudo npm install -g yarn

# 4. glow v3.1.0 (binario estático oficial en ~/.local/bin para evitar las restricciones del sandbox de Snap)
mkdir -p ~/.local/bin /tmp/glow-dl
curl -fsSL https://github.com/charmbracelet/glow/releases/download/v3.1.0/glow_3.1.0_Linux_x86_64.tar.gz \
  | tar -xz -C /tmp/glow-dl
install -m 755 "$(find /tmp/glow-dl -type f -name glow | head -n 1)" ~/.local/bin/glow
rm -rf /tmp/glow-dl
```

> **¿Por qué no usar `sudo snap install glow`?** La versión Snap de `glow` está limitada por su sandbox: no puede leer directorios ocultos que comienzan con punto (como `~/.config/` o `.agents/`) ni archivos temporales en `/tmp`, y a menudo ni siquiera se puede instalar en servidores sin entorno gráfico (headless) o contenedores. Instalar el binario estático oficial en `~/.local/bin/glow` (asegurándote de que `~/.local/bin` esté al principio de `PATH`) es la opción más limpia y fiable.

Resumen rápido del propósito de cada componente principal:

| Componente | Función |
| :--- | :--- |
| `vim` | Se recomienda Vim 9.x incluido o actualizado en Ubuntu 22.04/24.04 (compruébalo con `vim --version \| head -n 1`) |
| `universal-ctags` / `ack-grep` | Impulsan el esquema de símbolos de `Tagbar` y la búsqueda global de `LeaderF` respectivamente |
| `nodejs` + `yarn` | Ejecutan el proceso LSP asíncrono de `coc.nvim` y compilan `markdown-preview.nvim` |
| `clangd` | Servidor de lenguaje C/C++ para autocompletado, salto a definición, búsqueda de referencias y diagnósticos en tiempo real |
| `glow` | Renderizador ligero de Markdown para terminal (binario estático v3.1.0), compatible con ventana independiente o panel dividido en la terminal integrada de Vim |

Una vez instalado, verifica las versiones:

```bash
vim --version | head -n 1
node --version    # Se espera v22.x
yarn --version
clangd --version
glow --version
```

---

## 3. Instalar vimplus y la capa de plugins personalizados

### 3.1 Clonar e inicializar vimplus

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

El script crea automáticamente el enlace simbólico `~/.vimrc -> ~/.vimplus/.vimrc` y genera dos puntos de entrada personalizados en el directorio personal:
- `~/.vimrc.custom.plugins`: dedicado a instalar plugins adicionales o desactivar los incluidos;
- `~/.vimrc.custom.config`: dedicado a sobrescribir opciones base, atajos de teclado y configuración de temas.

### 3.2 Declarar coc.nvim y la vista previa de Markdown en `~/.vimrc.custom.plugins`

Abre `~/.vimrc.custom.plugins`, desactiva el YCM original y añade `coc.nvim` junto con `markdown-preview.nvim`:

```vim
" ~/.vimrc.custom.plugins
" Desactivar YouCompleteMe (pesado y difícil de compilar) y delegar en coc.nvim + clangd
UnPlug 'ycm-core/YouCompleteMe'

" Cliente LSP moderno, vista previa en navegador y ocultación de sintaxis Markdown en línea (carga diferida por tipo de archivo)
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
Plug 'preservim/vim-markdown', { 'for': 'markdown' }
```

### 3.3 Instalar todos los plugins en lote

```bash
vim -c "PlugInstall" -c "q" -c "q"
```

> **Consejo**: Si `markdown-preview.nvim` devuelve un error de `yarn install` durante `:PlugInstall`, no hace falta reinstalar todo el conjunto de plugins; basta con entrar manualmente en su directorio y completar el paso:
> ```bash
> cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
> ```

---

## 4. Configurar la interacción de coc.nvim y la vista previa dual de Markdown

### 4.1 Completar los atajos de LSP y vista previa en `~/.vimrc.custom.config`

Mucha gente instala `coc.nvim` y siente que «pulsar `Enter` no confirma el autocompletado» o que «`gd` falla de forma intermitente». En realidad, el motivo es la falta de un conjunto cómodo de mapeos interactivos y que `vimplus` sobrescribe `gd`/`gr` con sus atajos predeterminados. Añadir el siguiente bloque a `~/.vimrc.custom.config` lo deja resuelto de una vez:

```vim
" ~/.vimrc.custom.config

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 1. Mejoras de autocompletado, navegación y diagnósticos de coc.nvim
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" Mantener siempre la columna izquierda de signos para evitar desplazamientos horizontales al aparecer iconos de diagnóstico
set signcolumn=yes
" Reducir el tiempo de disparo de CursorHold de 4000ms a 300ms para diagnósticos y resaltados más ágiles
set updatetime=300

" Tab / Shift-Tab navegan por los candidatos de autocompletado; Enter confirma la selección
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

" K muestra la documentación flotante del símbolo bajo el cursor (vuelve automáticamente a la ayuda nativa de Vim sin LSP)
nnoremap <silent> K :call <SID>show_documentation()<CR>
function! s:show_documentation()
  if CocAction('hasProvider', 'hover')
    call CocActionAsync('doHover')
  else
    call feedkeys('K', 'in')
  endif
endfunction

" Renombrado de símbolos (,rn) y sugerencias de corrección rápida (,qf)
nmap <leader>rn <Plug>(coc-rename)
nmap <leader>qf <Plug>(coc-fix-current)

" Vincular gd/gy/gi/gr en la fase VimEnter para evitar que los atajos predeterminados de vimplus los sobrescriban
autocmd VimEnter * nmap <silent> gd <Plug>(coc-definition)
autocmd VimEnter * nmap <silent> gy <Plug>(coc-type-definition)
autocmd VimEnter * nmap <silent> gi <Plug>(coc-implementation)
autocmd VimEnter * nmap <silent> gr <Plug>(coc-references)

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 2. Vista previa de Markdown (navegador en tiempo real + panel/ventana con glow + ocultación de sintaxis en línea)
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" <F7> inicia la vista previa en tiempo real en el navegador; <F8> la detiene
nmap <silent> <F7> <Plug>MarkdownPreview
nmap <silent> <F8> <Plug>MarkdownPreviewStop

" vim-markdown: desactivar plegado predeterminado, ocultar símbolos de sintaxis y desplegar la línea bajo el cursor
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
    echohl WarningMsg | echom '[Markdown] Instala ~/.local/bin/glow y guarda el archivo actual primero' | echohl None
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
    echohl WarningMsg | echom '[Markdown] Sin escritorio con Terminator o archivo sin guardar; usa ,mv para vista dividida' | echohl None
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
    echo '[Markdown] Modo código fuente (conceallevel=0)'
  else
    setlocal conceallevel=2 concealcursor=
    echo '[Markdown] Modo sintaxis oculta (conceallevel=2, la línea del cursor se despliega automáticamente)'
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

Las dos funciones anteriores evitan de forma explícita los dos problemas más frecuentes de los mapeos en una sola línea:
- **Por qué `,mv` usa `term_start` en lugar de `:terminal glow %:p`**: sin `-p` ni `PAGER=less -R`, `glow` cierra el panel nada más terminar de imprimir o dispara el error `E21` en un buffer de solo lectura; encapsulado en `ToggleGlowPreview()`, divide en vertical en pantallas anchas y en horizontal en pantallas estrechas, y volver a pulsar `,mv` cierra el panel al instante.
- **Por qué `,mp` invoca `terminator -x` con un arreglo de argumentos**: escribir `terminator -x 'cd %:h && glow %:t'` hace que `terminator` interprete toda la cadena como un único ejecutable y falle; pasar `job_start(['terminator', '-x', l:glow, '-s', 'dark', '-p', l:file], ...)` evita errores de análisis de argumentos.

Si sueles redactar en Vim documentos con capturas de pantalla locales, también puedes tomar directamente dos conjuntos de mapeos extendidos listos para usar en el archivo `.vimrc.custom.config` de [hippo0913/dotfiles](https://github.com/hippo0913/dotfiles): `gx` / `,mo` abren al instante imágenes en línea, rutas locales `file://` o enlaces web bajo el cursor; `,mb` reescribe automáticamente las rutas relativas de imágenes y lanza Typora como prioridad para una vista completa con gráficos (con respaldo automático a `,mv` en entornos sin escritorio).

### 4.2 Inicializar `~/.vim/coc-settings.json` y `coc-clangd`

Crea la configuración base de `coc.nvim` (sin preseleccionar automáticamente la primera sugerencia ni forzar el formateo al guardar, para evitar cambios de formato no deseados en bases de código compartidas):

```bash
mkdir -p ~/.vim
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

A continuación, instala de forma síncrona la extensión de servidor de lenguaje C/C++ `coc-clangd`:

```bash
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

> **Clave para un autocompletado preciso en proyectos C/C++**: `clangd` necesita un archivo `compile_commands.json` en la raíz del proyecto para resolver con exactitud los directorios de cabeceras y las macros.
> - **Proyectos CMake**: compila con `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` y crea un enlace simbólico de `build/compile_commands.json` en la raíz del proyecto;
> - **Proyectos Makefile**: instala `bear` con `sudo apt install bear` y ejecuta `bear -- make` una vez para generarlo automáticamente.

---

## 5. Configurar la fuente Nerd Font

Tanto `NERDTree` como `vim-airline` dependen de los glifos de iconos de una Nerd Font.

- **Recomendada (alineada con las fuentes de escritorio de esta serie)**: utiliza directamente **`Sarasa Term SC Nerd`** configurada en el artículo n.º 3, con alineación estricta 2:1 entre glifos latinos y CJK y cobertura nativa de todos los iconos de Powerline, cápsulas y tipos de archivo;
- **Alternativa ligera solo para código en inglés**: si aún no has instalado Sarasa, puedes recurrir temporalmente a la fuente incluida en `vimplus`:

```bash
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

Selecciona la Nerd Font elegida en las preferencias de Terminator o GNOME Terminal y **cierra completamente y vuelve a abrir la terminal** para que los iconos se rendericen correctamente (la terminal solo carga las fuentes al arrancar; cambiar el ajuste en caliente no actualiza las ventanas ya abiertas).

---

## 6. Lista de verificación funcional y soporte multilenguaje

Abre un archivo C/C++ con `compile_commands.json` y un documento `.md`, y comprueba cada punto uno por uno:

| Funcionalidad | Atajo / Comando | Resultado esperado |
| :--- | :--- | :--- |
| Árbol de archivos | `,n` | Abre o cierra el explorador `NERDTree` a la izquierda sin iconos corruptos en recuadros |
| Búsqueda difusa de archivos | `,f` | Muestra la ventana flotante de búsqueda difusa de `LeaderF` |
| Autocompletado de código | Escribir `.` / `->` o caracteres | `coc.nvim` despliega candidatos de `clangd`, navegación con `Tab` y confirmación con `Enter` |
| Documentación flotante | `K` | Muestra la firma y comentarios de la función o tipo bajo el cursor |
| Salto a definición y referencias | `gd` / `gr` | Salta con precisión a la definición o lista todas las referencias |
| Renombrado y corrección rápida | `,rn` / `,qf` | Renombra símbolos de forma segura entre archivos / abre sugerencias de corrección de diagnósticos |
| Esquema de símbolos | `,t` | Abre o cierra el panel derecho de `Tagbar` con funciones y estructuras |
| Vista previa de Markdown en navegador | `<F7>` / `<F8>` | Inicia o detiene la vista previa sincronizada en tiempo real en el navegador |
| Vista previa de Markdown en terminal | `,mv` / `,mp` | `,mv` abre o cierra el panel integrado con `glow -p` en Vim; `,mp` abre una ventana independiente de Terminator |
| Alternar ocultación de sintaxis en línea | `,mc` | Alterna entre `conceallevel=2` (oculta símbolos de sintaxis y despliega la línea del cursor) y el modo código fuente |
| Apertura de capturas y vista gráfica (opcional) | `gx` / `,mo` / `,mb` | Con los mapeos extendidos de dotfiles, abre imágenes/enlaces en línea o lanza Typora para vista completa con gráficos |
| Comprobación de estado LSP | `:CocInfo` | Muestra el servicio `clangd` en estado `running` |

Cuando necesites añadir soporte para Python, JSON, Shell o tecnologías frontend, instala directamente la extensión correspondiente:

| Extensión | Lenguaje compatible | Comando de instalación |
| :--- | :--- | :--- |
| `coc-pyright` | Python | `:CocInstall coc-pyright` |
| `coc-json` | JSON / JSONC | `:CocInstall coc-json` |
| `coc-sh` | Bash / Zsh | `:CocInstall coc-sh` |
| `coc-html` / `coc-css` | HTML / CSS | `:CocInstall coc-html coc-css` |

---

## 7. Copia de seguridad y migración entre equipos

Toda la personalización se reduce a 3 archivos de usuario más el directorio `~/.vimplus`, por lo que respaldar y restaurar el entorno resulta muy ligero:

```bash
# Copia de seguridad
tar czf ~/vimplus-backup.tar.gz -C ~ .vimplus .vimrc.custom.plugins .vimrc.custom.config .vim/coc-settings.json

# Restauración en equipo nuevo (instalar primero dependencias del sistema, Node.js y clangd)
tar xzf ~/vimplus-backup.tar.gz -C ~
ln -sf ~/.vimplus/.vimrc ~/.vimrc
mkdir -p ~/.vim
ln -sf ~/.vimplus/colors ~/.vim/colors
ln -sf ~/.vimplus/ftplugin ~/.vim/ftplugin
ln -sf ~/.vimplus/autoload ~/.vim/autoload
vim -c "PlugInstall" -c "q" -c "q"
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

Con esto ya tienes operativo un IDE de terminal con Vim 9 sin compilación pesada, con LSP completo y vista previa dual de Markdown.

> **Siguiente paso (estética moderna y ajuste de rendimiento)**: Aunque este `vimplus` ya es muy productivo, tanto en apariencia como en rendimiento sigue teniendo un «aire de terminal de la generación anterior»: paleta de fondo sólido desconectada del escritorio con cristal esmerilado oscuro, ventanas flotantes de autocompletado sin bordes redondeados y bloqueos frecuentes con archivos grandes. En la siguiente entrega mantenemos el **principio no invasivo de 3 archivos** para llevar este clásico Vim 9 + `vimplus` a un editor moderno con **cristal esmerilado oscuro Catppuccin Mocha + barra de estado en cápsula + líneas de indentación nativas de Vim 9 + arranque en frío de 130 ms + protección por buffer para archivos >2 MB** 👉 [Sin migrar a Neovim: transforma Vim 9 + vimplus en un editor moderno con cristal esmerilado oscuro sin cambios invasivos](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/).

---

## Navegación de la serie

| # | Artículo | Contenido clave |
| :---: | :--- | :--- |
| `#0` | [Configuración de Estación Ubuntu · Índice](/es/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Arquitectura integral, línea base en doble equipo y guía de lectura |
| `#1` | [Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/) | Primeros pasos: instalación de extensiones GNOME, hábitos de ventanas y elección entre X11 y Wayland |
| `#2` | [Ubuntu GNOME: cristal esmerilado oscuro y unificación de transparencia en gestores de archivos duales (22.04 / 24.04)](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + fondo dinámico, ajuste de Blur my Shell y solución de transparencia en Nautilus/Nemo |
| `#3` | [Sistema de fuentes, vinculación estricta en `fontconfig`, `fcitx5` y solución de atajos](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, vinculación fuerte y problemas reales del método de entrada |
| `#4` | [CLI de terminal, unificación de Qt5, VS Code/Cursor y Chrome](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, paleta qt5ct, editores y script sin pérdida para Chrome |
| `#5` | [Ciclo visual completo de GRUB, Plymouth y GDM hasta la pantalla de bloqueo](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | JPEG baseline en GRUB, bgrt en Plymouth, GDM no destructivo y matriz global de reversión |
| **`#6`** | **[Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/)** (artículo actual) | **Transformación no invasiva de vimplus: coc.nvim + clangd, atajos LSP completos y vista previa dual de Markdown** |
| `#7` | [Sin migrar a Neovim: transforma Vim 9 + vimplus en un editor moderno con cristal esmerilado oscuro sin cambios invasivos](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fondo transparente Catppuccin Mocha, ventanas flotantes sólidas con bordes redondeados, barra en cápsula, líneas de indentación nativas de Vim 9 y protección por buffer en archivos grandes |
| `#8` | [Personalización integral y alineación de productividad en herramientas de desarrollo de Ubuntu: guía completa para VS Code / Cursor / tmux / Git Delta / fzf / Typora](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Ajuste fino de VS Code/Cursor, barra de estado en cápsula nativa de tmux sin plugins, cadena de productividad delta/fzf/fd/zoxide y cierre visual en Typora/Guake/gedit |
