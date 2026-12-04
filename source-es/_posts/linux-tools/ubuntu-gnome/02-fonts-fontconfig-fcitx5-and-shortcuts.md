---
title: "Renderizado de fuentes en Ubuntu, vinculación estricta en fontconfig, personalización de fcitx5 y solución de atajos"
date: 2026-12-03 18:20:00
updated: 2026-12-03 22:05:00
tags:
  - Entorno Linux
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 3
description: "Cómo construir el sistema tipográfico Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd en Ubuntu, resolver el fallo de <alias> en fontconfig, calibrar tamaños de fuente, sincronizar dos equipos con rsync, estilizar fcitx5 con macOS-dark y corregir el fallo de Ctrl+C en Chrome y el conflicto de Win+D."
cover: /img/ubuntu-gnome/02-fonts-cover.webp
---

En el artículo anterior dejamos pulidos [la base visual de cristal esmerilado oscuro y la coherencia entre los dos gestores de archivos Nautilus y Nemo](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/), pero aquello a lo que realmente miras diez horas al día es **el texto y la experiencia de entrada**.

En cuanto empiezas a programar a buen ritmo, leer documentación y cambiar de ventana constantemente, estos cuatro problemas frecuentes arruinan rápidamente la sensación del escritorio recién configurado:

1. **Fuentes mixtas borrosas y desalineación en la terminal**: las fuentes de respaldo predeterminadas presentan saltos bruscos de grosor, los caracteres chinos y latinos no se alinean en la terminal, y las tablas, árboles de directorios e iconos de barra de estado aparecen torcidos o como recuadros vacíos;
2. **`fonts.conf` configurado como si no existiera**: escribes `<alias>` en `~/.config/fontconfig/fonts.conf` siguiendo los tutoriales habituales, ejecutas `fc-match` y el sistema sigue cayendo en `Noto Sans CJK SC` y `DejaVu Sans Mono`;
3. **`Ctrl+C` deja de funcionar en la barra de direcciones de Chrome**: seleccionas la URL, pulsas copiar y no ocurre nada, mientras en el resto de aplicaciones funciona bien; tras investigar descubres que el culpable es el método de entrada;
4. **`Win+D` para mostrar el escritorio deja de responder**: justo después de ajustar atajos o instalar el método de entrada, pulsas `Win+D` por inercia para despejar las ventanas y la pantalla no se mueve.

En esta entrega resolveremos los cuatro frentes en orden: **selección tipográfica → vinculación fuerte en `fontconfig` → ajuste perceptivo de tamaños → sincronización entre dos equipos con `rsync` → unificación visual de `fcitx5` → solución de conflictos del método de entrada y atajos**.

<!-- more -->

---

## 1. Selección del sistema de tres fuentes y parámetros de renderizado

### 1. Previsualiza en local antes de decidir; no instales fuentes a ciegas

Al ajustar fuentes en Linux es habitual instalar una familia, cambiar `gsettings`, reiniciar terminal y navegador una y otra vez y aun así dudar. Un enfoque de ingeniería mucho más eficiente consiste en **copiar las fuentes candidatas a `~/.local/share/fonts/` y abrir una página HTML estática local de previsualización**, colocando lado a lado en la misma pantalla los siguientes escenarios para compararlos a simple vista:

- Títulos de interfaz, botones y menús laterales (nitidez en distintos pesos y tamaños pequeños);
- Párrafos largos mezclando caracteres chinos, latinos y números (altura de línea base y densidad visual equilibrada);
- Código y tablas en terminal (si el ancho entre CJK y latino respeta estrictamente `2:1`, claridad de símbolos y ligaduras de programación, y renderizado correcto de iconos Nerd).

Tras varias rondas de comparación, el «sistema de tres fuentes» definitivo queda repartido con funciones muy claras:

| Función | Fuente elegida | Archivos / pesos instalados | Ventaja principal |
| :--- | :--- | :--- | :--- |
| **UI latino / números** | `Inter` | Fuente variable `Inter[opsz,wght].ttf` + cursiva `Inter-Italic[opsz,wght].ttf` | Tamaño óptico y pesos continuos diseñados específicamente para pantallas; nítida tanto en HiDPI como en 1080p |
| **UI chino (CJK)** | `HarmonyOS Sans SC` | `Light` / `Regular` / `Medium` / `Bold` (4 pesos) | Proporciones abiertas y trazos limpios; encaja con naturalidad junto a `Inter` en grosor y altura visual |
| **Terminal / código** | `Sarasa Term SC Nerd` | Edición de terminal de Sarasa Gothic + conjunto de iconos Nerd | Alineación estricta `2:1` entre CJK y latino + ligaduras de programación + iconos de terminal en un solo paquete, sin remendar cadenas de respaldo |

### 2. Directorio de instalación y parámetros globales de renderizado

Todas las fuentes en espacio de usuario se guardan bajo `~/.local/share/fonts/` (organizadas en subdirectorios, sin `sudo` y listas para sincronizarlas después entre equipos):

```bash
mkdir -p ~/.local/share/fonts/{Inter,HarmonyOS-Sans-SC,Sarasa-Term-SC-Nerd}
# Tras colocar los archivos .ttf descargados en los directorios anteriores, verificar primero que estén presentes
ls -lh ~/.local/share/fonts/Inter ~/.local/share/fonts/HarmonyOS-Sans-SC
```

Tener buenas fuentes no basta: cuando en Linux el texto se ve borroso, con halos de color o pixelado, la causa suele estar en los **parámetros de renderizado de FreeType / `fontconfig`**. Aquí fijamos una configuración equilibrada entre nitidez y suavidad:

- `antialias=true`: activa el suavizado de bordes para eliminar dientes de sierra en diagonales y curvas;
- `hinting=true` + `hintstyle=hintslight`: ajusta suavemente a la rejilla de píxeles sin deformar los glifos (`hintfull` suele volver rígidos los trazos CJK);
- `rgba=rgb` + `lcdfilter=lcddefault`: activa el renderizado por subpíxeles RGB estándar y el filtro LCD, mejorando de forma notable la nitidez en monitores LCD convencionales;
- **Control diferenciado de `embeddedbitmap` según el atributo `color`**: desactiva los mapas de bits incrustados en fuentes no cromáticas (`color=false`) para evitar que fuentes antiguas caigan en glifos pixelados en tamaños pequeños, pero mantiene explícitamente `embeddedbitmap=true` para `color=true` con el fin de impedir que `Noto Color Emoji` y otras fuentes de emoji en color se rendericen en blanco.

---

## 2. Diagnóstico 2: ¿por qué usar `<alias>` en `fonts.conf` no surte efecto en Ubuntu?

### 1. Síntoma: editas la configuración y `fc-match` ni se inmuta

Tras instalar las tres familias, sigues la receta clásica y añades `<alias><prefer>...</prefer></alias>` para `sans-serif` y `monospace` en `~/.config/fontconfig/fonts.conf`, ejecutas `fc-cache -fv` y pasas a verificar… para llevarte un jarro de agua fría:

```bash
fc-match sans-serif
# Sigue recurriendo a Noto Sans CJK SC / DejaVu Sans

fc-match monospace
# Sigue recurriendo a DejaVu Sans Mono
```

La sintaxis XML es válida, los permisos son correctos y `fc-list` encuentra las nuevas fuentes. Entonces, ¿por qué no se aplican?

### 2. Causa raíz: `64-language-selector-prefer.conf` de Ubuntu prevalece sobre la vinculación débil

El problema nace en el archivo de configuración de fuentes a nivel de sistema que incluye el escritorio de Ubuntu: `/etc/fonts/conf.d/64-language-selector-prefer.conf` (generado por el paquete `language-selector` para asignar prioridades predeterminadas según el idioma, como `zh-cn`).

Dentro del motor de evaluación de reglas de `fontconfig`:
- El clásico `<alias><prefer>` inserta las familias con **vinculación débil (`binding="weak"`)**;
- Cuando la configuración regional del sistema coincide con las reglas de preferencia de chino, `/etc/fonts/conf.d/64-language-selector-prefer.conf` coloca `Noto Sans CJK SC`, `DejaVu Sans Mono` y otras fuentes predeterminadas del sistema al principio de la cola de coincidencias, **pasando directamente por encima de las vinculaciones débiles del usuario**.

