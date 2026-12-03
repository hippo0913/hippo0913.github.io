---
title: "Cómo aprovechar Claude Code al máximo: mis mejores prácticas"
date: 2026-03-12 19:50:00
updated: 2026-03-12 19:48:00
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories:
  - Herramientas de IA
series: claude-code
series_index: 1
description: "Guía práctica de uso de Claude Code que combina las mejores prácticas oficiales con problemas reales resueltos. Desde el modelo mental hasta la esencia y el árbol de decisión de las seis herramientas clave (CLAUDE.md, Skills, Hooks, Subagents, MCP y Plugins), con la estructura completa del proyecto y el SOP."
cover: /img/covers/claude-workflow.webp
---

> Este artículo reúne una metodología de uso de Claude Code que fui construyendo tras múltiples iteraciones y conversaciones con Claude mientras desarrollaba mi blog personal. Combina las mejores prácticas oficiales con problemas reales resueltos en el camino.
> No es un manual de referencia cerrado de una sola vez, sino un registro vivo que evoluciona junto con mi práctica diaria.

---

## Cómo leer este artículo

| Tu situación | Dónde enfocar la lectura |
|---------|---------|
| Recién empiezas con Claude Code | Secciones 1 → 5, con eso basta |
| Llevas un tiempo usándolo y quieres profundizar | Céntrate en la sección 4 (Skills) y la sección 5 (Hooks) |
| Quieres planificar un proyecto complejo | Secciones 6 → 8 |
| Consulta rápida sobre «qué herramienta usar» | Salta al árbol de decisión de la sección 2 |

---

<!-- more -->

## 1. Empieza con el modelo mental correcto

Muchas personas, la primera vez que usan Claude Code, lo tratan como «una herramienta de autocompletado de código más inteligente».
Esa idea es errónea y te impedirá sacarle verdadero partido.

**El enfoque correcto es este: Claude Code es un colaborador de IA que vive dentro de tu terminal.**

Lo que puede hacer va mucho más allá de escribir código:
- Comprender la estructura y la lógica de todo tu proyecto
- Escribir sus propios scripts, ejecutar comandos y revisar los resultados
- Depurar y corregir errores por su cuenta cuando algo falla
- Pasar contexto entre múltiples tareas y coordinar el trabajo en pasos sucesivos

Por eso, tu relación con él no es de «yo pregunto y él responde», sino de **«tú defines los requisitos, él los ejecuta y tú validas los hitos clave»**.

---

## 2. La esencia de las seis herramientas y su árbol de decisión

Claude Code ofrece seis mecanismos de extensión.

**La distinción más importante de todas:**

> `CLAUDE.md` y los Hooks son **deterministas**: se ejecutan siempre, sin excepciones.
> Los Skills y los Agents son **probabilistas**: Claude decide según su propio criterio cuándo invocarlos.
> Esta diferencia define todas las decisiones de arquitectura.

| Herramienta | Esencia | Mecanismo de activación | Determinismo |
|------|------|---------|--------|
| **CLAUDE.md** | Memoria permanente del proyecto | Se lee automáticamente en cada inicio | ✅ Determinista |
| **Skills** | Manuales especializados de carga bajo demanda | Coincidencia automática o `/comando` | ⚡ Probabilista |
| **Hooks** | Guardrails obligatorios dirigidos por eventos | Se disparan automáticamente ante eventos específicos | ✅ Determinista |
| **Subagents** | Trabajadores dedicados con contexto aislado | Delegados por el agente principal | ⚡ Probabilista |
| **MCP** | Conector estándar hacia el mundo exterior | Al invocar herramientas | ✅ Determinista |
| **Plugins** | Formato de empaquetado y distribución de lo anterior | Activo tras la instalación | - |

### Árbol de decisión para elegir herramienta

Ante un nuevo requisito, hazte estas preguntas en este orden:

```text
这个需求需要 Claude 记住，每次 session 都生效？
    ├── 是 → 写进 CLAUDE.md
    └── 否 ↓

这是一条"必须执行"的强制规则（安全/质量门禁）？
    ├── 是 → 用 Hook（确定性保障）
    └── 否 ↓

这是一个重复执行的流程或操作手册？
    ├── 是，我来决定何时触发 → 手动触发的 Skill（/命令）
    ├── 是，Claude 判断场景自动触发 → 自动触发的 Skill
    └── 否 ↓

这个任务需要独立的上下文，或者要并行执行？
    ├── 是 → Subagent
    └── 否 → 直接在主 session 里做，不需要特殊工具

另外：需要访问外部服务（搜索/Notion/数据库）？→ MCP
     需要跨项目复用一套配置？→ Plugin
```

**Resumen rápido para memorizar:**
- Memoria permanente → `CLAUDE.md`
- Cumplimiento obligatorio → Hook
- Flujo reutilizable → Skill
- Contexto aislado → Subagent
- Servicios externos → MCP

---

## 3. CLAUDE.md: memoria permanente del proyecto

Cada vez que arranca Claude Code, lee el archivo `CLAUDE.md` en la raíz del proyecto.
Es el **acuerdo permanente** entre tú y él: lo escribes una vez y se aplica en cada sesión.

### Tres niveles de contenido

Un buen `CLAUDE.md` cubre tres niveles; si falta cualquiera de ellos, terminarás corrigiendo a Claude manualmente al inicio de cada sesión:

**Nivel 1: el mapa** (para que Claude sepa cómo es el proyecto)
```markdown
Hexo 博客，Butterfly 主题，部署在 GitHub Pages。
文章在 source/_posts/，主题配置在 _config.butterfly.yml。
```

**Nivel 2: la intención** (para que Claude entienda por qué está diseñado así)
```markdown
所有主题修改必须写在 _config.butterfly.yml 里，
不能直接改 node_modules 里的主题文件，升级主题会覆盖。
```

**Nivel 3: el manual operativo** (para indicarle a Claude cómo ejecutar las tareas)
```markdown
本地预览：hexo clean && hexo server
发布：git push（触发 GitHub Actions，执行前必须告知我）
```

### Cinco secciones estándar

```markdown
# 项目名 - Claude 指引

## Critical Rules（必须遵守）
- 所有主题修改写在 _config.butterfly.yml，不要动 node_modules
- git push 前必须等待我确认
- 一次只做一件事，完成并确认后再继续

## 项目概览
- 技术栈：Hexo + Butterfly 主题，部署在 GitHub Pages
- 关键目录：source/_posts/（文章），_config.butterfly.yml（主题配置）
- 数据流：本地写作 → hexo build → GitHub Actions → GitHub Pages

## 工作方式
- 本地预览：hexo clean && hexo server
- 发布：git push
- 新建文章：hexo new "标题"

## Claude 常犯的错误
- 错误：修改 node_modules 里的文件
  正确：所有配置改 _config.butterfly.yml
- 错误：假设文章已发布，直接去验证线上效果
  正确：先本地 hexo server 预览，确认后再 push

## 详细文档（按需读取）
- 写作规范：.claude/docs/writing-style.md（写文章时读取）
- Hexo 约定：.claude/docs/hexo-conventions.md（改配置时读取）
```

### Mantenlo breve: menos de 200 líneas

Diversos estudios muestran que la atención de los LLM de frontera empieza a degradarse de forma uniforme a partir de las 150–200 instrucciones, y el propio prompt de sistema de Claude Code ya ocupa unos 50 espacios de instrucciones.
En la práctica, solo te quedan entre 100 y 150 espacios disponibles.

**Cada línea de `CLAUDE.md` compite con todas las demás por la atención de Claude.**

❌ Antipatrón: un `CLAUDE.md` de 700 líneas donde metes absolutamente todo.
✅ Enfoque correcto: mantener las reglas principales en ≤200 líneas, mover los detalles a `.claude/docs/` y escribir en `CLAUDE.md` únicamente cuándo debe consultar cada documento.

### Cómo iterar sobre CLAUDE.md

`CLAUDE.md` no se redacta una sola vez y queda congelado; evoluciona de forma continua con el uso.

