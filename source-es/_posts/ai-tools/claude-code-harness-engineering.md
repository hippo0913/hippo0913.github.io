---
title: "El motor detrás de las capacidades de Claude Code: entendiendo Agent Harness a fondo"
date: 2026-03-31 10:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - Orquestación multiagente
categories:
  - Herramientas de IA
series: claude-code
series_index: 32
description: "2026 ha sido bautizado como el «año uno de Agent Harness». El Harness es el andamiaje que envuelve al modelo de IA y convierte un LLM que solo conversa en un sistema de trabajo capaz de completar tareas complejas de programación de forma continua y fiable. Este artículo analiza a fondo la filosofía de diseño de Harness de Anthropic y sus casos prácticos."
cover: /img/covers/claude-extensions.webp
---

Si has usado Claude Code, seguro que te has encontrado con esta situación: el modelo es claramente muy capaz, pero en tareas largas falla con frecuencia: a mitad de camino olvida el objetivo, anuncia que «ya terminó» cuando en realidad dejó cosas pendientes, o modifica la funcionalidad A y termina rompiendo la funcionalidad B.

El problema rara vez está en el modelo en sí, sino en la capa de «andamiaje» que lo envuelve: el **Harness**.

En marzo de 2026, Anthropic publicó dos artículos de ingeniería consecutivos, y el proyecto comunitario ECC —con 82 000 estrellas— cambió su posicionamiento de «paquete de configuración» a «sistema de optimización de rendimiento de Agent Harness». Toda la industria está llegando al mismo consenso: **Harness Engineering es la ventaja competitiva clave del Agentic Coding.**

En este artículo profundizaremos en qué es un Harness, qué componentes lo conforman y cómo Anthropic lo utiliza oficialmente para lograr que Claude complete de forma autónoma tareas de programación de hasta 6 horas.

---

<!-- more -->

## Definición en una frase

**Un Harness es el entorno de ejecución que envuelve a un modelo de IA: convierte a un LLM que solo sabe conversar en un sistema de trabajo capaz de completar tareas complejas de programación de forma continua y fiable.**

La fórmula esencial:

```text
Agente de programación = Modelo de IA + Harness (andamiaje / entorno de ejecución)
```

Para ilustrarlo con una analogía: un LLM es como un ingeniero brillantísimo pero con amnesia, que cada vez que despierta no recuerda qué hizo antes. El Harness es su mesa de trabajo, sus herramientas de gestión de proyectos, sus documentos de relevo y sus listas de verificación, todo lo necesario para que pueda trabajar de forma sostenida sin descarrilar.

Mucha gente preguntará: «¿Acaso eso no es simplemente ingeniería de prompts?». No lo es. El Harness es un subconjunto de la **ingeniería de contexto (Context Engineering)**. Mientras que la ingeniería de prompts resuelve «cómo hablarle al modelo», la ingeniería de contexto resuelve «en qué entorno trabaja el modelo»: qué herramientas puede invocar, cuándo cargar qué conocimiento y cómo verificar sus propios resultados.

## Los seis componentes de un Harness

Un Harness completo se compone de seis superficies de configuración:

| Componente | Función | Qué corresponde en tu proyecto |
|------|------|-------------------|
| **CLAUDE.md** | Inyección de instrucciones a nivel de proyecto, leídas automáticamente en cada inicio | Guías de estilo de código, estructura de directorios, comandos habituales |
| **MCP Servers** | Amplían las capacidades de herramientas del agente | Playwright (navegador), Linear (gestión de proyectos) |
| **Skills** | Módulos de conocimiento reutilizables que se cargan bajo demanda | Skills de diseño frontend, Skills de revisión de código |
| **Sub-agents** | Ejecutan subtareas en un contexto aislado | Explore Agent, Plan Agent |
| **Hooks** | Flujos de automatización dirigidos por eventos | Verificación de compilación, formateo de código, notificaciones |
| **Back-pressure** | Permite que el agente verifique por sí mismo la calidad de su trabajo | Pruebas unitarias, comprobación de tipos, cobertura |

Una vez entendidos estos seis componentes, hay dos ideas clave que conviene grabarse a fuego:

**1. Divulgación progresiva (Progressive Disclosure)**

No metas todo el conocimiento de golpe en el prompt del sistema. Carga únicamente lo que el agente necesita y solo en el momento en que lo necesita. Esa es precisamente la filosofía detrás de Skills: por defecto el agente ni siquiera sabe que la habilidad existe; solo la activa y carga `SKILL.md` cuando se topa con una tarea relacionada.