El siguiente diagrama muestra con claridad la cadena de coincidencia e interceptación de `fontconfig`:

{% mermaid %}
flowchart TD
    A["La aplicación solicita una familia de fuentes (sans-serif / Inter / monospace)"] --> B["fontconfig carga las reglas del sistema y del usuario"]
    B --> C{"¿Qué tipo de vinculación usan las reglas del usuario?"}
    C -->|"alias tradicional (vinculación débil weak)"| D["Anulado por /etc/fonts/conf.d/64-language-selector-prefer.conf"]
    D --> E["Recae en Noto Sans CJK SC / DejaVu Sans Mono"]
    C -->|"match target=pattern + binding=strong"| F["Antepone o añade con prioridad fuerte al inicio de la cola"]
    F --> G["sans-serif / system-ui → Inter + HarmonyOS Sans SC"]
    F --> H["Inter → añade HarmonyOS Sans SC con prioridad fuerte para CJK"]
    F --> I["monospace → Sarasa Term SC Nerd"]
{% endmermaid %}

### 3. Solución: tres grupos de reglas con `<match target="pattern">` + `binding="strong"`

La solución estándar para evitar que las preferencias de idioma del sistema impongan sus fuentes consiste en abandonar `<alias>` y usar `<match target="pattern">` junto con `binding="strong"` en tres bloques clave:

1. **Añadir respaldo CJK fuerte a `Inter`**: cuando GNOME Shell, Qt5 o `fcitx5` solicitan `Inter` directamente, `mode="append" binding="strong"` encadena inmediatamente `HarmonyOS Sans SC`, garantizando que el texto latino y los números usen `Inter` y los caracteres chinos caigan automáticamente en `HarmonyOS Sans SC`;
2. **Tomar el control global de `sans-serif` y `system-ui`**: con `mode="prepend" binding="strong"` se anteponen `Inter` y `HarmonyOS Sans SC` al principio de la cola, cubriendo páginas web y aplicaciones GTK/Electron sin fuente explícita;
3. **Tomar el control global de `monospace`**: con `mode="prepend" binding="strong"` se antepone `Sarasa Term SC Nerd` para unificar terminales, bloques de código y texto monoespaciado del sistema.

A continuación tienes el archivo `~/.config/fontconfig/fonts.conf` completo validado en ambos entornos (Ubuntu 22.04 y 24.04); conviene respaldar antes cualquier configuración previa:

<details>
<summary>Desplegar ~/.config/fontconfig/fonts.conf completo (renderizado + protección de Emoji + tres bloques de vinculación fuerte)</summary>

```xml
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
  <!-- Ajuste fino de suavizado (antialiasing) y renderizado de subpíxeles -->
  <match target="font">
    <edit name="antialias" mode="assign"><bool>true</bool></edit>
    <edit name="hinting" mode="assign"><bool>true</bool></edit>
    <edit name="hintstyle" mode="assign"><const>hintslight</const></edit>
    <edit name="rgba" mode="assign"><const>rgb</const></edit>
    <edit name="lcdfilter" mode="assign"><const>lcddefault</const></edit>
  </match>

  <!-- Desactivar mapas de bits integrados solo para fuentes no coloreadas, preservando fuentes bitmap a color como Noto Color Emoji -->
  <match target="font">
    <test name="color" compare="eq"><bool>false</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>false</bool></edit>
  </match>
  <match target="font">
    <test name="color" compare="eq"><bool>true</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>true</bool></edit>
  </match>

  <!-- Cuando una app especifica Inter, usar HarmonyOS Sans SC como respaldo prioritario para glifos chinos -->
  <match target="pattern">
    <test name="family" qual="any"><string>Inter</string></test>
    <edit name="family" mode="append" binding="strong">
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- sans-serif global: enlace strong para sobrescribir las reglas predeterminadas de language-selector en Ubuntu -->
  <match target="pattern">
    <test name="family" qual="any"><string>sans-serif</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- Mapeo global de system-ui -->
  <match target="pattern">
    <test name="family" qual="any"><string>system-ui</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- monospace global: Sarasa Term SC Nerd (monoespaciada Sarasa + iconos Nerd + proporción CJK/latín 2:1) -->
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
**¿Por qué no desactivar `embeddedbitmap=false` globalmente sin distinción?** `Noto Color Emoji` es una fuente de mapas de bits en color pura (`outline: False, color: True`). Si desactivas `embeddedbitmap` de forma indiscriminada dentro de un `<match target="font">` global, todos los emojis a color de las barras de título, la terminal y las aplicaciones GTK desaparecerán en blanco; separarlo según el atributo `color` en la plantilla conserva los emojis intactos desde el primer momento.
{% endnote %}

### 4. Comandos de verificación real

Tras guardar `~/.config/fontconfig/fonts.conf`, reconstruye la caché de fuentes y valida cada caso con estos cuatro comandos `fc-match`:

```bash
fc-cache -fv

