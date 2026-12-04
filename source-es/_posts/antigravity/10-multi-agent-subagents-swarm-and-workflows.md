---
title: "Orquestación multiagente: Subagents, /swarm y Python Workflows"
date: 2026-11-28 19:10:00
updated: 2026-11-28 19:10:00
tags:
  - Antigravity
  - Gemini
  - Orquestación multiagente
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 10
description: "Comparativa de los tres mecanismos de orquestación multi-agente de Google Antigravity (Subagents, colaboración mediante tablero compartido con /swarm y flujos dinámicos en Python con run_workflow), desglosando el aislamiento de espacios de trabajo inherit/share/branch, el cambio de modelo por cuota y patrones prácticos de fan-out y agregación."
cover: /img/antigravity/10-multi-agent-cover.webp
---

Un solo agente escribiendo código suele ser suficiente para la mayoría de las tareas cotidianas, pero en cuanto crece la escala del trabajo, los cuellos de botella aparecen muy rápido:

- **Contaminación del contexto**: para modificar dos bloques de lógica, el agente primero rastrea todo el repositorio; una docena de búsquedas `grep` y fragmentos extensos de código fuente llenan la conversación principal, haciendo que el modelo olvide progresivamente las restricciones iniciales;
- **Latencia por ejecución secuencial**: al redactar varios documentos independientes o modificar distintos módulos sin dependencias entre sí, un único agente solo puede avanzar uno tras otro;
- **Punto ciego en la autorrevisión**: pedirle al mismo contexto que revise el código que acaba de escribir suele llevarlo a validar su propia línea de razonamiento sin cuestionarla;
- **Deriva en bucles largos**: dejar que un LLM invoque herramientas veinte o treinta veces mediante lenguaje natural para tareas por lotes consume demasiados tokens y tiende a omitir elementos a mitad de camino.

Al redactar esta misma serie sobre Antigravity lo comprobé de primera mano: al pulir un artículo individual el agente principal responde con soltura, pero cuando toca escribir varios artículos en paralelo, coordinar ilustraciones y hacer revisiones cruzadas, forzarlo todo dentro de una sola sesión reduce drásticamente la productividad.

Para adaptarse a tareas de distinta escala, Google Antigravity ofrece tres mecanismos progresivos de orquestación multi-agente: Subagents, `/swarm` y los flujos dinámicos en Python con `run_workflow`. No compiten entre sí ni se reemplazan mutuamente; cada uno cubre un escenario distinto: delegación ligera, colaboración entre múltiples roles y pipelines definidos como código.

<!-- more -->

![Comparativa de los tres modos de orquestación multi-agente y el aislamiento de espacios de trabajo en Antigravity](/img/antigravity/10-multi-agent-compare-map.webp)

---

## 1. Comparativa de los tres mecanismos de orquestación multi-agente

Empecemos con una tabla para distinguir con claridad el propósito, el modelo de comunicación y los límites de uso de cada mecanismo antes de entrar en sus detalles:

| Dimensión | Subagents | `/swarm` | `run_workflow` |
| :--- | :--- | :--- | :--- |
| Herramientas clave | `define_subagent` / `invoke_subagent` / `send_message` / `manage_subagents` | `swarm` / `post_message` / `read_board` / `swarm_wait` | `run_workflow` (script asíncrono en Python) |
| Modelo de colaboración | El agente principal delega, ejecución asíncrona en segundo plano y notificación automática al terminar | Coordinator + Workers con nombre + Verifier comunicándose en un tablero compartido | El script controla explícitamente `parallel` / `pipeline` y el flujo de datos estructurados |
| Casos de uso | De 1 a 4 subtareas independientes y bien delimitadas (investigación, edición paralela de archivos distintos, generación de imágenes) | División de tareas grandes con múltiples roles programando en paralelo, entregas con dependencias y revisión adversarial | Cuando la lógica de orquestación es código: descubrir N objetivos, aplicar fan-out, pipelines y agregación JSON |
| Costo y restricciones | Ligero y flexible, con selección de nivel de modelo según necesidad | Preview & Quota Heavy; alto costo por difusión en el tablero de mensajes | Altamente determinista, ahorra tokens de orquestación y exige validación mediante JSON Schema |

