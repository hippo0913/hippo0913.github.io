---
title: "Ubuntu GNOME: cristal esmerilado oscuro y unificación de transparencia en gestores de archivos duales (22.04 / 24.04)"
date: 2026-12-03 18:10:00
updated: 2026-12-03 22:05:00
tags:
  - Entorno Linux
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 2
description: "Pruebas reales en Ubuntu 22.04 y 24.04: configuración de Fluent-round-Dark + Colloid-Dark + fondo dinámico día/noche en XML nativo + estructura esmerilada con Blur my Shell, junto con el diagnóstico a fondo y la corrección cuantitativa de la desigualdad de transparencia entre Nautilus (panel único) y Nemo (doble panel)."
cover: /img/ubuntu-gnome/01-blur-cover.webp
---

> hippo: Hace tiempo escribí una guía introductoria, [Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/), en la que pusimos en marcha Extension Manager, User Themes y los ajustes habituales de `gsettings`. Sin embargo, tras usar ese escritorio azul grisáceo predeterminado durante bastante tiempo, se echaba en falta una mayor cohesión visual. Así que decidí aplicar en paralelo en mi equipo principal y en la máquina auxiliar de desarrollo una transformación integral con enfoque de ingeniería: **cristal esmerilado oscuro (Dark Frosted Glass) + transición cálido/frío de isla al atardecer**.

Este es el artículo **n.º 2** de toda la serie de configuración de estación de trabajo (el 1.º del bloque avanzado de extremo a extremo). Empezaremos por cimentar la base visual del escritorio: preparar un mecanismo de copia de seguridad y reversión en un paso, instalar el conjunto completo de temas GTK / Shell / iconos / cursor junto con el Dock flotante, implementar un fondo dinámico día/noche mediante XML nativo de GNOME sin procesos residentes, ajustar `Blur my Shell` entre distintas versiones y, por último, diagnosticar y resolver de forma cuantitativa el problema más molesto para cualquier perfeccionista: **al abrir en la misma pantalla Nautilus (panel único) y Nemo (doble panel), la transparencia del cristal esmerilado es claramente desigual**.

Antes de empezar, presento los dos entornos reales de prueba utilizados en este artículo (todas las diferencias de configuración posteriores toman estas dos líneas base como referencia):

| Dimensión | Equipo principal (Entorno A) | Equipo auxiliar de desarrollo (Entorno B) |
| :--- | :--- | :--- |
| Sistema operativo | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS |
| Sesión de escritorio | GNOME Shell 42.9 (X11 / Mutter) | GNOME Shell 46.0 (X11) |
| Extensión de desenfoque | Blur my Shell v47 | Blur my Shell v78 |
| Gestores de archivos | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo |
| Terminal principal | Terminator 2.1.1 | Terminator 2.1.3 |

La línea estética de todo el escritorio es directa: **de día, un mar en calma en tonos cálidos; de noche, una isla al crepúsculo en azul violeta**. La barra superior, el Dock, los gestores de archivos, la terminal y el resto de herramientas del sistema se unifican bajo un cristal esmerilado en gris carbón profundo, mientras que el navegador y las zonas de contenido mantienen un fondo sólido opaco para equilibrar estética y comodidad de lectura durante largas jornadas programando.

<!-- more -->

---

## 1. Preparar la red de seguridad antes de empezar: instantánea en un paso y `restore.sh`

Al personalizar un escritorio GNOME, el mayor riesgo es dejar desordenado el CSS de GTK o la base `dconf` a mitad del proceso y no poder volver al estado original. Nuestra regla de oro de ingeniería es tajante: **antes de tocar cualquier configuración, guarda una instantánea en disco y genera un `restore.sh` ejecutable dentro del propio directorio de respaldo**.

El siguiente script exporta por completo la rama `/org/gnome/` de `dconf` junto con `~/.config/gtk-3.0`, `~/.config/gtk-4.0` y `~/.config/terminator/config` en `~/.local/share/desktop-theme-backup-<timestamp>/` (usando `cp -a` para preservar los enlaces simbólicos de tema habituales en `gtk-4.0` bajo 24.04), y crea automáticamente un `restore.sh` sin rutas fijas:

```bash
#!/usr/bin/env bash
set -euo pipefail

BDIR="$HOME/.local/share/desktop-theme-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BDIR"

dconf dump /org/gnome/ > "$BDIR/gnome.dconf"
[ -e "$HOME/.config/gtk-3.0" ] && cp -a "$HOME/.config/gtk-3.0" "$BDIR/gtk-3.0"
[ -e "$HOME/.config/gtk-4.0" ] && cp -a "$HOME/.config/gtk-4.0" "$BDIR/gtk-4.0"
[ -f "$HOME/.config/terminator/config" ] && mkdir -p "$BDIR/terminator" && cp -a "$HOME/.config/terminator/config" "$BDIR/terminator/config"

cat > "$BDIR/restore.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
BDIR="$(cd "$(dirname "$0")" && pwd)"

dconf load /org/gnome/ < "$BDIR/gnome.dconf"
for dir in gtk-3.0 gtk-4.0; do
  if [ -e "$BDIR/$dir" ]; then
    rm -rf "$HOME/.config/$dir"
    cp -a "$BDIR/$dir" "$HOME/.config/$dir"
  fi
done
if [ -f "$BDIR/terminator/config" ]; then
  mkdir -p "$HOME/.config/terminator"
  cp -a "$BDIR/terminator/config" "$HOME/.config/terminator/config"
fi
echo "Se restauró la configuración de GNOME / GTK / Terminator desde $BDIR; se recomienda ejecutar nautilus -q o volver a iniciar sesión."
EOF

chmod +x "$BDIR/restore.sh"
echo "Instantánea completada: $BDIR"
```

Guarda el bloque anterior como `backup-desktop.sh` y ejecútalo una vez; así tendrás una cuerda de seguridad lista para revertir en cualquier momento.

---

## 2. Trío base de apariencia y Dock flotante

En la entrega anterior, [Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/), ya vimos cómo activar **User Themes** y **Dash to Dock** mediante Extension Manager. Aquí pasamos directamente a instalar el trío definitivo de apariencia oscura (todo dentro del directorio del usuario, sin ensuciar `/usr/share`):

### 2.1 Instalación del trío de apariencia

**1. Tema GTK / GNOME Shell: `Fluent-round-Dark`**

Proviene de `vinceliuice/Fluent-gtk-theme`; sus esquinas redondeadas y su sutil borde iluminado funcionan de maravilla como base para un estilo de cristal esmerilado oscuro:

```bash
git clone --depth=1 https://github.com/vinceliuice/Fluent-gtk-theme.git /tmp/Fluent-gtk-theme
cd /tmp/Fluent-gtk-theme
# Instalar el tema oscuro con esquinas redondeadas en ~/.themes/ para 22.04
./install.sh -c dark --tweaks round
# En 24.04, añadir el parámetro -l para integrar también GTK4 / libadwaita
```

**2. Tema de iconos: `Colloid-Dark` (carpetas clásicas azul cielo por defecto)**

Proviene de `vinceliuice/Colloid-icon-theme`. Pasamos deliberadamente `-t default` para conservar las carpetas azul cielo por defecto: destacan con gran nitidez sobre ventanas esmeriladas en gris carbón oscuro y combinan con el color de acento azul cielo que usaremos más adelante en la terminal y en Qt5:

```bash
git clone --depth=1 https://github.com/vinceliuice/Colloid-icon-theme.git /tmp/Colloid-icon-theme
cd /tmp/Colloid-icon-theme
./install.sh -t default
```

**3. Tema de cursor: `Bibata-Modern-Ice` (32px)**

Descarga `Bibata-Modern-Ice.tar.xz` desde las Releases de `ful1e5/Bibata_Cursor` y descomprímelo en `~/.icons/` (o en `~/.local/share/icons/`). Su borde blanco con acabado azul hielo ofrece excelente visibilidad tanto sobre fondos oscuros como dentro de editores en modo oscuro, y con `cursor-size=32` tiene el tamaño visual exacto.

### 2.2 Aplicación de temas y ajuste fino de Dash to Dock

Una vez instalado el trío, aplica de golpe el tema, los iconos, el cursor y la geometría del Dock flotante mediante `gsettings`:

```bash
# Activar preferencia de modo oscuro y el conjunto de tres componentes
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'
gsettings set org.gnome.desktop.interface gtk-theme 'Fluent-round-Dark'
gsettings set org.gnome.desktop.interface icon-theme 'Colloid-Dark'
gsettings set org.gnome.desktop.interface cursor-theme 'Bibata-Modern-Ice'
gsettings set org.gnome.desktop.interface cursor-size 32

# Habilitar User Themes y aplicar el tema de Shell
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'Fluent-round-Dark'

# Parámetros de cápsula flotante gris frío semitransparente para Dash to Dock
DOCK="org.gnome.shell.extensions.dash-to-dock"
gsettings set $DOCK dock-position 'BOTTOM'
gsettings set $DOCK extend-height false
gsettings set $DOCK dash-max-icon-size 36
gsettings set $DOCK running-indicator-style 'DOTS'
gsettings set $DOCK transparency-mode 'FIXED'
gsettings set $DOCK custom-background-color true
gsettings set $DOCK background-color '#141720'
gsettings set $DOCK background-opacity 0.25
```