# 1. Verificar la fuente principal de sans-serif global y su respaldo CJK
fc-match -s sans-serif | head -n 6

# 2. Verificar la fuente principal de monospace global
fc-match -s monospace | head -n 6

# 3. Verificar la cadena de respaldo al especificar explícitamente Inter con etiqueta de idioma chino
fc-match -s "Inter:lang=zh-cn" | head -n 5

# 4. Verificar que Noto Color Emoji no se vea afectada por la regla de mapas de bits (color y embeddedbitmap deben ser True)
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'
```

Los criterios de aceptación son inequívocos:
- `sans-serif` selecciona `Inter` en primera posición y `HarmonyOS Sans SC` como respaldo para chino;
- `monospace` resuelve directamente `Sarasa Term SC Nerd` en primera posición;
- `Inter:lang=zh-cn` encadena inmediatamente `HarmonyOS Sans SC` justo detrás de `Inter`, sin que `Noto Sans CJK SC` se cuele por delante;
- `Noto Color Emoji` devuelve `color: True` y `embeddedbitmap: True`, garantizando que los emojis en color se muestren correctamente en la terminal, las barras de título y las aplicaciones GTK.

![Captura real de terminal verificando con fc-match -s que los tres grupos de vinculación fuerte funcionan](/img/ubuntu-gnome/02-fc-match-verification.webp)

---

## 3. Ajuste perceptivo de tamaños de fuente: no copies números a ciegas

Incluso con las fuentes adecuadas, **un tamaño mal calibrado sigue fatigando la vista**. En esta fase pasé por un ajuste real basado en el uso diario:

- **Primera configuración inicial**: por costumbre ajusté la UI de GNOME a `Inter 10` y Terminator a `Sarasa Term SC Nerd 11`.
- **Primer problema real (pestañas de Chrome demasiado pequeñas)**: bajo GNOME en Linux, los títulos de pestañas, la barra de marcadores y los menús contextuales de Chrome heredan directamente `org.gnome.desktop.interface font-name`. `Inter 10` resulta aceptable en la ventana de Configuración de GNOME, pero en la barra de pestañas de Chrome se ve apretada y cansa la vista a la media hora.
- **Segundo problema real (proporción estrecha y alta en terminal)**: para cumplir estrictamente la relación `2:1` («1 carácter chino = 2 caracteres latinos de ancho»), los glifos latinos de `Sarasa Term SC Nerd` son naturalmente más estilizados y estrechos que los de una fuente monoespaciada convencional. Al mismo tamaño nominal de `11pt`, su presencia visual en Terminator parece notablemente más pequeña.

Tras varios días de ajuste fino y programación continua, llegué a esta **tabla definitiva de tamaños cómodos**:

| Escenario / parámetro | Valor inicial problemático | Valor final cómodo | Notas de calibración |
| :--- | :--- | :--- | :--- |
| UI del sistema GNOME (`font-name`) | `Inter 10` | **`Inter 11`** | Equilibra la barra superior, los menús y la legibilidad de las pestañas de Chrome |
| Fuente de documentos GNOME (`document-font-name`) | `Inter 11` | **`Inter 12`** | Lectura más relajada en documentación de ayuda y textos extensos |
| Fuente monoespaciada del sistema (`monospace-font-name`) | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 13`** | Compensa el menor tamaño visual derivado de las proporciones `2:1` de `Sarasa` |
| Barra de título de ventanas (`titlebar-font`) | `Inter Bold 10` | **`Inter Semi-Bold 11`** | `Semi-Bold` aporta jerarquía visual sin resultar pesado ni empastado como `Bold` |
| Texto de Terminator (`font`) | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 14`** | Tamaño óptimo para leer registros extensos y trabajar con paneles divididos |
| Barra de título de paneles de Terminator (`title_font`) | Predeterminado | **`Inter Semi-Bold 10`** | Mantiene la cabecera compacta sin robar protagonismo |

### Aplicar de una vez los ajustes de fuentes y renderizado de GNOME

```bash
gsettings set org.gnome.desktop.interface font-name 'Inter 11'
gsettings set org.gnome.desktop.interface document-font-name 'Inter 12'
gsettings set org.gnome.desktop.interface monospace-font-name 'Sarasa Term SC Nerd 13'
gsettings set org.gnome.desktop.wm.preferences titlebar-font 'Inter Semi-Bold 11'
gsettings set org.gnome.desktop.interface font-antialiasing 'rgba'
gsettings set org.gnome.desktop.interface font-hinting 'slight'
```

### Fragmento de configuración de fuentes para Terminator

Abre `~/.config/terminator/config` y actualiza estas cuatro líneas dentro de `[[default]]` bajo `[profiles]` (manteniendo intactos los colores, la transparencia y el resto de ajustes):

```ini
[profiles]
  [[default]]
    use_system_font = False
    font = Sarasa Term SC Nerd 14
    title_use_system_font = False
    title_font = Inter Semi-Bold 10
