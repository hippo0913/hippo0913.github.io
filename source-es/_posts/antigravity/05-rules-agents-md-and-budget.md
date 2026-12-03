---
title: "Rules: descubrimiento jerárquico de AGENTS.md / GEMINI.md y presupuesto de contexto"
date: 2026-11-28 18:20:00
updated: 2026-11-28 18:20:00
tags:
  - Antigravity
  - Gemini
  - Contexto y Reglas
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 5
description: "Alineado con el manual oficial de rules de Antigravity y pruebas reales en entorno local: desglose del recorrido ascendente de AGENTS.md / GEMINI.md / .agents/rules/, modos de activación, límite de 24 KB por archivo, degradación por presupuesto de 20,000 tokens y convivencia en repositorios multiherramienta."
cover: /img/antigravity/05-rules-budget-cover.webp
---

Cuando muchos desarrolladores escriben reglas para un agente en un proyecto, el primer paso suele ser colocar un archivo `AGENTS.md` en la raíz del repositorio y dejar que crezca sin límite: estilo de código, convenciones de Git, guías de componentes frontend, scripts de migración de backend y listas de verificación de despliegue, todo amontonado en un único archivo de 500 líneas.

Al cabo de poco tiempo aparecen dos problemas muy sutiles:

- **Cuanto más largo es el archivo, menos se cumplen las reglas del final**: cuando un archivo de reglas supera el límite de tamaño, se trunca silenciosamente y el modelo ni siquiera llega a leer las líneas rojas colocadas en la mitad inferior.
- **Cada nueva sesión desperdicia contexto desde el primer turno**: incluso al cambiar dos líneas de CSS en el frontend, el sistema inyecta en el System Prompt las normas de fragmentación de bases de datos y la lista de verificación de despliegue, consumiendo tokens innecesarios y dispersando la atención del modelo.

El sistema de Rules de Antigravity está diseñado desde el principio en torno a tres pilares: **descubrimiento jerárquico, activación condicional y degradación por presupuesto independiente**. Este artículo combina el manual oficial de `rules` con pruebas reales en local con `agy v1.5.19` para explicar cómo se descubren y dividen las reglas, qué ocurre al superar el presupuesto y cómo convivir limpiamente cuando el repositorio ya cuenta con un `CLAUDE.md`.

<!-- more -->

![Descubrimiento jerárquico, mecanismos de activación y presupuesto de contexto de Antigravity Rules](/img/antigravity/05-rules-discovery-budget.webp)

---

## 1. Dónde se ubican las reglas y en qué orden se cargan

Antigravity no escanea todo el disco; descubre las reglas siguiendo una convención fija de directorios estructurada en tres niveles:

| Nivel | Ruta predeterminada | Alcance efectivo | Uso habitual |
| :--- | :--- | :--- | :--- |
| Reglas de directorio | `AGENTS.md` / `GEMINI.md` en cualquier directorio | El directorio actual y todos sus subdirectorios | Convenciones específicas de un módulo (como `frontend/` o `migrations/`) |
| Reglas de repositorio | `.agents/rules/*.md` y `.agents/rules.json` | El repositorio actual (versionable en Git) | Normas compartidas por el equipo y reglas activadas por tipo de archivo o escenario |
| Reglas globales | `~/.gemini/config/AGENTS.md` (junto con `GEMINI.md` y `rules/*.md`) | Todos los espacios de trabajo de esta máquina | Preferencias personales (idioma de respuesta, concisión del código, restricciones generales) |

Conviene tener en cuenta varios detalles de directorio donde es fácil tropezar:

1. **Compatibilidad de nombres de directorio**: para la configuración a nivel de repositorio se recomienda estandarizar en `.agents/`, aunque el sistema mantiene compatibilidad retroactiva con `.agent/`, `_agents/` y `_agent/` (algunas documentaciones antiguas aún mencionan `~/.gemini/GEMINI.md` o `~/.gemini/AGENTS.md`, pero en las versiones actuales se recomienda consolidar todo bajo `~/.gemini/config/`).
2. **Recorrido ascendente hasta la raíz del repositorio**: si la raíz de Git está en `repo/` e inicias `agy` desde `repo/services/billing/`, el sistema recorre hacia arriba desde el directorio de trabajo actual (CWD) hasta el directorio raíz que contiene `.git`, recopilando en cada nivel los archivos `AGENTS.md`, `GEMINI.md` y `.agents/rules/`.
3. **Acumulación entre niveles con prioridad por cercanía**: las reglas de un subdirectorio no borran las de los directorios superiores ni las globales, sino que se acumulan. Solo cuando dos reglas entran en conflicto directo se resuelve según este orden de precedencia (de mayor a menor):
   1. **Jerarquía de directorios del espacio de trabajo** (cuanto más cerca del CWD, mayor prioridad, ascendiendo hasta la raíz del repositorio);
   2. **Configuración declarativa explícita del espacio de trabajo** (como `.agents/rules.json`, `skills.json` y `plugins.json`);
   3. **Descubrimiento automático global** (`~/.gemini/config/`);
   4. **Personalizaciones integradas** (reglas de plugins integrados empaquetados con el cliente y montados por nombre);
   5. **Configuración declarativa explícita global** (rutas registradas manualmente en los manifiestos JSON globales).
4. **Deduplicación por ruta real del archivo**: si un mismo archivo de reglas se detecta por varias vías (por ejemplo, mediante un enlace simbólico o al coincidir con varias condiciones de activación), Antigravity aplica deduplicación usando la ruta real resuelta (`realpath`), por lo que **nunca se inyectará dos veces** en una misma conversación.

Todo el flujo de descubrimiento e inyección se resume en el siguiente diagrama:

{% mermaid %}
flowchart TD
    S["Iniciar sesión en CWD"] --> W["Recorrer hacia arriba desde CWD hasta la raíz .git<br/>Recopilar AGENTS.md / GEMINI.md / .agents/rules/"]
    W --> G["Combinar ~/.gemini/config/ global y reglas de plugins activos"]
    G --> D["Deduplicar por ruta real del archivo"]
    D --> T{"Comprobar modo de activación"}
    T -- "Archivo independiente / always_on" --> E["Expandir referencias @[label](path)"]
    T -- "model_decision" --> M["Inyectar solo nombre y description<br/>El modelo decide si cargarla bajo demanda"]
    T -- "glob" --> GL["Cargar solo al leer o escribir rutas coincidentes"]
    T -- "manual" --> MN["Inactiva por defecto; solo se carga al mencionarla con @"]
    E --> C{"¿Supera 24,000 bytes tras expandir?"}
    C -- "Sí" --> TR["Truncar silenciosamente en límite de línea bajo 24 KB"]
    C -- "No" --> B
    TR --> B{"Computar en presupuesto de 20,000 tokens<br/>(reglas de plugins integrados exentas)"}
    B -- "Dentro del presupuesto" --> IN["Incrustar completa en el System Prompt"]
    B -- "Presupuesto excedido" --> PT["Degradar a puntero de ruta de archivo<br/>El modelo llama a read_file si la necesita"]
{% endmermaid %}

---

## 2. Diferencias entre ambos formatos y los 4 modos de activación

Quienes empiezan con Antigravity suelen dudar sobre un punto básico: si ambos son archivos Markdown, ¿cuándo conviene usar `AGENTS.md` en la raíz y cuándo `.agents/rules/*.md`? La diferencia clave se reduce a dos factores: **si admiten frontmatter** y **si requieren activación condicional**.

### 1. Archivos independientes `AGENTS.md` / `GEMINI.md`: directos y siempre residentes en su directorio

Un `AGENTS.md` o `GEMINI.md` ubicado en cualquier directorio es un archivo Markdown plano:

- **No admite YAML frontmatter**: escribir `trigger: glob` en la cabecera no se interpreta como metadato; se entrega al modelo como texto normal.
- **Siempre activo**: siempre que el directorio de trabajo de la sesión se encuentre en ese directorio o en cualquiera de sus subdirectorios, el archivo entra incondicionalmente en la cola de reglas residentes.