Merece la pena destacar tres detalles clave de estos parámetros:
- `transparency-mode='FIXED'`: el modo de transparencia dinámica predeterminado vuelve opaco el Dock de golpe al maximizar una ventana, provocando un salto visual brusco; fijarlo en semitransparencia constante y combinarlo con `Blur my Shell` (que configuraremos más adelante) ofrece un aspecto mucho más estable.
- `background-color='#141720'` + `background-opacity=0.25`: aporta un matiz gris azulado frío muy sutil frente al negro puro, armonizando con la paleta nocturna de la isla sin apagar el fondo que queda debajo.
- `extend-height=false` + `dash-max-icon-size=36` + `running-indicator-style='DOTS'`: forma una cápsula flotante centrada en la parte inferior con indicadores de punto minimalistas, liberando más altura útil para el editor de código.

![Resultado real de Fluent-round-Dark combinado con las carpetas clásicas azul cielo de Colloid-Dark](/img/ubuntu-gnome/01-colloid-dark-folders.webp)

---

## 3. Fondo dinámico día/noche en XML nativo de GNOME (cero procesos en segundo plano y cero CPU)

Mucha gente recurre a demonios de terceros o a tareas `cron` para cambiar el fondo de pantalla según la hora del día. En realidad, la capa `gnome-desktop` de GNOME soporta de forma nativa **fondos XML con línea de tiempo**: el propio compositor del escritorio planifica las imágenes estáticas y las transiciones según el reloj del sistema, con **cero procesos residentes en segundo plano y cero consumo adicional de CPU**.

Colocamos dos imágenes del mismo escenario en versión cálida y fría dentro de `~/Pictures/Wallpapers/Sunset/`:
- `sunset-calm-sea.jpg`: mar en calma de tonos cálidos para el día;
- `twilight-island-sea.jpg`: isla en crepúsculo azul violeta para la noche.

A continuación creamos `~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml` en el mismo directorio:

```xml
<background>
  <starttime>
    <year>2026</year>
    <month>01</month>
    <day>01</day>
    <hour>06</hour>
    <minute>00</minute>
    <second>00</second>
  </starttime>

  <!-- 06:00 - 17:30: mar en calma cálido diurno (11.5h = 41400s) -->
  <static>
    <duration>41400.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</file>
  </static>

  <!-- 17:30 - 18:30: transición suave al atardecer (1h = 3600s) -->
  <transition type="overlay">
    <duration>3600.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</to>
  </transition>

  <!-- 18:30 - 05:30: isla nocturna en tonos azul violáceo (11h = 39600s) -->
  <static>
    <duration>39600.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</file>
  </static>

  <!-- 05:30 - 06:00: transición del amanecer de vuelta al día (0.5h = 1800s) -->
  <transition type="overlay">
    <duration>1800.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</to>
  </transition>
</background>
```

{% note warning %}
**Aviso importante**: el analizador de fondos XML de GNOME **no expande `~` ni `$HOME`**, por lo que `<file>`, `<from>` y `<to>` deben usar rutas absolutas. Después de copiar la plantilla anterior, asegúrate de sustituir `/home/<user>/` por tu `$HOME` real (por ejemplo ejecutando `sed -i "s|/home/<user>|$HOME|g" ~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml`).
{% endnote %}

### Cómo funcionan la línea de tiempo y `<transition type="overlay">`

Los cuatro tramos suman exactamente un ciclo cerrado de 24 horas: `41400.0 + 3600.0 + 39600.0 + 1800.0 = 86400.0` segundos.
- Al fijar `<starttime>` a las `06:00:00` de una fecha pasada, GNOME resta ese punto inicial a la hora actual y aplica módulo 86400 para ubicarse automáticamente en el tramo correspondiente.
- `<transition type="overlay">` indica al compositor que mezcle linealmente las texturas `<from>` y `<to>` según la fracción de tiempo transcurrida dentro de la ventana de transición: cada tarde entre las 17:30 y las 18:30, mientras sigues escribiendo código, el mar de fondo pasa casi sin que lo notes del dorado cálido al azul violeta profundo del anochecer.

Al aplicarlo al escritorio, configura siempre tanto `picture-uri` como `picture-uri-dark` (bajo el modo oscuro `prefer-dark`, GNOME lee exclusivamente `picture-uri-dark`):

```bash
XML_URI="file://$HOME/Pictures/Wallpapers/Sunset/sunset-dynamic.xml"
gsettings set org.gnome.desktop.background picture-uri "$XML_URI"
gsettings set org.gnome.desktop.background picture-uri-dark "$XML_URI"
gsettings set org.gnome.desktop.background picture-options 'zoom'
```