### Primera opción ligera: cómo funcionan los Subagents y sus tipos integrados

Si solo necesitas lanzar entre 1 y 4 tareas con límites claros para que se ejecuten en paralelo, los Subagents son el punto de entrada más práctico. El agente principal inicia un subagente mediante `invoke_subagent`; este trabaja en segundo plano en una conversación independiente y, al terminar, el sistema despierta automáticamente al agente principal con una notificación. El agente principal **no necesita escribir bucles de sondeo para consultar el estado**: puede continuar con otro trabajo o simplemente finalizar su turno y esperar el aviso.

De forma predeterminada, Antigravity incluye tres tipos integrados listos para usar, además de permitir definir subagentes personalizados de manera dinámica en la sesión actual con `define_subagent` (donde puedes activar o desactivar individualmente `EnableWriteTools`, `EnableMCPTools` y `EnableSubagentTools`):

- `self`: hereda el conjunto completo de herramientas, el prompt del sistema y la configuración de modelo del agente principal; ideal para editar archivos distintos en paralelo o ejecutar operaciones independientes;
- `research`: se ejecuta en un **sandbox de solo lectura y sin acceso a red**, pensado específicamente para explorar bases de código extensas y revisar documentación, manteniendo el contexto ruidoso aislado en la subsesión y devolviendo solo conclusiones limpias a la sesión principal;
- `image-generator`: genera o edita imágenes a partir de un brief y devuelve directamente las rutas locales de los archivos guardados.

Al delegar tareas puedes ajustar el parámetro `Model` para reducir costos y acelerar la ejecución según la dificultad, con cuatro niveles disponibles: `inherit` (hereda el modelo principal por defecto), `flash_lite`, `flash` y `pro`. Conviene recordar un hábito que suele pasarse por alto: si una tarea posterior continúa el trabajo del mismo subagente, usa `send_message` con su `conversationId` para seguir la conversación **en lugar de arrancarlo en frío una y otra vez**. Para el cierre o si algún subagente queda bloqueado, gestiónalos de forma centralizada con `manage_subagents` (`list` / `kill` / `kill_all`).

---

## 2. Mecanismo compartido de aislamiento: `inherit` / `share` / `branch`

Tanto si trabajas con Subagents como con `/swarm` o `run_workflow`, en cuanto varios agentes operan sobre el mismo repositorio de código te encontrarás con el mismo parámetro fundamental: `workspace`. Este define sobre qué vista del sistema de archivos trabajará cada agente:

| Modo | Comportamiento subyacente | Roles recomendados | Consideraciones al destruir y limpiar |
| :--- | :--- | :--- | :--- |
| `inherit` (predeterminado) | Comparte directamente el espacio de trabajo actual del agente padre | Investigación de solo lectura, revisión (`verifier`) y tareas de escritura que con certeza no tocan los mismos archivos | No crea directorios nuevos ni requiere limpieza adicional |
| `share` | Similar a `git worktree` / `hg share`: copia de trabajo independiente compartiendo el almacenamiento base del repositorio | Múltiples escritores modificando código, compilando o ejecutando pruebas unitarias en paralelo | `kill` elimina directamente esta copia de trabajo; integra los cambios antes de limpiar |
| `branch` | Clonación completa e independiente del repositorio con aislamiento físico total | Refactorizaciones de alto riesgo o experimentos que alteran la configuración del repositorio o el árbol de dependencias | Consume más espacio en disco; `kill` también borra por completo el directorio clonado |

En ingeniería la regla práctica es muy directa: deja las tareas de solo lectura y revisión en `inherit`, pero **en cuanto dos o más agentes vayan a modificar código o ejecutar compilaciones al mismo tiempo**, pasa siempre a `share`. Al escribir en paralelo sobre el mismo repositorio con `inherit`, aunque cada agente toque archivos fuente distintos, es muy frecuente colisionar en `package-lock.json`, en los directorios de salida de compilación o en `.git/index.lock`.

{% note warning %}
**Consolida los cambios antes de destruir el espacio de trabajo**: cuando ejecutas `kill` sobre un Subagent o un Swarm Worker que usa `share` o `branch`, el sistema **elimina de forma permanente su espacio de trabajo independiente** (en el caso de Subagents también finaliza todos sus descendientes, conservando únicamente los registros y artifacts). Asegúrate siempre de que cada escritor haga commit en su propio espacio de trabajo y de que el controlador principal integre los cambios mediante merge o cherry-pick en el espacio de trabajo principal (o los suba a revisión de código) antes de proceder con la limpieza.
{% endnote %}

