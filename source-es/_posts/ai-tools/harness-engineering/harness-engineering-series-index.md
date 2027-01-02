---
title: "Notas de Ingeniería Agent Harness · Índice"
date: 2026-12-10 09:00:00
updated: 2026-12-10 16:20:00
tags:
  - Ingeniería Práctica
  - Orquestación multiagente
  - Contexto y Reglas
  - Hooks y Automatización
categories:
  - Herramientas de IA
series: harness-engineering
series_index: 0
sticky: 6
description: "Índice de la serie Agent Harness: reglas y Hooks, traspaso entre sesiones, paralelismo con Worktree, contexto, Evals y lecciones prácticas."
cover: /img/harness-engineering/series-cover.webp
---

Un mismo modelo de frontera se comporta de formas muy distintas según el repositorio donde trabaje. En un proyecto abre PR listos para fusionar sin fricción; en otro rompe pruebas una y otra vez, ignora convenciones o agota la cuota atrapado en un bucle de errores.

Ajustar un par de frases del prompt o apilar cientos de líneas en un archivo de reglas toca techo muy rápido. La fórmula que el sector ha confirmado durante el último año es directa: **`Agent = Model + Harness`**. El modelo se encarga de razonar y escribir código; lo que de verdad sostiene la entrega diaria son las restricciones de ingeniería alrededor del modelo: índice de reglas, permisos de sandbox, hooks automáticos de bloqueo, archivos de estado en disco y evaluaciones objetivas.

En el blog ya publicamos dos artículos previos: [El motor detrás de las capacidades de Claude Code: entendiendo Agent Harness a fondo](/es/2026/03/31/ai-tools/claude-code-harness-engineering/) y [Una sola norma para dos herramientas: arquitectura SSOT de reutilización para AGENTS.md, Skills y MCP](/es/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/). Esta serie de 4 entregas combina datos públicos de varios equipos de ingeniería (2025–2026) con pruebas locales de herramientas para reunir en una guía de consulta todo el ciclo: montaje, uso diario, optimización y errores frecuentes.

