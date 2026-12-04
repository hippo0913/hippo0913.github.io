---
title: "Lectura a fondo de la documentación oficial: Instalar y configurar Claude Code"
date: 2026-03-27 23:00:00
updated: 2026-04-09 02:00:00
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories: [Herramientas de IA]
series: claude-code
series_index: 4
description: "Requisitos del sistema, métodos de instalación multiplataforma, configuración de actualizaciones automáticas, gestión de versiones y desinstalación de Claude Code."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/es/setup
---

> 💬 hippo: Este es el cuarto artículo de la serie. Instalar parece sencillo, pero hay varias decisiones clave: ¿usar la instalación nativa o npm? ¿Cómo configurar la política de actualizaciones? Este artículo te ayuda a tomar la decisión correcta.

---

## 1. Qué cubre esta guía

Esta página es la **guía de instalación** de Claude Code y abarca todo el ciclo de vida: requisitos del sistema, instalación, verificación, actualización y desinstalación. La idea central es una sola: **usa la instalación nativa (Native Install), no npm**. La instalación nativa es más rápida, no tiene dependencias y admite actualizaciones automáticas en segundo plano. El método mediante npm está obsoleto.

<!-- more -->

---

## 2. Lectura a fondo de la documentación oficial

### 2.1 Requisitos del sistema y métodos de instalación

**Resumen de requisitos del sistema:**

| Categoría | Requisitos |
|-----------|------------|
| Sistema operativo | macOS 13.0+, Windows 10 1809+ o Windows Server 2019+, Ubuntu 20.04+, Debian 10+, Alpine 3.19+ |
| Hardware | 4 GB+ de RAM, procesador x64 o ARM64 |
| Red | Requiere conexión a internet (países/regiones admitidos por Anthropic) |
| Shell | Bash, Zsh, PowerShell o CMD |

**Instalación nativa (recomendada):**

```bash
# macOS / Linux / WSL
curl -fsSL https://claude.ai/install.sh | bash

# Windows PowerShell
irm https://claude.ai/install.ps1 | iex

# Windows CMD
curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd
```

La instalación nativa coloca el binario en `~/.local/bin/claude`, no depende de Node.js, arranca entre 2 y 3 veces más rápido que npm y admite actualizaciones automáticas en segundo plano. El script de instalación detecta automáticamente la arquitectura de la plataforma (x86_64 o arm64) y descarga el binario precompilado correspondiente.

En macOS también puedes usar Homebrew (`brew install --cask claude-code`) y en Windows puedes usar WinGet (`winget install Anthropic.ClaudeCode`). Sin embargo, estos dos métodos no admiten actualizaciones automáticas y requieren ejecutar manualmente `claude update`.

**Sobre la instalación con npm:** `npm install -g @anthropic-ai/claude-code` fue en su momento el único método de instalación, pero actualmente está obsoleto. El método con npm requiere Node.js 18+ y carga todo el entorno de ejecución de Node al arrancar, por lo que resulta notablemente más lento. Si todavía usas npm, conviene migrar cuanto antes (consulta la sección 3 de experiencia práctica).

**Requisitos de autenticación:** Claude Code requiere una cuenta Pro, Max, Teams, Enterprise o Console. **Las cuentas gratuitas no son compatibles.** También puede utilizarse a través de APIs de terceros como Amazon Bedrock, Google Vertex AI o Microsoft Foundry, una opción adecuada para usuarios empresariales o desarrolladores con cuenta de AWS/GCP, con facturación por consumo de API.

### 2.2 Configuración específica por plataforma

**Los usuarios de Windows tienen tres opciones:**

