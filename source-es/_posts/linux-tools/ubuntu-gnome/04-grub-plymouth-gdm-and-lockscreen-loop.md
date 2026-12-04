---
title: "Ciclo visual completo de GRUB, Plymouth y GDM hasta la pantalla de bloqueo"
date: 2026-12-03 18:40:00
updated: 2026-12-03 22:05:00
tags:
  - Entorno Linux
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 5
description: "Cierra la última pieza del ciclo desde el arranque hasta la pantalla de bloqueo: tema GRUB Tela al atardecer y solución al fallo con JPEG progresivo, arranque oscuro minimalista Plymouth bgrt, personalización no destructiva de GDM con update-alternatives, análisis del error de trap RETURN en Bash, transición a la pantalla de bloqueo y matriz global de reversión en un paso."
cover: /img/ubuntu-gnome/04-boot-loop-cover.webp
---

En las tres entregas anteriores dejamos pulido el 99 % de la experiencia del escritorio una vez iniciada la sesión: cristal esmerilado oscuro, coherencia entre los dos gestores de archivos, fuentes mixtas y método de entrada, además de la unificación visual de la terminal, Qt5, los editores y Chrome sobre una misma base oscura y translúcida. Sin embargo, en cuanto reinicias el equipo o pulsas `Super+L` para bloquear la pantalla, la ruptura visual reaparece de golpe: un menú GRUB negro en modo texto, una animación de arranque predeterminada que desentona, la clásica pantalla de inicio de sesión morada de GDM en Ubuntu y una pantalla de bloqueo brusca sin continuidad de desenfoque.

Si estropeas una personalización en espacio de usuario, en el peor de los casos cambias de tema o restauras `~/.config`. Tocar el gestor de arranque o el gestor de pantalla es otro nivel: un error de configuración puede dejarte frente a una pantalla en negro o impedirte entrar al entorno gráfico. Por eso, en este capítulo que cierra el bloque del sistema establecemos una regla de oro innegociable: **jamás sobrescribir directamente ningún archivo gestionado por paquetes del sistema; cada cambio debe pasar por canales oficiales de extensión o rutas independientes, y todo debe quedar encapsulado con una reversión en un paso mediante `--restore` al estado de fábrica**.

<!-- more -->

---

## Arquitectura completa de arranque y reversión

Desde que pulsas el botón de encendido hasta que bloqueas y desbloqueas la sesión en el día a día, un escritorio Linux atraviesa cinco fases consecutivas: **menú de arranque GRUB → animación de arranque del kernel Plymouth → pantalla de inicio de sesión del sistema GDM → escritorio de usuario GNOME → pantalla de bloqueo de sesión**.

Para mantener el mismo ambiente oscuro de isla al crepúsculo azul-violeta a lo largo de todo el recorrido y, al mismo tiempo, reducir al mínimo el riesgo sobre el sistema, aplicamos una arquitectura de «capas progresivas en avance + puntos de reversión independientes en cualquier momento»:

{% mermaid %}
flowchart LR
    G["GRUB (Tela Sunset)"] --> P["Plymouth (arranque oscuro bgrt)"]
    P --> GDM["GDM (gresource independiente vía update-alternatives)"]
    GDM --> D["GNOME Desktop (Fluent + Blur)"]
    D --> L["Pantalla de bloqueo (unlockDialogBackground)"]
    L --> D

    RB1["Reversión: apply-boot-theme.sh --restore"] -.-> G
    RB1 -.-> P
    RB2["Reversión: apply-gdm-theme.sh --restore"] -.-> GDM
    RB3["Reversión: restore.sh y dconf reset"] -.-> D
    RB3 -.-> L
{% endmermaid %}

Como ves, las fronteras entre capas son completamente nítidas:
- **Capa de arranque (GRUB + Plymouth)**: gestionada de forma unificada por `apply-boot-theme.sh`, que guarda una copia de seguridad de fábrica antes de tocar nada, admite `--keep-plymouth` para conservar la animación original y `--restore` para revertir todo por completo;
- **Capa de inicio de sesión del sistema (GDM)**: compila un archivo `.gresource` independiente ubicado en `/usr/local/share/gnome-shell/` y lo monta mediante el mecanismo nativo `update-alternatives` de Ubuntu, sin alterar ni un solo byte de los archivos de paquetes del sistema;
- **Capa de sesión de usuario (escritorio + pantalla de bloqueo)**: vive íntegramente en `$HOME` y en el `dconf` del usuario, por lo que basta ejecutar el script `restore.sh` y la copia de `dconf` creados en la entrega inicial del bloque visual para restaurar todo en cuestión de segundos.

A continuación desglosamos cada eslabón paso a paso junto con los problemas reales encontrados en pruebas.

---

## Eslabón 1: personalización del menú GRUB y el problema de renderizado con JPEG progresivo

### 1. Selección del tema y aislamiento de directorio

Para el tema de GRUB elegimos **Tela (1080p)** del repositorio `vinceliuice/grub2-themes`, del mismo autor que `Fluent` y `Colloid`. Su lista centrada y sus iconos planos mantienen una estética muy sobria. Para evitar mezclarlo con los directorios predeterminados del sistema, lo desplegamos en una ruta propia `/boot/grub/themes/tela-sunset/` y sustituimos su fondo por la misma imagen nocturna de isla al atardecer que usamos en el escritorio: `twilight-island-sea.jpg`.

```bash
git clone --depth=1 https://github.com/vinceliuice/grub2-themes.git /tmp/grub2-themes
sudo mkdir -p /boot/grub/themes/tela-sunset
sudo cp -r /tmp/grub2-themes/common/* /boot/grub/themes/tela-sunset/
sudo cp -r /tmp/grub2-themes/config/theme-1080p.txt /boot/grub/themes/tela-sunset/theme.txt
sudo cp -r /tmp/grub2-themes/assets/assets-color/icons-1080p /boot/grub/themes/tela-sunset/icons
sudo cp -r /tmp/grub2-themes/assets/assets-select/select-1080p/* /boot/grub/themes/tela-sunset/
```

