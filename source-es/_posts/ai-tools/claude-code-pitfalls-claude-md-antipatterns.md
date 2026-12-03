---
title: "7 antipatrones al escribir CLAUDE.md"
date: 2026-04-07 13:00:00
updated: 2026-04-07 13:00:00
tags:
  - Claude Code
  - Contexto y Reglas
categories:
  - Herramientas de IA
series: claude-code-advanced
series_index: 3
description: "CLAUDE.md es tu archivo de configuración más importante, pero escribirlo mal es peor que no tenerlo: 7 antipatrones comunes y la forma correcta de resolverlos."
cover: /img/covers/claude-workflow.webp
---

El contenido de `CLAUDE.md` se carga en la ventana de contexto en cada conversación. Un `CLAUDE.md` de 700 líneas consume aproximadamente entre 8000 y 10 000 tokens, mientras que la ventana de contexto total de Claude Code es de 200K tokens. Sobre el papel parece una proporción pequeña, pero si sumas tus prompts, los archivos de código y el historial de la conversación, ese margen se agota muy rápido. Cuanto más inflado esté `CLAUDE.md`, menos espacio quedará para el trabajo real.

Este artículo agrupa en tres bloques los 7 problemas reales con los que me he topado: cómo redactar las reglas, dónde colocarlas y cómo mantenerlas. Cada bloque incluye ejemplos incorrectos y su corrección correspondiente, y al final encontrarás una tabla de referencia rápida.

<!-- more -->

---

## Tres principios para escribir reglas: brevedad, dirección y concreción

Tres de los 7 antipatrones tienen que ver con reglas mal redactadas: escribirlas demasiado largas (antipatrón 1), prohibir sin dar dirección (antipatrón 2) y dejarlas demasiado abstractas (antipatrón 7). Los resumimos en tres principios.

### Principio 1: Mantenerlo por debajo de 200 líneas

Meter todas las convenciones del proyecto, decisiones históricas y descripciones de arquitectura dentro de `CLAUDE.md` parece muy completo, pero obliga a Claude a leer todo ese volumen en cada sesión. Un `CLAUDE.md` de menos de 200 líneas consume alrededor de 2000–3000 tokens, un coste razonable. A partir de las 500 líneas conviene empezar a recortar.

El contexto del proyecto y los registros de decisiones de arquitectura pueden vivir en documentos aparte; en `CLAUDE.md` basta con una línea como «Consulta las decisiones de arquitectura en `docs/adr/`». Claude los buscará por su cuenta cuando los necesite.

```markdown
# CLAUDE.md 推荐结构（约 100 行）

## 项目信息（5-10 行）
框架、语言、数据库、关键目录

## 代码规范（15-20 行）
命名、错误处理、日志等日常开发中最常用的约定

## 注意事项（5-10 行）
安全要求、不能做的事情

## 常用命令（5 行）
build、test、deploy
```

### Principio 2: Las instrucciones positivas superan a las prohibiciones

El problema de escribir solo «qué no hacer» es que Claude sabe que debe evitar A, pero no sabe si debería elegir B o C. Por ejemplo, ante «no uses `fmt.Println`», Claude podría cambiar a `log.Println`, cuando en realidad querías que usara el logger personalizado del proyecto.

Acompaña cada prohibición con el enfoque correcto:

```markdown
# 错误：只有禁止
- 不要用 fmt.Println
- 不要硬编码
- 不要忽略错误

# 正确：禁止 + 方向
- 日志用 internal/logger，不要用 fmt.Println
- 密钥从环境变量读取，不要硬编码
- 所有错误必须显式处理并返回，不要用 _ 忽略
```

### Principio 3: Ser lo bastante concreto como para ejecutarlo

Reglas como «mantén el código limpio» o «sigue las mejores prácticas» no le dicen nada a Claude. «Limpio» y «alta calidad» significan cosas completamente distintas para cada persona. Claude podría interpretar que añadir 10 líneas de comentarios a cada función equivale a alta calidad, mientras que tú prefieres comentar solo cuando sea necesario.