![Comparativa real del fondo dinámico día/noche en XML nativo de GNOME: mar cálido en calma de día e isla azul violeta de noche](/img/ubuntu-gnome/01-sunset-day-night.webp)

---

## 4. Ajuste preciso de `Blur my Shell` entre versiones (22.04 v47 frente a 24.04 v78)

El alma del efecto de cristal esmerilado reside en **Blur my Shell**. Primero activamos el desenfoque en la barra superior (`panel`), el Dock (`dash-to-dock`), la vista general (`overview`), las carpetas de aplicaciones (`appfolder`), la pantalla de bloqueo (`lockscreen`) y las ventanas de aplicaciones (`applications`).

### ¿Por qué es imprescindible usar lista blanca (`enable-all=false`) y excluir navegadores?

Al activar el desenfoque de ventanas de aplicaciones, nunca marques a la ligera «desenfocar todas las ventanas (`enable-all`)». En la práctica, si se aplica a todo, Chrome, Firefox, visores de imágenes y reproductores de vídeo pierden opacidad por igual: los documentos de fondo blanco dejan traslucir el mar cálido y las escenas oscuras de un vídeo muestran los iconos del escritorio, cansando la vista y falseando el color.

El límite técnico adecuado es claro: **aplicar cristal esmerilado únicamente a gestores de archivos, terminales y utilidades del sistema**, manteniendo los navegadores y los IDE con fondo sólido y nítido. Esta es la lista blanca precisa validada a largo plazo en ambas máquinas:

```bash
WHITELIST="['org.gnome.Nautilus', 'Org.gnome.Nautilus', 'Nemo', 'nemo', 'X-terminal-emulator', 'gnome-terminal-server', 'Gnome-terminal', 'Terminator', 'terminator', 'org.gnome.Settings', 'org.gnome.TextEditor', 'org.gnome.Tweaks', 'org.gnome.Calculator', 'org.gnome.Software', 'ExtensionManager', 'com.mattjakeman.ExtensionManager']"

BMS="/org/gnome/shell/extensions/blur-my-shell"
dconf write $BMS/panel/blur true
dconf write $BMS/dash-to-dock/blur true
dconf write $BMS/overview/blur true
dconf write $BMS/appfolder/blur true
dconf write $BMS/lockscreen/blur true

dconf write $BMS/applications/blur true
dconf write $BMS/applications/enable-all false
dconf write $BMS/applications/whitelist "$WHITELIST"
```

### Comparativa de parámetros entre 22.04 (v47) y 24.04 (v78) y motivo de las diferencias

Entre las versiones de `Blur my Shell` correspondientes a ambas LTS hay más de treinta versiones de salto; la canalización interna de renderizado y la percepción visual de los parámetros cambian de forma notable, así que no conviene copiar los mismos valores sin más:

| Parámetro / Mecanismo | Ubuntu 22.04 (Blur my Shell v47) | Ubuntu 24.04 (Blur my Shell v78) | Motivo del ajuste |
| :--- | :--- | :--- | :--- |
| `applications/opacity` | `190` (~74,5 %) | `205` (~80,4 %) | La v78 oscurece más la capa de fondo desenfocada, por lo que la ventana requiere algo más de opacidad para conservar el contraste del texto |
| `brightness` | `1.0` | `pipeline_default` en `0.6` | La v47 se apoya en el propio fondo oscuro de la ventana; la v78 introduce pipelines reutilizables y oscurecer el fondo aporta más profundidad de cristal esmerilado |
| `sigma` (radio de desenfoque) | `30` | `30` | 30 px suaviza justo los detalles de alta frecuencia del fondo, dejando solo masas suaves de luz y color |
| `hacks-level` | **`3`** (desactiva el redibujado recortado parcial) | Predeterminado | En GNOME 42 + X11 + NVIDIA elimina por completo las franjas verticales y artefactos residuales al desenfocar ventanas (`gnome-shell#2857`); en portátiles ligeros puede usarse `2` según necesidad |
| `dynamic-opacity` | — | `false` (desactivado) | Al desactivarlo desaparecen los parpadeos de opacidad al enfocar o desenfocar ventanas |

Aplicación rápida de los parámetros principales de `applications` según la versión:

```bash
# --- Ubuntu 22.04 (Blur my Shell v47) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 190
dconf write /org/gnome/shell/extensions/blur-my-shell/brightness 1.0
dconf write /org/gnome/shell/extensions/blur-my-shell/sigma 30
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 3

# --- Ubuntu 24.04 (Blur my Shell v78) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 205
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/dynamic-opacity false
# En v78, sigma=30 y brightness=0.6 se configuran en Extension Manager -> Blur my Shell -> Pipelines -> pipeline_default
```

