---
title: "Antigravity IDE, extensiones para editores principales y automatización de navegador"
date: 2026-11-28 19:40:00
updated: 2026-11-28 19:40:00
tags:
  - Antigravity
  - Gemini
  - MCP e Integración de Herramientas
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 13
description: "Análisis de la interacción trimodal Tab/Inline/Agent en Antigravity IDE, la integración con editores principales como VS Code, JetBrains, Zed y Xcode mediante el protocolo agy acp, y la verificación de ciclo cerrado en navegador con /browser y Chrome DevTools MCP."
cover: /img/antigravity/13-ide-browser-cover.webp
---

Cuando escribes código a diario, depender solo de la línea de comandos y de una aplicación de escritorio independiente se queda corto. Al modificar lógica de negocio, casi todo el tiempo tienes la vista fija en el editor: aceptas autocompletado en línea, revisas diffs en rojo y verde sobre el propio archivo y corriges sobre la marcha los avisos del compilador. Y cuando editas una página frontend o un artículo del blog, necesitas abrir el navegador para comprobar la maquetación, las imágenes y si la consola arroja algún error.

Antigravity divide el trabajo en editor y navegador en tres capacidades que puedes combinar con total libertad:

- **Antigravity IDE**: un IDE independiente centrado en IA (*AI-first*) construido sobre VS Code, que integra predicción pasiva, comandos locales en línea y un agente colaborativo dentro del mismo lienzo de edición;
- **Extensiones para editores principales + protocolo `agy acp`**: si no quieres abandonar el VS Code, JetBrains o Zed que llevas años usando, puedes acoplar exactamente las mismas capacidades del agente a tu editor habitual mediante el protocolo ACP;
- **Verificación automatizada en navegador**: con `/browser` integrado o Chrome DevTools MCP conectas todo el ciclo —«escribir y compilar → abrir un navegador real para inspeccionar DOM, consola y capturas → corregir automáticamente cualquier fallo detectado»— en un bucle cerrado real.

Con base en el manual oficial `ide` y pruebas locales con `agy v1.5.19`, en este artículo analizamos a fondo cómo elegir entre estas tres piezas, cómo conectarlas y cómo evitar los tropiezos más habituales.

<!-- more -->

![Arquitectura trimodal de Antigravity IDE, ecosistema de editores con agy acp y ciclo cerrado en navegador](/img/antigravity/13-ide-extensions-browser-map.webp)

---

## 1. Antigravity IDE: experiencia de edición trimodal que convive con la app de escritorio

Antigravity IDE es un entorno de desarrollo integrado *AI-first* basado en VS Code. No sustituye a la aplicación de escritorio Antigravity 2.0 que vimos en el artículo anterior, sino que convive con ella y la complementa:

- **Comparte la misma personalización de proyecto y global**: descubre y carga automáticamente las Rules, los Skills personalizados y los Plugins de `<project-root>/.agents/`, además de compartir la configuración global de `~/.gemini/config/`. No hace falta duplicar tres copias de tus reglas entre el CLI, la app de escritorio y el IDE;
- **Mantiene aislados sus artefactos de ejecución**: Antigravity IDE guarda su propio estado y artefactos en un directorio dedicado `antigravity-ide/`, evitando conflictos con el directorio `antigravity-cli/` de `agy` CLI y con `antigravity/` de la app de escritorio.

En su diseño de interacción, Antigravity IDE evita meterlo todo en un único cuadro de chat y divide la asistencia de IA en tres modalidades claramente diferenciadas según la granularidad de la tarea.

### 1. Modalidad A (predicción pasiva): Antigravity Tab

Es la capa menos intrusiva y la que usarás con mayor frecuencia al programar. Antigravity Tab analiza el código alrededor del cursor, las pestañas abiertas, la salida más reciente de la terminal y, de forma opcional, el contenido del portapapeles para anticipar tu próxima edición, todo concentrado en la tecla `Tab`:

- **Autocomplete y Supercomplete**: Autocomplete continúa el código directamente desde el cursor; Supercomplete va un paso más allá y muestra un panel flotante con propuestas de diff multilínea que incluyen inserciones, eliminaciones y reemplazos;
- **Tab to Jump**: tras modificar el campo de una estructura o la firma de una función, predice el siguiente punto del archivo que deberás ajustar y te permite saltar allí al instante pulsando `Tab`;
- **Tab to Import**: si utilizas un módulo o símbolo que aún no está importado, aceptar la sugerencia con `Tab` añade automáticamente la sentencia `import` correspondiente en la cabecera del archivo;
- **Control ágil por teclado**: pulsa `Tab` para aceptar la sugerencia completa o `Esc` para descartarla; si la segunda mitad de la predicción no te convence, usa `Cmd+Right` (macOS) o `Ctrl+Right` (Linux) para aceptar palabra por palabra sin tener que borrar toda la línea.

### 2. Modalidad B (instrucción localizada): Inline Command

Pulsa `Cmd+I` (macOS) o `Ctrl+I` (Linux) para abrir el cuadro de comandos en línea, pensado para cambios precisos y acotados:

- **Con un bloque seleccionado**: pídele refactorizar, añadir manejo de excepciones, explicar la lógica o reescribir el enfoque; la IA restringe estrictamente los cambios al bloque seleccionado sin tocar el resto del archivo;
- **Sin selección activa**: genera código nuevo directamente en la posición actual del cursor;
- **Casos ideales**: añadir docstrings a funciones existentes, redactar comentarios claros o mejorar la legibilidad de una sola función en cuestión de segundos y sin salir del archivo para abrir una conversación larga en la barra lateral.

### 3. Modalidad C (agente colaborativo): Sidebar Chat, Agent Mode y Planning Mode

Cuando una tarea abarca varios archivos o requiere ejecutar comandos de verificación, toca pasar a la modalidad colaborativa de la barra lateral:

- **Sidebar Chat**: panel principal para hacer preguntas, consultar contexto y contrastar enfoques con el modelo;
- **Agent Mode**: agente colaborativo multipaso capaz de leer el código, modificar múltiples archivos, ejecutar comandos de compilación y pruebas, buscar en la web e invocar herramientas MCP;
- **Planning Mode**: ante cambios delicados o con incertidumbre, genera primero un plan paso a paso que puedes revisar y ajustar antes de que el agente toque un solo archivo, evitando ediciones masivas que luego haya que revertir.

### 4. Tres puntos de integración nativa en la interfaz del editor

Además de las tres modalidades anteriores, Antigravity IDE incrusta las capacidades del agente directamente en tres elementos nativos del editor:

| Punto de integración UI | Ubicación | Qué trabajo te ahorra |
| :--- | :--- | :--- |
| Inline Code Lenses | Justo encima de definiciones de clases y funciones | Lanza Refactor, Write Tests o Explain Code con un clic, sin seleccionar texto manualmente |
| Visual Diff Overlays | En línea dentro del lienzo de código del editor | Muestra los cambios propuestos resaltados en rojo y verde, permitiendo Accept o Reject bloque a bloque |
| Diagnostic Auto-Fix | Subrayados de error de compilación, avisos de lint y panel Problems | Entrega el error directamente al agente con un clic para generar y aplicar la corrección sin copiar mensajes al chat |

En el día a día, mantener nítida la frontera entre las tres modalidades maximiza la productividad: deja el autocompletado y los saltos rápidos para Tab, los ajustes sobre una función aislada para `Cmd+I` / `Ctrl+I`, y los cambios entre múltiples archivos con validación de pruebas para Agent Mode.

---

## 2. ¿No quieres cambiar de editor? Integración fluida con extensiones y el protocolo `agy acp`

Muchos equipos y desarrolladores veteranos no quieren cambiar su editor principal: quienes programan en Java o Go dependen del refactorizador y depurador de JetBrains, en frontend es difícil renunciar a un ecosistema de extensiones de VS Code afinado durante años, y otros trabajan a diario en Zed, Xcode o Android Studio.