**Cuándo añadir una regla:**
Cuando Claude cometa el mismo tipo de error más de una vez, incorpórala.

**Cómo redactar reglas que realmente funcionen:**

❌ Solo prohibir, sin ofrecer alternativa:
```markdown
永远不要直接调用 generate()
```
Esto genera un problema: cuando Claude se encuentra en un caso en el que sí necesita generar algo, se queda bloqueado sin saber qué hacer.

✅ Prohibición + alternativa concreta:
```markdown
不要直接调用 generate()，改用 generate_with_system()，
它会自动注入系统提示，签名相同，直接替换即可。
```

**Cuándo mover una regla a un Skill:**
Si una regla solo aplica en un escenario específico (por ejemplo, «al escribir un artículo»), no conviene dejarla en `CLAUDE.md` contaminando el contexto de todas las demás tareas: muévela al Skill correspondiente.

**Cómo comprobar si las reglas se cumplen:**
Observa cómo ejecuta Claude las tareas. Si notas que no está siguiendo una regla, revisa primero si es demasiado ambigua o si quedó enterrada entre decenas de otras reglas, en lugar de añadir aún más instrucciones. Muchas veces, simplificar `CLAUDE.md` es mucho más efectivo que ampliarlo.

### Los tres niveles jerárquicos de CLAUDE.md

```text
~/.claude/CLAUDE.md          ← 用户级：跨所有项目生效（个人偏好、工作风格）
项目根目录/CLAUDE.md          ← 项目级：当前项目生效（最常用）
src/CLAUDE.md                ← 子目录级：只在该目录生效（大型单体项目用）
```

El nivel de proyecto tiene prioridad sobre el nivel de usuario, y el nivel de subdirectorio tiene prioridad sobre el nivel de proyecto.

---

## 4. Skills: manuales especializados de carga bajo demanda

Los Skills son la herramienta de Claude Code que más fácil resulta usar mal.
Mucha gente empieza diseñando una docena de Skills desde el primer día y luego descubre que mantenerlos cuesta demasiado y aportan poco valor real.

**La forma correcta de usarlos es: trabaja primero sin ellos y extrae un Skill solo cuando detectes repetición.**

> Flujo recomendado por la documentación oficial: completa primero las tareas sin Skills, observa qué contexto repites una y otra vez y qué errores corriges con frecuencia, y solo entonces destila esa experiencia en un Skill.

### Los dos modos de activación de Skills

```yaml
# 手动触发：你输入 /publish 才执行
---
name: publish
description: 发布博客文章到 GitHub Pages
user-invocable: true
disable-model-invocation: true   # 关键！有副作用的操作禁止自动触发
---

# 自动触发：Claude 判断场景匹配时自动加载
---
name: front-matter-check
description: 当 Claude 写或编辑 source/_posts/ 下的 markdown 文件时，
             自动检查 Front Matter 格式和必填字段是否完整
user-invocable: false
---
```

**Sobre `disable-model-invocation: true`:**
En cualquier operación con efectos secundarios (publicar, desplegar, hacer push de código, escribir en bases de datos), este campo es obligatorio. No quieres que Claude decida por su cuenta «ya está listo para publicar» y lo suba directamente.

### Redactar `description`: la precisión es clave

El campo `description` cumple dos funciones simultáneas: explicar al usuario qué hace el Skill e indicarle a Claude cuándo debe activarlo automáticamente.

❌ Descripción ambigua → se dispara con cualquier archivo, incluidos JSON o archivos de configuración:
```yaml
description: "检查内容质量"
```

✅ Descripción precisa → se dispara solo al escribir artículos del blog:
```yaml
description: "当 Claude 写或编辑 source/_posts/ 下的 .md 文件时，
             自动检查 Front Matter 格式和必填字段"
```

❌ Descripción ambigua → se dispara ante cualquier cambio de código:
```yaml
description: "运行测试"
```

✅ Descripción precisa → se dispara únicamente tras modificar el backend:
```yaml
description: "当 Claude 修改了 backend/ 目录下的文件后，
             运行单元测试并报告结果"
```

