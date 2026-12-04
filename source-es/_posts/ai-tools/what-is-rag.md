---
title: "Guía completa de RAG: el principio técnico para darle una «memoria externa» a la IA"
date: 2026-04-07 14:05:00
updated: 2026-11-30 21:35:00
tags:
  - Contexto y Reglas
  - Ingeniería Práctica
categories:
  - Herramientas de IA
series: claude-code-advanced
series_index: 11
description: "RAG (generación aumentada por recuperación) permite que un modelo de lenguaje consulte material de referencia antes de responder. Basado en el Cookbook oficial de Anthropic, este artículo explica el funcionamiento de RAG, una implementación mínima, la optimización con Contextual Retrieval y por qué Claude Code se inclina por grep/glob más ingeniería de contexto."
cover: /img/covers/claude-workflow.webp
source_url: https://platform.claude.com/cookbook/capabilities-retrieval-augmented-generation-guide
---

> 💬 hippo: RAG ha sido una de las técnicas más populares en la capa de aplicaciones de IA desde 2024. El problema central que resuelve es muy simple: lograr que las respuestas de un LLM estén respaldadas por fuentes reales en lugar de improvisar de memoria. Tomando como referencia la guía de RAG del Cookbook oficial de Anthropic, este artículo te lleva desde los fundamentos hasta una implementación funcional.

---

## 1. ¿Por qué necesitamos RAG?

Los modelos de lenguaje grandes (LLM) son muy potentes, pero tienen tres limitaciones estructurales:

1. **Fecha de corte de conocimiento**: los datos de entrenamiento tienen una fecha límite, así que el modelo no sabe qué ocurrió en 2024 ni después.
2. **Alucinaciones (Hallucination)**: cuando no está seguro, es capaz de inventar una respuesta con total seguridad.
3. **Sin acceso a datos privados**: no puede ver ni una sola palabra de los documentos internos o las bases de datos de tu empresa.

**RAG (Retrieval-Augmented Generation, generación aumentada por recuperación)** existe precisamente para resolver estos tres problemas. La idea es muy intuitiva: **en lugar de pedirle al modelo que responda de memoria, primero busca material de referencia y luego genera la respuesta basándose en esa información.**

Por poner una analogía: pedirle al LLM que responda directamente equivale a un examen a libro cerrado; añadir RAG equivale a un examen a libro abierto. Un examen a libro abierto no garantiza necesariamente una mejor nota, pero al menos evita que invente respuestas.

<!-- more -->

---

## 2. Cómo funciona RAG

El flujo de trabajo de RAG consta de tres pasos: **Recuperación → Aumento → Generación**.

```text
Pregunta del usuario
  ↓
[1. Recuperación (Retrieval)]  Convierte la pregunta en un vector y busca los fragmentos más relevantes en la base de conocimiento
  ↓
[2. Aumento (Augmented)]       Inserta el contenido recuperado en el prompt como contexto
  ↓
[3. Generación (Generation)]   El LLM genera la respuesta apoyándose en ese contexto
```

Cada paso involucra varios conceptos clave que vale la pena revisar uno por uno:

### 2.1 Vectorización (Embedding)

Consiste en transformar un fragmento de texto en un arreglo de números (vector) que captura su significado semántico. Los textos con significados parecidos quedan cerca entre sí en el espacio vectorial; los textos con significados distintos quedan lejos.

Por ejemplo, «¿qué es el aprendizaje automático?» y «¿qué es ML?» significan prácticamente lo mismo, así que sus vectores están muy próximos en un espacio de alta dimensión; en cambio, «¿qué es el aprendizaje automático?» y «¿qué hay de almuerzo hoy?» quedan muy alejados.

Entre los modelos de embedding más utilizados se encuentran `text-embedding-3-small` de OpenAI y `voyage-3` de Voyage AI.

### 2.2 Base de datos vectorial