Antigravity no obliga a migrar a su propio IDE. En su capa base expone toda la potencia del agente mediante un servidor **ACP (Agent Client Protocol) sobre stdio** unificado. Basta con instalar la extensión correspondiente o usar el soporte nativo de ACP del editor para que, en segundo plano, se inicie un proceso `agy acp` que habla JSON-RPC por entrada y salida estándar, llevando exactamente los mismos modelos, Rules, Skills, MCP y sandbox a tu editor habitual.

### 1. Parámetros clave de `agy acp --help` verificados en local

Tras comprobar `agy --version` (`1.5.19` en mi entorno Linux) y `agy acp --help`, estos son los parámetros más útiles al acoplar un editor externo:

```bash
agy acp \
  --stdio \
  --sandbox \
  --process-per-session \
  --ide-mcp-port 41234 \
  --add-dir ../shared-proto
```

Veamos qué hace exactamente cada parámetro:

| Parámetro | Descripción | Notas verificadas en local |
| :--- | :--- | :--- |
| `--stdio` | Usa transporte JSON-RPC por stdio (modo predeterminado) | Canal estándar utilizado por la mayoría de editores al montar ACP |
| `--ide-mcp-port` | Conecta al puerto del servidor MCP de herramientas expuesto por el IDE anfitrión | Requiere explícitamente tener `nc` en `$PATH` (verificado en `/usr/bin/nc`) |
| `--sandbox` | Activa las restricciones de sandbox de terminal | Muy recomendable al integrar extensiones para evitar comandos fuera de límites |
| `--process-per-session` | Lanza un proceso worker independiente por cada sesión | Aísla el contexto y el estado de ejecución al trabajar con varias ventanas en paralelo |
| `--login` | Inicia sesión interactivamente con la cuenta de Google en terminal y sale | Útil para completar la autenticación inicial de ACP o renovar un token caducado |
| `--add-dir` | Añade directorios de espacio de trabajo adicionales (se puede repetir) | Muy práctico para depuración entre repositorios (por ejemplo, montar un directorio `proto` compartido desde frontend) |

### 2. Matriz de integración con los principales editores

Aunque el procedimiento de instalación varía ligeramente según el editor, todos ejecutan debajo el mismo motor y sistema de reglas de Antigravity:

| Editor | Versión mínima | Método de integración | Capacidades habituales |
| :--- | :--- | :--- | :--- |
| VS Code | v1.90+ | Extensión oficial desde Marketplace | Chat lateral con `Cmd+L` / `Ctrl+L`, detección de archivos abiertos, diffs en línea y sincronización automática de tema |
| Familia JetBrains | 2026.2.1+ | Configuración en JetBrains AI > Settings > Agents | Compatible con IDEA, PyCharm, WebStorm, GoLand, CLion y Rider |
| Zed | 0.140.0+ | Configuración nativa de integración ACP | Ligero y de baja latencia, conexión directa al proceso stdio `agy acp` |
| Otros IDEs principales | Según soporte del host | Extensión dedicada o configuración ACP genérica | Compatible con Xcode, Android Studio, Visual Studio, Eclipse y cualquier cliente ACP estándar |

{% note info %}
Si ya configuraste `~/.gemini/config/AGENTS.md`, `.agents/rules/` y tus servidores MCP en `agy` CLI o en la aplicación de escritorio, al conectarte desde VS Code, JetBrains o Zed mediante ACP toda esa configuración se reutiliza automáticamente sin tener que mantener copias separadas por editor.
{% endnote %}

---

## 3. Automatización de navegador: verificación de ciclo cerrado con `/browser` y Chrome DevTools MCP

Al desarrollar frontend, aplicaciones full-stack o incluso escribir un blog técnico como este, es muy fácil caer en la trampa del «falso verde»: `npm run build` termina sin errores, las pruebas unitarias pasan y `hexo generate` compila sin quejas, pero en cuanto despliegas y abres el navegador aparecen fallos que solo se ven al renderizar la página real:

- Una imagen tiene carga diferida (*lazy-load*) o una ruta mal escrita y deja un marcador roto en medio del artículo;
- Un nodo de diagrama Mermaid contiene paréntesis o dos puntos sin comillas: la compilación pasa en silencio, pero el navegador renderiza un bloque rojo con `Syntax error in text`;
- Una tabla ancha desborda el contenedor del artículo o la vista móvil e introduce una molesta barra de desplazamiento horizontal;
- El HTML se genera sin problemas, pero la consola acumula un error de ejecución de JavaScript o algún recurso estático devuelve 404.

