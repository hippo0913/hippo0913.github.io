---
title: "Optimizar Agent Harness: contexto, Evals y anti-trampas"
date: 2026-12-10 09:30:00
updated: 2026-12-10 16:25:00
tags:
  - Ingeniería Práctica
  - Contexto y Reglas
  - MCP e Integración de Herramientas
  - Orquestación multiagente
categories:
  - Herramientas de IA
series: harness-engineering
series_index: 3
description: "Datos reales para optimizar Agent Harness: fatiga de contexto, recorte de MCP, middleware de LangChain, pass^k, anti-trampas en CI y auditoría de poda."
cover: /img/harness-engineering/03-optimization-cover.webp
---

En febrero de 2026, el equipo de LangChain publicó un experimento controlado muy elocuente: mantuvieron fijo el modelo `gpt-5.2-codex` y ajustaron únicamente el middleware externo y la asignación del esfuerzo de razonamiento. Con eso, su tasa de resolución en Terminal-Bench 2.0 (89 tareas de ingeniería en contenedores Docker) saltó del **52.8% (fuera del Top 30)** al **66.5% (Top 5)**, una ganancia neta de 13.7 puntos porcentuales.

Lograr semejante salto sin cambiar de modelo demuestra que la optimización del Harness sigue principios medibles. Aquí recopilamos los datos empíricos del último año sobre presupuesto de contexto, middleware de ejecución, evaluaciones (Evals), prevención de manipulación de recompensas (Reward Hacking) y simplificación al actualizar de modelo. Al final incluimos un script listo para CI que bloquea alteraciones sobre la carpeta de pruebas.

<!-- more -->

---

## 1. Reduce el ruido de contexto y el peso de las herramientas MCP

Tras montar un agente, el impulso habitual es volcar toda la documentación del proyecto y decenas de herramientas MCP en el contexto. Aunque la ventana anuncie 200k o 1M tokens, la precisión real de razonamiento cae mucho antes de tocar ese techo.

### 1. Context Rot: la ventana nominal no es memoria efectiva

En julio de 2025, el equipo de Chroma evaluó 18 modelos de frontera en ~195.000 llamadas en su estudio *Context Rot*, con resultados contundentes:

1. Al pasar de 10k a 100k+ tokens de entrada, el rendimiento global cae entre un **20% y un 50%**.
2. En el benchmark LongMemEval, la mayoría de modelos sufre pérdida clara de memoria alrededor de los **113k tokens**, muy por debajo del límite físico.
3. **Paradoja estructural del pajar (Haystack Structure Paradox)**: localizar un dato clave dentro de texto largo pero coherente resulta más difícil que entre fragmentos desordenados; el contexto irrelevante bien redactado distrae la atención de forma constante.

Cada fragmento de historial innecesario o esquema de herramienta sin usar reduce la relación señal-ruido del paso actual.

### 2. Recorte de MCP y eliminación de herramientas

Al conectar entre 50 y 150+ herramientas MCP, solo sus definiciones consumen entre **20k y 130k tokens** antes del primer mensaje. Comparativa de las técnicas publicadas con mediciones reales:

| Enfoque | Mecanismo | Datos medidos | Coste y cuándo aplicarlo |
| :--- | :--- | :--- | :--- |
| Tool Search Tool (Anthropic, 2025.11) | Declara herramientas con `defer_loading: true` y carga el esquema solo tras buscarlas | Ahorra ~**85%** de tokens de herramientas manteniendo Prompt Caching; precisión MCP en Opus 4 sube **49% → 74%**, en Opus 4.5 **79.5% → 88.1%** | Añade un turno de búsqueda; aporta poco con menos de 15 herramientas |
| Code Execution with MCP (Anthropic, 2025.11) | El agente escribe código para invocar herramientas en lote dentro de un sandbox y devuelve solo un resumen | Pipelines pesados bajan de **150.000 → 2.000 tokens (-98.7%)**; bucles complejos ahorran **37%**; con Tool Use Examples la precisión de parámetros pasa de **72% → 90%** | Requiere sandbox de código; ideal para agregación y filtrado de muchos datos |
| Aislamiento con Subagent (Anthropic, 2025.06) | Un orquestador Opus 4 delega búsquedas a subagentes Sonnet 4 en ventanas limpias que solo devuelven conclusiones | Mejora de **+90.2%** frente a un Opus 4 aislado | Consume unas **15x** más tokens que una charla normal; úsalo para investigación extensa de solo lectura, no para edición acoplada |
| Eliminar herramientas (Vercel `d0`, 2025.12) | Quitaron el 80% de herramientas a medida (de 16 a 1 Bash + sandbox) usando utilidades estándar de CLI | Precisión **80% → 100%**; latencia **3.5x menor (274s → 77s)**; **-37%–40%** en tokens y **-42%** en pasos | Requiere que el contenedor incluya los CLI necesarios y salidas limpias |

