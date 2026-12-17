---
title: "Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04"
date: 2026-04-02 16:00:00
updated: 2026-12-17 13:20:00
tags:
  - Entorno Linux
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 1
description: "Ubuntu 22.04 GNOME 42.9 / X11: configuración y solución de lentitud (extensiones, gsettings, orca, monitor de memoria gnome-shell y GPU con blur)."
cover: /img/covers/linux-tools.webp
---

> hippo: Después de instalar Ubuntu Desktop, siempre se siente incompleto si no se ajusta un poco. Este artículo documenta mi proceso completo de configuración del escritorio GNOME: siguiendo los pasos en orden obtendrás un escritorio cómodo y atractivo.

---

## 1. Qué cubre esta guía

GNOME es el entorno de escritorio predeterminado de Ubuntu. Funciona nada más instalarlo, pero algunos aspectos resultan poco prácticos: no incluye monitor del sistema, el cambio de ventanas es demasiado básico, la gestión de extensiones depende de pasos manuales...

Esta guía cubre la personalización visual, la instalación de extensiones y los ajustes más útiles del entorno de escritorio GNOME. Está basada en mi entorno real (Ubuntu 22.04 LTS / GNOME 42.9 / X11) y, si la sigues paso a paso, dejarás listo un escritorio cómodo para el día a día.

<!-- more -->

---

## 2. Comprobar la información del sistema

Antes de empezar, conviene revisar el entorno actual, ya que los pasos siguientes dependen de estos datos:

```bash
# Versión del sistema
lsb_release -a

# Versión de GNOME
gnome-shell --version

# Tipo de sesión (X11 o Wayland; afecta la compatibilidad de algunas extensiones)
echo $XDG_SESSION_TYPE

# Extensiones instaladas
gnome-extensions list
```

---

## 3. Acelerar las animaciones

Puedes acelerar las animaciones de las ventanas mediante la variable de entorno de factor de ralentización que soportan GNOME Shell / St (un valor menor que `1.0` acelera las animaciones; por ejemplo, `0.75` reduce su duración al 75 % de la original), sin necesidad de instalar extensiones adicionales:

Edita `/etc/environment` y añade la siguiente línea:

```ini
GNOME_SHELL_SLOWDOWN_FACTOR=0.75
```

Cierra sesión y vuelve a iniciar para que el cambio surta efecto. ¿Por qué usar `/etc/environment`? Porque GDM (el gestor de pantalla) inicia GNOME Shell sin cargar los archivos de configuración del shell, mientras que PAM sí lee `/etc/environment` y lo aplica a todas las sesiones de inicio. Si prefieres desactivar las animaciones por completo de forma directa, ejecuta:

```bash
gsettings set org.gnome.desktop.interface enable-animations false
```

---

## 4. Temas y apariencia

### 4.1 Ajustes básicos de apariencia

```bash
# Tema GTK (variante azul integrada en Ubuntu)
gsettings set org.gnome.desktop.interface gtk-theme 'Yaru-blue'

# Tema de iconos
gsettings set org.gnome.desktop.interface icon-theme 'Yaru-blue'

# Modo oscuro
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'

# Disposición de botones de ventana (esquina superior izquierda: icono + minimizar + maximizar + cerrar)
gsettings set org.gnome.desktop.wm.preferences button-layout 'icon:minimize,maximize,close'

# Mostrar día de la semana y segundos en la barra superior
gsettings set org.gnome.desktop.interface clock-show-weekday true
gsettings set org.gnome.desktop.interface clock-show-seconds true
```

### 4.2 Instalar temas de terceros

Si quieres usar temas de terceros como Adw-gtk o Catppuccin, primero debes habilitar la extensión User Themes (consulta la siguiente sección). Los archivos de los temas se colocan en las siguientes rutas:

| Tipo | Ruta | Descripción |
|------|------|-------------|
| Tema GTK 3 | `~/.themes/<nombre-del-tema>/gtk-3.0/` | Se aplica mediante `gtk-theme` en `gsettings` |
| Tema GTK 4 / libadwaita | `~/.config/gtk-4.0/` | Copia o enlaza simbólicamente `gtk.css`, `gtk-dark.css` y `assets/` del tema en este directorio |
| Tema de Shell | `~/.themes/<nombre-del-tema>/gnome-shell/` | Requiere habilitar la extensión User Themes para surtir efecto |
| Tema de iconos | `~/.icons/` (o `~/.local/share/icons/`) | Se aplica mediante `icon-theme` |

Para aplicar un tema de Shell de terceros:

```bash
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'nombre-del-tema'
```

---

## 5. Extensiones de GNOME

### 5.1 Métodos de instalación

**Método 1: Aplicación Extension Manager (la más sencilla, recomendada)**

Los repositorios oficiales de Ubuntu 22.04 incluyen un gestor gráfico de extensiones que no depende de complementos del navegador ni sufre las restricciones de comunicación del sandbox Snap de Firefox:

```bash
sudo apt install gnome-shell-extension-manager
```

Una vez instalado, abre **Extension Manager** desde el menú de aplicaciones, cambia a la pestaña **Browse** y podrás buscar e instalar extensiones con un solo clic.

**Método 2: Instalación desde el navegador**

En los repositorios oficiales de Ubuntu 22.04, el paquete conector del host se llama `chrome-gnome-shell` (nota: a partir de Ubuntu 22.10 pasó a llamarse `gnome-browser-connector`):

```bash
sudo apt install chrome-gnome-shell
```

Después, instala la extensión **GNOME Shell integration** en tu navegador, accede a https://extensions.gnome.org, busca la extensión deseada y activa su interruptor (si usas la versión Snap del navegador y aparece un error de conexión, es más fiable utilizar el método 1).

**Método 3: Instalación manual desde la línea de comandos**

```bash
# Descargar el archivo zip de la extensión
wget -O ext.zip "https://extensions.gnome.org/download-extension/UUID.shell-extension.zip?version_tag=TAG"

# Descomprimir en el directorio local de extensiones
mkdir -p ~/.local/share/gnome-shell/extensions/UUID
unzip ext.zip -d ~/.local/share/gnome-shell/extensions/UUID

# Reiniciar GNOME Shell (solo válido en X11, systemd lo relanza sin perder ventanas; en Wayland hay que cerrar sesión y volver a entrar)
kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"

# Habilitar
gnome-extensions enable UUID
```

### 5.2 Comandos habituales de gestión de extensiones

```bash
gnome-extensions list              # Listar todas las extensiones instaladas
gnome-extensions list --enabled    # Mostrar solo las habilitadas
gnome-extensions info <UUID>       # Ver detalles de la extensión
gnome-extensions enable <UUID>     # Habilitar
gnome-extensions disable <UUID>    # Deshabilitar

# Desinstalar: eliminar el directorio directamente
rm -rf ~/.local/share/gnome-shell/extensions/<UUID>     # Instalación de usuario
sudo rm -rf /usr/share/gnome-shell/extensions/<UUID>    # Instalación del sistema
```

### 5.3 Lista de extensiones recomendadas

Las 14 extensiones que utilizo:

| Extensión | Propósito | Origen |
|-----------|-----------|--------|
| Applications Menu | Menú categorizado de aplicaciones en la barra superior | Incluida en el sistema |
| User Themes | Permite cargar temas de Shell de terceros | Incluida en el sistema |
| Native Window Placement | Distribución compacta de ventanas en la vista general (Overview) | Incluida en el sistema |
| Ubuntu Dock | Barra de tareas lateral izquierda | Predeterminada en Ubuntu |
| Vitals | Monitor del sistema (temperatura / CPU / memoria) | Instalación manual |
| Coverflow Alt-Tab | Efecto 3D para el cambio de ventanas con Alt+Tab | Instalación manual |
| AppIndicator Support | Soporte para iconos en la bandeja del sistema | Instalación manual |
| Logo Menu | Menú con el icono de la distribución en la esquina superior izquierda | Instalación manual |
| Lunar Calendar | Muestra el calendario lunar en la barra superior | Instalación manual |
| Add to Desktop | Enviar aplicaciones al escritorio desde el menú contextual | Instalación manual |
| Workspace indicator | Indicador de espacios de trabajo en la barra superior | Instalación manual |
| Compiz windows effect | Efecto de ventanas elásticas al arrastrarlas | Instalación manual |
| Compiz magic lamp | Efecto de lámpara mágica al minimizar ventanas | Instalación manual |
| Lock screen background | Personalización del fondo de la pantalla de bloqueo | Instalación manual |