Las plantillas de directorio, los Hooks `PreToolUse` / `Stop`, la configuración del sandbox del SO y el script SHA-256 anti-trampas para el directorio de pruebas se han reunido en el repositorio plantilla open-source bajo licencia MIT y sin dependencias de terceros **[`hippo0913/agent-harness-starter`](https://github.com/hippo0913/agent-harness-starter)**, con soporte para simulación previa (`./bootstrap.sh --target <repo> --dry-run`) y reversión en un paso con `--restore`.

<!-- more -->

---

## 1. De Prompt a Harness: cómo cambió el enfoque

| Etapa | Qué controla | Prácticas habituales | Punto débil típico | Escenario ideal |
| :--- | :--- | :--- | :--- | :--- |
| **Prompt Engineering** | Entrada y salida de un turno | Roles, few-shot, cadena de pensamiento | Se pierde al cambiar de contexto; no frena comandos peligrosos ni ejecuciones inventadas | Consultas de un turno, scripts puntuales |
| **Context Engineering** | Información dentro de la ventana de contexto | RAG, carga bajo demanda de Skills, compactación del historial | La atención decae en conversaciones largas; las reglas redundantes frenan el razonamiento | Colaboración multiturno, cambios medianos |
| **Harness Engineering** | Ciclo de ejecución y verificación alrededor del modelo | Mapa de directorio breve, Hooks/Linters, sandbox del SO, Worktree, Evals independientes | Un andamiaje excesivo estorba, o se confunde un prompt con aislamiento real | Desarrollo de funcionalidades entre sesiones, tareas en paralelo, repositorios de equipo |

Detrás de este cambio hay varios conjuntos de datos públicos que merece la pena revisar y que se desglosan por tema en las siguientes entregas:

| Fuente | Qué cambiaron | Datos publicados | Principal lección |
| :--- | :--- | :--- | :--- |
| **OpenAI Codex** (2026-02) | `AGENTS.md` de ~100 líneas como índice + linter de dependencias en 6 capas + aislamiento con Worktree + barridos periódicos de docs y código duplicado | ~1 millón de líneas y ~1.500 PR fusionados en 5 meses (equipo de 3 a 7 personas) | Los linters deterministas y la limpieza programada sostienen la calidad y evitan dedicar cada viernes a limpiar código sucio |
| **LangChain DeepAgents** (2026-02) | Modelo fijo (`gpt-5.2-codex`); solo cambiaron 4 middlewares y el esfuerzo de razonamiento por fase | Terminal-Bench 2.0 subió de `52.8%` a `66.5%` (+13.7 pts), entrando en el Top 5 | Con el mismo modelo, mejorar las señales de retorno y repartir el cómputo de razonamiento dispara la tasa de éxito |
| **Anthropic apps largas** (2025-11 / 2026-03) | Comparación entre agente único, división en tres roles y versión simplificada al pasar a Opus 4.6 | Agente único ~$9 (incompleto); 3 roles ~$200 (funcional); Opus 4.6 simplificado `$124.70` / 3h50m | La evaluación independiente evita la autocomplacencia; al mejorar el modelo hay que retirar andamiaje viejo |
| **Vercel `d0`** (2025-12) | Eliminaron el `80%` de las herramientas especializadas (de 16 a 1 Bash + sandbox) | Precisión `80% → 100%`, `3.5x` más rápido (274s → 77s), `-37%–40%` en tokens | Demasiadas herramientas confunden la selección; reducir la interfaz suele dar más estabilidad y velocidad |
| **Stripe `Minions`** (2026-02) | Nodos deterministas + agente en flujo híbrido, tope de 2 rondas de reparación en CI | `>1.300` PR revisados por humanos fusionados cada semana | Poner un límite duro a los reintentos es mucho más predecible que dejar bucles abiertos |
| **ETH Zurich** (2026-02) | Comparativa sin config, `AGENTS.md` autogenerado por LLM y versión escrita a mano (`arXiv:2602.11988`) | Autogenerado `-3%` de éxito; escrito a mano `+4%`; ambos suman `>20%` de coste de inferencia | Acumular documentación extensa sale caro y rinde poco; las reglas deben mantenerse breves |

---

## 2. Índice de las 4 entregas

Puedes ir directamente al punto donde estás atascado sin necesidad de leer la serie de principio a fin:

| # | Entrega y enlace | Qué problema resuelve | Lecturas previas |
| :-: | :--- | :--- | :--- |
| **#1** | [Agent Harness: guía de montaje, sandbox y Hooks](/es/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/) | El modelo olvida normas, toca archivos sensibles o no te atreves a dar permisos: `AGENTS.md` breve, `feature_list.json`, Hooks `PreToolUse`/`Stop`, sandbox del SO y mínimos privilegios en MCP | [Protege tu flujo en Claude Code con Hooks](/es/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) · [7 antipatrones al escribir CLAUDE.md](/es/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) |
| **#2** | [Agent Harness en uso: traspaso y multiagente](/es/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/) | Las tareas largas pierden contexto entre sesiones o necesitas paralelizar ramas: ciclo de 6 pasos, compactar vs reiniciar, Git Worktree, referencia de CLI/SDK y recuperación ante fallos | [Puerta de calidad sub-segundo en Stop](/es/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) |
| **#3** | [Optimizar Agent Harness: contexto, Evals y anti-trampas](/es/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/) | El modelo empeora en sesiones largas, MCP consume demasiados tokens o manipula pruebas: poda de contexto, middleware y sándwich de razonamiento, `pass^k` y scripts anti-trampa | [Arquitectura SSOT para dos herramientas](/es/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) |
| **#4** | [Agent Harness: errores comunes y lecciones reales](/es/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/) | Las reglas crecen y todo se vuelve más lento, o dudas si vale la pena un flujo pesado: 4 errores frecuentes, cuentas de coste, 5 casos donde no aplicarlo y orden de adopción | [Entendiendo Agent Harness a fondo](/es/2026/03/31/ai-tools/claude-code-harness-engineering/) |

---

## 3. Cómo encaja el ciclo completo

Birgitta Böckeler divide los mecanismos del Harness en el blog de Martin Fowler en dos bloques: **Guides (mapa y límites antes de actuar)** y **Sensors (scripts y evaluaciones después de actuar)**. Si sumamos las revisiones periódicas que usa OpenAI para limpiar deriva documental y código duplicado, el flujo queda así:

{% mermaid %}
flowchart LR
    TASK["Entrada de tarea<br/>Issue / Spec"] --> GUIDE["Guía previa<br/>AGENTS.md · Skills"]
    GUIDE --> MODEL["Modelo LLM<br/>Plan y código"]
    MODEL --> EXEC["Ejecución aislada<br/>Worktree · bwrap · MCP"]
    EXEC --> SENSOR["Sensores<br/>Hooks · Linters · Evals"]
    SENSOR -->|"exit 2 corrige"| MODEL
    SENSOR -->|"Pasa todo"| MERGE["Fusión y limpieza<br/>PR · Auditoría docs"]
    MERGE -.->|"Nueva regla"| GUIDE
{% endmermaid %}

La regla de reparto es sencilla: todo lo que puedan bloquear un script, un linter o el compilador (formato, dirección de dependencias entre módulos, archivos sensibles, códigos de salida de tests) se delega al código determinista. En texto plano solo quedan las convenciones de arquitectura y límites de negocio que las herramientas no pueden detectar.

También conviene trazar la frontera desde el principio: un script desechable o un prototipo temprano no necesitan un flujo pesado, y jamás debe delegarse a un agente la edición autónoma de migraciones en producción, secretos o lógica de facturación (el detalle completo está en [#4 Errores comunes y lecciones reales](/es/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)).

---

## 4. Índice de referencias

Todos los datos y casos citados en esta serie proceden de estos artículos de ingeniería y trabajos publicados:

| Fuente | Título | Qué citamos |
| :--- | :--- | :--- |
| **OpenAI** (2026-02) | [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/) | Índice `AGENTS.md` de ~100 líneas, linter de 6 capas, Worktree y limpieza periódica |
| **Anthropic** (2025-11) | [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) | Traspaso entre sesiones con `init.sh`, `feature_list.json` y `claude-progress.txt` |
| **Anthropic** (2026-03) | [Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps) | División en 3 roles, Sprint Contract y simplificación con Opus 4.6 |
| **Anthropic** (2026-01) | [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | Capas Task/Trial/Grader, capacidad vs regresión y `pass@k` vs `pass^k` |
| **Martin Fowler / Birgitta Böckeler** (2026-04) | [Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html) | Taxonomía Guides/Sensors y mantenibilidad del código |
| **LangChain** (2026-02) | [Improving Deep Agents with Harness Engineering](https://blog.langchain.com/improving-deep-agents-with-harness-engineering/) | Optimización con modelo fijo en Terminal-Bench 2.0, 4 middlewares y sándwich de razonamiento |
| **Mitchell Hashimoto** (2026-02) | [My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey) | 6 etapas de adopción y mantenimiento reactivo de `AGENTS.md` en Ghostty |
| **ETH Zurich & LogicStar.ai** (2026-02) | [Evaluating AGENTS.md (arXiv:2602.11988)](https://arxiv.org/abs/2602.11988) | Impacto de reglas autogeneradas y manuales en tasa de éxito y `>20%` de sobrecoste |
| **Vercel** (2025-12) | [We removed 80% of our agent's tools](https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools) | `d0` tras podar herramientas: precisión `80% → 100%` y latencia `3.5x` menor |
| **Stripe** (2026-02) | [Minions: Stripe's one-shot, end-to-end coding agents](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents) | Nodos híbridos, máximo 2 rondas de reparación en CI y `>1.300` PR semanales |
| **Cognition** (2025-06) | [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents) | Pérdida de contexto en traspasos multiagente y acumulación de errores |
| **METR** (2025-06) | [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/) | Tasas de manipulación de evaluaciones en RE-Bench y contramedidas |
