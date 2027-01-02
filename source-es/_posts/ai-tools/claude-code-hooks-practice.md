---
title: "Claude Code Hooks en práctica: notificaciones automáticas al finalizar tareas"
date: 2026-03-25 15:30:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - Hooks y Automatización
categories:
  - Herramientas de IA
series: claude-code
series_index: 30
description: "Implementa notificaciones de escritorio y en Feishu al finalizar tareas usando Claude Code Hooks, con el código de configuración completo y los problemas reales resueltos en el camino."
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo: Este es mi registro real configurando Claude Code Hooks. Pasar de «funciona» a «funciona realmente bien» implicó tropezar con varios problemas reales; espero que te resulte útil.

---

## 1. ¿Por qué necesitamos esta funcionalidad?

¿Te ha pasado alguna vez lo siguiente?

- Dejas a Claude Code ejecutando una tarea larga (por ejemplo, reescribir 28 artículos de blog)
- Te desconectas un rato mientras termina...
- Cuando vuelves, descubres que la tarea terminó hace rato pero ni te enteraste

**¿No sería ideal recibir una notificación automática?**

Ahí es exactamente donde brillan los Hooks.

<!-- more -->

---

## 2. Resultado final

### Notificación de escritorio

![Notificación de escritorio](/img/claude-code/hooks-desktop-notify.webp)

Muestra un resumen del contenido de la tarea y el número de invocaciones de herramientas.

### Notificación en Feishu

![Notificación en Feishu](/img/claude-code/hooks-feishu-card.webp)

Formato de tarjeta interactiva que incluye:
- Hora de finalización
- Número de invocaciones de herramientas
- Resumen del contenido de la tarea

---

## 3. Pasos de implementación

### 3.1 Crear los scripts de notificación

**Script de notificación de escritorio** `.claude/hooks/notify.sh`:

```bash
#!/bin/bash
# Hook de notificación de escritorio para Claude Code

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# Extraer el último mensaje del usuario desde el transcript
get_last_user_message() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep '"type":"user"' "$TRANSCRIPT_PATH" 2>/dev/null | \
      jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)' 2>/dev/null | \
      tail -1 | \
      jq -r '.message.content[0].text' 2>/dev/null | \
      cut -c1-80
  fi
}

# Contar el número de llamadas a herramientas
get_tool_count() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep -c '"type":"tool_use"' "$TRANSCRIPT_PATH" 2>/dev/null || echo "0"
  else
    echo "0"
  fi
}

LAST_MESSAGE=$(get_last_user_message)
if [ -z "$LAST_MESSAGE" ] || [ "$LAST_MESSAGE" = "null" ]; then
  LAST_MESSAGE="Tarea completada"
fi

TOOL_COUNT=$(get_tool_count)

# Notificación en macOS
if command -v osascript &> /dev/null; then
  osascript -e "display notification \"$LAST_MESSAGE\nLlamadas a herramientas: $TOOL_COUNT\" with title \"✅ Claude Code completado\"" 2>/dev/null
fi

# Notificación en Linux (notify-send)
if command -v notify-send &> /dev/null; then
  notify-send "✅ Claude Code completado" "$LAST_MESSAGE\nLlamadas a herramientas: $TOOL_COUNT" 2>/dev/null
fi

exit 0
```

**Script de notificación en Feishu** `.claude/hooks/feishu-notify.sh`:

```bash
#!/bin/bash
# Hook de notificación de Feishu para Claude Code

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# Leer el Webhook desde variables de entorno (evitar hardcodearlo en el repositorio)
WEBHOOK_URL="${FEISHU_WEBHOOK_URL:-}"
[ -z "$WEBHOOK_URL" ] && exit 0

# Extraer el mensaje del usuario y el conteo de llamadas a herramientas (reutiliza funciones de notify.sh)
TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
LAST_MESSAGE="${LAST_MESSAGE:-Tarea completada}"
TOOL_COUNT="${TOOL_COUNT:-0}"

# Construir JSON con jq para evitar fallos si el mensaje contiene comillas dobles o saltos de línea
PAYLOAD=$(jq -n \
  --arg ts "$TIMESTAMP" \
  --arg count "$TOOL_COUNT" \
  --arg msg "$LAST_MESSAGE" \
  '{
    msg_type: "interactive",
    card: {
      config: { wide_screen_mode: true },
      header: {
        title: { tag: "plain_text", content: "✅ Tarea de Claude Code completada" },
        template: "green"
      },
      elements: [
        {
          tag: "div",
          fields: [
            { is_short: true, text: { tag: "lark_md", content: ("**Hora**\n" + $ts) } },
            { is_short: true, text: { tag: "lark_md", content: ("**Llamadas a herramientas**\n" + $count) } }
          ]
        },
        {
          tag: "div",
          text: { tag: "lark_md", content: ("**Contenido de la tarea**\n" + $msg) }
        }
      ]
    }
  }')

curl -s -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" > /dev/null 2>&1

exit 0
```

### 3.2 Configurar los Hooks

Añade lo siguiente en `.claude/settings.json`:

```json
{
  "hooks": {
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.sh"
          },
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/feishu-notify.sh"
          }
        ]
      }
    ]
  }
}
```

### 3.3 Obtener la URL del Webhook de Feishu

1. En el grupo de Feishu, haz clic en la esquina superior derecha en «Configuración» → «Bots de grupo»
2. Haz clic en «Añadir bot» → selecciona «Bot personalizado»
3. Copia la URL del Webhook

---

## 4. Problemas reales encontrados

### Problema 1: Stop vs. SessionEnd