---

## 6. Configuración habitual con gsettings

### 6.1 Gestión de ventanas

```bash
# Ajuste magnético de ventanas (arrastrar al borde de la pantalla para media pantalla/maximizar)
gsettings set org.gnome.mutter edge-tiling true

# Centrar ventanas nuevas
gsettings set org.gnome.mutter center-new-windows true

# Fijar a 1 espacio de trabajo (recomendable desactivar espacios dinámicos si no usas varios)
gsettings set org.gnome.mutter dynamic-workspaces false
gsettings set org.gnome.desktop.wm.preferences num-workspaces 1
```

### 6.2 Gestor de archivos (Nautilus)

```bash
# Mostrar archivos ocultos
gsettings set org.gnome.nautilus.preferences show-hidden-files true

# Vista de lista por defecto
gsettings set org.gnome.nautilus.preferences default-folder-viewer 'list-view'
```

### 6.3 Ejemplo de atajo de teclado personalizado

```bash
# Abrir terminal con Ctrl+Alt+T
gsettings set org.gnome.settings-daemon.plugins.media-keys custom-keybindings \
  "['/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/']"
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ name 'Terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ command 'gnome-terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ binding '<Control><Alt>t'
```

---

## 7. Problemas reales y diagnóstico de rendimiento (actualizado con pruebas)

Este escritorio lleva tiempo funcionando en mi estación de desarrollo principal (Ubuntu 22.04 LTS / GNOME 42.9 / X11 / RTX 4060 Ti). Tras un uso prolongado, los síntomas más frecuentes son lentitud general, tirones al cambiar de ventana y un consumo elevado de GPU. A continuación documento las tres causas principales identificadas en un diagnóstico real y cómo corregir cada una.

### 7.1 Lentitud inexplicable y picos de cambios de contexto: revisa si se activó `orca` por accidente

Por defecto, GNOME asigna el atajo `Alt+Super+S` al lector de pantalla `orca`, muy fácil de pulsar sin querer al usar combinaciones de teclas. Una vez activado, `gnome-session-binary` arranca `orca` automáticamente en cada inicio de sesión. En mi equipo llegó a ocupar `768MiB` de memoria de forma permanente (`624MiB` en Swap) y a escuchar de manera continua eventos de accesibilidad AT-SPI de todo el escritorio y la terminal; sumado a la paginación, disparó los cambios de contexto del sistema a `43k~66k/s` y las interrupciones de hardware a `24k~33k/s`.

Comprueba primero su estado, luego desactívalo y borra el atajo para evitar activaciones accidentales:

```bash
# Comprobar si el lector de pantalla está activado por error y si orca está en ejecución
gsettings get org.gnome.desktop.a11y.applications screen-reader-enabled
pgrep -af orca

# Desactivar el lector de pantalla y limpiar el atajo Alt+Super+S para evitar pulsaciones accidentales
gsettings set org.gnome.desktop.a11y.applications screen-reader-enabled false
gsettings set org.gnome.settings-daemon.plugins.media-keys screenreader "[]"

# Si no necesitas lector de pantalla, marca pyatspi como manual (si usas el árbol de accesibilidad) antes de desinstalar orca
sudo apt-mark manual python3-pyatspi
sudo apt-get remove -y orca
```

Hay un detalle importante: si en este equipo ejecutas scripts de automatización de escritorio o `pyatspi` que dependan del árbol de controles AT-SPI, mantén `org.gnome.desktop.interface toolkit-accessibility` en `true`. Ejecutar `apt-mark manual python3-pyatspi` evita que un futuro `apt autoremove` elimine también `python3-pyatspi`.

### 7.2 Crecimiento continuo de memoria en GNOME Shell (X11 + NVIDIA): recarga automática cada hora sin interrupciones

