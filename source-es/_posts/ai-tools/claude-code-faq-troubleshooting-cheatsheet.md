---
title: "FAQ de resolución de problemas en Claude Code: guía rápida de autenticación, MCP, Hooks y contexto"
date: 2026-12-08 13:30:00
updated: 2026-12-08 13:30:00
tags:
  - Claude Code
  - Ingeniería Práctica
  - Flujo de Trabajo e Introducción
categories:
  - Herramientas de IA
description: "Guía rápida de los 6 fallos más frecuentes en Claude Code: errores 401 y proxy, control de contexto, desconexiones de MCP y stdout, Hooks, permisos y Subagents en paralelo."
cover: /img/ai-tools/claude-code-faq-cover.webp
---

Al editar repositorios a diario y con intensidad usando **Claude Code**, lo que suele frenar el ritmo no es escribir código, sino seis fallos recurrentes: errores 401 al iniciar sesión, pérdida de memoria en sesiones largas, desconexiones de MCP, Hooks inactivos o en bucle infinito, avisos constantes de permisos y archivos pisados al trabajar en paralelo.

Esta guía omite lo básico y conserva solo una referencia directa de **síntoma → conclusión → comandos listos para copiar**. Ante un error, usa la tabla de enrutamiento siguiente para localizar el origen en 30 segundos y entra en los enlaces del final de cada sección solo cuando necesites revisar el mecanismo a fondo.

<!-- more -->

---

## 1. ¿Cómo localizar el origen de un error en 30 segundos?

No reinstales ni borres tu directorio de configuración de inmediato. Ejecuta primero `claude doctor` y salta directamente a la sección que coincida con el síntoma:

| Síntoma observado | Comando inicial | Sección correspondiente |
| :--- | :--- | :--- |
| Arranque bloqueado, error 401/403 o comando no encontrado | `claude doctor` + `env \| grep -iE 'ANTHROPIC\|PROXY'` | Sección 2: Autenticación y red |
| Respuestas imprecisas, olvido de reglas o disparo de tokens | Ejecutar `/context` y `/cost` dentro de la sesión | Sección 3: Control de contexto |
| MCP devuelve `Connection closed` o tarda demasiado en iniciar | `claude mcp list` + ejecutar el servidor fuera del cliente | Sección 4: Diagnóstico de MCP |
| El Hook no bloquea comandos o `Stop` reintenta sin fin | `claude --debug` + prueba por tubería con JSON para ver el código de salida | Sección 5: Depuración de Hooks |
| Aprobación en cada paso, bloqueo del sandbox o `Bash` colgado | Revisar reglas `allow`/`deny` en `settings.json` | Sección 6: Permisos y sandbox |
| Varias tareas en paralelo corrompen el mismo archivo | Verificar límites de archivos de Subagents o aislamiento `worktree` | Sección 7: Concurrencia y selección |

---

## 2. ¿Cómo diagnosticar fallos de instalación, autenticación y proxy?

**Conclusión en una frase**: El 90 % de los errores 401/403 no se deben a tu cuenta, sino a una variable residual `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL` o un proxy caducado en la shell que sobrescribe la sesión OAuth.

Es muy común iniciar sesión con una suscripción Pro/Max y que la terminal siga devolviendo saldo insuficiente o 401. El origen está en un `export` antiguo de API Key dentro de `.bashrc` o `.zshrc`, ya que las variables de entorno tienen precedencia sobre las credenciales interactivas.

```bash
# 1. Ejecutar el diagnóstico integrado (ruta de instalación, método de autenticación y canal de actualización)
claude doctor

# 2. Comprobar si la shell actual conserva variables de entorno conflictivas
env | grep -iE 'ANTHROPIC|CLAUDE|HTTP_PROXY|HTTPS_PROXY|NO_PROXY'

# 3. Retirar las variables conflictivas para una prueba mínima (debe responder pong con código de salida 0)
env -u ANTHROPIC_API_KEY -u ANTHROPIC_BASE_URL claude -p "ping"

# 4. Abrir los registros de depuración para confirmar a qué endpoint se envía la petición
claude --debug
```