### 2. Problema clásico: ¿por qué copiar la imagen original a GRUB produce pantalla negra?

Copiar directamente `~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg` a `/boot/grub/themes/tela-sunset/background.jpg` parece lo más rápido, pero en la práctica falla de lleno por dos motivos:

1. **El archivo original pesa 11 MB**: GRUB se ejecuta en una fase previa a que el kernel tome el control de la aceleración por hardware; decodificar por software en un único hilo de CPU una fotografía de 11 MB a alta resolución no solo ralentiza la aparición del menú, sino que además puede saturar el framebuffer de vídeo;
2. **La causa raíz más crítica: JPEG progresivo (`Progressive JPEG`)**: muchos fondos fotográficos en alta definición utilizan codificación progresiva (`SOF2`, renderizado en múltiples pasadas) para mejorar la carga en la web. Sin embargo, el decodificador minimalista integrado en GRUB (módulo `jpeg`) solo soporta de forma fiable el formato estándar **Baseline JPEG (`SOF0`)**. Al encontrarse con un JPEG progresivo, suele fallar al decodificar, dejando el texto del menú flotando sobre un fondo negro puro o perdiendo por completo la imagen del tema.

Puedes comprobarlo al instante con el comando `file`:

```bash
file ~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg
# Si la salida contiene "progressive", pasarlo directamente a GRUB probablemente producirá pantalla negra
```

### 3. Preprocesamiento con Python Pillow: recorte, oscurecimiento y salida Baseline forzada

El método más fiable consiste en preprocesar el fondo con Pillow (`PIL`) en Python aplicando tres pasos estandarizados:
- **Recorte proporcional centrado a `1920x1080`**: coincide exactamente con `GRUB_GFXMODE=1920x1080` y evita que GRUB tenga que reescalar con baja calidad durante el arranque;
- **Ligero oscurecimiento al `0.78` de brillo**: mediante `ImageEnhance.Brightness(...).enhance(0.78)` atenuamos las altas luces para conservar los matices cálidos y fríos del atardecer sin sacrificar la legibilidad del texto blanco del menú;
- **Forzar `progressive=False` para generar Baseline JPEG**: en las pruebas reales, la imagen pasa de **11 MB** a unos **246 KB** y aparece al instante en arranque en frío.

```python
#!/usr/bin/env python3
"""Preprocesar un fondo de pantalla HD a JPEG Baseline 1080p seguro para GRUB."""
import sys
from pathlib import Path
from PIL import Image, ImageEnhance, ImageOps

def prepare_grub_background(src: str, dst: str, size=(1920, 1080), brightness=0.78):
    with Image.open(src) as img:
        img = img.convert("RGB")
        resample = getattr(Image, "Resampling", Image).LANCZOS
        fitted = ImageOps.fit(img, size, method=resample, centering=(0.5, 0.5))
        darkened = ImageEnhance.Brightness(fitted).enhance(brightness)
        Path(dst).parent.mkdir(parents=True, exist_ok=True)
        darkened.save(
            dst,
            format="JPEG",
            quality=88,
            optimize=True,
            progressive=False,      # Clave: usar JPEG Baseline obligatorio para evitar pantalla negra al decodificar en GRUB
            subsampling="4:2:0",
        )

if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Uso: prepare_grub_bg.py <fondo_origen> <ruta_salida>")
    prepare_grub_background(sys.argv[1], sys.argv[2])
```

Tras la conversión, verifica el formato de codificación y el tamaño final:

```bash
file /boot/grub/themes/tela-sunset/background.jpg
ls -lh /boot/grub/themes/tela-sunset/background.jpg
```

Solo cuando veas `baseline` en la salida y un tamaño cercano a **246 KB** sabrás que la imagen es totalmente segura para GRUB.

### 4. Configuración verificada de `/etc/default/grub`

A continuación confirma estos 4 parámetros clave en `/etc/default/grub` (así evitas que Ubuntu oculte el menú en instalaciones con un único sistema y fijas el framebuffer gráfico a 1080p):

```ini
GRUB_TIMEOUT_STYLE=menu
GRUB_TIMEOUT=3
GRUB_GFXMODE=1920x1080
GRUB_THEME="/boot/grub/themes/tela-sunset/theme.txt"
```

Tras guardar los cambios, es imprescindible ejecutar `sudo update-grub` para regenerar `/boot/grub/grub.cfg` y que surtan efecto.

![Resultado del tema GRUB Tela 1080p con isla al atardecer (reconstruido a partir de los recursos y el diseño reales de /boot/grub/themes/tela-sunset/)](/img/ubuntu-gnome/04-grub-tela-sunset.webp)

---

## Eslabón 2: animación oscura minimalista en Plymouth y `apply-boot-theme.sh`

Cuando termina la cuenta atrás de GRUB y comienza la inicialización del kernel, **Plymouth** (el servicio gráfico de arranque en framebuffer de Linux) toma el control de la pantalla.

En lugar de complicarse con temas de terceros recargados que a menudo dan tirones, la opción más limpia, sobria y con cero fricción en las pruebas reales es el tema nativo **`bgrt`** incluido en el sistema: lee directamente el logotipo del fabricante desde la tabla UEFI ACPI BGRT (Boot Graphics Resource Table) de la placa base y muestra debajo únicamente un indicador giratorio oscuro sobre fondo negro puro, enlazando con total naturalidad entre el GRUB oscuro y la pantalla GDM oscura.

Para activarlo manualmente bastan dos comandos:

```bash
sudo update-alternatives --set default.plymouth /usr/share/plymouth/themes/bgrt/bgrt.plymouth
sudo update-initramfs -u
```

