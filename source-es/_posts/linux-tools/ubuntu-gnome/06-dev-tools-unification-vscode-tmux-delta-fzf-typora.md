---
title: "Personalización integral y alineación de productividad en herramientas de desarrollo de Ubuntu: guía completa para VS Code / Cursor / tmux / Git Delta / fzf / Typora"
date: 2026-12-04 11:05:00
updated: 2026-12-04 14:15:00
tags:
  - Entorno Linux
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 8
description: "Validado en paralelo en Ubuntu 22.04 y 24.04: unifica y pule VS Code, Cursor, tmux sin plugins, git-delta, fzf/fd/zoxide, Typora, Guake y gedit bajo Catppuccin Mocha + Fluent-round-Dark + Inter / HarmonyOS Sans SC / Sarasa."
cover: /img/ubuntu-gnome/06-devtools-cover.webp
---

En el [artículo n.º 4](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) dejamos unificada la base del escritorio junto con las herramientas CLI esenciales, y en el [artículo n.º 7](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) transformamos el clásico Vim 9 + `vimplus` en un editor con cristal esmerilado oscuro. Sin embargo, cuando pasas una jornada entera programando en tu estación de trabajo principal, enseguida notas que falta la última pieza: **las herramientas de desarrollo entre las que cambias constantemente cada día**:

- Aunque VS Code y Cursor ya comparten tema, el interlineado queda algo apretado, los marcadores de espacios en blanco meten demasiado ruido visual y la configuración de autocompletado/formateo de `clangd` va por separado en cada editor;
- En cuanto entras a un panel de `tmux`, el color verdadero de 24 bits y el subrayado ondulado de diagnósticos LSP en Vim 9 se degradan al instante, y copiar al portapapeles entre X11 local y SSH funciona a ratos;
- `git diff` sigue mostrando las clásicas líneas rojas y verdes planas, y buscar archivos o saltar de directorio depende aún de escribir `find` y `cd` a mano;
- Cuando abres Typora para redactar documentación, despliegas la terminal desplegable Guake o echas un vistazo rápido a un archivo con gedit, el cambio brusco de estética rompe de golpe la armonía visual.

En esta guía unificamos los cuatro bloques de una sola vez bajo el mismo lenguaje visual de toda la serie —**`Catppuccin Mocha` + `Fluent-round-Dark` + azul de acento `#89b4fa` + `Inter` / `HarmonyOS Sans SC` / `Sarasa Term SC Nerd`**—. Todo está probado y validado en ambos equipos, **Ubuntu 22.04 LTS (Vim 9.2 / tmux 3.2a)** y **Ubuntu 24.04 LTS (Vim 9.1 / tmux 3.4)**, con cada detalle problemático ya resuelto directamente dentro de las configuraciones finales listas para copiar y usar.

Resumen general de los cuatro módulos:

| Módulo | Herramientas cubiertas | Cambios clave implementados | Ubicación en disco |
| :--- | :--- | :--- | :--- |
| **Ajuste fino en ambos IDE** | VS Code / Cursor | Resaltado acotado al tema, tipografía respirable 2:1 latino/CJK, protección de archivos grandes, terminal integrada con GPU y `clangd` unificado en ambos | `~/.config/{Code,Cursor}/User/settings.json` |
| **Multiplexor de terminal sin plugins** | `tmux` (3.2a / 3.4) | Barra de estado nativa en cápsula Catppuccin Mocha, paso transparente de TrueColor + subrayado ondulado y portapapeles de doble canal `xclip` / OSC 52 | `~/.tmux.conf` |
| **Cadena de productividad Git y búsqueda** | `delta` / `fzf` / `fd` / `zoxide` / `bat` | Binarios estáticos sin `sudo`, `git diff` en Catppuccin, previsualización con árbol sintáctico en `Ctrl+T`/`Alt+C` y salto inteligente de directorios `z` | `~/.local/bin/`, `~/.gitconfig`, `~/.zshrc`, `~/.config/bat/config` |
| **Cierre visual de utilidades ligeras** | Typora / Guake / gedit | Tema Catppuccin Mocha + sobrescritura con las tres fuentes del sistema + paleta de 18 colores de 16 bits + estilo GtkSourceView | `~/.config/Typora/`, `dconf`, `~/.local/share/gtksourceview-4/styles/` |

