---
title: "Adiós a la fragmentación entre toolkits: suite CLI de terminal, Qt5, VS Code/Cursor y Chrome en modo oscuro unificado"
date: 2026-12-03 18:30:00
updated: 2026-12-04 14:15:00
tags:
  - Entorno Linux
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 4
description: "Unifica las capas de aplicaciones donde más suele romperse la estética de un escritorio Linux: despliega eza/bat/btop/fastfetch sin sudo, elimina la fractura de Qt5 mediante qt5ct con 21 roles de color y QSS, y sincroniza sin pérdidas VS Code/Cursor y Chrome en modo oscuro (con script seguro --restore)."
cover: /img/ubuntu-gnome/03-ecosystem-cover.webp
---

Tras completar en las dos entregas anteriores la base de cristal esmerilado del escritorio, la vinculación fuerte en `fontconfig` y el ajuste de `fcitx5`, el escritorio en reposo ya luce muy sólido. Sin embargo, el típico «momento en que se rompe la ilusión» al personalizar Linux suele llegar justo en el segundo en que empiezas a trabajar:

1. Abres tu cuidada terminal con cristal esmerilado, tecleas `ls`, `cat` o `top`, y la pantalla se llena de texto plano en blanco y negro de finales del siglo pasado;
2. Lanzas una aplicación Qt5 (un cliente de base de datos, una herramienta de capturas o un editor multimedia) y te recibe una ventana gris brillante con esquinas rectas e iconos rotos que abre una brecha en medio del escritorio oscuro;
3. Cambias a VS Code o Cursor para programar, y de repente cambia el grosor tipográfico entre el editor y la terminal integrada, el texto latino y CJK se desalinea y los iconos Nerd aparecen como recuadros vacíos;
4. Abres Chrome para consultar documentación y ves que la barra de pestañas, los menús y las fuentes predeterminadas de las páginas van cada uno por su lado; peor aún, sigues un tutorial para editar `Preferences` y, al reiniciar el navegador, tus cambios desaparecen misteriosamente.

En este artículo unificamos de una vez esas cuatro capas de aplicaciones donde más se nota la fragmentación. Mantenemos el mismo criterio de ingeniería de toda la serie: **despliegue íntegro en disco sin `sudo`** (binarios CLI en `~/.local/bin`, Qt5 mediante `qt5ct` en espacio de usuario, edición de editores conservando comentarios intactos y script seguro para Chrome con reversión `--restore`), con verificación concreta y retorno inmediato en cada bloque.

<!-- more -->

---

## 1. Suite visual CLI moderna para terminal (despliegue sin `sudo` en `~/.local/bin`)

En el [artículo anterior](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) dejamos fijada la tipografía de terminal en `Sarasa Term SC Nerd 14` (alineación estricta 2:1 entre CJK y latino + iconos Nerd), combinada con `Zsh + Powerlevel10k + Terminator` sobre fondo gris azulado oscuro (`#131722` con cursor `#89b4fa`) y transparencia sobre el fondo de pantalla.

Ahora desplegamos los 4 comandos diarios de mayor uso —`eza`, `bat`, `btop` y `fastfetch`— como binarios precompilados independientes dentro de `~/.local/bin/`: no requieren `sudo`, no tocan paquetes del sistema, evitan las versiones anticuadas de los repositorios oficiales de Ubuntu 22.04 y se sincronizan directamente entre los dos equipos (22.04 / 24.04) con `rsync`.

Primero comprueba que `~/.zshrc` coloca `~/.local/bin` al principio del `PATH`:

```bash
export PATH="$HOME/.local/bin:$PATH"
```

### 1.1 `eza`: sustituto de `ls` con iconos, directorios primero y estado de Git

`eza` es el sucesor comunitario activo de `exa`. Registra en `~/.zshrc` estos 4 alias frecuentes verificando previamente si el binario existe:

```bash
if command -v eza >/dev/null 2>&1; then
  alias ls='eza --icons=auto --group-directories-first'
  alias ll='eza -lh --icons=auto --git --group-directories-first'
  alias la='eza -lah --icons=auto --git --group-directories-first'
  alias lt='eza --tree --level=2 --icons=auto --group-directories-first'
fi
```

Esta combinación de opciones ahorra muchísimo tiempo en el trabajo diario:

- `--icons=auto`: muestra automáticamente los iconos de tipo de archivo Nerd en terminales interactivas (encajando al milímetro con `Sarasa Term SC Nerd`), pero elimina iconos y códigos ANSI en cuanto rediriges la salida por tubería a `grep` o `awk`, sin romper ningún script;
- `--group-directories-first`: agrupa siempre las carpetas delante de los archivos, haciendo mucho más ágil recorrer árboles de código fuente;
- `--git`: muestra el estado de preparación y modificación de Git de cada archivo directamente en `ll` y `la`;
- `lt`: vista rápida en árbol de dos niveles, mucho más limpia que teclear `tree` a mano al revisar directorios de configuración.

### 1.2 `bat`: resaltado para leer archivos, conservando el `cat` nativo

