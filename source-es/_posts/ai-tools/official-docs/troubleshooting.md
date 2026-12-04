---
title: "Lectura a fondo de la documentación oficial: Solución de problemas"
date: 2026-03-05 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - Ingeniería Práctica
categories: [Herramientas de IA]
series: claude-code
series_index: 24
description: "Fallos de instalación, comandos no encontrados, búsqueda que no funciona, solicitudes repetidas de permisos... Este artículo analiza a fondo la documentación oficial de solución de problemas, cubriendo la instalación nativa, el diagnóstico con /doctor, problemas en WSL, la dependencia de ripgrep y la integración con IDEs."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/es/troubleshooting
---

> 💬 hippo: Al usar Claude Code es inevitable encontrarse con problemas: no se instala, no inicia sesión, la búsqueda falla o el IDE no se conecta. Este artículo es mi «manual de primeros auxilios», donde resumo lo más útil de la documentación oficial de solución de problemas para consultarlo en cuanto aparezca un error.

---

## 1. Qué cubre esta guía

La página de Troubleshooting es la guía oficial de solución de problemas de Claude Code y abarca casi todos los inconvenientes frecuentes que puedes encontrar: instalación, autenticación, rendimiento, integración con IDEs, formato Markdown y más.

Su filosofía central es muy sencilla: **diagnosticar primero (`/doctor`) → consultar los problemas frecuentes → reportar el error si persiste**. `/doctor` es la herramienta de verificación de estado integrada en Claude Code; detecta automáticamente una larga lista de aspectos como el tipo de instalación, la versión, el funcionamiento de la búsqueda, el estado de las actualizaciones automáticas, archivos de configuración inválidos, errores de servidores MCP y advertencias de uso de contexto. En la mayoría de los casos, ejecutar `/doctor` una sola vez basta para localizar la causa raíz.

<!-- more -->

---

## 2. Lectura a fondo de la guía oficial

### 2.1 Problemas de instalación: instalación nativa vs. instalación con npm

Actualmente, la documentación oficial **recomienda encarecidamente la instalación nativa (Native Installation)**, un método que no depende de npm ni de Node.js y se completa con un solo comando: el script detecta automáticamente tu sistema operativo y arquitectura de CPU.

```bash
# Instalación nativa en macOS / Linux / WSL
curl -fsSL https://claude.ai/install.sh | bash
```

```powershell
# Instalación nativa en Windows PowerShell
irm https://claude.ai/install.ps1 | iex
```

Si anteriormente realizaste la instalación con npm, existe un comando oficial de migración para pasar en un paso a la instalación local (sin volver a necesitar `sudo`):

```bash
claude /migrate
```

Comparativa entre ambos métodos de instalación:

| Aspecto | Instalación nativa | Instalación con npm |
|--------|---------|---------|
| Dependencias | Ninguna, autocontenida | Requiere Node.js 18+ |
| Comando de instalación | `curl ... \| bash` | `npm install -g @anthropic-ai/claude-code` |
| Permisos | A nivel de usuario, sin `sudo` | Puede requerir `sudo` |
| Método de actualización | Actualización automática | `npm update` manual |
| Recomendación oficial | Recomendada | Sigue soportada, pero no es la preferida |

**Problemas típicos en WSL**: El entorno WSL presenta varios fallos de instalación propios: detección incorrecta del sistema operativo, Node no encontrado o conflictos de versiones con nvm. La causa principal es que WSL importa por defecto el `PATH` de Windows, lo que hace que las versiones de nvm/npm de Windows tengan prioridad sobre las de Linux. La solución consiste en asegurarte de que nvm se cargue correctamente en la configuración de tu shell:

```bash
# Añadir a ~/.bashrc o ~/.zshrc
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
[ -s "$NVM_DIR/bash_completion" ] && . "$NVM_DIR/bash_completion"
```

Tras cargarlo, comprueba la ruta con `which npm`: debería apuntar a una ruta de Linux que empiece por `/usr/`, y no a una ruta de Windows que empiece por `/mnt/c/`.

### 2.2 Permisos y autenticación

**Solicitudes repetidas de permisos**: Si tienes que aprobar manualmente cada comando que ejecutas, usa `/permissions` para configurar herramientas permitidas automáticamente. Por ejemplo, si tu proyecto ejecuta con frecuencia comandos de `hexo`, puedes añadir una regla de permiso en `/permissions` y dejar de confirmar cada ejecución.