Es el formato ideal para restricciones breves y generales que aplican en casi todos los turnos, como comandos básicos del repositorio, idioma de comunicación o límites de módulos.

### 2. `.agents/rules/*.md`: división modular y 4 disparadores

Cuando necesitas separar normas por dominio, coloca las reglas dentro de `.agents/rules/` (o en `~/.gemini/config/rules/` a nivel global) y declara `trigger` en el YAML frontmatter de cada archivo:

| Valor de `trigger` | Campo adicional obligatorio | Cuándo se activa | Casos de uso adecuados |
| :--- | :--- | :--- | :--- |
| `always_on` | Ninguno | Se inyecta incondicionalmente en cada turno | Normas base del repositorio y convenciones de seguridad |
| `model_decision` | `description` | Solo se expone la descripción; el modelo lee el contenido completo si lo considera relevante | Guías de diagnóstico, procesos de cambio de base de datos, normas de despliegue |
| `glob` | `globs` | Se carga automáticamente al leer o escribir archivos que coincidan con el patrón glob | Convenciones de estilos frontend, reglas de migraciones SQL, normas de pruebas |
| `manual` | Ninguno | No se inyecta por defecto; solo se carga al mencionarla con `@` en la entrada | Procedimientos de hotfix de emergencia, listas de auditoría puntuales |

Veamos dos ejemplos cotidianos que ahorran muchos tokens. Primero, una regla `glob` que solo entra en vigor al modificar componentes o estilos frontend (`.agents/rules/frontend-style.md`; ten en cuenta que AGY evalúa coincidencias sobre rutas absolutas, por lo que las rutas relativas deben incluir el prefijo `**/`):

```markdown
---
trigger: glob
globs: "**/src/components/**/*.tsx, **/src/styles/**/*.css"
description: 前端组件与样式编写规范
---

# 前端样式约束

- 样式变量统一复用 `src/styles/tokens.css`，不要硬编码十六进制色值。
- 表格第一列固定 `white-space: nowrap`，防止窄屏下标题被拆成单字换行。
```

Y un segundo ejemplo con `model_decision`, pensado para que el modelo solo cargue el contenido completo cuando haya cambios de esquema de base de datos (`.agents/rules/db-migration.md`):

```markdown
---
trigger: model_decision
description: 修改数据库表结构、编写或审查 SQL migration 脚本时使用
---

# 数据库迁移约束

- 禁止在单次发布里直接 `DROP COLUMN`，必须先停写一个版本再清理。
- 所有 `ALTER TABLE` 必须附带可回滚的 down script 与影响行数估算。
```

{% note warning %}
**Aviso sobre un error común**: `trigger` debe escribirse estrictamente en `snake_case` (`always_on`, `model_decision`, `glob`, `manual`) y acompañado de su campo obligatorio (`description` para `model_decision` y `globs` para `glob`). Si hay una errata en el nombre del campo o falta un campo requerido, el cliente no muestra un error emergente: simplemente omite la regla en silencio.
{% endnote %}

### 3. Expansión de referencias `@[label](path)` y `rules.json`

Si varios módulos del equipo comparten una especificación de códigos de error de API o una guía de estilo, no hace falta copiarla y pegarla en todas partes. Antigravity soporta la sintaxis `@[label](path)` dentro de los archivos de reglas:

```markdown
# 后端服务规则

所有接口错误码定义与返回格式严格遵循公共文档：
@[API 错误码规范](../../docs/api-error-codes.md)
```

Al cargar la regla, el sistema **expande e incrusta automáticamente** el contenido del archivo referenciado dentro de la regla actual.

Además, si las reglas compartidas no viven en la ruta predeterminada `.agents/rules/` (por ejemplo, en `tools/agent-rules/` en la raíz de un monorepo), puedes declararlas explícitamente en `.agents/rules.json` usando la misma estructura de manifiesto que `skills.json`, combinando `entries`, `inherits`, `include_only` y `exclude` para filtrar y heredar configuraciones. Así, cualquier integrante del equipo obtiene los cambios inmediatamente tras un `git pull`, sin scripts manuales de copia.