`bat` aporta resaltado de sintaxis, numeración de líneas y marcadores laterales de cambios de Git. Crea `~/.config/bat/config`:

```ini
# Modern dark bat configuration
--theme="OneHalfDark"
--style="numbers,changes,header"
--italic-text=always
```

A continuación añade en `~/.zshrc` un alias corto `catp`:

```bash
if command -v bat >/dev/null 2>&1; then
  alias catp='bat --paging=never'
fi
```

> **¿Por qué no hacer directamente `alias cat='bat'`?**
> En la práctica me ha jugado malas pasadas más de una vez: aunque `bat` suele degradarse cuando detecta tuberías, al concatenar archivos rápidamente, copiar texto limpio (sin números de línea ni marcos) o usar ciertos envoltorios de terminal interactivos, interceptar `cat` choca con años de memoria muscular. Mantener el `cat` nativo asegura compatibilidad del 100 % con cualquier script, y cuando quieres leer código o configuraciones con resaltado basta con teclear `catp <file>`.

### 1.3 `btop`: monitor del sistema transparente con bordes redondeados

Frente al clásico `top` monocromo o al aspecto más rígido de `htop`, `btop` aprovecha al máximo el color verdadero de 24 bits y las esquinas redondeadas. Esta es la configuración esencial validada en `~/.config/btop/btop.conf` (con el archivo de tema `adwaita-dark.theme` guardado en `~/.config/btop/themes/`):

```ini
color_theme = "~/.config/btop/themes/adwaita-dark.theme"
theme_background = False
truecolor = True
rounded_corners = True
graph_symbol = "braille"
update_ms = 1000
proc_sorting = "cpu lazy"
proc_tree = False
show_battery = False
```

El resultado visual depende sobre todo de estas tres líneas:

- `theme_background = False`: **el detalle decisivo**. Desactiva el fondo opaco del tema para dejar pasar el tono oscuro y el cristal esmerilado de Terminator, evitando un bloque negro opaco pegado dentro de la terminal;
- `rounded_corners = True` + `truecolor = True`: las esquinas redondeadas armonizan con `Fluent-round-Dark` en el escritorio;
- `graph_symbol = "braille"`: dibuja las gráficas de CPU, memoria y red con puntos braille, mucho más finos que los bloques gruesos bajo `Sarasa Term SC Nerd`. En equipos de escritorio conviene dejar `show_battery = False` para ganar espacio superior; en portátiles cámbialo a `True`.

### 1.4 `fastfetch`: panel azul cielo minimalista y sonda de verificación entre toolkits

`fastfetch` no sirve solo para hacer capturas llamativas: en esta serie cumple una función de ingeniería muy práctica, ya que **muestra en una sola ejecución el tema, los iconos y la fuente activos tanto en Qt como en GTK2/3/4**, lo que nos permitirá verificar al instante el ajuste de Qt5 en la siguiente sección.

Escribe `~/.config/fastfetch/config.jsonc`:

```jsonc
{
  "$schema": "https://github.com/fastfetch-cli/fastfetch/raw/dev/doc/json_schema.json",
  "logo": {
    "type": "small",
    "padding": {
      "top": 1,
      "left": 2,
      "right": 3
    }
  },
  "display": {
    "separator": "  ",
    "color": {
      "keys": "38;2;98;160;234",
      "title": "38;2;153;193;241"
    }
  },
  "modules": [
    "title",
    "separator",
    { "type": "os", "key": "OS      " },
    { "type": "kernel", "key": "Kernel  " },
    { "type": "uptime", "key": "Uptime  " },
    { "type": "de", "key": "DE      " },
    { "type": "wm", "key": "WM      " },
    { "type": "theme", "key": "Theme   " },
    { "type": "icons", "key": "Icons   " },
    { "type": "font", "key": "Font    " },
    { "type": "terminal", "key": "Term    " },
    { "type": "terminalfont", "key": "TermFont" },
    { "type": "cpu", "key": "CPU     " },
    { "type": "gpu", "key": "GPU     " },
    { "type": "memory", "key": "Memory  " },
    "break",
    "colors"
  ]
}
```

Esos dos colores RGB no son arbitrarios: `38;2;98;160;234` (`#62a0ea`) en `keys` y `38;2;153;193;241` (`#99c1f1`) en `title` pertenecen exactamente a la misma gama azul cielo que las carpetas de `Colloid-Dark` y los enlaces de la paleta Qt5 de 21 roles de la siguiente sección, logrando una cohesión cromática total.

![Captura real conjunta en Terminator: panel azul cielo de fastfetch, iconos de eza, resaltado OneHalfDark de bat y gráficas braille transparentes con esquinas redondeadas de btop](/img/ubuntu-gnome/03-terminal-cli-showcase.webp)

---

## 2. Eliminar la fragmentación en aplicaciones Qt5 (`QT_QPA_PLATFORMTHEME=qt5ct`, sin `sudo`)

### 2.1 ¿Por qué las aplicaciones Qt5 bajo GNOME vuelven siempre al aspecto gris retro?