<!-- more -->

---

## 1. VS Code y Cursor: de «cambiar de tema» al ajuste fino y la alineación dual

Una vez instalados `Catppuccin Mocha` y `Material Icon Theme` en el artículo n.º 4, sincroniza el siguiente bloque de ajustes finos tanto en `~/.config/Code/User/settings.json` como en `~/.config/Cursor/User/settings.json` para elevar la comodidad de lectura y unificar por completo el comportamiento de C/C++ en ambos editores:

```jsonc
{
  // 1. Tema y resaltado restringido por ámbito (bloquear con "[Catppuccin Mocha]" para evitar mezclas de colores al cambiar de tema)
  "workbench.colorTheme": "Catppuccin Mocha",
  "workbench.iconTheme": "material-icon-theme",
  "catppuccin.accentColor": "blue",
  "workbench.colorCustomizations": {
    "[Catppuccin Mocha]": {
      "editor.lineHighlightBackground": "#31324488",
      "editor.lineHighlightBorder": "#45475a66"
    }
  },

  // 2. Tipografía, animación del cursor y protección para archivos grandes
  "editor.fontFamily": "'Sarasa Term SC Nerd', 'JetBrains Mono', Consolas, monospace",
  "editor.fontLigatures": true,
  "editor.fontSize": 16,
  "editor.lineHeight": 1.5,
  "editor.cursorSmoothCaretAnimation": "on",
  "editor.smoothScrolling": true,
  "editor.cursorSurroundingLines": 5,
  "editor.stickyScroll.enabled": true,
  "editor.renderWhitespace": "boundary",
  "editor.largeFileOptimizations": true,

  // 3. Rendimiento del terminal integrado y respaldo de contraste
  "terminal.integrated.fontFamily": "'Sarasa Term SC Nerd', monospace",
  "terminal.integrated.gpuAcceleration": "on",
  "terminal.integrated.minimumContrastRatio": 4.5,

  // 4. Alineación oscura de la vista previa de Markdown (si está instalado Markdown Preview Enhanced)
  "markdown-preview-enhanced.previewTheme": "github-dark.css",

  // 5. Unificar C/C++ en ambos entornos bajo clangd + clang-format (deshabilitar el motor integrado de C_Cpp para evitar diagnósticos duplicados)
  "C_Cpp.intelliSenseEngine": "disabled",
  "C_Cpp.autocomplete": "disabled",
  "C_Cpp.formatting": "disabled",
  "clangd.arguments": [
    "--background-index",
    "--clang-tidy",
    "--completion-style=detailed",
    "--header-insertion=iwyu",
    "--pch-storage=memory"
  ]
}
```

Tres decisiones de detalle con impacto inmediato:
- **`editor.lineHeight: 1.5` + `fontSize: 16`**: deja espacio vertical suficiente para la proporción 2:1 entre caracteres CJK y latinos de `Sarasa Term SC Nerd`, reduciendo la fatiga visual al leer funciones largas;
- **`editor.renderWhitespace: "boundary"`**: frente a `"all"`, elimina los puntos molestos entre palabras en inglés sin perder la visibilidad de la indentación y los espacios sobrantes al final de línea;
- **Imagen de fondo (opcional)**: si utilizas una extensión para superponer un fondo en el editor, apunta siempre a una **ruta local** y limita `"opacity"` a **`0.1`** para evitar enlaces rotos y no sacrificar el contraste del código oscuro.

**Resultado real (resaltado acotado de Catppuccin Mocha + ligaduras de `Sarasa Term SC Nerd` con `lineHeight: 1.5` + marcadores de espacios `boundary` + coloreado semántico e Inlay Hints de `clangd`)**:

![Resultado real de VS Code con ajuste fino de Catppuccin Mocha, ligaduras de Sarasa y resaltado semántico de clangd](/img/ubuntu-gnome/06-devtools-vscode-refine.webp)

