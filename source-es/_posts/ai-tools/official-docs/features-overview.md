---
title: "Lectura a fondo de la documentación oficial: Extender Claude Code"
date: 2026-03-03 23:00:00
updated: 2026-03-31 15:00:00
tags:
  - Claude Code
  - Skills y Plugins
categories: [Herramientas de IA]
series: claude-code
series_index: 26
description: "Las herramientas integradas de Claude Code cubren la mayoría de las tareas de programación, pero también puedes personalizarlo mediante capas de extensión como CLAUDE.md, Skills, Subagents, MCP, Hooks y Plugins. Esta guía aclara el rol, las diferencias, la prioridad y el costo de contexto de las 7 grandes funciones de extensión."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/es/features-overview
---

> 💬 hippo: Este es el primer artículo de la serie de lectura a fondo de la documentación oficial de Claude Code. Entender primero la arquitectura general de las funciones de extensión te permitirá saber qué herramienta usar en cada situación.

---

## 1. ¿Qué es esta funcionalidad?

El núcleo de Claude Code es un modelo de IA capaz de razonar sobre código, acompañado de un conjunto de herramientas integradas: lectura y escritura de archivos, búsqueda de código, ejecución de comandos y acceso a la red. Ese conjunto integrado ya cubre la gran mayoría de las tareas de programación.

Este artículo se centra en la **capa de extensión**: capacidades personalizadas que agregas de forma explícita para enseñar a Claude más conocimiento sobre tu proyecto, conectarlo con servicios externos y automatizar flujos de trabajo. La capa de extensión se compone de 7 grandes funciones: CLAUDE.md, Skills, Subagents, Agent teams, MCP, Hooks y Plugins. Comprender el propósito y el escenario ideal de cada una es clave para aprovechar Claude Code con eficacia.

<!-- more -->

---

## 2. Lectura a fondo de la documentación oficial

### 2.1 Resumen de las funciones de extensión

Estas 7 funciones intervienen en distintos puntos del bucle del agente (Agent Loop, es decir, el ciclo «pensar-actuar-observar» que Claude ejecuta cada vez que recibe una instrucción). La siguiente tabla resume su funcionamiento de un vistazo:

| Función | Propósito | Cuándo usarla | Ejemplo |
|------|------|----------|------|
| **CLAUDE.md** | Contexto persistente que se carga automáticamente en cada conversación | Convenciones del proyecto y reglas de «hacer siempre X» | «Usa pnpm en lugar de npm y ejecuta las pruebas antes de hacer commit» |
| **Skill** | Instrucciones, conocimiento y flujos de trabajo invocables por Claude | Contenido reutilizable, documentación de referencia y tareas repetibles | `/deploy` para ejecutar una lista de verificación de despliegue; Skill de documentación de API |
| **Subagent** | Se ejecuta en un contexto aislado y solo devuelve un resumen del resultado | Aislamiento de contexto, tareas en paralelo y trabajadores especializados | Leer decenas de archivos y devolver únicamente los hallazgos clave |
| **Agent teams** | Coordina múltiples sesiones independientes de Claude Code | Investigación en paralelo, revisiones multirol y depuración con hipótesis en competencia | Lanzar simultáneamente tres revisores: seguridad, rendimiento y pruebas |
| **MCP** | Conecta con servicios externos (Model Context Protocol, protocolo estándar para conectar IA con herramientas externas) | Cuando se requieren datos u operaciones externas | Consultar bases de datos, enviar mensajes en Slack, controlar el navegador |
| **Hook** | Scripts deterministas que se ejecutan ante eventos (sin involucrar al LLM) | Automatización predecible | Ejecutar ESLint automáticamente tras cada edición de archivo |
| **Plugin** | Capa de empaquetado que agrupa skills/hooks/subagents/MCP en una unidad instalable | Reutilización entre repositorios y distribución a terceros | Espacio de nombres como `/my-plugin:review` |

> 💬 hippo: **Plugins** es la capa de empaquetado. Agrupa skills, hooks, subagents y servidores MCP en una sola unidad instalable. Los skills de un Plugin llevan espacio de nombres (por ejemplo, `/my-plugin:review`), de modo que múltiples plugins pueden convivir sin conflictos. Si quieres compartir tu configuración con tu equipo o publicarla en un marketplace para otros usuarios, Plugin es la opción adecuada.

### 2.2 Comparación entre funciones similares

Dentro de estas 7 funciones hay varios pares que a primera vista parecen similares y suelen confundirse. Veamos sus diferencias una por una.

**Skill vs. Subagent:**

