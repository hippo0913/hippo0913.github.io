---
title: "Lectura a fondo de la documentación oficial: Inicio rápido"
date: 2026-03-28 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories: [Herramientas de IA]
series: claude-code
series_index: 3
description: "Lectura a fondo de la guía de inicio rápido de Claude Code: comparativa de tres métodos de instalación, elección entre cinco tipos de cuenta, diferencia entre modo interactivo y comandos puntuales, y el camino más corto desde la instalación hasta completar tu primera tarea."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/es/quickstart
---

> 💬 hippo: Este es el segundo artículo de la serie *Lectura a fondo de la documentación oficial de Claude Code*. El Inicio rápido es la primera página que conviene leer tras instalar la herramienta, con un único objetivo: completar una tarea real en 5 a 10 minutos y empezar a tomarle el ritmo.

---

## 1. Qué es esta guía

El Inicio rápido no es lo mismo que la guía de instalación. La guía de instalación resuelve «si se puede instalar», mientras que el Inicio rápido resuelve «cómo usarlo una vez instalado». Te acompaña paso a paso desde la instalación, el inicio de sesión, las primeras consultas y la edición de código hasta un commit de Git: es la ruta más corta diseñada por el equipo oficial.

¿Por qué conviene prestarle atención a esta página? Porque mucha gente, nada más instalar la herramienta, o bien se lanza de cabeza a lo más complejo («refactorízame todo el proyecto») y acaba con un desastre, o bien ejecuta `claude`, echa un vistazo rápido y lo cierra pensando que «no es para tanto». El recorrido oficial de 8 pasos está pensado precisamente para evitar ambos extremos.

<!-- more -->

---

## 2. Lectura a fondo del tutorial oficial

### 2.1 Instalación e inicio de sesión

**Comparativa de los tres métodos de instalación:**

| Método | Plataformas compatibles | Recomendación | Descripción |
|--------|-------------------------|---------------|-------------|
| Instalación nativa | macOS / Linux / WSL / Windows | Muy recomendada | Opción oficial principal, recibe actualizaciones más rápido y se completa con un solo comando |
| Homebrew | macOS | Opcional | `brew install --cask claude-code`, suele ir unos días por detrás de la versión nativa |
| WinGet | Windows | Opcional | `winget install Anthropic.ClaudeCode`, buena integración con el sistema |

Comandos de instalación nativa:

```bash
# macOS / Linux / WSL
curl -fsSL https://claude.ai/install.sh | bash

# Windows PowerShell
irm https://claude.ai/install.ps1 | iex
```

Una vez instalado, verifica la versión:

```bash
claude --version
# Salida similar a: claude version 1.x.x
```

