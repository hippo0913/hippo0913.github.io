---
title: "Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04"
date: 2026-04-02 16:00:00
updated: 2026-11-30 21:35:00
tags:
  - Entorno Linux
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 1
description: "Guía de configuración del entorno de escritorio basada en Ubuntu 22.04 / GNOME 42.9 / X11, que abarca extensiones recomendadas de GNOME, temas y apariencia, ajustes habituales de gsettings y problemas reales con sus soluciones."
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

# Reiniciar GNOME Shell (solo válido en X11; en Wayland hay que cerrar sesión y volver a entrar)
killall -HUP gnome-shell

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

## 7. Problemas reales y soluciones

### 7.1 Consumo elevado de memoria en GNOME Shell

```bash
# Consultar uso de memoria
ps aux | grep gnome-shell

# Diagnóstico de conflictos de extensiones: deshabilitar todas y reactivar una por una
gnome-extensions list --enabled | while read ext; do gnome-extensions disable "$ext"; done
# Luego activar una a una hasta identificar la que consume memoria
```

### 7.2 X11 frente a Wayland

Ubuntu 22.04 usa Wayland de forma predeterminada, pero algunas extensiones (como los efectos tipo Compiz) tienen mejor compatibilidad bajo X11. Puedes cambiar de sesión desde el icono de engranaje en la esquina inferior derecha de la pantalla de inicio de sesión:

- **X11**: permite reiniciar el Shell con `killall -HUP gnome-shell` y ofrece buena compatibilidad con extensiones
- **Wayland**: más seguro y fluido, pero algunas extensiones no son compatibles y, si el Shell se bloquea, es necesario volver a iniciar sesión

Si utilizas extensiones basadas en efectos de Compiz, conviene cambiar a X11.

### 7.3 Las extensiones no surten efecto tras instalarlas

Las extensiones instaladas manualmente requieren reiniciar GNOME Shell para ser reconocidas:
- X11: `killall -HUP gnome-shell`
- Wayland: cierra sesión y vuelve a iniciar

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

*Última actualización: 2026-11-30*
---

## Navegación de la serie

- Índice: [Configuración de Estación Ubuntu · Índice](/es/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- Siguiente artículo: [Ubuntu GNOME: cristal esmerilado oscuro y unificación de transparencia en gestores de archivos duales (22.04 / 24.04)](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
