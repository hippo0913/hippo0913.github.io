---
title: "Lectura a fondo de la documentación oficial: JetBrains IDEs"
date: 2026-03-12 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP e Integración de Herramientas
categories: [Herramientas de IA]
series: claude-code
series_index: 17
description: "Claude Code logra una integración profunda con el IDE mediante el plugin dedicado de JetBrains, ofreciendo visualización interactiva de diferencias (diff), contexto de selección compartido y sincronización de diagnósticos. Este artículo detalla la instalación, la configuración, el desarrollo remoto y los riesgos de seguridad."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/es/jetbrains
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code. Si escribes código con IDEs de la familia JetBrains, esta guía te ayudará a integrar Claude Code como parte nativa de tu IDE en lugar de usarlo como una herramienta externa independiente.

---

## 1. Qué es esta funcionalidad

Claude Code es un asistente de programación con IA orientado primero a la terminal, pero ofrece su mejor experiencia cuando se combina con un IDE de JetBrains. Existe un plugin oficial dedicado que permite previsualizar los cambios de código de Claude directamente en el visor de diferencias (Diff) del IDE —una herramienta visual de comparación que muestra el código original a la izquierda y el código modificado a la derecha—, además de compartir automáticamente con Claude el código que seleccionas y los errores detectados por el IDE.

Su propuesta de valor se resume en una frase: **no tener que alternar constantemente entre la terminal y el IDE**.

Actualmente es compatible con los principales productos de la familia JetBrains:

| IDE | Escenario de uso |
|-----|---------|
| IntelliJ IDEA | Desarrollo en Java / Kotlin |
| PyCharm | Desarrollo en Python |
| Android Studio | Desarrollo de aplicaciones Android |
| WebStorm | Desarrollo Frontend / Node.js |
| PhpStorm | Desarrollo en PHP |
| GoLand | Desarrollo en Go |

> La ruta de configuración del plugin es la misma en todos los IDEs: `Settings` → `Tools` → `Claude Code [Beta]`

<!-- more -->

---

## 2. Lectura a fondo del tutorial oficial

### 2.1 Cinco funcionalidades principales

Una vez activado el plugin, dispondrás de las siguientes capacidades:

| Funcionalidad | Atajo (Mac) | Atajo (Win/Linux) | Descripción |
|------|--------------|-------------------|------|
| Inicio rápido | `Cmd + Esc` | `Ctrl + Esc` | Abre Claude Code directamente desde el editor |
| Visor de diferencias | Automático | Automático | Muestra los cambios de código en el visor Diff nativo del IDE |
| Contexto de selección | Automático | Automático | Comparte automáticamente con Claude el código seleccionado o la pestaña activa |
| Referencia de archivos | `Cmd + Option + K` | `Alt + Ctrl + K` | Inserta una referencia con el formato `@File#L1-99` |
| Sincronización de diagnósticos | Automático | Automático | Envía automáticamente errores de lint y de sintaxis a Claude |

Entre todas ellas, el **visor de diferencias** es la más destacable. Sin el plugin, los cambios propuestos por Claude solo se muestran como texto plano en la terminal, lo que dificulta su lectura. Al integrarlo en el IDE, las modificaciones aparecen en una vista Diff estándar donde aceptar o rechazar cada cambio resulta muy intuitivo.

El **contexto de selección** también ahorra mucho tiempo: al seleccionar un bloque de código e invocar a Claude, el plugin envía automáticamente la ruta del archivo y el rango seleccionado, evitando que tengas que explicar manualmente «estoy mirando las líneas 50-75 de `UserService.java`».

### 2.2 Instalación y uso

**Requisito previo:** tener instalada la CLI de Claude Code.

```bash
# Instalar Claude Code CLI
npm install -g @anthropic-ai/claude-code
```

**Instalación del plugin:** en el IDE, ve a `Settings` → `Plugins` → `Marketplace`, busca "Claude Code [Beta]", haz clic en Install y reinicia el IDE.

Existen dos formas de iniciarlo; se recomienda la primera:

```bash
# Opción 1: iniciar desde la terminal integrada del IDE (recomendado)
# Abre la terminal integrada del IDE, asegúrate de estar en la raíz del proyecto y ejecuta:
claude

# Opción 2: conectar al IDE desde una terminal externa
claude
> /ide
```

La primera opción es la preferida porque todas las funciones de integración se activan automáticamente. La segunda requiere ejecutar manualmente el comando `/ide` para establecer la conexión y exige que Claude se ejecute exactamente en el mismo directorio raíz del proyecto abierto en el IDE.

### 2.3 Configuración y escenarios especiales

**Configuración en Claude Code**

Para que el visor de diferencias funcione, debes configurar `diff tool` en `auto`, de modo que Claude detecte automáticamente el entorno del IDE:

```bash
claude
> /config
# Configurar diff tool en auto
```

**Configuración del plugin**

Ruta: `Settings` → `Tools` → `Claude Code [Beta]`

| Opción | Descripción | Restricción de plataforma |
|--------|------|---------|
| Claude command | Ruta personalizada del comando de Claude; admite `claude`, `/usr/local/bin/claude` o `npx @anthropic/claude` | Ninguna |
| Suppress notification for Claude command not found | Si se marca, deja de mostrar la notificación de «no se encontró el comando claude» | Ninguna |
| Enable using Option+Enter for multi-line prompts | Permite usar Option+Enter para insertar saltos de línea en los prompts; desactívala si la tecla Option se captura por error (requiere reiniciar la terminal) | Solo macOS |
| Enable automatic updates | Busca e instala actualizaciones del plugin automáticamente y las aplica al reiniciar | Ninguna |

**Solución al conflicto con la tecla ESC**

La terminal integrada de JetBrains tiene un comportamiento predeterminado: al pulsar ESC, el foco vuelve de la terminal al editor. En Claude Code esto supone un problema serio: intentas pulsar ESC para interrumpir la salida de Claude, pero el foco salta al editor y Claude sigue ejecutándose.

Cómo solucionarlo:

1. Ve a `Settings` → `Tools` → `Terminal`
2. Elige una de estas dos opciones:
   - Desmarca "Move focus to the editor with Escape"
   - O haz clic en "Configure terminal keybindings" y elimina el atajo "Switch focus to Editor"

**Desarrollo remoto**

Al utilizar el modo de desarrollo remoto de JetBrains (por ejemplo, conectándote por SSH a un servidor para programar), **el plugin debe instalarse en el host remoto**, no en el cliente local. Este es el error de configuración más habitual.

Ruta de instalación: `Settings` → `Plugin (Host)`

**Entorno WSL**