**Regla práctica:** especificar en `description` el directorio, el tipo de archivo y la acción disparadora hace que la coincidencia de Claude sea mucho más precisa.

### Formato básico de SKILL.md

```markdown
---
name: new-post
description: 创建新的博客文章。当用户说"写一篇文章"或"新建文章"时调用。
user-invocable: true
disable-model-invocation: false
---

# 新建文章

## 执行步骤
1. 询问文章标题和主题
2. 列出文章大纲，等待确认
3. 创建文件：`hexo new "标题"`
4. 按大纲写内容
5. 本地预览验证：`hexo server`
6. 等待用户确认后再提交

## Front Matter 模板
---
title: 文章标题
date: YYYY-MM-DD HH:mm:ss
tags: [标签1, 标签2]
categories: [分类]
description: 100字以内摘要
---

## 写作规范
（详细规范见 .claude/docs/writing-style.md）
```

### Estructura de archivos de Skills

```text
.claude/skills/
  new-post/SKILL.md            # 写新文章（手动触发）
  publish/SKILL.md             # 发布（手动触发，禁止自动）
  front-matter-check/SKILL.md  # Front Matter 检查（自动触发）

~/.claude/skills/              # 全局 Skills，跨所有项目生效
  code-review/SKILL.md
```

---

## 5. Hooks: guardrails deterministas de calidad

Los Hooks son la función más subestimada de Claude Code y, al mismo tiempo, la que más vale la pena configurar.

**Los Skills son sugerencias que Claude puede pasar por alto. Los Hooks son barreras físicas que se ejecutan el 100 % de las veces.**

> Las pruebas lo demuestran: escribir «nunca ejecutes `rm -rf`» en `CLAUDE.md` logra una tasa de cumplimiento cercana al 70 %.
> Interceptarlo con un Hook garantiza el 100 %. Para reglas de seguridad, el determinismo siempre vence a la probabilidad.

### Cómo funcionan los Hooks

Los Hooks se ejecutan en momentos clave de las operaciones de Claude Code y cubren 26 eventos del ciclo de vida; los tres más habituales son:
- **PreToolUse**: antes de ejecutar una herramienta (puede bloquear la ejecución)
- **PostToolUse**: después de ejecutar una herramienta (para registros y notificaciones)
- **Notification**: cuando Claude necesita avisarte de algo

Los scripts se comunican mediante su código de salida:
- `exit 0`: todo correcto, continuar
- `exit 2`: **bloqueo**; Claude recibe el motivo e intenta un enfoque alternativo
- Otros códigos: advertencia; la ejecución continúa mostrando el mensaje de retorno

### ¿Hook o Skill?

| Escenario | Usar Hook | Usar Skill |
|------|---------|---------|
| Reglas de seguridad (imposibles de eludir) | ✅ | ❌ |
| Pruebas obligatorias antes del commit | ✅ | ❌ |
| Revisión de guía de estilo de redacción | ❌ | ✅ |
| Definición del flujo de publicación | ❌ | ✅ (aunque el punto de activación puede apoyarse en un Hook) |

### Hook imprescindible 1: interceptar comandos peligrosos

`.claude/hooks/block-dangerous.sh`:
```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

DANGEROUS_PATTERNS=(
  "rm -rf"
  "git push --force"
  "git push -f"
  "git reset --hard"
  "git clean -fd"
  "DROP TABLE"
)

for pattern in "${DANGEROUS_PATTERNS[@]}"; do
  if echo "$COMMAND" | grep -q "$pattern"; then
    echo "BLOCKED: $COMMAND" >&2
    echo "该命令在危险列表中，已阻止执行。" >&2
    exit 2
  fi
done

exit 0
```

### Hook imprescindible 2: pruebas obligatorias antes del commit

Este Hook resuelve de raíz el problema de «el contexto de pruebas del backend es demasiado largo»:
los detalles del procedimiento de pruebas viven en un Skill como referencia, pero la exigencia obligatoria de que las pruebas pasen antes de hacer commit la garantiza el Hook, sin depender de que Claude lo recuerde.

