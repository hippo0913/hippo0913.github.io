---
title: "Cómo dar instrucciones a Claude Code: técnicas prácticas de prompting"
date: 2026-04-07 11:00:00
updated: 2026-04-07 11:00:00
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories:
  - Herramientas de IA
series: claude-code-advanced
series_index: 4
description: "Escribir un prompt para Claude Code no es chatear, sino asignar una tarea a un agente. 4 principios clave, una tabla de referencia rápida y una plantilla lista para copiar para obtener siempre el resultado esperado."
cover: /img/covers/claude-workflow.webp
---

Una vez le pedí a Claude Code que «optimizara un poco los archivos de configuración» y reescribió por completo `_config.yml` y `_config.butterfly.yml`: cambió el formato, eliminó los comentarios y hasta modificó la paleta de colores del tema. Al abrir la vista previa local, el diseño de todo el sitio estaba roto. Después de revertir los cambios reflexioné bastante y llegué a una conclusión clara: la causa raíz del desastre no fue falta de capacidad de Claude, sino que la tarea que le di era demasiado ambigua.

<!-- more -->

La idea clave se resume en una sola frase: **interactuar con Claude Code no es chatear, es asignar una tarea a un agente**. En una conversación puedes ser impreciso; en una tarea, no. Una vez asimilas este modelo mental, todo lo demás es cuestión de técnica.

---

## Cuatro principios fundamentales

### Principio 1: Define el objetivo, no los pasos

Claude es un ejecutor con criterio propio, no una máquina que solo sigue instrucciones paso a paso. Decirle «qué quieres lograr» funciona mucho mejor que indicarle «cómo hacerlo».

**Antes**:

> Primero lee main.go, luego revisa el directorio router, encuentra la ruta /api/users, cambia su handler para que consulte la base de datos en lugar de devolver datos hardcodeados, después ejecuta las pruebas y, si pasan, haz commit.

**Después**:

> La ruta `/api/users` devuelve actualmente datos hardcodeados; cámbiala para que consulte la base de datos. Asegúrate de que las pruebas existentes pasen antes de hacer commit.

La segunda versión es más corta, pero mucho más clara. Claude leerá los archivos, localizará la ruta, editará el código y ejecutará las pruebas por su cuenta: no hace falta llevarlo de la mano en cada paso.

### Principio 2: Añade restricciones, no solo descripciones

Decir simplemente «mejóralo» equivale a no decir nada. Debes dejar explícito qué significa «mejor».

**Antes**:

> Optimiza esta función.

**Después**:

> Optimiza la función `ListUsers` en `internal/service/user.go` con los siguientes requisitos:
> 1. Reducir la complejidad temporal por debajo de O(n)
> 2. Mantener intacta la firma de la función
> 3. Conservar las pruebas existentes

Tres restricciones concretas (objetivo de rendimiento, estabilidad de la interfaz y compatibilidad con las pruebas) valen mucho más que un genérico «optimiza esto».

### Principio 3: Da una referencia en lugar de empezar desde cero

Si ya tienes en mente el resultado que buscas, proporcionar un archivo de referencia a Claude es diez veces más rápido que intentar describirlo con palabras.

**Antes**:

> Escribe un middleware de manejo de errores que capture los panic, devuelva una respuesta de error en formato JSON y registre los logs.

**Después**:

> Siguiendo el estilo de `internal/middleware/auth.go`, escribe un middleware de manejo de errores. Requisitos: capturar panic, devolver una respuesta de error en JSON y registrar logs.

Esas pocas palabras —«siguiendo el estilo de `auth.go`»— te ahorran párrafos enteros de explicaciones sobre convenciones de nombres, estructura de paquetes y formato de códigos de error.

### Principio 4: Divide las tareas complejas

Un prompt gigante rinde peor que tres prompts pequeños. No porque Claude no pueda procesar textos largos, sino porque avanzar por fases te permite verificar resultados y corregir el rumbo en cada paso.

Tomemos como ejemplo «refactorizar el módulo de usuarios», dividido en tres pasos:

```bash
# Paso 1: solo analizar, sin modificar código
> Revisa internal/service/user.go, actualmente tiene 800 líneas.
> Lista los métodos que deberían dividirse y el plan de separación, sin modificar código.

# Paso 2: tras confirmar, modificar solo la capa de modelo
> Siguiendo el plan del paso anterior, extrae los métodos de autenticación a auth.go.
> Modifica solo la capa de modelo sin tocar la API, y asegura que compile.

# Paso 3: una vez listo el modelo, actualizar las capas superiores
> Actualiza la capa de API y las pruebas con base en el new model. Asegura que todas las pruebas pasen.
```

---

## Tabla de referencia rápida

Esta tabla resume los cuatro principios de un vistazo para que puedas consultarla rápidamente antes de escribir tu prompt.