Ubuntu GNOME es un entorno centrado en GTK y no ejecuta los servicios de integración de plataforma de KDE Plasma. Cuando arranca una aplicación Qt5, consulta al entorno mediante QPA (*Qt Platform Abstraction*) qué tema de plataforma aplicar; si falta la variable de entorno correspondiente, Qt5 cae directamente en su apariencia predeterminada gris claro:

- Ignora el tema oscuro `Fluent-round-Dark` de GNOME;
- No encuentra el paquete de iconos `Colloid-Dark` y muestra barras de herramientas con iconos monocromos incompletos;
- No sigue `Inter 11` y los diálogos de abrir/guardar archivo muestran el selector Qt clásico, totalmente desentonado.

La solución más ligera en espacio de usuario es **`qt5ct`** (*Qt5 Configuration Tool*; basta con que el complemento `qt5ct` esté instalado en el sistema, ya que toda la configuración, la paleta, el QSS y las variables viven dentro del directorio del usuario sin `sudo`). En cuanto inyectas en la sesión de escritorio:

```text
QT_QPA_PLATFORMTHEME=qt5ct
```

todos los programas Qt5 leen automáticamente `~/.config/qt5ct/qt5ct.conf` al arrancar, unificando estilo de renderizado, paleta de colores, iconos, fuentes, diálogos de archivos y hojas de estilo QSS.

### 2.2 Archivo de configuración principal: `~/.config/qt5ct/qt5ct.conf`

Crea los subdirectorios necesarios:

```bash
mkdir -p ~/.config/qt5ct/{colors,qss}
```

Escribe esta versión limpia y verificada de `~/.config/qt5ct/qt5ct.conf` (conservando únicamente apariencia, tipografía e interacción):

```ini
[Appearance]
color_scheme_path=/home/<user>/.config/qt5ct/colors/fluent-round-dark.conf
custom_palette=true
icon_theme=Colloid-Dark
standard_dialogs=gtk3
style=Fusion

[Fonts]
fixed="Sarasa Term SC Nerd,13,-1,5,50,0,0,0,0,0"
general="Inter,11,-1,5,50,0,0,0,0,0"

[Interface]
activate_item_on_single_click=1
buttonbox_layout=3
cursor_flash_time=1200
dialog_buttons_have_icons=1
double_click_interval=400
gui_effects=@Invalid()
keyboard_scheme=2
menus_have_icons=true
show_shortcuts_in_context_menus=true
stylesheets=/home/<user>/.config/qt5ct/qss/fluent-round-dark.qss
toolbutton_style=4
underline_shortcut=1
wheel_scroll_lines=3
```

Hay 4 puntos críticos que debes comprobar:

1. **Rutas obligatoriamente absolutas**: `color_scheme_path` y `stylesheets` dentro de `qt5ct.conf` **no expanden `~` ni `$HOME`**; sustituye `/home/<user>` por la ruta absoluta real de tu `$HOME`.
2. **`style=Fusion` + `custom_palette=true`**: `Fusion` es el motor multiplataforma más estable de Qt y el que mejor responde a paletas personalizadas y QSS, evitando controles desplazados o texto blanco sobre fondo blanco frecuentes en puentes de terceros hacia GTK2.
3. **`icon_theme=Colloid-Dark` + `standard_dialogs=gtk3`**: los iconos coinciden exactamente con el escritorio y `standard_dialogs=gtk3` hace que los cuadros de «Abrir / Guardar archivo» invoquen directamente el selector GTK3 nativo.
4. **Tamaños tipográficos alineados con GNOME**: `general="Inter,11,..."` equivale a `font-name='Inter 11'` y `fixed="Sarasa Term SC Nerd,13,..."` equivale a `monospace-font-name='Sarasa Term SC Nerd 13'`; gracias a la vinculación fuerte de `fontconfig` del artículo anterior, las etiquetas CJK en Qt5 caen automáticamente en `HarmonyOS Sans SC`.

### 2.3 Paleta de 21 roles + QSS redondeado: esculpir `Fusion` a imagen de `Fluent-round-Dark`

Activar un esquema oscuro básico en `Fusion` no basta; para que resulte imposible distinguir a simple vista si una ventana es GTK o Qt hacen falta dos capas complementarias —**paleta base + refinamiento con QSS**:

- **Paleta de 21 roles (`fluent-round-dark.conf`)**: define las tres tablas completas de `QPalette` —`active_colors` (ventana enfocada), `inactive_colors` (sin foco) y `disabled_colors` (controles deshabilitados)— sobre sus 21 roles estándar. El fondo principal `#202020`, los campos de entrada `#262626`, las filas alternas `#2b2b2b` y las superficies de botón `#323232` replican exactamente la escala de grises medida de `Fluent-round-Dark` en el artículo n.º 2; el resaltado de selección se fija en `#3584e4` (a juego con el azul cielo de `Colloid-Dark`), desaturándose suavemente a `#2c68b0` al perder el foco, y los enlaces usan `#62a0ea` / `#99c1f1` igual que `fastfetch`. Al actuar sobre el `QPalette` subyacente, incluso las aplicaciones Qt5 con controles personalizados complejos mantienen un contraste legible sin inversiones de color inesperadas.
- **Hoja de estilos con bordes redondeados (`fluent-round-dark.qss`)**: los controles nativos de `Fusion` son demasiado cuadrados y sus barras de desplazamiento algo gruesas. El QSS redondea `QToolTip`, `QMenu`, `QPushButton`, `QLineEdit` / `QComboBox` y `QTabBar::tab` a `6px`–`8px`, ilumina con `#3584e4` el borde de los campos enfocados, el botón principal predeterminado y la línea inferior de la pestaña activa, y convierte las barras de desplazamiento verticales y horizontales en pistas transparentes de `8px` con tiradores flotantes de `4px` de radio.