**Verificación rápida**: abre el mismo proyecto C++ en ambos editores y comprueba en la barra de estado inferior que el servidor de lenguaje activo es `clangd` sin diagnósticos duplicados de `C/C++`; abre también un log muy largo o un JSON grande para confirmar que aparece el aviso de optimización para archivos grandes sin caídas de fluidez.

---

## 2. `tmux`: barra de estado en cápsula nativa Catppuccin Mocha sin plugins y paso transparente completo

Muchos usuarios instalan TPM junto con varios plugins de Shell solo para estilizar `tmux`, añadiendo mantenimiento extra y lanzando múltiples subprocesos en cada refresco de la barra de estado. Con un único archivo nativo `~/.tmux.conf` (cero plugins externos, cero sobrecarga al iniciar y totalmente compatible con **tmux 3.2a / 3.4**) puedes obtener **barra de estado en cápsula Catppuccin Mocha + paso transparente de color verdadero/subrayado ondulado para Vim 9 + portapapeles de doble canal local/SSH**:

```tmux
# ~/.tmux.conf (enfoque nativo sin plugins, compatible con tmux 3.2a / 3.4)

# ─── Tecla prefijo ─────────────────────────────────────────
set -g prefix C-b
bind C-b send-prefix

# ─── Base, color verdadero y subrayado ondulado (garantiza cero degradación en Vim 9 + coc.nvim dentro de tmux) ───
set -g default-terminal "tmux-256color"
set -as terminal-features ",xterm-256color:RGB"
set -ga terminal-overrides ",*256col*:Tc"
set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'

set -g focus-events on
set -sg escape-time 10
set -g history-limit 50000
set -g mouse on
set -g base-index 1
setw -g pane-base-index 1
set -g renumber-windows on
set -g set-titles on

# ─── Atajos frecuentes de división de paneles y cambio sin prefijo ───
bind r source-file ~/.tmux.conf \; display "Configuración de tmux recargada"
bind | split-window -h -c "#{pane_current_path}"
bind - split-window -v -c "#{pane_current_path}"
bind c new-window -c "#{pane_current_path}"

bind h select-pane -L
bind j select-pane -D
bind k select-pane -U
bind l select-pane -R

bind -n M-Left select-pane -L
bind -n M-Right select-pane -R
bind -n M-Up select-pane -U
bind -n M-Down select-pane -D
bind -n S-Left previous-window
bind -n S-Right next-window

# ─── Modo copia y portapapeles de doble canal (xclip en X11 local; respaldo OSC 52 por SSH sin $DISPLAY) ───
setw -g mode-keys vi
set -g set-clipboard on
bind -T copy-mode-vi v send-keys -X begin-selection
if-shell "command -v xclip >/dev/null 2>&1 && [ -n \"\$DISPLAY\" ]" \
  "bind -T copy-mode-vi y send-keys -X copy-pipe-and-cancel 'xclip -in -selection clipboard'" \
  "bind -T copy-mode-vi y send-keys -X copy-selection-and-cancel"

# ─── Barra de estado nativa tipo cápsula Catppuccin Mocha (requiere Nerd Font; al pulsar Ctrl+B la cápsula izquierda cambia a melocotón #fab387) ───
set -g status-position bottom
set -g status-interval 5
set -g status-justify left
set -g status-style "bg=#181825,fg=#cdd6f4"

set -g status-left-length 40
set -g status-left "#{?client_prefix,#[fg=#fab387]#[bg=#181825]#[fg=#1e1e2e]#[bg=#fab387]#[bold] 󰘳 #S #[fg=#fab387]#[bg=#181825] ,#[fg=#89b4fa]#[bg=#181825]#[fg=#1e1e2e]#[bg=#89b4fa]#[bold]  #S #[fg=#89b4fa]#[bg=#181825] }"

set -g status-right-length 80
set -g status-right "#[fg=#313244,bg=#181825]#[fg=#cdd6f4,bg=#313244] 󰒋 #H #[fg=#313244,bg=#181825] #[fg=#cba6f7,bg=#181825]#[fg=#1e1e2e,bg=#cba6f7,bold] 󰥔 %m-%d %H:%M #[fg=#cba6f7,bg=#181825]"

set -g window-status-separator " "
setw -g window-status-format "#[fg=#313244,bg=#181825]#[fg=#a6adc8,bg=#313244]#I:#W#[fg=#313244,bg=#181825]"
setw -g window-status-current-format "#[fg=#a6e3a1,bg=#181825]#[fg=#1e1e2e,bg=#a6e3a1,bold]#I:#W#[fg=#a6e3a1,bg=#181825]"

# ─── Bordes de panel y estilo de la línea de comandos ───────
set -g pane-border-style "fg=#313244"
set -g pane-active-border-style "fg=#89b4fa"
set -g message-style "bg=#313244,fg=#89b4fa,bold"
set -g message-command-style "bg=#313244,fg=#fab387,bold"
setw -g mode-style "bg=#45475a,fg=#cdd6f4,bold"
```