Para llevar a nivel de ingeniería el procesamiento del fondo de GRUB, la edición idempotente de `/etc/default/grub`, el cambio de Plymouth y la copia de seguridad con reversión, encapsulamos todo en `apply-boot-theme.sh`:
- **Instantánea automática en la primera ejecución**: guarda el `/etc/default/grub` original y la ruta del destino `default.plymouth` en `/var/backups/ubuntu-gnome-boot-theme/`; las ejecuciones posteriores no sobrescriben la copia inicial de fábrica;
- **Opción `--keep-plymouth`**: si prefieres conservar tu animación de arranque actual o trabajas en un entorno sin logotipo UEFI BGRT, pasa este indicador para configurar solo GRUB sin regenerar el initramfs;
- **Reversión en un paso `--restore`**: restaura `/etc/default/grub`, elimina el directorio del tema personalizado, recupera la alternativa original de Plymouth y vuelve a ejecutar `update-grub` y `update-initramfs -u`.

<details>
<summary>Desplegar para ver el script completo apply-boot-theme.sh (con --keep-plymouth y --restore)</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/var/backups/ubuntu-gnome-boot-theme"
GRUB_DEFAULT="/etc/default/grub"
THEME_DIR="/boot/grub/themes/tela-sunset"
BGRT_PLYMOUTH="/usr/share/plymouth/themes/bgrt/bgrt.plymouth"

KEEP_PLYMOUTH=false
RESTORE_MODE=false
WALLPAPER=""
THEME_SRC=""

usage() {
  cat <<'EOF'
Uso:
  sudo ./apply-boot-theme.sh --wallpaper <ruta_fondo> --theme-src <directorio_tema_tela> [--keep-plymouth]
  sudo ./apply-boot-theme.sh --restore

Parámetros:
  --wallpaper <path>   Ruta del fondo de atardecer de origen (se oscurece y convierte automáticamente a JPEG baseline 1080p)
  --theme-src <dir>    Directorio del tema Tela 1080p ya preparado (incluye theme.txt, icons/, etc.)
  --keep-plymouth      Configurar solo GRUB sin modificar la animación de arranque actual de Plymouth
  --restore            Revertir GRUB y Plymouth en un paso al estado previo a los cambios
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "Error: ejecuta este script con sudo." >&2
    exit 1
  fi
}

upsert_grub_kv() {
  local key="$1"
  local value="$2"
  if grep -qE "^#?${key}=" "${GRUB_DEFAULT}"; then
    sed -i -E "s|^#?${key}=.*|${key}=${value}|" "${GRUB_DEFAULT}"
  else
    printf '\n%s=%s\n' "${key}" "${value}" >> "${GRUB_DEFAULT}"
  fi
}

backup_state_once() {
  mkdir -p "${BACKUP_DIR}"
  if [[ ! -f "${BACKUP_DIR}/grub.orig" ]]; then
    cp -a "${GRUB_DEFAULT}" "${BACKUP_DIR}/grub.orig"
  fi
  if [[ ! -f "${BACKUP_DIR}/plymouth.orig" ]]; then
    if [[ -e /etc/alternatives/default.plymouth ]]; then
      readlink -f /etc/alternatives/default.plymouth > "${BACKUP_DIR}/plymouth.orig"
    else
      : > "${BACKUP_DIR}/plymouth.orig"
    fi
  fi
}

prepare_baseline_jpeg() {
  local src="$1"
  local dst="$2"
  python3 - "$src" "$dst" <<'PY'
import sys
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as img:
    img = img.convert("RGB")
    resample = getattr(Image, "Resampling", Image).LANCZOS
    fitted = ImageOps.fit(img, (1920, 1080), method=resample, centering=(0.5, 0.5))
    darkened = ImageEnhance.Brightness(fitted).enhance(0.78)
    darkened.save(
        dst,
        format="JPEG",
        quality=88,
        optimize=True,
        progressive=False,
        subsampling="4:2:0",
    )
PY
}

do_restore() {
  if [[ ! -f "${BACKUP_DIR}/grub.orig" ]]; then
    echo "No se encontró el archivo de respaldo ${BACKUP_DIR}/grub.orig; se omite la restauración de GRUB." >&2
  else
    cp -a "${BACKUP_DIR}/grub.orig" "${GRUB_DEFAULT}"
    rm -rf "${THEME_DIR}"
    update-grub
    echo "[OK] GRUB restaurado al estado de respaldo."
  fi

  if [[ -f "${BACKUP_DIR}/plymouth.orig" ]]; then
    local orig_plymouth
    orig_plymouth="$(cat "${BACKUP_DIR}/plymouth.orig")"
    if [[ -n "${orig_plymouth}" && -f "${orig_plymouth}" ]]; then
      update-alternatives --set default.plymouth "${orig_plymouth}"
    else
      update-alternatives --auto default.plymouth || true
    fi
    update-initramfs -u
    echo "[OK] Plymouth e initramfs restaurados."
  fi
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "Error: especifica un archivo de fondo de pantalla válido mediante --wallpaper." >&2
    exit 1
  fi
  if [[ -z "${THEME_SRC}" || ! -f "${THEME_SRC}/theme.txt" ]]; then
    echo "Error: especifica un directorio del tema Tela que contenga theme.txt mediante --theme-src." >&2
    exit 1
  fi

  backup_state_once

  rm -rf "${THEME_DIR}"
  mkdir -p "${THEME_DIR}"
  cp -r "${THEME_SRC}/." "${THEME_DIR}/"

  prepare_baseline_jpeg "${WALLPAPER}" "${THEME_DIR}/background.jpg"
  chmod 0644 "${THEME_DIR}/background.jpg"

  upsert_grub_kv "GRUB_TIMEOUT_STYLE" "menu"
  upsert_grub_kv "GRUB_TIMEOUT" "3"
  upsert_grub_kv "GRUB_GFXMODE" "1920x1080"
  upsert_grub_kv "GRUB_THEME" "\"${THEME_DIR}/theme.txt\""

  update-grub
  echo "[OK] Tema GRUB Tela Sunset activado:"
  file "${THEME_DIR}/background.jpg"

  if [[ "${KEEP_PLYMOUTH}" == "false" ]]; then
    if [[ -f "${BGRT_PLYMOUTH}" ]]; then
      update-alternatives --set default.plymouth "${BGRT_PLYMOUTH}"
      update-initramfs -u
      echo "[OK] Plymouth cambiado al tema oscuro minimalista bgrt y actualizado initramfs."
    else
      echo "Aviso: no se detectó ${BGRT_PLYMOUTH}; se conserva el tema actual de Plymouth."
    fi
  else
    echo "[SKIP] Se especificó --keep-plymouth; se conserva la animación de arranque original."
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --wallpaper)
      WALLPAPER="${2:-}"
      shift 2
      ;;
    --theme-src)
      THEME_SRC="${2:-}"
      shift 2
      ;;
    --keep-plymouth)
      KEEP_PLYMOUTH=true
      shift
      ;;
    --restore)
      RESTORE_MODE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Parámetro desconocido: $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_root