| Aspecto | Skill | Subagent |
|------|-------|----------|
| **Esencia** | Instrucciones, conocimiento o flujos de trabajo reutilizables | Trabajador aislado con su propia ventana de contexto |
| **Ventaja clave** | Compartir contenido entre distintos contextos | Aislamiento de contexto: trabaja aparte y devuelve solo un resumen |
| **Ideal para** | Material de referencia y flujos de trabajo invocables (como `/deploy`) | Tareas que leen muchos archivos, trabajo en paralelo y trabajadores especializados |

Los Skills pueden ser de **referencia** (aportan conocimiento, como una guía de estilo de API) u **operativos** (disparan una acción, como `/deploy`).

Cuando necesites aislamiento de contexto o la ventana de contexto de la conversación principal esté cerca de llenarse, conviene usar un Subagent. Un Subagent puede leer decenas de archivos y lanzar múltiples búsquedas, mientras la conversación principal recibe únicamente un resumen conciso.

**Ambos pueden combinarse**: un Subagent puede precargar skills concretos mediante el campo `skills:`; a su vez, un Skill puede ejecutarse en un contexto aislado usando `context: fork`.

**CLAUDE.md vs. Skill:**

| Aspecto | CLAUDE.md | Skill |
|------|-----------|-------|
| **Modo de carga** | Carga automática en cada sesión | Carga bajo demanda |
| **Puede importar archivos** | Sí, con `@path` | Sí, con `@path` |
| **Puede disparar flujos de trabajo** | No | Sí, mediante `/<name>` |
| **Ideal para** | Reglas que deben cumplirse «siempre» | Material de referencia y flujos de trabajo activables |

Regla rápida de decisión: si Claude debe saberlo **en todo momento**, ponlo en CLAUDE.md; si es una referencia o flujo de trabajo que solo se necesita **ocasionalmente**, créalo como Skill.

**CLAUDE.md vs. Rules vs. Skills:**

Los tres sirven para almacenar instrucciones, pero difieren en cuándo y dónde se cargan:

| Aspecto | CLAUDE.md | `.claude/rules/` | Skill |
|------|-----------|-------------------|-------|
| **Momento de carga** | En cada sesión | En cada sesión, o al abrir archivos que coincidan | Bajo demanda, al invocarse o cuando resulte relevante |
| **Alcance** | Todo el proyecto | Puede restringirse a rutas de archivos | Tareas específicas |
| **Ideal para** | Convenciones centrales y comandos de compilación | Guías específicas de un lenguaje o directorio | Material de referencia y flujos de trabajo repetibles |

La característica estrella de `.claude/rules/` es el campo `paths` en el frontmatter, que permite activar una regla solo en directorios o archivos específicos:

```yaml
---
description: Estándares de pruebas para proyectos Go
paths:
  - "**/*.go"
---
# Estándares de pruebas en Go
- Colocar los archivos de prueba en el mismo directorio, nombrados como `*_test.go`
- Ejecutar `go test ./...` para asegurar que todas las pruebas pasen
- Priorizar pruebas dirigidas por tablas (table-driven tests)
```

Así, Claude solo carga esa regla cuando trabaja con archivos `.go`, evitando un consumo innecesario de contexto.

**Subagent vs. Agent team:**

| Aspecto | Subagent | Agent team |
|------|----------|------------|
| **Contexto** | Contexto propio; devuelve el resultado al invocador | Contexto propio, completamente independiente |
| **Comunicación** | Solo reporta resultados al agente principal | Los compañeros intercambian mensajes directamente entre sí |
| **Coordinación** | El agente principal gestiona todo el trabajo | Lista de tareas compartida y autocoordinación |
| **Ideal para** | Tareas acotadas donde solo importa el resultado final | Trabajos complejos que requieren discusión y colaboración |
| **Costo de tokens** | Menor: solo vuelve un resumen al contexto principal | Mayor: cada compañero es una instancia independiente de Claude |

**MCP vs. Skill:**

| Aspecto | MCP | Skill |
|------|-----|-------|
| **Esencia** | Protocolo para conectar servicios externos | Conocimiento, flujos de trabajo y material de referencia |
| **Qué aporta** | Acceso a herramientas y datos | Conocimiento, flujos de trabajo y material de referencia |
| **Ejemplos** | Integración con Slack, consultas de base de datos, control del navegador | Lista de verificación de revisión de código, flujo de despliegue, guía de estilo de API |

No compiten entre sí, sino que trabajan en conjunto: **MCP le da a Claude la capacidad de interactuar con sistemas externos**, mientras que **Skill le enseña cómo usar esas herramientas con eficacia**.

