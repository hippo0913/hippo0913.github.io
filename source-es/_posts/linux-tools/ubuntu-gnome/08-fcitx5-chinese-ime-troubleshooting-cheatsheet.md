---
title: "Ubuntu Fcitx5: fallos de chino en Chrome, VS Code y Qt5"
date: 2026-12-10 20:15:00
updated: 2026-12-10 20:15:00
tags:
  - Entorno Linux
  - Flujo de Trabajo e Introducción
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 10
description: "Guía de fallos Fcitx5 en Ubuntu 22.04 y 24.04/Wayland: variables de entorno, módulos GTK/Qt5, Chrome, VS Code, Preedit y Rime."
cover: /img/ubuntu-gnome/08-fcitx5-troubleshooting-cover.webp
---

Tras instalar `fcitx5` en un escritorio Ubuntu GNOME, el problema más habitual no es que «no funcione en absoluto», sino que **depende de la aplicación**. La terminal y el editor de texto escriben en chino sin problemas, pero al pasar a Chrome, VS Code, una app Qt5 o un paquete Snap/AppImage, pulsar `Ctrl+Space` no hace nada o la ventana de candidatos aparece clavada en la esquina inferior izquierda.

Este artículo no cubre la selección tipográfica ni los temas oscuros (consulta [Renderizado de fuentes y personalización de fcitx5 en Ubuntu](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)). A continuación tienes una hoja de consulta directa organizada por **síntoma → causa raíz → corrección mínima → verificación**. Todos los nombres de paquetes, rutas y salidas de diagnóstico se han comprobado en equipo real con **Ubuntu 22.04.5 LTS (`fcitx5 5.0.14` + `fcitx5-rime 5.0.11` + GNOME X11)**, indicando explícitamente las diferencias en **Ubuntu 24.04 / Wayland**. Las plantillas complementarias están publicadas en [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit) (`--only fonts-ime`).