if [[ "${RESTORE_MODE}" == "true" ]]; then
  do_restore
else
  do_apply
fi
```

</details>

---

## Eslabón 3: transformación no destructiva de GDM (`update-alternatives` + aislamiento de permisos)

### 1. Regla fundamental: ¿por qué nunca sobrescribir el `.gresource` de un paquete del sistema?

Muchos tutoriales antiguos sobre cómo personalizar la pantalla de inicio de sesión de Ubuntu empiezan con algo como esto:

```bash
# ❌ Contraejemplo: ¡nunca hagas esto!
sudo cp custom.gresource /usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource
```

Esa sobrescritura directa conlleva dos riesgos graves:
1. **Desaparece al actualizar**: `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` pertenece al paquete del sistema `yaru-theme-gnome-shell`; el siguiente `apt upgrade` rutinario volverá a pisarlo silenciosamente con el fondo morado de fábrica;
2. **Un error deja pantalla negra**: si el CSS compilado tiene un fallo de sintaxis o falta algún recurso en el manifiesto, GDM no arrancará y tendrás que saltar a una consola TTY para reinstalar el paquete `.deb`.

En realidad, Ubuntu incluye desde hace tiempo el canal estándar **`update-alternatives`** para GDM (enlace destino `/usr/share/gnome-shell/gdm-theme.gresource`). Podemos compilar nuestro tema personalizado en un archivo totalmente independiente `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource` y darle una prioridad superior a la opción predeterminada del sistema. Si alguna vez quieres revertirlo, un simple `update-alternatives --remove` devuelve al instante el tema Yaru original, sin residuos y a prueba de actualizaciones.

### 2. Método no destructivo en tres pasos

#### Paso 1: extraer los recursos originales de Yaru, inyectar estilos y compilar por separado

Los estilos de GDM están empaquetados en un archivo binario GResource (archivo de recursos binarios de GLib). Usamos la herramienta `gresource` incluida en el sistema para extraer por completo `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` en un directorio temporal, añadimos la imagen preprocesada de la isla al atardecer `gdm-sunset-bg.jpg` y anexamos al final de la hoja de estilos las reglas oscuras esmeriladas para `#lockDialogGroup` y `.login-dialog`:

```css
/* Añadir al final de la hoja de estilos del tema GDM desempaquetado */
#lockDialogGroup {
  background: #141720 url(resource:///org/gnome/shell/theme/gdm-sunset-bg.jpg);
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center;
}

.login-dialog {
  background-color: rgba(20, 23, 32, 0.42);
}

.login-dialog .login-dialog-user-list-view,
.login-dialog .login-dialog-prompt-layout {
  background-color: rgba(24, 28, 38, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 20px 24px;
}

.login-dialog StEntry {
  background-color: rgba(16, 19, 27, 0.85);
  border: 1px solid rgba(153, 193, 241, 0.35);
  border-radius: 10px;
}
```

A continuación generamos automáticamente el manifiesto `.gresource.xml` con todos los archivos originales más `gdm-sunset-bg.jpg`, y lo compilamos con `glib-compile-resources` (paquete `libglib2.0-dev-bin`) hacia el destino independiente `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`.

#### Paso 2: registrar mediante `update-alternatives` y verificar

Registramos el binario compilado como candidato de alta prioridad para `gdm-theme.gresource` (prioridad **`50`**, por encima de **`15`** para Yaru y **`10`** para el tema predeterminado de GNOME Shell):

```bash
sudo update-alternatives --install \
  /usr/share/gnome-shell/gdm-theme.gresource \
  gdm-theme.gresource \
  /usr/local/share/gnome-shell/gdm-sunset-theme.gresource 50
```

Comprueba de inmediato la cadena de enlaces con `--display`:

```bash
update-alternatives --display gdm-theme.gresource
```

La salida verificada debe mostrar el modo automático apuntando a `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource` mientras las alternativas originales `15` y `10` permanecen intactas:

```text
gdm-theme.gresource - modo automático
  La mejor versión del enlace es /usr/local/share/gnome-shell/gdm-sunset-theme.gresource.
 El enlace apunta actualmente a /usr/local/share/gnome-shell/gdm-sunset-theme.gresource
  El enlace gdm-theme.gresource apunta a /usr/share/gnome-shell/gdm-theme.gresource
/usr/local/share/gnome-shell/gdm-sunset-theme.gresource - prioridad 50
/usr/share/gnome-shell/gnome-shell-theme.gresource - prioridad 10
/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource - prioridad 15
```

#### Paso 3: resolver el aislamiento de permisos + base de datos `dconf` dedicada de GDM

Tras compilar el `.gresource`, mucha gente nota que en la pantalla de inicio de sesión el cursor vuelve a ser la flecha negra predeterminada y la fuente no es `Inter`. La causa es el **aislamiento de permisos de Linux**: GDM se ejecuta bajo un usuario de sistema restringido llamado `gdm`, mientras que Ubuntu fija por defecto los permisos de `/home/<user>` en `750`, de modo que el proceso `gdm` no puede leer los recursos dentro de `~/.local/share/icons` ni `~/.local/share/fonts`.