`.claude/settings.json`:
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
        }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "npm run test || { echo '测试未通过，禁止提交' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

**Principio fundamental:** los Hooks deben validar en el momento de `git commit` (*block-at-submit*), no en cada edición individual de archivo (*block-at-write*).
Deja que Claude complete su plan y realiza la validación unificada en la puerta de verificación final del commit, en lugar de interrumpir constantemente su línea de razonamiento a mitad del camino.

---

## 6. Subagents: trabajadores especializados con contexto aislado

### Escenarios en los que realmente brillan

- Procesar en paralelo múltiples tareas independientes (sin dependencias mutuas)
- Delegar subtareas que requieren búsquedas o lecturas masivas sin contaminar el contexto de la sesión principal
- Usar un modelo más rápido y económico para tareas exploratorias sencillas

### Una idea contraintuitiva muy importante

Mucha gente crea un subagent especializado para cada tipo de tarea, como un «PythonTests subagent» o un «FrontendDev subagent».

**En la mayoría de los casos esto es un error y empeora los resultados.**

> Si creas un subagent exclusivo para `PythonTests`, el agente principal pierde visibilidad sobre el contexto de pruebas y no puede razonar de forma integral sobre el impacto de sus cambios de código. Se ve obligado a invocar al subagent solo para saber cómo verificar su propio trabajo.
> Crees que estás dividiendo responsabilidades, pero en realidad estás levantando silos de información.

**Un enfoque mejor:**
- Documenta el flujo de pruebas en un Skill para que Claude lo lea cuando lo necesite
- Deja que el agente principal use la herramienta integrada `Task(...)` para decidir por sí mismo cuándo delegar subtareas
- No tomes las decisiones de delegación por Claude; deja que él evalúe cuándo conviene hacerlo

### ¿Cuándo vale la pena crear Subagents personalizados?

- Cuando las tareas son completamente independientes y no necesitan el contexto del agente principal
  (por ejemplo, procesar en paralelo 30 páginas de documentación donde cada página es independiente de las demás)
- Cuando necesitas asignar permisos de herramientas distintos a una subtarea
  (por ejemplo, un agente de revisión de código con permisos de solo lectura)
- Cuando la escala de la tarea justifica una configuración dedicada

### Formato de archivo de un Subagent

```yaml
# .claude/agents/doc-processor.md
---
name: doc-processor
description: 处理单个文档页面，转换为博客文章格式。
             当需要批量处理多个 URL 时由主 agent 调用。
tools: Read, Write, Bash
model: haiku     # 简单任务用便宜的模型
---

你是文档处理专员。给你一个 URL，你需要：
1. 获取页面内容
2. 转换为 Hexo 博客文章格式
3. 添加正确的 Front Matter
4. 保存到 source/_posts/claude-code-docs/ 目录
5. 返回：文件路径 + 文章标题 + 是否成功
```

---

## 7. MCP: conectar con el mundo exterior

MCP (Model Context Protocol) es la interfaz estándar para conectar Claude Code con servicios externos.

### ¿Cuándo necesitas realmente MCP?

Solo conéctalo cuando necesites que Claude Code acceda a sistemas externos.
Para la mayoría de los proyectos personales, las herramientas integradas (lectura y escritura de archivos, ejecución de comandos y las funciones nativas `WebSearch` / `WebFetch`) son más que suficientes.

| Necesidad | MCP correspondiente |
|------|---------|
| Depuración en navegador y capturas de pantalla | Chrome DevTools MCP / Playwright MCP |
| Lectura y escritura en Notion | Notion MCP |
| Acceso a bases de datos | MCP de la base de datos correspondiente (PostgreSQL / MySQL, etc.) |
| Consulta de documentación actualizada de bibliotecas | Context7 MCP |

### Cómo configurarlo

Los servidores MCP a nivel de proyecto se configuran de forma unificada en `.mcp.json` en la raíz del proyecto (y a nivel de usuario en `~/.claude.json`; no deben colocarse en `.claude/settings.json`):

```json
// .mcp.json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    }
  }
}
```