---

## 3. Colaboración mediante tablero compartido con `/swarm`: roles, estados y detalles clave

Cuando un proyecto crece hasta requerir cinco o seis roles coordinándose entre sí, con dependencias entre etapas y un revisor independiente vigilando la calidad del código, depender de que el agente principal reenvíe mensajes manualmente con `send_message` se convierte rápidamente en un cuello de botella.

La propuesta de `/swarm` (actualmente marcado como **Preview & Quota Heavy**) consiste en reunir a todos los Workers en un mismo **tablero compartido de mensajes**: el usuario conversa únicamente con el Coordinator, mientras los Workers se transfieren trabajo, reportan bugs y anuncian entregas directamente en el tablero sin obligar al agente principal a copiar y pegar información en medio.

### Regla de oro del Coordinator: solo dividir tareas, supervisar el tablero y decidir

Al activar `/swarm`, tu sesión actual asume el rol de **Coordinator**. La especificación oficial impone una regla inquebrantable para el Coordinator: **nunca escribir código directamente** —y no solo código; tampoco debería hacer investigaciones extensas, correr compilaciones ni corregir observaciones de revisión, sino delegarlo todo a los Workers.

El motivo es puramente operativo: si el Coordinator se sumerge en una tarea larga, nadie queda vigilando el tablero ni respondiendo al usuario, y todo el grupo puede quedar estancado en silencio en algún punto de entrega. Su única responsabilidad es descomponer bien el trabajo, leer las actualizaciones del tablero y tomar decisiones de compromiso, manteniendo turnos breves y soltando el control en cuanto asigna las tareas.

### Las cuatro herramientas clave y el detalle del «turno diferido»

El Coordinator dispone de cuatro herramientas de colaboración:

| Herramienta | Acciones principales y propósito |
| :--- | :--- |
| `swarm` | Gestiona el ciclo de vida del enjambre: `add`, `status`, `models`, `model`, `kill`, `title`, `channel` |
| `post_message` | Publica mensajes en el tablero usando `@name` para asignar tareas o realizar entregas punto a punto |
| `read_board` | Consulta el historial por número de secuencia `since` o por `channel` (el tablero es persistente; `since: 0` permite revisar desde el inicio) |
| `swarm_wait` | Pone en espera bloqueante al agente hasta recibir nuevos mensajes, con **consumo cero de tokens durante la espera** (no hagas sondeo con `read_board`) |

Aquí hay una trampa en la que casi todo el mundo cae la primera vez: las tres herramientas del tablero (`post_message`, `read_board` y `swarm_wait`) **solo aparecen en el turno siguiente al primer alta de miembros** (es decir, después de invocar `swarm{action:"add"}` por primera vez). Por tanto, en el turno en que creas el enjambre, define el `title`, agrega con `add` a todos los Workers iniciales de una sola vez y termina el turno directamente en lugar de buscar las herramientas del tablero en ese mismo turno.

### Los cuatro estados de un Worker: nunca uses `kill` como si fuera una pausa

Al ejecutar `swarm{action:"status"}` puedes consultar el estado en tiempo real de cada Worker. Existen únicamente cuatro estados:

| Estado | Significado y comportamiento | Cómo actuar correctamente |
| :--- | :--- | :--- |
| `waiting` | En reposo sobre el tablero, **sin consumir ningún token** | Solo despierta al ser mencionado con `@name`, `@<prefix>` o `@all`; basta con enviarle un mensaje para asignarle trabajo |
| `working` | Razonando, ejecutando herramientas o esperando respuesta del modelo | Puedes dejarle mensajes por adelantado; los leerá al terminar su turno actual sin necesidad de presionarlo |
| `stopped` | Aún no cargado en memoria tras un reinicio del servicio | Mencionar `@name` en el tablero lo reactiva automáticamente; se le asignan tareas igual que a un Worker en `waiting` |
| `killed` | Destruido de forma permanente junto con su espacio de trabajo `share` / `branch` | No se puede revivir ni reutilizar su nombre; si quedó trabajo pendiente, hay que crear un nuevo Worker con `add` |