La combinación `gnome-shell 42.9 + X11 + NVIDIA` en Ubuntu 22.04 presenta una fuga lenta de memoria. Tras varios días sin cerrar sesión, el proceso `gnome-shell` supera fácilmente los `3GiB` (antes de mi diagnóstico ya alcanzaba `3,632MiB`, de los cuales `2,985MiB` estaban en Swap), provocando paginación constante y tirones al cambiar de ventana.

El primer paso de diagnóstico es deshabilitar las extensiones para descartar fugas en alguna de ellas:

```bash
# Consultar el uso de memoria física y Swap de gnome-shell
pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
grep -E '^(VmRSS|VmSwap):' "/proc/${pid}/status"

# Si sospechas de una fuga en alguna extensión, deshabilita todas primero y reactívalas una por una
gnome-extensions list --enabled | while read -r ext; do gnome-extensions disable "$ext"; done
```

Si tras deshabilitar las extensiones la memoria de `gnome-shell` sigue creciendo lentamente, puedes configurar un script periódico de `systemd --user` en X11. Solo dispara la recarga cuando `VmRSS + VmSwap >= 1536MiB` y además la pantalla está bloqueada o lleva al menos 5 minutos sin actividad de teclado ni ratón, de modo que pasa prácticamente inadvertido al programar.

Aquí se usa deliberadamente `kill -TERM <MainPID>` en lugar de `killall -HUP` o `kill -9`: en GNOME 42.9, `org.gnome.Shell.Eval` está deshabilitado y `SIGHUP` tampoco se interpreta como señal de recarga; en cambio, al recibir `SIGTERM` sale limpiamente (`exit 0`) y `org.gnome.Shell@x11.service` (con `Restart=always` y `RestartSec=0ms` por defecto) lo relanza sin pérdidas, sin coredumps, sin cerrar procesos de terminal y sin activar `OnFailure` ni deshabilitar tus extensiones.

Crea `~/.local/bin/gnome-shell-mem-guard.sh` y asígnale permisos de ejecución (`chmod +x`):

```bash
#!/usr/bin/env bash
# Solo activo en X11: recarga gnome-shell sin pérdidas cuando VmRSS+VmSwap supera el umbral y la sesión está bloqueada o inactiva
set -euo pipefail

readonly THRESHOLD_MB="${THRESHOLD_MB:-1536}"
readonly MIN_IDLE_SEC="${MIN_IDLE_SEC:-300}"
DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
fi

log() { printf '[gnome-shell-mem-guard] %s\n' "$*"; }

# Omitir automáticamente en Wayland para evitar cerrar toda la sesión y sus ventanas
if ! systemctl --user is-active --quiet org.gnome.Shell@x11.service; then
  log "Skip: org.gnome.Shell@x11.service is not active (non-X11 session)."
  exit 0
fi

pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service 2>/dev/null || true)"
if [[ -z "$pid" || "$pid" == "0" || ! -r "/proc/${pid}/status" ]]; then
  log "Skip: unable to locate active gnome-shell PID."
  exit 0
fi

total_mb="$(awk '/^VmRSS:/{r=$2} /^VmSwap:/{s=$2} END{printf "%d\n", int((r+s)/1024)}' "/proc/${pid}/status")"
if (( total_mb < THRESHOLD_MB )); then
  log "OK: gnome-shell (PID=${pid}) total=${total_mb}MiB < threshold=${THRESHOLD_MB}MiB."
  exit 0
fi

# Si falla la consulta D-Bus, asumir por seguridad "desbloqueado, inactivo 0s" y omitir sin interrumpir el trabajo
locked=0
lock_out="$(gdbus call --session --dest org.gnome.ScreenSaver --object-path /org/gnome/ScreenSaver --method org.gnome.ScreenSaver.GetActive 2>/dev/null || true)"
if [[ "$lock_out" == *"(true,"* ]]; then
  locked=1
fi

idle_out="$(gdbus call --session --dest org.gnome.Mutter.IdleMonitor --object-path /org/gnome/Mutter/IdleMonitor/Core --method org.gnome.Mutter.IdleMonitor.GetIdletime 2>/dev/null || true)"
idle_ms="$(printf '%s' "$idle_out" | sed -En 's/.*uint64 ([0-9]+).*/\1/p')"
idle_sec=$(( ${idle_ms:-0} / 1000 ))

if (( locked == 0 && idle_sec < MIN_IDLE_SEC )); then
  log "Defer: total=${total_mb}MiB >= ${THRESHOLD_MB}MiB, user active (idle=${idle_sec}s)."
  exit 0
fi

if (( DRY_RUN == 1 )); then
  log "DRY-RUN: would send SIGTERM to PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
  exit 0
fi

log "Reloading gnome-shell PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
kill -TERM "$pid"
```

