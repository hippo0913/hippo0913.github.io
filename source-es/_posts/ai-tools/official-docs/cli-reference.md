---
title: "Lectura a fondo de la documentación oficial: Referencia de la CLI"
date: 2026-03-04 23:00:00
updated: 2026-04-09 01:00:00
tags:
  - Claude Code
  - Skills y Plugins
categories: [Herramientas de IA]
series: claude-code
series_index: 25
description: "Referencia completa de la herramienta de línea de comandos de Claude Code: abarca todos los comandos, el uso de más de 40 banderas y experiencia práctica en integración CI/CD, modo de impresión y control de permisos de herramientas."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-CN/cli-reference
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code.

---

## 1. Qué es esta función

La CLI (Command Line Interface, interfaz de línea de comandos) es el punto de entrada principal de Claude Code. Iniciar una conversación, ejecutar consultas puntuales, integrarlo en scripts de CI/CD o gestionar la autenticación de tu cuenta: todo pasa por ella.

En pocas palabras, la referencia de la CLI es el «diccionario de comandos» de Claude Code. Entrar al chat interactivo con `claude`, invocarlo desde un script con `claude -p "query"` o iniciar sesión con `claude auth login` son todas funciones de esta misma interfaz. En esta lectura a fondo organizamos los 16 comandos y las más de 40 banderas de la documentación oficial para que encuentres rápidamente el comando que necesitas.

<!-- more -->

---

## 2. Lectura a fondo de la guía oficial

### 2.1 Vista general de los comandos principales

La documentación oficial ofrece 16 comandos que cubren gestión de sesiones, autenticación, plugins, control remoto y más:

| Comando | Descripción | Ejemplo |
| --- | --- | --- |
| `claude` | Inicia una sesión interactiva | `claude` |
| `claude "query"` | Inicia una sesión interactiva con un prompt inicial | `claude "explain this project"` |
| `claude -p "query"` | Consulta no interactiva; termina al completar la ejecución | `claude -p "explain this function"` |
| `cat file \| claude -p "query"` | Entrada por tubería (pipe) para procesar el contenido de un archivo | `cat logs.txt \| claude -p "explain"` |
| `claude -c` | Continúa la conversación más reciente en el directorio actual | `claude -c` |
| `claude -c -p "query"` | Continúa la conversación mediante el SDK en modo no interactivo | `claude -c -p "Check for type errors"` |
| `claude -r "<session>" "query"` | Reanuda una sesión por ID o nombre | `claude -r "auth-refactor" "Finish this PR"` |
| `claude update` | Actualiza a la versión más reciente | `claude update` |
| `claude auth login` | Inicia sesión en tu cuenta. `--email` rellena previamente el correo, `--sso` fuerza la autenticación SSO y `--console` factura por uso de API mediante Anthropic Console | `claude auth login --console` |
| `claude auth logout` | Cierra la sesión de la cuenta | `claude auth logout` |
| `claude auth status` | Muestra el estado de autenticación (JSON); devuelve código de salida 0 si hay sesión activa y 1 en caso contrario | `claude auth status` |
| `claude agents` | Lista los Subagents configurados | `claude agents` |
| `claude auto-mode defaults` | Imprime las reglas integradas del clasificador de auto mode (JSON). Usa `claude auto-mode config` para ver la configuración efectiva tras aplicar settings | `claude auto-mode defaults > rules.json` |
| `claude mcp` | Configura servidores MCP | Consulta la documentación de MCP |
| `claude plugin` | Gestiona plugins (alias `plugins`) | `claude plugin install xxx@marketplace` |
| `claude remote-control` | Inicia un servidor de control remoto para controlarlo desde claude.ai | `claude remote-control --name "My Project"` |

**Las cinco formas más habituales de iniciar Claude Code:**

```bash
# 1. 直接交互
claude

# 2. 带问题启动，直奔主题
claude "帮我分析项目架构"

# 3. 非交互式，脚本用
claude -p "列出所有 TypeScript 文件"

# 4. 继续上次对话
claude -c

# 5. 按名称恢复特定会话
claude -r "auth-refactor" "继续完成认证模块"
```