| Síntoma frecuente | Causa raíz más probable | Corrección más rápida |
| :--- | :--- | :--- |
| `401 Unauthorized` / API Key inválida | Una `ANTHROPIC_API_KEY` antigua sobrescribe OAuth | Ejecuta `unset ANTHROPIC_API_KEY` y vuelve a lanzar `/login` |
| Carga infinita o `ETIMEDOUT` / `ECONNRESET` | La terminal no usa proxy o el puerto del proxy ha caído | Verifica el proxy con `curl -I https://api.anthropic.com` |
| `command not found: claude` | El directorio de instalación falta en `PATH` o hay versiones duplicadas | Revisa con `which -a claude`, limpia copias residuales y deja una sola ruta |
| Fallo de verificación de certificado TLS corporativo | Un proxy corporativo reemplaza el certificado | Configura `NODE_EXTRA_CA_CERTS`; nunca desactives la validación TLS global |

Para revisar todos los parámetros de CLI y el diagnóstico del entorno, consulta [Lectura a fondo de la documentación oficial: Solución de problemas](/es/2026/03/05/ai-tools/official-docs/troubleshooting/) y [Guía rápida práctica de la CLI de Claude Code](/es/2026/04/03/ai-tools/claude-code-cli-cheatsheet/).

---

## 3. ¿Cómo frenar el desbordamiento de contexto, la pérdida de memoria y el disparo de tokens?

**Conclusión en una frase**: Cuando el contexto supera el 60 %–70 %, la precisión del modelo decae con claridad. Mantén `CLAUDE.md` breve, ejecuta `/clear` al cambiar de tarea y aplica `/compact` con un enfoque explícito antes de que una sesión larga se sature.

No confíes en que una ventana de 200K/1M aguanta cualquier volumen sin coste. En la práctica, tres elementos agotan el presupuesto: trazas de pruebas de miles de líneas sin recortar, archivos `CLAUDE.md` enciclopédicos de cientos de líneas y servidores MCP con demasiados esquemas cargados al completo.

```bash
# Revisar en cualquier momento el reparto del contexto y el gasto dentro de la sesión
/context     # Muestra el porcentaje de prompt del sistema, MCP, Rules e historial
/cost        # Muestra el consumo acumulado de tokens en la sesión

# Al cambiar de fase dentro de la misma tarea, comprime indicando qué conservar
/compact Conserva la lista de archivos completados, las decisiones de arquitectura y los 2 tests pendientes; descarta logs anteriores

# Al pasar a un requisito distinto, limpia por completo (más limpio y económico que /compact)
/clear
```

{% note info %}
Para controlar el presupuesto en el día a día bastan tres límites: primero, deja en `CLAUDE.md` solo comandos de compilación, líneas rojas e índice de directorios, moviendo los procedimientos detallados a `SKILL.md` bajo demanda (consulta [7 antipatrones al escribir CLAUDE.md](/es/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/)); segundo, añade `| tail -n 80` al ejecutar pruebas o revisar registros para recortar el ruido; tercero, delega la exploración de solo lectura en más de diez archivos a un Subagent para recibir solo un resumen y no volcar todo el código fuente en la sesión principal.
{% endnote %}

Tienes más señales de alerta para sesiones largas en [Qué hacer cuando se llena el contexto: guía de supervivencia para tareas largas en Claude Code](/es/2026/04/07/ai-tools/claude-code-pitfalls-context-management/).

---

## 4. ¿Qué hacer si un MCP Server no conecta, excede el tiempo de espera o contamina el contexto?

**Conclusión en una frase**: La causa más frecuente de fallo en un MCP local por `stdio` es escribir registros no JSON en `stdout`, o que una shell no interactiva no encuentre `node`/`npx`.

El canal `stdio` de MCP (Model Context Protocol) reserva `stdout` estrictamente para tramas JSON-RPC. Aunque el script imprima una sola línea como `console.log("ready")` al iniciar, el cliente interrumpe el análisis y cierra la conexión.

```bash
# 1. Consultar el ámbito y el estado de salud de todos los MCP Server configurados
claude mcp list

# 2. Revisar el comando real de arranque y las variables de entorno de un servidor
claude mcp get <server-name>

# 3. Ejecutar el servidor fuera del cliente para comprobar que stdout queda limpio (debe esperar stdin en silencio)
<your-mcp-command> <args> 2>/tmp/mcp-stderr.log
```

