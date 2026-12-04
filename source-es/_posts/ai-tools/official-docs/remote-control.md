---
title: "Lectura a fondo de la documentación oficial: Remote Control"
date: 2026-03-10 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP e Integración de Herramientas
categories: [Herramientas de IA]
series: claude-code
series_index: 19
description: "Remote Control te permite continuar desde tu teléfono móvil o navegador una sesión de Claude Code en ejecución en tu equipo. La sesión sigue ejecutándose en local y el dispositivo remoto actúa solo como un control remoto."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/es/remote-control
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code.

---

## 1. Qué es esta funcionalidad

Imagina esta situación: estás programando con Claude Code en tu equipo y, a mitad de la tarea, quieres recostarte un momento en el sofá. Sacas el teléfono, abres Claude App y continúas exactamente la misma conversación: eso es Remote Control (control remoto).

**Principio fundamental**: la sesión de Claude Code siempre se ejecuta en tu equipo local; el teléfono o el navegador funcionan únicamente como una ventana remota. Esto significa que tu sistema de archivos local, tus servidores MCP (un protocolo estándar que permite a la IA conectarse con herramientas externas) y toda la configuración del proyecto permanecen completamente disponibles, exactamente igual que si estuvieras sentado frente al equipo.

Las tres principales ventajas de Remote Control:
- **Entorno completo disponible**: archivos locales, cadena de herramientas y configuración de MCP, todo intacto
- **Sincronización en tiempo real entre dispositivos**: los mensajes se sincronizan entre terminal, navegador y teléfono
- **Reconexión automática tras desconexiones**: al salir el equipo de suspensión o recuperarse tras una caída de red, la sesión se reanuda automáticamente

**Diferencia frente a Claude Code en la web**: ambos utilizan la interfaz `claude.ai/code`, pero son fundamentalmente distintos. Remote Control se ejecuta en tu equipo local y conserva todo tu entorno; la versión web se ejecuta en la nube de Anthropic, requiere clonar el código desde GitHub y exige reconfigurar MCP y los ajustes del proyecto.

<!-- more -->

---

## 2. Lectura a fondo del tutorial oficial

### 2.1 Requisitos previos

Antes de empezar, asegúrate de que tu entorno cumple las siguientes condiciones:

| Requisito | Descripción |
|------|------|
| Tipo de suscripción | Disponible en Pro, Max, Team y Enterprise. **No es compatible con API Key** |
| Método de autenticación | Debes iniciar sesión con tu cuenta de `claude.ai`: ejecuta `claude` y luego `/login` |
| Confianza del espacio de trabajo | Haber ejecutado `claude` al menos una vez en el directorio del proyecto y aceptado el diálogo de confianza |
| Team / Enterprise | El administrador debe activar el interruptor de Remote Control en el panel de administración |

### 2.2 Tres formas de iniciarlo

**Método 1: Modo servidor (recomendado para ejecuciones prolongadas)**

Ejecuta `claude remote-control` en el directorio del proyecto. El proceso permanecerá activo a la espera de conexiones remotas; la terminal mostrará la URL de la sesión y, si pulsas la barra espaciadora, se mostrará un código QR.

```bash
# Modo servidor: el proceso sigue ejecutándose a la espera de conexiones remotas
claude remote-control

# Nombre de sesión personalizado
claude remote-control --name "My Project"

# Usar worktree para aislar sesiones concurrentes
claude remote-control --spawn worktree
```

Parámetros del modo servidor:

| Parámetro | Descripción |
|------|------|
| `--name` | Título personalizado de la sesión que aparecerá en la lista de sesiones de `claude.ai/code` |
| `--spawn` | Modo de creación para sesiones concurrentes: `same-dir` (predeterminado, directorio compartido) o `worktree` (git worktree independiente) |
| `--capacity` | Número máximo de sesiones concurrentes; por defecto, 32 |
| `--verbose` | Muestra registros (logs) detallados de conexión y de sesión |
| `--sandbox` / `--no-sandbox` | Activa o desactiva el aislamiento en sandbox; desactivado por defecto |

**Método 2: Sesión interactiva + control remoto**

Inicia una sesión interactiva normal con el control remoto habilitado al mismo tiempo. Puedes conversar con normalidad desde la terminal y, a la vez, conectarte desde el teléfono o el navegador.