La solución es muy limpia: copiar únicamente las fuentes y el cursor necesarios para GDM a directorios públicos de solo lectura del sistema:
1. **Tema de cursor**: copiar `Bibata-Modern-Ice` a `/usr/share/icons/Bibata-Modern-Ice`;
2. **Fuentes latino/CJK**: copiar `Inter` (los 2 archivos de fuente variable: `Inter[opsz,wght].ttf` y `Inter-Italic[opsz,wght].ttf`) y `HarmonyOS Sans SC` (4 pesos: `Light` / `Regular` / `Medium` / `Bold`) a `/usr/local/share/fonts/gdm-ui/`, normalizar permisos a `0644`/`0755` y reconstruir la caché del sistema con `sudo fc-cache -fv`;
3. **Escribir el archivo de anulación `dconf` específico para GDM** en `/etc/dconf/db/gdm.d/01-custom-theme` (las 6 líneas exactas verificadas en equipo real):

```ini
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
```

Una vez confirmado que `/etc/dconf/profile/gdm` contiene `system-db:gdm`, ejecuta `sudo dconf update` para compilar el fragmento de texto en la base binaria `/etc/dconf/db/gdm`.

### 3. Análisis post-mortem de un problema de scripting: Bash `set -u` frente a `local` + `trap RETURN`

Al automatizar todo el flujo anterior en un script de Shell, apareció un fallo muy sutil de Bash que merece una explicación aparte.

**Síntoma observado**: siguiendo buenas prácticas de ingeniería, el script activa el modo estricto `set -euo pipefail`. Dentro de la función encargada de compilar `.gresource`, añadí una limpieza automática del directorio temporal que a primera vista parecía muy elegante:

```bash
# ❌ Enfoque problemático: al salir de la función suele disparar "workdir: unbound variable"
build_gresource() {
  local workdir
  workdir="$(mktemp -d)"
  trap 'rm -rf "$workdir"' RETURN
  # ... desempaquetar, inyectar estilos, compilar ...
}

build_gresource && install_alternative && update_gdm_dconf
```

Al ejecutarlo, `build_gresource` compilaba el `.gresource` sin problemas, pero acto seguido el script abortaba de repente al regresar de una función posterior:

```text
./apply-gdm-theme.sh: line 42: workdir: unbound variable
```

(En entornos con locale en inglés el error es `workdir: unbound variable`), cortando en seco toda la cadena `&& install_alternative && update_gdm_dconf`.

**Causa raíz**:
1. En Bash, `trap` no forma un cierre léxico (*closure*), sino que **se evalúa en alcance dinámico en el instante en que se dispara**;
2. `trap '...' RETURN` ocupa un único espacio global por proceso Shell y **no se limpia automáticamente tras el primer retorno de la función**: cuando más adelante retorna cualquier otra función o un bloque `source`, el trap `RETURN` registrado vuelve a dispararse;
3. En ese momento, la variable `local workdir` ya salió de ámbito y fue destruida; con `set -u` (`nounset`) activo, expandir `"$workdir"` provoca un error de variable no definida y detiene el script.

**Solución definitiva**:
- **Opción recomendada (clara y sin efectos secundarios)**: no vincules un `trap RETURN` a una variable `local`; opta por **limpieza explícita dentro de la función** o declara una variable global de script `WORK_DIR=""` acompañada de un `trap cleanup EXIT` a nivel de proceso como red de seguridad;
- **Alternativa (si realmente necesitas `trap RETURN` localmente)**: usa expansión defensiva `${workdir:-}` y añade `trap - RETURN` dentro del propio handler para desregistrarse en la primera ejecución.

```bash
# ✅ Enfoque recomendado: variable global de script + trap EXIT para evitar el problema de ámbito del trap RETURN
WORK_DIR=""
cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

build_gresource() {
  WORK_DIR="$(mktemp -d)"
  # ... desempaquetar, inyectar estilos, compilar ...
  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}
```

### 4. Script completo de despliegue no destructivo de GDM y reversión `--restore`

A continuación tienes el script completo `apply-gdm-theme.sh`, ya saneado, reutilizable y conforme a las reglas anteriores:

<details>
<summary>Desplegar para ver el script completo de despliegue no destructivo de GDM y reversión --restore</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

YARU_GRESOURCE="/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource"
CUSTOM_GRESOURCE="/usr/local/share/gnome-shell/gdm-sunset-theme.gresource"
ALT_LINK="/usr/share/gnome-shell/gdm-theme.gresource"
ALT_NAME="gdm-theme.gresource"
ALT_PRIORITY="50"

GDM_DCONF_PROFILE="/etc/dconf/profile/gdm"
GDM_DCONF_FILE="/etc/dconf/db/gdm.d/01-custom-theme"
GDM_FONT_DIR="/usr/local/share/fonts/gdm-ui"
SYS_ICON_DIR="/usr/share/icons/Bibata-Modern-Ice"

WALLPAPER=""
USER_HOME=""
RESTORE_MODE=false
WORK_DIR=""

cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

usage() {
  cat <<'EOF'
Uso:
  sudo ./apply-gdm-theme.sh --wallpaper <ruta_fondo> [--user-home <directorio_home_usuario>]
  sudo ./apply-gdm-theme.sh --restore

Notas:
  - No modifica ningún archivo .gresource incluido en los paquetes del sistema;
  - El artefacto se guarda en /usr/local/share/gnome-shell/gdm-sunset-theme.gresource y se monta mediante update-alternatives;
  - Copia automáticamente el cursor Bibata-Modern-Ice y las fuentes Inter / HarmonyOS Sans SC a directorios de solo lectura del sistema para resolver el aislamiento de permisos de gdm.
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "Error: ejecuta este script con sudo." >&2
    exit 1
  fi
}

check_deps() {
  local cmd
  for cmd in gresource glib-compile-resources update-alternatives dconf fc-cache python3; do
    if ! command -v "${cmd}" >/dev/null 2>&1; then
      echo "Falta el comando dependiente: ${cmd} (instala primero libglib2.0-dev-bin, dconf-cli, fontconfig y python3-pil)" >&2
      exit 1
    fi
  done
}

resolve_user_home() {
  if [[ -n "${USER_HOME}" ]]; then
    return
  fi
  if [[ -n "${SUDO_USER:-}" ]]; then
    USER_HOME="$(getent passwd "${SUDO_USER}" | cut -d: -f6)"
  else
    USER_HOME="${HOME}"
  fi
}