Sustituye las reglas abstractas por acciones concretas:

```markdown
# 抽象 → 具体
"保持代码整洁"       → "所有公共函数必须有 godoc 注释，私有函数不需要"
"写高质量代码"       → "所有函数不超过 50 行，超过就拆分"
"遵循最佳实践"       → "错误处理用 internal/errors 包的 Wrap 方法，不直接返回 error"
"注意安全性"         → "所有 SQL 查询使用参数化，禁止字符串拼接 SQL"
```

Criterio de validación: al leer la regla, ¿puede Claude ejecutarla directamente sin tener que adivinar? Si la respuesta es sí, es una buena regla.

---

## Límites de responsabilidad: Global vs. Proyecto vs. Hooks

El antipatrón 3 (escribir reglas del proyecto en el `CLAUDE.md` global) y el antipatrón 6 (poner en `CLAUDE.md` algo que debería ser un Hook) son en esencia el mismo problema: colocar las reglas en el nivel equivocado.

### Reparto en tres capas: Global, Proyecto y Hooks

| Capa de configuración | Ubicación del archivo | Alcance | Qué conviene incluir | Ejemplos |
|-----------------------|-----------------------|---------|----------------------|----------|
| `CLAUDE.md` global | `~/.claude/CLAUDE.md` | Todos los proyectos | Hábitos generales de trabajo, preferencias de idioma | «Responde en español», «Prioriza comandos no interactivos» |
| `CLAUDE.md` de proyecto | `CLAUDE.md` en la raíz del proyecto | Proyecto actual | Convenciones propias del proyecto, estructura de directorios, estilo de nombres | «La API usa el framework Gin», «La base de datos es PostgreSQL» |
| Hooks | `.claude/settings.json` | Proyecto actual | Reglas de cumplimiento obligatorio | «La compilación debe pasar antes de hacer commit», «Prohibido ejecutar `rm -rf`» |

Un error habitual es escribir «La base de datos es PostgreSQL» en el `CLAUDE.md` global. Como resultado, cuando cambias al proyecto de tu blog, Claude sigue intentando aplicar convenciones de PostgreSQL.

### Restricciones duras con Hooks vs. restricciones blandas en CLAUDE.md

Las reglas de `CLAUDE.md` dependen de que Claude las respete por iniciativa propia, pero no siempre las recordará todas. Una regla obligatoria como «ejecutar `hexo generate` para verificar la compilación antes de cada commit» debe aplicarse de forma estricta mediante Hooks.