Acompáñalo con las unidades `~/.config/systemd/user/gnome-shell-mem-guard.service` y `.timer`:

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.service
[Unit]
Description=Reload GNOME Shell (X11) when memory exceeds threshold while idle/locked
After=graphical-session.target

[Service]
Type=oneshot
Environment=THRESHOLD_MB=1536
Environment=MIN_IDLE_SEC=300
ExecStart=%h/.local/bin/gnome-shell-mem-guard.sh
```

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.timer
[Unit]
Description=Hourly GNOME Shell (X11) memory leak guard timer

[Timer]
OnCalendar=hourly
RandomizedDelaySec=120
Persistent=false

[Install]
WantedBy=timers.target
```

Habilita el temporizador y verifica su funcionamiento con `--dry-run`:

```bash
systemctl --user daemon-reload
systemctl --user enable --now gnome-shell-mem-guard.timer
~/.local/bin/gnome-shell-mem-guard.sh --dry-run
# Ejemplo de salida real:
# [gnome-shell-mem-guard] OK: gnome-shell (PID=1544621) total=454MiB < threshold=1536MiB.

# Consultar el historial de ejecuciones cada hora
journalctl --user -u gnome-shell-mem-guard.service -n 20
```

Esta solución tiene dos límites reales a tener en cuenta: primero, **solo aplica a sesiones X11** (en Wayland, enviar `SIGTERM` a `gnome-shell` termina todos los procesos gráficos; por eso el script lo comprueba y lo omite al principio); segundo, aunque la recarga en X11 conserva ventanas y procesos de terminal, la pantalla parpadea en negro durante `1~2` segundos, así que conviene mantener la protección de pantalla bloqueada o 5 minutos de inactividad para no interrumpir grabaciones ni sesiones de programación.

### 7.3 Consumo elevado de GPU con `Blur my Shell`: coste y compromiso de `hacks-level=3`

Si tienes instalado `Blur my Shell` (las mediciones siguientes corresponden a la versión v47 bajo GNOME 42.9; las versiones recientes para GNOME 45+ tienen cambios internos) y activaste `hacks-level=3` para lograr efecto esmerilado en la terminal, revisa `_update_clipped_redraws` en el código fuente de la extensión (`~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/extension.js`). Cuando `HACKS_LEVEL === 3`, la extensión invoca `Meta.add_clutter_debug_flags(..., DISABLE_CLIPPED_REDRAWS, null)` para desactivar el redibujado parcial del compositor: incluso el parpadeo de un solo cursor obliga a redibujar toda la pantalla.