{% note info %}
**¿Por qué recomendamos fijar directamente `hacks-level = 3` en 22.04 (GNOME 42 X11 + NVIDIA)?** En `Blur my Shell` v47, los niveles `hacks-level=1/2` se limitan a forzar repintados cada 3 fotogramas mediante `PaintSignals`, sin desactivar el redibujado recortado parcial (*clipped redraws*) de Mutter/Clutter (incidencia upstream `gnome-shell#2857`); además, al abrir una nueva ventana con desenfoque se limpian las señales de repintado de las anteriores. Como resultado, en actualizaciones parciales —como el desplazamiento horizontal de la ventana de candidatos del método de entrada o el parpadeo del cursor en la terminal— pueden quedar congeladas franjas verticales desenfocadas detrás de la ventana. En cambio, `hacks-level=3` activa directamente `Clutter.DrawDebugFlag.DISABLE_CLIPPED_REDRAWS`, desactivando el redibujado recortado parcial en el nivel inferior del compositor y erradicando los artefactos mientras **conserva intacto todo el desenfoque dinámico**.

**Elección según hardware**: en equipos de escritorio con GPU dedicada, usa directamente `hacks-level=3`; el coste adicional es muy bajo y el resultado es impecable. En portátiles ligeros o si priorizas batería y deseas mantener los *clipped redraws*, deja `hacks-level=2`, saca de la lista blanca de `applications` la terminal con actualizaciones parciales de alta frecuencia (usando su propia semitransparencia o un fondo oscuro) y activa el desenfoque estático en la barra superior si lo necesitas (`panel/static-blur=true`).
{% endnote %}

### Pequeño parche verificado en 22.04 v47: coherencia en el nombre `blur-actor`

Durante las pruebas del desenfoque de ventanas en Ubuntu 22.04 + `Blur my Shell` v47 apareció además un detalle oculto en el código fuente de la extensión: al inspeccionar `set_window_opacity()` en `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js`, la función comprueba `child.name !== "blur-actor"` para omitir la capa de fondo desenfocada y reducir la opacidad únicamente del contenido principal de la ventana sin atenuar el propio desenfoque.

Si en tu copia instalada de la v47 el `new Clutter.Actor({ ... })` que crea la capa de desenfoque no declara explícitamente `name: "blur-actor"` (o el nombre no coincide con la condición), bajar la opacidad de la ventana debilitará también la capa de desenfoque, dejando el cristal esmerilado lavado y sin cuerpo. Basta con comprobarlo y asegurar que el nombre coincida exactamente:

```javascript
// ~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js
// Asegurar que el nombre del contenedor de desenfoque coincida exactamente con el filtro en set_window_opacity()
let blur_actor = new Clutter.Actor({
    name: "blur-actor",
    // ...mantener las propiedades originales
});

// Proteger la capa de desenfoque mediante child.name !== "blur-actor" en set_window_opacity() para no reducir su opacidad por error
```

Tras guardar el cambio, en sesión X11 pulsa `Alt + F2`, escribe `r` y presiona Intro para reiniciar en caliente GNOME Shell (recuerda volver a comprobar este punto si más adelante actualizas la extensión desde Extension Manager).

---

## 5. Análisis a fondo: transparencia desigual del cristal esmerilado entre Nautilus (panel único) y Nemo (doble panel)

En cuanto la base visual quedó montada, apareció el problema más interesante y contraintuitivo de todo el proceso de personalización.

### 5.1 Síntoma

En el día a día utilizo dos gestores de archivos a la vez: **Nautilus** (panel único, integrado en el sistema) para explorar directorios con rapidez y **Nemo** (doble panel instantáneo pulsando `F3`) para organizar archivos entre carpetas. Al configurar `Blur my Shell` y colocar ambas ventanas lado a lado sobre el fondo del mar al atardecer, la discrepancia saltaba inmediatamente a la vista:

- **Nemo** lucía un cristal esmerilado gris carbón sobrio y uniforme, con texto perfectamente legible;
- **Nautilus** en 22.04 ni siquiera mostraba **desenfoque alguno** al principio; y una vez conseguido que recibiera el desenfoque, tanto en 22.04 como en 24.04 la ventana de Nautilus se veía **claramente más transparente, blanquecina y lavada** que la de Nemo justo a su lado, dejando pasar casi por completo los brillos cálidos del fondo a través de la lista de archivos.

### 5.2 Diagnóstico práctico con herramientas: que hablen los datos

En lugar de adivinar reglas CSS a ciegas, acudimos directamente a herramientas de bajo nivel de X11 para observar la causa real:

```bash
# 1. Hacer clic en las ventanas de Nautilus y Nemo respectivamente para leer X11 WM_CLASS (fijarse en el segundo campo res_class)
xprop WM_CLASS

# 2. Hacer clic en ambas ventanas para ver la profundidad de color X11 (fondo opaco de 24-bit vs canal alfa transparente ARGB de 32-bit)
xwininfo | grep -E "Window id:|Depth:"
```

La salida en ambas máquinas dejó la pista al descubierto de inmediato:

```text
# Ubuntu 22.04 (GTK3 Nautilus 42 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "Org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24

# Ubuntu 24.04 (GTK4 Nautilus 46 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24
```

Para cuantificar esa impresión visual de «tono blanquecino y grisáceo», realicé además dos muestreos con `XGetImage` de `libX11` exactamente sobre las mismas coordenadas de pantalla encima del mismo fondo de atardecer: por un lado leí el valor `RGB` final compuesto en la ventana Root (para medir con precisión el brillo y la dominante cromática percibidos), y por otro leí directamente los píxeles `ARGB` del propio Pixmap de cada ventana (extrayendo los 8 bits altos del canal Alpha para saber si la ventana ya llegaba semitransparente antes de entrar en el cristal esmerilado). Al instante salieron a la luz las dos causas raíz superpuestas.

### 5.3 Anatomía de la doble causa raíz

1. **Causa raíz A (lista blanca sensible a mayúsculas y minúsculas)**:
   Al comprobar la lista blanca de aplicaciones, `Blur my Shell` evalúa el segundo campo (`res_class`) de `WM_CLASS` en X11 y distingue **estrictamente entre mayúsculas y minúsculas**. En Ubuntu 22.04, Nautilus 42 (GTK3) expone **`Org.gnome.Nautilus`** con `O` mayúscula, y no se unifica en minúsculas como **`org.gnome.Nautilus`** hasta Nautilus 46 (GTK4) en 24.04. Si solo incluías la variante en minúsculas, Nautilus en 22.04 jamás coincidía con la lista blanca.
2. **Causa raíz B (`Depth 24` frente a `Depth 32` provoca una «doble semitransparencia acumulativa»)**:
   Nemo emplea una profundidad visual `Depth: 24`, sin canal Alpha propio: dibuja un fondo 100 % opaco y delega en `Blur my Shell` una **única capa** de semitransparencia y desenfoque.
   En cambio, Nautilus es una ventana ARGB de `Depth: 32` (con soporte nativo de transparencia a nivel de ventana), y da la casualidad de que el tema `Fluent-round-Dark` aplica un fondo semitransparente `rgba(..., 0.5)` a `.nautilus-window` tanto en sus hojas de estilo GTK3 como GTK4. En consecuencia, Nautilus sufre una doble atenuación —**semitransparencia del tema × reducción de opacidad de la extensión**— que reduce su opacidad efectiva a la mitad, deja atravesar las zonas luminosas del fondo de pantalla y vuelve la interfaz blanquecina y lavada.

El siguiente diagrama de la cadena de renderizado muestra con claridad la diferencia y el enfoque de la corrección:

{% mermaid %}
flowchart LR
    subgraph NEMO["Cadena normal de Nemo (Depth: 24)"]
        N1["Base opaca Depth 24"] --> N2["Reducción de opacidad y desenfoque en una sola capa (Blur my Shell)"] --> N3["Cristal esmerilado oscuro y uniforme"]
    end

    subgraph BEFORE["Nautilus antes del ajuste (Depth: 32 ARGB)"]
        B1["Depth 32 ARGB + tema Fluent rgba(..., 0.5)"] --> B2["Segunda reducción de opacidad y desenfoque (Blur my Shell)"] --> B3["Doble semitransparencia: tono blanquecino con fondo visible"]
    end

    subgraph AFTER["Nautilus corregido (override CSS opaco)"]
        A1["Depth 32 ARGB + CSS GTK sólido Alpha 255"] --> A2["Reducción de opacidad y desenfoque en una sola capa (Blur my Shell)"] --> A3["Transparencia visualmente idéntica a Nemo"]
    end
{% endmermaid %}

### 5.4 Solución completa

El enfoque definitivo es limpio y directo: **incluir ambas grafías (mayúscula y minúscula) en la lista blanca y sobrescribir mediante CSS GTK de usuario el fondo semitransparente propio de Nautilus con un tono oscuro sólido**, de modo que toda la transparencia quede controlada exclusivamente por la capa de `Blur my Shell`.

#### Paso 1: incluir ambas capitalizaciones en la lista blanca