- **Windows nativo + Git Bash**: instala primero [Git for Windows](https://gitforwindows.org/) y luego realiza la instalación habitual. Si Claude Code no encuentra Git Bash, deberás indicar la ruta manualmente:

```json
// ~/.claude/settings.json
{
  "env": {
    "CLAUDE_CODE_GIT_BASH_PATH": "C:\\Program Files\\Git\\bin\\bash.exe"
  }
}
```

- **WSL2**: ejecuta la versión Linux de Claude Code dentro de WSL2. La ventaja es que admite sandbox (un mecanismo de aislamiento que limita los recursos del sistema a los que puede acceder un programa). **Tanto WSL 1 como WSL 2 son compatibles**, pero WSL 1 no admite sandbox.

Además, en Windows Claude Code también **admite ejecución nativa en PowerShell** (función en vista previa), lo que permite ejecutar comandos directamente con PowerShell sin depender únicamente de Git Bash. Consulta la documentación de la herramienta PowerShell para más detalles.

Las **distribuciones Alpine / musl** requieren un paso adicional. Alpine utiliza musl libc (una biblioteca estándar de C ligera) en lugar de la glibc habitual, por lo que hay que instalar manualmente las dependencias:

```bash
apk add libgcc libstdc++ ripgrep
```

Después, desactiva el ripgrep integrado en `settings.json`:

```json
{
  "env": {
    "USE_BUILTIN_RIPGREP": "0"
  }
}
```

**Verificar que la instalación fue exitosa:**

```bash
claude          # Iniciar la interfaz interactiva
claude doctor   # Comprobar en detalle el estado de instalación y configuración
```

`claude doctor` comprueba la integridad del binario, la configuración del shell, la conectividad de red, el estado de autenticación y otros aspectos; es el primer paso para diagnosticar problemas.

### 2.3 Actualizaciones y gestión de versiones

La instalación nativa activa por defecto las actualizaciones automáticas en segundo plano: la nueva versión se descarga en segundo plano y entra en vigor en el próximo inicio, sin afectar a la sesión actual.

**Configuración del canal de actualizaciones:**

| Parámetro | Valor | Descripción |
|-----------|-------|-------------|
| `autoUpdatesChannel` | `"latest"` (predeterminado) | Recibe nuevas funciones de inmediato |
| `autoUpdatesChannel` | `"stable"` | Retraso aproximado de una semana; evita versiones con regresiones graves |

Para cambiar al canal stable:

```json
{
  "autoUpdatesChannel": "stable"
}
```

También puedes escribir `/config` dentro de Claude Code y localizar la opción del canal de actualizaciones automáticas para configurarlo.

**Desactivar las actualizaciones automáticas** (útil para entornos que requieren fijar la versión):

```json
{
  "env": {
    "DISABLE_AUTOUPDATER": "1"
  }
}
```

**Actualización manual e instalación de una versión específica:**

```bash
claude update                                          # Actualizar manualmente a la última versión
curl -fsSL https://claude.ai/install.sh | bash -s stable   # Instalar la versión del canal stable
curl -fsSL https://claude.ai/install.sh | bash -s 1.0.58   # Instalar una versión específica
```

**Verificación de integridad de binarios:** Cada lanzamiento incluye un archivo `manifest.json` con los hashes SHA256 de los binarios de todas las plataformas. Ese manifest está firmado con la clave GPG de Anthropic, de modo que verificar la firma valida indirectamente la integridad de todos los binarios. Cada plataforma también admite verificación nativa de firma de código:

- **macOS**: firmado por "Anthropic PBC" y notarizado por Apple. Verifica con `codesign --verify --verbose ./claude`.
- **Windows**: firmado por "Anthropic, PBC". Verifica con `Get-AuthenticodeSignature .\claude.exe`.
- **Linux**: se verifica mediante la firma del manifest; el binario en sí no lleva firma de código.

**Desinstalación:**

```bash
# Desinstalación nativa (macOS / Linux / WSL)
rm -f ~/.local/bin/claude && rm -rf ~/.local/share/claude

# Windows PowerShell
Remove-Item -Path "$env:USERPROFILE\.local\bin\claude.exe" -Force
Remove-Item -Path "$env:USERPROFILE\.local\share\claude" -Recurse -Force

# Desinstalación con Homebrew
brew uninstall --cask claude-code

# Desinstalación con WinGet
winget uninstall Anthropic.ClaudeCode

# Si usaste npm anteriormente, límpialo también
npm uninstall -g @anthropic-ai/claude-code
```

Si quieres eliminar por completo todos los archivos de configuración (incluido el historial de conversaciones, prompts personalizados y ajustes a nivel de proyecto), borra también:

```bash
rm -rf ~/.claude ~/.claude.json   # Configuración global e historial de conversaciones
rm -rf .claude .mcp.json          # Configuración del proyecto (ejecutar en el directorio del proyecto)
```

**Nota:** El directorio `~/.claude/` almacena todo tu historial de conversaciones, instrucciones personalizadas y configuración de permisos. Si deseas conservarlos antes de desinstalar, haz una copia de seguridad primero.

---

## 3. Experiencia práctica de hippo

> 💬 hippo: Estos son algunos problemas reales con los que me encontré en el uso diario:

### 3.1 Problemas al migrar de npm a la instalación nativa

Al principio instalé Claude Code con `npm install -g @anthropic-ai/claude-code`. Cuando decidí pasar a la instalación nativa, ejecuté el script de `curl`, pero al escribir `claude` en la terminal seguía invocándose la versión antigua de npm. El motivo es que la ruta global de binarios de npm (`/usr/local/bin` o la ruta gestionada por nvm) tenía mayor prioridad en PATH que `~/.local/bin`.

Pasos para solucionarlo:

```bash
# 1. Instalar primero la versión nativa
curl -fsSL https://claude.ai/install.sh | bash

# 2. Desinstalar por completo la versión de npm
npm uninstall -g @anthropic-ai/claude-code

# 3. Verificar que apunta a la ruta correcta
which claude   # Debería mostrar ~/.local/bin/claude
claude --version
```

Otro problema fue que, tras desinstalar la versión de npm, quedó un directorio de caché residual dentro de `node_modules` que ocupaba más de 200 MB. Tuve que limpiarlo manualmente con `rm -rf ~/.npm/_npx/` para dejarlo todo limpio.

**Método rápido de migración**: Anthropic añadió el comando `claude install`, que permite instalar el binario nativo en paralelo sobre una instalación existente de npm y eliminar después la versión de npm. Aquí tienes una lista de verificación completa para la migración:

```bash
# Pasos completos de migración
npm uninstall -g @anthropic-ai/claude-code  # 1. Desinstalar la versión de npm
rm -rf ~/.npm/_npx/                          # 2. Limpiar la caché de npm
curl -fsSL https://claude.ai/install.sh | bash  # 3. Instalar la versión nativa
which claude   # 4. Confirmar que la ruta es ~/.local/bin/claude
claude --version  # 5. Confirmar que el número de versión es correcto
```

### 3.2 Diferencia real entre los canales stable y latest

Al principio usaba el canal `latest`. Tras una actualización, `claude doctor` mostró una advertencia relacionada con un shell hook y, al mismo tiempo, cambió el formato de `.claude/settings.json` (se añadieron varios campos nuevos). Tardé media hora en depurarlo hasta descubrir que se trataba de un breaking change (un cambio incompatible con versiones anteriores).

Desde que cambié al canal `stable`, ese problema no volvió a aparecer. El canal `stable` se publica con aproximadamente una semana de retraso, lo que permite que la comunidad filtre antes las versiones con regresiones graves. Salvo que necesites una función recién lanzada, `stable` es la opción más fiable.

Mi recomendación es usar `stable` tanto en desarrollo individual como en trabajo en equipo (para evitar conflictos de configuración por versiones distintas). Cambia temporalmente a `latest` solo cuando necesites probar la corrección de un bug recién publicado.

### 3.3 Mi configuración recomendada y cómo interpretar la salida de claude doctor

Mi `~/.claude/settings.json`:

```json
{
  "autoUpdatesChannel": "stable"
}
```

Solo esa opción de configuración. Mantén todo simple y deja que las actualizaciones automáticas trabajen en silencio en el canal `stable`.

Interpretación de los elementos clave de `claude doctor`:

| Elemento verificado | Indicador de éxito | Qué hacer si falla |
|---------------------|--------------------|--------------------|
| Binary integrity | Muestra el número de versión | Volver a ejecutar el script de instalación |
| Shell integration | Hook registrado | Ejecutar `claude init` |
| Network | Conexión con la API activa | Revisar la configuración de proxy/VPN |
| Authentication | Estado de sesión válido | Ejecutar `claude` para volver a iniciar sesión |

---

## 4. Preguntas frecuentes

**P: ¿Cuál es exactamente la diferencia entre la instalación nativa y la de npm?**

R: La instalación nativa es un binario independiente que no requiere Node.js, arranca entre 2 y 3 veces más rápido y admite actualizaciones automáticas en segundo plano. La instalación mediante npm está obsoleta y ya no se recomienda oficialmente.

**P: ¿Se puede usar Claude Code con una cuenta gratuita?**

R: No. Se requiere una cuenta Pro ($20 al mes) o superior. No obstante, si tienes una cuenta de AWS, puedes usarlo a través de Amazon Bedrock pagando por consumo de API.

**P: En Windows, ¿conviene elegir WSL2 o Git Bash nativo?**

R: Si desarrollas para entornos Linux en Windows, elige WSL2. Windows nativo + Git Bash es más adecuado para entornos de desarrollo puramente Windows. La ventaja adicional de WSL2 es que admite sandbox.

**P: ¿Cómo puedo volver a una versión anterior?**

R: Especifica el número de versión con el script de instalación: `curl -fsSL https://claude.ai/install.sh | bash -s 1.0.58`. Después de hacer rollback, conviene configurar `"DISABLE_AUTOUPDATER": "1"` para evitar que las actualizaciones automáticas la sobrescriban.

---

## 5. Resumen

Guía rápida de decisión para la instalación:

| Escenario | Opción recomendada |
|-----------|--------------------|
| macOS / Linux | Instalación nativa + canal stable |
| Windows (desarrollo Linux) | WSL2 + instalación nativa |
| Windows (desarrollo puramente Windows) | Instalación nativa + Git for Windows |
| Necesidad de fijar versión | Instalación nativa + DISABLE_AUTOUPDATER |
| Entornos Docker / CI | Instalación fijando un número de versión |

**Regla esencial**: instalación nativa, canal `stable` y, ante cualquier problema, ejecuta primero `claude doctor`.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Inicio rápido](/es/2026/03/28/ai-tools/official-docs/claude-quickstart/)
- Siguiente: [Lectura a fondo de la documentación oficial: Cómo funciona Claude Code](/es/2026/03/25/ai-tools/official-docs/how-claude-code-works/)

---

*Artículo basado en la lectura a fondo de [Instalar y configurar Claude Code](https://code.claude.com/docs/es/setup)*

*Última actualización: 2026-04-09*