A continuación tienes tanto la paleta como el QSS completos probados en máquina real, listos para copiar:

<details>
<summary>Desplegar paleta completa de 21 roles: ~/.config/qt5ct/colors/fluent-round-dark.conf</summary>

```ini
[ColorScheme]
active_colors=#ffeceff4, #ff323232, #ff484848, #ff3c3c3c, #ff1e1e1e, #ff282828, #ffeceff4, #ffffffff, #ffeceff4, #ff262626, #ff202020, #ff141414, #ff3584e4, #ffffffff, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffeceff4, #ff2c2c2c, #ffeceff4, #80eceff4
disabled_colors=#ff7a7a7a, #ff2b2b2b, #ff3c3c3c, #ff333333, #ff1a1a1a, #ff232323, #ff7a7a7a, #ffaaaaaa, #ff7a7a7a, #ff222222, #ff202020, #ff141414, #ff2b4c75, #ffaaaaaa, #ff4b72a3, #ff6c87a8, #ff272727, #ff7a7a7a, #ff2c2c2c, #ff999999, #50eceff4
inactive_colors=#ffd8dee9, #ff303030, #ff454545, #ff3a3a3a, #ff1e1e1e, #ff282828, #ffd8dee9, #ffffffff, #ffd8dee9, #ff262626, #ff202020, #ff141414, #ff2c68b0, #ffeceff4, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffd8dee9, #ff2c2c2c, #ffeceff4, #70eceff4
```

</details>

<details>
<summary>Desplegar hoja de estilos QSS redondeada completa: ~/.config/qt5ct/qss/fluent-round-dark.qss</summary>

```css
/* Fluent-round-Dark aligned Qt5 stylesheet (qt5ct) */

QToolTip {
  color: #eceff4;
  background-color: #2c2c2c;
  border: 1px solid #444444;
  border-radius: 6px;
  padding: 4px 8px;
}

QMenu {
  background-color: #262626;
  border: 1px solid #3c3c3c;
  border-radius: 8px;
  padding: 4px;
}

QMenu::item {
  padding: 6px 20px 6px 12px;
  border-radius: 6px;
}

QMenu::item:selected {
  background-color: #3584e4;
  color: #ffffff;
}

QPushButton {
  background-color: #323232;
  border: 1px solid #424242;
  border-radius: 6px;
  padding: 5px 12px;
  min-height: 20px;
}

QPushButton:hover {
  background-color: #3c3c3c;
  border-color: #525252;
}

QPushButton:pressed {
  background-color: #2a2a2a;
}

QPushButton:default {
  background-color: #3584e4;
  border-color: #3584e4;
  color: #ffffff;
}

QLineEdit, QPlainTextEdit, QTextEdit, QSpinBox, QDoubleSpinBox, QComboBox {
  background-color: #262626;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
  padding: 4px 8px;
}

QLineEdit:focus, QPlainTextEdit:focus, QTextEdit:focus, QSpinBox:focus, QDoubleSpinBox:focus, QComboBox:focus {
  border: 1px solid #3584e4;
}

QTabBar::tab {
  background-color: #282828;
  border: 1px solid #383838;
  border-bottom: none;
  border-top-left-radius: 6px;
  border-top-right-radius: 6px;
  padding: 6px 14px;
  margin-right: 2px;
}

QTabBar::tab:selected {
  background-color: #323232;
  border-bottom: 2px solid #3584e4;
}

QScrollBar:vertical {
  background: transparent;
  width: 8px;
  margin: 2px;
}

QScrollBar:horizontal {
  background: transparent;
  height: 8px;
  margin: 2px;
}

QScrollBar::handle:vertical, QScrollBar::handle:horizontal {
  background: #4e4e4e;
  border-radius: 4px;
  min-height: 24px;
  min-width: 24px;
}

QScrollBar::handle:hover {
  background: #6a6a6a;
}

QScrollBar::add-line, QScrollBar::sub-line, QScrollBar::add-page, QScrollBar::sub-page {
  background: none;
  border: none;
  width: 0px;
  height: 0px;
}
```

</details>

### 2.4 Inyectar la variable de entorno de usuario y verificar con `fastfetch`

Para que tanto el lanzador gráfico de GNOME como la terminal hereden la variable, escríbela en el directorio de variables de usuario de `systemd` (sin `sudo`) y añade un respaldo en `~/.profile`:

```bash
mkdir -p ~/.config/environment.d
printf 'QT_QPA_PLATFORMTHEME=qt5ct\n' > ~/.config/environment.d/qt5ct.conf

grep -q 'QT_QPA_PLATFORMTHEME=qt5ct' ~/.profile 2>/dev/null || \
  printf '\nexport QT_QPA_PLATFORMTHEME=qt5ct\n' >> ~/.profile
```

Cierra sesión y vuelve a entrar en GNOME (o ejecuta temporalmente `export QT_QPA_PLATFORMTHEME=qt5ct` en la terminal actual para probar al instante) y lanza `fastfetch`. Si obtienes estas tres líneas, GTK y Qt5 han quedado perfectamente sincronizados:

```text
Theme     Fusion [Qt], Fluent-round-Dark [GTK2/3/4]
Icons     Colloid-Dark [Qt], Colloid-Dark [GTK2/3/4]
Font      Inter (11pt) [Qt], Inter (11pt) [GTK2/3/4]
```

![Captura real de qt5ct tras aplicar la paleta Fluent-round-Dark y el QSS redondeado, junto con la verificación alineada [Qt]/[GTK2/3/4] en fastfetch](/img/ubuntu-gnome/03-qt5-before-after.webp)

---

## 3. Sincronización de editores: VS Code y Cursor sin pérdida de comentarios

Escribir código ocupa más de la mitad del tiempo frente al escritorio. Si el editor mantiene el tema predeterminado `Dark+` o una fuente monoespaciada distinta, el salto visual al pasar de Terminator a VS Code o Cursor sigue siendo evidente.

### 3.1 Instalar de una vez el tema y los iconos de archivo en ambos editores

VS Code y Cursor gestionan directorios de extensiones independientes; instalamos las dos extensiones clave en ambos desde la CLI:

```bash
# VS Code
code --install-extension catppuccin.catppuccin-vsc
code --install-extension pkief.material-icon-theme

# Cursor (si la CLI de cursor está instalada)
cursor --install-extension catppuccin.catppuccin-vsc
cursor --install-extension pkief.material-icon-theme
```

La elección de `Catppuccin Mocha` + `Material Icon Theme` es muy directa: el fondo gris azulado profundo y los tonos suaves de `Mocha` comparten la misma gama oscura de baja saturación que `Fluent-round-Dark` y la paleta de Terminator (`#131722` + `#89b4fa`), permitiendo programar durante horas sin fatiga ocular; por su parte, los iconos planos de color de `Material Icon Theme` enlazan visualmente con `eza` en la terminal y `Colloid-Dark` en el sistema.

### 3.2 Modificar `settings.json` sin pérdidas (aviso: no sobrescribas JSONC con `jq`)

La configuración de usuario de VS Code reside en `~/.config/Code/User/settings.json` y la de Cursor en `~/.config/Cursor/User/settings.json`.

Conviene evitar un error clásico: **ambos archivos `settings.json` utilizan en realidad formato JSONC (*JSON with Comments*)**, que admite comentarios de línea `//`, bloques `/* */` y comas finales. Si ejecutas un comando habitual como `jq '. + {...}' settings.json`, en el mejor de los casos fallará al encontrar comentarios, y en el peor borrará todas las anotaciones que habías ido guardando.

La vía segura consiste en respaldar primero el archivo y combinar dentro del propio editor las claves siguientes (manteniendo intactos los comentarios y el resto de ajustes de plugins):

```bash
# Hacer copia de seguridad antes de modificar
cp ~/.config/Code/User/settings.json ~/.config/Code/User/settings.json.bak 2>/dev/null || true
cp ~/.config/Cursor/User/settings.json ~/.config/Cursor/User/settings.json.bak 2>/dev/null || true
```

Claves esenciales a integrar en `settings.json`:

```jsonc
{
  "workbench.colorTheme": "Catppuccin Mocha",
  "workbench.iconTheme": "material-icon-theme",
  "editor.fontFamily": "'Sarasa Term SC Nerd', 'JetBrains Mono', Consolas, monospace",
  "terminal.integrated.fontFamily": "'Sarasa Term SC Nerd', monospace",
  "editor.fontWeight": "400",
  "editor.fontLigatures": true
}
```

Tres detalles afinados en uso real:

- **`Sarasa Term SC Nerd` al frente de `editor.fontFamily`**: mantiene la relación estricta 2:1 entre comentarios en chino y código latino (especialmente agradable en tablas Markdown, diagramas ASCII o comentarios alineados), dejando `'JetBrains Mono', Consolas, monospace` como cadena de respaldo;
- **Declaración explícita en `terminal.integrated.fontFamily`**: asegura que Powerlevel10k, `eza` y `btop` dentro de la terminal integrada del editor rendericen todos los iconos y curvas sin recuadros rotos;
- **`editor.fontWeight: "400"` + `editor.fontLigatures: true`**: fija el peso regular 400 para evitar suavizados finos en ciertos renderizados de Linux y habilita ligaduras de programación como `=>`, `!==`, `->` o `<=`.