Por eso, siempre que un cambio afecte la presentación visual, conviene integrar un navegador real en el bucle de desarrollo. En Antigravity existen dos enfoques muy complementarios.

### 1. Enfoque 1: comando integrado `/browser` + Browser Allowlist

Si solo necesitas que el agente abra rápidamente una vista previa local (por ejemplo `http://127.0.0.1:4000`), consulte una documentación de API en línea o eche un vistazo rápido a los errores de consola, el comando integrado `/browser` directamente en la conversación es la vía más ágil.

Para evitar que el agente navegue hacia dominios indebidos mientras investiga o sigue enlaces, la configuración de la aplicación de escritorio Antigravity 2.0 incluye el control **Browser Allowlist** (lista blanca de dominios). Al restringir el acceso a dominios permitidos (como `localhost`, `127.0.0.1` y algunos portales de documentación habituales), mantienes intacta la verificación local mientras bloqueas salidas fuera de alcance.

### 2. Enfoque 2: verificación detallada con Chrome DevTools MCP

Cuando necesitas comprobaciones repetibles con aserciones programáticas y capturas como evidencia visual, conectar **Chrome DevTools MCP** (`chrome-devtools`) resulta mucho más eficaz. Una vez configurado en local, el flujo habitual encadena este conjunto de herramientas:

- **Ciclo de vida de pestañas**: `new_page` para abrir una nueva pestaña, `navigate_page` para reutilizarla y cambiar de URL, y `close_page` para cerrarla al terminar;
- **Inspección de estructura y estado**: `take_snapshot` para capturar el árbol de accesibilidad y localizar elementos, y `evaluate_script` para inyectar JavaScript con aserciones masivas de DOM y estilos;
- **Auditoría en tiempo de ejecución**: `list_console_messages` para revisar errores y advertencias del frontend, y `list_network_requests` para detectar peticiones fallidas 4xx/5xx;
- **Respaldo visual y de rendimiento**: `take_screenshot` para capturar la página completa o el primer pantallazo y revisarlos visualmente, junto con `lighthouse_audit` para una evaluación rápida de rendimiento y accesibilidad.

El flujo completo que une codificación, elección de modalidad, compilación y verificación de ciclo cerrado en navegador se ve así:

{% mermaid %}
flowchart TD
    A["Iniciar tarea de código"] --> B{"Evaluar alcance del cambio"}
    B -- "Autocompletado / salto rápido" --> C["Antigravity Tab"]
    B -- "Una función / comentarios locales" --> D["Inline Command (Cmd+I / Ctrl+I)"]
    B -- "Refactorización multiarchivo / nueva funcionalidad" --> E["Agent Mode / extensión agy acp"]
    C --> F["Compilar en local e iniciar vista previa"]
    D --> F
    E --> F
    F --> G["Abrir vista previa con /browser o Chrome DevTools MCP"]
    G --> H["Desplazar imagen por imagen para carga diferida + aserciones con evaluate_script<br/>Verificar imágenes / Mermaid SVG / desbordamiento de tablas"]
    H --> I["list_console_messages + list_network_requests<br/>+ revisión visual con take_screenshot"]
    I --> J{"¿Todas las comprobaciones pasan?"}
    J -- "Anomalías detectadas" --> K["Localizar en el código fuente y corregir automáticamente"]
    K --> F
    J -- "Todo aprobado" --> L["Cerrar pestañas temporales con close_page + detener servicio local"]
{% endmermaid %}

---

## 4. Tres consejos prácticos de verificación en navegador obtenidos en pruebas reales

Las tres prácticas siguientes no salen de leer documentación por encima: surgieron tras resolver problemas reales al usar Chrome DevTools MCP a diario en este blog y en proyectos frontend.

![Parámetros verificados de agy acp y flujo de verificación automática en navegador con Chrome DevTools MCP](/img/antigravity/13-ide-browser-workflow-demo.webp)