**2. La ventana de contexto es un recurso escaso**

Una investigación de Chroma confirmó que el rendimiento de los modelos se degrada con contextos largos. Cada descripción de herramienta irrelevante y cada salida de caso de prueba superado añade ruido. Anthropic incluso lanzó una función dedicada de búsqueda de herramientas MCP para resolver el problema de «explosión de contexto por conectar demasiados servidores MCP».

## Casos prácticos oficiales de Harness en Anthropic

Los dos artículos de ingeniería de Anthropic muestran dos etapas evolutivas del Harness.

### Etapa 1: arquitectura de doble agente

El primer problema que había que resolver era: ¿cómo lograr que Claude construya una aplicación completa de forma continua a lo largo de múltiples ventanas de contexto?

La respuesta fueron dos agentes especializados:

| Rol | Responsabilidades |
|------|------|
| **Initializer Agent** | Solo se ejecuta la primera vez: descompone los requisitos en más de 200 funcionalidades concretas, crea la estructura del proyecto y genera `init.sh` |
| **Coding Agent** | En cada ejecución posterior: lee el archivo de progreso → elige una funcionalidad → la implementa → hace un `git commit` → deja notas de progreso |

La lista de funcionalidades se guarda en JSON en lugar de Markdown, ya que los modelos son mucho menos propensos a corromper archivos JSON:

```json
{
  "category": "functional",
  "description": "El botón Nuevo chat crea una nueva conversación",
  "steps": [
    "Navegar a la interfaz principal",
    "Hacer clic en el botón 'Nuevo chat'",
    "Verificar que se haya creado una nueva conversación",
    "Comprobar que el área de chat muestre el estado de bienvenida"
  ],
  "passes": false
}
```

El flujo de trabajo de cada turno del Coding Agent es el siguiente:

```bash
# 1. Primero ubica en qué directorio estás
pwd

# 2. Leer el documento de traspaso y el historial de git
cat claude-progress.txt
git log --oneline -20

# 3. Leer la lista de funcionalidades y elegir una pendiente
cat feature_list.json

# 4. Iniciar el servidor de desarrollo y verificar que las funciones básicas no se rompieron
bash init.sh

# 5. Implementar una funcionalidad y, tras pasar las pruebas, cambiar passes: false → true
```

Esta arquitectura aparentemente sencilla resuelve tres problemas fundamentales:
- El agente intenta hacerlo todo de una sola vez y satura el contexto → se le obliga a implementar solo una funcionalidad por ciclo
- Una nueva sesión no sabe qué se hizo anteriormente → archivo de progreso + registro de git como mecanismo de relevo
- El agente declara haber «terminado» cuando en realidad no es así → lista de funcionalidades + pruebas end-to-end como verificación obligatoria

### Etapa 2: arquitectura de tres agentes inspirada en GAN

La segunda evolución toma prestada la idea de las redes generativas antagónicas (GAN). La observación clave es: **cuando un modelo evalúa su propio trabajo, tiende inconscientemente a ser demasiado indulgente.** La solución consiste en separar «hacer el trabajo» y «evaluarlo» en agentes distintos.

```text
Requisito de una sola frase del usuario
    ↓
Planner (planificador) → Lo expande en una especificación completa de producto
    ↓
Generator (generador) → Implementa cada funcionalidad paso a paso
    ↓
Evaluator (evaluador) → Opera la aplicación real con Playwright y puntúa cada criterio
    ↓ Si no aprueba, devuelve retroalimentación al Generator para iterar
```

Los datos reales hablan por sí solos. Tomemos como ejemplo un «creador de juegos retro en 2D»:

| Enfoque | Duración | Costo | Resultado |
|------|------|------|------|
| Agente único | 20 minutos | $9 | Tiene interfaz, pero la mecánica central del juego está completamente rota |
| Harness de tres agentes | 6 horas | $200 | Aplicación completa y funcional, incluyendo funciones asistidas por IA |

Veamos un caso aún más complejo: un DAW (estación de trabajo de audio digital) en el navegador:

| Fase | Duración | Costo |
|------|------|------|
| Planificación | 4.7 minutos | $0.46 |
| Construcción (ronda 1) | 2 horas 7 min | $71.08 |
| QA (ronda 1) | 8.8 minutos | $3.24 |
| Construcción (ronda 2) | 1 hora 2 min | $36.89 |
| QA (ronda 2) | 6.8 minutos | $3.09 |
| Construcción + QA (ronda 3) | 20.5 minutos | $9.94 |
| **Total** | **3 horas 50 min** | **$124.70** |