### 2.2 Modo de impresión (Print Mode)

`-p` / `--print` ejecuta la consulta a través del SDK y finaliza inmediatamente. Es la bandera esencial del modo no interactivo, ideal para scripts y pipelines de CI/CD:

```bash
# 纯文本输出
claude -p "解释这个函数"

# JSON 输出，方便 jq 解析
claude -p "分析代码结构" --output-format json

# 流式 JSON，适合实时处理
claude -p "生成代码" --output-format stream-json

# 限制轮次防止跑飞
claude -p --max-turns 5 "重构这个模块"

# 设预算上限（美元）
claude -p --max-budget-usd 2.00 "review this code"
```

**Comparativa de formatos de salida:**

| Formato | Uso | Características |
| --- | --- | --- |
| `text` | Visualización directa en terminal | Legible para humanos |
| `json` | Análisis programático | Estructurado; fácil de extraer con `jq` |
| `stream-json` | Procesamiento en tiempo real | Procesa a medida que se genera; ideal para salidas largas |
| `--json-schema` | Restringe la salida según un JSON Schema | Garantiza que el formato cumpla estrictamente el esquema (solo en print mode) |

### 2.3 Banderas del prompt del sistema

Cuatro banderas controlan el prompt del sistema de Claude, divididas en dos categorías: «reemplazar» y «añadir»:

| Bandera | Comportamiento |
| --- | --- |
| `--system-prompt` | Reemplaza por completo el prompt predeterminado |
| `--system-prompt-file` | Carga el prompt desde un archivo y reemplaza el predeterminado |
| `--append-system-prompt` | Añade instrucciones al final del prompt predeterminado |
| `--append-system-prompt-file` | Carga contenido desde un archivo y lo añade al final |

**Reglas clave:** las cuatro banderas funcionan tanto en modo interactivo como no interactivo. `--system-prompt` y `--system-prompt-file` son mutuamente excluyentes, mientras que las banderas de adición pueden combinarse con las de reemplazo. En la mayoría de los escenarios basta con añadir contenido, ya que así se conservan las capacidades integradas de Claude Code. Recurrir al reemplazo completo solo conviene cuando necesitas control absoluto sobre el prompt del sistema.

```bash
# 追加自定义规则（推荐）
claude --append-system-prompt "Always use TypeScript strict mode"

# 从文件加载额外规则
claude --append-system-prompt-file ./coding-style.txt

# 完全替换（慎用，会丢掉内置功能）
claude --system-prompt "You are a Python expert"
```

### 2.4 Control de permisos de herramientas

`--allowedTools` y `--disallowedTools` permiten controlar de forma granular qué herramientas puede usar Claude:

```bash
# 预授权 git 操作，免确认
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read"

# 禁止编辑文件（只读审查场景）
claude --disallowedTools "Edit" "Write"
```

Los nombres de herramientas admiten coincidencia por patrones: `"Bash(git log *)"` coincide con todos los comandos que comienzan por `git log`.

**Diferencia respecto a `--tools`:**

| Bandera | Efecto |
| --- | --- |
| `--allowedTools` | Preautoriza herramientas sin pedir confirmación, manteniendo el resto disponibles |
| `--disallowedTools` | Elimina herramientas del contexto del modelo; quedan totalmente inaccesibles |
| `--tools` | Limita el conjunto de herramientas disponibles: `""` deshabilita todas y `"default"` habilita todas |

### 2.5 Nuevas banderas prácticas

La documentación oficial ha incorporado recientemente un conjunto de banderas muy útiles que merece la pena conocer:

| Bandera | Descripción | Escenario típico |
| --- | --- | --- |
| `--from-pr <PR>` | Reanuda la sesión asociada a una Pull Request de GitHub | Recuperar contexto durante la revisión de un PR |
| `--worktree`, `-w` | Inicia en un git worktree aislado | Desarrollo paralelo sin contaminar la rama principal |
| `--fallback-model` | Cambia automáticamente a un modelo de respaldo si el predeterminado está sobrecargado | Evitar puntos únicos de fallo en CI |
| `--init` | Ejecuta los Hooks de inicialización y entra en modo interactivo | Configuración inicial del proyecto |
| `--init-only` | Ejecuta únicamente los Hooks de inicialización y sale | Fase de preparación en CI |
| `--maintenance` | Ejecuta los Hooks de mantenimiento y sale | Tareas periódicas de limpieza |
| `--session-id` | Especifica el UUID de la sesión | Control preciso del seguimiento de sesiones |
| `--mcp-config` | Carga la configuración de MCP desde un archivo JSON | Inyectar servidores MCP en CI |
| `--strict-mcp-config` | Usa solo los MCP definidos en `--mcp-config` e ignora el resto | Entornos con aislamiento de seguridad |
| `--enable-auto-mode` | Desbloquea auto mode (requiere plan Team) | Ejecución automática de tareas complejas |
| `--teammate-mode` | Configura el modo de visualización del equipo de agentes | Colaboración multiagente |
| `--plugin-dir` | Carga plugins desde un directorio específico | Probar plugins desarrollados localmente |
| `--permission-prompt-tool` | Designa una herramienta MCP para gestionar las solicitudes de permisos | Gestión de permisos en modo no interactivo |
| `--no-session-persistence` | Deshabilita la persistencia de sesiones | Escenarios sensibles sin dejar rastro |
| `--bare` | Modo mínimo: omite Hooks, Skills, plugins, MCP, auto memory y CLAUDE.md; conserva solo Bash y lectura/escritura de archivos, y define la variable de entorno `CLAUDE_CODE_SIMPLE` | Invocación rápida desde scripts |
| `--effort` | Define el nivel de esfuerzo: `low`/`medium`/`high`/`max` | Controlar la profundidad de razonamiento |
| `--model` | Especifica el modelo mediante alias (`sonnet`/`opus`) o nombre completo | Cambiar de modelo |
| `--agent` | Ejecuta con un agente concreto (sobrescribe la opción de agente en settings) | Agentes personalizados |
| `--agents` | Define Subagents dinámicamente mediante JSON | Crear Subagents temporales |
| `--remote` | Crea una sesión web remota en claude.ai | Colaboración remota |
| `--teleport` | Trae una sesión web de claude.ai de vuelta al terminal local | Continuar localmente una sesión remota |
| `--fork-session` | Crea un nuevo ID de sesión al reanudar (junto con `--resume`/`--continue`) | Bifurcar una sesión |
| `--debug` | Activa el modo de depuración con filtrado por categorías (p. ej., `"api,mcp"`) | Diagnóstico de incidencias |
| `--debug-file <path>` | Escribe los registros (logs) de depuración en un archivo específico | Recolección de logs |
| `--chrome` / `--no-chrome` | Habilita o deshabilita la integración con el navegador Chrome | Automatización web |
| `--json-schema` | Restringe el formato de salida con un JSON Schema (solo en print mode) | Salida estructurada |
| `--tmux` | Crea una sesión de tmux para el worktree (requiere `--worktree`) | Desarrollo en paralelo |
| `--settings` | Carga un archivo o cadena JSON adicional de settings | Configuración temporal |
| `--setting-sources` | Indica los orígenes de settings a cargar (`user`/`project`/`local`) | Aislamiento de configuración |
| `--input-format` | Define el formato de entrada (`text`/`stream-json`), solo en print mode | Integración programática |
| `--include-hook-events` | Incluye los eventos del ciclo de vida de los Hooks en la salida en streaming | Depuración de Hooks |
| `--disable-slash-commands` | Deshabilita todos los Skills y comandos slash | Entorno minimalista |
| `--permission-mode` | Inicia en un modo de permisos específico (`default`/`acceptEdits`/`plan`/`auto`/`dontAsk`/`bypassPermissions`) | Control fino de permisos |
| `--allow-dangerously-skip-permissions` | Añade `bypassPermissions` al ciclo de `Shift+Tab` sin activarlo por defecto | Degradación segura de permisos |
| `--betas` | Especifica cabeceras beta para las peticiones de API (solo usuarios con API key) | Funciones experimentales |
| `--channels` | Especifica los canales MCP a escuchar para notificaciones (vista previa de investigación) | Notificaciones de plugins |
| `--ide` | Se conecta automáticamente al IDE al iniciar | Integración con IDE |