---

## 3. Dos límites estrictos y el mecanismo de degradación por presupuesto

Comprender esta sección explica por qué concentrar todas las normas en un solo archivo gigante termina fallando tarde o temprano. La documentación oficial de `rules` establece dos límites estrictos:

### 1. Límite por archivo individual: 24 KB (24,000 bytes)

- **Criterio de cálculo**: no mide solo el tamaño del archivo `.md` original, sino el **tamaño final total en bytes después de expandir todas las referencias `@[label](path)`**.
- **Comportamiento al exceder el límite**: al superar los `24,000` bytes, el sistema realiza un **truncamiento silencioso en un límite de línea**, por lo que todo el contenido posterior nunca entra en el contexto.
- **Nota sobre UTF-8 y texto CJK**: en codificación UTF-8, cada carácter chino ocupa 3 bytes. En la práctica, un archivo de reglas escrito en chino alcanza el límite de 24 KB alrededor de los **7,500–8,000 caracteres**; si además incluyes mediante `@[label](path)` un documento de diseño de 15 KB, es muy probable que la parte final de tu regla principal ya esté siendo recortada.

Antes de publicar una versión o confirmar cambios grandes, basta con ejecutar `wc -c` para comprobar que no te acercas al corte:

```bash
wc -l -c ~/.gemini/config/AGENTS.md ./AGENTS.md ./.agents/rules/*.md 2>/dev/null
```

### 2. Presupuesto total: 20,000 tokens (`defaultRulesBudget`)

Todas las reglas residentes combinadas (reglas globales + `AGENTS.md` / `GEMINI.md` de cada nivel de directorio + reglas con `trigger: always_on`) comparten un presupuesto dedicado de **20,000 tokens** (`defaultRulesBudget`).

Hay tres detalles de diseño fundamentales en este mecanismo:

1. **Aislamiento total respecto al presupuesto de Skills y MCP**: estos 20,000 tokens pertenecen exclusivamente a Rules y no compiten por espacio con los metadatos de personalización de Skills, Workflows, Subagents o herramientas MCP.
2. **Al superar el presupuesto no se descartan, sino que se degradan a punteros de ruta**: cuando el conjunto de reglas residentes excede los 20,000 tokens, el excedente no se elimina por completo; en lugar de incrustarse como texto completo, **se degrada a un puntero de ruta de archivo** dentro del prompt. El modelo sabe que ese archivo de reglas existe y puede invocar `read_file` por su cuenta cuando lo necesite.
3. **Exención para reglas de plugins integrados**: las reglas distribuidas junto con plugins integrados del cliente (por ejemplo, las reglas de colaboración incluidas con el plugin `swarm`) no consumen este presupuesto de 20,000 tokens y siempre se incrustan completas.

{% note info %}
**Aunque la degradación evita una pérdida total, no conviene depender de ella como red de seguridad.** Cuando una regla de uso frecuente queda relegada a un puntero, el modelo debe decidir en cada turno si vale la pena llamar a `read_file`, lo que añade llamadas de herramienta extra y aumenta el riesgo de pasarla por alto en tareas complejas. En producción es recomendable mantener **la suma de todas las reglas residentes por debajo de 3,000–5,000 tokens** (aproximadamente 2,000–3,500 caracteres chinos) y mover el resto a reglas `glob`, `model_decision` o directamente a un Skill.
{% endnote %}

---

## 4. Estructura local real y convivencia con `CLAUDE.md` en entornos multiherramienta

Para bajar la teoría a tierra, veamos el tamaño real y la estructura actual de reglas ejecutándose en mi máquina local (Linux, `agy v1.5.19`).

![Verificación local real de la estructura de directorios de Rules y su tamaño](/img/antigravity/05-rules-tree-demo.webp)

### 1. Cómo está organizado mi `~/.gemini/config/AGENTS.md` global

