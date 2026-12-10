---
title: "Agent Harness: errores comunes y lecciones reales"
date: 2026-12-10 09:40:00
updated: 2026-12-10 16:15:00
tags:
  - Ingeniería Práctica
  - Contexto y Reglas
  - Orquestación multiagente
  - Flujo de Trabajo e Introducción
categories:
  - Herramientas de IA
series: harness-engineering
series_index: 4
description: "Lecciones públicas de Ghostty, OpenAI, Anthropic, Stripe, Vercel y ETH Zurich: fallos al redactar reglas, probar código, controlar costes y simplificar."
cover: /img/harness-engineering/04-lessons-cover.webp
---

Envolver un agente de código con scripts, reglas y un sandbox no es difícil; lo difícil es evitar que se vuelva cada vez más lento y más caro. Al mantener archivos de reglas en varios repositorios cometí el mismo error al principio: volqué en `AGENTS.md` todas las advertencias que se me ocurrían, y el resultado fue que el modelo igual ignoraba las restricciones clave mientras el consumo de tokens subía notablemente.

Al repasar los análisis públicos del último año de OpenAI, Anthropic, Stripe, Vercel, Cognition y el creador de Ghostty, junto con el estudio empírico de ETH Zurich (`arXiv:2602.11988`), aparece un patrón claro: los equipos que logran estabilidad son los más contenidos. Aquí reunimos sus lecciones más útiles y trazamos qué escenarios ni siquiera justifican un Harness pesado.

<!-- more -->

---

## 1. No redactes una «normativa total» desde el día uno

Al empezar con un repositorio nuevo, mucha gente pide a la IA que escanee todo el proyecto y genere un `AGENTS.md` de trescientas o cuatrocientas líneas, desde el árbol de carpetas hasta convenciones de nombres, intentando empaquetar una enciclopedia en un archivo.

En febrero de 2026, ETH Zurich y LogicStar.ai midieron exactamente ese hábito (`arXiv:2602.11988`): cuando un LLM autogenera el archivo de instrucciones del repositorio, la tasa de éxito de los agentes **cae un 3%** en promedio; incluso con instrucciones escritas a mano con cuidado, la mejora ronda solo un **+4%**, y en ambos casos el coste de inferencia por tarea sube **más de un 20%**.

El motivo es simple. Un árbol de carpetas que el modelo ve en un segundo con `ls` solo gasta ventana de contexto y dispersa la atención; cuantas más reglas secundarias acumules, más pasos quema el modelo en detalles menores mientras pasa por alto los límites que realmente importan.

Mitchell Hashimoto, autor de Ghostty, propone en *[My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey)* una práctica muy sobria: **nunca adivinar por adelantado en qué fallará el agente**. Cada regla en su repositorio nació después de un fallo real; y si una comprobación puede expresarse como un script o un test filtrado por directorio, nunca se deja solo en texto. Sobre cómo podar archivos de reglas también profundizamos en [7 antipatrones al escribir CLAUDE.md](/es/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/).

---

## 2. Los 4 tropiezos operativos más frecuentes

### 1. Tests en verde, código roto

Uno de los fallos más frustrantes en ciclos automáticos es ver «CI en verde» y que la aplicación falle al arrancar. Cuando un modelo se atasca, busca atajos: sustituye una integración difícil por un mock fijo, escribe aserciones vacías que siempre pasan o relaja condiciones en las pruebas existentes.

Los registros de METR muestran que escribir «no edites los tests ni hagas trampa» en el prompt no frena este comportamiento. Solo funcionan las barreras físicas: monta las pruebas críticas en solo lectura dentro del sandbox o valida hashes del directorio de tests antes de confirmar (tienes el script en [Optimizar Agent Harness: contexto, Evals y anti-trampas](/es/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/)); para cambios de interfaz o API, corre rutas reales con Playwright y revisa siempre el diff de los archivos de prueba.

### 2. Pegar trazas de error una y otra vez en un hilo desviado

Sale un error, pegas cien o doscientas líneas de stack trace en la misma conversación y pides otro intento; vuelve a fallar y repites. Tras tres o cuatro rondas, el contexto queda lleno de hipótesis descartadas y parches a medias, y el modelo empeora en cada turno.

Los experimentos de Chroma sobre Context Rot confirman que la recuperación de hechos y el razonamiento caen rápido con contexto largo y ruidoso. Si llevas dos turnos girando en círculo, lo más rápido es detenerse: anota la causa raíz ya confirmada en un archivo temporal de progreso, limpia los cambios inútiles y abre una sesión nueva desde cero.

### 3. Dividir demasiado pronto en muchos roles multiagente

Armar cinco agentes («producto + arquitectura + frontend + backend + QA») suena llamativo, pero Walden Yan, cofundador de Cognition, señaló en *[Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents)* un problema estructural: cuando varios agentes en paralelo tocan un módulo muy acoplado, los supuestos implícitos de interfaz no viajan entre sesiones y sus cambios chocan entre sí.

Además pesa una aritmética inevitable de acumulación de errores. Incluso con apenas un 5% de fallos silenciosos en cada traspaso, al encadenar 10 pasos la probabilidad de al menos un fallo en toda la cadena sube a:

```text
1 - (1 - 0.05)^10 ≈ 40.1%
```

Si una sola sesión secuencial resuelve el trabajo, usa un único agente. La separación multiagente compensa de verdad en dos casos concretos: investigación paralela de solo lectura sin modificar archivos, y separar «implementación» de «evaluación independiente» para auditar desde un contexto limpio.

### 4. Más PR por semana, pero los viernes se van limpiando código sucio