### 2.3 Jerarquía de capas y prioridad

Las funciones pueden definirse en distintos niveles: nivel de usuario (común a todos los proyectos), nivel de proyecto (proyecto actual), nivel de Plugin y nivel de política administrada (gestión centralizada empresarial). Cuando la misma función existe en varios niveles, su comportamiento de combinación varía:

| Función | Comportamiento por capas | Orden de prioridad (alta → baja) |
|------|----------|----------------------|
| **CLAUDE.md** | Acumulativo: todos los niveles aportan contenido a la vez | Prevalecen las instrucciones más específicas (subdirectorio > raíz del proyecto > nivel de usuario) |
| **Skills** | Sobrescritura por nombre | Administrada > Usuario > Proyecto > Plugin |
| **Subagents** | Sobrescritura por nombre | Administrada > Flag CLI > Proyecto > Usuario > Plugin |
| **Servidores MCP** | Sobrescritura por nombre | Local > Proyecto > Usuario |
| **Hooks** | Combinación: se ejecutan todos los hooks registrados | Sin sobrescritura; se ejecutan todos |

El comportamiento acumulativo de CLAUDE.md implica que los archivos del directorio de trabajo y sus directorios superiores se cargan al inicio, mientras que los CLAUDE.md de subdirectorios se cargan únicamente cuando accedes a archivos dentro de ellos. Si existen instrucciones en conflicto, Claude evalúa el contexto y suele dar prioridad a la regla más específica.

### 2.4 Combinación de funciones en la práctica

En entornos reales rara vez se usa una sola extensión; lo habitual es combinarlas según el flujo de trabajo:

| Patrón | Cómo funciona | Ejemplo |
|------|----------|------|
| **Skill + MCP** | MCP aporta la conectividad y el Skill enseña a Claude cómo explotarla bien | MCP conecta la base de datos; el Skill documenta el esquema de tablas y los patrones de consulta |
| **Skill + Subagent** | Un Skill lanza varios Subagents para trabajar en paralelo | El Skill `/audit` inicia a la vez tres Subagents: seguridad, rendimiento y estilo |
| **CLAUDE.md + Skills** | CLAUDE.md guarda las reglas esenciales y Skills almacena referencias bajo demanda | CLAUDE.md indica «seguir los estándares de API»; el Skill contiene la guía completa de estilo de API |
| **Hook + MCP** | Un Hook dispara acciones externas a través de MCP | Un Hook posterior a la edición envía una notificación por Slack cuando Claude modifica archivos críticos |

### 2.5 Detalle del costo de contexto

Cada función que agregas consume parte de la ventana de contexto de Claude. Demasiado contenido no solo llena la ventana, sino que introduce ruido y reduce la precisión de Claude: un Skill podría activarse cuando no corresponde, o Claude podría pasar por alto tus convenciones.

| Función | Cuándo se carga | Qué se carga | Costo de contexto |
|------|----------|----------|------------|
| **CLAUDE.md** | Al iniciar la sesión | Contenido completo | **Se consume en cada solicitud** |
| **Skills** | Al iniciar la sesión + al usarse | Descripción al inicio; contenido completo al activarse | Bajo (en cada solicitud solo va la descripción) |
| **Servidores MCP** | Al iniciar la sesión | Nombres de herramientas; el JSON Schema completo se carga de forma diferida al usarse | Bajo (la búsqueda de herramientas viene activa por defecto y consume aprox. un 10%) |
| **Subagents** | Al generarse | Contexto nuevo y aislado con prompt del sistema, Skills indicados, CLAUDE.md y estado de git | Totalmente aislado de la sesión principal |
| **Hooks** | Al dispararse | Ninguno por defecto (ejecución de script externo) | **Cero**, salvo que el Hook devuelva salida adicional |

Conviene prestar atención a tres detalles importantes:

**Mecanismo de búsqueda de herramientas de MCP**: viene habilitado por defecto; al arrancar solo se cargan los nombres de las herramientas y el JSON Schema completo (que define los parámetros de cada herramienta) se carga de forma diferida cuando Claude realmente invoca una. Gracias a esto, las herramientas MCP inactivas consumen muy poco contexto. Sin embargo, una conexión MCP puede fallar silenciosamente a mitad de la sesión: si el servidor se cae, sus herramientas desaparecen sin aviso y Claude puede intentar invocar una herramienta inexistente y fallar. Cuando esto ocurra, usa `/mcp` para comprobar el estado de conexión.