La medición real con `wc -l -c ~/.gemini/config/AGENTS.md` arroja **82 líneas y 3,473 bytes**, apenas un 14.5 % del límite de 24 KB por archivo y menos de 1,000 tokens en total, prácticamente sin impacto sobre el presupuesto de 20,000 tokens.

Su esqueleto anonimizado tiene este aspecto (solo principios de comportamiento válidos en cualquier proyecto, sin comandos propios de ningún repositorio concreto):

```markdown
# AGENTS.md

## 0. Language & Communication
- 默认使用中文与用户沟通（代码、命令、标识符、报错原文保留英文）。

## 1. Think Before Coding
- 动手前显式列出假设；存在多种理解时先问清楚，不要默默替用户选。

## 2. Simplicity First
- 只做要求范围内的最小改动，不提前抽象，不为不可能发生的场景堆防御代码。

## 3. Surgical Changes
- 只动任务直接相关的代码，不顺手重构旁边没坏的逻辑；自己改动产生的无用导入必须清理。

## 4. Goal-Driven Execution
- 先定义可验证的完成标准（先写复现/测试再修复），多步任务先列简短计划。

## 5. Evidence-First & No Silent Failures
- 声称完成前必须基于刚读过的文件或刚跑过的命令下结论；不吞掉 stderr 或非零退出码。

## 6. Persistent Memory (memory MCP)
- 排查架构或老问题前先查记忆节点；只沉淀跨会话稳定的架构结论与偏好。
```

La diferencia práctica se nota de inmediato: son unas 80 líneas sin frases vacías del tipo «escribe código elegante»; cada regla es verificable directamente al revisar un diff.

### 2. Cómo hacer convivir `AGENTS.md` con un `CLAUDE.md` ya existente

El repositorio de este mismo blog es un caso real muy representativo: la raíz ya contenía un archivo `CLAUDE.md` de **163 líneas y 4,972 bytes** (con convenciones de Hexo + Butterfly, campos de Front Matter y comandos habituales de `yarn`), pensado originalmente para Claude Code. Si trabajas a diario con `agy` y Claude Code a la vez —o en un equipo que mezcla Cursor, Codex, Claude Code y Antigravity—, ¿cómo organizar los archivos de reglas sin caer en el desgaste de mantener dos copias sincronizadas?

Aquí tienes una comparativa de los tres enfoques más habituales:

| Enfoque | Implementación concreta | Ventajas | Desventajas y cuándo conviene |
| :--- | :--- | :--- | :--- |
| Reutilización con enlace simbólico | Usar `AGENTS.md` como fuente principal y crear `ln -s AGENTS.md CLAUDE.md` (o al revés) | Cero duplicación; un cambio sincroniza todas las herramientas y Antigravity deduplica por `realpath` sin cargar dos veces | Los colaboradores en Windows suelen sufrir problemas con symlinks en Git; instrucciones exclusivas de una herramienta contaminan a la otra |
| Documento común + punto de entrada fino | Colocar las normas compartidas en `docs/agent-guide.md`; `AGENTS.md` las referencia con `@[Guía del repositorio](docs/agent-guide.md)` y añade debajo reglas propias de AGY; `CLAUDE.md` referencia `@docs/agent-guide.md` | Mantenimiento único de la base común, separación limpia de particularidades por herramienta y sin problemas de enlaces simbólicos entre sistemas operativos | Conviene vigilar que el tamaño expandido con `@` siga dentro del límite de 24 KB por archivo (**opción más recomendada para repositorios multiherramienta en equipo**) |
| Separación completa | Mantener `CLAUDE.md` para Claude Code y dividir las reglas de AGY en `.agents/rules/*.md` | Permite aprovechar al máximo los disparadores `glob` y `model_decision` con carga granular por tipo de archivo | Si los datos básicos del repositorio se duplican en ambos lados, tienden a desincronizarse cuando cambian los comandos |