```

![Captura real en Terminator de Sarasa Term SC Nerd mostrando alineación estricta 2:1 en tablas, ligaduras de programación e iconos Nerd en eza](/img/ubuntu-gnome/02-font-preview-and-terminal-2to1.webp)

---

## 4. Sincronización rápida en red local entre dos equipos (Ubuntu 22.04 → 24.04)

Si, como en mi caso, mantienes a la vez una estación principal (Ubuntu 22.04) y una máquina auxiliar de desarrollo (Ubuntu 24.04), no hace falta volver a descargar y descomprimir todos los paquetes de fuentes e iconos en el segundo equipo. Una sincronización incremental con `rsync` por red local deja ambos sistemas alineados en cuestión de segundos.

Sustituye `<user>@<ubuntu-2404-host>` en los siguientes comandos por el usuario SSH y el host o IP reales del equipo destino:

```bash
# 1. Asegurar que existan los directorios correspondientes en la máquina de destino
ssh <user>@<ubuntu-2404-host> "mkdir -p ~/.local/share/fonts ~/.local/share/icons ~/.config/fontconfig"

# 2. Sincronizar fuentes de usuario, conjunto de iconos Colloid y reglas de fontconfig
rsync -avz --delete ~/.local/share/fonts/ <user>@<ubuntu-2404-host>:~/.local/share/fonts/
rsync -avz --delete ~/.local/share/icons/Colloid* <user>@<ubuntu-2404-host>:~/.local/share/icons/
rsync -avz ~/.config/fontconfig/fonts.conf <user>@<ubuntu-2404-host>:~/.config/fontconfig/fonts.conf
```

Terminada la transferencia, reconstruye la caché de fuentes e iconos en el equipo destino y realiza una doble comprobación con `fc-match` y `gsettings`:

```bash
ssh <user>@<ubuntu-2404-host> '
  fc-cache -fv
  for d in ~/.local/share/icons/Colloid*; do
    [ -f "$d/index.theme" ] && gtk-update-icon-cache -f -t "$d"
  done

  # Sincronizar configuración de fuentes y tamaños de GNOME
  gsettings set org.gnome.desktop.interface font-name "Inter 11"
  gsettings set org.gnome.desktop.interface document-font-name "Inter 12"
  gsettings set org.gnome.desktop.interface monospace-font-name "Sarasa Term SC Nerd 13"
  gsettings set org.gnome.desktop.wm.preferences titlebar-font "Inter Semi-Bold 11"
  gsettings set org.gnome.desktop.interface font-antialiasing "rgba"
  gsettings set org.gnome.desktop.interface font-hinting "slight"

  # Doble verificación
  echo "=== fc-match ==="
  fc-match -s sans-serif | head -n 4
  fc-match -s monospace | head -n 3
  echo "=== gsettings ==="
  gsettings get org.gnome.desktop.interface font-name
  gsettings get org.gnome.desktop.interface monospace-font-name