Recuerda una idea clave: el estado `waiting` **ya funciona como una pausa gratuita**. Un Worker inactivo en el tablero no cuesta nada; recurre a `kill` únicamente cuando tengas total certeza de que ya no lo necesitas o cuando haya entrado en un bucle sin salida.

### Seis hábitos avanzados para ganar eficiencia y evitar fallos

Conseguir que `/swarm` funcione con fluidez suele depender de seis prácticas muy concretas que aparecen en la documentación pero que en el día a día se pasan por alto con facilidad:

1. **Referenciar mensajes previos por su número en lugar de copiar resúmenes**: cada publicación en el tablero tiene un número incremental `#seq`. Al asignar trabajo a un revisor o a una etapa posterior, escribe directamente `@verifier check #4 and #6` o `@parser match the signature in #8` en vez de reescribir el informe anterior; ahorras contexto y evitas distorsiones al parafrasear.
2. **Las menciones son un timbre para despertar, no un CC de correo**: cada persona adicional mencionada con `@` despierta a otro agente y consume un turno extra de tokens. En intercambios punto a punto (por ejemplo, `author <-> verifier`), instruye a los Workers para que solo mencionen con `@` al compañero que debe actuar a continuación, y que mencionen a `@coordinator` únicamente en la entrega final (siguiendo un formato acordado como `@coordinator [done] <summary>`) o cuando necesiten desbloquear una decisión; reserva `@all` solo para reglas generales o cambios de interfaz que afecten a todo el equipo.
3. **Abrir Channels cuando hay más de 8 Workers o varios dominios**: cuando `swarm` dispone de la acción `channel`, crea canales por área con `swarm{action:"channel", op:"create", channel:"parser", topic:"lexer and parser"}` e indica `channels:["parser"]` al añadir miembros. Como todos los participantes pertenecen por defecto a `main`, los canales solo aportan valor si **las conversaciones de cada dominio se mantienen dentro de su propio canal**, aislando los detalles de `#parser` o `#ui` y dejando `main` despejado solo para decisiones transversales y entregas finales. Para consultar a otro dominio utiliza `@#parser` en lugar de `@all`, y archiva el canal con `op:"archive"` cuando esa área concluya.
4. **Heredar contexto en caliente mediante `fork`**: un Worker recién creado con `add` arranca completamente en frío y no ve la conversación principal ni las investigaciones previas. Si una línea de diagnóstico necesita bifurcarse en paralelo, o si debes reemplazar a un Worker que ya leyó el núcleo del código, pasa `fork:"<member>"` (o `"coordinator"`) para continuar directamente con ese contexto ya cargado.
5. **Cambiar de modelo en caliente al agotar la cuota en lugar de destruir y recrear**: en enjambres grandes es habitual que un Worker agote su cuota (tras el error su `status` vuelve a mostrarse como `waiting` y no se reinicia solo). Primero ejecuta `swarm{action:"models"}` para revisar `quota_remaining` y `quota_resets` en tiempo real; cuando el miembro esté en `waiting`, ejecuta `swarm{action:"model", name:"parser", model:"<nuevo-modelo>"}` (el Coordinator también puede omitir `name` o pasar `"coordinator"` para cambiar su propio modelo). **Conservará íntegro el historial de conversación y reanudará el trabajo sobre el nuevo modelo**, sin necesidad de hacer `kill` y empezar desde cero.
6. **Asignar Verifiers adversariales en proporción 1:2~4 y prohibirles editar archivos**: asigna 1 `verifier` por cada 2 a 4 escritores con la misión exclusiva de inspeccionar diffs, ejecutar pruebas, detectar casos límite y responder directamente mencionando `@autor`. La regla innegociable es que **el revisor solo reporta hallazgos y nunca edita código**: en cuanto el revisor toca archivos, termina pisando el trabajo del autor original.

Además, si necesitas lanzar de una vez un grupo de Workers homogéneos o particionados por objetivos, puedes pasar `n` o una lista `tasks` en `swarm{action:"add"}` para generar automáticamente `<name>-1` hasta `<name>-<k>` (puedes dirigirte a todo el grupo con `@<name>` o a uno concreto con `@<name>-1`). Un Worker individual también puede añadir sus propios helpers con `add` para repartir subtareas, encargándose él mismo de integrar sus resultados y ejecutar `kill` sobre ellos al terminar.