**Ejemplo de desarrollo aislado con worktree:**

```bash
# 在隔离的 worktree 中启动，不影响当前工作区
claude -w feature-auth

# worktree 位于 <repo>/.claude/worktrees/feature-auth
```

---

## 3. Experiencia práctica de hippo

> 💬 hippo: Estos son algunos problemas reales que me encontré en el uso práctico:

### 3.1 Tres obstáculos en CI/CD

Al integrar Claude Code en GitHub Actions, tropecé con tres problemas habituales:

**Obstáculo 1: bloqueo por modo interactivo.** Si el script ejecuta directamente `claude "query"`, entra en modo interactivo, el job de CI nunca recibe una salida y termina fallando por timeout.

**Obstáculo 2: solicitudes de confirmación de permisos.** Cada acción solicita aprobación interactiva; como nadie puede confirmar en CI, el pipeline queda colgado.

**Obstáculo 3: salida difícil de analizar.** La salida predeterminada es texto plano pensado para humanos; procesarla con `grep` desde scripts resulta frágil y propenso a romperse.

### 3.2 Mi plantilla de comandos apta para CI

Para resolver estos tres puntos, preparé una plantilla específica para CI:

```bash
# CI/CD 专用模板
claude -p \
  --output-format json \
  --max-turns 3 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  "检查代码质量，输出 JSON 报告"
```

Explicación línea por línea:
- `-p`: modo no interactivo; termina al completar la tarea sin bloquear el proceso
- `--output-format json`: salida en JSON, lista para procesar con `jq`
- `--max-turns 3`: límite de 3 turnos para evitar que la IA se desvíe y consuma tokens innecesarios
- `--max-budget-usd 5.00`: tope de presupuesto de 5 dólares como red de seguridad
- `--allowedTools`: preautoriza operaciones de solo lectura para omitir las confirmaciones

**Para escenarios con aislamiento más estricto, usa bare mode:**

```bash
# bare mode：跳过 hooks、skills、plugins、MCP、auto memory、CLAUDE.md，只保留 Bash/文件读/文件写
claude --bare -p --max-turns 1 "生成 commit message"
```

### 3.3 El truco de `auth status` en scripts

El código de salida de `claude auth status` es ideal para comprobaciones previas (preflight checks):

```bash
#!/bin/bash
# CI 脚本开头检查登录状态
if ! claude auth status --text; then
  echo "ERROR: 未登录 Claude Code，请配置 API Key"
  exit 1
fi

# 登录正常，继续执行
claude -p "review this PR" --output-format json
```

### 3.4 Mis recomendaciones

1. **Usa `--dangerously-skip-permissions` únicamente dentro de Docker o CI.** Nunca lo actives en desarrollo local: si borra un archivo por error, no habrá vuelta atrás. Si solo quieres reducir las confirmaciones, preautorizar con `--allowedTools` es mucho más seguro.
2. **Usa `--bare` para acelerar las llamadas desde scripts.** En automatizaciones donde no necesitas Hooks, plugins ni MCP, `--bare` omite su carga y acelera el arranque.
3. **`--verbose` es tu mejor aliado para depurar.** Actívalo durante el desarrollo para inspeccionar el proceso completo de razonamiento y el detalle de cada invocación de herramientas.
4. **Nombra tus sesiones con `-n`.** Adopta el hábito de ponerles nombre, por ejemplo `claude -n "feature-auth-work"`, para poder retomarlas después con `claude -r "feature-auth-work"`.

