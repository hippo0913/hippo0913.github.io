---
title: "Fallos reales con Claude Code: los momentos que me sacaron de quicio"
date: 2026-04-07 10:30:00
updated: 2026-04-07 10:30:00
tags:
  - Claude Code
  - Ingeniería Práctica
categories:
  - Herramientas de IA
series: claude-code-advanced
series_index: 1
description: "6 escenarios reales de fallos al usar Claude Code, cada uno con análisis de causa raíz, configuración preventiva lista para copiar y comandos de rescate. Después de leer esto, podrás evitar la mitad de los tropiezos."
cover: /img/covers/claude-practice.webp
---

Tras varios meses usando Claude Code, me he topado con 6 tipos de fallos recurrentes: borrar archivos por error, modificar el archivo equivocado, filtrar claves, entrar en bucles infinitos, romper tareas por lotes y trabajar en el proyecto incorrecto. Ninguno de estos casos fue un accidente aislado; son patrones que se repiten una y otra vez.

En este artículo reconstruyo cada escenario, analizo su causa raíz y comparto **configuraciones preventivas listas para copiar y aplicar**. El objetivo: que al terminar puedas incorporar estas protecciones directamente en tu proyecto y ahorrarte la mitad de los tropiezos.

<!-- more -->

---

## 1. Fallos en operaciones de archivos: borrar lo que no debía + trabajar en el proyecto equivocado

### Fallo 1: Claude borró algo que no debía tocar

Le pedí a Claude que limpiara los «archivos sin usar» del proyecto y ejecutó `rm -rf` sobre un directorio de configuración. Como el nombre incluía `deprecated`, Claude asumió que se podía eliminar, pero dentro había un archivo de sobrescritura local que yo mantenía manualmente.

**Rescate**: por suerte lo había confirmado previamente en Git, así que un solo comando lo trajo de vuelta:

```bash
# 恢复被误删的文件或目录
git restore path/to/deleted-file
# 或者恢复整个目录
git restore path/to/deprecated-config/
```

**Prevención**: intercepta comandos peligrosos con un Hook `PreToolUse`. Configúralo en `.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "cat /dev/stdin | jq -r '.tool_input.command // empty' | grep -qP 'rm\\s+(-[a-zA-Z]*f[a-zA-Z]*\\s+|.*--recursive)' && echo 'BLOCKED: dangerous rm command detected' >&2 && exit 2; exit 0"
          }
        ]
      }
    ]
  }
}
```

De este modo, cuando Claude intente ejecutar `rm -rf`, quedará bloqueado de forma estricta mediante `exit 2` (nota: solo el código de salida `2` detiene la ejecución y devuelve el motivo por `stderr` a Claude; `exit 1` solo actúa como una advertencia no bloqueante y no frena el comando).

Añade además una regla estricta en `CLAUDE.md`:

```yaml
# CLAUDE.md 中加入：
- 不可逆操作必须确认（删除、覆写不可恢复的内容）
```

### Fallo 2: Trabajar en el directorio del proyecto equivocado

Tenía dos terminales abiertas al mismo tiempo: una en el proyecto del blog y otra en un proyecto del trabajo. Inicié Claude en la ventana equivocada y creó obedientemente archivos del blog dentro del proyecto laboral.

**Prevención**: indica el nombre del proyecto al principio de `CLAUDE.md`, ya que Claude lo lee al arrancar y lo tiene presente de forma continua:

```yaml
# CLAUDE.md 开头：
# 项目名称：小河马的博客（hippo0913.github.io）
# 本地路径：~/hippo/blog/hippo0913.github.io
```

Además, adquiere el hábito de comprobar el directorio actual antes de iniciar Claude:

```bash
# 确认当前目录再启动 claude
pwd && ls package.json _config.yml 2>/dev/null && claude
```

---

## 2. Fallos en gestión de sesiones: desbordamiento de contexto + bucles infinitos

### Fallo 3: Desbordamiento de contexto que provoca «ediciones fantasma»

En una sesión larga le pedí a Claude que modificara el archivo de configuración A, pero aplicó los cambios en el archivo B. Tras decenas de turnos, había «olvidado» qué archivo tocaba editar.

**Cómo saber cuándo el contexto está casi lleno**: la barra de estado de Claude Code muestra el porcentaje de uso del contexto. Al superar el 70 %, conviene compactar o abrir una sesión nueva.

**Comandos clave**:

```bash
# 上下文 50-70%：压缩，保留关键信息
/compact

# 上下文超过 70%：直接清空，开新会话
/clear
```

Otro hábito muy práctico: **incluye siempre la ruta completa del archivo en el prompt**. Compara estos dos ejemplos:

```bash
# 容易出错：只说"改那个配置文件"
"把配置文件里的端口改成 8080"

# 不容易出错：带完整路径
"修改 /home/user/hippo/blog/hippo0913.github.io/_config.yml，把 port 从 4000 改成 8080"
```

### Fallo 4: Claude atrapado en un bucle infinito

Le pedí a Claude que corrigiera un fallo en las pruebas y entró en el ciclo: buscar → editar → probar → fallar → buscar → editar en otro sitio → probar → volver a fallar… Así durante 8 rondas seguidas, parcheando detalles menores en cada intento sin tocar jamás la causa raíz.

**Prevención**: fija un límite máximo de turnos al lanzar tareas no interactivas:

