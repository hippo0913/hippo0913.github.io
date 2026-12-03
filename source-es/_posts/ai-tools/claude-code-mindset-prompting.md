---
title: "Cómo dar instrucciones a Claude Code: técnicas prácticas de prompting"
date: 2026-04-07 11:00:00
updated: 2026-04-07 11:00:00
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories:
  - Herramientas de IA
series: claude-code-advanced
series_index: 4
description: "Escribir un prompt para Claude Code no es chatear, sino asignar una tarea a un agente. 4 principios clave, una tabla de referencia rápida y una plantilla lista para copiar para obtener siempre el resultado esperado."
cover: /img/covers/claude-workflow.webp
---

Una vez le pedí a Claude Code que «optimizara un poco los archivos de configuración» y reescribió por completo `_config.yml` y `_config.butterfly.yml`: cambió el formato, eliminó los comentarios y hasta modificó la paleta de colores del tema. Al abrir la vista previa local, el diseño de todo el sitio estaba roto. Después de revertir los cambios reflexioné bastante y llegué a una conclusión clara: la causa raíz del desastre no fue falta de capacidad de Claude, sino que la tarea que le di era demasiado ambigua.

<!-- more -->

La idea clave se resume en una sola frase: **interactuar con Claude Code no es chatear, es asignar una tarea a un agente**. En una conversación puedes ser impreciso; en una tarea, no. Una vez asimilas este modelo mental, todo lo demás es cuestión de técnica.

---

## Cuatro principios fundamentales

### Principio 1: Define el objetivo, no los pasos

Claude es un ejecutor con criterio propio, no una máquina que solo sigue instrucciones paso a paso. Decirle «qué quieres lograr» funciona mucho mejor que indicarle «cómo hacerlo».

**Antes**:

> Primero lee main.go, luego revisa el directorio router, encuentra la ruta /api/users, cambia su handler para que consulte la base de datos en lugar de devolver datos hardcodeados, después ejecuta las pruebas y, si pasan, haz commit.

**Después**:

> La ruta `/api/users` devuelve actualmente datos hardcodeados; cámbiala para que consulte la base de datos. Asegúrate de que las pruebas existentes pasen antes de hacer commit.

La segunda versión es más corta, pero mucho más clara. Claude leerá los archivos, localizará la ruta, editará el código y ejecutará las pruebas por su cuenta: no hace falta llevarlo de la mano en cada paso.

### Principio 2: Añade restricciones, no solo descripciones

Decir simplemente «mejóralo» equivale a no decir nada. Debes dejar explícito qué significa «mejor».

**Antes**:

> Optimiza esta función.

**Después**:

> Optimiza la función `ListUsers` en `internal/service/user.go` con los siguientes requisitos:
> 1. Reducir la complejidad temporal por debajo de O(n)
> 2. Mantener intacta la firma de la función
> 3. Conservar las pruebas existentes

Tres restricciones concretas (objetivo de rendimiento, estabilidad de la interfaz y compatibilidad con las pruebas) valen mucho más que un genérico «optimiza esto».

### Principio 3: Da una referencia en lugar de empezar desde cero

Si ya tienes en mente el resultado que buscas, proporcionar un archivo de referencia a Claude es diez veces más rápido que intentar describirlo con palabras.

**Antes**:

> Escribe un middleware de manejo de errores que capture los panic, devuelva una respuesta de error en formato JSON y registre los logs.

**Después**:

> Siguiendo el estilo de `internal/middleware/auth.go`, escribe un middleware de manejo de errores. Requisitos: capturar panic, devolver una respuesta de error en JSON y registrar logs.

Esas pocas palabras —«siguiendo el estilo de `auth.go`»— te ahorran párrafos enteros de explicaciones sobre convenciones de nombres, estructura de paquetes y formato de códigos de error.

### Principio 4: Divide las tareas complejas

Un prompt gigante rinde peor que tres prompts pequeños. No porque Claude no pueda procesar textos largos, sino porque avanzar por fases te permite verificar resultados y corregir el rumbo en cada paso.

Tomemos como ejemplo «refactorizar el módulo de usuarios», dividido en tres pasos:

```bash
# 第一步：只分析，不改代码
> 看一下 internal/service/user.go，当前 800 行。
> 列出你认为应该拆分的方法和拆分方案，不要改代码。

# 第二步：确认后只改模型层
> 按上一步的方案，把认证方法提取到 auth.go。
> 只改模型层，不动 API，确保编译通过。

# 第三步：模型改完后更新上层
> 基于 new model 更新 API 层和测试。确保所有测试通过。
```

---

## Tabla de referencia rápida

Esta tabla resume los cuatro principios de un vistazo para que puedas consultarla rápidamente antes de escribir tu prompt.