### 1. Agrupa automáticamente las pestañas por sesión con `browser-tab-group` para no desordenar tu Chrome diario

Si conectas Chrome DevTools MCP a la misma instancia de Chrome que usas a diario, pronto aparece una molestia evidente: el agente abre cinco o seis pestañas locales en cada ronda de verificación y las mezcla con tus pestañas de correo o documentación, hasta que ya no sabes cuáles abrió el agente y cuáles eran tuyas.

La solución que implementé en local consiste en un Skill ligero (ubicado en `~/.gemini/config/skills/browser-tab-group/`) acompañado de una pequeña extensión local y el script `session-tab-url.py`:

```bash
# 1. Resolver primero el título de la sesión actual de Antigravity y generar la URL de redirección de la extensión local con parámetros de grupo
python3 ~/.gemini/config/skills/browser-tab-group/scripts/session-tab-url.py \
  --url "http://127.0.0.1:4000/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/"
```

El comando devuelve una URL con la forma `chrome-extension://<ext_id>/group.html?group=<titulo-sesion>&url=<url-destino>`. Al pasar esa URL a `new_page`, la extensión local comprueba si ya existe un Tab Group con el título de la sesión actual en la ventana de Chrome: si no existe, lo crea automáticamente; si ya existe, añade la pestaña a ese grupo y redirige a la dirección destino.

Para revisar el resto de páginas del mismo lote basta con reutilizar esa pestaña con `navigate_page` sin seguir abriendo pestañas nuevas, y al finalizar llamar a `close_page` para dejar tu barra de pestañas impecable.

