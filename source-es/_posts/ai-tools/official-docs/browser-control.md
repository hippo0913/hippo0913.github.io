---
title: "Lectura a fondo de la documentación oficial: Usar Claude Code en Chrome (beta)"
date: 2026-03-25 10:05:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP e Integración de Herramientas
categories: [Herramientas de IA]
series: claude-code
series_index: 16
description: "Claude Code habilita la automatización del navegador mediante la extensión de Chrome, compartiendo sesiones iniciadas sin necesidad de API y con ejecución visible en tiempo real. Este artículo analiza a fondo la documentación oficial: activación, escenarios clave y resolución de problemas."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/es/chrome
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code.

---

## 1. Qué es esta funcionalidad

Claude Code se integra con Chrome mediante la **extensión de navegador Claude in Chrome**, permitiéndote controlar directamente el navegador —abrir páginas, completar formularios, hacer clic en botones y leer registros (logs) de la consola— todo desde la conversación con Claude Code. El mecanismo central es **Native Messaging Host** (un protocolo estándar que permite la comunicación entre aplicaciones de escritorio y extensiones del navegador): Claude Code instala un archivo de configuración y la extensión de Chrome lo detecta automáticamente.

Ofrece dos ventajas decisivas: primero, **comparte las sesiones ya iniciadas en tu navegador**; si tienes sesión abierta en Google Docs, Gmail o Notion, Claude puede operar directamente sin configurar claves de API. Segundo, **todas las acciones se ejecutan en tiempo real en una ventana visible de Chrome**, para que puedas observar exactamente qué hace en cada momento. Si aparece un CAPTCHA o una pantalla de inicio de sesión, Claude hace una pausa y espera a que lo resuelvas manualmente, sin actuar por su cuenta.

<!-- more -->

---

## 2. Lectura a fondo del tutorial oficial

### 2.1 Requisitos previos e inicio rápido

Primero verifica los requisitos de versión; si no se cumplen, ni siquiera detectará la extensión:

| Requisito | Versión mínima |
|------|---------|
| Extensión de Chrome (Claude in Chrome) | 1.0.36 |
| Claude Code | 2.0.73 |
| Plan de suscripción | Pro / Max / Team / Enterprise (planes directos de Anthropic) |