prepare_gdm_wallpaper() {
  local src="$1"
  local dst="$2"
  python3 - "$src" "$dst" <<'PY'
import sys
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as img:
    img = img.convert("RGB")
    resample = getattr(Image, "Resampling", Image).LANCZOS
    fitted = ImageOps.fit(img, (1920, 1080), method=resample, centering=(0.5, 0.5))
    darkened = ImageEnhance.Brightness(fitted).enhance(0.78)
    darkened.save(dst, format="JPEG", quality=90, optimize=True, progressive=False)
PY
}

build_gresource() {
  if [[ ! -f "${YARU_GRESOURCE}" ]]; then
    echo "Error: no se encontró el archivo de recursos base de Yaru ${YARU_GRESOURCE}" >&2
    exit 1
  fi

  WORK_DIR="$(mktemp -d)"
  local theme_root="${WORK_DIR}/theme"
  mkdir -p "${theme_root}"

  while IFS= read -r res_path; do
    local rel_path="${res_path#/org/gnome/shell/theme/}"
    mkdir -p "${theme_root}/$(dirname "${rel_path}")"
    gresource extract "${YARU_GRESOURCE}" "${res_path}" > "${theme_root}/${rel_path}"
  done < <(gresource list "${YARU_GRESOURCE}")

  prepare_gdm_wallpaper "${WALLPAPER}" "${theme_root}/gdm-sunset-bg.jpg"

  local css_patch
  css_patch="$(cat <<'CSS'

/* === Sunset Dark Frosted Glass GDM Patch === */
#lockDialogGroup {
  background: #141720 url(resource:///org/gnome/shell/theme/gdm-sunset-bg.jpg);
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center;
}

.login-dialog {
  background-color: rgba(20, 23, 32, 0.42);
}

.login-dialog .login-dialog-user-list-view,
.login-dialog .login-dialog-prompt-layout {
  background-color: rgba(24, 28, 38, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 20px 24px;
}

.login-dialog StEntry {
  background-color: rgba(16, 19, 27, 0.85);
  border: 1px solid rgba(153, 193, 241, 0.35);
  border-radius: 10px;
}
CSS
)"

  local target_css
  for target_css in gdm.css gdm3.css gnome-shell.css gnome-shell-dark.css; do
    if [[ -f "${theme_root}/${target_css}" ]]; then
      printf '%s\n' "${css_patch}" >> "${theme_root}/${target_css}"
    fi
  done

  local xml_file="${theme_root}/gdm-sunset-theme.gresource.xml"
  {
    echo '<?xml version="1.0" encoding="UTF-8"?>'
    echo '<gresources>'
    echo '  <gresource prefix="/org/gnome/shell/theme">'
    (cd "${theme_root}" && find . -type f ! -name "gdm-sunset-theme.gresource.xml" | sed 's|^\./||' | sort) | while IFS= read -r f; do
      printf '    <file>%s</file>\n' "${f}"
    done
    echo '  </gresource>'
    echo '</gresources>'
  } > "${xml_file}"

  mkdir -p "$(dirname "${CUSTOM_GRESOURCE}")"
  glib-compile-resources \
    --sourcedir="${theme_root}" \
    --target="${CUSTOM_GRESOURCE}" \
    "${xml_file}"
  chmod 0644 "${CUSTOM_GRESOURCE}"

  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}

sync_gdm_assets() {
  resolve_user_home

  # 1. Sincronizar el tema de cursor al directorio del sistema para salvar la restricción de acceso de gdm a /home/<user>
  local src_cursor=""
  if [[ -d "${USER_HOME}/.local/share/icons/Bibata-Modern-Ice" ]]; then
    src_cursor="${USER_HOME}/.local/share/icons/Bibata-Modern-Ice"
  elif [[ -d "${USER_HOME}/.icons/Bibata-Modern-Ice" ]]; then
    src_cursor="${USER_HOME}/.icons/Bibata-Modern-Ice"
  fi
  if [[ -n "${src_cursor}" ]]; then
    rm -rf "${SYS_ICON_DIR}"
    cp -r "${src_cursor}" "${SYS_ICON_DIR}"
    chmod -R a+rX "${SYS_ICON_DIR}"
  fi

  # 2. Sincronizar Inter (2 fuentes variables) y HarmonyOS Sans SC (4 pesos) al directorio de fuentes del sistema
  local src_fonts="${USER_HOME}/.local/share/fonts"
  if [[ -d "${src_fonts}" ]]; then
    mkdir -p "${GDM_FONT_DIR}"
    find "${src_fonts}" -type f \( \
      -name 'Inter[[]opsz,wght[]].ttf' -o \
      -name 'Inter-Italic[[]opsz,wght[]].ttf' -o \
      -name 'HarmonyOS_Sans_SC_Light.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Regular.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Medium.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Bold.ttf' \
    \) -exec cp -f {} "${GDM_FONT_DIR}/" \;
    chmod -R a+rX "${GDM_FONT_DIR}"
    fc-cache -fv >/dev/null
  fi
}

apply_gdm_dconf() {
  mkdir -p "$(dirname "${GDM_DCONF_PROFILE}")" "$(dirname "${GDM_DCONF_FILE}")"
  if [[ ! -f "${GDM_DCONF_PROFILE}" ]]; then
    cat > "${GDM_DCONF_PROFILE}" <<'EOF'
user-db:user
system-db:gdm
file-db:/usr/share/gdm/greeter-dconf-defaults
EOF
  fi

  cat > "${GDM_DCONF_FILE}" <<'EOF'
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
EOF
  chmod 0644 "${GDM_DCONF_FILE}"
  dconf update
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "Error: especifica un archivo de fondo de pantalla válido mediante --wallpaper." >&2
    exit 1
  fi

  check_deps
  build_gresource
  update-alternatives --install "${ALT_LINK}" "${ALT_NAME}" "${CUSTOM_GRESOURCE}" "${ALT_PRIORITY}"
  update-alternatives --auto "${ALT_NAME}"
  sync_gdm_assets
  apply_gdm_dconf

  echo "[OK] Tema GDM esmerilado de atardecer sin pérdida desplegado correctamente:"
  update-alternatives --display "${ALT_NAME}"
}