'
```

{% note info %}
Esta sincronización con `rsync` toca exclusivamente directorios en espacio de usuario (`~/.local/share/` y `~/.config/`) y no depende de versiones de paquetes del sistema, por lo que funciona sin fricción entre Ubuntu 22.04 y 24.04.
{% endnote %}

---

## 5. Unificación de tema y tipografía en `fcitx5` + `fcitx5-rime`

Cuando el escritorio, la barra superior, los gestores de archivos y la terminal ya visten cristal esmerilado oscuro junto con `Inter` y `HarmonyOS Sans SC`, que al teclear chino salte el recuadro gris claro predeterminado —o un tema que referencia `SF Pro`, inexistente en Linux, y recae en fuentes desalineadas— rompe de golpe toda la armonía al escribir.

Mi combinación principal de método de entrada es **`fcitx5` + `fcitx5-rime`** (el frontend nativo de Rime en Linux), con toda la configuración concentrada en tres archivos dentro de `~/.config/fcitx5/`.

### 1. Lista de métodos de entrada (`~/.config/fcitx5/profile`)

Mantenla minimalista: conserva solo el teclado inglés de EE. UU. (`keyboard-us`) y `rime`, sin acumular motores innecesarios:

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

### 2. Comportamiento principal y atajos (`~/.config/fcitx5/config`)

Cuatro parámetros marcan la diferencia en un flujo de trabajo de ingeniería:

- `TriggerKeys` asignado a `Control+space`: cómodo, clásico y totalmente separado de los atajos de ventanas con `Super` en GNOME;
- `ActiveByDefault=False`: cada nueva terminal, editor o cuadro de búsqueda arranca en inglés, evitando escribir chino por accidente al teclear comandos;
- `ShareInputState=No`: cada ventana mantiene su propio estado de idioma; si escribes en chino en el navegador y vuelves a la terminal, la terminal sigue en inglés;
- `PreeditEnabledByDefault=False`: desactiva la preedición en línea (en el Diagnóstico 3 veremos por qué este interruptor salva el día).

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

### 3. Unificación de apariencia y fuentes (`~/.config/fcitx5/conf/classicui.conf`)

Elegimos el tema oscuro `macOS-dark` (basta con colocarlo en `~/.local/share/fcitx5/themes/` para referenciarlo desde la configuración), con lista de candidatos horizontal y `PerScreenDPI=True` para adaptarse correctamente a configuraciones multipantalla.

Aquí conviene prestar atención a un detalle que suele pasarse por alto: muchas configuraciones recomendadas para temas estilo macOS escriben `SF Pro`, que no existe en Linux y dispara respaldos impredecibles. Cambiamos todas las fuentes directamente a **`Inter 11` / `Inter 10` / `Inter Semi-Bold 10`**: recuerda que en `fonts.conf` ya vinculamos con prioridad fuerte `HarmonyOS Sans SC` detrás de `Inter`, de modo que los índices numéricos y el pinyin se dibujan con `Inter` mientras los candidatos en chino usan automáticamente `HarmonyOS Sans SC`, integrándose por completo con la interfaz del sistema:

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

No hace falta cerrar sesión para aplicar el cambio; recarga la configuración en caliente para ver la nueva barra de candidatos al instante:

```bash
fcitx5-remote -r
```

![Barra de candidatos horizontal macOS-dark de fcitx5 con tipografía unificada Inter + HarmonyOS Sans SC (reconstruida a partir del tema y las fuentes reales del sistema)](/img/ubuntu-gnome/02-fcitx5-macos-dark.webp)

---

## 6. Diagnósticos frecuentes 3 y 4: conflictos entre el método de entrada y los atajos

Una vez afinados el renderizado tipográfico y el aspecto del método de entrada, merece la pena corregir de una vez estos dos fallos silenciosos que pasan desapercibidos hasta que te sacan de quicio en mitad de una jornada.

### Diagnóstico 3: `Ctrl+C` deja de copiar en la barra de direcciones de Chrome

- **Síntoma**: en la barra de direcciones de Chrome (Omnibox), pulsas `Ctrl+L` para seleccionar toda la URL y luego `Ctrl+C` para copiarla, pero al cambiar a la terminal o a un documento y pulsar `Ctrl+V` se pega el contenido anterior del portapapeles; a veces funciona tras pulsar dos o tres veces, mientras que en modo inglés puro o en otras aplicaciones nunca falla.
- **Causa raíz**: `fcitx5` activa por defecto la **preedición en línea (Preedit)**, renderizando el pinyin sin confirmar directamente dentro del campo de entrada de la aplicación. La barra de direcciones de Chrome / Chromium combina autocompletado propio y resaltado de selección; cuando el protocolo Preedit está activo, entra en condición de carrera con los eventos de foco y selección del campo, haciendo que el frontend del método de entrada intercepte `Ctrl+C` antes de que llegue a la acción de copiar del navegador.
- **Solución**: desactiva la preedición predeterminada en la sección `[Behavior]` de `~/.config/fcitx5/config` (manteniendo `TogglePreedit=Control+Alt+P` por si alguna vez quieres alternarla temporalmente):

```ini
[Behavior]
PreeditEnabledByDefault=False
```

Guarda y recarga la configuración del método de entrada; si Chrome ya estaba abierto antes del cambio, conviene reiniciar el demonio de `fcitx5` para que los clientes IM renegocien la conexión:

```bash
fcitx5-remote -r
# Si alguna ventana de Chrome abierta conserva el estado antiguo, ejecuta esta línea para reiniciar fcitx5:
fcitx5 -dr
```

- **Verificación**: vuelve a la barra de direcciones de Chrome, selecciona cualquier URL completa y repite 5 veces seguidas la secuencia `Ctrl+L` → `Ctrl+C` → pegar; después pulsa `Control+space` para escribir en chino y comprueba que la ventana de candidatos sigue apareciendo normalmente bajo el cursor (mostrando el pinyin en la parte superior del panel de candidatos en lugar de insertarlo dentro de la barra de direcciones) sin perder nunca más `Ctrl+C`.

### Diagnóstico 4: `Win+D` (`Super+d`) deja de mostrar el escritorio

- **Síntoma**: al venir de Windows o macOS a Ubuntu, o justo después de ajustar atajos de ventanas y del método de entrada, pulsas `Win+D` por reflejo para minimizar todo y ver el escritorio, pero no pasa nada.
- **Causa raíz**: en GNOME el atajo de mostrar el escritorio lo controla la clave `show-desktop` dentro de `org.gnome.desktop.wm.keybindings`. Es frecuente que Ubuntu solo tenga asignado `<Primary><Alt>d` (`Ctrl+Alt+D`), o que `<Super>d` se haya perdido o haya entrado en conflicto al retocar la configuración del escritorio.
- **Solución**: comprueba primero el valor actual y añade `<Super>d` junto con las combinaciones tradicionales `<Primary><Alt>d` y `<Primary><Super>d`:

```bash
# Ver los atajos asignados actualmente
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# Completar de una vez Win+D y combinaciones alternativas habituales
gsettings set org.gnome.desktop.wm.keybindings show-desktop "['<Super>d', '<Primary><Alt>d', '<Primary><Super>d']"
```

Esta distribución mantiene una frontera completamente limpia respecto a `TriggerKeys=Control+space` de `fcitx5`:
- **Alternar inglés / chino**: `Ctrl+Space`;
- **Mostrar / restaurar el escritorio**: `Win+D` (`Super+d`);
- Cero colisiones y ejecución automática sin pensar.

- **Verificación**: vuelve a ejecutar `gsettings get org.gnome.desktop.wm.keybindings show-desktop` para confirmar que incluye `'<Super>d'`, y pulsa `Win+D` dos veces seguidas para comprobar que todas las ventanas se ocultan y se restauran al instante.

---

## 7. Cómo revertir los cambios de este artículo y adelanto del siguiente

Siguiendo el principio de toda la serie de que «cada cambio debe poder revertirse en un paso», todo lo modificado en este artículo vive en directorios del usuario y el coste de reversión es mínimo:

```bash
# 1. Revertir el enlace fuerte de fontconfig (o restaurar desde el archivo de respaldo)
mv ~/.config/fontconfig/fonts.conf ~/.config/fontconfig/fonts.conf.bak
fc-cache -fv