---

## 4. Flujos dinámicos en Python con `run_workflow`: convertir la orquestación en código

En los dos primeros modelos es el propio LLM quien decide en cada turno conversacional a quién invocar después. Sin embargo, muchas tareas tienen un flujo de control completamente determinista que se expresa mejor como código: detectar 15 archivos modificados, lanzar 15 modelos ligeros en paralelo para auditarlos bajo criterios fijos, recopilar respuestas JSON estructuradas para filtrar los hallazgos críticos y enviar el consolidado final a un revisor principal.

Hacer que un LLM ejecute 15 llamadas de herramientas guiado por lenguaje natural resulta lento, costoso y propenso a olvidar algún archivo por el camino. La tercera respuesta de Antigravity es `run_workflow`: **escribir un script breve de Python asíncrono para codificar directamente la lógica de orquestación** (requiere Python 3.8+ disponible en `PATH` y admite `await` en el nivel superior).

Aunque puedes pasar el código en línea mediante `Script`, en la práctica conviene guardarlo en el directorio scratch y pasarlo por ruta absoluta con `ScriptPath`: así los errores indican el número de línea exacto y corregir y volver a ejecutar resulta mucho más ágil. Los parámetros externos se inyectan mediante `Args` en el diccionario `args`; el script usa `WORKSPACES[0]` como directorio de trabajo predeterminado. Para scripts rápidos (por ejemplo, fan-out puro de herramientas) puedes configurar `WaitMsBeforeAsync` (hasta `10000` ms) para obtener el resultado en el mismo turno, mientras que los flujos largos corren en segundo plano y notifican al concluir.

### Las 6 primitivas centrales y `call_tool`

El entorno de ejecución incluye por defecto 6 primitivas de orquestación, además de `call_tool` para invocar herramientas directamente:

| Primitiva | Comportamiento y detalles clave |
| :--- | :--- |
| `phase(name)` | Inicia una fase con nombre; los registros y tarjetas de agentes posteriores se agrupan por fase en la interfaz |
| `log(*args)` | Escribe en la sección `Logs:` del resultado del workflow y se muestra en tiempo real en la interfaz (`print()` va a `Output:`) |
| `agent(...)` | Declara un agente de workflow con parámetros `prompt`, `schema`, `role`, `type_name`, `workspace` y `model`; es perezoso y no se ejecuta hasta hacer `await` o invocarlo |
| `parallel(items, fn)` | Ejecuta `fn(item)` de forma concurrente y devuelve los resultados respetando el orden original; **si falla cualquier elemento, cancela inmediatamente el resto del lote** |
| `pipeline(items, fn)` | Ejecuta `fn(item)` de forma secuencial elemento por elemento y devuelve los resultados en orden |
| `trajectory(...)` | Lee los pasos previos de la sesión antes de iniciar `run_workflow`, filtrando por `tools`, `types`, `last`, `min_index` y `max_index`; los pasos antiguos purgados de memoria aparecen con estado `CLEARED` y `output` igual a `None`, por lo que hay que recurrir a `transcript.jsonl` / `transcript_full.jsonl` |
| `call_tool(name, **args)` | Invoca directamente una herramienta habilitada y devuelve un `str`; dentro de un workflow **no es posible abrir diálogos de confirmación al usuario**, por lo que las llamadas sin autorización previa o bloqueadas por un Hook lanzan `ToolError` (`.denied == True`) |

### Salida estructurada estricta y dos estilos de invocación

La mayor diferencia entre `run_workflow` y un Subagent convencional es el **contrato estricto de retorno**:

- Cada `agent(...)` debe recibir un `schema` (diccionario o cadena JSON Schema; para respuestas de texto plano usa `{"type": "string"}`). El subagente del workflow debe invocar explícitamente la herramienta integrada `finish` para entregar su resultado; solo tras superar la validación contra el Schema se deserializa y devuelve al script Python. Si el agente termina sin llamar a `finish`, el workflow marca el paso como fallido de inmediato.
- `agent(...)` admite dos modos de uso claramente diferenciados (un mismo objeto solo puede usar uno de ellos, sin mezclarlos):
  1. **Invocación de un solo uso**: ejecutar directamente `res = await agent(prompt, schema=...)`; termina al completar su tarea (hacer `await` dos veces sobre el mismo objeto solo lo ejecuta una vez y devuelve el resultado en caché).
  2. **Conversación con estado en múltiples turnos**: declarar primero `reviewer = agent("instrucciones permanentes", role="Reviewer")` y después llamar varias veces a `await reviewer(prompt, schema)`; todos los turnos se ejecutan secuencialmente dentro del mismo contexto conversacional. Al finalizar, libera el recurso con `del reviewer` (al terminar el workflow también se limpian automáticamente todos los agentes).

### Plantilla práctica: Discover → auditoría en fan-out → consolidación con estado

A continuación tienes un script de Python Workflow listo para adaptar. Primero inspecciona el historial de la sesión principal en busca de comandos fallidos y descubre los archivos clave de los cambios actuales; luego audita cada archivo en paralelo usando el nivel `flash`; y finalmente un `reviewer` con estado genera un informe JSON estructurado y realiza una segunda verificación:

```python
import json

# 1. Comprobar primero si hubo comandos con error en la conversación principal antes de iniciar este workflow para evitar repetirlos
phase("Discover")
failed_steps = await trajectory(tools=["run_command"], last=15)
recent_errors = [
    s.output[:1500] for s in failed_steps
    if s.status == "ERROR" and s.output
]
log(f"Captured {len(recent_errors)} failed command output(s) from trajectory")

target_dir = args.get("dir", "src/")
files = await agent(
    f"Lista las rutas de los archivos fuente clave en {target_dir} directamente relacionados con los cambios actuales, máximo 12; devuelve solo el array de rutas.",
    schema={"type": "array", "items": {"type": "string"}},
    role="Discover changed files",
    type_name="research",
    model="flash",
)
log(f"Discovered {len(files)} file(s): {files}")

# 2. Revisión paralela en abanico por archivo: usar flash para controlar costes y forzar salida JSON estructurada
phase("Review")
review_schema = {
    "type": "object",
    "properties": {
        "file": {"type": "string"},
        "severity": {"type": "string", "enum": ["none", "low", "high"]},
        "issues": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["file", "severity", "issues"],
}

reviews = await parallel(
    files,
    lambda f: agent(
        f"Revisa el archivo {f} en busca de problemas de seguridad en concurrencia, manejo de errores y casos límite. Si no hay problemas, asigna severity a none e issues a un array vacío.",
        schema=review_schema,
        role=f"Review {f}",
        type_name="research",
        model="flash",
    ),
)

high_risk = [r for r in reviews if r["severity"] == "high"]
log(f"High-severity files: {len(high_risk)} / {len(reviews)}")

# 3. Revisor principal con estado: agregar primero los hallazgos de alto riesgo en el mismo contexto y luego priorizar correcciones según los logs de error
phase("Verify")
reviewer = agent(
    "Eres un responsable sénior de revisión de código. Céntrate solo en defectos reales reproducibles y evita observaciones menores de estilo.",
    role="Lead Reviewer",
    type_name="research",
)

summary = await reviewer(
    f"A continuación se muestran los resultados de revisión por archivo: {json.dumps(high_risk, ensure_ascii=False)}\n"
    f"Deduplica y consolida la lista de defectos que realmente bloquean el lanzamiento.",
    schema={
        "type": "object",
        "properties": {
            "blockers": {"type": "array", "items": {"type": "string"}},
            "pass_gate": {"type": "boolean"},
        },
        "required": ["blockers", "pass_gate"],
    },
)

if not summary["pass_gate"] and recent_errors:
    plan = await reviewer(
        f"Con base en los registros recientes de errores de comandos de la conversación principal: {recent_errors}\n"
        "Proporciona los pasos mínimos de corrección ordenados por prioridad.",
        schema={"type": "array", "items": {"type": "string"}},
    )
    log("Recommended fix order:", json.dumps(plan, ensure_ascii=False))

del reviewer
print(json.dumps(summary, ensure_ascii=False, indent=2))
```

![Prueba real de script de orquestación fan-out en Python con run_workflow y colaboración en el tablero de /swarm](/img/antigravity/10-workflow-swarm-demo.webp)