```bash
# 限制单次非交互任务最多 10 轮工具调用（--max-turns 需配合 -p 使用）
claude -p --max-turns 10 "修复 src/auth.test.ts 的测试失败"
```

Al mismo tiempo, guía el prompt para que analice antes de editar:

```text
Corrige las pruebas fallidas en src/auth.test.ts. Ten en cuenta:
1. Lee primero los archivos de prueba y el código probado para analizar la causa raíz
2. Si tras 3 intentos consecutivos las pruebas siguen fallando, detente y comparte tu análisis antes de continuar
3. No parches los síntomas: resuelve la causa raíz
```

---

## 3. Fallos de seguridad: filtración de claves

### Fallo 5: Subir una clave a GitHub

Le pedí a Claude que escribiera un script de notificaciones para Feishu; dejó la URL del webhook codificada directamente en el código fuente y ejecutó `git push`. `.gitignore` solo protegía `.env`, pero no podía frenar una clave escrita dentro de un archivo `.js`.

**Ejemplo incorrecto vs. correcto**:

```javascript
// 错误：硬编码 webhook 地址
const FEISHU_WEBHOOK = "https://open.feishu.cn/open-apis/bot/v2/hook/xxxxxxxx";

// 正确：从环境变量读取
const FEISHU_WEBHOOK = process.env.FEISHU_WEBHOOK_URL;
if (!FEISHU_WEBHOOK) {
  console.error("缺少环境变量 FEISHU_WEBHOOK_URL");
  process.exit(1);
}
```

**Reglas de seguridad en `CLAUDE.md`**: dejarlo por escrito es mucho más fiable que esperar que Claude lo recuerde por sí solo:

```yaml
## 安全规则
- 所有密钥、token、webhook URL 必须放在环境变量中，禁止硬编码
- 禁止将 .env、credentials.json 等文件加入 git
- 推送前必须检查 git diff，确认没有敏感信息
```

**Comando de verificación previo al push**:

```bash
# 推送前检查最近的改动是否包含敏感信息
git --no-pager diff HEAD~1 | grep -iE '(api_key|secret|token|password|webhook)' && echo "WARNING: 可能包含敏感信息！" || echo "OK"
```

---

## 4. Fallos de orquestación: tareas por lotes con Subagent

### Fallo 6: Estado inconsistente en una tarea por lotes

Usé Subagent para reescribir 20 artículos en paralelo. Varios agentes fallaron por límites de tasa de la API (error 429) y el orquestador no gestionó bien los fallos parciales, dejando la mitad del repositorio en la versión antigua y la otra mitad en la nueva.

**Prevención 1: archivo de progreso**. Registra en JSON el estado de cada subtarea:

```json
{
  "tasks": [
    {"file": "article-01.md", "status": "completed", "score": 85},
    {"file": "article-02.md", "status": "failed", "error": "429 rate limit", "retry_count": 0},
    {"file": "article-03.md", "status": "pending"}
  ],
  "updated_at": "2026-04-07T10:30:00Z"
}
```

**Prevención 2: especifica la política de fallos en el prompt de orquestación**:

```text
Ejecuta la reescritura por lotes de artículos. Reglas:
- Máximo 3 artículos por lote; no inicies el siguiente lote hasta completar el actual
- Fallo en un artículo individual: márcalo como failed y continúa con el siguiente sin reintentar
- Fallo de todo el lote (p. ej. 429): espera 30 segundos y reintenta una vez; si vuelve a fallar, detente
- Actualiza el archivo de progreso .claude/progress.json al terminar cada artículo
```

**Prevención 3: ejecución por lotes**:

```bash
# 分批执行，每批 3 个，避免速率限制
for i in {1..7}; do
  claude -p --max-turns 15 "处理第 $i 批文章重写，参考 .claude/progress.json"
  sleep 60
done
```

---

## 5. Resumen: guía rápida de prevención de fallos

| Fallo | Causa raíz | Comando de rescate | Configuración preventiva |
|------|------|----------|----------|
| 1. Borrado accidental | Comprensión insuficiente | `git restore <path>` | Hook `PreToolUse` que bloquea `rm -rf` |
| 2. Proyecto equivocado | Confusión de directorio de trabajo | Eliminar los archivos erróneos | Nombre del proyecto en `CLAUDE.md` + verificación con `pwd` |
| 3. Ediciones fantasma | Desbordamiento de contexto | Corregir manualmente el archivo erróneo | `/compact` + rutas completas en el prompt |
| 4. Bucle infinito | Corregir síntomas en lugar de la causa raíz | Interrumpir con `Esc` | Prompt que exige analizar la causa raíz |
| 5. Filtración de claves | Falta de conciencia de seguridad | Rotar la clave de inmediato | Variables de entorno + revisión con `git diff` |
| 6. Fallo en tareas por lotes | Ausencia de manejo de errores | Revertir con el archivo de progreso | Lotes de 3 artículos + archivo de progreso JSON |

Todos estos fallos tienen algo en común: **el problema no es que Claude no sea capaz, sino que faltaban restricciones claras**. En el próximo artículo profundizamos en la gestión del contexto en tareas largas para evitar «ediciones fantasma» y olvidos de reglas.

---

## Navegación de la serie

- Índice: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Siguiente: [Qué hacer cuando se llena el contexto: guía de supervivencia para tareas largas en Claude Code](/es/2026/04/07/ai-tools/claude-code-pitfalls-context-management/)
