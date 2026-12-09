---
title: "Vim 9 + vimplus: solución de fallos en tmux, CoC y blur"
date: 2026-12-09 15:45:00
updated: 2026-12-09 15:45:00
tags:
  - Entorno Linux
  - Flujo de Trabajo e Introducción
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 9
description: "Guía de fallos Vim 9 + vimplus en Ubuntu 22.04/24.04: color verdadero en tmux, transparencia, ventanas coc.nvim, archivos grandes y arranque lento."
cover: /img/ubuntu-gnome/07-vim9-troubleshooting-cover.webp
---

Ejecutar el clásico **Vim 9 + `vimplus` + `coc.nvim`** en Ubuntu ofrece una base muy sólida. Sin embargo, en cuanto combinas `tmux` anidado, color verdadero de 24-bit, cristal esmerilado en terminal y protección para archivos grandes (`>2 MB`), los siete u ocho fallos que siguen aparecen una y otra vez.

Este artículo no cubre la instalación desde cero (consulta [Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/) para instalar y [Vim 9 con cristal esmerilado oscuro](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) para la personalización completa). Aquí tienes una hoja de referencia directa organizada por **síntoma → causa raíz → corrección mínima**. Todos los comandos han sido validados en paralelo en **Ubuntu 22.04 (Vim 9.2 Huge + `coc.nvim` + `tmux 3.2a`)** y **Ubuntu 24.04 (Vim 9.1 + `tmux 3.4`)**, y los scripts modulares complementarios están publicados en [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit) (`--only vim9-frosted`).