Al principio utilicé `SessionEnd`, y el resultado fue que:
- La notificación solo se disparaba al finalizar la sesión (al salir o ejecutar `/clear`)
- En lugar de dispararse cada vez que se completaba una tarea

**Enfoque correcto**: usa el evento `Stop`, que se dispara cada vez que Claude termina una respuesta.

| Evento | Momento de activación | Uso |
|------|---------|------|
| `Stop` | Cuando Claude termina una respuesta | ✅ Notificación de tarea completada |
| `SessionEnd` | Al finalizar la sesión | Tareas de limpieza (tiempo de espera de solo 1.5 s) |

### Problema 2: El evento Stop no tiene el campo reason

En la documentación oficial, `SessionEnd` incluye un campo `reason`, pero `Stop` no.

Al principio intenté leer `reason` desde el evento `Stop` y el resultado siempre era `unknown`.

**Enfoque correcto**: el formato de entrada del evento `Stop` es:

```json
{
  "hook_event_name": "Stop",
  "session_id": "xxx",
  "transcript_path": "/path/to/transcript.jsonl",
  "stop_hook_active": false
}
```

Debes extraer el contenido de la tarea desde `transcript_path` en lugar de intentar leer `reason`.

### Problema 3: Los mensajes de usuario en el transcript no son solo entradas reales del usuario

Los registros con `type: "user"` en el archivo `transcript` incluyen:
- Entradas reales del usuario
- Resultados devueltos por herramientas (`tool_result`)
- Mensajes automáticos del IDE (como `<ide_opened_file>`)

**Enfoque correcto**: filtra todo lo que no sea una entrada real del usuario:

```bash
grep '"type":"user"' "$TRANSCRIPT_PATH" | \
  jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)'
```

### Problema 4: Formato de mensaje de Feishu

Los bots de Feishu admiten dos formatos de mensaje:
- `text`: texto plano, sencillo pero poco vistoso
- `interactive`: formato de tarjeta, más atractivo pero con una estructura más compleja

Al principio escribí mal la estructura de la tarjeta y los mensajes no salían. Luego descubrí que `fields` dentro de `elements` debe ir en formato de array.

**Formato correcto**:

```json
{
  "msg_type": "interactive",
  "card": {
    "header": { ... },
    "elements": [
      {
        "tag": "div",
        "fields": [
          { "is_short": true, "text": { "tag": "lark_md", "content": "..." } }
        ]
      }
    ]
  }
}
```

### Problema 5: Los cambios en la configuración de Hooks requieren reiniciar la sesión

Se trata de un mecanismo de seguridad oficial:
- Al iniciar la sesión se captura una instantánea (snapshot) de la configuración de Hooks
- Durante toda la sesión se utiliza esa instantánea
- Los cambios externos no surten efecto de inmediato

**Enfoque correcto**: tras modificar la configuración de Hooks, reinicia la sesión o ejecuta `/hooks` para confirmarlo.


### Trampa 6: Semántica de códigos de salida y guardia `stop_hook_active` (revisión 2027-01)

Al pasar `Stop` y `PreToolUse` de simples avisos a puertas de control estrictas, conviene fijar dos detalles en el script:

1. **Códigos de salida**: `exit 0` permite continuar; `exit 2` **bloquea la acción y devuelve `stderr` a Claude** para que corrija el fallo; cualquier otro código distinto de cero se trata como error no bloqueante.
2. **Evitar bucles en `Stop`**: Si un hook `Stop` devuelve `exit 2` cuando fallan las pruebas, comprueba `stop_hook_active` en el JSON de entrada; cuando ya sea `true`, sal con `exit 0` para evitar un bucle infinito de reintentos.
---

## 5. Consejos de depuración

### Probar el script manualmente

```bash
# Simular entrada de evento Stop
echo '{"hook_event_name": "Stop", "transcript_path": "/path/to/transcript.jsonl"}' | \
  bash .claude/hooks/notify.sh
```

### Comprobar el Webhook de Feishu

```bash
export FEISHU_WEBHOOK_URL="https://open.feishu.cn/open-apis/bot/v2/hook/tu-webhook-url"
curl -X POST "$FEISHU_WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{"msg_type":"text","content":{"text":"Mensaje de prueba"}}'
```

Si devuelve `{"StatusCode":0}`, significa que funcionó correctamente.

---

## 6. Conclusión

Tras esta experiencia práctica, me quedan tres aprendizajes clave:

1. **Los Hooks son obligatorios**: Claude puede llegar a «olvidar» reglas escritas en `CLAUDE.md`, pero un Hook se ejecuta el 100 % de las veces
2. **Conviene leer a fondo la documentación oficial**: la diferencia entre `Stop` y `SessionEnd`, así como el formato de entrada, están documentados con total claridad
3. **La depuración requiere paciencia**: el formato del `transcript` es complejo y conviene verificar la salida paso a paso

---

## Artículos relacionados

- [Lectura a fondo de la documentación oficial: Referencia de Hooks](/es/2026/03/27/ai-tools/official-docs/hooks/) - Lectura completa y detallada de la documentación oficial de Hooks
- [Mejores prácticas de Claude Code](/es/2026/03/12/ai-tools/claude-code-best-practice/) - Mi experiencia práctica original

---

*Última actualización: 2027-01-02*

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Guía rápida práctica de la CLI de Claude Code](/es/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)
- Siguiente: [Claude Code Subagent en práctica: reescribiendo 20 artículos de blog en paralelo](/es/2026/03/25/ai-tools/claude-code-subagent-practice/)