Tras instalar la extensión desde la [Chrome Web Store](https://chromewebstore.google.com/detail/claude/), existen dos formas de habilitar la conexión:

```bash
# Opción 1: pasar el parámetro al iniciar
claude --chrome

# Opción 2: conectar en cualquier momento durante la sesión
/chrome
# Opciones: Ver estado de conexión | Gestionar permisos de sitios | Reconectar extensión | Activar por defecto
```

Si no quieres añadir `--chrome` cada vez, ejecuta `/chrome` y selecciona la opción de habilitarlo de forma predeterminada. Los permisos de sitio se heredan de la configuración de la extensión de Chrome y controlan en qué sitios web puede navegar, hacer clic y escribir Claude; conviene configurar con antelación tus sitios habituales.

### 2.2 Los tres escenarios más prácticos

La documentación oficial enumera 7 flujos de trabajo; aquí selecciono los 3 más útiles, acompañados de plantillas de prompts listas para usar.

**Escenario 1: Pruebas de aplicaciones web locales**

Nada más terminar de escribir código, puedes pedirle a Claude que valide el comportamiento en lugar de abrir el navegador y hacer clic manualmente una y otra vez:

```text
Abre localhost:3000, envía el formulario sin rellenar ningún campo y comprueba si los mensajes de error aparecen correctamente.
Después introduce un correo con formato inválido y vuelve a enviarlo para verificar que la validación funcione.
```

Claude navegará al servidor local, interactuará con el formulario y te informará del resultado observado. Si aparecen errores en la consola, también puede leer los registros (logs) directamente para ayudarte a localizar la causa.

**Escenario 2: Depuración mediante registros (logs) de consola**

Importante: **indica siempre a Claude qué patrón debe buscar**. No le digas simplemente «revisa la consola», porque puede haber miles de líneas de logs. Solo al especificar criterios de filtrado obtendrás información realmente útil:

```text
Abre la página dashboard y comprueba si en la consola aparecen errores relacionados con "Auth" al cargar.
Fíjate solo en los logs rojos de nivel error e ignora los warning.
```

Claude puede leer los mensajes de consola y filtrarlos según el patrón que definas, lo que resulta mucho más eficiente que revisarlos manualmente.

**Escenario 3: Operar aplicaciones web con sesión iniciada**

Esta es la función que más me sorprendió: redactar contenido directamente en Google Docs o actualizar documentos en Notion sin configurar ninguna API:

```text
A partir de los git commit recientes, redacta un informe semanal del proyecto y añádelo a mi Google Doc:
docs.google.com/document/d/abc123
```

Claude abre el documento, hace clic en el área de edición y escribe el contenido mientras tú supervisas todo el proceso en pantalla. Funciona igual con Gmail, Notion o Google Sheets, siempre que ya hayas iniciado sesión en el navegador.

### 2.3 Diferencias en VS Code

En VS Code es todavía más sencillo: **basta con tener instalada la extensión de Chrome, sin necesidad del parámetro `--chrome`**. La extensión de VS Code detecta automáticamente la extensión de Chrome y establece la conexión. Si quieres ver qué herramientas de navegador están disponibles, ejecuta `/mcp` y selecciona `claude-in-chrome` para consultar la lista completa.

---

## 3. Experiencia práctica de hippo

> 💬 hippo: Estas son mis lecciones aprendidas de problemas reales al usarlo en el día a día:

### 3.1 Diagnóstico de problemas de conexión

El problema más frecuente que encontré es no poder conectar con Chrome; resumí este flujo de diagnóstico:

1. **No detecta la extensión al habilitarla por primera vez**: la primera vez que Claude Code se conecta, instala el archivo de configuración de Native Messaging Host, pero Chrome solo lee esa configuración al arrancar. Por eso, tras instalar la extensión debes **cerrar Chrome por completo y volver a abrirlo** (en macOS usa `Cmd+Q`, no basta con cerrar la ventana).
2. **Desconexión tras sesiones largas**: el Service Worker de la extensión de Chrome (el script en segundo plano) entra automáticamente en suspensión tras un periodo prolongado de inactividad. Antes de volver a usar funciones del navegador, ejecuta `/chrome` para comprobar el estado y, si está desconectado, elige la opción de reconectar.

Comprueba si existe el archivo de configuración de Native Messaging Host:

```bash
# macOS
ls ~/Library/Application\ Support/Google/Chrome/NativeMessagingHosts/com.anthropic.claude_code_browser_extension.json

# Linux
ls ~/.config/google-chrome/NativeMessagingHosts/com.anthropic.claude_code_browser_extension.json
```

Si el archivo no existe, algo falló durante la instalación de Claude Code; vuelve a ejecutar `claude --chrome` una vez para generarlo.

### 3.2 Bloqueo por cuadros de diálogo de JavaScript

Si al interactuar con una página Claude dispara un cuadro de diálogo `alert()`, `confirm()` o `prompt()`, todo el flujo quedará bloqueado: estos tres métodos son **síncronos y bloqueantes**, detienen el bucle de eventos del navegador e impiden que lleguen las instrucciones enviadas por Claude.

Solución: cierra manualmente el diálogo y luego dile a Claude «continúa». Si tu página tiene muchos diálogos emergentes, conviene comentarlos temporalmente en el código durante las pruebas y restaurarlos después.

### 3.3 Mis recomendaciones

1. **Configura los permisos de sitio con antelación**: añade tus sitios frecuentes a la lista de permitidos en la configuración de la extensión de Chrome para evitar confirmaciones de autorización en cada acción.
2. **Define filtros claros para los logs de consola**: en lugar de pedir «revisa la consola», especifica algo como «muestra solo los registros de nivel error que contengan la palabra clave Auth».
3. **Divide los formularios complejos en pasos**: en formularios con muchos campos, pide a Claude que los complete por etapas (primero los datos básicos, luego la dirección y por último las notas); hacerlo todo de una sola vez suele provocar errores.

---

## 4. Guía rápida de resolución de problemas

| Mensaje de error | Causa | Solución |
|------|------|---------|
| «Extensión del navegador no conectada» | Native Messaging Host no puede comunicarse con la extensión | Reinicia Chrome y Claude Code, y ejecuta `/chrome` para reconectar |
| «Extensión no detectada» | La extensión no está instalada/habilitada o no se reinició Chrome tras la primera activación | Verifica en `chrome://extensions` que esté habilitada; reinicia Chrome tras la primera instalación |
| «No hay pestañas disponibles» | Claude intentó operar antes de que la pestaña estuviera lista | Pide a Claude que cree una pestaña nueva y vuelve a intentarlo |
| «El extremo receptor no existe» | El Service Worker de la extensión entró en estado inactivo | Ejecuta `/chrome` y selecciona reconectar extensión |
| Conflicto de named pipe (EADDRINUSE) | Otro proceso ocupa la canalización en Windows (solo Windows) | Reinicia Claude Code y cierra otras sesiones de Claude Code que estén usando Chrome |
| Fallo de Native Messaging Host | La configuración del host está dañada (solo Windows) | Reinstala Claude Code para regenerar la configuración del host |

---

## 5. Preguntas frecuentes

**P: ¿Puede operar en sitios web donde ya tengo la sesión iniciada?**

R: Sí. Claude comparte el estado de sesión existente en tu navegador; Google Docs, Gmail, Notion o la intranet corporativa son accesibles siempre que hayas iniciado sesión en Chrome.

**P: ¿Qué ocurre si aparece un CAPTCHA?**

R: Claude pausará la operación y esperará a que completes manualmente el CAPTCHA o la pantalla de inicio de sesión; cuando termines, solo tienes que indicarle que continúe.

**P: ¿Las acciones son visibles en tiempo real?**

R: Sí, todas las operaciones se ejecutan en tiempo real en tu ventana visible de Chrome, de modo que puedes ver cada paso.

**P: ¿Cómo puedo ver qué herramientas de navegador están disponibles?**

R: Ejecuta `/mcp` y selecciona `claude-in-chrome` para ver la lista completa de herramientas: navegación, clics, escritura, capturas de pantalla, grabación y más.

---

## 6. Resumen

La integración con Chrome eleva a Claude Code de «asistente de programación en la terminal» a «asistente full-stack que puede ver la pantalla», cerrando por fin el ciclo de desarrollo web «codificar → probar → corregir» dentro de una misma conversación. Las claves son cumplir los requisitos de versión, reiniciar Chrome tras la primera activación y recordar reconectar después de periodos largos de inactividad.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Usar Claude Code en VS Code](/es/2026/03/14/ai-tools/official-docs/vs-code/)
- Siguiente: [Lectura a fondo de la documentación oficial: JetBrains IDEs](/es/2026/03/12/ai-tools/official-docs/jetbrains/)

---

*Artículo basado en la lectura a fondo de [Usar Claude Code en Chrome (beta)](https://code.claude.com/docs/es/chrome)*

*Última actualización: 2026-03-31*