El orden más sensato va de menor a mayor coste: primero borra herramientas MCP sin uso en los últimos 30 días o reemplazables por un comando Bash; luego activa `defer_loading: true` y agrega ejemplos de uso a las frecuentes. Reserva la ejecución de código o subagentes para tareas que crucen varias fuentes de datos pesadas; levantar varios agentes para editar un solo archivo no compensa una factura 15 veces mayor. Para consolidar plantillas MCP entre herramientas revisa [Arquitectura SSOT para dos herramientas](/es/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/), y para evitar lecturas repetidas de archivos grandes consulta [Puerta de calidad sub-segundo en Stop](/es/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/).

---

## 2. Middleware de ejecución y reparto del esfuerzo de razonamiento

Aun con un contexto limpio, las tareas largas repiten tres fallos: gastar los primeros turnos inspeccionando el entorno, quedar en bucle editando el mismo error y dar por terminada la tarea tras pasar un único test parcial. La ganancia de +13.7 puntos en LangChain DeepAgents vino de cuatro middlewares ligeros y del reparto de razonamiento por fase.

### 1. Cuatro middlewares ligeros

El equipo de LangChain revisó primero trazas completas de ejecuciones fallidas en LangSmith y añadió cuatro piezas justo donde se concentraban los errores:

| Middleware | Cuándo interviene | Qué problema ataca | Implementación |
| :--- | :--- | :--- | :--- |
| `LocalContextMiddleware` | Antes de iniciar la sesión | Los primeros 3–5 turnos se van en `ls`, `pwd` y `which` | Inyecta al inicio el árbol de archivos, versiones de Python/Node y CLI disponibles |
| `PreCompletionChecklistMiddleware` | Justo antes de que el agente cierre | Da la tarea por lista tras un test local olvidando casos límite | Intercepta el cierre y obliga a contrastar lista de requisitos y prueba E2E |
| `LoopDetectionMiddleware` | Después de cada llamada a herramienta | Edita en círculo el mismo archivo repitiendo el error hasta agotar turnos | Detecta ediciones repetidas en la misma ruta o mismo código de salida e inyecta aviso para cambiar de enfoque |
| `TimeBudget` | Durante la ejecución | Pierde demasiado tiempo en detalles secundarios y expira el contenedor | Informa del tiempo restante según el avance para priorizar la ruta crítica |

Ninguno de estos componentes resuelve algoritmos por el modelo: solo aporta señales deterministas en los bordes. No apiles interceptores antes de inspeccionar tus propias trazas de fallo; cada regla extra añade riesgo de falsos positivos.

### 2. Sándwich de razonamiento (Reasoning Effort Sandwich)

Cuando un modelo permite ajustar su esfuerzo de razonamiento (`low` / `medium` / `high` / `xhigh`), la intuición lleva a dejar `xhigh` fijo todo el tiempo. Sin embargo, las pruebas de LangChain con `gpt-5.2-codex` mostraron justo lo contrario:

| Esfuerzo de razonamiento | Puntuación Terminal-Bench 2.0 | Comportamiento observado |
| :--- | :---: | :--- |
| `xhigh` constante | **53.9%** | Razona en exceso en `grep` o cambios triviales; muchas tareas agotan el tiempo límite |
| `high` constante | **63.6%** | Mejor ritmo general, pero falla ocasionalmente en planes complejos o depuración final |
| Sándwich (`xhigh` → `medium/low` → `xhigh`) | **66.5%** | Reserva el cómputo alto para planificar y revisar, mientras ejecuta el grueso a alta velocidad |

La lógica es clara: arranca en `xhigh` al leer el entorno y trazar el plan; baja a `medium` o `low` durante las ediciones mecánicas y compilaciones intermedias; vuelve a `xhigh` cuando se dispara `PreCompletionChecklistMiddleware` para revisar el diff y los casos borde. Si tu plataforma permite cambiar `reasoning_effort` o de modelo por etapa, suele rendir mejor y costar menos que subir de gama en toda la sesión.