En Windows Subsystem for Linux (WSL) puede ser necesario configurar ajustes adicionales de terminal, modo de red y reglas del firewall. Consulta los pasos detallados en la [Guía oficial de solución de problemas de WSL](https://code.claude.com/docs/es/setup).

**Riesgo de seguridad: modo auto-edit**

La documentación oficial advierte explícitamente que, al activar el modo auto-edit, Claude podría modificar archivos de configuración del IDE que se ejecutan automáticamente al iniciar el entorno. Se recomienda mantener siempre el modo de aprobación manual (`manual approve`) y activar la edición automática únicamente en prompts de total confianza.

---

## 3. Experiencia práctica de hippo

> 💬 hippo: Estos son algunos problemas reales con los que me encontré en el uso diario:

### 3.1 El plugin estaba instalado pero el visor Diff no funcionaba

La primera vez que lo probé, instalé el plugin en PyCharm y luego ejecuté `claude` desde una terminal externa (iTerm2). Como resultado, los cambios de código seguían apareciendo en texto plano en la terminal y el visor Diff nunca se abría.

El motivo es sencillo: al iniciarse desde una terminal externa, Claude no detecta el entorno del IDE. La solución es lanzarlo desde la terminal integrada del IDE o ejecutar `/ide` manualmente después de iniciar. Desde entonces adopté un hábito claro: siempre que trabajo con JetBrains, ejecuto Claude desde su terminal integrada.

### 3.2 El IDE interceptaba la tecla ESC

Este problema me dio bastantes dolores de cabeza al principio. Pulsaba ESC en la terminal para detener la respuesta de Claude, pero el foco saltaba directamente al editor mientras Claude seguía escribiendo sin parar. Más tarde descubrí que era un conflicto con el atajo predeterminado de JetBrains Terminal, y se resolvió desactivando el cambio de foco con ESC tal como se explica en la sección 2.3.

### 3.3 El plugin no aparecía en desarrollo remoto

Al conectarme a un servidor mediante el desarrollo remoto por SSH de IntelliJ, instalé el plugin en local pero la integración no funcionaba. Después de investigar un buen rato descubrí el motivo: en escenarios de desarrollo remoto, el plugin debe instalarse en el host remoto y no en tu máquina local. En cuanto lo instalé desde `Settings` → `Plugin (Host)`, todo funcionó a la perfección. La documentación oficial lo indica claramente, pero la primera vez es muy fácil pasarlo por alto.

### 3.4 Recomendación de seguridad sobre auto-edit

Al principio activé el modo auto-edit por comodidad, pero luego noté que Claude llegaba a modificar archivos de configuración dentro del directorio `.idea/`. Aunque no tuve ningún incidente real, pensar que esos archivos se ejecutan automáticamente al abrir el IDE implica un riesgo que conviene evitar. Mi enfoque actual es usar el modo de aprobación manual en el día a día y activar auto-edit solo de forma temporal en refactorizaciones masivas con muchos cambios, desactivándolo en cuanto terminan.

---

## 4. Preguntas frecuentes

### El plugin no funciona o no se detecta el IDE

Comprueba los siguientes puntos en orden:

1. Confirma que estás ejecutando `claude` desde la terminal integrada del IDE y que el directorio actual es la raíz del proyecto
2. Verifica que el plugin esté habilitado en la configuración del IDE (`Settings` → `Plugins` → `Installed`)
3. Reinicia completamente el IDE (en ocasiones requiere reiniciarlo dos veces para que surta efecto)
4. En desarrollo remoto: verifica que el plugin esté instalado en el host remoto (`Settings` → `Plugin (Host)`)
5. Para usuarios de WSL: consulta la [Guía de solución de problemas de WSL](https://code.claude.com/docs/es/setup)

### Comando no encontrado

Si al hacer clic en el icono de Claude aparece el error "command not found", significa que la CLI no está instalada correctamente o no figura en el `PATH`:

```bash
# Verificar si la CLI está instalada
npm list -g @anthropic-ai/claude-code
```

Si ya está instalada pero el IDE sigue sin encontrarla, configura manualmente la ruta completa del ejecutable de Claude en los ajustes del plugin (`Settings` → `Tools` → `Claude Code [Beta]`), por ejemplo `/usr/local/bin/claude`. Los usuarios de WSL deben utilizar el formato de comando correspondiente a WSL.

---

## 5. Resumen

El valor central del plugin de JetBrains reside en la **integración del visor Diff** y el **contexto compartido automáticamente**: dos funciones que transforman a Claude Code de «una herramienta independiente en la terminal» en «una parte integrada del IDE». Aunque el plugin aún se encuentra en fase Beta y ocasionalmente presenta pequeños fallos como parpadeos en la salida de la terminal o robo de foco, sus funciones principales son estables y muy prácticas.

Cuatro recordatorios clave: inícialo siempre desde la terminal integrada, corrige el conflicto de la tecla ESC, instala el plugin en el lugar correcto si trabajas en remoto y usa el modo auto-edit con precaución.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Usar Claude Code en Chrome (beta)](/es/2026/03/25/ai-tools/official-docs/browser-control/)
- Siguiente: [Lectura a fondo de la documentación oficial: Claude Code en la web](/es/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/)

---

*Artículo basado en la lectura a fondo de [JetBrains IDEs - Claude Code Docs](https://code.claude.com/docs/es/jetbrains)*

*Última actualización: 2026-03-31*