También puedes registrarlo directamente desde la CLI con: `claude mcp add context7 -- npx -y @upstash/context7-mcp`.

---

## 8. Plugins: empaquetado para reutilizar entre proyectos

Los Plugins empaquetan Skills + Hooks + MCP en una sola unidad lista para instalar y compartir entre distintos proyectos.

**¿Cuándo necesitas Plugins?**
- Cuando tienes un conjunto de configuraciones que quieres reutilizar en varios proyectos
- Cuando deseas compartir tu flujo de trabajo con tu equipo o con la comunidad

Para un proyecto personal, no hace falta preocuparse por ellos todavía. Domina primero Skills y Hooks.

---

## 9. Gestión de tareas: TASKS.md

### Granularidad de descripción: define el objetivo, no la implementación

❌ Ejemplo incorrecto (dictar la implementación):
```text
用 Python requests 库抓取网页，解析 HTML，提取正文，保存为 md 文件
```

✅ Ejemplo correcto (definir objetivo + restricciones + criterios de aceptación):
```text
目标：把 Claude Code 官方文档所有页面转成博客文章
约束：每次只处理一个页面，进度要持久化保存，避免上下文过长
验收：每篇文章有正确的 Front Matter，hexo server 能正常预览
```

Deja que Claude Code decida qué lenguaje, qué bibliotecas y qué enfoque utilizar para resolverlo.

### Formato de TASKS.md

```markdown
# 任务列表

## Session: claude-code-docs
> 把 Claude Code 官方文档整理成博客系列文章

### Task 1: 获取所有文档页面 URL
- 状态: ✅ 完成
- 产出: state/session-claude-code-docs/task1-output.md
- 目标: 从官方文档索引页提取所有子页面的 URL 列表
- 验收: urls.txt 包含所有页面链接，格式正确

### Task 2: 逐页转换为博客文章
- 状态: 🔄 进行中
- 依赖: Task 1
- 目标: 每个 URL 对应生成一篇 Hexo 博客文章
- 约束: 每次只处理一个页面，进度持久化
- 回溯策略: guided
- 验收: 通过 /front-matter-check skill 验证

--- milestone: 文档抓取完成 → 更新系列大纲，等待确认 ---

### Task 3: 生成系列大纲文章
- 状态: ⏳ 待执行
- 依赖: Task 2
- 目标: 创建一篇索引文章，包含所有已发布文章的链接和简介
- 验收: 所有链接可以正常跳转

--- milestone: 全部完成 → 执行 /publish，等待确认 ---
```

### Criterio de finalización de tareas

- **Tareas ordinarias**: Claude Code verifica el resultado automáticamente y continúa sin interrumpirte
- **Hitos (milestones)**: se detiene, te muestra el resultado y espera tu confirmación antes de seguir

### Marcadores de estado de las tareas

| Marcador | Significado |
|------|------|
| `⏳ Pendiente` | Todavía no ha comenzado |
| `🔄 En progreso` | Claude Code la está ejecutando |
| `✅ Completado` | Ejecutada con éxito |
| `❌ Fallido` | Falló y requiere atención |
| `⏸ Pausado` | A la espera de intervención manual |

---

## 10. Gestión de estado: estructura en dos niveles

```text
state/
  session-项目名/
    manifest.json       ← 轻量：各任务状态、产出路径、关键参数
    task1-output.md     ← 重量：task1 完整输出，按需读取
    task2-output.md     ← task2 读取 task1-output.md 获取上下文
```

Al iniciar, Claude Code solo lee `manifest.json` (muy ligero); únicamente consulta un `taskN-output.md` específico cuando necesita retroceder o investigar un fallo.

**Ejemplo de `manifest.json`:**
```json
{
  "session": "claude-code-docs",
  "tasks": {
    "task1": {
      "status": "completed",
      "output_file": "state/session-claude-code-docs/task1-output.md",
      "key_params": { "total_urls": 32, "urls_file": "scripts/urls.txt" }
    },
    "task2": {
      "status": "in_progress",
      "processed": 10,
      "total": 32
    }
  }
}
```

---