En mi día a día aplico un criterio distinto según el tipo de repositorio:
- **Proyectos personales exclusivamente en Linux/macOS**: cuando las reglas núcleo del repositorio son breves (menos de 100 líneas), uso `AGENTS.md` como única fuente de verdad y, si hace falta, lo enlazo simbólicamente a `CLAUDE.md`.
- **Repositorios colaborativos o complejos**: centralizo la arquitectura y los comandos de compilación/pruebas en `docs/agent-common.md`, dejo `AGENTS.md` y `CLAUDE.md` en la raíz como puntos de entrada finos de menos de 10 líneas, y separo las normas granulares de frontend, backend o migraciones SQL en `.agents/rules/*.md` activadas mediante `glob`.

---

## 5. Los 5 errores más frecuentes al escribir Rules

Tras varios meses escribiendo reglas para `agy`, los fallos más habituales —y los que más tiempo hacen perder— se concentran en estas cinco categorías:

1. **Meter procedimientos multipaso (SOP) en una Rule en lugar de crear un Skill**
   Guías de despliegue, procedimientos de pruebas de carga o manuales de diagnóstico de incidencias de cientos de líneas desperdician tokens cada día si viven en un `AGENTS.md` residente. Una Rule debe contener únicamente **restricciones y preferencias que pueden incumplirse en cualquier momento**; los flujos multipaso bajo demanda pertenecen a `.agents/skills/<name>/SKILL.md` (que veremos en el próximo artículo), donde normalmente ocupan apenas una o dos líneas de descripción y se cargan de forma progresiva solo cuando hacen falta.
2. **Superar los 24 KB sin darse cuenta y perder las líneas rojas del final por truncamiento silencioso**
   Ocurre especialmente al usar `@[label](path)` hacia documentos extensos: el archivo principal parece tener solo 30 líneas, pero tras expandirse rebasa fácilmente los 24,000 bytes. Si una regla supera las 300 líneas o notas que el modelo «siempre olvida la norma del final», mide primero con `wc -c` los bytes totales del archivo junto con sus documentos referenciados.
3. **Llenar el archivo de generalidades correctas pero inútiles**
   Frases como «escribe código de alta calidad, mantenible y acorde con las mejores prácticas» o «asegúrate de que no haya vulnerabilidades de seguridad» apenas distinguen comportamientos del modelo y solo consumen presupuesto. Una Rule eficaz debe ser una **restricción concreta y verificable**, como «valida todas las entradas de API con `zod` y prohíbe cadenas manuales de `if (!req.body.x)`» o «no modifiques archivos históricos bajo `migrations/` ya fusionados en `main`».
4. **Fijar comandos específicos de un proyecto en el `~/.gemini/config/AGENTS.md` global**
   Incluir «ejecuta siempre `yarn build` antes de hacer commit» o «ejecuta todas las pruebas con `pytest -n auto`» en las reglas globales provocará que, al cambiar a un servicio en Go o a un repositorio de documentación, el modelo pierda tiempo buscando un `yarn` o un `pytest` inexistentes. Las reglas globales deben reservarse para **hábitos de trabajo independientes del lenguaje, framework y repositorio**, dejando todos los comandos concretos en la raíz de cada proyecto.
5. **Confiar únicamente en una Rule para líneas rojas estrictas que deben bloquearse el 100 % de las veces**
   Por naturaleza, una Rule es una **restricción blanda** en la capa de prompt: en contextos largos o tareas complejas siempre existe una pequeña probabilidad de distracción o error de juicio del modelo. Restricciones innegociables como «prohibido ejecutar `rm -rf`», «prohibido leer `~/.ssh` o `.env`» o «prohibido ejecutar `git push --force` directamente» no deben depender de añadir diez signos de exclamación en `AGENTS.md`; hay que hacerlas cumplir en la capa de ejecución mediante `permissions.deny` en `settings.json`, el sandbox de terminal o un hook `PreToolUse` en `.agents/hooks.json`.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Anterior: [Comandos clave de flujo de trabajo: `/plan`, `/learn`, `/goal`, `/grill-me` y `/boost`](/es/2026/11/28/antigravity/04-core-workflow-slash-commands/)
- Siguiente: [Skills: carga progresiva con `SKILL.md` y paquetes de flujo personalizados](/es/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/)