```bash
# Sesión interactiva + control remoto
claude --remote-control
# O especificar un nombre
claude --remote-control "My Project"
# Forma abreviada
claude --rc
```

**Método 3: Activarlo desde una sesión existente**

Si ya estás dentro de una sesión de Claude Code y quieres activar el control remoto sobre la marcha, solo tienes que introducir el comando correspondiente; la sesión remota heredará el historial de la conversación actual.

```bash
# Activar el control remoto desde una sesión existente
/remote-control
# Forma abreviada
/rc
# Especificar un nombre
/remote-control My Project
```

### 2.3 Conexión, seguridad y resolución de problemas

**Tres formas de conectarse:**

1. **Conexión directa por URL**: abre en cualquier navegador la URL de sesión que aparece en la terminal
2. **Escanear código QR**: escanea el código con tu teléfono para abrir directamente Claude App
3. **Buscar en la lista de sesiones**: búscala por nombre en `claude.ai/code` o en Claude App; las sesiones remotas en línea muestran un icono de equipo y un punto verde

¿Aún no has instalado Claude App? Ejecuta `/mobile` dentro de Claude Code para mostrar el código QR de descarga.

**Red y seguridad**: Remote Control utiliza un modelo de conexión saliente: el cliente local de Claude Code solo inicia solicitudes HTTPS salientes y no abre ningún puerto entrante. Todo el tráfico viaja cifrado con TLS y emplea múltiples credenciales de corta duración aisladas entre sí, cada una destinada a un único propósito y con expiración independiente.

**Activación global**: si deseas que todas las sesiones interactivas registren el control remoto automáticamente, ejecuta `/config`, busca `Enable Remote Control for all sessions` y establécelo en `true`.

**Remote Control vs. Claude Code en la web:**

| Aspecto | Remote Control | Claude Code en la web |
|--------|----------------|-------------------|
| Ubicación de ejecución | Tu equipo local | Servidores en la nube de Anthropic |
| Sistema de archivos | Acceso completo en local | Requiere clonar desde GitHub |
| Servidores MCP | Configuración local disponible | Debe reconfigurarse en la nube |
| Herramientas y configuración del proyecto | Todo se hereda automáticamente | Requiere configuración adicional |
| Caso de uso ideal | Continuar tareas locales en curso | Tareas rápidas que no requieren entorno local |

---

## 3. Experiencia práctica de hippo

> 💬 hippo: Estos son algunos problemas reales que encontré al usarlo en la práctica:

### 3.1 El problema con `DISABLE_TELEMETRY`

La primera vez que probé Remote Control, apareció de inmediato el error `"Remote Control is not yet enabled for your account"`. Después de bastante depuración descubrí que la causa era la variable de entorno `DISABLE_TELEMETRY` que había definido antes. Esa variable bloquea la comunicación entre Claude Code y los servidores de Anthropic, impidiendo el registro de Remote Control.

```bash
# Comprobar si existen estas variables de entorno
env | grep -E "CLAUDE_CODE_DISABLE|DISABLE_TELEMETRY|CLAUDE_CODE_USE_BEDROCK"

# Anular su definición y reintentar
unset DISABLE_TELEMETRY
unset CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC

# Depurar en modo verbose
claude remote-control --verbose
```

### 3.2 Diagnóstico cuando la política de la organización lo deshabilita

Si eres usuario de Team o Enterprise y ves el mensaje `"disabled by your organization's policy"`, comprueba estos pasos en orden:

1. Ejecuta `/status` para verificar el método de inicio de sesión y el tipo de suscripción
2. Confirma que no te estás autenticando mediante API Key (Remote Control exige OAuth con `claude.ai`)
3. Pide a un administrador que active el interruptor de Remote Control en `claude.ai/admin-settings/claude-code`

Si el administrador ve el interruptor deshabilitado (en gris), significa que la organización tiene configuradas políticas de retención de datos o cumplimiento normativo incompatibles con Remote Control, por lo que deberá contactar con el soporte de Anthropic.

### 3.3 Cómo elegir entre modo servidor y modo interactivo

- **Modo servidor para tareas prolongadas**: `claude remote-control` corre como un proceso independiente, ofrece mayor estabilidad y, combinado con `--spawn worktree`, evita conflictos de archivos cuando varias personas colaboran
- **Modo interactivo para alternar entre uso local y remoto**: `claude --rc` permite escribir en local y controlar en remoto al mismo tiempo; es más flexible, pero la terminal debe permanecer abierta

