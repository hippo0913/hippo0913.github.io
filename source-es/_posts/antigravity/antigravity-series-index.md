---
title: "Guía Práctica de Google Antigravity (AGY) · Índice de la Serie"
date: 2026-11-28 16:00:00
updated: 2026-11-28 20:05:00
tags:
  - Antigravity
  - Gemini
  - Flujo de Trabajo e Introducción
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 0
sticky: 30
description: "Índice de la serie práctica de 15 entregas en un solo nivel sobre Google Antigravity (AGY): alineada por completo con los módulos del manual oficial y centrada en agy CLI, cubriendo modelos y presupuesto de contexto, comandos slash clave, personalización con Rules/Skills/Hooks/MCP/Plugins, multi-agente y Sidecars, escritorio/IDE/navegador, sandbox de seguridad y Python SDK."
cover: /img/antigravity/series-cover.webp
---

Esta es una serie dedicada exclusivamente a **Google Antigravity (AGY)**, totalmente independiente de la serie anterior de Claude Code publicada en este blog.

En el trabajo diario utilizo principalmente `agy` CLI, combinándolo también con la aplicación de escritorio Antigravity 2.0, el IDE y el Python SDK. Toda la serie adopta una **estructura plana de 15 entregas**, alineada uno a uno con los 5 grandes módulos del manual oficial en `antigravity.google/docs/`. Cada artículo combina salidas verificadas en entorno local, ejemplos reales de configuración y problemas reales encontrados en la práctica, acompañados de diagramas de arquitectura, flujos o capturas reales de terminal para servir como manual de consulta rápida en el día a día.

<!-- more -->

---

## Hoja de ruta de la serie

Las 15 entregas se organizan en 5 etapas: primero cubrimos los primeros pasos, el CLI, la gestión de modelos y contexto, y los comandos integrados de flujo de trabajo; en el bloque central profundizamos en los 5 mecanismos principales de personalización y extensión; después abordamos la automatización multi-agente, las interfaces multiplataforma y la integración con el navegador; y cerramos con el sandbox de permisos y el Python SDK:

{% mermaid %}
flowchart TD
    S0["#0 Índice de la serie (página actual)"] --> S1["#1 Primeros pasos con AGY: cuatro entradas y estructura"]
    S1 --> S2["#2 Flujo diario con agy CLI y comandos frecuentes"]
    S2 --> S3["#3 Selección de modelos, Thinking Levels y contexto"]
    S3 --> S4["#4 Comandos clave: /plan /learn /goal /grill-me /boost"]

    subgraph CUSTOM["Personalización y sistema de extensiones"]
        S5["#5 Rules: AGENTS.md / GEMINI.md y presupuesto"]
        S6["#6 Skills: carga progresiva con SKILL.md"]
        S7["#7 Hooks: interceptación y reescritura con hooks.json"]
        S8["#8 MCP y MCP Apps"]
        S9["#9 Plugins y configuración compartida en equipo"]
    end

    S4 --> S5
    S5 --> S6
    S6 --> S7
    S7 --> S8
    S8 --> S9

    subgraph AUTO["Multi-agente y automatización en segundo plano"]
        S10["#10 Subagents / Swarm / Python Workflows"]
        S11["#11 Sidecars y tareas programadas con /schedule"]
    end

    subgraph SURFACE["Multiplataforma y navegador"]
        S12["#12 Antigravity 2.0 y Remote Control"]
        S13["#13 IDE, extensiones de editores y navegador"]
    end

    S9 --> S10
    S10 --> S11
    S1 --> S12
    S12 --> S13

    S11 --> S14["#14 Motor de permisos, sandbox y gobernanza empresarial"]
    S13 --> S14
    S14 --> S15["#15 Python SDK y guía de migración desde Claude Code"]
{% endmermaid %}

---

## Índice de artículos

### 1. Primeros pasos y mecanismos clave