{% note info %}
**Código fuente avanzado y aislamiento multisesión**: el código completo de la extensión MV3 de Chrome para `browser-tab-group`, el script `session-tab-url.py` y el proxy de carga diferida (lazy-loading) sobre stdio que arranca Chrome en modo depuración bajo demanda se detallan en [Ingeniería práctica #2: Proxy MCP de carga diferida y grupos de pestañas por sesión en Chrome](/es/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/); si además operas el navegador desde múltiples sesiones en paralelo, consulta [#5 Control paralelo de Chrome desde múltiples sesiones sin colisiones](/es/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/).
{% endnote %}

### 2. Verificación de imágenes con carga diferida: no saltes directo al final, usa `scrollIntoView` imagen por imagen

Los frameworks frontend modernos y temas de Hexo como Butterfly activan por defecto la carga diferida (*lazy-load*) en las imágenes de los artículos, de modo que cada imagen muestra solo un píxel marcador `1x1` hasta que entra en el viewport.

Al principio escribí un script simplificado que ejecutaba `window.scrollTo(0, document.body.scrollHeight)` de golpe hasta el final de la página. El resultado fue una cascada de falsas alarmas indicando `naturalWidth === 1` en las imágenes intermedias: las imágenes estaban intactas, pero el salto instantáneo era tan brusco que el navegador nunca llegaba a disparar el `IntersectionObserver` ni el evento `scroll` para las que quedaban en medio.

Al cambiar el script dentro de `evaluate_script` para desplazar cada imagen al centro del viewport, emitir un evento `scroll` explícito y dar un breve margen de carga, los falsos positivos bajaron a cero:

```javascript
async () => {
  const imgs = Array.from(document.querySelectorAll('article img'));
  for (const img of imgs) {
    img.scrollIntoView({ block: 'center', behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 250));
  }
  const broken = imgs
    .filter((img) => !img.complete || img.naturalWidth <= 1)
    .map((img) => ({ src: img.currentSrc || img.src, w: img.naturalWidth }));
  const overflowTables = Array.from(document.querySelectorAll('table'))
    .filter((t) => t.scrollWidth > t.parentElement.clientWidth + 2)
    .length;
  return { totalImgs: imgs.length, broken, overflowTables };
}
```

Con menos de 20 líneas verificas en una sola pasada tanto la carga diferida de todas las imágenes como cualquier tabla con desbordamiento horizontal.

### 3. No expongas tu navegador con sesiones de producción a un agente totalmente autónomo

Tu navegador habitual suele mantener cookies activas de SSO corporativo, consolas en la nube, GitHub, correo y paneles de facturación. Conceder a una tarea automática con altos privilegios acceso directo a ese contexto con sesiones abiertas implica que un solo clic equivocado del agente puede tener consecuencias serias.

Hay dos hábitos de aislamiento muy sencillos para protegerte:

- **Respaldo mediante lista blanca**: configura **Browser Allowlist** en la aplicación de escritorio para autorizar únicamente los dominios locales y de pruebas estrictamente necesarios durante la depuración;
- **Pruebas en contexto limpio**: al invocar `new_page` desde Chrome DevTools MCP para páginas sensibles o que requieran un entorno limpio, pasa explícitamente el parámetro `isolatedContext` (por ejemplo `isolatedContext: "audit"`). Esto crea un contexto de navegador completamente aislado que no comparte cookies ni almacenamiento local con tu perfil principal. Ten en cuenta un detalle: la URL de redirección `chrome-extension://` para agrupar pestañas no puede combinarse con `isolatedContext`; al usar un contexto aislado, pasa directamente la URL de destino a `new_page`.

---

## 5. Los 5 problemas más frecuentes con el IDE, las extensiones y la automatización de navegador

Una vez que todas las piezas están conectadas, estos 5 detalles suelen ser los que más tropiezos provocan en el uso real:

1. **Intentar refactorizaciones multiarchivo con `Cmd+I` Inline Command**
   Inline Command está diseñado para permanecer estrictamente dentro del bloque seleccionado sin tocar nada fuera de él. Si seleccionas una función y cambias sus parámetros, no actualizará las llamadas repartidas en otros 6 archivos y el proyecto dejará de compilar. Mantén clara la regla: ediciones locales en Inline, y cualquier cambio que afecte cadenas de llamadas o varios archivos directamente en Agent Mode.
2. **Montar `agy acp` en un editor olvidando `--ide-mcp-port` o sin tener `nc` instalado**
   Es muy común en imágenes minimalistas de Linux o contenedores configurar `agy acp`, ver que el chat responde, pero comprobar que el agente no detecta qué archivo tienes abierto ni los errores del panel Problems. Casi siempre falta pasar `--ide-mcp-port` o no está instalado `netcat` (`nc` ausente de `$PATH`), lo que impide establecer el puente MCP de herramientas del IDE.
3. **Olvidar activar `--sandbox` al configurar `agy acp` en editores de terceros**
   En el CLI o la app de escritorio suele ser habitual tener activado el sandbox de terminal, pero al escribir a mano el comando ACP en un editor externo es fácil limitarse a `agy acp --stdio`. Si además relajas la aprobación automática en el cliente, dejas la terminal sin protección. Incluye siempre `--sandbox` y `--process-per-session` en los argumentos predeterminados de arranque.
4. **Verificar en navegador comprobando solo que existe el DOM, sin revisar consola ni capturas reales**
   Un script que únicamente confirma que «el nodo del artículo se renderizó» pasa por alto fallos sutiles: signos de puntuación pegados a negritas en CommonMark que dejan visibles `**` en pantalla, tablas CSS que rompen el diseño o scripts que lanzan excepciones silenciosas en consola. Combina siempre `list_console_messages`, `list_network_requests` y `take_screenshot` para tener doble garantía: aserciones automáticas e inspección visual.
5. **Olvidar cerrar las pestañas temporales y el puerto de vista previa al terminar**
   Cuando el agente acaba de verificar y haces commit enseguida, es frecuente dejar una docena de pestañas huérfanas apuntando a `127.0.0.1:4000` junto con un proceso `python3 -m http.server` o `hexo server` ocupando el puerto en segundo plano, lo que provoca un `Address already in use` en la siguiente ronda. Incorpora `close_page` y la detención del servidor temporal como paso obligatorio de cierre en cada verificación.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Anterior: [Aplicación de escritorio Antigravity 2.0 y Remote Control](/es/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
- Siguiente: [Motor de permisos, sandbox de terminal a nivel de SO y gobernanza empresarial](/es/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