> **Nota**: los extremos de cápsula (``/``) y los iconos requieren que la terminal use `Sarasa Term SC Nerd` (o cualquier Nerd Font v3). Para el portapapeles local bajo X11 necesitas instalar `xclip` (`sudo apt install -y xclip`); en sesiones SSH remotas sin `$DISPLAY`, la configuración retrocede automáticamente a OSC 52 nativo sin lanzar errores.

**Resultado real (izquierda: diff en color con `git-delta`; derecha: `bat` Catppuccin Mocha + árbol de directorios `eza`; abajo: barra de estado en cápsula nativa de `tmux` sin plugins)**:

![Resultado real de tmux con barra de estado nativa en cápsula Catppuccin Mocha sin plugins, diff con resaltado de git-delta y paneles con bat/eza](/img/ubuntu-gnome/06-devtools-tmux-delta.webp)

**Verificación rápida**:

```bash
# Recargar configuración (o pulsar Ctrl+B y luego r dentro de tmux)
tmux source-file ~/.tmux.conf

# Verificar color verdadero de 24-bit y subrayado ondulado rojo dentro de tmux
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

Deberías ver `Curly Undercurl OK` con un subrayado ondulado rojo, y al pulsar `Ctrl+B` la cápsula azul de sesión en la esquina inferior izquierda debe cambiar al instante a tono melocotón `#fab387`.

---

## 3. Cadena de productividad en Git y búsqueda/navegación en terminal (`delta` + `fzf` + `fd` + `zoxide` + `bat`)

Los repositorios oficiales `apt` de Ubuntu 22.04 y 24.04 suelen distribuir versiones bastante antiguas de estas utilidades (a veces incluso sin soporte para `fzf --zsh`). La vía más limpia es instalar **binarios estáticos precompilados en `~/.local/bin/`**, sin `sudo`, sin ensuciar el sistema y con comportamiento 100 % idéntico en ambas generaciones de Ubuntu.

### 1. Instalación sin `sudo` de los binarios estáticos y alineación del tema de `bat`

Tomando como referencia las versiones validadas en equipo real (`delta 0.23.0`, `fzf 0.75.0`, `fd 10.5.2`, `zoxide 0.11.0`, `bat 0.27.0`), asegúrate de que `~/.local/bin` aparece al inicio de tu `PATH`, descarga los archivos `x86_64-unknown-linux-musl` (`linux_amd64` en el caso de `fzf`) desde las Releases oficiales en GitHub, extrae los binarios en `~/.local/bin/` y dales permiso de ejecución:

```bash
mkdir -p ~/.local/bin ~/.config/delta ~/.config/bat

# Descargar la paleta oficial de Catppuccin para delta
curl -fsSL https://raw.githubusercontent.com/catppuccin/delta/main/catppuccin.gitconfig \
  -o ~/.config/delta/catppuccin.gitconfig

# Unificar el tema de bat a Catppuccin Mocha integrado (coincidencia exacta con syntax-theme de delta)
cat > ~/.config/bat/config << 'EOF'
# Modern dark bat configuration
--theme="Catppuccin Mocha"
--style="numbers,changes,header"
--italic-text=always
EOF
```

Comprueba las versiones tras la instalación:

```bash
delta --version && fzf --version && fd --version && zoxide --version && bat --version
```

### 2. Integrar `git-delta` en `~/.gitconfig`

Añade las secciones siguientes a `~/.gitconfig`, aprovechando además para activar el contexto de conflictos `zdiff3` y el resaltado de bloques movidos:

```ini
[core]
    autocrlf = input
    pager = delta

[interactive]
    diffFilter = delta --color-only

[include]
    path = ~/.config/delta/catppuccin.gitconfig

[delta]
    features = catppuccin-mocha
    navigate = true
    line-numbers = true
    side-by-side = false

[diff]
    tool = vimdiff
    colorMoved = default

[merge]
    conflictStyle = zdiff3
```

> Con `navigate = true`, dentro de un `git diff` largo o `git log -p` puedes pulsar directamente `n` / `N` para saltar rápido entre archivos y bloques de cambios.

### 3. Encadenar `fzf` + `fd` + `bat` + `eza` + `zoxide` en `~/.zshrc`

Añade este bloque al final de `~/.zshrc` (cada herramienta cuenta con comprobación `command -v` para que nunca arroje errores al iniciar el Shell si falta alguna):

```zsh
# >>> modern-cli-efficiency >>>
if command -v fzf >/dev/null 2>&1; then
  export FZF_DEFAULT_OPTS="\
--height=60% --layout=reverse --border=rounded --margin=1 --padding=1 \
--color=bg+:#313244,bg:#1e1e2e,spinner:#f5e0dc,hl:#f38ba8 \
--color=fg:#cdd6f4,header:#f38ba8,info:#cba6f7,pointer:#f5e0dc \
--color=marker:#b4befe,fg+:#cdd6f4,prompt:#cba6f7,hl+:#f38ba8 \
--color=selected-bg:#45475a,border:#6c7086,label:#cdd6f4"

  if command -v fd >/dev/null 2>&1; then
    export FZF_DEFAULT_COMMAND='fd --type f --hidden --follow --exclude .git'
    export FZF_CTRL_T_COMMAND="$FZF_DEFAULT_COMMAND"
    export FZF_ALT_C_COMMAND='fd --type d --hidden --follow --exclude .git'
  fi
  if command -v bat >/dev/null 2>&1; then
    export FZF_CTRL_T_OPTS="--preview 'bat -n --color=always --line-range :300 {}'"
  fi
  if command -v eza >/dev/null 2>&1; then
    export FZF_ALT_C_OPTS="--preview 'eza --tree --level=2 --icons=always --color=always {}'"
  fi

  source <(fzf --zsh)
fi

if command -v zoxide >/dev/null 2>&1; then
  # Eliminar primero el alias z='zshz 2>&1' residual del antiguo plugin zsh-z de Oh-My-Zsh para no ocultar la función zoxide
  unalias z 2>/dev/null
  eval "$(zoxide init zsh)"
fi
# <<< modern-cli-efficiency <<<
```

Con esto desbloqueas al instante 4 atajos de uso diario:
- **`Ctrl+T`**: búsqueda difusa instantánea de archivos con `fd` (ignorando `.git`), con vista previa en tiempo real con resaltado `Catppuccin Mocha` mediante `bat` a la derecha;
- **`Alt+C`**: búsqueda difusa de subdirectorios con árbol en vivo mediante `eza --tree` y salto directo con `cd` al pulsar Intro;
- **`Ctrl+R`**: búsqueda difusa en ventana flotante oscura con bordes redondeados sobre todo el historial de comandos de Zsh;
- **`z <palabra-clave>` / `zi`**: salto directo a cualquier directorio profundo según frecuencia y uso reciente, o selector interactivo con `fzf` mediante `zi`.

**Resultado real (ventana flotante redondeada Catppuccin Mocha de `fzf` combinada con filtrado `fd` y vista previa de código en vivo de `bat`)**:

![Resultado real de fzf con ventana flotante redondeada Catppuccin Mocha combinada con filtrado de fd y vista previa de sintaxis con bat](/img/ubuntu-gnome/06-devtools-fzf-preview.webp)

**Verificación rápida**:

```bash
source ~/.zshrc
# Confirmar que z esté gestionado por la función de zoxide (se espera z: function y no alias)
whence -w z
# Verificar que delta funcione en cualquier repositorio Git con cambios
git diff
```

---

## 4. Cierre visual de herramientas ligeras de escritorio (Typora / Guake / gedit)