![Captura real de VS Code con Catppuccin Mocha, Material Icon Theme y ligaduras de programación con Sarasa Term SC Nerd](/img/ubuntu-gnome/03-vscode-cursor-mocha.webp)

---

## 4. Integración oscura de Chrome (cómo evitar sobrescrituras + script seguro con `--restore`)

Una vez alineados la terminal, Qt5 y los editores, el último foco habitual de ruptura visual es Chrome. Mucha gente intenta editar `~/.config/google-chrome/Default/Preferences` para ajustar su tema oscuro y comprueba que al reiniciar el navegador todo ha desaparecido. Veamos primero por qué ocurre y después pasemos a un script definitivo.

### 4.1 Diagnóstico: ¿por qué editar `Preferences` con Chrome abierto siempre fracasa?

Al iniciarse, Chrome carga completo en memoria el archivo `~/.config/google-chrome/Default/Preferences`. Si editas el archivo en disco mientras Chrome sigue ejecutándose —incluso tras cerrar la ventana si siguen vivos procesos en segundo plano de extensiones—, **en el siguiente guardado periódico o al cerrarse correctamente Chrome volcará su estado en memoria sobre el disco**, borrando al instante las claves de tema y fuentes que acababas de escribir.

De ahí una regla inflexible al modificar la configuración de Chrome: **comprobar primero que no quede ningún proceso de Chrome en ejecución y, solo entonces, respaldar y escribir de forma atómica en disco**.

### 4.2 Claves y enumeraciones clave de Chromium en Linux

Para que Chrome adopte por completo el marco oscuro de GNOME y nuestra pila tipográfica en Linux, basta con tocar exactamente 3 rutas dentro del JSON de `Preferences` (sin tocar marcadores, extensiones, cuentas ni cookies):

1. **`extensions.theme.system_theme`** (enumeración de integración con el tema del sistema en Chromium para Linux):
   - `0` = **`Classic`** (tema clásico predeterminado de Chromium, sin seguir el marco GTK)
   - `1` = **`GTK`** (sigue el tema GTK actual de GNOME)
   - `2` = **`QT`** (sigue el tema Qt)
   **Aviso importante**: bajo temas GTK3 con `headerbar` semitransparente como `Fluent-round-Dark`, activar la integración GTK (`system_theme = 1`) hace que Chrome mapee incorrectamente la barra superior semitransparente como fondo gris con texto oscuro, provocando que **el contraste de las pestañas inactivas y los grupos de pestañas se desplome hasta volverse ilegible**. Por ello, la mejor práctica es mantener **`0` (tema Classic) + `color_scheme2 = 2` (modo oscuro)**, sincronizando únicamente las tres familias tipográficas web sin activar la integración con el marco GTK.
2. **`browser.theme.color_scheme2 = 2`**:
   Fija explícitamente el esquema de color oscuro del navegador (`2` = oscuro), manteniendo la barra de pestañas, la barra de direcciones y las páginas internas de configuración en un modo oscuro nativo de alto contraste y evitando destellos blancos cuando cambian variables de sesión del escritorio.
3. **`webkit.webprefs.fonts`**:
   Alinea las fuentes web predeterminadas con el sistema tipográfico de esta serie:
   - `standard` / `sansserif`: `Inter` para escritura general (`Zyyy`) y `HarmonyOS Sans SC` para chino simplificado (`Hans`);
   - `fixed` (bloques de código / monoespaciado): `Sarasa Term SC Nerd` tanto para `Zyyy` como para `Hans`.

### 4.3 `apply-chrome-theme.sh`: guarda contra sobrescrituras + escritura atómica + `--restore`

Editar a mano un archivo `Preferences` minificado de decenas de miles de líneas facilita cometer errores de sintaxis JSON y olvidar la copia de seguridad. Por eso lo encapsulamos en un script sin dependencias externas (solo Bash y Python 3 del sistema) en `~/.local/bin/apply-chrome-theme.sh` con 4 capas de protección:

1. **Comprobación anti-sobrescritura de procesos**: usa coincidencia exacta de nombre de proceso (`pgrep -x chrome` / `pgrep -x google-chrome`, evitando deliberadamente `pgrep -f chrome` para no coincidir con el nombre del propio script) y aborta con error si detecta Chrome en ejecución;
2. **Copia de seguridad automática con marca de tiempo**: antes de cada modificación copia el archivo original a `~/.local/share/chrome-theme-backups/` y actualiza el enlace simbólico `latest`;
3. **Archivo temporal en el mismo directorio + reemplazo atómico con `os.replace()`**: utiliza el módulo estándar `json` de Python para fusionar con precisión únicamente los 3 nodos objetivo y sustituye el archivo atómicamente, impidiendo archivos `Preferences` corruptos ante fallos intermedios;
4. **Reversión integrada con `--restore`**: si quieres deshacer los cambios en cualquier momento, cierra Chrome y ejecuta `--restore` para restaurar la configuración exacta previa.

<details>
<summary>Desplegar script completo apply-chrome-theme.sh</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

PROFILE="Default"
MODE="apply"
RESTORE_TARGET=""