Es una base de datos especializada en almacenar y consultar vectores. Algunas de las más conocidas son Pinecone, Weaviate, Chroma y Milvus. Su capacidad principal es la **búsqueda semántica**: en lugar de buscar coincidencias exactas de palabras clave, recupera el contenido más relevante según su significado.

### 2.3 Fragmentación (Chunking)

Consiste en dividir documentos largos en fragmentos más pequeños (por lo general de unos cientos hasta mil tokens) para vectorizar y almacenar cada fragmento por separado. ¿Por qué? Porque si indexas un documento completo como una sola unidad de recuperación, la precisión de búsqueda cae drásticamente: cuando un usuario hace una pregunta concreta, necesitas devolver el pasaje más relevante, no el documento entero.

> 💬 hippo: La fragmentación es el paso más fácil de pasar por alto en un sistema RAG y, a la vez, el que mayor impacto tiene. Si los fragmentos son demasiado grandes, la recuperación pierde precisión; si son demasiado pequeños, se pierde el contexto. No existe un valor óptimo universal: hay que ajustarlo según el tipo de documento y el patrón de consulta.

---

## 3. Cómo es un sistema RAG mínimo

Siguiendo el Level 1 Basic RAG del Cookbook de Anthropic, así se implementa un sistema mínimo con Python, el SDK de Anthropic y Voyage AI:

```python
import anthropic
import voyageai
import numpy as np

# 1. Preparar la base de conocimiento (conjunto de fragmentos de documentos)
documents = [
    "RAG significa Retrieval-Augmented Generation.",
    "La vectorización (Embedding) convierte el texto en arrays numéricos para capturar la semántica.",
    "La fragmentación (Chunking) divide documentos largos en segmentos pequeños para una recuperación precisa.",
    # ... más fragmentos de documentos
]

# 2. Vectorizar y almacenar en la base de conocimiento (indicar input_type="document" en los documentos)
vo = voyageai.Client()
doc_embeddings = np.asarray(
    vo.embed(documents, model="voyage-3", input_type="document").embeddings,
    dtype=np.float32,
)
# Normalización L2 explícita: solo el producto escalar de vectores unitarios equivale exactamente a la similitud del coseno
doc_embeddings = doc_embeddings / np.linalg.norm(doc_embeddings, axis=1, keepdims=True)

# 3. Recuperación: vectorizar también la pregunta del usuario y buscar los documentos más similares
def retrieve(query, top_k=2):
    query_vec = np.asarray(
        vo.embed([query], model="voyage-3", input_type="query").embeddings[0],
        dtype=np.float32,
    )
    query_vec = query_vec / np.linalg.norm(query_vec)
    similarities = np.dot(doc_embeddings, query_vec)  # Producto escalar de vectores unitarios = similitud del coseno
    top_indices = np.argsort(similarities)[-top_k:][::-1]
    return [documents[i] for i in top_indices]

# 4. Aumento + Generación: insertar los resultados recuperados en el prompt para que el modelo responda
client = anthropic.Anthropic()

def answer(query):
    contexts = retrieve(query)
    prompt = f"""Responde a la pregunta basándote en el siguiente material de referencia. Si la respuesta no está en el material, di "No estoy seguro".

Material de referencia:
{chr(10).join(f'- {c}' for c in contexts)}

Pregunta: {query}"""

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1024,
        messages=[{"role": "user", "content": prompt}]
    )
    return response.content[0].text

# Pruébalo
print(answer("¿Qué es RAG?"))
```

Así se corresponden los tres pasos clave con el código:

| Paso | Ubicación en el código | Qué hace |
|------|------------------------|----------|
| Recuperación | Función `retrieve()` | Vectoriza la pregunta → calcula la similitud contra los vectores de la base de conocimientos → devuelve el top-k |
| Aumento | Construcción del prompt en `answer()` | Inserta los fragmentos recuperados dentro del prompt como contexto |
| Generación | `client.messages.create()` | Claude genera la respuesta a partir del contexto proporcionado |