Formato real de configuración de Hooks (`.claude/settings.json`):

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(git commit *)",
            "command": "hexo generate || { echo 'Hexo 构建失败，禁止提交' >&2; exit 2; }"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "notify.sh"
          }
        ]
      }
    ]
  }
}
```

Regla rápida de decisión: si incumplir la norma provoca consecuencias graves (fallos de compilación, pérdida de datos, vulnerabilidades de seguridad), usa Hooks. Si solo se trata de preferencias o estilo, basta con dejarla en `CLAUDE.md`.

---

## Trampas de mantenimiento: generar sin revisar y dejar obsoletas las reglas

El antipatrón 4 (generar `CLAUDE.md` con Claude y usarlo tal cual) y el antipatrón 5 (escribirlo una vez y no volver a tocarlo) forman pareja: en el primero falla el punto de partida, y en el segundo falta constancia al mantenerlo.

### Generar sin revisar: un mal punto de partida

Si abres un proyecto vacío y le pides a Claude «escríbeme un `CLAUDE.md`», normalmente obtendrás normas genéricas y estándar: «sigue las mejores prácticas de Go», «escribe buenos comentarios», «usa códigos de error estándar». Sin embargo, en mi proyecto backend en Go no utilizo códigos de error HTTP estándar, sino un sistema propio de códigos de error de negocio. El `CLAUDE.md` generado por Claude ni siquiera lo mencionaba.

El valor de `CLAUDE.md` no reside en lo estándar que parezca su formato, sino en que refleje tu comprensión real del proyecto. Puedes pedirle a Claude que redacte un primer borrador, pero debes revisarlo punto por punto y corregir toda regla que no coincida con la realidad.

### No actualizarlo con el tiempo: las reglas pasan a desorientar

Dejar intacto durante meses el `CLAUDE.md` inicial mientras el proyecto evoluciona es un error frecuente. La regla «todas las API devuelven JSON» puede haber cambiado a «algunas API devuelven Protobuf». Una regla desactualizada es peor que no tener ninguna: empuja a Claude en la dirección equivocada.

**Cuándo conviene actualizar `CLAUDE.md`:**

```markdown
# CLAUDE.md 更新触发时机
- 发现 Claude 的输出不符合预期 → 补充正确规则
- 项目引入新框架或新工具 → 添加相关约定
- 团队做了新的技术决策 → 更新对应规则，删除旧的
- 删除或重构了某个模块 → 清理相关规则
- 定期回顾（建议每月一次）→ 删除不再适用的规则
```

Flujo de actuación cuando detectas un comportamiento anómalo en Claude: comprueba primero si existe una regla relacionada en `CLAUDE.md` → si no existe, añade una concreta → si ya existe pero sigue sin respetarla, significa que es demasiado abstracta o que debería elevarse a un Hook.

---

## Tabla de referencia rápida

| Antipatrón | Síntoma | Práctica correcta | Ubicación de configuración |
|------------|---------|-------------------|----------------------------|
| Querer abarcarlo todo | 700 líneas llenas de todas las normas | Menos de 200 líneas, solo lo necesario para el trabajo diario | `CLAUDE.md` de proyecto |
| Solo prohibiciones | Lista de prohibiciones sin alternativa | Acompañar cada prohibición con el enfoque correcto | `CLAUDE.md` de proyecto |
| Reglas de proyecto en el global | Escribir nombres de frameworks en `~/.claude/CLAUDE.md` | Dejar solo hábitos generales en el global y reglas específicas en el proyecto | Global vs. Proyecto |
| Generar con Claude sin revisar | Usar el resultado generado tal cual | Revisar punto por punto y ajustar a la realidad del proyecto | `CLAUDE.md` de proyecto |
| Escribir y olvidar | Meses sin actualizar | Revisión mensual + añadir reglas cuando surjan problemas | `CLAUDE.md` de proyecto |
| Poner en `CLAUDE.md` lo que requiere Hooks | Comprobaciones previas al commit escritas en `CLAUDE.md` | Aplicar reglas obligatorias mediante Hooks | `.claude/settings.json` |
| Reglas demasiado abstractas | «Sigue las mejores prácticas» | Instrucciones concretas y directamente ejecutables | `CLAUDE.md` de proyecto |

**Plantilla mínima viable de `CLAUDE.md`** (lista para copiar y adaptar):

```markdown
# 项目名

## 项目信息
- 框架/语言：
- 关键目录：

## 代码规范
- 命名风格：
- 错误处理：
- 日志工具：

## 禁止事项
- 不要 xxx，改用 yyy（每条都带方向）

## 常用命令
- 构建：
- 测试：
- 部署：
```

Un buen `CLAUDE.md` no se mide por cuánto abarca, sino porque cada regla sea precisa, concreta y ejecutable. Cumple primero con esos tres requisitos y ve completando el resto durante el mantenimiento diario.

---

## Navegación de la serie

- Índice: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Anterior: [Qué hacer cuando se llena el contexto: guía de supervivencia para tareas largas en Claude Code](/es/2026/04/07/ai-tools/claude-code-pitfalls-context-management/)
- Siguiente: [Cómo dar instrucciones a Claude Code: técnicas prácticas de prompting](/es/2026/04/07/ai-tools/claude-code-mindset-prompting/)