En pruebas aisladas de parámetros sobre la misma RTX 4060 Ti, desactivar `hacks-level=3` y pasar a desenfoque estático en la barra superior y el Dock redujo el uso de GPU de `37% / 1211MiB` a `17~20% / 979MiB`. Si quieres mantener el efecto esmerilado en la terminal reduciendo a la mitad la carga de GPU, el compromiso más práctico es bajar `hacks-level` de `3` a `1` dejando activo el desenfoque de aplicaciones:

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 1
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/blur true
```

Si prefieres conservar el desenfoque dinámico completo y tu GPU tiene margen de sobra, puedes dejar `hacks-level=3` y apoyarte en el script horario de control de memoria de la sección 7.2.

### 7.4 Comparativa real tras 14.5 horas de ejecución nocturna

A continuación se muestran las mediciones del equipo completo tras desinstalar `orca`, activar el control de memoria de la sección 7.2 y **mantener el desenfoque dinámico completo de `Blur my Shell`** durante 14.5 horas seguidas durante la noche (bajo carga habitual del sistema completo, distinta a la prueba aislada de niveles de desenfoque de la sección 7.3):

| Métrica medida | Antes | Después (medición real) |
| :--- | :--- | :--- |
| Cambios de contexto `cs` | `43k~66k/s` | `23k~26k/s` (reducción superior al 50 %) |
| Interrupciones del sistema `in` | `24k~33k/s` | `15k~16.5k/s` |
| CPU inactiva / carga 15m | `82%~84%` / `2.37` | `90%~91%` / `1.58` |
| Memoria total de `gnome-shell` (RSS+Swap) | `3,632MiB` | `451MiB` (tras 14.5 h nocturnas) |
| Uso / temperatura de GPU (con blur activo) | `40%` / `55°C` | `36%` / `50°C` |
| Uso de Swap `zram0` | `98%` (`15.3/15.6GiB`) | `88%` (`13.7/15.6GiB`) |

Un último apunte: si tras optimizar el escritorio el uso de Swap `zram0` sigue por encima del 80 %, el cuello de botella normalmente ya no es `gnome-shell`. Conviene revisar con `ps` o `smem` el consumo de memoria de navegadores con múltiples ventanas, IDEs y servicios de contenedores locales.

### 7.5 X11 frente a Wayland y recarga manual de extensiones

Ubuntu 22.04 utiliza Wayland de forma predeterminada, pero algunas extensiones visuales y herramientas antiguas ofrecen mejor compatibilidad bajo X11 (puedes cambiar desde el icono de engranaje en la esquina inferior derecha de la pantalla de inicio de sesión). Si instalas una extensión manualmente o necesitas recargar el escritorio al momento:

- **X11**: envía `SIGTERM` para que systemd lo relance sin pérdidas (conserva todas las ventanas abiertas y los procesos de terminal):
  ```bash
  kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
  ```
- **Wayland**: no soporta la recarga del Shell en caliente; tras modificar extensiones de bajo nivel es necesario cerrar sesión y volver a iniciar.

---

## 8. Copia de seguridad y restauración de la configuración

Una vez terminada la configuración, puedes exportar todos los ajustes de GNOME de una sola vez con `dconf dump` (resulta más completo que ejecutar `gsettings get` por separado y se puede volver a aplicar directamente), junto con la lista de extensiones:

```bash
# Exportar la lista actual de extensiones habilitadas
gnome-extensions list --enabled > ~/gnome-extensions.list

# Exportar por completo la configuración del escritorio y extensiones bajo /org/gnome/
dconf dump /org/gnome/ > ~/gnome-dconf.ini
```

En un entorno nuevo, tras instalar las mismas extensiones, basta un solo comando para restaurar toda la apariencia, los atajos de teclado y los ajustes de ventanas:

```bash
dconf load /org/gnome/ < ~/gnome-dconf.ini
```

---

> **Lectura recomendada (serie avanzada de extremo a extremo)**: Si quieres ir un paso más allá y construir un entorno unificado para Ubuntu 22.04 / 24.04 —desde el **menú de arranque GRUB, Plymouth, la pantalla de inicio GDM, el escritorio oscuro con efecto de cristal esmerilado, fuentes monoespaciadas CJK/latinas y el método de entrada `fcitx5`, hasta CLI de terminal / Qt5 / VS Code & Cursor / Chrome**— resolviendo problemas como la inconsistencia de transparencia en gestores de archivos duales o los conflictos de prioridad de `fontconfig`, continúa con la serie completa 👉 [Configuración de Estación Ubuntu · Índice](/es/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/).

---

*Última actualización: 2026-12-17*
---

## Navegación de la serie

- Índice: [Configuración de Estación Ubuntu · Índice](/es/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- Siguiente artículo: [Ubuntu GNOME: cristal esmerilado oscuro y unificación de transparencia en gestores de archivos duales (22.04 / 24.04)](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