| Síntoma frecuente | Causa raíz habitual | Ir a la sección |
| :--- | :--- | :-: |
| El icono aparece en la bandeja tras instalar, pero ninguna app cambia a chino | `im-config` sigue apuntando a `ibus` o las variables de sesión no se cargaron | [2. Variables de entorno y conflicto con IBus](#2-Sin-entrada-en-chino-tras-instalar-im-config-y-conflicto-con-IBus) |
| La terminal acepta chino, pero apps GTK / Qt5 no responden en absoluto | Faltan paquetes `fcitx5-frontend-gtk3/gtk4/qt5` o la app incluye sus propias libs Qt | [3. Módulos GTK y Qt faltantes](#3-Algunas-apps-no-aceptan-chino-modulos-GTK-Qt-y-bibliotecas-integradas) |
| Chrome / VS Code / Electron no escriben o descolocan candidatos en Wayland | Electron / Chromium no activó el protocolo IME de Wayland o hay aislamiento Snap | [4. Adaptación de Chrome y VS Code](#4-Fallos-en-Chrome-VS-Code-y-apps-Electron-bajo-X11-Wayland) |
| `Ctrl+C` falla en la barra de Chrome o el idioma se mezcla al cambiar ventana | `Preedit` en línea entra en conflicto con la selección, o `ShareInputState` sigue activo | [5. Preedit y conflictos de atajos](#5-Preedit-que-absorbe-atajos-estado-compartido-entre-ventanas-y-conflictos-de-teclas) |
| Los cambios en `fcitx5-rime` no surten efecto o revierte al pinyin por defecto | No se lanzó el redespliegue de Rime o un error de indentación YAML anuló el archivo | [6. Rime y recarga en caliente](#6-Fallos-de-despliegue-en-fcitx5-rime-y-reinicio-del-demonio) |

<!-- more -->

---

## 1. Diagnóstico en 30 segundos: no edites configuraciones a ciegas

El peor error al depurar un método de entrada es modificar `/etc/profile` y `~/.bashrc` sin revisar el estado real. Fcitx5 incluye la herramienta `fcitx5-diagnose`: junto con `im-config` y las variables de entorno, en medio minuto sabrás si el fallo está en el proceso, el entorno o los módulos frontend:

```bash
# 1. Comprobar el tipo de sesión actual y las variables de entorno IM
echo "SESSION=$XDG_SESSION_TYPE"
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS|SDL_IM_MODULE)=' | sort

# 2. Comprobar el marco de entrada activo (línea 1: sistema, línea 2: usuario actual)
im-config -m | head -n 2

# 3. Comprobar los paquetes frontend de fcitx5 instalados en el equipo
dpkg -l 'fcitx5-frontend-*' 2>/dev/null | awk '/^ii/{print $2, $3}'

# 4. Revisar el diagnóstico completo de fcitx5-diagnose (estado de Fcitx y secciones GTK3/Qt5)
LC_ALL=C fcitx5-diagnose | grep -E '^#|not running|Cannot find'
```

En un escritorio Ubuntu 22.04 X11 sano, la salida de los tres primeros comandos debe ser parecida a esta:

```text
SESSION=x11
GTK_IM_MODULE=fcitx
QT_IM_MODULE=fcitx
XMODIFIERS=@im=fcitx
---
default
fcitx5
---
fcitx5-frontend-gtk2:amd64 5.0.12-1
fcitx5-frontend-gtk3:amd64 5.0.12-1
fcitx5-frontend-gtk4:amd64 5.0.12-1
fcitx5-frontend-qt5 5.0.10-1build1
```

Si falta alguna línea, aparece `ibus` o `fcitx5-diagnose` reporta `Fcitx5 is not running`, salta directamente a la sección correspondiente. Ten en cuenta que en Ubuntu 22.04 `fcitx5-diagnose` siempre avisa que no encuentra el módulo de Qt4 ni `immodules.cache` de GTK4 (22.04 no incluye Qt4 y GTK4 ya no usa ese archivo de caché); ambos avisos son ruido conocido y se pueden ignorar.

---

## 2. Sin entrada en chino tras instalar: `im-config` y conflicto con IBus

### 1. Síntoma y causa raíz

Ubuntu GNOME trae `ibus` activado por defecto. A menudo instalas `fcitx5` con `apt`, lo arrancas a mano y ves el icono en la bandeja, pero al volver a iniciar sesión `GTK_IM_MODULE` y `QT_IM_MODULE` siguen vacías o apuntando a `ibus`, por lo que el atajo de cambio de idioma no hace nada.

### 2. Corrección mínima

Cambia primero el marco del usuario a `fcitx5` y asegúrate de que las variables se cargan antes de arrancar la sesión gráfica. **No escribas `IM_MODULE` en `~/.bashrc`**: `.bashrc` solo aplica a shells interactivas y las apps lanzadas desde el escritorio (como Chrome o VS Code) jamás lo leen.

```bash
# 1. Definir fcitx5 como marco de entrada para el usuario actual
im-config -n fcitx5

# 2. Confirmar que el cambio se guardó en ~/.xinputrc
cat ~/.xinputrc
```

Si tras iniciar sesión (especialmente en sesiones personalizadas o Wayland) `env` sigue sin mostrar las variables, añade un archivo de entorno de usuario para systemd en `~/.config/environment.d/fcitx5.conf` (requiere cerrar sesión y volver a entrar):

```ini
# En sesiones X11 conviene mantener las tres principales; para Wayland puro revisa la sección 4
GTK_IM_MODULE=fcitx
QT_IM_MODULE=fcitx
XMODIFIERS=@im=fcitx
SDL_IM_MODULE=fcitx
```

{% note info %}
**Usa el valor `fcitx`, no `fcitx5`**: los módulos frontend GTK/Qt de Fcitx5 conservan deliberadamente el nombre `fcitx` por compatibilidad (en `/usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules.cache` verás que `im-fcitx5.so` registra tanto `fcitx` como `fcitx5`). Definir `fcitx` es la opción más estable.
{% endnote %}

### 3. ¿Conviene ejecutar `apt purge ibus`?

**No desinstales `ibus` ni sus dependencias**. En Ubuntu GNOME, `ubuntu-desktop` y `gnome-shell` dependen directamente de bibliotecas de `ibus`, y ejecutar `purge ibus` puede arrastrar y eliminar componentes del escritorio. Basta con cambiar el marco mediante `im-config -n fcitx5` y comprobar que `pgrep -a ibus-daemon` no está capturando la entrada.

---

## 3. Algunas apps no aceptan chino: módulos GTK / Qt y bibliotecas integradas

### 1. Paquetes frontend de la distribución faltantes

La terminal (GNOME Terminal / Terminator) usa GTK3, pero las apps antiguas usan GTK2, las apps recientes de GNOME usan GTK4 y muchas utilidades usan Qt5 o Qt6. Si falta un paquete frontend, toda esa familia de aplicaciones ignorará el IME.

```bash
# Completar todos los módulos frontend habituales en Ubuntu 22.04
sudo apt update
sudo apt install -y \
  fcitx5-frontend-gtk2 \
  fcitx5-frontend-gtk3 \
  fcitx5-frontend-gtk4 \
  fcitx5-frontend-qt5

# En Ubuntu 24.04 añadir también el frontend de Qt6 (no existe en los repositorios oficiales de 22.04)
sudo apt install -y fcitx5-frontend-qt6
```

Tras instalar, verifica que las bibliotecas `.so` principales estén en su sitio:

```bash
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

### 2. Apps Qt de terceros con sus propias bibliotecas Qt (habitual en AppImage / software comercial)

Es una de las trampas más frecuentes para desarrolladores en Linux. Aunque tengas `fcitx5-frontend-qt5` instalado en el sistema, ciertas apps Qt empaquetadas por separado (clientes privativos, herramientas antiguas de visualización o programas con Qt5 integrado) siguen sin aceptar chino.

El motivo es directo: incluyen su propia copia de `libQt5Core.so` y `plugins/platforminputcontexts/` dentro del directorio de instalación, y nunca consultan `/usr/lib/x86_64-linux-gnu/qt5/plugins/`.

El diagnóstico y la corrección requieren solo dos pasos:

```bash
# 1. Localizar el directorio platforminputcontexts integrado en la app (sustituye por la ruta real)
find /opt/<app-dir> -type d -name platforminputcontexts 2>/dev/null

# 2. Tras comprobar compatibilidad de versión, enlazar el plugin Qt5 de fcitx5 del sistema para probar
ln -s /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so \
  /opt/<app-dir>/plugins/platforminputcontexts/
```

Si la versión de Qt integrada en el programa no es compatible a nivel ABI con la `libQt5Core` del sistema, al lanzarlo desde la terminal verás `Cannot mix incompatible Qt library`. En ese caso elimina el enlace simbólico, usa un plugin compilado para esa versión de Qt o recurre temporalmente a `QT_IM_MODULE=xim` (sirve como salida de emergencia, aunque el panel de candidatos no seguirá al cursor). Para alinear también la apariencia oscura y variables de Qt5, consulta [Unificación oscura de Qt5 y herramientas de desarrollo](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/).

---

## 4. Fallos en Chrome, VS Code y apps Electron bajo X11 / Wayland

### 1. Identifica primero si estás en X11 o en Wayland

```bash
echo "$XDG_SESSION_TYPE"
```

- **X11 (habitual en Ubuntu 22.04 o al retroceder a X11 por controladores gráficos)**: mientras las tres variables (`GTK_IM_MODULE=fcitx`, `QT_IM_MODULE=fcitx`, `XMODIFIERS=@im=fcitx`) estén activas en la sesión gráfica y no uses paquetes Snap aislados, los paquetes `.deb` oficiales de Chrome y VS Code funcionan de inmediato.
- **Wayland (predeterminado en Ubuntu 24.04)**: Chromium y Electron suelen ejecutarse bajo XWayland, o bien arrancan en Wayland nativo sin activar el protocolo `text-input`. El síntoma típico es que **escriben inglés, no cambian a chino o la ventana de candidatos se queda fija en la esquina superior izquierda**.

### 2. Parámetros de arranque para Electron / Chromium en Wayland

Los siguientes ajustes para Wayland se basan en la documentación oficial de Chromium/Fcitx5 y casos habituales de la comunidad (nuestro equipo principal corre GNOME X11 y el comportamiento varía según el compositor; pruébalo primero una vez desde la terminal antes de hacerlo permanente):

```bash
# Probar VS Code desde la terminal (fijar en .desktop solo tras confirmar que funciona)
code --ozone-platform=wayland --enable-wayland-ime

# Probar Google Chrome desde la terminal (requiere ozone-platform para usar Wayland nativo)
google-chrome --ozone-platform=wayland --enable-wayland-ime
```

En versiones recientes de Chromium / Electron con soporte para `text-input-v3`, puedes añadir además `--wayland-text-input-version=3`. Una vez verificado, ten en cuenta que los `.deb` oficiales de Ubuntu **no leen** `~/.config/chrome-flags.conf` ni `code-flags.conf` como en Arch Linux; copia el archivo `.desktop` del sistema al directorio de usuario y edita la línea `Exec=`:

```bash
mkdir -p ~/.local/share/applications
cp /usr/share/applications/google-chrome.desktop ~/.local/share/applications/
cp /usr/share/applications/code.desktop ~/.local/share/applications/
# Abre esos archivos .desktop de usuario y añade --ozone-platform=wayland --enable-wayland-ime a la línea Exec=
```

En Chrome también puedes abrir `chrome://flags` en la barra de direcciones y cambiar `Preferred Ozone platform` (`#ozone-platform-hint`) a `Auto` o `Wayland`.

{% note warning %}
**Diferencia entre GNOME Wayland y KDE / wlroots**: en compositores Wayland compatibles con el protocolo `zwp_input_method` como **KDE Plasma (KWin), Sway o Hyprland**, la recomendación oficial suele ser eliminar el `GTK_IM_MODULE=fcitx` global y conservar solo `XMODIFIERS=@im=fcitx` para que las apps nativas usen `text-input` de Wayland. Sin embargo, **GNOME (Mutter) en Ubuntu 24.04** no expone ese protocolo por defecto a métodos de entrada de terceros, por lo que borrar `GTK_IM_MODULE` a ciegas puede dejarte sin entrada de texto. Si el cuadro de candidatos se descoloca en GNOME Wayland, suele hacer falta la extensión **Input Method Panel (Kimpanel)** o ejecutar Electron / VS Code bajo XWayland (sin `--ozone-platform=wayland`) apoyándose en las variables de entorno.
{% endnote %}

### 3. VS Code o navegadores instalados vía Snap no aceptan chino

Muchas aplicaciones de la tienda de software de Ubuntu se instalan como Snap. Si la versión `.deb` funciona bien pero la de Snap falla, comprueba primero el origen del paquete:

```bash
snap list | grep -E 'code|chromium|firefox'
```

Sustituir tus herramientas principales (VS Code, Chrome) por los repositorios `.deb` oficiales elimina de golpe la mayoría de los fallos de IME, fuentes y variables de proxy causados por el aislamiento del sandbox Snap.

---

## 5. Preedit que absorbe atajos, estado compartido entre ventanas y conflictos de teclas

Aquí el problema no es que el chino deje de funcionar, sino la fricción diaria al programar. Casi todo se resuelve editando la configuración en `~/.config/fcitx5/`:

| Síntoma | Causa raíz | Opción de configuración |
| :--- | :--- | :--- |
| `Ctrl+C` falla ocasionalmente en la barra de direcciones de Chrome | La preedición en línea (Preedit) compite por el foco con la selección de la Omnibox | En `config` `[Behavior]` fijar `PreeditEnabledByDefault=False` |
| Escribes en chino en el navegador, vuelves a la terminal y tus comandos salen en chino | El estado de entrada se comparte entre ventanas o se activa chino por defecto en ventanas nuevas | En `config` `[Behavior]` fijar `ActiveByDefault=False` y `ShareInputState=No` |
| `Ctrl+Space` dispara el autocompletado en VS Code en vez de cambiar idioma | VS Code asigna `Ctrl+Space` por defecto a `Trigger Suggest` | Elige una opción: reasigna el atajo en VS Code o cambia Fcitx5 a `Super+Space` |
| La fuente del panel se ve borrosa o como cuadros, o salta un aviso al cambiar de ventana | El tema referencia una fuente ausente en Linux; el aviso al enfocar viene activo por defecto | En `conf/classicui.conf` fijar `Font="Inter 11"`; en `config` `[Behavior]` fijar `showInputMethodInformationWhenFocusIn=False` |

Tras editar `~/.config/fcitx5/config`, recarga la configuración en caliente desde una terminal dentro de la sesión gráfica:

```bash
fcitx5-remote -r
```

> Nota: si ejecutas `fcitx5-remote` en una sesión SSH sin entorno gráfico o en un sandbox headless, fallará con `Failed to create dbus connection` al no alcanzar el bus DBus del escritorio; lanza siempre este comando desde la terminal del escritorio activo.

---

## 6. Fallos de despliegue en `fcitx5-rime` y reinicio del demonio

Al usar `fcitx5-rime` (con esquemas como `rime-ice` o Clover Pinyin), es frecuente editar `~/.local/share/fcitx5/rime/default.custom.yaml` y no ver ningún cambio, o que tras reiniciar vuelva de golpe al esquema tradicional Luna Pinyin por defecto.

El orden de comprobación es muy directo:

```bash
# 1. Validar la sintaxis YAML del directorio Rime (requiere python3 + PyYAML)
python3 -c 'import os, glob, yaml; [yaml.safe_load(open(f)) for f in glob.glob(os.path.expanduser("~/.local/share/fcitx5/rime/*.yaml"))]; print("YAML OK")'

# 2. Revisar los registros recientes de compilación de Rime (buscar error / invalid)
ls -lt /tmp/rime.fcitx-rime.* 2>/dev/null | head -n 5

# 3. Recargar en caliente; si la bandeja se congela o falla el atajo, reiniciar el demonio
fcitx5-remote -r
# Si el fallo persiste, forzar reinicio del proceso (-d segundo plano, -r reemplaza instancia)
fcitx5 -dr
```

Dos tropiezos muy frecuentes que conviene recordar:
- **En `*.custom.yaml` usa estrictamente indentación de 2 espacios y nunca mezcles tabuladores**: si un solo archivo YAML falla al parsearse, Rime descarta el parche en silencio y parece simplemente que «la configuración no surtió efecto».
- **Tras cambiar de esquema hay que lanzar «Redesplegar (Deploy)» en Rime**: `fcitx5-remote -r` solo recarga la configuración propia de Fcitx5 (`ReloadConfig`) y no recompila los diccionarios `.bin` de Rime; haz clic derecho en el icono de la bandeja y selecciona «Redesplegar» (`Deploy`), o invoca `org.fcitx.Fcitx.Rime1.Deploy` mediante `qdbus`/`dbus-send`.

---

## 7. Verificación rápida y reversión

Después de aplicar los cambios, cierra sesión, vuelve a entrar y ejecuta esta comprobación final para verificar los 4 puntos clave:

```bash
# 1. Confirmar que fcitx5 corre, DBus responde (devuelve 1 o 2) y no hay conflicto con ibus
pgrep -a fcitx5
fcitx5-remote
pgrep -a ibus-daemon || echo "no ibus-daemon conflict"

# 2. Confirmar que las variables de sesión coinciden con el marco activo
im-config -m | head -n 2
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS)=' | sort

# 3. Comprobar que existen los módulos frontend esenciales de GTK3 y Qt5
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

Si los cambios empeoran la estabilidad, todo vive en el directorio del usuario y puedes volver al estado predeterminado en este orden:

```bash
# 1. Volver al marco de entrada predeterminado del sistema (por ejemplo, ibus en Ubuntu)
im-config -n default

# 2. Eliminar el archivo de entorno personalizado y los .desktop de usuario (si los creaste ahora)
rm -f ~/.config/environment.d/fcitx5.conf \
  ~/.local/share/applications/google-chrome.desktop \
  ~/.local/share/applications/code.desktop

# 3. Restaurar la copia de seguridad de fcitx5 (si respaldaste ~/.config/fcitx5 antes de editar)
# rm -rf ~/.config/fcitx5 && cp -a ~/.config/fcitx5.bak ~/.config/fcitx5
```

---

**Lecturas relacionadas**

- [Configuración de Estación Ubuntu · Índice](/es/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- [Sistema de fuentes, vinculación estricta en fontconfig, fcitx5 y solución de atajos](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)
- [Vim 9 + vimplus: solución de fallos en tmux, CoC y blur](/es/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)
- [Kit open-source complementario: hippo0913/ubuntu-dev-workstation-kit](https://github.com/hippo0913/ubuntu-dev-workstation-kit)