| Principio | Escritura instintiva | Cómo deberías escribirlo | Beneficio clave |
|---|---|---|---|
| Objetivo en lugar de pasos | «Primero lee el archivo A, luego revisa B, busca la función C y cámbiala a D» | «La función C actualmente hace X; cámbiala para que haga Y» | Claude planifica la ruta por sí mismo y evita omisiones |
| Restricciones en lugar de descripciones | «Optimiza esto» | «Optimízalo sin cambiar la firma y asegurando que todas las pruebas pasen» | Delimita el alcance y evita modificaciones excesivas |
| Referencia en lugar de empezar de cero | «Escribe un middleware que capture panic y devuelva JSON» | «Siguiendo el estilo de auth.go, escribe un middleware de manejo de errores» | Hereda automáticamente el estilo de código y las convenciones del proyecto |
| Dividir tareas complejas | «Refactoriza todo el módulo de usuarios» | Primero analizar → luego cambiar el modelo → finalmente actualizar la API | Puedes revisar cada paso y ajustar la dirección a tiempo |

---

## Técnicas avanzadas: cómo hacer tus prompts más precisos

### Usa `CLAUDE.md` para restricciones persistentes

Repetir las mismas restricciones en cada prompt resulta agotador. Anota las reglas generales en el archivo `CLAUDE.md` del proyecto y Claude las cargará automáticamente cada vez que inicie sesión. Por ejemplo, estas son las restricciones de mi proyecto de blog:

```yaml
# Fragmento de CLAUDE.md
## Restricciones clave
- Las operaciones irreversibles requieren confirmación (eliminación o sobrescritura de contenido irrecuperable)
- Hacer solo lo solicitado, sin expandir el alcance por cuenta propia
- Preguntar cuando haya dudas, no adivinar

## Normas de artículos
- Máximo 2 etiquetas por artículo
- Los bloques de código deben especificar el lenguaje
- Ejecutar commit + push automáticamente tras los cambios
```

Así, cada vez que pides «escribe un artículo», Claude aplica estas reglas de forma automática sin que tengas que recordarlas en cada prompt.

### Usa referencias a archivos en lugar de descripciones verbales

No describas con palabras cómo es el código o dónde podría estar; indica la ruta exacta y deja que Claude lo lea directamente:

**Forma ineficiente**:

> Mi configuración de base de datos está en el directorio config, en un archivo que empieza por db; dentro hay un parámetro del pool de conexiones llamado max_open_conns, cámbialo de 100 a 200.

**Forma eficiente**:

> Cambia `max_open_conns` de 100 a 200 en `config/db.go`.

### Controla los límites de ejecución del agente

Ante operaciones con cierto riesgo, indica explícitamente qué no debe tocar Claude:

```bash
> Añade paginación a la user API.
> Restricciones: modifica solo internal/handler/user.go e internal/service/user.go,
> no toques el schema de base de datos ni el frontend.
```

Este tipo de restricción en formato de «lista blanca» es mucho más eficaz que un vago «ten cuidado».

---

## Plantilla universal de prompt (lista para copiar)

En el trabajo diario, la mayoría de los prompts pueden seguir esta estructura:

```bash
# === Plantilla de Prompt ===
# [Objetivo] Qué hacer (resumido en una frase clara)
# [Contexto] Rutas de archivos relevantes y estado actual
# [Restricciones] Qué no puede cambiar y qué debe cumplirse
# [Referencia] Archivo o estilo a seguir (opcional)
# [Aceptación] Cómo validar que está terminado (¿pruebas pasando? ¿verificación manual?)

# === Ejemplo de uso real ===
# [Objetivo] Añadir paginación a la API de lista de usuarios
# [Contexto] Método ListUsers en internal/handler/user.go
# [Restricciones] No cambiar el schema de base de datos, mantener el formato de respuesta actual
# [Referencia] Tomar como referencia la paginación de ListOrders en internal/handler/order.go
# [Aceptación] Pruebas unitarias pasando + verificación manual de los datos devueltos
```

No es obligatorio rellenar todos los apartados en cada ocasión, pero **el objetivo siempre va en la primera línea** y **las restricciones justo después**. Si adoptas este hábito, notarás de inmediato una mejora sustancial en la calidad de las respuestas de Claude Code.

---

Escribir un buen prompt se reduce en esencia a tres cosas: **definir con claridad el objetivo, trazar límites precisos y aportar suficiente contexto**. Antes de enviar tu próxima instrucción a Claude Code, tómate 10 segundos para hacer estas tres comprobaciones:

1. ¿Hay palabras ambiguas en mi descripción? («optimizar», «organizar» o «mejorar» cuentan todas).
2. ¿Dejé claro qué partes no se deben tocar?
3. ¿Existe código ya escrito en el proyecto que pueda servir como referencia?

Responde a esas tres preguntas antes de enviar tu prompt y tu productividad se duplicará.

---

## Navegación de la serie

- Índice: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Anterior: [7 antipatrones al escribir CLAUDE.md](/es/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/)
- Siguiente: [Cuándo confiar en Claude Code y cuándo tomar el control](/es/2026/04/07/ai-tools/claude-code-mindset-trust/)