do_restore() {
  if [[ -e "${CUSTOM_GRESOURCE}" ]]; then
    update-alternatives --remove "${ALT_NAME}" "${CUSTOM_GRESOURCE}" || true
    rm -f "${CUSTOM_GRESOURCE}"
  fi
  update-alternatives --auto "${ALT_NAME}" || true

  rm -f "${GDM_DCONF_FILE}"
  dconf update

  if [[ -d "${GDM_FONT_DIR}" ]]; then
    rm -rf "${GDM_FONT_DIR}"
    fc-cache -fv >/dev/null
  fi

  echo "[OK] GDM revertido sin pérdida al tema Yaru predeterminado del sistema:"
  update-alternatives --display "${ALT_NAME}" || true
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --wallpaper)
      WALLPAPER="${2:-}"
      shift 2
      ;;
    --user-home)
      USER_HOME="${2:-}"
      shift 2
      ;;
    --restore)
      RESTORE_MODE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Parámetro desconocido: $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_root
if [[ "${RESTORE_MODE}" == "true" ]]; then
  do_restore
else
  do_apply
fi
```

</details>

![Resultado de la pantalla de inicio de sesión GDM oscura esmerilada al atardecer (reconstruido con el fondo y CSS reales de gdm-sunset-theme.gresource)](/img/ubuntu-gnome/04-gdm-login-frosted.webp)

---

## Eslabón 4: integración fluida de la pantalla de bloqueo en espacio de usuario

Después de ajustar GDM, queda un detalle que suele pasarse por alto al bloquear el equipo con `Super+L`: la **pantalla de inicio de sesión GDM** solo la lanza el usuario de sistema `gdm` al encender o cerrar sesión, mientras que la **pantalla de bloqueo cotidiana** se ejecuta dentro del proceso GNOME Shell de tu propia sesión de usuario.

Para que la pantalla de bloqueo conserve exactamente el mismo ambiente crepuscular azul-violeta esmerilado que el escritorio y GDM, cerramos el último eslabón con dos ajustes coordinados:

1. **Vincular la extensión de fondo de bloqueo `unlockDialogBackground`** (ruta `dconf`: `/org/gnome/shell/extensions/unlock-dialog-background/`), apuntando tanto el URI claro como el oscuro a la misma imagen nocturna de la isla al atardecer (sustituye `/home/<user>` por la ruta absoluta real de tu `$HOME`):

```bash
dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"

dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri-dark \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"
```

2. **Confirmar que el desenfoque de pantalla de bloqueo de `Blur my Shell` sigue activado**:

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/lockscreen/blur true
```

Verifica al instante ambas ramas de `dconf`:

```bash
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/
```

Prueba pulsando `Super+L`: el escritorio se funde con suavidad en la pantalla de bloqueo con cristal esmerilado sobre la misma isla al atardecer, y al introducir tu contraseña regresa al instante al escritorio nítido. Con esto queda cerrado el ciclo visual completo desde el botón de encendido hasta el bloqueo diario.

![Resultado de la pantalla de bloqueo con cristal esmerilado en espacio de usuario (reconstruido con twilight-island-sea.jpg y desenfoque gaussiano de Blur my Shell)](/img/ubuntu-gnome/04-lockscreen-blur.webp)

---

## Cierre de la serie: matriz rápida de reversión global y lista de verificación para ambos equipos

Al finalizar este bloque completo hemos tocado escritorio, fuentes, método de entrada, terminal, Qt5, navegador, arranque y pantalla de inicio de sesión. Para que puedas «revertir cualquier capa por separado cuando quieras o replicarlo en un equipo nuevo en 10 minutos», aquí tienes dos tablas de referencia definitiva.

### 1. Matriz rápida de reversión por capas en un paso

| Capa | Componentes y rutas modificadas | Método de reversión en un paso | Cómo surte efecto |
| :--- | :--- | :--- | :--- |
| **1. Escritorio / GTK / dconf** | `Fluent-round-Dark`, `Colloid-Dark`, `Blur my Shell`, `~/.config/gtk-3.0/gtk.css`, `~/.config/gtk-4.0/gtk.css` | Ejecutar `~/.local/share/desktop-theme-backup-<timestamp>/restore.sh` creado al inicio | `nautilus -q` + cerrar sesión y volver a entrar |
| **2. Fuentes / fontconfig / IME / atajos** | `~/.config/fontconfig/fonts.conf`, `~/.config/fcitx5/`, atajo `show-desktop` | Mover `fonts.conf` fuera y ejecutar `fc-cache -fv`; restaurar respaldo de `~/.config/fcitx5/` y ejecutar `fcitx5-remote -r`; `gsettings reset org.gnome.desktop.wm.keybindings show-desktop` | Efecto inmediato (las aplicaciones recuperan las fuentes por defecto al reiniciarse) |
| **3. CLI de terminal / Qt5 / editores** | `eza` / `bat` / `btop` / `fastfetch`, `QT_QPA_PLATFORMTHEME=qt5ct`, `~/.config/qt5ct/`, `settings.json` de VS Code y Cursor | Comentar los alias CLI y `QT_QPA_PLATFORMTHEME` en `.zshrc`, mover `~/.config/qt5ct/` y restaurar el respaldo de `settings.json` | Abrir nueva terminal / reiniciar las aplicaciones afectadas |
| **4. Integración oscura de Chrome** | `~/.config/google-chrome/Default/Preferences` | Cerrar todos los procesos de Chrome y ejecutar `./apply-chrome-theme.sh --restore` | Volver a abrir Chrome |
| **5. Pantalla de inicio GDM** | `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`, `/etc/dconf/db/gdm.d/01-custom-theme`, `/usr/local/share/fonts/gdm-ui/` | Ejecutar `sudo ./apply-gdm-theme.sh --restore` (elimina el registro en alternatives y el override de dconf, y reconstruye cachés) | Al cerrar sesión o reiniciar GDM |
| **6. GRUB / Plymouth** | `/etc/default/grub`, `/boot/grub/themes/tela-sunset/`, `default.plymouth` | Ejecutar `sudo ./apply-boot-theme.sh --restore` (restaura `/etc/default/grub`, Plymouth y vuelve a ejecutar `update-grub` y `update-initramfs -u`) | En el siguiente reinicio |

