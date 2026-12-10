---
title: "Configuración de Estación Ubuntu · Índice"
date: 2026-12-03 18:00:00
updated: 2026-12-09 15:30:00
tags:
  - Entorno Linux
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 0
sticky: 5
description: "Índice de la serie para construir desde cero una estación de trabajo de desarrollo principal en Ubuntu 22.04 / 24.04: configuración base de GNOME, personalización integral con cristal esmerilado oscuro, unificación de fuentes, método de entrada, terminal, Qt5, editores y Chrome, ciclo completo de GRUB a la pantalla de bloqueo, además de la estética y productividad integral de Vim 9, VS Code/Cursor, tmux, delta/fzf/zoxide y Typora."
cover: /img/ubuntu-gnome/series-cover.webp
---

Hace tiempo escribí una guía más introductoria, [Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/), centrada en los primeros pasos tras instalar el sistema: instalar extensiones, cambiar temas y preparar un entorno básico de trabajo. Sin embargo, cuando utilizas Ubuntu como estación de desarrollo principal todos los días, pronto te topas con otra clase de fragmentación mucho más molesta:

- Aplicas cristal esmerilado oscuro al escritorio, pero al cambiar a Nautilus aparece blanquecino y demasiado transparente, completamente desalineado con la opacidad de Nemo justo al lado;
- Configuras fuentes mixtas para inglés y chino, pero `fontconfig` sigue cediendo prioridad a la configuración predeterminada del sistema; y, una vez ajustadas las fuentes, `Ctrl+C` deja de funcionar de repente en la barra de direcciones de Chrome;
- Cuando por fin consigues unificar las aplicaciones GTK, abres un programa Qt5, las herramientas de terminal o el navegador y cada uno va por su cuenta;
- Por muy cuidado que esté el escritorio, en cuanto reinicias te reciben un menú GRUB llamativo por defecto, una pantalla de inicio de sesión GDM morada y un fondo de pantalla de bloqueo desconectado del resto, rompiendo por completo la cohesión visual.

Esta serie **Configuración de Estación Ubuntu** (8 artículos principales) es un análisis post-mortem completo orientado a **«construir desde cero una máquina Linux de desarrollo principal: base del escritorio + unificación visual de extremo a extremo + resolución de problemas reales a bajo nivel + suite de terminal y herramientas de desarrollo de uso frecuente + configuración reproducible y reversible»**. Probada en paralelo en **Ubuntu 22.04 LTS** y **Ubuntu 24.04 LTS**, cubre tanto la puesta en marcha inicial de extensiones y hábitos de ventanas en GNOME y el ciclo visual completo de **cristal esmerilado oscuro (Dark Frosted Glass) + transición día/noche de isla al atardecer**, como la personalización y alineación de productividad de pila completa para el clásico Vim 9 + `vimplus`, además de VS Code / Cursor / `tmux` / `git-delta` / `fzf` / `zoxide` / Typora / Guake / gedit. Todos los cambios críticos incluyen copias de seguridad y planes de reversión en un solo paso.

<!-- more -->

---

## Kit open-source complementario (instalación modular)

