---
title: "Google Antigravity (AGY) Ingeniería en Práctica · Índice de la Serie"
date: 2026-11-28 17:20:00
updated: 2026-12-09 13:30:00
tags:
  - Antigravity
  - Gemini
  - Ingeniería Práctica
categories:
  - Guía Práctica de Antigravity
series: antigravity-advanced
series_index: 0
sticky: 40
description: "Índice de la serie de ingeniería práctica con Google Antigravity (AGY) a nivel local y de proyecto: lanzador agyr y aislamiento de sesiones, barra de título en seis colores y notificaciones al perder el foco, proxy MCP de carga diferida y aislamiento de pestañas en Chrome, exclusión mutua del escritorio físico, puertas de calidad ultrarrápidas a nivel de proyecto, arquitectura de tres plugins y activación bajo demanda entre máquinas."
cover: /img/antigravity/adv-series-cover.webp
---

La otra serie, [Guía Práctica de Google Antigravity (AGY)](/es/2026/11/28/antigravity/antigravity-series-index/), cubre las funciones oficiales y el uso básico. Sin embargo, en cuanto llevas `agy` CLI a un entorno real durante varias semanas —con múltiples repositorios, desarrollo remoto por SSH y varios paneles de terminal en paralelo—, la configuración por defecto empieza a mostrar fricciones muy concretas:

- Al conectarte por SSH a la máquina de desarrollo tienes que repetir el flujo de inicio de sesión OOB cada vez;
- Al alternar entre varios repositorios resulta demasiado fácil reanudar por error una sesión perteneciente a otro directorio;
- Una vez configurados Chrome DevTools y Jira MCP, cada nueva sesión abre automáticamente una ventana del navegador y levanta un contenedor de Docker en segundo plano;
- Con tres o cuatro paneles de Terminator ejecutando tareas en paralelo, en cuanto cambias al navegador para consultar documentación pierdes por completo la pista de qué ventana quedó bloqueada en `ask_question` esperando tu decisión;
- En un mismo repositorio donde distintos compañeros utilizan Cursor, Codex, Claude Code y AGY, hace falta aislar las configuraciones de cada herramienta sin dejar de reutilizar los mismos scripts de guardrails subyacentes.

Esta serie `antigravity-advanced` no es un manual de producto: documenta directamente los scripts, las configuraciones, los compromisos de diseño y los problemas reales que tuve que resolver tanto en mi equipo local como en proyectos de producción.

<!-- more -->

---

## Kit open-source complementario

Si prefieres instalar los scripts directamente en lugar de copiarlos entrega por entrega, las utilidades principales de las partes #1, #2 y #5 (lanzador `agyr`, selector de sesiones por repositorio, proxy MCP de carga diferida con protección de pestañas en Chrome, exclusión mutua del escritorio físico e indicador de terminal en seis colores) están empaquetadas en **[`hippo0913/agy-multi-session-kit`](https://github.com/hippo0913/agy-multi-session-kit)** (licencia MIT, biblioteca estándar de Python 3 + Zsh/Bash, sin dependencias externas, con instalador por enlaces simbólicos y pruebas automáticas):

```bash
git clone https://github.com/hippo0913/agy-multi-session-kit.git
cd agy-multi-session-kit
./install.sh --dry-run   # Previsualiza todos los enlaces antes de instalar; nunca sobrescribe configuraciones existentes
./install.sh
```

---

## Hoja de ruta de la serie

Dividida en 6 entregas prácticas por dominio de problema, cada una acompañada de scripts ejecutables (saneados) y análisis post-mortem de los fallos encontrados:

{% mermaid %}
flowchart LR
    P1["#1 Lanzador y 5 colores<br/>agyr / agy-pick"] --> P2["#2 MCP diferido y pestañas<br/>stdio proxy / MV3"]
    P2 --> P3["#3 Aislamiento y solo lectura<br/>AST Hook / K3s MCP"]
    P3 --> P4["#4 Respaldo e inicio rápido<br/>sync.py / init.sh"]
    P4 --> P5["#5 Chrome multisesión<br/>targetId / mutex / 🟠"]
    P5 --> P6["#6 Puerta rápida y 3 plugins<br/>Stop Hook / strip_keys"]
{% endmermaid %}

---

## Índice de artículos