| Error observado | Causa típica | Solución |
| :--- | :--- | :--- |
| `Connection closed` / `Failed to parse JSON` | El servidor imprime registros en `stdout` o `.bashrc` escribe un mensaje de bienvenida | Redirige los registros a `stderr` y usa la ruta absoluta del binario para evitar shells interactivas |
| `ENOENT` / no encuentra `npx` o `node` | La ruta de NVM/fnm no se carga en shells no interactivas | Usa rutas absolutas en `.mcp.json` o un script envoltorio ligero que complete `PATH` |
| `.mcp.json` del proyecto está configurado pero no surte efecto | Los MCP de nivel de proyecto requieren aprobación explícita la primera vez | Acepta el aviso al iniciar o verifica la lista permitida en `settings.json` |
| Al abrir sesión consume 20,000 tokens o levanta contenedores | Hay demasiados MCP pesados montados globalmente desde el arranque | Muévelos a configuración por proyecto o coloca delante un proxy de carga diferida por `stdio` |

Sobre ámbitos de MCP, consulta [Lectura a fondo de la documentación oficial: Conectar Claude Code con herramientas mediante MCP](/es/2026/03/18/ai-tools/official-docs/mcp/); para montar un proxy de carga diferida, revisa [Proxy MCP de carga diferida y grupos de pestañas por sesión en Chrome](/es/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/).

---

## 5. ¿Cómo reparar Hooks que no se disparan, fallan en silencio o entran en bucle infinito?

**Conclusión en una frase**: Al depurar Hooks céntrate en cuatro puntos: mayúsculas y minúsculas en `matcher`, códigos de salida (`0` permite / `2` bloqueo estricto), protección contra reentrada con `stop_hook_active` y tiempo de ejecución inferior a 1 segundo.

El método más fiable para depurar un Hook no consiste en probar suerte repitiendo indicaciones al agente, sino en inyectar un payload JSON de prueba por tubería directamente al script para comprobar su código de salida real y `stderr`:

```bash
# 1. Modo depuración para observar la coincidencia y el resultado de cada Hook
claude --debug

# 2. Construir un JSON en stdin sin conexión para probar el script del Hook
echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"rm -rf /tmp/demo"}}' \
  | python3 .claude/hooks/guard.py
echo "exit_code=$?"
# Resultado esperado: al bloquear, stderr muestra el motivo y devuelve exit_code=2; al permitir, exit_code=0
```

Los errores al escribir Hooks de producción se concentran en cuatro puntos. Primero, `matcher` distingue estrictamente mayúsculas y minúsculas: para interceptar herramientas hay que escribir `Bash`, `Edit` o `Write` (poner `bash` en minúsculas lo omite sin aviso); tras configurar, verifica la lista cargada con `/hooks`. Segundo, la semántica del código de salida: `exit 0` permite continuar y `exit 2` bloquea de forma estricta devolviendo `stderr` al modelo; si el script falla por un error de sintaxis con `exit 1`, suele registrarse como error no bloqueante y la ejecución sigue adelante, dando la impresión de «no haber bloqueado nada».

Las otras dos fuentes habituales de incidentes son los bucles infinitos y la lentitud. Todo `Stop` Hook debe inspeccionar el campo `stop_hook_active` del JSON de entrada: cuando sea `true` significa que ya se reintentó tras una intercepción anterior y debe permitir la salida o limitar los reintentos, o un error de lint persistente dejará la sesión atrapada. Además, los Hooks síncronos deben limitarse a validaciones incrementales de menos de 1 segundo sobre los archivos tocados en `git diff`; nunca lances una compilación completa en cada `PostToolUse`.

Consulta todos los campos del protocolo en [Lectura a fondo de la documentación oficial: Referencia de Hooks](/es/2026/03/27/ai-tools/official-docs/hooks/) y ejemplos en producción en [Protege tu flujo de trabajo en Claude Code con Hooks](/es/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/).

---

## 6. ¿Cómo configurar permisos y sandbox sin saturar con avisos ni bloquear comandos?

**Conclusión en una frase**: No actives `--dangerously-skip-permissions` en la máquina anfitriona por comodidad; autoriza comandos de solo lectura y tests unitarios en `allow` dentro de `settings.json` y bloquea operaciones destructivas en `deny`.