| Síntoma frecuente | Causa raíz habitual | Ir a la sección |
| :--- | :--- | :-: |
| Colores apagados o degradados a 256 colores dentro de `tmux` | Faltan `t_8f`/`t_8b` o `tmux` no reenvía `RGB` | [2. Color verdadero y tmux](#2-Color-verdadero-degradado-y-subrayado-ondulado-roto-en-tmux) |
| `guibg=NONE` sigue mostrando fondo opaco o se pierde al recargar | `highlight` colocado después de `:colorscheme` sin gancho `ColorScheme` | [3. Transparencia y flotantes](#3-Transparencia-esmerilada-rota-y-ventanas-flotantes-ilegibles) |
| Error `E185: Cannot find color scheme` al arrancar en una máquina nueva | Aún no se ha ejecutado `:PlugInstall` y falta un respaldo `try/catch` | [3. Transparencia y flotantes](#3-Transparencia-esmerilada-rota-y-ventanas-flotantes-ilegibles) |
| Cápsulas de barra como `□`, cursor bloque en Insert o comillas ocultas en JSON | Falta una fuente Nerd Font, `t_SI`/`t_EI` sin definir o `conceal` de `indentLine` | [4. Airline e indentación](#4-Glifos-rotos-en-Airline-forma-del-cursor-y-guias-de-indentacion-lentas) |
| `coc.nvim` no completa, cabeceras en rojo o ventanas sin bordes redondeados | Falta `compile_commands.json`, Node antiguo o falta `floatConfig` | [5. Diagnóstico de coc.nvim](#5-Errores-frecuentes-de-coc-nvim-clangd-y-ventanas-sin-bordes-redondeados) |
| Arranque >500 ms o archivos pequeños pierden resaltado tras abrir uno grande | RegEx de ruta completa en `NERDTree`; hook de una línea filtra `eventignore`/`syntax off` | [6. Arranque y archivos grandes](#6-Arranque-en-frio-lento-y-hooks-de-archivos-grandes-que-contaminan-el-estado-global) |

<!-- more -->

---

## 1. Descarta fallos de entorno: comprueba las opciones compiladas de Vim 9

Antes de editar tu configuración, confirma que el binario `vim` actual no es la versión reducida de Ubuntu (`vim-tiny`) ni una rama 8.x antigua, y que incluye los 5 grupos esenciales de opciones de compilación que exigen los temas modernos y LSP:

```bash
vim --version | head -n 4
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u
```

Salida base esperada en nuestro equipo local con Ubuntu 22.04 (Vim 9.2 Huge):

```text
VIM - Vi IMproved 9.2 (2026 Feb 14)
+clipboard
+popupwin
+python3/dyn
+termguicolors
+timers
+xterm_clipboard
```

Compara qué fallo provoca la ausencia de cada bandera:

| Bandera de compilación | Problema cuando falta | Cómo resolverlo |
| :--- | :--- | :--- |
| `+termguicolors` | Sin color verdadero de 24-bit; Catppuccin Mocha pierde fidelidad cromática | En Ubuntu 24.04 basta con `apt install vim-gtk3` (Vim 9.1); 22.04 trae 8.2 por defecto, así que compila desde fuente o usa un PPA de Vim 9 |
| `+popupwin` | No se muestran la documentación flotante ni el menú redondeado de `coc.nvim` | Instala `vim-gtk3` o compila con `--with-features=huge` |
| `+timers` | El bucle de eventos asíncrono de `coc.nvim` rechaza arrancar | Igual que arriba: requiere compilación Huge o Normal+ |
| `+clipboard` / `+xterm_clipboard` | `"+y` / `"+p` no se comunican con el portapapeles del sistema ni con la selección X11 | Instala `vim-gtk3` (añade soporte para el portapapeles de X11) |
| `+python3/dyn` o `+python3` | Plugins de `vimplus` basados en Python 3 como `LeaderF` fallan al cargar | Compila con `--enable-python3interp=dynamic` (los paquetes de distribución suelen compilarlo estáticamente como `+python3`) |

---

## 2. Color verdadero degradado y subrayado ondulado roto en `tmux`

### 1. Síntoma: colores correctos en terminal directa, pero apagados o lavados en `tmux`

Cuando Vim detecta `$TMUX` o un `&term` que empieza por `screen` o `tmux`, no emite secuencias de escape RGB de 24-bit por defecto. Aunque configures `set termguicolors`, el renderizado puede retroceder silenciosamente a 256 colores.

### 2. Corrección mínima (alinear Vim y `tmux`)

Declara primero las secuencias RGB explícitas al inicio de `~/.vimrc.custom.config` y activa después `termguicolors`:

```vim
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif
```

A continuación revisa `~/.tmux.conf` (compatible con tmux 3.2a / 3.4) para reenviar al terminal anfitrión tanto el color verdadero como el subrayado ondulado (undercurl) de los diagnósticos LSP:

```tmux
set -g default-terminal "tmux-256color"
set -as terminal-features ",xterm-256color:RGB"
set -ga terminal-overrides ",*256col*:Tc"
set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'
set -sg escape-time 10
```

> **Nota**: `terminal-features` y `terminal-overrides` son opciones de negociación de capacidades del cliente tmux; ejecutar solo `tmux source-file ~/.tmux.conf` no actualiza los clientes ya conectados ni los paneles existentes. Haz detach y vuelve a conectar (o reinicia el servidor de tmux), abre un panel nuevo y ejecuta la verificación siguiente.

### 3. Salida de verificación esperada

```bash
# Confirma que tmux cargó las capacidades RGB/Tc/Smulx/Setulc
tmux info | grep -E 'RGB|Tc|Smulx|Setulc'

# Verifica el color verdadero de 24-bit y el subrayado ondulado rojo
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

Deberías ver `Curly Undercurl OK` subrayado con una línea ondulada roja nítida. Luego ejecuta `:echo &term &termguicolors` dentro de Vim; dentro de tmux la salida esperada es `tmux-256color 1` (en terminal directa, `xterm-256color 1`).

---

## 3. Transparencia esmerilada rota y ventanas flotantes ilegibles

### 1. Síntoma A: `highlight Normal guibg=NONE` desaparece al recargar la configuración

Es el tropiezo más común entre usuarios de `vimplus`. Cada ejecución de `:colorscheme` limpia y reinicia todos los grupos de resaltado; ejecuta `:verbose hi Normal` y `:verbose hi Pmenu` en Vim para ver al instante qué script y qué línea sobrescribieron por última vez el color de fondo.

Lo correcto es agrupar la **transparencia del área principal** y el **fondo oscuro sólido de las ventanas flotantes** dentro de la misma función, registrar primero `autocmd ColorScheme *` y cargar después el tema con respaldo (así tampoco se interrumpe el arranque con `E185` en una máquina donde aún no se ha instalado `catppuccin`):

```vim
function! s:ApplyTransparentCatppuccin() abort
    for l:grp in ['Normal', 'NonText', 'LineNr', 'SignColumn', 'EndOfBuffer']
        execute 'highlight ' . l:grp . ' ctermbg=NONE guibg=NONE'
    endfor
    " Mantener fondo oscuro sólido y borde azul cielo en menús y flotantes LSP para evitar texto mezclado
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

Si la propia terminal sigue mostrando un fondo opaco, revisa la capa de escritorio del sistema: activa la transparencia de fondo en Terminator y añade la aplicación a la lista blanca de *Blur my Shell* en GNOME (ver [Ubuntu GNOME: cristal esmerilado oscuro y gestores de archivos duales](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)). Ten en cuenta que `guibg=NONE` hereda directamente el fondo de la terminal: si trabajas en una terminal clara o en un cliente SSH sin fondo oscuro, el texto claro de Catppuccin Mocha perderá contraste; en ese caso comenta `augroup ModernVimBeautify` para volver al fondo sólido nativo `#1e1e2e`.

### 2. Síntoma B: el código de fondo traspasa el menú de completado y las ventanas flotantes

Si alguien incluye también `Pmenu` y `CocFloating` dentro del bucle `guibg=NONE`, el menú emergente superpondrá sus opciones sobre el código subyacente haciéndolo ilegible. Con la función `s:ApplyTransparentCatppuccin()` anterior las ventanas flotantes quedan fijadas en fondo sólido `#1e1e2e`, y puedes confirmar el origen efectivo con `:verbose hi CocFloating`.

---

## 4. Glifos rotos en Airline, forma del cursor y guías de indentación lentas

### 1. Las cápsulas de la barra de estado se renderizan como cuadros `□`

Casi siempre se debe a uno de dos motivos: la terminal no usa una fuente Nerd Font v3 (o no se cerraron todas sus ventanas tras cambiarla), o copiaste caracteres literales del área de uso privado desde la web y la codificación se corrompió.

Solución en dos pasos:
1. Configura la fuente monoespaciada de la terminal como `Sarasa Term SC Nerd` (o cualquier Nerd Font v3) y **cierra todas las ventanas de la terminal antes de volver a abrirla**;
2. Declara los separadores de cápsula en `~/.vimrc.custom.config` mediante secuencias de escape ASCII puras para evitar cualquier problema de codificación:

```vim
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
```

### 2. Retardo notable al pulsar `Esc` o cursor fijo en bloque durante el modo Insert

- **Salida lenta del modo Insert**: añade `set ttimeoutlen=10` en `~/.vimrc.custom.config` (no uses `0`, porque en conexiones SSH o `tmux` con latencia irregular las secuencias de teclas de flecha pueden fragmentarse en `Esc` más letras);
- **El cursor no cambia de forma según el modo**: añade las secuencias DECSCUSR para mostrar bloque en Normal, barra vertical fina en Insert y subrayado en Replace:

```vim
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"
```

### 3. `indentLine` oculta comillas en JSON / Markdown y provoca tirones al desplazarse

El plugin clásico `indentLine` se apoya en `conceal`, lo que suele esconder comillas dobles en JSON o comillas invertidas en Markdown y penaliza el redibujado en archivos extensos. Si instalaste manualmente `Yggdroot/indentLine`, elimínalo, ejecuta `:PlugClean` y pasa a usar `leadmultispace` nativo de Vim 9 (usando `let &listchars` para evitar que el editor recorte el espacio escapado al final de línea y lance `E474`):

```vim
set list
let &listchars = 'tab:▸ ,trail:·,leadmultispace:│   '
```

> **Límite de uso**: el patrón `│   ` (barra vertical más 3 espacios) corresponde por defecto a una indentación de 4 espacios (C/C++, Python y Go). Para YAML, JSON o TypeScript con 2 espacios, añade una regla por tipo de archivo: `autocmd FileType yaml,json,typescript let &l:listchars = 'tab:▸ ,trail:·,leadmultispace:│ '`.

---

## 5. Errores frecuentes de `coc.nvim` + `clangd` y ventanas sin bordes redondeados

Cuando el autocompletado no aparece, saltar a definición falla o los diagnósticos llenan el archivo de rojo, depura por capas siguiendo el orden **entorno de ejecución → base de datos de compilación → conflicto de plugins → configuración de ventanas flotantes**:

1. **Revisa el entorno con `:CocInfo` y `:CocOpenLog`**: `coc.nvim` exige Node.js `>= 16.18` (recomendado Node.js 22 LTS); comprueba además que `clangd` figure como `running`. Si `node -v` funciona en tu terminal pero Vim no lo encuentra (habitual con `nvm`), define explícitamente `let g:coc_node_path = '/path/to/node'` en `~/.vimrc.custom.config`. Si falta el servidor de lenguaje, verifica `which clangd` y ejecuta `:CocInstall -sync coc-clangd`.
2. **Cabeceras de la biblioteca estándar o del proyecto marcadas en rojo**: casi siempre falta `compile_commands.json` en la raíz del proyecto. En CMake añade `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` y crea un enlace simbólico en la raíz; en proyectos Makefile instala `bear` y ejecuta `bear -- make`.
3. **Conflicto entre el antiguo `YouCompleteMe` y `coc.nvim`**: ejecuta primero `grep -n YouCompleteMe ~/.vimplus/.vimrc`. **Solo si tu versión antigua de `vimplus` declara realmente YCM**, añade `UnPlug 'ycm-core/YouCompleteMe'` en `~/.vimrc.custom.plugins`; las versiones recientes de `vimplus` ya usan `coc.nvim` por defecto, y añadir esa línea sin comprobar provoca `E716: Key not present in Dictionary: YouCompleteMe`.
4. **Documentación flotante sin esquinas redondeadas**: verifica que `~/.vim/coc-settings.json` activa explícitamente `border` y `rounded` en los tres tipos de ventana flotante (suponiendo que en el paso 1 confirmaste `+popupwin` en Vim):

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

## 6. Arranque en frío lento y hooks de archivos grandes que contaminan el estado global

### 1. Identifica con exactitud el plugin lento usando `--startuptime`

No elimines plugins a ciegas; borra primero cualquier registro previo, vuelca el perfil de arranque en frío y ordena de forma ascendente por tiempo acumulado (`self+sourced`): las últimas 15 líneas muestran los pasos más lentos:

```bash
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q
sort -k2 -n /tmp/vim-startup.log | tail -n 15
```

En una pila `vimplus` completa con `NERDTree`, `Airline`, `LeaderF`, `Tagbar` y `coc.nvim`, nuestra línea base local de arranque en frío es de **131.8 ms**. Si tu medición supera los **350 ms**, revisa primero dos sospechosos habituales:
- **Resaltado RegEx de nombre completo en NERDTree**: desactiva `g:NERDTreeExactMatchHighlightFullName = 0` y `g:NERDTreePatternMatchHighlightFullName = 0`;
- **Bloqueo del resaltado sintáctico en líneas minificadas**: limita el máximo de columnas resaltadas por línea con `set synmaxcol=300` y la profundidad de sincronización con `syntax sync maxlines=200`.

### 2. La trampa crítica del hook de una línea para archivos grandes

Uno de los fragmentos más copiados de internet para proteger archivos grandes es este:

```vim
" Antipatrón: no copies esta línea en tu configuración
autocmd BufReadPre * if getfsize(expand('<afile>')) > 2097152 | setlocal eventignore+=FileType | syntax off | endif
```

Esconde dos fallos graves que arruinan el resto de la sesión en esa misma instancia:
- `eventignore` es una **opción estrictamente global**: aunque escribas `setlocal eventignore+=FileType`, desactivas de forma permanente el evento `FileType` en toda la instancia de Vim;
- `syntax off` también actúa a nivel global. En consecuencia, tras inspeccionar un log de 5 MB y abrir `:edit main.cpp` en el mismo Vim, tus archivos pequeños se quedan sin resaltado sintáctico ni LSP.

Además, si solo pones `setlocal filetype=largefile` en `BufReadPre`, el núcleo de Vim reinicia `did_filetype` al pasar a `BufRead`; `filetypedetect` vuelve a clasificar el `.cpp` como C++ y dispara `Tagbar` con `ctags` de forma síncrona, congelando la interfaz.

La solución limpia es aplicar un **aislamiento por buffer en tres fases** (código completo en [Vim 9 con cristal esmerilado oscuro](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) y en `modules/vim9-frosted/vimrc.custom.config` del repositorio [`ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)):
- `BufReadPre`: guarda y añade `eventignore+=FileType,Syntax` únicamente durante la carga de archivos `>2 MB`, y marca `b:large_file = 1` junto con `b:coc_enabled = 0`;
- `BufReadPost,BufWinEnter` (con respaldo `BufEnter`): restaura de inmediato el valor original de `&eventignore`, aplica `noautocmd setlocal filetype=largefile` y `syntax=OFF` solo al buffer grande y marca la ventana con `w:large_file_win_dirty = 1`;
- Al regresar a un archivo pequeño normal: al detectar `w:large_file_win_dirty`, restablece las opciones locales de ventana mediante `setlocal foldmethod< wrap< list< cursorline<`.

En las pruebas reales, abrir un `.cpp` de `3.2 MB` (38 000 líneas) en Ubuntu 22.04 (Vim 9.2 + `coc.nvim`) tarda solo **33.7 ms**, y abrir un `.cpp` de `3.3 MB` (100 000 líneas) en Ubuntu 24.04 (Vim 9.1) también es instantáneo; al volver a un `.cpp` normal, `ft=cpp`, el resaltado sintáctico y el completado se restauran sin residuos globales. Ten presente que este modo activa `noswapfile` y `undolevels=-1` en archivos grandes (sin historial de deshacer ni recuperación ante cierres), por lo que está pensado para inspeccionar registros o código extenso y no para sesiones largas de edición intensiva.

---

## 7. Lista de verificación en un minuto y límites de esta arquitectura

### 1. Comando único de autoverificación tras los cambios

```bash
# 1. Verifica la versión de Vim y sus características compiladas clave
vim --version | head -n 2
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u

# 2. Comprueba el tiempo de arranque en frío (esperado: 120 ms-220 ms)
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q && tail -n 5 /tmp/vim-startup.log

# 3. Valida de forma no interactiva tema, color verdadero y ttimeoutlen (salida esperada: catppuccin_mocha 1 10)
vim --not-a-term -Nu ~/.vimrc -es -X \
  -c 'call writefile([printf("%s %d %d", get(g:, "colors_name", "none"), &termguicolors, &ttimeoutlen)], "/dev/stdout")' \
  -c 'qa!'
```

Si prefieres evitar la edición manual de 3 archivos por separado, puedes desplegar el módulo de forma segura con el repositorio abierto complementario (incluye vista previa `--dry-run` y reversión automática mediante instantáneas con `--restore`):

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run --only vim9-frosted
./apply.sh --only vim9-frosted
```

### 2. ¿Cuándo conviene dejar de ajustar Vim 9 + `vimplus` y migrar?

Esta configuración encaja mejor con quienes ya dominan los atajos con coma de `vimplus`, trabajan a diario en C/C++, Go, Python o Shell y buscan modernizar el editor sin reescribir su flujo. En cambio, si cumples cualquiera de los siguientes casos, migrar directamente a Neovim (por ejemplo `lazy.nvim` + `nvim-lspconfig`) te ahorrará mantenimiento:

- Dependes de **Tree-sitter** para análisis sintáctico incremental, objetos de texto semánticos o resaltado inyectado multilenguaje preciso;
- No puedes o no quieres instalar Node.js 22 LTS en servidores remotos (`coc.nvim` depende de Node.js, mientras que Neovim incluye cliente LSP nativo en Lua);
- Piensas usar de forma intensiva plugins exclusivos del ecosistema Neovim (como `telescope.nvim`, `oil.nvim` o herramientas de diff en línea con IA).

---

## Navegación de la serie

| # | Artículo | Contenido clave |
| :---: | :--- | :--- |
| `#0` | [Configuración de Estación Ubuntu · Índice](/es/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Arquitectura integral, kit open-source complementario y guía de lectura |
| `#6` | [Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/) | Transformación no invasiva de vimplus: coc.nvim + clangd, atajos LSP y vista previa dual de Markdown |
| `#7` | [Sin migrar a Neovim: transforma Vim 9 + vimplus en un editor moderno con cristal esmerilado oscuro sin cambios invasivos](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fondo transparente Catppuccin Mocha, ventanas flotantes sólidas con bordes redondeados, barra en cápsula, guías nativas de Vim 9 y optimización por buffer para archivos grandes |
| `#8` | [Personalización integral y alineación de productividad en herramientas de desarrollo de Ubuntu: guía completa para VS Code / Cursor / tmux / Git Delta / fzf / Typora](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Ajuste fino de VS Code/Cursor, barra en cápsula nativa de tmux sin plugins y cadena moderna de productividad en terminal |
| **`#9`** | **[Vim 9 + vimplus: solución de fallos en tmux, CoC y blur](/es/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)** (artículo actual) | **Verificación de entorno, color verdadero y undercurl en tmux, transparencia rota, errores de coc.nvim y contaminación global por archivos grandes** |