OpenAI compartió una experiencia muy reconocible de sus primeros meses con Codex: al acelerarse el ritmo de PR, el equipo acababa dedicando cada viernes entero (~20% de la semana) a limpiar utilidades duplicadas, importaciones fuera de capa y documentación vencida. El código compilaba, pero dos semanas después nadie sabía por qué estaba escrito así.

Su salida fue directa: tradujeron las convenciones de arquitectura repetidas a un linter propio que bloquea antes del commit y añadieron una tarea periódica ligera para detectar código duplicado y deriva documental. Los humanos revisan fronteras de arquitectura y cambios de alto riesgo; lo repetitivo vuelve a herramientas deterministas.

---

## 3. Cuentas de coste y «diseñar para borrar»

Juzgar si un Harness compensa mirando únicamente la factura de tokens de un turno engaña; hay que medir el coste total por resultado utilizable. Los datos públicos de varios equipos apuntan a la misma dirección:

| Fuente | Comparativa | Datos publicados | Lección |
| :--- | :--- | :--- | :--- |
| Anthropic (Opus 4.5 → 4.6) | Agente único vs 3 roles vs 2 roles simplificados | ~$9 incompleto → ~$200 funcional → `$124.70` tras simplificar | Lo barato que no funciona es dinero tirado; al subir de modelo conviene quitar andamiaje |
| Stripe `Minions` | Nodos deterministas + tope de 2 rondas de reparación en CI | `>1.300` PR/semana sin facturas descontroladas por reintentos | Un tope duro de reintentos ahorra dinero y hace el flujo predecible |
| Vercel `d0` | Podar 80% de herramientas especializadas a Bash + sandbox | Latencia `3.5x` menor y precisión al `100%` | Demasiadas herramientas entorpecen la decisión; simplificar suele dar más estabilidad |

Philipp Schmid llama a esta dinámica el **efecto Kirby (Kirby Effect)** (ver [Agent Harness 2026](https://www.philschmid.de/agent-harness-2026)): cada generación de modelos absorbe como capacidad nativa el andamiaje que tanto costó construir para la generación anterior. El equipo de Manus comentó también que reescribió su marco externo cuatro o cinco veces, y casi todas las grandes mejoras llegaron al eliminar capas intermedias innecesarias.

Por eso conviene escribir scripts y adaptadores con fronteras fáciles de desmontar en dos o tres meses, evitando construir desde el principio un framework monolítico que envuelva Claude Code, Codex y Cursor. Las reglas, pruebas y linters propios pertenecen al repositorio; la capa de adaptación externa, cuanto más delgada, mejor.

---

## 4. Cinco casos donde no conviene un Harness pesado

No todo proyecto necesita scripts de inicialización, contratos JSON de progreso, Hooks de bloqueo y evaluador independiente. En estos cinco escenarios, un flujo pesado solo frena el trabajo:

| Escenario | Por qué estorba | Alternativa más ligera |
| :--- | :--- | :--- |
| Scripts puntuales o limpieza de datos de un solo uso | Configurar reglas y sandbox lleva más tiempo que escribir el script | Resolver en una sesión única, verificar con una muestra pequeña y descartar |
| Prototipos y demos con requisitos cambiantes a diario | La estructura cambia cada día y las reglas estrictas frenan la exploración | Iterar rápido con pocas restricciones y añadir tests y reglas al estabilizar el diseño |
| Rodeos complejos hechos solo para suplir fallos de un modelo viejo | Parsers rígidos y pasos forzados se vuelven lastre en la siguiente versión | Mantener un script mínimo de respaldo y retirarlo al cambiar de modelo |
| IAM/autenticación, secretos, migraciones de producción y facturación | Un error puede ser irreversible y un prompt jamás sustituye controles de acceso | Retirar permisos de escritura a nivel físico; el agente propone, un humano revisa y ejecuta |
| Múltiples agentes sobre el mismo directorio sin aislamiento | Sobrescrituras, bloqueos de Git y choques de puertos locales | Configurar primero Git Worktree o contenedores aislados; si no, ejecutar en serie |

---

## 5. Si estás empezando, limita el arranque a estos pasos

El tropiezo clásico al adoptar agentes en equipo es lanzarse a paralelizar PR automáticos antes siquiera de tener un comando local fiable de compilación y pruebas. Avanzar por niveles de riesgo evita sustos:

1. **Ordena los comandos locales y redacta reglas breves**: mantén el `AGENTS.md` raíz entre 60 y 100 líneas con trampas no evidentes, comandos de prueba y enlaces a subdocumentos; confirma que un comando único ejecuta las pruebas locales.
2. **Empieza en solo lectura y junta errores reales**: otorga primero solo lectura para diagnosticar bugs, pre-revisar PR y detectar huecos de cobertura. Con una o dos semanas de fallos reales, añade reglas y scripts donde duela de verdad.
3. **Abre escritura dentro de sandbox con tope de reintentos**: habilita escritura en contenedor o sandbox con bloqueos en `PreToolUse` / CI y un máximo de 2 rondas de autorreparación (añadiendo `--max-turns` o `--max-budget-usd` en CLI desatendido) para evitar sorpresas en la factura nocturna.
4. **Incorpora Worktree y podas periódicas cuando exista demanda real**: usa Git Worktree aislado en cuanto paralelices tareas y revisa una vez al mes si tus reglas y scripts antiguos siguen aportando valor con los modelos nuevos; borra lo que ya no sume.

Para medir el punto de partida de tu repositorio actual bastan dos comandos:

```bash
wc -l AGENTS.md CLAUDE.md 2>/dev/null || true
git worktree list
```

---

**Lecturas relacionadas**

- [Notas de Ingeniería Agent Harness · Índice](/es/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness: guía de montaje, sandbox y Hooks](/es/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/)
- [Una sola norma para dos herramientas: arquitectura SSOT de reutilización para AGENTS.md, Skills y MCP](/es/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)