> 💬 hippo: Hay dos pequeños detalles de ingeniería que conviene convertir en hábito: primero, `np.dot` solo equivale estrictamente a la similitud del coseno cuando los vectores ya tienen **normalización L2 (longitud unitaria)** (`voyage-3` devuelve vectores normalizados por defecto, pero si cambias a otro modelo sin normalizar, los resultados se desviarán); segundo, en entornos de producción usa una base de datos vectorial (Pinecone, Chroma, pgvector, etc.). Aun así, la lógica central no cambia: **recuperar contenido relevante, insertarlo en el prompt y dejar que el modelo responda**; no hay ninguna magia detrás.

---

## 4. Optimizaciones avanzadas de RAG

Un sistema mínimo funciona, pero sus resultados suelen quedarse cortos. El Cookbook de Anthropic plantea una escalera clara de optimización:

### 4.1 De RAG básico a índice de resúmenes

**Problema**: los fragmentos originales de los documentos pueden contener muchos detalles irrelevantes, por lo que los pasajes recuperados no son lo bastante concisos.

**Solución**: generar un resumen para cada fragmento y realizar la búsqueda comparando contra esos resúmenes. Esto aumenta la precisión de emparejamiento y devuelve contenido más enfocado.

**Resultado**: en las pruebas de Anthropic, la precisión de extremo a extremo pasó del 71 % al 81 %.

### 4.2 Reordenamiento (Reranking)

**Problema**: la búsqueda por similitud vectorial funciona como un «primer filtro grueso» y puede traer de vuelta resultados poco relevantes.

**Solución**: hacer primero una búsqueda amplia (tomar los top-20 o incluso más) y luego usar un LLM para reordenar los candidatos y quedarse únicamente con los top-k más relevantes.

```python
import re

def rerank(query, candidates, top_k=3):
    """Reordena los resultados candidatos con Claude tolerando variaciones en el formato de salida del modelo"""
    if not candidates:
        return []

    prompt = f"""Ordena los siguientes fragmentos de documentos según su relevancia para la pregunta.
Pregunta: {query}
Fragmentos candidatos:
{chr(10).join(f'{i+1}. {c}' for i, c in enumerate(candidates))}
Devuelve los {top_k} números de fragmentos más relevantes, separados por comas. Devuelve solo los números."""

    try:
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=64,
            messages=[{"role": "user", "content": prompt}]
        )
        raw_text = response.content[0].text
    except Exception:
        # Si la API falla, recurrir a los resultados del filtrado inicial para no bloquear el flujo principal
        return candidates[:top_k]

    # Extraer números con regex, deduplicar y validar límites para evitar fallos si el LLM añade texto explicativo
    seen = set()
    selected = []
    for num in re.findall(r"\d+", raw_text):
        idx = int(num) - 1
        if 0 <= idx < len(candidates) and idx not in seen:
            seen.add(idx)
            selected.append(candidates[idx])
            if len(selected) == top_k:
                break

    return selected if selected else candidates[:top_k]
```

### 4.3 Contextual Retrieval (recomendado oficialmente por Anthropic)

Es un método propuesto por Anthropic en 2024 cuya idea central es: **añadir contexto a cada fragmento**.

La fragmentación convencional corta el texto de forma brusca: una vez aislado un bloque, se pierde todo lo que venía antes y después. Contextual Retrieval utiliza un LLM antes de la vectorización para redactar una breve «explicación contextual» para cada fragmento:

```python
def contextualize(chunk, full_document):
    """Añadir contexto al fragmento"""
    prompt = f"""<document>
{full_document}
</document>

Este es un fragmento de un documento:
<chunk>
{chunk}
</chunk>

Explica en una o dos frases el contexto de este fragmento dentro del documento completo. Devuelve solo la explicación del contexto, sin contenido adicional."""

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=100,
        messages=[{"role": "user", "content": prompt}]
    )
    context = response.content[0].text
    return f"{context}\n{chunk}"  # Contexto + fragmento original
```