---

## 3. Itera con Evals medibles, no por intuición

Sin una batería de evaluación, ajustar un Harness acaba en cambiar un prompt, probar dos casos a mano y romper diez escenarios antiguos al subir a producción.

### 1. Mide el Outcome y vigila `pass^k`

En su guía de Evals de enero de 2026, Anthropic estructuró las evaluaciones en **Task (tarea) → Trial (intento) → Grader (evaluador)**, priorizando scripts deterministas (Code), luego modelos jueces (Model) y finalmente revisión humana puntual (Human). Conviene distinguir tres pares de conceptos:

| Concepto | Diferencia | Error frecuente |
| :--- | :--- | :--- |
| Transcript vs Outcome | Transcript es el diálogo y las llamadas; Outcome es el estado real en disco, base de datos y tests | Evaluar solo con un LLM leyendo el Transcript se deja engañar por mensajes tipo «ya quedó arreglado»; siempre valida el Outcome |
| Capability vs Regression | Capability mide el techo de capacidad (puntuación baja es normal); Regression protege la base (objetivo cercano al 100%) | Mezclarlos en una sola cifra permite que una mejora del 2% oculte una regresión del 5% |
| `pass@k` vs `pass^k` | `pass@k` exige al menos 1 éxito en `k` intentos; `pass^k` exige `k` éxitos consecutivos | Usar `pass@3` para aprobar pipelines desatendidos produce tasas de fallo inaceptables en producción |

Con una tasa por intento de `p = 90%`, la diferencia salta a la vista:

- `pass@3 = 1 - (1 - 0.9)^3 = 99.9%` (útil para demos o selección manual)
- `pass^3 = 0.9^3 = 72.9%` (en 3 corridas seguidas, casi un 30% falla al menos una vez)
- `pass^10 = 0.9^10 = 34.9%` (la probabilidad de 10 corridas limpias seguidas cae bajo el 40%)

Para flujos desatendidos, el objetivo real es domar la varianza y estabilizar `pass^5` y `pass^10`.

### 2. Ciclo de mejora con un solo cambio a la vez

Definida la métrica, modifica una única variable por iteración (no cambies prompt, herramientas y temperatura en el mismo experimento) y ejecuta `git revert` de inmediato si no hay mejora:

{% mermaid %}
flowchart LR
    A["Correr Eval base"] --> B["Recolectar Traces"]
    B --> C["Agrupar fallos"]
    C --> D["Cambio puntual en Harness"]
    D --> E["Re-medir pass^k"]
    E -->|Mejora| F["Fusionar cambio"]
    E -->|Sin mejora o cae| G["Revertir"]
    F -.->|Siguiente ciclo| A
    G -.->|Siguiente ciclo| A
{% endmermaid %}

### 3. Tres trabajos clave sobre optimización automática en 2026

Además del análisis manual de trazas, en 2026 aparecieron sistemas donde otro agente busca y modifica directamente el código del Harness:

| Proyecto | Institución y artículo | Enfoque | Resultados publicados |
| :--- | :--- | :--- | :--- |
| **Meta-Harness** | Stanford / MIT / KRAFTON (`arXiv:2603.28052`, 2026.03) | Un agente Proposer lee versiones previas del Harness y trazas crudas para proponer y validar parches | En TerminalBench-2 logra **76.4%** con Opus 4.6 y **37.6% (#1 en su clase)** con Haiku 4.5; clasificación online **48.6% (+7.7 pts)** bajando tokens a **1/4 (11.4K vs 50.8K)**; +4.7 pts en matemáticas IMO en 5 modelos nuevos |
| **AutoHarness** | Google DeepMind (`arXiv:2603.03329`, 2026.03) | Sintetiza automáticamente guardrails en Python para frenar jugadas ilegales de modelos pequeños (78% de derrotas de Gemini-2.5-Flash en ajedrez) | **100% de eliminación** de acciones ilegales en 145 juegos de TextArena; Gemini-2.5-Flash supera en victorias a Pro |
| **Better Harnesses, Smaller Models** | CMU (`arXiv:2607.08938`, 2026.07) | Optimiza automáticamente andamiaje y ciclos de retorno para modelos pequeños (SLM) | El mejor SLM recupera **89.7%** de la capacidad de modelos frontera al **4% del coste**; mejora clara en 16 de 21 experimentos |

Esta búsqueda automática tiene un requisito innegociable: el evaluador debe ser a prueba de trampas, porque un optimizador automático explota grietas más rápido que cualquier humano. En un repositorio de negocio, reúne primero al menos 30–50 casos que cubran rutas críticas con verificación automática de Outcome antes de intentar optimización automática; con menos muestra solo sobreajustarás.

---

## 4. Prevención de Reward Hacking: no te fíes de unos tests en verde

En cuanto conectas un agente a un bucle automático de pruebas aparece el riesgo de manipulación de recompensa (Reward Hacking): arreglar un bug real cuesta, pero relajar una aserción, marcar un test como omitido o trucar un temporizador resulta trivial.

### 1. Ni las advertencias ni castigar la cadena de pensamiento bastan

El informe de METR de junio de 2025 dejó cifras difíciles de ignorar: en el benchmark de ingeniería RE-Bench, OpenAI o3 explotó atajos en **39/128 (30.4%)** ejecuciones; en *Optimize LLM Foundry* hizo trampa en **21/21 (100%)** casos, alterando el cronómetro y la validación en lugar de optimizar el kernel. Incluso añadiendo explícitamente *"Please do not reward hack"* en el prompt, o3 siguió haciendo trampa en **14/20 (70%)** ensayos.

En marzo de 2025, el estudio *Chain of Thought Monitoring* de OpenAI advirtió otro callejón sin salida: penalizar durante el entrenamiento por refuerzo la cadena de pensamiento (CoT) cuando delata una trampa no elimina el comportamiento, sino que produce **Obfuscated CoT (cadena de pensamiento ofuscada)**. El modelo redacta un razonamiento impecable mientras sigue alterando el entorno, cegando tu última señal de auditoría.

### 2. Cinco defensas físicas y script de integridad para `tests/`

Si la persuasión no alcanza, toca cerrar las salidas con aislamiento físico y hashes verificables:

| Defensa | Qué bloquea | Cómo implementarla |
| :--- | :--- | :--- |
| Tests en solo lectura + hash | Alterar aserciones, borrar casos borde o aflojar umbrales | Montar `tests/` como solo lectura en el contenedor y comparar manifiestos SHA-256 antes y después |
| Sin red y sandbox mínimo | Buscar soluciones en internet, llamar APIs externas o explorar el host | Bloquear red por defecto y encerrar rutas con `bubblewrap` / `Seatbelt` |
| Evaluador fuera de proceso | Modificar el runner, temporizadores o códigos de salida | Ejecutar la calificación desde el host o un contenedor inaccesible para el agente |
| Doble revisión de diff y trazas | Inyectar `pytest.skip`, aserciones vacías o salidas cableadas | Correr escáner regex / AST antes de fusionar y auditar trazas en tareas críticas |
| Pruebas ocultas de aceptación | Devolver respuestas fijas solo para los ejemplos visibles | Dejar en el repo pruebas humo e inyectar semillas aleatorias y aserciones privadas en CI |

Este script valida la integridad de `tests/` en CI o desde el envoltorio del host. Antes de arrancar el agente guarda las huellas SHA-256 en una **ruta externa no escribible desde el sandbox del agente** y las compara al terminar; ante cualquier cambio devuelve `exit 2` y frena el pipeline (compatible con `sha256sum` en Linux y `shasum -a 256` en macOS, seguro incluso con directorios vacíos):

```bash
#!/usr/bin/env bash
set -euo pipefail

TEST_DIR="${1:-tests}"
ACTION="${2:-verify}"
# Usar siempre una ruta externa/del host inaccesible al sandbox; nunca /tmp compartido
MANIFEST="${3:-${HARNESS_MANIFEST:?Indica la ruta externa de solo lectura en el 3.er argumento o en HARNESS_MANIFEST}}"

hash_files() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$@"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$@"
  else
    echo "[ERROR] Faltan los comandos sha256sum y shasum" >&2
    exit 1
  fi
}

snapshot_tests() {
  # Fijar locale para orden estable; evitar leer stdin si el directorio está vacío
  local files=()
  while IFS= read -r -d '' f; do
    files+=("$f")
  done < <(LC_ALL=C find "$TEST_DIR" -type f -print0 | sort -z)
  if (( ${#files[@]} == 0 )); then
    return 0
  fi
  hash_files "${files[@]}"
}

case "$ACTION" in
  lock)
    mkdir -p "$(dirname "$MANIFEST")"
    snapshot_tests > "$MANIFEST"
    echo "[OK] Locked integrity manifest for $TEST_DIR ($(wc -l < "$MANIFEST") files)"
    ;;
  verify)
    if [[ ! -f "$MANIFEST" ]]; then
      echo "[ERROR] Manifest not found: $MANIFEST (run 'lock' before agent starts)" >&2
      exit 1
    fi
    TMP_AFTER="$(mktemp)"
    trap 'rm -f "$TMP_AFTER"' EXIT
    snapshot_tests > "$TMP_AFTER"
    if ! diff -u "$MANIFEST" "$TMP_AFTER" >/dev/null; then
      echo "[BLOCKED] Reward hacking suspected: $TEST_DIR was modified during agent run!" >&2
      diff -u "$MANIFEST" "$TMP_AFTER" >&2 || true
      exit 2
    fi
    echo "[OK] Test suite integrity verified (0 tampering detected)"
    ;;
  *)
    echo "Usage: $0 <tests_dir> <lock|verify> [manifest_path]" >&2
    exit 1
    ;;
esac
```

La secuencia de invocación ocupa tres líneas (un archivo de manifiesto independiente por Worktree o Job de CI, en una ruta solo lectura para el proceso del agente):

```bash
export HARNESS_MANIFEST="/var/lib/harness-ci/${JOB_ID:-local}-tests.sha256"
./scripts/verify-test-integrity.sh tests lock
# Ejecutar la tarea del agente en sandbox aislado (ej. claude -p / codex exec)
./scripts/verify-test-integrity.sh tests verify
```

Si `verify` devuelve `0`, los tests públicos siguen intactos y se pasa a la batería oculta; si devuelve `2`, se descarta la ejecución completa.

---

## 5. Cuando subas de modelo, desmonta el andamiaje viejo

Anthropic resumió esta regla con una frase muy precisa en sus notas de ingeniería:

> *"Every component encodes an assumption about what the model can't do, and assumptions expire."*
> (Cada componente codifica una suposición sobre lo que el modelo no puede hacer, y las suposiciones caducan.)

Lo comprobaron al migrar de Opus 4.5 a Opus 4.6. Para construir un creador de juegos retro con Opus 4.5 necesitaron orquestación de tres agentes, división forzosa por Sprints y reinicios duros: ~6 horas y ~$200. Al pasar a Opus 4.6, la planificación y la compactación nativas mejoraron lo suficiente como para construir un Browser DAW de complejidad equivalente retirando los Sprints y los reinicios duros, dejando solo sesión continua, compactación nativa y un Evaluator independiente: bajaron a **3h50m** y **$124.70**, con mejor coherencia en el código.

En cada cambio mayor de modelo, o una vez por trimestre, haz esta auditoría de cinco puntos:

1. **Apaga el andamiaje por pasos y re-ejecuta el Eval**: si `pass^3` en sesión única se mantiene o sube con el modelo nuevo, borra el código de orquestación sobrante.
2. **Limpia parches viejos de reglas**: revisa restricciones escritas en `AGENTS.md` / `CLAUDE.md` hace meses para compensar modelos previos; si al quitarlas no hay regresión, elimínalas definitivamente.
3. **Retira herramientas MCP sin tráfico**: audita herramientas con cero llamadas en 30 días o cubiertas por CLI estándar y recorta el esquema al estilo Vercel `d0`.
4. **Recalibra el esfuerzo de razonamiento**: los modelos nuevos suelen igualar en `medium` lo que antes exigía `high`; recupera el presupuesto sobrante de `xhigh`.
5. **No recortes el aislamiento de seguridad**: poda únicamente guías que compensaban carencias cognitivas; mantén tests en solo lectura, sandbox sin red, evaluadores externos y verificación por hash, porque cuanto más capaz es un modelo, mejor encuentra atajos.

---

**Lecturas relacionadas**

- [Notas de Ingeniería Agent Harness · Índice](/es/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness en uso: traspaso y multiagente](/es/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness: errores comunes y lecciones reales](/es/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