Si prefieres aplicar las configuraciones directamente en lugar de copiarlas entrega por entrega, los cuatro módulos clave de esta serie (`gnome-blur`, `fonts-ime`, `vim9-frosted` y `dev-tools-theme`) están empaquetados en **[`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)** (licencia MIT), con vista previa `--dry-run`, selección por módulo `--only` y reversión automática `--restore`:

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run            # Previsualiza todos los cambios (sin escribir en disco)
./apply.sh --only vim9-frosted  # O aplica solo un módulo específico
```

---

## En 10 segundos: tabla resumen de la receta final

Antes de empezar, aquí tienes el inventario completo de la configuración final para tener una visión global de todas las capas y dependencias:

| Capa | Componente / Dimensión | Receta final validada y parámetros clave | Artículo |
| :--- | :--- | :--- | :-: |
| **Entorno dual** | Sistema operativo y pila de escritorio | Equipo principal: Ubuntu 22.04.5 LTS + GNOME 42.9 (X11) + Blur my Shell v47<br>Equipo auxiliar: Ubuntu 24.04.5 LTS + GNOME 46.0 (X11) + Blur my Shell v78 | Toda la serie |
| **Base y extensiones de GNOME** | Animaciones, extensiones y gestión de ventanas | `GNOME_SHELL_SLOWDOWN_FACTOR=0.75`, `Extension Manager`, 14 extensiones habituales, `edge-tiling` / `center-new-windows` / `list-view` y elección entre X11 y Wayland | [#1](/es/2026/04/02/linux-tools/gnome-setup/) |
| **Tema GTK / Shell** | Apariencia global del escritorio | `Fluent-round-Dark` (junto con CSS de fondo opaco sólido para Nautilus para corregir la doble semitransparencia) | [#2](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Tema de iconos** | Carpetas e iconos del sistema | `Colloid-Dark` (carpetas clásicas azul cielo por defecto, `./install.sh -t default`) | [#2](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Tema de cursor** | Estilo y tamaño del puntero | `Bibata-Modern-Ice` (`cursor-size=32`, alineado globalmente entre escritorio y GDM) | [#2](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) / [#5](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Fondo dinámico** | Transición automática día/noche | XML nativo de GNOME `sunset-dynamic.xml` (cero procesos en segundo plano): mar cálido de día `sunset-calm-sea.jpg` ↔ isla azul-violeta de noche `twilight-island-sea.jpg` | [#2](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Blur my Shell** | Ajuste de cristal esmerilado entre versiones | Modo lista blanca `enable-all=false` (excluye navegadores);<br>22.04 (v47): `opacity=190` / `brightness=1.0` / `sigma=30` / `hacks-level=3` + corrección de nombre `blur-actor`;<br>24.04 (v78): `opacity=205` / `brightness=0.6` / `sigma=30` / desactivar `dynamic-opacity` | [#2](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Dash to Dock** | Dock flotante inferior | `dock-position='BOTTOM'`, `extend-height=false`, `dash-max-icon-size=36`, `transparency-mode='FIXED'`, `background-opacity=0.25`, `background-color='#141720'`, `running-indicator-style='DOTS'` | [#2](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Sistema y tamaños de fuente** | Tipografía mixta y renderizado | Latino `Inter` (fuente variable) + CJK `HarmonyOS Sans SC` (4 pesos) + monoespaciada `Sarasa Term SC Nerd`; vinculación fuerte en `fontconfig` (`binding="strong"`); tamaños: UI `Inter 11` / documentos `Inter 12` / barra de título `Inter Semi-Bold 11` / monoespaciada `13` / texto de Terminator `14` | [#3](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **Método de entrada** | Escritura en chino y tema | `fcitx5` + `fcitx5-rime` (`keyboard-us` + `rime`), `Theme=macOS-dark`, `Font="Inter 11"`, `TriggerKeys=Control+space`, `PreeditEnabledByDefault=False` (corrige `Ctrl+C` en Chrome) | [#3](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **Suite CLI de terminal** | Ecosistema diario de Shell | `Zsh + Powerlevel10k + Terminator`, despliegue sin `sudo` en `~/.local/bin`: `eza`, `bat` (`OneHalfDark` + `catp`), `btop` (`adwaita-dark` con fondo transparente), `fastfetch` (panel de verificación en paleta azul cielo) | [#4](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Aplicaciones Qt5** | Eliminación de fracturas entre toolkits | `QT_QPA_PLATFORMTHEME=qt5ct` + `Fusion` + `Colloid-Dark` + `standard_dialogs=gtk3` + paleta de 21 roles `fluent-round-dark.conf` + QSS con bordes redondeados | [#4](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **VS Code / Cursor** | Fuentes y esquema de color del editor | `Catppuccin Mocha` + `Material Icon Theme` + `Sarasa Term SC Nerd` (ligaduras activadas, `fontWeight=400`), modificación sin pérdida conservando los comentarios JSONC originales | [#4](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Chrome** | Integración oscura del navegador | Script seguro sin conexión `apply-chrome-theme.sh`: comprueba el cierre total de procesos → respalda `Preferences` → escribe `system_theme=0` (Classic para evitar el fondo gris con texto oscuro en la barra de pestañas bajo GTK3 semitransparente), `color_scheme2=2` (oscuro) y las tres familias de fuentes, con soporte para `--restore` | [#4](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **GRUB** | Menú de arranque | `vinceliuice/grub2-themes` (`Tela` 1080p, `/boot/grub/themes/tela-sunset/`) + oscurecimiento con Pillow y conversión a JPEG baseline `1920x1080` (`~246 KB`, `progressive=False`) | [#5](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Plymouth** | Animación de arranque | Tema oscuro minimalista nativo `bgrt` (logotipo de placa base + indicador de carga oscuro) + `update-initramfs -u`; el script admite `--keep-plymouth` y `--restore` | [#5](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **GDM** | Pantalla de inicio de sesión | Desempaquetado de Yaru y recompilación independiente en `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`, montado sin sobrescribir mediante `update-alternatives` (prioridad `50`) + `/etc/dconf/db/gdm.d/01-custom-theme` | [#5](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Pantalla de bloqueo** | Cierre del ciclo visual de sesión | `unlockDialogBackground` (apuntando a `twilight-island-sea.jpg`) + desenfoque de pantalla de bloqueo de `Blur my Shell` (`blur=true`) | [#5](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **IDE Vim en terminal** | Base para C/C++ y Markdown | Base con `vimplus` + `coc.nvim` + `clangd` en lugar de YCM + vista previa dual en navegador (`<F7>/<F8>`) y terminal con `glow` | [#6](/es/2026/04/01/linux-tools/vimplus-setup/) |
| **Estética y rendimiento de Vim 9** | Cristal esmerilado oscuro y protección frente a archivos grandes | Solución no invasiva de 3 archivos: fondo transparente `Catppuccin Mocha` + ventanas flotantes con bordes redondeados y fondo sólido `#1e1e2e` + Airline en cápsula + líneas de indentación nativas de Vim 9 + arranque en frío de ~130 ms + degradación por buffer para archivos >2 MB (apertura en 33.7 ms) | [#7](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) |
| **Alineación de herramientas de desarrollo** | IDE / tmux / Git / utilidades ligeras | Ajuste fino de VS Code y Cursor con alineación dual de `clangd`, barra de estado en cápsula nativa de `tmux` sin plugins (con color verdadero, subrayado ondulado y portapapeles de doble canal), cadena de productividad `delta` / `fzf` / `fd` / `zoxide` / `bat` y cierre visual en Typora / Guake / gedit | [#8](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) |

---

## Arquitectura visual por capas de extremo a extremo

Esta personalización no consiste en apilar complementos al azar, sino en desacoplar el sistema por capas siguiendo el ciclo de vida del arranque y la interacción: cada capa tiene límites claros, archivos de configuración independientes y su propio punto de reversión:

{% mermaid %}
flowchart TD
    BOOT["Arranque (#4)<br/>GRUB → Plymouth → GDM"] --> SHELL["Base visual (#1)<br/>GNOME + Fluent-Dark + Blur"]
    SHELL --> TEXT["Fuentes e IME (#2)<br/>fontconfig strong + fcitx5"]
    TEXT --> CLI["Terminal y editores (#3/#5/#6)<br/>Zsh · Vim 9 · VS Code · tmux"]
    TEXT --> GUI["Qt5 y navegador (#3)<br/>qt5ct Fusion · Chrome oscuro"]
    SHELL --> LOCK["Pantalla bloqueo (#4)<br/>gdm-gresource + desenfoque"]
    LOCK -.->|"Desbloquear"| SHELL
{% endmermaid %}

---

## Vista general del resultado real

![Captura real del escritorio Ubuntu GNOME con personalización integral de cristal esmerilado oscuro (fondo de isla al atardecer + Terminator con fastfetch/eza + Nautilus con base opaca esmerilada)](/img/ubuntu-gnome/00-desktop-hero.webp)

---

## Línea base en doble equipo y tres reglas de oro de ingeniería

### 1. Comparativa de línea base en ambos equipos

Toda la arquitectura se ha desplegado y validado en paralelo en un equipo principal con **Ubuntu 22.04 LTS** y una estación auxiliar de desarrollo con **Ubuntu 24.04 LTS**. Entre ambas versiones LTS se produjo el salto de GTK3 a GTK4 / libadwaita, de GNOME Shell 42 a 46 y una refactorización mayor de `Blur my Shell`, por lo que en cada artículo detallaremos explícitamente las diferencias entre versiones:

| Dimensión | Equipo principal (Entorno A) | Equipo auxiliar (Entorno B) | Diferencias clave y puntos de ajuste |
| :--- | :--- | :--- | :--- |
| **Versión del sistema** | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS | Ambos validados bajo sesión **X11** |
| **GNOME Shell** | `42.9` (Mutter) | `46.0` | Algunas API de extensiones y rutas de claves `dconf` difieren |
| **Blur my Shell** | `v47` | `v78` | v47 requiere completar el nombre `blur-actor`; v78 pasa a utilizar parámetros `pipeline_default` |
| **Gestores de archivos** | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo | En 22.04 la clase de ventana es `Org.gnome.Nautilus` (`O` mayúscula) y en 24.04 `org.gnome.Nautilus`; los overrides CSS van en `gtk-3.0` y `gtk-4.0` respectivamente |
| **Terminal** | Terminator `2.1.1` | Terminator `2.1.3` | Fuentes, paleta y configuración de `Zsh + P10k` sincronizadas entre máquinas con `rsync` |

### 2. Tres reglas de oro de ingeniería (para experimentar sin romper nada)

El mayor temor al personalizar un escritorio Linux es que «todo quede genial al principio, hasta que una actualización del sistema o un paso fallido te deje sin poder entrar al escritorio». Desde el primer comando, esta serie impone tres reglas estrictas:

1. **Copia de seguridad unificada previa y generación automática de `restore.sh`**
   Antes de tocar cualquier ajuste del escritorio, GTK, terminal o `dconf`, se toma una instantánea completa en `~/.local/share/desktop-theme-backup-<timestamp>/` junto con un script ejecutable `restore.sh` (capaz de restaurar en un paso mediante `dconf load` y reponer `gtk-3.0` / `gtk-4.0` / `terminator/config`). Nunca se edita sin red de seguridad.
2. **Jamás sobrescribir archivos de paquetes del sistema; usar puntos de extensión oficiales y aislamiento en espacio de usuario**
   - El tema de inicio de sesión GDM no sobrescribe `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource`, sino que compila un recurso independiente en `/usr/local/share/gnome-shell/` y lo registra mediante el mecanismo nativo `update-alternatives` de Ubuntu con prioridad `50`;
   - En 24.04, `~/.config/gtk-4.0/gtk.css` no modifica los archivos del tema original: conserva una copia del enlace simbólico, envuelve el CSS base con `@import` y añade únicamente las reglas locales encima;
   - Tanto las herramientas CLI de terminal como la configuración de Qt5 se instalan sin `sudo` en directorios de usuario (`~/.local/bin`, `~/.config/qt5ct`), de modo que las actualizaciones del sistema no sobrescriben las personalizaciones.
3. **Todas las modificaciones críticas incluyen reversión instantánea con `--restore`**
   Los scripts que intervienen sobre `Preferences` de Chrome, la configuración de arranque de GRUB/Plymouth o la pantalla de inicio de sesión GDM incorporan copias de seguridad integradas y el parámetro `--restore`. Incluso tras actualizar el kernel o volver al escritorio predeterminado, un solo comando devuelve el sistema limpiamente a su estado original.

---

## Índice de los 8 artículos de la serie

La serie consta de 8 entregas divididas en dos bloques —**«Base del escritorio y estética integral»** y **«Suite de terminal y productividad para herramientas de desarrollo»**— organizados en el orden natural desde una instalación limpia hasta el uso diario como estación principal:

### Parte 1 · Base del escritorio y estética integral (#1–#5)

| # | Artículo | Capa abordada y problemas técnicos resueltos | Estado |
| :-: | :--- | :--- | :-: |
| 01 | [Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/) | **Capa de infraestructura base**: configuración inicial tras instalar Ubuntu: aceleración de animaciones con `GNOME_SHELL_SLOWDOWN_FACTOR`, tres métodos de instalación de extensiones con `Extension Manager`, lista de 14 extensiones útiles, hábitos de ventanas con `gsettings`, elección entre X11 y Wayland y diagnóstico de memoria | ✅ Publicado |
| 02 | [Base visual del escritorio, cristal esmerilado y solución de problemas en gestores de archivos duales](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | **Capa de estructura visual**: `Fluent-round-Dark` + `Colloid-Dark` + `Bibata-Modern-Ice` + `Dash to Dock` + fondo dinámico XML nativo día/noche; ajuste entre versiones de `Blur my Shell` v47/v78 (incluyendo `hacks-level=3`); análisis a fondo de la **desigualdad de transparencia entre Nautilus y Nemo** (`WM_CLASS` sensible a mayúsculas + doble semitransparencia X11 `Depth 24` vs `Depth 32`, verificación cuantitativa RGB con `XGetImage`) | ✅ Publicado |
| 03 | [Sistema de fuentes, vinculación estricta en `fontconfig`, `fcitx5` y solución de atajos](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | **Capa de texto e interacción**: selección y calibración de tamaños para `Inter` + `HarmonyOS Sans SC` + `Sarasa Term SC Nerd`; resolución del fallo de `<alias>` causado por **`64-language-selector-prefer.conf` en Ubuntu** (cambio a `binding="strong"` preservando los Emoji a color); adaptación de `fcitx5-rime` con `macOS-dark`; corrección definitiva de **`Ctrl+C` roto en la barra de direcciones de Chrome** (desactivar Preedit) y del fallo de **`Win+D` para mostrar el escritorio**; sincronización entre equipos con `rsync` | ✅ Publicado |
| 04 | [CLI de terminal, unificación de Qt5, VS Code/Cursor y Chrome](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | **Capa del ecosistema de aplicaciones**: despliegue sin `sudo` de la suite moderna `eza` / `bat` / `btop` / `fastfetch`; eliminación del contraste visual en Qt5 mediante `qt5ct` + `Fusion` + paleta de 21 roles + QSS redondeado (verificación visual con `fastfetch`); sincronización sin pérdida de comentarios en VS Code y Cursor con `Catppuccin Mocha` y ligaduras; script offline seguro `apply-chrome-theme.sh` (con `--restore`) para **evitar que Chrome sobrescriba cambios desde memoria** | ✅ Publicado |
| 05 | [Ciclo visual completo de GRUB, Plymouth y GDM hasta la pantalla de bloqueo](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | **Capa de arranque y pantalla de bloqueo**: sustitución del tema `Tela` en GRUB (evitando el **fallo de renderizado con JPEG progresivo de 11 MB** mediante conversión con Pillow a JPEG baseline oscurecido de `246 KB`); transición oscura minimalista `bgrt` en Plymouth; **personalización no destructiva de GDM** (recompilación `.gresource` + `update-alternatives` + aislamiento de permisos de `gdm`); análisis del fallo de variables locales con `trap RETURN` bajo `set -euo pipefail` en Bash; cierre del ciclo en la pantalla de bloqueo + **matriz rápida de reversión global y lista de verificación para ambos equipos** | ✅ Publicado |

### Parte 2 · Suite de terminal y productividad para herramientas de desarrollo (#6–#8)

| # | Artículo | Capa abordada y puntos clave de ingeniería | Estado |
| :-: | :--- | :--- | :-: |
| 06 | [Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/) | **Capa IDE C/C++ en terminal**: transformación no invasiva de `vimplus` sustituyendo el obsoleto YCM por `coc.nvim` + `clangd`, con autocompletado, navegación, documentación flotante y renombrado completos, además de vista previa dual de Markdown en navegador (`<F7>/<F8>`) y terminal con `glow` | ✅ Publicado |
| 07 | [Sin migrar a Neovim: transforma Vim 9 + vimplus en un editor moderno con cristal esmerilado oscuro sin cambios invasivos](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | **Capa de estética y rendimiento del editor en terminal**: modificando solo 3 archivos personalizados de usuario, aplica fondo transparente por capas `Catppuccin Mocha`, ventanas flotantes de `coc.nvim` con bordes redondeados y fondo oscuro sólido, Airline con estilo cápsula, líneas de indentación nativas `leadmultispace` de Vim 9, arranque en frío de ~130 ms y protección por buffer validada en ambos equipos con apertura en 33.7 ms para archivos grandes >2 MB | ✅ Publicado |
| 08 | [Personalización integral y alineación de productividad en herramientas de desarrollo de Ubuntu: guía completa para VS Code / Cursor / tmux / Git Delta / fzf / Typora](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | **Capa de cierre visual y productividad del stack de desarrollo**: ajuste fino de VS Code y Cursor con alineación dual de `clangd`, barra de estado en cápsula nativa de `tmux` sin plugins con color verdadero, subrayado ondulado y portapapeles de doble canal, cadena de productividad en terminal `delta`/`fzf`/`fd`/`zoxide`/`bat` y cierre visual en Typora / Guake / gedit | ✅ Publicado |
| 09 | [Vim 9 + vimplus: solución de fallos en tmux, CoC y blur](/es/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/) | **Capa de diagnóstico y solución de fallos para Vim 9**: verificación de opciones compiladas, paso transparente de color verdadero de 24-bit y subrayado ondulado en `tmux`, transparencia esmerilada rota y ventanas flotantes sólidas, glifos rotos en Airline, errores de `coc.nvim` + `clangd` y contaminación global por archivos grandes | ✅ Publicado |
| 10 | [Ubuntu Fcitx5: fallos de chino en Chrome, VS Code y Qt5](/es/2026/12/10/linux-tools/ubuntu-gnome/08-fcitx5-chinese-ime-troubleshooting-cheatsheet/) | **Capa de diagnóstico y solución de fallos para IME**: diagnóstico en 30 segundos con `fcitx5-diagnose` / `im-config`, conflicto con IBus, paquetes frontend GTK/Qt y enlace simbólico para bibliotecas Qt5 integradas, adaptación X11/Wayland en Chrome y VS Code, Preedit y redespliegue de Rime | ✅ Publicado |

---

## Recomendaciones de lectura y réplica

- **Si acabas de instalar Ubuntu y quieres montar toda la estación de desarrollo desde cero**: sigue el orden `#1 → #2 → #3 → #4 → #5` para configurar primero las extensiones y hábitos de GNOME, continuar por la base visual, fuentes, método de entrada, aplicaciones y ciclo de arranque/bloqueo, y cerrar pasando la lista de verificación final de `#5`; después completa el entorno con `#6 vimplus`, `#7` (estética y rendimiento de Vim 9) y `#8` (alineación de productividad de herramientas de desarrollo).
- **Si solo necesitas resolver un bug puntual**: no hace falta seguir toda la serie desde el principio; salta directamente al capítulo que corresponda a tu síntoma:
  - **Acabas de instalar el sistema y no sabes qué extensiones elegir, dudas entre X11/Wayland o notas un consumo alto de memoria en GNOME** → ve directo al [#1](/es/2026/04/02/linux-tools/gnome-setup/);
  - **Nautilus y Nemo tienen niveles distintos de cristal esmerilado, en 22.04 Nautilus no se desenfoca o la barra superior deja artefactos** → ve directo al [#2](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) para revisar mayúsculas en `WM_CLASS`, profundidad de color X11 y `hacks-level=3`;
  - **Editaste `fonts.conf` con `<alias>` pero el sistema sigue cayendo en `Noto Sans CJK SC`, los Emoji a color se ven en blanco o dejaron de funcionar `Ctrl+C` en Chrome / `Win+D`** → ve directo al [#3](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/);
  - **Las aplicaciones Qt5 siguen saliendo con fondo blanco brillante o los cambios en `Preferences` de Chrome se pierden al reiniciar** → ve directo al [#4](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) para aplicar la paleta `qt5ct` y el script sin conexión;
  - **GRUB se queda en negro al cambiar el fondo HD, quieres personalizar GDM sin miedo a que una actualización lo rompa o tu script Shell falla con variable no definida en `trap RETURN`** → ve directo al [#5](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/);
  - **Quieres montar rápido un entorno Vim para C/C++ y Markdown sin compilar YCM** → ve directo al [#6](/es/2026/04/01/linux-tools/vimplus-setup/);
  - **No quieres migrar a Neovim y buscas llevar el clásico Vim 9 + `vimplus` a una estética de cristal esmerilado oscuro con Catppuccin evitando bloqueos en archivos grandes** → ve directo al [#7](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/);
  - **Quieres alinear de una vez los detalles de VS Code / Cursor, la barra de estado en cápsula de `tmux` sin plugins, la cadena de productividad `git-delta` / `fzf` / `zoxide` y Typora / Guake / gedit** → ve directo al [#8](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/).

👉 Empieza por la guía base: [Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/) | O pasa directamente a la estética avanzada: [Base visual del escritorio, cristal esmerilado y solución de problemas en gestores de archivos duales](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)

---

## Réplica en un paso y repositorio de código abierto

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

---

*Registro de actualización: el 2026-12-04 se añadieron las soluciones a los problemas de contraste de gedit y Chrome bajo temas GTK3 semitransparentes y el repositorio de código abierto sin dependencias para réplica en un paso (`hippo0913/dotfiles`); toda la serie consta de 8 artículos principales, todos validados en paralelo en Ubuntu 22.04 y 24.04.*