---

## 5. Cómo elegir el mecanismo adecuado y los 4 errores más frecuentes en la práctica

Si tienes dudas sobre qué mecanismo encaja mejor con la tarea que tienes delante, recorrer este árbol de decisión suele resolverlo enseguida:

{% mermaid %}
flowchart TD
    S["Un solo agente alcanza límites de contexto, tiempo o revisión"] --> Q1{"¿Hay 4 o menos subtareas independientes entre sí?"}
    Q1 -->|Sí| A1["invoke_subagent: elige research / self / image-generator según necesidad"]
    Q1 -->|No| Q2{"¿Se puede expresar la orquestación como código determinista (bucles, fan-out, pipeline, agregación JSON)?"}
    Q2 -->|Sí| A2["run_workflow: script asíncrono en Python + parallel/pipeline + schema"]
    Q2 -->|No| A3["/swarm: Coordinator + Workers con nombre (workspace: share) + Verifier"]
    A2 --> N2["Para tareas que editan código, asigna workspace: share a cada agent"]
    A3 --> N3["Con más de 8 miembros divide en Channels; si se agota la cuota cambia con action: model"]
{% endmermaid %}

Para cerrar, recopilo los cuatro errores en los que más fácil es caer al trabajar con múltiples agentes y que más cuota desperdician:

### Error 1: usar `/swarm` para un trabajo de un solo archivo

`/swarm` advierte explícitamente que es Quota Heavy. Además de que cada Worker mantiene su propia ventana de contexto, los briefs públicos del tablero y los mensajes difundidos en `main` entran en el contexto de los miembros implicados. Si solo vas a modificar un módulo, redactar un artículo o hacer un diagnóstico acotado, resuélvelo directamente con el agente principal o lanza 1 o 2 `invoke_subagent`; no uses artillería pesada donde no hace falta.

### Error 2: redactar el brief asumiendo que el otro agente leyó la sesión principal

Ya sea con `invoke_subagent`, `swarm add` o `agent()` dentro de `run_workflow`, todo agente recién creado **arranca completamente en frío**: no ha visto la petición original del usuario, ni tus hallazgos previos, ni las conversaciones de otros agentes del script. Si el brief dice simplemente «cambia el parser según lo que acabamos de comentar», lo más probable es que el nuevo agente acabe adivinando.

Dejar claras tres cosas elimina el 80% del retrabajo: **qué archivos posee, qué no debe tocar bajo ningún concepto y qué criterio define que la tarea está terminada**. Cuando realmente necesites heredar un contexto extenso, utiliza `fork:"<member>"` directamente en `/swarm`.

### Error 3: tratar `parallel` en `run_workflow` como un pool tolerante a fallos

`parallel(items, fn)` aplica una política estricta de `fail-fast`: basta con que un único subagente del lote lance una excepción o se olvide de llamar a la herramienta `finish` para que **todos los demás agentes que se estaban ejecutando en paralelo queden cancelados de inmediato**, perdiendo todos los tokens consumidos hasta ese momento. Si tu caso de uso tolera que falle algún archivo y quieres conservar el resto de los resultados exitosos, envuelve cada llamada en una función `async def` con su propio bloque `try / except` que devuelva un diccionario de error controlado, o cambia a `pipeline` para avanzar elemento por elemento.

### Error 4: olvidar `workspace: "share"` al escribir en paralelo en el mismo repositorio

El valor predeterminado de `workspace` es `inherit`. En cuanto dos escritores modifican archivos, ejecutan `npm run build` o lanzan comandos `git` de forma concurrente sobre el mismo repositorio, en el mejor de los casos el último en escribir sobrescribe al primero y, en el peor, ambos chocan contra archivos de bloqueo. Haz de esto memoria muscular: `share` para escritores concurrentes, `inherit` para investigación de solo lectura y `verifier`, **e integra siempre los cambios en el espacio de trabajo principal antes de limpiar**.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Anterior: [Plugins y colaboración en equipo: `plugin.json`, Marketplace y herencia de configuración](/es/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
- Siguiente: [Sidecars y tareas programadas: `/schedule`, `/automation` y `sidecar.json`](/es/2026/11/28/antigravity/11-sidecars-schedule-and-automations/)