| Principio | Escritura instintiva | Cómo deberías escribirlo | Beneficio clave |
|---|---|---|---|
| Objetivo en lugar de pasos | «Primero lee el archivo A, luego revisa B, busca la función C y cámbiala a D» | «La función C actualmente hace X; cámbiala para que haga Y» | Claude planifica la ruta por sí mismo y evita omisiones |
| Restricciones en lugar de descripciones | «Optimiza esto» | «Optimízalo sin cambiar la firma y asegurando que todas las pruebas pasen» | Delimita el alcance y evita modificaciones excesivas |
| Referencia en lugar de empezar de cero | «Escribe un middleware que capture panic y devuelva JSON» | «Siguiendo el estilo de auth.go, escribe un middleware de manejo de errores» | Hereda automáticamente el estilo de código y las convenciones del proyecto |
| Dividir tareas complejas | «Refactoriza todo el módulo de usuarios» | Primero analizar → luego cambiar el modelo → finalmente actualizar la API | Puedes revisar cada paso y ajustar la dirección a tiempo |

---

## Técnicas avanzadas: cómo hacer tus prompts más precisos

### Usa `CLAUDE.md` para restricciones persistentes

Repetir las mismas restricciones en cada prompt resulta agotador. Anota las reglas generales en el archivo `CLAUDE.md` del proyecto y Claude las cargará automáticamente cada vez que inicie sesión. Por ejemplo, estas son las restricciones de mi proyecto de blog:

```yaml
# CLAUDE.md 片段
## 核心约束
- 不可逆操作必须确认（删除、覆写不可恢复的内容）
- 只做被要求的事，不自行扩展范围
- 不确定时问我，不猜

## 文章规范
- 每篇文章最多 2 个标签
- 代码块必须指定语言
- 修改后自动 commit + push
```

Así, cada vez que pides «escribe un artículo», Claude aplica estas reglas de forma automática sin que tengas que recordarlas en cada prompt.

### Usa referencias a archivos en lugar de descripciones verbales

No describas con palabras cómo es el código o dónde podría estar; indica la ruta exacta y deja que Claude lo lea directamente:

**Forma ineficiente**:

> Mi configuración de base de datos está en el directorio config, en un archivo que empieza por db; dentro hay un parámetro del pool de conexiones llamado max_open_conns, cámbialo de 100 a 200.

**Forma eficiente**:

> Cambia `max_open_conns` de 100 a 200 en `config/db.go`.

### Controla los límites de ejecución del agente

Ante operaciones con cierto riesgo, indica explícitamente qué no debe tocar Claude:

```bash
> 给 user API 加分页功能。
> 约束：只改 internal/handler/user.go 和 internal/service/user.go，
> 不动数据库 schema，不改前端。
```

Este tipo de restricción en formato de «lista blanca» es mucho más eficaz que un vago «ten cuidado».

---

## Plantilla universal de prompt (lista para copiar)

En el trabajo diario, la mayoría de los prompts pueden seguir esta estructura:

```bash
# === Prompt 模板 ===
# 【目标】要做什么（一句话说清楚）
# 【上下文】相关文件路径、当前状态
# 【约束】什么不能变、什么必须满足
# 【参考】参照哪个文件/风格（可选）
# 【验收】怎么算做完（测试通过？手动验证？）

# === 实际使用示例 ===
# 【目标】给用户列表 API 加分页
# 【上下文】internal/handler/user.go 的 ListUsers 方法
# 【约束】不改数据库 schema，保持现有返回格式
# 【参考】参考 internal/handler/order.go 的 ListOrders 分页实现
# 【验收】单元测试通过 + 手动验证返回数据正确
```

No es obligatorio rellenar todos los apartados en cada ocasión, pero **el objetivo siempre va en la primera línea** y **las restricciones justo después**. Si adoptas este hábito, notarás de inmediato una mejora sustancial en la calidad de las respuestas de Claude Code.

---

Escribir un buen prompt se reduce en esencia a tres cosas: **definir con claridad el objetivo, trazar límites precisos y aportar suficiente contexto**. Antes de enviar tu próxima instrucción a Claude Code, tómate 10 segundos para hacer estas tres comprobaciones:

1. ¿Hay palabras ambiguas en mi descripción? («optimizar», «organizar» o «mejorar» cuentan todas).
2. ¿Dejé claro qué partes no se deben tocar?
3. ¿Existe código ya escrito en el proyecto que pueda servir como referencia?

Responde a esas tres preguntas antes de enviar tu prompt y tu productividad se duplicará.

---

## Navegación de la serie

- Índice: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Anterior: [7 antipatrones al escribir CLAUDE.md](/es/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/)
- Siguiente: [Cuándo confiar en Claude Code y cuándo tomar el control](/es/2026/04/07/ai-tools/claude-code-mindset-trust/)