Al vectorizar conjuntamente `explicación contextual + fragmento original`, la precisión de recuperación mejora sustancialmente. Según las pruebas de Anthropic, **la tasa de fallos de recuperación se reduce en un 67 %**. Además, el costo es muy bajo: combinado con *prompt caching*, cuesta apenas $1.02 por cada millón de tokens de documentos.

### 4.4 Líneas de vanguardia

- **GraphRAG**: sustituye la recuperación puramente vectorial por grafos de conocimiento; destaca en preguntas que requieren razonamiento entre múltiples documentos.
- **Agentic RAG**: permite que un agente de IA decida de forma autónoma «si necesita recuperar información, qué buscar y si lo encontrado basta», iterando en varias rondas hasta quedar satisfecho.

> 💬 hippo: GraphRAG y Agentic RAG siguen evolucionando rápidamente, así que por ahora no profundizaré en ellos. Para la mayoría de los casos, combinar **Contextual Retrieval + Reranking** ya ofrece un rendimiento muy sólido.

---

## 5. Casos de uso y limitaciones de RAG

### Cuándo usar RAG

| Escenario | Descripción |
|-----------|-------------|
| Preguntas y respuestas sobre bases de conocimiento corporativas | Los empleados consultan en lenguaje natural documentos internos, políticas y preguntas frecuentes (FAQ) |
| Bots de atención al cliente | Responden preguntas de los usuarios con base en la documentación del producto, en lugar de mantener conversaciones genéricas |
| Análisis de documentos legales o financieros | Recuperan cláusulas relevantes entre grandes volúmenes de documentación especializada |
| Preguntas y respuestas sobre repositorios de código | Por ejemplo: «¿cómo está implementada la lógica de autenticación en este proyecto?» |

### Cuándo no usar RAG

**Recomendación oficial de Anthropic**: si tu base de conocimientos tiene menos de 200 000 tokens (aproximadamente 150 000 palabras), incluir todo el contenido directamente en el prompt funciona mejor que implementar RAG. La ventana de contexto de Claude ya es muy amplia y no tiene sentido montar una base de datos vectorial para conjuntos de datos pequeños.

### Limitaciones de RAG

- **La fragmentación rompe el contexto**: al cortar el texto de golpe, se pierde la continuidad con lo anterior y lo posterior (Contextual Retrieval ayuda a mitigarlo).
- **Similitud vectorial ≠ comprensión semántica**: a veces dos ideas parecidas expresadas con palabras distintas no aparecen en la búsqueda vectorial y, en otras ocasiones, las mismas palabras con significados distintos sí generan coincidencias.
- **Costo de construcción y mantenimiento**: cada vez que la base de conocimientos se actualiza hay que volver a vectorizar, y la estrategia de fragmentación exige ajustes continuos.

---

## 6. Reflexión adicional: ¿por qué Claude Code no usa RAG vectorial tradicional?

Antes incluimos las «preguntas y respuestas sobre repositorios de código» entre los casos de uso de RAG, pero si has usado Claude Code o Antigravity (AGY), habrás notado un hecho bastante contraintuitivo: **no construyen una base de datos vectorial local para tu proyecto, sino que inspeccionan el código en tiempo real mediante herramientas como `grep`, `glob` y `read_file`.**

No se trata de pereza, sino de que las características de ingeniería de un repositorio de código son completamente distintas a las de una base documental convencional:

1. **El código cambia con altísima frecuencia y los índices vectoriales nacen desfasados**: basta modificar una línea o cambiar de rama en Git para que los archivos locales cambien al instante. Mantener un índice vectorial sincronizado en tiempo real es costoso y propenso a lecturas obsoletas; en cambio, `ripgrep` y `glob` escanean el disco directamente, responden en milisegundos y reflejan siempre el estado más reciente.
2. **La fragmentación fija destroza la semántica del código**: el código depende estrictamente de definiciones exactas de símbolos, declaraciones de tipos, cadenas de llamadas e `import` entre archivos. Dividir por cantidad de tokens separa fácilmente la firma de una función de su implementación, o deja fuera un middleware o archivo de configuración clave; permitir que el agente use primero `grep` para localizar un símbolo y luego recorra la cadena de llamadas leyendo archivos completos con `read_file` conserva un contexto mucho más íntegro.
3. **La búsqueda en código exige «coincidencia literal exacta» antes que «semántica difusa»**: para averiguar dónde se maneja `ErrNotFound` o qué ruta tiene montado `AuthMiddleware`, las expresiones regulares y la búsqueda exacta de cadenas son mucho más precisas que la similitud del coseno entre vectores.
4. **Menor costo en seguridad y privacidad**: no hace falta trocear todo un repositorio privado ni enviarlo a una API externa de embeddings o a una base vectorial remota; todo se lee bajo demanda desde el directorio local.

Esto dibuja con claridad la división de responsabilidades entre ambos paradigmas de recuperación:

| Dimensión | RAG vectorial tradicional (incluido Contextual Retrieval) | Recuperación agéntica en tiempo real (`grep`/`glob` + ingeniería de contexto) |
|-----------|-----------------------------------------------------------|------------------------------------------------------------------------------|
| Escenario típico | Políticas corporativas, documentación de soporte, grandes corpus no estructurados en PDF o Wiki | Repositorios de código en evolución continua, archivos de configuración locales y diagnóstico de registros (logs) |
| Punto fuerte en recuperación | Coincidencia por paráfrasis semántica («proceso de reembolso» coincide con «solicitud de gastos de viaje») | Seguimiento exacto de símbolos y exploración progresiva en varias rondas |
| Frescura de los datos | Depende de reconstrucción de índices offline o casi en tiempo real | Lee directamente el estado más reciente del disco, sin latencia |
| Foco de costo | Preprocesamiento de fragmentación, embeddings y mantenimiento de la base vectorial | Gestión de la ventana de contexto en tiempo de ejecución y control de rondas de llamadas a herramientas |

> 💬 hippo: En un Coding Agent, «escribir el mapa de arquitectura en `CLAUDE.md` / `AGENTS.md` + dejar que el agente inspeccione el código más reciente con `grep`/`glob`» es, en esencia, una forma más ligera de **recuperación agéntica e ingeniería de contexto**. Si quieres profundizar en el bucle y el diseño del andamiaje de un Coding Agent, puedes leer [Cómo funciona Claude Code](/es/2026/03/25/ai-tools/official-docs/how-claude-code-works/) y [Entendiendo Agent Harness a fondo](/es/2026/03/31/ai-tools/claude-code-harness-engineering/).

---

## 7. Resumen

| Punto clave | En una frase |
|-------------|--------------|
| Qué es RAG | Técnica que permite a un LLM «consultar material de referencia» antes de responder |
| Flujo central | Recuperación (buscar contenido relevante) → Aumento (insertarlo en el prompt) → Generación (responder a partir del contexto) |
| Componentes clave | Fragmentación, vectorización, base de datos vectorial y búsqueda semántica |
| Optimizaciones avanzadas | Índice de resúmenes, reordenamiento y Contextual Retrieval |
| Cuándo no usarlo | Si la base de conocimientos tiene < 200 000 tokens, inclúyela directamente en el prompt; para repositorios de código muy cambiantes, conviene más la recuperación agéntica en tiempo real |

**Recursos recomendados**:

- [Anthropic Cookbook: RAG Guide](https://platform.claude.com/cookbook/capabilities-retrieval-augmented-generation-guide) — Referencia principal de este artículo; incluye código completo de implementación y métodos de evaluación.
- [Contextual Retrieval](https://www.anthropic.com/news/contextual-retrieval) — Método de optimización de recuperación propuesto oficialmente por Anthropic que reduce en un 67 % la tasa de fallos de recuperación.
---

## Navegación de la serie

- Índice: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Artículo anterior: [Protege tu flujo de trabajo en Claude Code con Hooks](/es/2026/04/18/ai-tools/claude-code-hooks-guard-workflow/)
- Lectura recomendada: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