| # | Artículo | Módulos oficiales alineados y contenido principal | Estado |
| :-: | :--- | :--- | :-: |
| 01 | [Primeros pasos con Google Antigravity (AGY): cuatro puntos de entrada, estructura de directorios y mecanismos clave](/es/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) | `overview` / `getting-started`: elección entre las cuatro modalidades de producto, flujo `/plan`, estructura de directorios, evaluación de sandbox y comparativa con Claude Code | ✅ Publicado |
| 02 | [Flujo diario con `agy` CLI y comandos de alta frecuencia](/es/2026/11/28/antigravity/02-agy-cli-daily-workflow/) | `cli/reference` / `cli/best-practices`: autenticación y `settings.json`, `@`/`!`, modos y niveles de ejecución, modo headless `-p` y JSON Schema | ✅ Publicado |
| 03 | [Selección de modelos, Thinking Levels y gestión de tokens de contexto](/es/2026/11/28/antigravity/03-models-thinking-and-context-budget/) | `models` / `learn/context-and-tokens`: `agy models`, niveles de profundidad de razonamiento, Orchestrator multimodelo, `/context` y `/compact`, carga diferida de MCP | ✅ Publicado |
| 04 | [Comandos clave de flujo de trabajo: `/plan`, `/learn`, `/goal`, `/grill-me` y `/boost`](/es/2026/11/28/antigravity/04-core-workflow-slash-commands/) | `commands/*` / `commands/learn`: criterios de uso de comandos slash de alto valor, consolidación automática de Rules y Skills con `/learn`, tareas de larga duración y revisión en profundidad | ✅ Publicado |

### 2. Personalización y sistema de extensiones

| # | Artículo | Módulos oficiales alineados y contenido principal | Estado |
| :-: | :--- | :--- | :-: |
| 05 | [Rules: descubrimiento jerárquico de `AGENTS.md` / `GEMINI.md` y presupuesto de contexto](/es/2026/11/28/antigravity/05-rules-agents-md-and-budget/) | `rules`: recorrido ascendente hasta la raíz de Git, `.agents/rules/`, límite de 24 KB por archivo, presupuesto de 20,000 tokens con degradación gradual y buenas prácticas de redacción | ✅ Publicado |
| 06 | [Skills: carga progresiva con `SKILL.md` y paquetes de flujo personalizados](/es/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) | `skills`: principio de revelación progresiva, convención de directorios `SKILL.md` + `scripts/` + `references/` y creación de un Skill de proyecto desde cero | ✅ Publicado |
| 07 | [Hooks: interceptación del ciclo de vida y reescritura de parámetros con `hooks.json`](/es/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) | `hooks`: eventos del ciclo de vida, bloqueo y reescritura `overwrite` en `PreToolUse`, hook `Stop` y prevención de bucles infinitos con `continuationActive` | ✅ Publicado |
| 08 | [MCP y MCP Apps: integración de herramientas externas e interfaces embebidas `ui://`](/es/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) | `mcp` + MCP Apps: transporte Stdio / Streamable HTTP, configuración de `mcp_config.json`, carga diferida de herramientas y vistas interactivas embebidas con `ui://` | ✅ Publicado |
| 09 | [Plugins y colaboración en equipo: `plugin.json`, Marketplace y herencia de configuración](/es/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/) | `plugins` + `json_configs`: manifiesto `plugin.json`, `agy plugin install`, herencia y filtrado en `skills.json`/`plugins.json` e importación externa | ✅ Publicado |

### 3. Multi-agente y automatización en segundo plano

| # | Artículo | Módulos oficiales alineados y contenido principal | Estado |
| :-: | :--- | :--- | :-: |
| 10 | [Orquestación multiagente: Subagents, `/swarm` y Python Workflows](/es/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/) | `subagents` / `/swarm` / `run_workflow`: criterios para elegir entre los tres modos de orquestación, aislamiento de espacios de trabajo `inherit`/`branch`/`share` y scripts de fan-out en práctica | ✅ Publicado |
| 11 | [Sidecars y tareas programadas: `/schedule`, `/automation` y `sidecar.json`](/es/2026/11/28/antigravity/11-sidecars-schedule-and-automations/) | `sidecars` / `/schedule` / `/automation`: expresiones Cron y temporizadores únicos, configuración de servicios residentes en segundo plano y gestión de su ciclo de vida | ✅ Publicado |