**Problemas de autenticación**: Ante fallos de inicio de sesión, sigue este orden de diagnóstico: primero ejecuta `/logout` para cerrar sesión, luego cierra Claude Code y vuelve a iniciarlo para autenticarte. Si el navegador no se abre automáticamente, pulsa la tecla `c` para copiar la URL de OAuth al portapapeles y pégala manualmente en el navegador.

Si nada de lo anterior funciona, el método más directo consiste en eliminar el archivo de autenticación para forzar un inicio limpio:

```bash
rm -rf ~/.claude/auth.json
claude
```

Al reiniciar `claude` tras eliminarlo, se activará nuevamente el flujo completo de autenticación.

Si aparece un error `403 Forbidden` después de iniciar sesión, también conviene distinguir el tipo de cuenta: los usuarios de Claude Pro/Max deben comprobar en `claude.ai/settings` que su suscripción esté activa; los usuarios de Console deben verificar que su cuenta tenga asignado el rol `"Claude Code"` o `"Developer"`.

### 2.3 Rendimiento y estabilidad

**Alto consumo de CPU / memoria**: Tras un uso prolongado, Claude Code puede consumir mucha memoria y volverse lento. Tres hábitos ayudan a mitigarlo: compactar el contexto periódicamente con `/compact`, reiniciar la sesión entre tareas grandes y añadir `node_modules/` junto con los directorios de compilación a `.gitignore` para evitar que se indexen.

**La búsqueda no funciona**: Es uno de los problemas más frecuentes. La búsqueda de Claude Code, las referencias `@file`, los agentes personalizados y los comandos slash personalizados dependen de ripgrep. Si la búsqueda falla, instala ripgrep a nivel de sistema y configura la variable de entorno correspondiente:

```bash
# Instalar ripgrep en cada plataforma
brew install ripgrep        # macOS
sudo apt install ripgrep    # Ubuntu/Debian
winget install BurntSushi.ripgrep.MSVC  # Windows
```

```bash
# Indicar a Claude Code que use el ripgrep del sistema en lugar de la versión integrada
export USE_BUILTIN_RIPGREP=0
```

**Búsqueda lenta en WSL**: Trabajar sobre archivos ubicados en `/mnt/c/` desde WSL incurre en penalizaciones de rendimiento al cruzar sistemas de archivos. La solución más sencilla es alojar el proyecto dentro del sistema de archivos de Linux (bajo `/home/`), en lugar de hacerlo en los directorios montados de Windows.

**Problemas de formato Markdown**: En ocasiones Claude Code genera bloques de código sin etiqueta de lenguaje (escribe ` ``` ` en lugar de ` ```bash `). Para resolverlo, puedes pedir explícitamente en tu solicitud `"properly formatted markdown with language-tagged code blocks"`, documentar esta convención de formato en `CLAUDE.md` o configurar Hooks de posprocesamiento que la corrijan automáticamente.

### 2.4 Problemas de integración con IDEs

**El IDE de JetBrains no se detecta en WSL2**: Suele ocurrir con el modo de red NAT de WSL2, donde Linux y Windows no logran comunicarse correctamente por red. Hay dos soluciones:

La primera opción es configurar el firewall de Windows para permitir el tráfico de la subred de WSL2 (ejecutando PowerShell como administrador).

La segunda opción es cambiar al modo de red en espejo (mirrored) creando o editando `.wslconfig` en tu directorio de usuario de Windows:

```ini
[wsl2]
networkingMode=mirrored
```

Después de guardar, ejecuta `wsl --shutdown` para reiniciar WSL y aplicar los cambios. En el modo en espejo, WSL y Windows comparten la misma pila de red, con lo que muchos problemas de conectividad desaparecen automáticamente.

**La tecla ESC no funciona en la terminal de JetBrains**: Esto se debe a un conflicto de atajos de teclado. Ve a `Settings` → `Tools` → `Terminal` y desmarca `"Move focus to the editor with Escape"`, o bien elimina la asignación de `"Switch focus to Editor"` en la configuración de atajos.

Si necesitas reportar un problema de integración con un IDE en Windows, el equipo oficial solicita recopilar la siguiente información:

| Dato | Descripción |
|--------|------|
| Tipo de entorno | Windows nativo (Git Bash) o WSL1/WSL2 |
| Modo de red de WSL | NAT o mirrored (solo usuarios de WSL) |
| Nombre y versión del IDE | Por ejemplo, IntelliJ IDEA 2024.1 |
| Versión de la extensión de Claude Code | Visible en la configuración de plugins del IDE |
| Tipo de shell | Bash, Zsh, PowerShell, etc. |