## 11. Retroceso automático: pipelines autorreparables

### Tres estrategias de retroceso

```yaml
回溯策略: full      # 全自动，无限回溯直到成功（简单独立任务）
回溯策略: guided    # 半自动，每次回溯前确认（推荐，复杂项目）
回溯策略: manual    # 手动，失败就停下来等你决定
```

### Flujo típico en modo `guided`

```text
前端（task3）运行，调用后端 API 失败
    ↓
Claude Code 分析错误
    ↓
报告："判断是后端字段类型问题（task2），
       打算修改 backend/models.py，是否继续？[y/n]"
    ↓
你确认
    ↓
task2 自动修复 → 重新测试通过 → task3 继续执行 → 成功
```

### Dos principios de protección

- **Profundidad máxima de retroceso: 2 niveles**. Si supera los 2 niveles, significa que la causa raíz no está clara; se detiene y espera tu intervención.
- **Detección de deriva tras la reparación**: después de cada corrección automática, Claude Code informa qué archivos modificó, por qué lo hizo y si afecta a otras tareas.

---

## 12. Sistema de registros (logs): organizados por sesión

```text
logs/
  sessions/
    session-claude-code-docs.md    ← 该系列所有任务的日志（含回溯记录）
    session-fullstack-project.md
  standalone/
    2026-03-11-fix-login-bug.md    ← 一次性独立任务
```

### Estructura de registro por tarea

```markdown
## Task2: 后端 API 开发

### 📋 计划
- 基于 task1 的 schema，生成 CRUD 接口
- 步骤：读取 schema → 生成接口 → 写测试 → 验证

### ⚙️ 执行记录
- [10:23] 读取 task1-output.md ✅
- [10:25] 运行测试，3 个失败
- [10:26] 修复 bug：字段类型不匹配（int → string）
- [10:27] 测试全部通过 ✅

### ✅ 结果摘要
- 产出：backend/main.py, backend/test_api.py
- 传递给下个任务：API_BASE_URL=http://localhost:8000
```

---

## 13. Gestión del contexto: actúa antes de que se llene

### Señales de que conviene reiniciar

No esperes a que el contexto se desborde para actuar; estas señales indican que es momento de reiniciar:

- Claude empieza a repetir pasos que ya hizo o se contradice con respuestas anteriores
- Notas que está ignorando reglas definidas en `CLAUDE.md`
- `/context` muestra un uso superior al **60–70 %** (no esperes a llegar al 90 %+)
- Acabas de terminar un módulo funcional completo y vas a empezar uno nuevo

### Tres estrategias de reinicio

**`/compact` (evitar en la medida de lo posible)**
Comprime automáticamente el contexto en un proceso opaco donde se pueden perder detalles críticos.

**`/clear` + realinear cambios (reinicio rápido)**
Tras limpiar el contexto, pide a Claude que lea los archivos afectados según `git status` / `git diff` (también puedes configurar un Skill personalizado `/catchup` para dispararlo de una sola vez) para recuperar el contexto rápidamente.
Ideal para tareas relativamente sencillas con cambios concentrados en pocos archivos.

**Reiniciar tras documentar (tareas complejas)**
Haz que Claude guarde el plan y el avance actual en un archivo `.md`, ejecuta `/clear` y deja que la nueva sesión retome el trabajo leyendo ese documento.
Esa es precisamente la razón detrás de diseñar `TASKS.md` + `state/`:
`manifest.json` actúa como un «archivo de progreso» ligero; a la nueva sesión le basta leer `CLAUDE.md` + `TASKS.md` + `manifest.json` para reconstruir el panorama completo.

---

## 14. Estructura completa del proyecto