> Nota para usuarios de Windows: Claude Code depende de Git, por lo que primero debes instalar [Git for Windows](https://git-scm.com/download/win).

**Cinco tipos de cuenta:**

| Tipo de cuenta | Ideal para | Descripción |
|----------------|------------|-------------|
| Pro / Max / Teams / Enterprise | Desarrolladores individuales y equipos | Recomendada, ofrece la experiencia más completa |
| Console | Usuarios de pago por uso | Créditos prepagados de API; crea automáticamente un espacio de trabajo en el primer inicio de sesión |
| Amazon Bedrock | Usuarios empresariales de AWS | Utiliza la infraestructura existente de AWS |
| Google Vertex AI | Usuarios empresariales de GCP | Utiliza la infraestructura existente de GCP |
| Microsoft Foundry | Usuarios empresariales de Azure | Utiliza la infraestructura existente de Azure |

Tras iniciar sesión, las credenciales se guardan en `~/.claude/config.json`, por lo que no hace falta volver a autenticarse cada vez. Para cambiar de cuenta, usa el comando `/login`.

### 2.2 Primera conversación y modificación de código

Entra en el directorio de tu proyecto e inicia Claude Code:

```bash
cd /path/to/your/project
claude
```

Verás la pantalla de bienvenida con la información de la sesión y el historial de conversaciones recientes. A partir de aquí, trabajas dentro de un entorno conversacional interactivo.

**Referencia rápida de comandos principales:**

| Comando | Propósito | Escenario habitual |
|---------|-----------|--------------------|
| `claude` | Inicia el modo interactivo | Desarrollo diario que requiere iterar y conversar |
| `claude "task"` | Tarea puntual; sale automáticamente al terminar | `claude "fix the build error"` |
| `claude -p "query"` | Modo print; imprime el resultado y sale | Ideal para scripts y encadenamiento mediante tuberías (pipes) |
| `claude -c` | Continúa la conversación más reciente en el directorio actual | Retomar el trabajo justo donde lo dejaste |
| `claude -r` | Selecciona y reanuda una conversación del historial | Recuperar una sesión de hace unos días |
| `claude commit` | Crea rápidamente un commit de Git | Analiza el diff automáticamente y genera el mensaje de commit |

El flujo para que Claude modifique código funciona así: describes el requisito en lenguaje natural → analiza la estructura del proyecto → propone los cambios → tras tu confirmación, aplica la edición. Te pide autorización en cada paso y nunca modifica tu código a escondidas.

### 2.3 Operaciones de Git y flujos de trabajo

Una de las funciones de Claude Code que más me sorprendió es el Git conversacional. Ya no hace falta memorizar toda la secuencia de `git add` y `git commit -m`:

```bash
"Crea un commit"                        # Analiza el diff automáticamente y genera el commit message
"Crea la rama feature/xxx"              # Equivalente a git checkout -b
"Muestra los últimos 5 commits"         # Equivalente a git log --oneline -5
"Deshaz el último commit"               # Equivalente a git reset --soft HEAD~1
```

**Referencia rápida de flujos de trabajo habituales:**

| Escenario | Qué le dices | Qué hace |
|-----------|--------------|----------|
| Entender código | «¿Qué hace esta función?» | Explicación del código y análisis de relaciones de llamada |
| Corregir bugs | «Corrige este TypeError» | Localiza el problema y genera el código de corrección |
| Agregar funciones | «Agrega paginación» | Diseña la solución e implementa el código |
| Refactorizar | «Convierte los callbacks a async/await» | Reemplazo en lote manteniendo intacto el comportamiento |
| Escribir pruebas | «Escribe pruebas unitarias para el directorio utils» | Genera archivos de prueba con la cobertura indicada |
| Revisión de código | «Revisa los cambios recientes» | Evalúa estilo, bugs, rendimiento y seguridad |

---

## 3. Experiencia práctica de hippo

> 💬 hippo: A continuación comparto los problemas reales con los que me encontré en el uso diario y las lecciones que saqué de ellos.

### 3.1 Problemas reales de instalación en entornos con red restringida

El problema más frecuente al instalar desde redes con restricciones de acceso (como en China continental) es que `curl` falla al descargar `install.sh` con `Connection refused` o tiempo de espera agotado. La causa raíz es la conectividad inestable hacia el dominio `claude.ai`.

**Soluciones (en orden de recomendación):**

1. **Configurar un proxy en la terminal**: es la opción más estable. Si dispones de un proxy, define las variables de entorno en la terminal:

```bash
export https_proxy=http://127.0.0.1:7890
export http_proxy=http://127.0.0.1:7890
curl -fsSL https://claude.ai/install.sh | bash
```

2. **Descargar el script de instalación manualmente**: abre `https://claude.ai/install.sh` en el navegador, guárdalo en local y ejecútalo:

```bash
bash ~/Downloads/install.sh
```

3. **Problemas de permisos**: si aparece `Permission denied`, en macOS/Linux no antepongas `sudo` a ciegas. Comprueba primero si tienes permisos de escritura en el directorio de instalación, o corrige la propiedad del directorio con `sudo chown -R $(whoami) /usr/local/bin`.

Una vez terminada la instalación, el paso de inicio de sesión también puede quedarse atascado. Verifica que tu proxy pueda acceder a `claude.ai`; el token de autenticación se guarda en `~/.claude/config.json`, cuyos permisos deberían ser `600`.

### 3.2 Conclusiones de mi primer día de uso

Para el primer día, la práctica que más recomiendo no es «escribir un hello world», sino elegir un proyecto pequeño que ya conozcas bien y pedirle a Claude Code que haga una **revisión de código** o que **agregue pruebas**. Estas dos tareas tienen dos grandes ventajas: tienes criterio para evaluar la calidad del resultado y no corres el riesgo de romper el código existente.

`claude -p` resulta especialmente útil en scripts de CI:

```bash
# Comprobar la calidad del código automáticamente en CI
claude -p "Revisa la calidad del código del último commit y muestra solo la lista de problemas"
```

El modo `-p` no entra en la interfaz interactiva y devuelve texto plano, por lo que puedes encadenarlo mediante tuberías con otros comandos.

`claude commit` fue otra grata sorpresa. Lee `git diff`, analiza qué cambió y genera un mensaje de commit siguiendo la convención de Conventional Commits, por ejemplo `feat: agregar página de perfil de usuario` o `fix: corregir error de tiempo de espera en el inicio de sesión`. Queda mucho más consistente que escribirlo manualmente.

### 3.3 Consejos para principiantes

1. **Empieza con tareas pequeñas**: pídele a Claude que ajuste una función, corrija un error de lint o agregue un comentario. No le pidas de entrada que «refactorice todo el módulo de autenticación».
2. **Practica con un proyecto que conozcas**: solo si conoces bien el proyecto podrás juzgar si las sugerencias de Claude son acertadas. Si edita un archivo que no dominas, no sabrás distinguir si el cambio es bueno o malo.
3. **Aprovecha `/help`**: cuando tengas dudas sobre una función, escribe `/help` directamente en el modo interactivo; es más rápido que buscar en la documentación.

---

## 4. Preguntas frecuentes

**P: ¿Qué hago si el script de instalación devuelve `Connection refused`?**
R: Es un problema de red. Configura un proxy en la terminal e inténtalo de nuevo, o descarga el script manualmente desde el navegador y ejecútalo en local.

**P: ¿Por qué dice «no autenticado» después de iniciar sesión?**
R: Comprueba si existe `~/.claude/config.json` y si sus permisos son `600`. Si el archivo existe pero el error persiste, vuelve a iniciar sesión con `/login`.

**P: ¿Por qué Claude responde muy lento?**
R: Puede deberse a latencia de red o a una alta carga en el servidor. Prueba primero la velocidad de respuesta básica con una tarea sencilla (como `claude -p "1+1"`) para descartar problemas de red.

**P: ¿Qué tal es la calidad de las respuestas en chino?**
R: Comprende muy bien el chino, aunque para términos técnicos conviene usar prompts en inglés. Por ejemplo, escribir «refactor the auth module» suele producir un resultado más preciso que pedirlo traducido.

**P: ¿Se puede usar una cuenta empresarial en la nube?**
R: Sí. Es compatible con Amazon Bedrock, Google Vertex AI y Microsoft Foundry; basta con seleccionar la opción correspondiente al iniciar sesión.

---

## 5. Resumen

La esencia del Inicio rápido se reduce a tres pasos: instalar, iniciar sesión y completar una tarea pequeña de principio a fin. No tengas prisa por lanzarte a una funcionalidad enorme desde el minuto uno; empieza con tareas pequeñas para desarrollar intuición sobre la herramienta, porque esa inversión te ahorrará muchísimo tiempo más adelante.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Descripción general de Claude Code](/es/2026/03/29/ai-tools/official-docs/claude-overview/)
- Siguiente: [Lectura a fondo de la documentación oficial: Instalar y configurar Claude Code](/es/2026/03/27/ai-tools/official-docs/claude-setup/)

---

*Artículo basado en la lectura a fondo de [Documentación oficial de Claude Code - Inicio rápido](https://code.claude.com/docs/es/quickstart)*

*Última actualización: 2026-03-31*