### 2. Lista de verificación de solo lectura para ambos equipos (Ubuntu 22.04 LTS / 24.04 LTS)

Tanto si replicaste la configuración en **Ubuntu 22.04.5 LTS (GNOME 42.9 + Blur my Shell v47 + Nautilus GTK3)** como en **Ubuntu 24.04.5 LTS (GNOME 46.0 + Blur my Shell v78 + Nautilus GTK4)**, ejecuta esta batería de comprobaciones de solo lectura para auditar de un vistazo todo el estado del sistema:

```bash
# 1. Línea base de gsettings para apariencia del escritorio, cursor y fuentes
gsettings get org.gnome.desktop.interface gtk-theme
gsettings get org.gnome.desktop.interface icon-theme
gsettings get org.gnome.desktop.interface cursor-theme
gsettings get org.gnome.desktop.interface font-name
gsettings get org.gnome.desktop.interface monospace-font-name
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# 2. Verificación de enlace fuerte en fontconfig y preservación de Emoji a color (confirmar Inter + HarmonyOS Sans SC y Sarasa en primer lugar, y Noto Color Emoji con embeddedbitmap=True)
fc-match -s sans-serif | head -n 6
fc-match -s monospace | head -n 6
fc-match -s "Inter:lang=zh-cn" | head -n 5
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'

# 3. Panel de verificación unificada de GTK / Qt5
fastfetch

# 4. Estado de extensiones de pantalla de bloqueo y desenfoque de bloqueo
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/

# 5. Verificación del montaje sin pérdida de GDM y dconf independiente
update-alternatives --display gdm-theme.gresource
cat /etc/dconf/db/gdm.d/01-custom-theme

# 6. Verificación del tema GRUB, codificación JPEG Baseline y Plymouth
grep -E '^GRUB_(TIMEOUT_STYLE|TIMEOUT|GFXMODE|THEME)=' /etc/default/grub
file /boot/grub/themes/tela-sunset/background.jpg
update-alternatives --display default.plymouth | head -n 5
```

> 💡 **Recordatorio para replicación entre versiones**: al sincronizar equipos con 22.04 y 24.04, puedes reutilizar exactamente igual las fuentes, iconos, `fontconfig`, método de entrada, CLI de terminal, `qt5ct`, Chrome, GRUB/Plymouth y GDM; solo dos puntos requieren ajustarse según la versión:
> - **Ruta del fondo opaco de Nautilus**: en 22.04 edita `~/.config/gtk-3.0/gtk.css`; en 24.04 edita `~/.config/gtk-4.0/gtk.css` (envolviendo el tema base con `@import` para no romper el enlace simbólico);
> - **Parámetros de Blur my Shell**: en 22.04 (v47) usa `opacity=190` / `brightness=1.0` / `hacks-level=3` (elimina por completo artefactos verticales en GNOME 42 X11 + GPU dedicada; en portátiles ligeros puedes usar `2`); en 24.04 (v78) usa `opacity=205` / `pipeline_default` `brightness=0.6` y desactiva `dynamic-opacity`.

Con esto queda cerrado todo el ciclo de personalización de ingeniería para Ubuntu GNOME: desde pulsar el botón de encendido y ver el menú GRUB Tela oscurecido, pasar por el minimalista `bgrt` y el inicio de sesión GDM esmerilado, hasta aterrizar en un escritorio con transición automática día/noche y un ecosistema de aplicaciones totalmente alineado.

> **Extensión de la suite de desarrollo en terminal**: si además programas a diario en C/C++ con Vim o previsualizas Markdown desde la terminal, continúa con la entrega n.º 6 de la serie 👉 [Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/) (un IDE ligero en terminal basado en `vimplus` + `coc.nvim` + `clangd` y `glow`).

---

## Navegación de la serie

| # | Artículo | Contenido clave |
| :-: | :--- | :--- |
| `#0` | [Configuración de Estación Ubuntu · Índice](/es/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Arquitectura integral, estética base y línea base en doble equipo |
| `#1` | [Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/) | Extensiones básicas, Extension Manager y puesta a punto inicial del escritorio |
| `#2` | [Ubuntu GNOME: cristal esmerilado oscuro y unificación de transparencia en gestores de archivos duales (22.04 / 24.04)](/es/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + fondo dinámico, ajuste de Blur my Shell y solución en Nautilus/Nemo |
| `#3` | [Sistema de fuentes, vinculación estricta en `fontconfig`, `fcitx5` y solución de atajos](/es/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, vinculación estricta y corrección de Ctrl+C en Chrome / Win+D |
| `#4` | [CLI de terminal, unificación de Qt5, VS Code/Cursor y Chrome](/es/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, paleta qt5ct unificada, editores y script seguro para Chrome |
| **`#5`** | **[Ciclo visual completo de GRUB, Plymouth y GDM hasta la pantalla de bloqueo](/es/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/)** (artículo actual) | **Solución a JPEG progresivo en GRUB, Plymouth bgrt, GDM no destructivo, pantalla de bloqueo y matriz global de reversión** |
| `#6` | [Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/) | Suite de terminal: vimplus + coc.nvim + clangd y vista previa de Markdown |
| `#7` | [Sin migrar a Neovim: transforma Vim 9 + vimplus en un editor moderno con cristal esmerilado oscuro sin cambios invasivos](/es/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fondo transparente Catppuccin Mocha, ventanas flotantes sólidas con bordes redondeados, barra en cápsula y protección frente a archivos grandes |
| `#8` | [Personalización integral y alineación de productividad en herramientas de desarrollo de Ubuntu: guía completa para VS Code / Cursor / tmux / Git Delta / fzf / Typora](/es/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Ajuste fino de VS Code/Cursor, barra en cápsula nativa de tmux sin plugins, cadena delta/fzf/fd/zoxide y cierre visual de Typora/Guake/gedit |