**Modo de costo cero para Skills**: por defecto, la descripción del Skill se carga al iniciar la sesión para que Claude decida cuándo usarlo. Si tienes Skills que solo quieres ejecutar manualmente, añade `disable-model-invocation: true` en el frontmatter:

```yaml
---
name: db-migration
description: Guía de operaciones de migración de base de datos
disable-model-invocation: true
---
# Guía de migración de base de datos

## Pasos
1. Crear el archivo de migración en el directorio `migrations/`
2. Ejecutar `yarn db:migrate:up` para aplicar la migración
3. Verificar el resultado de la migración y hacer commit
```

Con esta opción, Claude no ve en absoluto ese Skill y solo se carga cuando lo invocas manualmente con `/db-migration`, reduciendo su costo de contexto a cero.

**Los Subagents no heredan los Skills de la sesión principal**: al arrancar, un Subagent recibe un contexto aislado completamente nuevo que incluye únicamente los Skills declarados de forma explícita en el campo `skills:`. Los Skills ya cargados en la sesión principal no se propagan automáticamente al Subagent.

---

## 3. Experiencia práctica de hippo

> 💬 hippo: A continuación comparto los problemas reales que encontré en el uso diario y cómo los resolví:

### 3.1 Crecimiento descontrolado de CLAUDE.md

El archivo CLAUDE.md de mi blog comenzó con apenas 50 líneas dedicadas a comandos de compilación y convenciones de código. A medida que el proyecto ganó complejidad, fui acumulando reglas —flujo de verificación con capturas, configuración de Hooks, estándares para series de artículos— hasta superar las 300 líneas.

La consecuencia fue que Claude empezó a **ignorar algunas reglas**. No es que se negara a cumplirlas, sino que con un contexto tan extenso las reglas se «diluyen» entre sí y algunas pasan prácticamente inadvertidas.

**Mi solución**: dividí las reglas específicas de cada escenario en el directorio `.claude/rules/`, acotando su alcance con `paths` en el frontmatter. Por ejemplo, las reglas de verificación de capturas solo aplican al editar archivos bajo `_posts`, y las normas de pruebas de Go solo se cargan al trabajar con archivos `.go`. Así reduje CLAUDE.md de nuevo a menos de 100 líneas, conservando únicamente las convenciones centrales del proyecto.

### 3.2 Desconexión silenciosa de servidores MCP

Configuré un servidor MCP de Puppeteer en el proyecto para verificar capturas de pantalla. En una sesión, Claude devolvió un error indicando que no encontraba la herramienta de captura. Al investigar, descubrí que el proceso del servidor MCP se había caído sin que Claude mostrara ninguna advertencia: simplemente intentó invocar una herramienta que ya no existía y falló.

**Mi solución**: adopté el hábito de ejecutar `/mcp` como primer paso ante cualquier fallo de Claude al invocar una herramienta externa. Después añadí un Hook que verifica automáticamente el estado de las conexiones MCP al iniciar cada sesión.

### 3.3 Carga incorrecta por descripciones ambiguas en Skills

Creé un Skill con una lista de verificación previa a publicar artículos del blog, pero redacté un campo `description` demasiado genérico («herramienta de revisión de artículos»). Como resultado, Claude cargaba ese Skill por error incluso al trabajar con commits de código, porque la palabra «revisión» era demasiado amplia.

**Mi solución**: afiné el campo `description` del Skill para hacerlo mucho más específico: «Lista de verificación de calidad de contenido antes de publicar artículos del blog; usar únicamente al editar archivos Markdown en el directorio `_posts`». Una descripción precisa permite a Claude decidir con mucho mayor acierto cuándo cargar el Skill.

### 3.4 Los Subagents no heredan los Skills de la sesión principal

Tenía un Skill `/doc-rewrite` para mi flujo de reescritura de documentación, con criterios de puntuación y normas de estilo. Cuando pedí a Claude que usara Subagents para procesar varios artículos en paralelo, noté que los Subagents desconocían por completo esas normas: simplemente no tenían visibilidad sobre el Skill cargado en la sesión principal.

**Mi solución**: al crear el Subagent, especificar de forma explícita en el campo `skills:` los Skills que necesita recibir:

```yaml
skills:
  - doc-rewrite
  - scoring-rules
```

### 3.5 Mi estrategia de adopción

Si estás empezando, incorpora las extensiones según las necesites en lugar de activarlas todas a la vez:

1. **Empieza por CLAUDE.md**: registra las convenciones más esenciales del proyecto (gestor de paquetes, comandos de compilación y estructura de directorios).
2. **Añade un Skill ante tareas repetitivas**: convierte revisiones de código frecuentes o flujos de despliegue en Skills invocables.
3. **Añade MCP cuando necesites datos externos**: ideal para que Claude consulte bases de datos, envíe mensajes en Slack o controle el navegador.
4. **Añade un Hook para automatizar**: ejecutar lint automáticamente al guardar o ejecutar pruebas antes de cada commit.
5. **Usa Subagents cuando requieras aislamiento o paralelismo**: búsquedas masivas de archivos o múltiples tareas en paralelo.
6. **Usa Agent teams para colaboración compleja**: revisiones con múltiples roles o validación de hipótesis en competencia.

---

## 4. Preguntas frecuentes

**P: Tanto CLAUDE.md como Skill pueden guardar instrucciones, ¿cuál debo elegir?**

R: Depende de si «se necesita en cada sesión». Las reglas que deben cumplirse en toda conversación (comandos de compilación, estilo de código, estructura de directorios) van en CLAUDE.md; el material de referencia ocasional (documentación de API, listas de despliegue, flujos de revisión) conviene crearlo como Skill. Como regla práctica, mantén CLAUDE.md por debajo de las 200 líneas y, si supera ese límite, divide contenido hacia `.claude/rules/` o Skills.

**P: ¿Cuál es la diferencia entre Subagent y Agent team?**

R: Un Subagent es un «trabajador temporal» que se lanza dentro de la sesión actual, devuelve un resumen al terminar y desaparece, siempre coordinado por el agente principal. Un Agent team está formado por múltiples instancias completamente independientes de Claude Code que pueden comunicarse directamente entre sí, compartir una lista de tareas y autocoordinarse. Elige Agent team para tareas complejas que requieran debate y colaboración, y Subagent para tareas acotadas donde solo necesitas el resultado.

**P: ¿Qué hago si la ventana de contexto se llena?**

R: Sigue tres pasos: primero revisa si CLAUDE.md es demasiado largo (más de 200 líneas indica que conviene dividirlo); segundo revisa si tienes demasiados servidores MCP conectados (las definiciones de herramientas de cada servidor consumen contexto); tercero evalúa si puedes ocultar Skills poco frecuentes usando `disable-model-invocation: true`.

**P: ¿Los Hooks consumen contexto?**

R: Por defecto, no. Los Hooks se ejecutan como scripts externos con costo cero de contexto. Solo consumen contexto si devuelven salida textual, ya que esa salida se incorpora a la conversación como un mensaje adicional.

**P: ¿Cómo hago que mis archivos de rules solo se apliquen a un directorio concreto?**

R: Usa el campo `paths` en el frontmatter de los archivos Markdown dentro de `.claude/rules/` para definir patrones de coincidencia. Por ejemplo, `paths: ["**/*.go"]` se carga solo al trabajar con archivos Go, y `paths: ["src/components/**"]` aplica únicamente al editar el directorio `src/components`. Si omites `paths`, la regla se carga en cada sesión.

**P: ¿Cómo sé si un Skill se cargó correctamente?**

R: Escribe `/` en la sesión para ver la lista de todos los Skills disponibles. Si un Skill tiene `disable-model-invocation: true`, no aparecerá en la detección automática de Claude, pero podrás invocarlo manualmente con `/skill-name`. Si la invocación devuelve un error, comprueba que el nombre del archivo coincida con el campo `name` del frontmatter.

---

## 5. Resumen

| Función | En una frase | Escenarios típicos |
|------|--------|----------|
| CLAUDE.md | El «manual del proyecto» que se carga en cada sesión | Convenciones del proyecto, comandos de compilación |
| Skill | «Paquete de conocimiento» invocable | Documentación de referencia, flujos de despliegue |
| Subagent | «Trabajador temporal» aislado | Búsquedas a gran escala, tareas en paralelo |
| Agent team | «Equipo» colaborativo | Revisiones multirol, validación de hipótesis en competencia |
| MCP | «Conector» con servicios externos | Bases de datos, Slack, navegador |
| Hook | «Script de automatización» disparado por eventos | Lint al guardar, verificaciones previas al commit |
| Plugin | «Caja de herramientas» empaquetada para distribuir | Reutilización entre repositorios, publicación en marketplace |

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Referencia de la CLI](/es/2026/03/04/ai-tools/official-docs/cli-reference/)
- Siguiente: [Lectura a fondo de la documentación oficial: Aspectos legales y cumplimiento](/es/2026/03/02/ai-tools/official-docs/legal-and-compliance/)

---

*Artículo basado en la lectura a fondo de [Extend Claude Code](https://code.claude.com/docs/es/features-overview)*

*Última actualización: 2026-03-31*