| # | Artículo | Problemas concretos que resuelve | Estado |
| :-: | :--- | :--- | :-: |
| 01 | [Mejorar la experiencia de arranque de `agy`: lanzador `agyr`, aislamiento de sesiones por directorio y notificaciones de terminal en cinco colores](/es/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) | Reutilizar el Keyring local sobre SSH, evitar abrir sesiones de otro repositorio por error, derivar el Project automáticamente sin hardcodear rutas, gestionar el control remoto con `systemd`, barra de título en cinco colores con alertas de escritorio al perder el foco y barra de estado de doble línea `agy-powerline` | ✅ Publicado |
| 02 | [Proxy MCP de carga diferida y grupos de pestañas por sesión en Chrome: arranque bajo demanda de navegador, contenedores y agrupación automática](/es/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) | Eliminar el desperdicio de recursos de lanzar Chrome o levantar un contenedor Jira en cada sesión; consultar `GetConversation` + una extensión MV3 propia para agrupar pestañas automáticamente según el título de la sesión de AGY | ✅ Publicado |
| 03 | [Aislamiento de `.agent/` a nivel de proyecto, Hooks de doble protocolo y plugins de solo lectura para DB/Redis](/es/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) | Desacoplar directorios entre múltiples herramientas, bloqueo estático de escapes AST/heredoc, reutilizar scripts unificados del repositorio mediante `--protocol agy` y sanitización de credenciales en plugins locales de solo lectura para PostgreSQL/Redis en K3s | ✅ Publicado |
| 04 | [Respaldo del entorno local de AGY, adaptación multiplataforma e inicialización en un solo comando](/es/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) | Reducir un directorio de 1.4 GB a un respaldo por lista blanca de 1.1 MB, fusión entre máquinas con `__HOME__`/`__NODE__` y `strip_keys`, puertas contra filtración de secretos, adaptación de scripts a macOS/Windows, ID fijo de extensión de Chrome e inicialización directa con `init.sh` | ✅ Publicado |
| 05 | [Control paralelo de Chrome desde múltiples sesiones sin colisiones: propiedad de pestañas, exclusión mutua de escritorio y sexto color de estado](/es/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) | Esquivar la trampa del `pageId` local mediante un proxy bidireccional basado en `targetId` de CDP + bloqueo por archivo para aislar la propiedad de pestañas y evitar robos de foco; bloqueo de exclusión mutua (mutex) con detección léxica para teclado/ratón físico; nuevo sexto color de estado `🟠` con ventana de retención anti-parpadeo de 15 s | ✅ Publicado |
| 06 | [De configuración local a ingeniería entre máquinas: puerta de calidad sub-segundo en Stop, arquitectura de tres plugins y activación bajo demanda](/es/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) | Puerta incremental en `Stop` en `<1s` + `transcriptPath` para erradicar bucles infinitos y falsos positivos en sesiones de solo lectura; separación en tres plugins nativos tras sondear el espacio de nombres MCP; `disable` persistente en servidores cloud mediante `strip_keys`; evaluación práctica y criterio de contención con `agy-usage` y Sidecars de solo lectura | ✅ Publicado |

---

## Lecturas previas recomendadas

Si estás dando tus primeros pasos con `agy` CLI, conviene leer antes las dos primeras entregas de la serie principal:
- [Primeros pasos con Google Antigravity (AGY): cuatro puntos de entrada, estructura de directorios y mecanismos clave](/es/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- [Flujo diario con `agy` CLI y comandos de alta frecuencia](/es/2026/11/28/antigravity/02-agy-cli-daily-workflow/)

👉 Entrega #1: [Mejorar la experiencia de arranque de `agy`: lanzador `agyr`, aislamiento de sesiones por directorio y notificaciones de terminal en cinco colores](/es/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)

---

*Historial de actualizaciones: 2026-12-09 se añadió el enlace al repositorio open-source complementario `hippo0913/agy-multi-session-kit`; 2026-12-01 se añadió la entrega #6 (puerta de calidad ultrarrápida a nivel de proyecto, arquitectura de tres plugins, activación bajo demanda entre máquinas y evaluación pragmática de componentes en segundo plano); 2026-11-30 se añadió la entrega #5 (aislamiento de propiedad de pestañas para control paralelo de Chrome, exclusión mutua de entrada de escritorio y sexto color de estado); 2026-11-28 se publicaron el índice y las primeras 4 entregas (#1 lanzador y notificaciones, #2 proxy MCP de carga diferida y grupos de pestañas, #3 defensas a nivel de proyecto y plugins de solo lectura, #4 respaldo local e inicialización multiplataforma).*