---

## 4. Preguntas frecuentes

**P: ¿Cuál es la diferencia entre `claude -c` y `claude --continue`?**
R: Ninguna: `-c` es simplemente la forma corta de `--continue`; ambos cargan la conversación más reciente del directorio actual.

**P: ¿Cómo obtengo una salida estructurada dentro de un script?**
R: Combina `--output-format json` con `jq`:

```bash
claude -p "分析代码" --output-format json | jq '.result'
```

**P: ¿Cuándo usar `--dangerously-skip-permissions` frente a `--allowedTools`?**
R: Prioriza siempre `--allowedTools`. Solo preautoriza las herramientas que indiques explícitamente y mantiene la confirmación para el resto. `--dangerously-skip-permissions` desactiva todas las comprobaciones de permisos y debe reservarse exclusivamente para entornos completamente aislados (contenedores Docker o runners de CI).

**P: ¿Cómo inyecto una configuración de MCP en CI?**
R: Especifica el archivo JSON con `--mcp-config` y combínalo con `--strict-mcp-config` para ignorar cualquier otra configuración de MCP:

```bash
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

**P: ¿Qué hago si la sobrecarga del modelo provoca fallos en CI?**
R: Configura un modelo de respaldo con `--fallback-model`:

```bash
claude -p --fallback-model sonnet "review this code"
```

**P: ¿Qué limitaciones tiene la bandera `--effort`?**
R: El nivel `max` solo está disponible para el modelo Opus 4.6. Además, esta bandera aplica únicamente a la sesión actual y no persiste.

**P: ¿Qué requisitos previos tiene `--enable-auto-mode`?**
R: Requiere un plan Team, Enterprise o de API, y utilizar el modelo Claude Sonnet 4.6 u Opus 4.6.

**P: ¿Para qué sirven `--remote` y `--teleport`?**
R: `--remote` crea una sesión web remota en claude.ai, ideal para colaborar a distancia. `--teleport` hace lo contrario: trae una sesión web de claude.ai de vuelta a tu terminal local para continuar trabajando en ella.

**P: ¿Cómo consigo una salida JSON con un formato estricto?**
R: Usa `--json-schema` para definir un JSON Schema y garantizar que la salida cumpla estrictamente la estructura esperada (disponible solo en print mode):

```bash
claude -p --json-schema '{"type":"object","properties":{"summary":{"type":"string"}}}' "总结这段代码"
```

---

## 5. Resumen

La CLI es el punto de entrada universal de Claude Code. Al dominar sus comandos y banderas clave podrás:
- Gestionar sesiones con eficiencia (`-c` continuar, `-r` reanudar, `-n` nombrar, `--fork-session` bifurcar)
- Integrarlo en scripts de automatización (`-p` modo de impresión, `--bare` modo mínimo, `--output-format json`, `--json-schema` salida estructurada)
- Controlar permisos con precisión (`--allowedTools` preautorizar, `--disallowedTools` deshabilitar, `--permission-mode` modo de permisos)
- Ejecutarlo de forma estable en CI (`--max-turns` límite de turnos, `--max-budget-usd` límite de presupuesto, `--fallback-model` respaldo, `--model` selección de modelo)
- Trabajar en entornos aislados (`-w` worktree, `--tmux` sesión tmux, `--strict-mcp-config`)
- Colaborar de forma remota (`--remote` sesión remota, `--teleport` retomar en local, `--remote-control` control remoto)

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Solución de problemas](/es/2026/03/05/ai-tools/official-docs/troubleshooting/)
- Siguiente: [Lectura a fondo de la documentación oficial: Extender Claude Code](/es/2026/03/03/ai-tools/official-docs/features-overview/)

---

*Artículo basado en la lectura a fondo de [CLI Reference - Claude Code Docs](https://code.claude.com/docs/zh-CN/cli-reference)*

*Última actualización: 2026-04-09*