Asegúrate de que el `whitelist` configurado en la sección 4 contenga simultáneamente `'Org.gnome.Nautilus'` y `'org.gnome.Nautilus'` (el comando proporcionado anteriormente ya incluye ambos, así que basta con reutilizarlo).

#### Paso 2 (Ubuntu 22.04 / GTK3): añadir reglas en `~/.config/gtk-3.0/gtk.css`

Escribe en `~/.config/gtk-3.0/gtk.css` el siguiente bloque de overrides verificado en máquina real (conserva las pseudoclases `:not(:hover):not(:active):not(:selected)` para no tapar el resaltado al pasar el cursor ni la selección de archivos):

```css
.nautilus-window.background.csd,
.nautilus-window.background.csd.unified {
  background-color: #303030;
}

.nautilus-window.background.csd headerbar.titlebar,
.nautilus-window.background.csd.unified headerbar.titlebar {
  background-color: #202020;
}

.nautilus-window.background.csd headerbar.titlebar:backdrop,
.nautilus-window.background.csd.unified headerbar.titlebar:backdrop {
  background-color: #2c2c2c;
}

.nautilus-window.background.csd placessidebar.sidebar,
.nautilus-window.background.csd.unified placessidebar.sidebar {
  background-color: #303030;
}

.nautilus-window.background.csd notebook > stack,
.nautilus-window.background.csd .nautilus-list-view,
.nautilus-window.background.csd .nautilus-canvas-view,
.nautilus-window.background.csd .nautilus-list-view treeview.view:not(:hover):not(:active):not(:selected),
.nautilus-window.background.csd notebook scrolledwindow > .view:not(:selected):not(:hover):not(:checked) {
  background-color: #2b2b2b;
}
```

#### Paso 3 (Ubuntu 24.04 / GTK4): envolver sin pérdidas `~/.config/gtk-4.0/gtk.css`

Nautilus 46 en Ubuntu 24.04 se basa en GTK4 / libadwaita, y tras instalar `Fluent-round-Dark` el archivo `~/.config/gtk-4.0/gtk.css` suele ser un enlace simbólico apuntando a `~/.themes/Fluent-round-Dark/gtk-4.0/gtk.css`. **Nunca añadas reglas directamente sobre el enlace simbólico**, ya que modificarías los archivos originales del tema y complicarías futuras actualizaciones o cambios de tema.

La forma correcta consiste en respaldar primero el enlace simbólico, sustituirlo por un archivo regular que importe el CSS original mediante `@import` y añadir al final las reglas opacas para las regiones de `.nautilus-window`:

```bash
# Respaldar primero el enlace simbólico original (si es un symlink, mover solo el enlace sin tocar el tema original)
if [ -L "$HOME/.config/gtk-4.0/gtk.css" ]; then
  cp -P "$HOME/.config/gtk-4.0/gtk.css" "$HOME/.config/gtk-4.0/gtk.css.symlink.bak"
  rm "$HOME/.config/gtk-4.0/gtk.css"
fi
```

Después crea `~/.config/gtk-4.0/gtk.css` (ten en cuenta que `@import url()` en CSS tampoco expande `~`; sustituye `/home/<user>` por la ruta absoluta de tu directorio personal):

```css
@import url("file:///home/<user>/.themes/Fluent-round-Dark/gtk-4.0/gtk.css");

/* Sobrescribir el fondo semitransparente de Nautilus 46 por un fondo opaco para eliminar la doble transparencia con Blur my Shell */
window.nautilus-window,
window.nautilus-window.background {
  background-color: #303030;
}

window.nautilus-window headerbar {
  background-color: #202020;
}

window.nautilus-window headerbar:backdrop {
  background-color: #2c2c2c;
}

window.nautilus-window .navigation-sidebar,
window.nautilus-window .sidebar-pane {
  background-color: #303030;
}

window.nautilus-window .nautilus-list-view,
window.nautilus-window .nautilus-grid-view,
window.nautilus-window .view:not(:selected):not(:hover):not(:active) {
  background-color: #2b2b2b;
}
```

#### Paso 4: cerrar por completo y reiniciar Nautilus

Por defecto Nautilus permanece activo en segundo plano, por lo que cerrar la ventana con el botón superior derecho no recarga el CSS de GTK. Hay que terminar la instancia residente con `-q` y volver a abrirlo:

```bash
nautilus -q
```

### 5.5 Verificación cuantitativa: comparativa de muestreo X11 con `XGetImage`

Tras ejecutar `nautilus -q`, volvimos a colocar Nautilus y Nemo exactamente sobre la misma región del mismo fondo de atardecer y repetimos la captura con `XGetImage` de X11 para medir el RGB compuesto y el canal Alpha ARGB de la ventana:

| Equipo de prueba | Métrica observada | Antes de corregir | Después de corregir | Referencia (Nemo) |
| :--- | :--- | :--- | :--- | :--- |
| Ubuntu 22.04 | RGB del fondo de la lista de archivos en las mismas coordenadas | `RGB(241, 185, 158)` (anómalamente claro y cálido) | **`RGB(90, 77, 71)`** | `RGB(91, 78, 70)` (diferencia ≤ 1 por canal) |
| Ubuntu 24.04 | Canal Alpha ARGB de la propia ventana de Nautilus | `130` / `192` (semitransparencia del tema) | **`255`** (fondo 100 % sólido, renderizado en una sola capa de desenfoque) | Fondo sólido Depth 24 + desenfoque en una sola capa |

De `RGB(241, 185, 158)` convergió a `RGB(90, 77, 71)`, prácticamente idéntico al `RGB(91, 78, 70)` de Nemo: puestos uno junto al otro, ambos gestores de archivos parecen por fin diseñados dentro del mismo sistema visual.

![Captura real tras la corrección: Nemo (izquierda) y Nautilus (derecha) con transparencia de cristal esmerilado unificada sobre el mismo fondo de isla al atardecer](/img/ubuntu-gnome/01-nautilus-vs-nemo-before-after.webp)

---

## 6. Reversión en un paso y adelanto del siguiente artículo

Si tras cualquier ajuste quieres volver exactamente al estado anterior a los cambios, solo tienes que ejecutar el script de restauración generado en la sección 1:

```bash
# Reemplazar <timestamp> por el directorio con la marca de tiempo de la copia de seguridad real
~/.local/share/desktop-theme-backup-<timestamp>/restore.sh
nautilus -q
```

Con esto quedan completamente asentados la estructura de cristal esmerilado oscuro, el fondo dinámico día/noche al atardecer y la coherencia entre los dos gestores de archivos tanto en Ubuntu 22.04 como en 24.04. Sin embargo, en cuanto abres la terminal y el navegador para ponerte a programar, aparece enseguida el siguiente conjunto de problemas habituales: **fuentes CJK borrosas, desalineación monoespaciada al mezclar texto latino y chino, reglas del sistema que pisan tu `fonts.conf` e incluso fallos al copiar con `Ctrl+C` en la barra de direcciones de Chrome**.

En la siguiente entrega atacaremos de lleno el renderizado tipográfico, la vinculación estricta en `fontconfig`, el tema oscuro de `fcitx5` y los conflictos de atajos: [Sistema de fuentes, vinculación estricta en `fontconfig`, `fcitx5` y solución de atajos](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/).

---

## Navegación de la serie

| # | Artículo | Descripción |
| :---: | :--- | :--- |
| `#0` | [Configuración de Estación Ubuntu · Índice](/es/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Índice de la serie, línea base en doble equipo y diagrama de arquitectura de extremo a extremo |
| `#1` | [Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/) | Base inicial: instalación de extensiones GNOME, hábitos de ventanas y elección entre X11 y Wayland |
| `#2` | **Ubuntu GNOME: cristal esmerilado oscuro y unificación de transparencia en gestores de archivos duales (22.04 / 24.04)** | **Artículo actual**: trío de temas, fondo dinámico día/noche XML nativo, Blur my Shell y solución de transparencia en Nautilus/Nemo |
| `#3` | [Sistema de fuentes, vinculación estricta en `fontconfig`, `fcitx5` y solución de atajos](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd, vinculación estricta y solución de problemas con el método de entrada |
| `#4` | [CLI de terminal, unificación de Qt5, VS Code/Cursor y Chrome](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, qt5ct, editores y script de unificación para Chrome |
| `#5` | [Ciclo visual completo de GRUB, Plymouth y GDM hasta la pantalla de bloqueo](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | Menú de arranque, montaje no destructivo de GDM, pantalla de bloqueo coherente y matriz global de reversión |
| `#6` | [Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/) | Suite de desarrollo en terminal: vimplus + coc.nvim + clangd y vista previa de Markdown |
| `#7` | [Sin migrar a Neovim: transforma Vim 9 + vimplus en un editor moderno con cristal esmerilado oscuro sin cambios invasivos](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fondo transparente Catppuccin Mocha, ventanas flotantes sólidas con bordes redondeados, barra de estado en cápsula y protección frente a bloqueos con archivos grandes |
| `#8` | [Personalización integral y alineación de productividad en herramientas de desarrollo de Ubuntu: guía completa para VS Code / Cursor / tmux / Git Delta / fzf / Typora](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Ajuste fino de VS Code/Cursor, barra de estado en cápsula nativa de tmux sin plugins, cadena de productividad delta/fzf/fd/zoxide y cierre visual en Typora/Guake/gedit |