### 4. Interfaces multiplataforma e integración con navegador

| # | Artículo | Módulos oficiales alineados y contenido principal | Estado |
| :-: | :--- | :--- | :-: |
| 12 | [Aplicación de escritorio Antigravity 2.0 y Remote Control](/es/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) | Antigravity App + Remote Control: barra lateral y paneles auxiliares, gestión de sesiones en paralelo y control remoto de sesiones locales desde móvil o navegador | ✅ Publicado |
| 13 | [Antigravity IDE, extensiones para editores principales y automatización de navegador](/es/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) | `ide/*` / `ide/extensions` / `ide/browser`: tres modos (Tab/Inline/Agent), extensiones para VS Code/JetBrains/Zed/Xcode, navegador integrado y Chrome DevTools MCP | ✅ Publicado |

### 5. Aislamiento de seguridad y desarrollo con SDK

| # | Artículo | Módulos oficiales alineados y contenido principal | Estado |
| :-: | :--- | :--- | :-: |
| 14 | [Motor de permisos, sandbox de terminal a nivel de SO y gobernanza empresarial](/es/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/) | `permissions` / `sandbox` + Enterprise: árbol de reglas `Deny > Ask > Allow`, sandbox en Linux/macOS/Windows, Gemini Enterprise y `admin_settings.json` | ✅ Publicado |
| 15 | [Desarrollo avanzado con Python SDK y guía completa de migración desde Claude Code](/es/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) | Antigravity SDK + migración en `getting-started`: lectura asíncrona en streaming de `thoughts`/`tool_calls` con `google-antigravity` y lista de verificación para migrar sin fricciones desde Claude Code | ✅ Publicado |

---

## Cómo leer la serie para ahorrar tiempo

- **Si acabas de instalar `agy`**: empieza por `#1` → `#2` → `#3` → `#4` para dominar la interacción diaria, optimizar el consumo de tokens y aprovechar los comandos clave.
- **Si quieres integrarlo en el repositorio del equipo**: concéntrate en `#5` (Rules), `#6` (Skills), `#7` (Hooks), `#9` (compartir Plugins) y `#14` (permisos y sandbox).
- **Si haces automatización frontend / full-stack**: revisa `#8` (MCP Apps), `#10` (multi-agente) y `#13` (automatización de navegador).
- **Si vienes de Claude Code**: consulta primero la tabla de equivalencias en `#1` y luego céntrate en `#5`, `#7`, `#9` y la lista de migración en `#15`.

---

## Serie hermana · Ingeniería en práctica

Si prefieres saltarte los fundamentos y pasar directamente a los scripts reales y análisis post-mortem sobre `agy` CLI en aislamiento multi-repositorio, SSH, proxy de carga diferida para MCP pesados, grupos de pestañas por sesión en Chrome y respaldo entre máquinas, puedes continuar con la serie hermana ya finalizada:

- 👉 [Google Antigravity (AGY) Ingeniería en Práctica · Índice de la Serie (6 entregas)](/es/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 👉 [FAQ práctico de Google Antigravity (AGY): instalación, /fork, Browser Extension y resolución de problemas](/es/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 👉 [Google Antigravity (AGY) vs Claude Code: guía práctica de selección y coexistencia](/es/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)

👉 Primera entrega: [Primeros pasos con Google Antigravity (AGY): cuatro puntos de entrada, estructura de directorios y mecanismos clave](/es/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)

---

*Historial de actualizaciones: 2026-11-28 se inició la serie publicando el índice junto con #1 y #2; posteriormente se amplió a una hoja de ruta de 15 entregas en un solo nivel alineada con el manual oficial de Antigravity, y actualmente está completa (#1 a #15 publicadas).*