Ten en cuenta dos limitaciones prácticas: si cierras la terminal, la sesión finaliza; si la red se interrumpe durante más de aproximadamente 10 minutos, la sesión caduca por tiempo de espera.

---

## 4. Preguntas frecuentes

**P: ¿Remote Control admite autenticación con API Key?**

R: No. Debes iniciar sesión con una cuenta de `claude.ai` (OAuth). Si tienes definida la variable de entorno `ANTHROPIC_API_KEY`, primero debes desactivarla (`unset`).

**P: ¿Puedo abrir varias sesiones remotas al mismo tiempo?**

R: En modo interactivo, cada instancia de Claude Code admite solo una sesión remota. Si necesitas varias sesiones concurrentes, utiliza el modo servidor junto con el parámetro `--spawn`.

**P: ¿Se desconecta la sesión si el equipo entra en suspensión?**

R: Al volver a estar en línea, se reconecta automáticamente. Sin embargo, si la desconexión de red supera aproximadamente los 10 minutos, la sesión expira y se cierra, por lo que tendrás que reiniciarla.

**P: ¿Cuál es la diferencia entre Remote Control y Dispatch?**

R: Dispatch envía mensajes desde el teléfono para lanzar tareas nuevas, mientras que Remote Control controla directamente una sesión que ya está en ejecución. En resumen: Dispatch sirve para «delegar tareas» y Remote Control para «conducir en remoto».

---

## 5. Cómo elegir el método adecuado

Claude Code ofrece varias formas de seguir trabajando cuando no estás frente a la terminal; elige la que mejor encaje con tu necesidad:

| Método | Cómo se activa | Dónde se ejecuta Claude | Complejidad de configuración | Caso de uso |
|------|----------|-----------------|------------|----------|
| **Dispatch** | Enviando un mensaje de tarea desde la aplicación móvil de Claude | Tu equipo (Desktop) | Requiere vincular la aplicación móvil con Desktop | Delegar tareas cuando estás fuera; la configuración más sencilla |
| **Remote Control** | Controlando una sesión en ejecución desde `claude.ai/code` o la aplicación móvil de Claude | Tu equipo (CLI o VS Code) | Ejecutar `claude remote-control` | Manejar trabajo en curso desde otro dispositivo |
| **Channels** | Enviando eventos desde apps de mensajería como Telegram o Discord, o desde tu propio servidor | Tu equipo (CLI) | Instalar un plugin de channel o desarrollar uno propio | Responder a eventos externos, como fallos de CI o mensajes de chat |
| **Slack** | Mencionando `@Claude` en un canal del equipo | Nube de Anthropic | Instalar la app de Slack y habilitar Claude Code on the web | Realizar PR y revisiones de código desde el chat del equipo |
| **Scheduled tasks** | Definiendo una programación periódica | CLI, Desktop o nube | Elegir la frecuencia | Automatizaciones rutinarias, como revisiones diarias de código |

**Guía rápida de elección:**
- Quieres continuar la sesión actual desde el teléfono → Remote Control
- Quieres asignar una tarea nueva mientras estás fuera → Dispatch
- Quieres reaccionar a eventos externos (por ejemplo, fallos de CI) → Channels
- Quieres usarlo dentro de Slack → Integración con Slack
- Quieres ejecuciones automáticas programadas → Scheduled tasks

---

## 6. Resumen

Remote Control te permite manejar a distancia tu sesión local de Claude Code desde el teléfono o el navegador. La sesión se ejecuta siempre en tu equipo local, conservando intactos tu sistema de archivos, tus servidores MCP y la configuración del proyecto. Para tareas prolongadas se recomienda el modo servidor, y para alternar entre terminal y control remoto, el modo interactivo.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Claude Code en la web](/es/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/)
- Siguiente: [Lectura a fondo de la documentación oficial: Claude Code GitHub Actions](/es/2026/03/09/ai-tools/official-docs/github-actions/)

---

*Artículo basado en la lectura a fondo de [Continúa sesiones locales desde cualquier dispositivo con Remote Control](https://code.claude.com/docs/es/remote-control)*

*Última actualización: 2026-03-31*