```text
项目根目录/
├── CLAUDE.md                        # ≤200行，核心规则 + 详细文档的索引
├── TASKS.md                         # 当前任务列表
│
├── .mcp.json                        # 项目级 MCP 配置
├── .claude/
│   ├── settings.json                # Hooks 与权限配置
│   ├── hooks/
│   │   └── block-dangerous.sh       # 危险命令拦截（确定性）
│   ├── skills/
│   │   ├── new-post/SKILL.md        # 写文章（手动触发）
│   │   ├── publish/SKILL.md         # 发布（手动触发，禁止自动）
│   │   └── front-matter-check/      # Front Matter 检查（自动触发）
│   │       SKILL.md
│   └── docs/                        # 渐进式披露的详细文档
│       ├── writing-style.md         # 写作风格（写文章时由 CLAUDE.md 引用）
│       └── hexo-conventions.md      # Hexo 约定（改配置时引用）
│
├── state/                           # 任务状态（两层结构）
│   └── session-xxx/
│       ├── manifest.json
│       └── task1-output.md
│
└── logs/                            # 执行日志（按 session 组织）
    ├── sessions/
    └── standalone/
```

---

## 15. Implementación por fases: no lo construyas todo de golpe

**Fase 1: configura hoy mismo (imprescindible desde el inicio)**
- `CLAUDE.md` (condensado en menos de 200 líneas)
- `.claude/settings.json` + Hook `block-dangerous.sh`
- `TASKS.md` (creando tareas bajo demanda)

**Fase 2: tras un tiempo de uso (crea solo cuando detectes repetición)**
- Skills (observa qué corriges repetidamente a Claude y destílalo después)
- Documentación detallada en `.claude/docs/`
- Hook de pruebas obligatorias antes del commit

**Fase 3: cuando el proyecto crezca en complejidad (añade solo si realmente hace falta)**
- Subagents (cuando necesites ejecutar tareas en paralelo)
- MCP (cuando necesites conectar servicios externos)
- Plugins (cuando necesites reutilizar configuraciones entre proyectos)

---

## 16. Mi SOP personal

**Cada vez que inicio una tarea nueva:**

1. Reviso si `CLAUDE.md` necesita alguna actualización
2. Escribo la tarea en `TASKS.md` (objetivo + restricciones + criterios de aceptación + estrategia de retroceso)
3. Lanzo `claude` y le digo: «Lee `TASKS.md` y comienza por la primera tarea pendiente»
4. Valido los resultados en cada hito y confirmo antes de continuar
5. Al terminar la tarea, reviso los registros (logs) y añado a `CLAUDE.md` los errores que haya cometido Claude

**Cada vez que Claude comete un error:**

1. Error puntual → lo corrijo directamente
2. Error repetido → lo agrego a la sección «Errores frecuentes de Claude» en `CLAUDE.md` (prohibición + alternativa)
3. Problema de flujo en un tipo de tarea recurrente → lo destilo en un Skill

---

## 17. Errores frecuentes

| Error frecuente | Enfoque correcto |
|------|---------|
| Escribir el script por tu cuenta y pedirle a Claude Code que solo lo ejecute | Describe únicamente los requisitos y deja que él decida cómo implementarlo |
| Pensar que cuanto más largo sea `CLAUDE.md`, mejor | Mantenerlo en ≤200 líneas y usar `docs/` para divulgación progresiva de los detalles |
| Diseñar todos los Skills desde el primer día | Úsalo primero y extrae Skills solo cuando detectes repetición |
| Poner las reglas de seguridad en `CLAUDE.md` | Aplícalas de forma obligatoria con Hooks sin depender de la memoria de Claude |
| Desentenderse por completo y dejarlo ejecutarse de principio a fin sin supervisión | Define hitos y valida los puntos clave |
| Empezar desde cero cuando ocurre un error | Aprovecha `state/` y los registros (logs) para reanudar desde el punto de fallo |
| Crear un Subagent dedicado para cada tipo de tarea | Usa Skills + la herramienta integrada `Task` y deja que el agente principal decida cómo delegar |
| Actuar solo cuando el contexto ya está lleno | Haz `/clear` de forma proactiva al ver las señales y guarda el progreso en `manifest.json` |
| Redactar reglas solo como «no hagas X» | Incluye siempre una alternativa; de lo contrario, Claude se bloqueará cuando necesite hacer X |

---

*Este artículo se actualiza de forma continua con nuevos hallazgos de mi uso diario.*
*Última actualización: 2026-03-12*