---

## 3. Experiencia práctica de hippo

> 💬 hippo: A continuación comparto algunos problemas reales con los que me topé en el uso diario:

### 3.1 Problemas de red: paso obligatorio en redes con acceso restringido

En China continental, la red suele ser el primer obstáculo al usar Claude Code. Incluso en la fase de instalación, `curl -fsSL https://claude.ai/install.sh | bash` puede fallar al conectar, y en el uso diario las peticiones a la API también requieren un proxy estable.

Mi forma de configurarlo es definir las variables de entorno del proxy en el archivo de configuración de la shell:

```bash
# Añadir en ~/.zshrc o ~/.bashrc
export HTTP_PROXY=http://127.0.0.1:7890
export HTTPS_PROXY=http://127.0.0.1:7890
```

Así tanto la instalación como el uso cotidiano pasan por el proxy. Si tu proxy requiere autenticación o utiliza un puerto distinto, ajústalo según corresponda.

### 3.2 Diagnóstico de certificados TLS en entornos corporativos

En una red corporativa me encontré con fallos en el handshake TLS y el error `unable to get local issuer certificate`. La empresa utilizaba una CA autofirmada como proxy MITM y Node.js no confiaba en esa autoridad certificadora.

La solución consiste en indicar la ruta del certificado CA corporativo mediante `NODE_EXTRA_CA_CERTS`:

```bash
export NODE_EXTRA_CA_CERTS=/path/to/corporate-ca.pem
```

Para obtener el certificado CA, puedes solicitarlo al departamento de TI de tu empresa o exportarlo desde el navegador: abre la configuración del navegador → gestión de certificados → localiza el certificado raíz corporativo → expórtalo en formato PEM.

### 3.3 Diagnóstico real con `/doctor`

En una ocasión, mi función de búsqueda dejó de funcionar de repente y las referencias `@file` también devolvían errores. Ejecuté `/doctor` y de inmediato detectó que el ripgrep integrado estaba dañado: se había sobrescrito accidentalmente durante una actualización del sistema. Tras instalar ripgrep a nivel de sistema y establecer `USE_BUILTIN_RIPGREP=0`, todo volvió a la normalidad.

**Recomendación**: Ante cualquier anomalía, ejecuta primero `/doctor`. Comprueba automáticamente el tipo y la versión de la instalación, el estado de la búsqueda, las actualizaciones automáticas, archivos de configuración inválidos, errores de servidores MCP y alertas de uso de contexto, ahorrándote mucho tiempo de depuración manual.

---

## 4. Preguntas frecuentes

**P: ¿Pueden coexistir la instalación nativa y la instalación con npm?**
R: No es recomendable. Si antes lo instalaste con npm, desinstálalo primero con `npm uninstall -g @anthropic-ai/claude-code` y luego realiza la instalación nativa, o bien migra directamente con `claude /migrate`.

**P: ¿Qué hacer si la instalación en WSL termina con `Killed`?**
R: El OOM killer de Linux terminó el proceso por falta de memoria (Claude Code requiere al menos 4 GB de RAM). Añade espacio swap e inténtalo de nuevo:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
```

**P: ¿Dónde están los archivos de configuración y cómo se restablecen?**
R: La configuración global de usuario está en `~/.claude/settings.json`, la configuración a nivel de proyecto en `.claude/settings.json` y el estado global (OAuth, MCP, etc.) en `~/.claude.json`. Para restablecer solo la autenticación ejecuta `rm -rf ~/.claude/auth.json`; para restablecer toda la configuración ejecuta `rm -rf ~/.claude/` (hazlo con precaución).

---

## 5. Resumen

**Ante cualquier problema, ejecuta primero `/doctor`: diagnostica automáticamente la mayoría de los fallos habituales. Para problemas de instalación prioriza la instalación nativa; si falla la búsqueda instala ripgrep; para permisos usa `/permissions`; y ante fallos de autenticación elimina `auth.json` y vuelve a iniciar sesión.** Si el problema persiste, repórtalo con el comando `/bug`.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Resumen de despliegue empresarial](/es/2026/03/06/ai-tools/official-docs/third-party-integrations/)
- Siguiente: [Lectura a fondo de la documentación oficial: Referencia de la CLI](/es/2026/03/04/ai-tools/official-docs/cli-reference/)

---

*Artículo basado en la lectura a fondo de [Troubleshooting](https://code.claude.com/docs/es/troubleshooting)*

*Última actualización: 2026-03-31*
