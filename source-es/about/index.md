---
title: Acerca de
date: 2026-03-11 13:27:23
updated: 2026-12-03 19:15:00
---

## Sobre mí

Soy un ingeniero de software centrado en Linux que trabaja a diario desde la terminal, perfecciona sus herramientas de desarrollo y documenta cada obstáculo real junto con la solución que terminó funcionando en producción.

Mi stack diario es **Ubuntu / Zsh / Vim + Go / Python / K3s**, y mis herramientas principales de programación con IA son **Google Antigravity (`agy` CLI)** y **Claude Code**. Más allá de quedarme en cómo redactar un buen prompt, me enfoco en **cómo lograr que múltiples agentes de IA colaboren de forma fiable en repositorios de negocio reales y entornos de escritorio cotidianos** mediante Rules, Skills, Hooks, MCP, aislamiento en sandbox y scripts de resguardo.

## Sobre este blog

Aquí documento experiencia de ingeniería de primera mano con herramientas para desarrolladores: tropiezos reales, mecanismos internos desmontados, scripts propios y flujos de trabajo probados en entornos reales. Todos los artículos buscan ser **reproducibles en configuración, verificados con comandos reales y claros en sus compromisos técnicos**.

Actualmente el contenido se centra en tres áreas principales:

- **Google Antigravity (AGY)**: desde la arquitectura general y el uso diario de la CLI hasta el aislamiento multisesión, proxies MCP con carga diferida y extensiones personalizadas
- **Claude Code e ingeniería con IA**: lectura en profundidad de la documentación oficial, diseño de Agent Harness, guardrails con Hooks y flujos de trabajo en proyectos reales
- **Entorno de desarrollo Linux y terminal**: Vim, configuración de escritorio GNOME y productividad diaria en consola

## 5 artículos imprescindibles para empezar

Si es tu primera visita, estos cinco artículos resumen mejor el enfoque técnico del blog:

1. **[Control paralelo de Chrome desde múltiples sesiones sin colisiones: propiedad de pestañas, exclusión mutua de escritorio y sexto color de estado](/es/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)**  
   ¿Cómo evitar que varias sesiones de `agy` cierren las pestañas de las demás o se roben el foco al controlar el navegador y el escritorio a la vez? Análisis práctico de un proxy MCP bidireccional basado en CDP `targetId`, bloqueos de arrendamiento de entrada física y un indicador de estado de terminal de seis colores.
2. **[Aislamiento de .agent/ a nivel de proyecto, Hooks de doble protocolo y plugins de solo lectura para DB/Redis](/es/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)**  
   Pensado para repositorios compartidos donde conviven varios desarrolladores y herramientas de IA: aislamiento sin contaminación de directorios, Hooks de doble protocolo resistentes a escapes con `bash -c`/`python -c` y plugins de consulta de solo lectura en K3s sin credenciales en el repositorio ni expuestas en `ps aux`.
3. **[El motor detrás de las capacidades de Claude Code: entendiendo Agent Harness a fondo](/es/2026/03/31/ai-tools/claude-code-harness-engineering/)**  
   Más allá de los trucos de conversación puntual: una mirada arquitectónica al andamiaje (Harness) que envuelve al LLM y por qué determina si un agente puede completar con estabilidad tareas complejas de varias horas.
4. **[Flujo completo para escribir un blog con Claude Code: así gestiono más de 30 artículos](/es/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)**  
   Revisión real del propio flujo editorial de este blog: cómo encadenar Skills, guardrails con Hooks y GitHub Actions para convertir la redacción, la validación y el despliegue en un pipeline automatizado.
5. **[Primeros pasos con Google Antigravity (AGY): cuatro puntos de entrada, estructura de directorios y mecanismos clave](/es/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)**  
   Mapa general para orientarse en AGY desde el primer día: cuándo elegir CLI, 2.0, IDE o SDK, cómo funciona la jerarquía de configuración y la evaluación de permisos en sandbox, con tabla comparativa frente a Claude Code.

## Las 4 series completas

### [Google Antigravity (AGY) Ingeniería en Práctica · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-advanced-series-index/)

Sin repetir el manual oficial: documenta los scripts de ingeniería, las decisiones de configuración y las lecciones aprendidas al llevar `agy` CLI a entornos diarios con múltiples repositorios, SSH, servidores MCP pesados, control concurrente multisesión y respaldo entre máquinas. Completa, 6 entregas.

### [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)

Centrada en `agy` CLI, recorre de forma sistemática Antigravity 2.0, IDE, Python SDK, extensiones personalizadas y orquestación multiagente con diagramas de arquitectura, flujos y ejemplos reales en terminal. Completa, 15 entregas.

### [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)

Proyectos reales en producción, análisis de errores frecuentes y hábitos de trabajo diario. Ideal para desarrolladores que ya dominan lo básico de Claude Code y quieren integrarlo de forma estable en su flujo de desarrollo. Completa, 10 entregas.

### [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)

Lectura detallada de la documentación oficial combinada con experiencia práctica: desde el uso básico hasta Hooks, Skills, Subagents, MCP y Agent Harness. Completa, 32 entregas.

## Entorno Linux

- **[Guía de instalación y configuración de vimplus en Ubuntu](/es/2026/04/01/linux-tools/vimplus-setup/)**: configuración reproducible de Vim para el desarrollo diario en terminal.
- **[Guía de configuración del entorno de escritorio GNOME en Ubuntu 22.04](/es/2026/04/02/linux-tools/gnome-setup/)**: ajustes prácticos de estética, atajos y productividad para el escritorio Linux.

## Contacto

- GitHub: [@hippo0913](https://github.com/hippo0913)
- Si encuentras alguna configuración obsoleta, un comando que falla o una solución de ingeniería más limpia, no dudes en dejar un comentario al final del artículo o abrir una conversación en GitHub.