El QA Agent logra detectar con precisión errores como estos:

> «La herramienta de relleno rectangular solo arrastró el tile inicial y el final, sin rellenar toda el área»
> «El orden de definición de rutas provoca que `reorder` coincida erróneamente como `frame_id`, devolviendo un error 422»

Son exactamente el tipo de fallos difíciles de detectar leyendo el código, pero con los que cualquier usuario tropieza nada más probar la aplicación.

## Experiencia en producción: qué funciona y qué no

El equipo de HumanLayer dedicó varios meses a validar el diseño de Harness en proyectos empresariales reales y destiló varias lecciones muy valiosas.

### Qué funciona

- **Empezar por lo sencillo**: añade configuración únicamente cuando el agente falle de verdad. No diseñes de antemano un Harness «perfecto»
- **Usar subagentes para aislar el contexto, no para jugar a interpretar roles**: un «agente con una ventana limpia y acotada para una tarea concreta» funciona mucho mejor que un «agente ingeniero frontend»
- **Silencio ante el éxito, salida solo ante fallos**: 4000 líneas de pruebas superadas inundan la ventana de contexto; muestra únicamente los mensajes de error
- **Reemplazar servidores MCP redundantes con herramientas CLI**: el modelo ya vio GitHub y Docker en sus datos de entrenamiento; ejecutar comandos de shell directamente suele ser más eficiente que instalar un MCP
- **Control de costos**: usa Opus en la sesión principal para planificar y orquestar, y delega la ejecución en subagentes con Sonnet o Haiku

### Qué no funciona

- **Diseñar una configuración «perfecta» de una sola vez**: un Harness surge de la iteración continua, no de un diseño teórico inicial
- **Instalar decenas de servidores MCP «por si acaso»**: cada descripción de herramienta consume contexto y, mientras no se usa, solo mete ruido
- **Generar `CLAUDE.md` automáticamente con un LLM**: un estudio de ETH Zurich (138 archivos `agentfile` evaluados) demostró que los archivos de instrucciones generados por LLM reducen el rendimiento en más de un 20 %
- **Ejecutar la suite completa de pruebas cada vez**: es demasiado lenta, larga y ruidosa. Basta con ejecutar el subconjunto relevante

## Ya estás usando un Harness

Después de leer todo lo anterior, puede que el Harness te suene a un concepto muy sofisticado. Pero en realidad, si ya usas Claude Code, **ya has montado un Harness**.

Mira tu propio proyecto:
- Las convenciones de código y comandos frecuentes en `CLAUDE.md` → inyección de instrucciones a nivel de proyecto
- Los Hooks en `.claude/settings.json` → flujo de control automatizado
- Los scripts de notificación (Feishu/Lark, notificaciones de escritorio) → integraciones
- El Hook de verificación de compilación → mecanismo de Back-pressure

Mitchell Hashimoto (cofundador de HashiCorp) dio una definición muy certera de Harness Engineering:

> Cada vez que descubras que el agente cometió un error, dedica tiempo a diseñar una solución para que nunca vuelva a cometer el mismo error.

La próxima vez que Claude Code rinda por debajo de tus expectativas, no te apresures a culpar al modelo: **revisa primero tu Harness**.

## Conclusión

Al final de su artículo, Anthropic dejó una frase digna de reflexión:

> «A medida que los modelos sigan avanzando, el espacio de combinaciones interesantes de Harness no se reducirá; se desplazará. Y el trabajo del ingeniero de IA consiste precisamente en descubrir sin descanso la siguiente combinación.»

Esto significa que cuanto más potente es el modelo, más complejas son las tareas que puedes encomendarle mediante un buen Harness. El Harness no es una «muleta» para compensar las limitaciones del modelo, sino el «motor» que libera todo su potencial.

Si acabas de empezar con Claude Code, enfócate primero en escribir un buen `CLAUDE.md` (mantenlo conciso, con menos de 60 líneas basta) y añade uno o dos Hooks que resuelvan problemas reales de tu día a día: ese ya es un excelente punto de partida para tu Harness.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Claude Code Subagent en práctica: reescribiendo 20 artículos de blog en paralelo](/es/2026/03/25/ai-tools/claude-code-subagent-practice/)
- Lectura recomendada: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/) (10 entregas sobre proyectos reales, análisis de errores frecuentes y hábitos diarios)