Esta plantilla de mínimo privilegio funciona en `~/.claude/settings.json` o en `.claude/settings.json` del proyecto: elimina el 90 % de los avisos repetitivos y protege frente a borrados destructivos o lecturas de secretos:

```json
{
  "permissions": {
    "allow": [
      "Bash(git status)",
      "Bash(git diff *)",
      "Bash(git log *)",
      "Bash(npm test *)",
      "Bash(npm run build)",
      "Bash(pytest *)"
    ],
    "deny": [
      "Bash(rm -rf /*)",
      "Bash(git push --force *)",
      "Bash(git reset --hard *)",
      "Read(.env*)",
      "Read(**/*secret*)"
    ]
  }
}
```

{% note warning %}
Ten presentes dos matices: primero, dejar un espacio antes del comodín en `permissions.allow/deny` (como `git diff *`) respeta los límites de palabra, pero sigue siendo una coincidencia por prefijo; para impedir evasiones mediante tuberías o `bash -c`, combínalo con un `PreToolUse` Hook o con el sandbox. Segundo, cuando un comando parece «congelado», a menudo no es un bloqueo de permisos sino un paginador interactivo o un servidor en primer plano (como `git log` sin `--no-pager` o `npm run dev`); exigir parámetros no interactivos en tus reglas evita estos bloqueos por tiempo de espera.
{% endnote %}

Revisa la precedencia de reglas en [Lectura a fondo de la documentación oficial: Configuración de Claude Code](/es/2026/03/17/ai-tools/official-docs/settings/) y los criterios de delegación en [Cuándo confiar en Claude Code y cuándo tomar el control](/es/2026/04/07/ai-tools/claude-code-mindset-trust/).

---

## 7. ¿Cómo evitar que los Subagents sobreescriban archivos en paralelo y cuándo combinar con Antigravity?

**Conclusión en una frase**: Varios Subagents de escritura compartiendo el mismo directorio de trabajo acabarán pisándose entre sí; al editar en paralelo delimita archivos sin solapamiento o aísla con git worktree, y cuando necesites control nativo de navegador u orquestación multiagente prolongada combínalo con Google Antigravity (AGY).

| Necesidad del escenario | Solución recomendada | Precaución clave |
| :--- | :--- | :--- |
| Exploración de solo lectura o auditoría de varios módulos | Subagents de solo lectura en Claude Code | Restringe el subagente a herramientas de solo lectura y devuelve conclusiones estructuradas |
| Modificación paralela de varios módulos independientes | Define propiedad exclusiva de archivos o usa un `worktree` independiente | Nunca permitas que dos Subagents de escritura toquen el mismo lockfile o archivo de configuración |
| Automatización de navegador, tablero `/swarm` o tareas programadas | Combina con Google Antigravity (AGY) | Reutiliza el mismo `AGENTS.md`, Skills y Hooks de doble protocolo |

Si utilizas ambas herramientas en el día a día, apóyate en estas tres guías complementarias:
- FAQ equivalente: [FAQ práctica de Google Antigravity (AGY): instalación y acceso, /fork de sesiones, extensión de navegador y guía rápida contra errores comunes](/es/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- Guía de selección: [Google Antigravity (AGY) vs Claude Code: guía práctica de selección y coexistencia en un mismo repositorio](/es/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- Arquitectura compartida: [Una sola norma para dos herramientas: arquitectura SSOT de reutilización para AGENTS.md, Skills y MCP](/es/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)

---

## Resumen: lista de 5 comandos para diagnóstico rápido

La próxima vez que Claude Code falle, ejecuta estos 5 pasos en orden y localizarás la gran mayoría de incidencias en menos de un minuto:

1. `claude doctor` para revisar instalación, autenticación y alertas del entorno;
2. `env | grep -iE 'ANTHROPIC|CLAUDE|PROXY'` para descartar sobrescritura por variables de entorno;
3. `/context` junto con `/compact` o `/clear` para frenar el crecimiento del contexto;
4. `claude mcp list` para comprobar conexiones MCP y contaminación de `stdout`;
5. `claude --debug` para inspeccionar coincidencia de Hooks, códigos de salida y flujo de eventos.

Para recorrer de forma ordenada el resto de casos reales y metodología, vuelve al [Índice de Claude Code en Producción](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/) o al [Índice de la Guía Completa de Claude Code](/es/2026/03/12/ai-tools/claude-code-series-index/).