# 2. Restablecer fuentes de GNOME, renderizado y atajo de mostrar escritorio a los valores predeterminados de la distribución
gsettings reset org.gnome.desktop.interface font-name
gsettings reset org.gnome.desktop.interface document-font-name
gsettings reset org.gnome.desktop.interface monospace-font-name
gsettings reset org.gnome.desktop.wm.preferences titlebar-font
gsettings reset org.gnome.desktop.interface font-antialiasing
gsettings reset org.gnome.desktop.interface font-hinting
gsettings reset org.gnome.desktop.wm.keybindings show-desktop

# 3. Revertir la configuración de fcitx5 (suponiendo que respaldaste el directorio según la parte 1 antes de editar)
# cp -a ~/.local/share/desktop-theme-backup-<timestamp>/fcitx5/* ~/.config/fcitx5/
# fcitx5-remote -r
```

Con el renderizado tipográfico, el método de entrada y los atajos esenciales ya resueltos, la base diaria de escritura queda sólida. Sin embargo, en cuanto ejecutes `ls`, `cat` o un monitor del sistema en la terminal, o abras una aplicación Qt5, VS Code / Cursor o Chrome, seguirás notando que cada ecosistema mantiene su propia paleta y estilo por separado.

En la siguiente entrega unificaremos toda la cadena de herramientas de desarrollo: **[Adiós a la fragmentación entre toolkits: suite CLI de terminal, Qt5, VS Code/Cursor y Chrome en modo oscuro unificado](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)**, alineando CLI de terminal, Qt5, editores y navegador bajo un mismo sistema visual.

---

## Navegación de la serie

| # | Artículo | Contenido clave |
| :-: | :--- | :--- |
| `#0` | [Configuración de Estación Ubuntu · Índice](/es/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Arquitectura integral, línea base en doble equipo y hoja de ruta |
| `#1` | [Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/) | Base inicial: instalación de extensiones GNOME, hábitos de ventanas y elección entre X11 y Wayland |
| `#2` | [Ubuntu GNOME: cristal esmerilado oscuro y unificación de transparencia en gestores de archivos duales (22.04 / 24.04)](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Tema Fluent, fondo dinámico día/noche en XML, ajuste entre versiones de Blur my Shell y profundidad de color X11 |
| **`#3` (artículo actual)** | **Renderizado de fuentes en Ubuntu, vinculación estricta en fontconfig, personalización de fcitx5 y solución de atajos** | **Sistema de tres fuentes, `binding="strong"`, calibración de tamaños, sincronización entre equipos, `fcitx5` y corrección de Chrome / `Win+D`** |
| `#4` | [CLI de terminal, unificación de Qt5, VS Code/Cursor y Chrome](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | `eza`/`bat`/`btop`/`fastfetch`, paleta `qt5ct` de 21 roles, editores y script automatizado para Chrome |
| `#5` | [Ciclo visual completo de GRUB, Plymouth y GDM hasta la pantalla de bloqueo](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | JPEG baseline 1080p en GRUB, GDM no destructivo vía `update-alternatives`, enlace con la pantalla de bloqueo y matriz global de reversión |
| `#6` | [Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/) | Suite de desarrollo en terminal: vimplus + coc.nvim + clangd y vista previa de Markdown |
| `#7` | [Sin migrar a Neovim: transforma Vim 9 + vimplus en un editor moderno con cristal esmerilado oscuro sin cambios invasivos](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fondo transparente Catppuccin Mocha, ventanas flotantes sólidas con bordes redondeados, barra en cápsula y protección frente a bloqueos con archivos grandes |
| `#8` | [Personalización integral y alineación de productividad en herramientas de desarrollo de Ubuntu: guía completa para VS Code / Cursor / tmux / Git Delta / fzf / Typora](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Ajuste fino de VS Code/Cursor, barra de estado en cápsula nativa de tmux sin plugins, cadena de productividad delta/fzf/fd/zoxide y cierre visual en Typora/Guake/gedit |