Por último, alineamos también las tres utilidades de escritorio que abrimos de forma ocasional con la misma paleta y tipografía, eliminando por completo cualquier «pantallazo blanco repentino» o fuente disonante.

### 1. Typora: Catppuccin Mocha + sobrescritura con las tres fuentes del sistema

1. Descarga `catppuccin-mocha.css` y `catppuccin/{catppuccin-base,mocha}.css` del port comunitario [stephanlamoureux/typora-catppuccin](https://github.com/stephanlamoureux/typora-catppuccin) y colócalos en `~/.config/Typora/themes/`;
2. Añade al final de `~/.config/Typora/themes/catppuccin-mocha.css` la sobrescritura tipográfica para alinear tanto el cuerpo de texto como los bloques de código con las tres fuentes del escritorio:

```css
@import url('./catppuccin/catppuccin-base.css');
@import url('./catppuccin/mocha.css');

/* Alinear fuentes de escritorio y código: Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd */
:root {
  --font-family-sans: "Inter", "HarmonyOS Sans SC", "Noto Sans CJK SC", sans-serif;
  --font-family-mono: "Sarasa Term SC Nerd", "JetBrains Mono", monospace;
}

body,
#write {
  font-family: var(--font-family-sans) !important;
  line-height: 1.75;
}

code,
pre,
tt,
.CodeMirror,
.md-fences {
  font-family: var(--font-family-mono) !important;
}
```

3. Actualiza también la sección `defaultFontFamily` en `~/.config/Typora/conf/conf.user.json`:

```json
{
  "defaultFontFamily": {
    "standard": "Inter",
    "serif": "HarmonyOS Sans SC",
    "sansSerif": "Inter",
    "monospace": "Sarasa Term SC Nerd"
  }
}
```

4. Reinicia Typora y selecciona en el menú **Temas → Catppuccin Mocha**.

**Resultado real (Typora con Catppuccin Mocha + texto y tablas en `Inter` / `HarmonyOS Sans SC` y bloques de código en `Sarasa Term SC Nerd`)**:

![Resultado real de Typora con tema oscuro Catppuccin Mocha y sobrescritura de las tres fuentes del sistema](/img/ubuntu-gnome/06-devtools-typora-mocha.webp)

### 2. Guake (terminal desplegable): aplicación en un paso del tema y la paleta de 18 colores en `dconf`

Guake almacena su paleta de 18 colores en formato hexadecimal GTK de 16 bits (16 colores ANSI + primer plano `#cdd6f4` + fondo `#1e1e2e`). Ejecuta directamente estos comandos `dconf write` verificados en equipo real para sincronizarlo al completo:

```bash
dconf write /apps/guake/general/gtk-theme-name "'Fluent-round-Dark'"
dconf write /apps/guake/general/use-default-font false
dconf write /apps/guake/style/background/transparency 77
dconf write /apps/guake/style/font/style "'Sarasa Term SC Nerd 13'"
dconf write /apps/guake/style/font/palette-name "'Catppuccin Mocha'"
dconf write /apps/guake/style/font/palette "'#454547475A5A:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#BABAC2C2DEDE:#58585B5B7070:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#A6A6ADADC8C8:#CDCDD6D6F4F4:#1E1E1E1E2E2E'"
```

Verificación: `dconf dump /apps/guake/style/` debe mostrar exactamente `palette-name='Catppuccin Mocha'` y `style='Sarasa Term SC Nerd 13'`.

### 3. gedit (editor de texto ligero): estilo Catppuccin para GtkSourceView 4

Instala el esquema oficial `catppuccin/gedit` y alinea la fuente monoespaciada:

```bash
mkdir -p ~/.local/share/gtksourceview-4/styles
curl -fsSL https://raw.githubusercontent.com/catppuccin/gedit/main/themes/catppuccin-mocha.xml \
  -o ~/.local/share/gtksourceview-4/styles/catppuccin-mocha.xml

dconf write /org/gnome/gedit/preferences/editor/use-default-font false
dconf write /org/gnome/gedit/preferences/editor/editor-font "'Sarasa Term SC Nerd 13'"
dconf write /org/gnome/gedit/preferences/editor/scheme "'catppuccin-mocha'"
```

Verificación: `dconf dump /org/gnome/gedit/preferences/editor/` debe mostrar `scheme='catppuccin-mocha'` y `editor-font='Sarasa Term SC Nerd 13'`.

### 4. Solución de problemas adicionales: dos fallos de contraste del mismo origen bajo temas GTK3 semitransparentes (`Fluent-round-Dark`)

Al utilizar temas GTK3 con fondo semitransparente como `Fluent-round-Dark`, las siguientes dos aplicaciones GUI presentan problemas de renderizado del mismo origen; conviene aplicar directamente estas prácticas recomendadas para evitarlos de raíz:

1. **Transparencia indeseada en gedit / GNOME Text Editor y diferencias de directorios entre versiones**
   - **Causa raíz**: el XML oficial de `catppuccin/gedit` omite el atributo `version="1.0"`, por lo que `libgtksourceview-4` en Ubuntu 22.04 lo rechaza en silencio y vuelve al tema claro `classic`; al superponerse con la opacidad `0.5` que `Fluent-round-Dark` aplica a `textview`, el área de edición deja ver las ventanas subyacentes y la línea actual resalta en un blanco molesto.
   - **Diferencia de directorios entre Ubuntu 22.04 y 24.04**:
     - Ubuntu 22.04 (gedit 41): coloca el XML de esquema de color (con `version="1.0"`) en `~/.local/share/gtksourceview-4/styles/`;
     - Ubuntu 24.04 (gedit 46 + GNOME Text Editor): gedit 46 enlaza en realidad contra `libgedit-gtksourceview-300`, por lo que requiere colocarlo en `~/.local/share/libgedit-gtksourceview-300/styles/`; por su parte, `gnome-text-editor` necesita un XML con `kind="dark" version="1.0"` en `~/.local/share/gtksourceview-5/styles/`.
   - **Respaldo de fondo opaco**: añade en `~/.config/gtk-3.0/gtk.css` una regla de fondo opaco `#1e1e2e` para `window.gedit-window` y `textview` a fin de eliminar por completo la transparencia del lienzo.

2. **Barra de pestañas gris en Chrome y texto ilegible en pestañas inactivas**
   - **Causa raíz**: al activar la **integración con el tema GTK (`system_theme = 1`)** en Chrome bajo un tema GTK3 semitransparente, Chrome mapea de forma errónea el color semitransparente del `headerbar` GTK3 como fondo gris con texto oscuro, desplomando el contraste de las pestañas inactivas y los grupos de pestañas.
   - **Práctica recomendada**: mantén la apariencia de Chrome en **Classic (tema clásico, `system_theme = 0`) + modo oscuro (`color_scheme2 = 2`)**, sincronizando únicamente las fuentes web (`Inter` / `HarmonyOS Sans SC` / `Sarasa Term SC Nerd`) sin activar la integración con el marco GTK.

---

## 5. Copia de seguridad, reversión en un paso y sincronización entre Ubuntu 22.04 y 24.04

Todos los cambios de este artículo viven al 100 % dentro del directorio personal del usuario sin tocar ningún archivo de paquetes del sistema, por lo que respaldar, revertir o replicar en otro equipo se resuelve en un solo comando.

### 1. Instantánea previa y reversión sin pérdidas

```bash
# Copia de seguridad en un comando
BACKUP_DIR=~/.local/share/devtools-beautify-backup
mkdir -p "$BACKUP_DIR"
cp -a ~/.tmux.conf ~/.gitconfig ~/.zshrc ~/.config/bat/config "$BACKUP_DIR/" 2>/dev/null || true
cp -a ~/.config/Code/User/settings.json "$BACKUP_DIR/vscode-settings.json" 2>/dev/null || true
cp -a ~/.config/Cursor/User/settings.json "$BACKUP_DIR/cursor-settings.json" 2>/dev/null || true
dconf dump /apps/guake/ > "$BACKUP_DIR/guake.dconf" 2>/dev/null || true
dconf dump /org/gnome/gedit/ > "$BACKUP_DIR/gedit.dconf" 2>/dev/null || true

# Para revertir de forma parcial o total, restaura los archivos correspondientes y dconf según necesites:
# cp -a "$BACKUP_DIR/.tmux.conf" ~/.tmux.conf && tmux source-file ~/.tmux.conf
# dconf load /apps/guake/ < "$BACKUP_DIR/guake.dconf"
# dconf load /org/gnome/gedit/ < "$BACKUP_DIR/gedit.dconf"
```

### 2. Sincronización directa entre Ubuntu 22.04 y 24.04

Como tanto los binarios estáticos (`~/.local/bin/{delta,fzf,fd,zoxide,bat}`) como todos los archivos de configuración residen en `$HOME`, y `~/.tmux.conf` es totalmente compatible entre **tmux 3.2a (22.04)** y **tmux 3.4 (24.04)** sin cambios, para replicar el entorno en otra estación Ubuntu basta sincronizar estas rutas y ejecutar `source ~/.zshrc`:

```bash
# Ejemplo: sincronizar manteniendo la jerarquía relativa del home hacia otra máquina de desarrollo Ubuntu (reemplaza <remote-host> por el host destino)
(cd ~ && rsync -avzR \
  .tmux.conf \
  .gitconfig \
  .config/bat/config \
  .config/delta/catppuccin.gitconfig \
  .config/Typora/themes/catppuccin-mocha.css \
  .config/Typora/themes/catppuccin \
  .local/share/gtksourceview-4/styles/catppuccin-mocha.xml \
  <remote-host>:~/)
```

(Si ambos equipos comparten la misma arquitectura Linux, también puedes sincronizar `~/.local/bin/{delta,fzf,fd,zoxide,bat}` para ahorrarte volver a descargarlos.)

### 3. Réplica en un paso y repositorio de código abierto

Todas las configuraciones de terminal, editores, IDE y personalización del escritorio de esta serie, junto con una lista depurada de aplicaciones, se han organizado en un repositorio modular de migración de código abierto sin dependencias de terceros (únicamente biblioteca estándar de Python 3), probado y validado en **Ubuntu 22.04 (GNOME 42 / Python 3.10)** y **Ubuntu 24.04 (GNOME 46 / Python 3.12)**:

- Repositorio de código abierto: **https://github.com/hippo0913/dotfiles**
- Incluye menú interactivo (`./run.py`), perfil exclusivo de línea de comandos (`--profile cli`), perfil completo de escritorio (`--profile desktop`), diagnóstico de solo lectura (`--check`), vista previa sin escritura (`--dry-run`), paquete de recursos sin conexión (`--assets-tar`), además de copias de seguridad automáticas con marca de tiempo y script de reversión en un paso (`restore.sh`).

```bash
git clone https://github.com/hippo0913/dotfiles.git ~/dotfiles
cd ~/dotfiles
./run.py --check                  # Primero diagnóstico de solo lectura
./run.py --dry-run --profile cli  # Previsualizar cambios sin escribir
./run.py                          # Menú interactivo para instalar según necesidad
```

Con esto queda cerrado el ciclo completo de cohesión visual y productividad de toda tu estación de desarrollo Ubuntu: desde el arranque del sistema (GRUB / Plymouth / GDM), el escritorio GNOME con cristal esmerilado oscuro, las fuentes y el método de entrada, y el clásico Vim 9, hasta VS Code / Cursor / `tmux` / Git Delta / `fzf` / Typora / Guake / gedit.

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
| `#7` | [Sin migrar a Neovim: transforma Vim 9 + vimplus en un editor moderno con cristal esmerilado oscuro sin cambios invasivos](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fondo transparente Catppuccin Mocha, ventanas flotantes sólidas con bordes redondeados, barra en cápsula, guías nativas de Vim 9 y optimización por buffer para archivos grandes |
| **`#8`** | **[Personalización integral y alineación de productividad en herramientas de desarrollo de Ubuntu: guía completa para VS Code / Cursor / tmux / Git Delta / fzf / Typora](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/)** (artículo actual) | **Ajuste fino de VS Code/Cursor, barra en cápsula nativa de tmux sin plugins, cadena delta/fzf/fd/zoxide y cierre visual de Typora/Guake/gedit** |