usage() {
  cat <<'EOF'
Usage:
  apply-chrome-theme.sh [--profile <ProfileName>]
  apply-chrome-theme.sh --restore [backup_file] [--profile <ProfileName>]

Options:
  --profile <name>   Chrome profile directory under ~/.config/google-chrome (default: Default)
  --restore [file]   Restore Preferences from latest backup (or a specific backup file)
  -h, --help         Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile)
      [[ $# -ge 2 ]] || { echo "[ERROR] --profile requires an argument." >&2; exit 1; }
      PROFILE="$2"
      shift 2
      ;;
    --restore)
      MODE="restore"
      if [[ $# -ge 2 && "$2" != --* ]]; then
        RESTORE_TARGET="$2"
        shift 2
      else
        shift
      fi
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown argument: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

CHROME_DIR="$HOME/.config/google-chrome"
PREFS_FILE="$CHROME_DIR/$PROFILE/Preferences"
BACKUP_DIR="$HOME/.local/share/chrome-theme-backups/$PROFILE"
LATEST_LINK="$BACKUP_DIR/latest.bak"

ensure_chrome_stopped() {
  if pgrep -x chrome >/dev/null 2>&1 || pgrep -x google-chrome >/dev/null 2>&1; then
    echo "[ERROR] Detected running Google Chrome process." >&2
    echo "        Please close all Chrome windows (and background apps) first so your changes are not overwritten." >&2
    exit 1
  fi
}

ensure_chrome_stopped

if [[ "$MODE" == "restore" ]]; then
  SRC="${RESTORE_TARGET:-$LATEST_LINK}"
  if [[ ! -f "$SRC" ]]; then
    echo "[ERROR] Backup file not found: $SRC" >&2
    exit 1
  fi
  mkdir -p "$(dirname "$PREFS_FILE")"
  cp -a "$SRC" "$PREFS_FILE"
  echo "[OK] Restored $PREFS_FILE from $(readlink -f "$SRC")"
  exit 0
fi

if [[ ! -f "$PREFS_FILE" ]]; then
  echo "[ERROR] Preferences file not found: $PREFS_FILE" >&2
  echo "        Launch Chrome once with profile '$PROFILE', close it, then re-run this script." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/Preferences.$STAMP.bak"
cp -a "$PREFS_FILE" "$BACKUP_FILE"
ln -sfn "$BACKUP_FILE" "$LATEST_LINK"
echo "[OK] Backed up original Preferences -> $BACKUP_FILE"

python3 - "$PREFS_FILE" <<'PY'
import json
import os
import sys
import tempfile

prefs_path = sys.argv[1]

with open(prefs_path, "r", encoding="utf-8") as f:
    data = json.load(f)

# 1. Chromium Linux system theme enum: 0 = Classic, 1 = GTK, 2 = QT
# Keep Classic (0) under translucent GTK3 themes like Fluent-round-Dark to avoid gray/low-contrast inactive tabs
ext_theme = data.setdefault("extensions", {}).setdefault("theme", {})
ext_theme["system_theme"] = 0

# 2. Explicit dark color scheme: 2 = Dark
browser_theme = data.setdefault("browser", {}).setdefault("theme", {})
browser_theme["color_scheme2"] = 2

# 3. Align web fallback fonts with Inter / HarmonyOS Sans SC / Sarasa Term SC Nerd
fonts = data.setdefault("webkit", {}).setdefault("webprefs", {}).setdefault("fonts", {})
fonts.setdefault("standard", {}).update({
    "Zyyy": "Inter",
    "Hans": "HarmonyOS Sans SC",
})
fonts.setdefault("sansserif", {}).update({
    "Zyyy": "Inter",
    "Hans": "HarmonyOS Sans SC",
})
fonts.setdefault("fixed", {}).update({
    "Zyyy": "Sarasa Term SC Nerd",
    "Hans": "Sarasa Term SC Nerd",
})

# Atomic write in the same directory to prevent partial writes
prefs_dir = os.path.dirname(prefs_path)
fd, tmp_path = tempfile.mkstemp(prefix=".Preferences.", suffix=".tmp", dir=prefs_dir)
try:
    with os.fdopen(fd, "w", encoding="utf-8") as tmp_f:
        json.dump(data, tmp_f, ensure_ascii=False, separators=(",", ":"))
        tmp_f.flush()
        os.fsync(tmp_f.fileno())
    os.replace(tmp_path, prefs_path)
except Exception:
    if os.path.exists(tmp_path):
        os.unlink(tmp_path)
    raise
PY

echo "[OK] Updated Chrome Classic dark theme & web fonts in: $PREFS_FILE"
echo "     Re-open Chrome to verify. To roll back later, close Chrome and run:"
echo "     $0 --restore --profile $PROFILE"
```

</details>

Otorga permisos de ejecución y úsalo en dos pasos:

```bash
chmod +x ~/.local/bin/apply-chrome-theme.sh

# 1. Cerrar Chrome por completo antes de aplicar los cambios
~/.local/bin/apply-chrome-theme.sh

# Para revertir en cualquier momento (cerrar Chrome primero igualmente)
~/.local/bin/apply-chrome-theme.sh --restore
```

Al volver a abrir Chrome, verifica tres aspectos para darlo por validado:
1. La barra de pestañas, la barra de direcciones y los grupos de pestañas muestran un aspecto oscuro nativo nítido y de alto contraste (sin el fondo gris con texto oscuro provocado por el mapeo GTK semitransparente);
2. Al abrir `chrome://settings/appearance`, el tema aparece como Classic + modo oscuro y las fuentes estándar, sin serifas y de ancho fijo reflejan nuestra pila tipográfica;
3. Al abrir cualquier página de documentación técnica o código, el texto mixto se lee nítido y los bloques monoespaciados se alinean con comodidad.

![Captura real de Chrome con marco oscuro GTK activado y fuentes unificadas Inter / HarmonyOS Sans SC / Sarasa](/img/ubuntu-gnome/03-chrome-dark-gtk.webp)

---

## 5. Reversión en un paso y adelanto del siguiente artículo

Todos los cambios de este artículo viven dentro del directorio del usuario y los cuatro módulos son completamente independientes entre sí, por lo que puedes revertir cualquiera de ellos en cuestión de segundos:

| Módulo | Reversión rápida |
| :--- | :--- |
| Suite CLI de terminal | Eliminar los alias de `eza`/`catp` en `~/.zshrc` y retirar `~/.config/{bat,btop,fastfetch}` junto con `~/.local/bin/{eza,bat,btop,fastfetch}` |
| Apariencia Qt5 | Eliminar `~/.config/environment.d/qt5ct.conf` y limpiar `QT_QPA_PLATFORMTHEME=qt5ct` en `~/.profile` (o mover `~/.config/qt5ct/` como respaldo), y volver a iniciar sesión |
| VS Code / Cursor | Restaurar la copia `settings.json.bak` sobre `settings.json` y ejecutar `--uninstall-extension` si lo deseas |
| Tema oscuro de Chrome | Cerrar completamente Chrome y ejecutar `~/.local/bin/apply-chrome-theme.sh --restore` |

Llegados a este punto, una vez dentro del escritorio GNOME —desde la barra superior, el Dock, los dos gestores de archivos, las fuentes y el método de entrada hasta las herramientas CLI, Qt5, VS Code / Cursor y Chrome— disfrutas de una experiencia oscura coherente y sin fracturas visuales.

Sin embargo, aún quedan diez segundos que rompen la inmersión: **el recorrido desde que pulsas el botón de encendido hasta introducir tu contraseña y entrar al escritorio** —el menú GRUB morado por defecto, una animación de arranque desconectada, la pantalla de inicio GDM violácea y un fondo de pantalla de bloqueo que no encaja. En el siguiente artículo cerraremos el último tramo **GRUB → Plymouth → GDM → pantalla de bloqueo** con una solución no destructiva y reversible, acompañada de la matriz rápida de reversión global de toda la serie.

---

## Navegación de la serie

| # | Artículo | Contenido clave |
| :---: | :--- | :--- |
| `#0` | [Configuración de Estación Ubuntu · Índice](/es/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Arquitectura integral, línea base en doble equipo y hoja de ruta de la serie |
| `#1` | [Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/) | Base inicial: instalación de extensiones GNOME, hábitos de ventanas y elección entre X11 y Wayland |
| `#2` | [Base visual del escritorio, cristal esmerilado y solución de problemas en gestores de archivos duales](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent-round-Dark, Colloid-Dark, Blur my Shell y transparencia en Nautilus/Nemo |
| `#3` | [Sistema de fuentes, vinculación estricta en `fontconfig`, `fcitx5` y solución de atajos](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, vinculación fuerte, fcitx5 y solución de Win+D |
| **`#4`** | **👉 Artículo actual: [Adiós a la fragmentación entre toolkits: suite CLI de terminal, Qt5, VS Code/Cursor y Chrome en modo oscuro unificado](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)** | **CLI moderno de terminal, paleta qt5ct de 21 roles + QSS, editores sin pérdidas y script seguro para Chrome** |
| `#5` | [Ciclo visual completo de GRUB, Plymouth y GDM hasta la pantalla de bloqueo](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | Cohesión oscura en toda la secuencia de arranque, GDM no destructivo vía update-alternatives y matriz global de reversión |
| `#6` | [Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/) | Suite de desarrollo en terminal: vimplus + coc.nvim + clangd y vista previa de Markdown |
| `#7` | [Sin migrar a Neovim: transforma Vim 9 + vimplus en un editor moderno con cristal esmerilado oscuro sin cambios invasivos](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fondo transparente Catppuccin Mocha, ventanas flotantes sólidas con bordes redondeados, barra en cápsula y protección frente a bloqueos con archivos grandes |
| `#8` | [Personalización integral y alineación de productividad en herramientas de desarrollo de Ubuntu: guía completa para VS Code / Cursor / tmux / Git Delta / fzf / Typora](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Ajuste fino de VS Code/Cursor, barra de estado en cápsula nativa de tmux sin plugins, cadena de productividad delta/fzf/fd/zoxide y cierre visual en Typora/Guake/gedit |
