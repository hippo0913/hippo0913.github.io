---
title: "Lectura a fondo de la documentación oficial: Claude Code en la web"
date: 2026-03-11 23:00:00
updated: 2026-03-31 23:00:00
tags:
  - Claude Code
  - MCP e Integración de Herramientas
categories: [Herramientas de IA]
series: claude-code
series_index: 18
description: "Claude Code en la web te permite impulsar programación con IA directamente desde el navegador: ejecuta tareas de forma asíncrona en máquinas virtuales en la nube, resuelve múltiples errores en paralelo, revisa cambios con la vista diff y cambia entre sesiones de terminal y web."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/es/claude-code-on-the-web
---

> hippo: ¿No quieres abrir la terminal? ¿Quieres que Claude ejecute código en la nube? ¿Necesitas trabajar en varias tareas en paralelo? Claude Code en la web es la respuesta: aún está en fase de vista previa de investigación, pero ya resulta muy práctico.

---

## 1. Qué es esta funcionalidad

Claude Code en la web (`claude.ai/code`) te permite iniciar tareas de programación desde el navegador o el teléfono móvil; las tareas se ejecutan de forma asíncrona en máquinas virtuales (VM) en la nube administradas por Anthropic. No necesitas abrir la terminal ni instalar nada en local; incluso si apagas el equipo, la tarea sigue ejecutándose.

Actualmente se encuentra en fase de **vista previa de investigación** y está disponible para usuarios de los planes Pro, Max, Team y Enterprise. Las aplicaciones móviles de Claude para iOS y Android también permiten iniciar tareas y supervisar su progreso.

**Cinco escenarios ideales:**

| Escenario | Descripción |
|------|------|
| **Responder preguntas** | Consultar sobre la arquitectura del código y cómo están implementadas las funcionalidades |
| **Corrección de errores** | Tareas bien definidas que no requieren ajustes constantes |
| **Trabajo en paralelo** | Resolver varios errores al mismo tiempo, con cada tarea ejecutándose de forma independiente |
| **Repositorios remotos** | Trabajar sobre código que no tienes clonado en local |
| **Cambios en el backend** | Claude escribe primero las pruebas y luego el código necesario para que pasen |

<!-- more -->

---

## 2. Lectura a fondo del tutorial oficial

### 2.1 Inicio rápido y funcionamiento

**5 pasos para empezar**: visita `claude.ai/code` → conecta tu cuenta de GitHub → instala la Claude GitHub App en el repositorio → elige el entorno predeterminado → envía tu tarea de programación. Al finalizar, revisa los cambios en la vista diff, itera mediante comentarios y, cuando estés conforme, crea el PR.

Una vez iniciada la tarea, sigue un pipeline de 6 pasos: **clonación del repositorio** (en una VM administrada por Anthropic) → **configuración del entorno** (ejecución del script de configuración) → **configuración de red** (restricción de acceso según tus ajustes) → **ejecución de la tarea** (Claude analiza el código, realiza cambios y ejecuta pruebas) → **notificación de finalización** → **envío de resultados** (los cambios se suben a una rama).

La **vista diff** es uno de los puntos fuertes de la versión web: cuando Claude modifica archivos, aparece un indicador como `+12 -1`; al hacer clic puedes revisar archivo por archivo, dejar comentarios de retroalimentación e iterar en varias rondas, sin necesidad de crear un PR en borrador ni cambiar a GitHub.

### 2.2 Cambio entre sesiones de terminal y web

Esta es la funcionalidad central de la versión web. El cambio de sesión es **unidireccional**: puedes usar `--remote` desde la terminal para crear una nueva sesión web y `/teleport` para traer una sesión web de vuelta a la terminal, pero no puedes enviar una sesión de terminal existente a la web.

**De la terminal a la web (`--remote`):**

```bash
# Iniciar una nueva sesión en la nube
claude --remote "Fix the authentication bug in src/auth/login.ts"
```

La tarea se ejecuta de forma asíncrona en la nube mientras sigues trabajando en otras cosas. Usa `/tasks` para supervisar el progreso.

**Ejecutar múltiples tareas en paralelo**: cada comando crea una sesión web independiente que corre de forma simultánea:

```bash
claude --remote "Fix the flaky test in auth.spec.ts"
claude --remote "Update the API documentation"
claude --remote "Refactor the logger to use structured output"
```

**Técnica avanzada: planificar en local primero y ejecutar en remoto después.**

```bash
# Paso 1: entrar en modo de planificación localmente
claude --permission-mode plan
# Paso 2: cuando estés conforme, enviarlo a ejecutar en la nube
claude --remote "Execute the migration plan in docs/migration-plan.md"
```

**De la web a la terminal (`/teleport`):** las sesiones web siguen ejecutándose aunque apagues el equipo; cuando quieras tomar el control, puedes traerlas a tu terminal. Hay cuatro maneras de hacerlo:

```bash
# Opción 1: dentro de Claude Code (selección interactiva)
/teleport    # o abreviado /tp

# Opción 2: selección interactiva desde la línea de comandos
claude --teleport

# Opción 3: reanudar directamente una sesión específica desde la CLI
claude --teleport <session-id>

# Opción 4: pulsar t en la lista de /tasks para teletransportar
```

**Cuatro requisitos previos para teletransportar una sesión:**

| Requisito | Descripción |
|------|------|
| **Estado de git limpio** | El directorio de trabajo no debe tener cambios sin confirmar |
| **Repositorio correcto** | Debe ejecutarse desde el mismo repositorio (no desde un fork) |
| **Rama disponible** | La rama de la sesión web debe haberse subido al remoto |
| **Misma cuenta** | Debes estar autenticado en la misma cuenta de `claude.ai` |

### 2.3 Entorno en la nube y configuración de red

**Herramientas preinstaladas en la imagen predeterminada:**

| Categoría | Contenido |
|------|------|
| **Lenguajes** | Python 3.x, Node.js LTS, Ruby 3.1-3.3, Go, Rust, Java, PHP 8.4, C++ |
| **Gestores de paquetes** | pip/poetry, npm/yarn/pnpm/bun, gem/bundler, cargo, Maven/Gradle |
| **Bases de datos** | PostgreSQL 16, Redis 7.0 |
| **Herramientas** | GCC, Clang, linters y frameworks de pruebas habituales |

En el entorno en la nube puedes ejecutar el comando `check-tools` para ver la lista completa de herramientas preinstaladas y versiones de lenguajes.

**Tres niveles de acceso a la red:**

| Nivel | Descripción |
|------|------|
| **Limitado (predeterminado)** | Solo permite dominios en lista blanca: cubre gestores de paquetes principales como npm/PyPI/RubyGems/crates.io, plataformas cloud como AWS/GCP/Azure y registros de contenedores como Docker/GHCR, con más de 200 dominios en total |
| **Sin internet** | Deshabilita completamente el acceso a la red (aunque sigue pudiendo conectarse a la API de Anthropic) |
| **Completo** | Permite acceso total a internet |

**Scripts de configuración vs. SessionStart Hooks:**

Son las dos vías para preparar el entorno en la nube, y sus diferencias son importantes:

| | Script de configuración | SessionStart Hooks |
|---|---------|-------------------|
| **Asociado a** | Configuración del entorno en la nube | Archivo `.claude/settings.json` del repositorio |
| **Ubicación de configuración** | Interfaz del entorno en la nube | Dentro del repositorio de código |
| **Momento de ejecución** | **Antes** de que inicie Claude Code, solo en sesiones nuevas | **Después** de que inicie Claude Code, en cada sesión (incluidas las reanudadas) |
| **Alcance** | Solo en el entorno en la nube | Se dispara tanto en local como en la nube |

**Ejemplo de script de configuración** (se ejecuta antes de que inicie Claude Code):

```bash
#!/bin/bash
# Instalar gh CLI — añade || true en comandos no críticos
apt update && apt install -y gh
```

**Configuración de SessionStart Hook** (en `.claude/settings.json`):

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/scripts/install_pkgs.sh"
          }
        ]
      }
    ]
  }
}
```

El script de instalación correspondiente utiliza `CLAUDE_CODE_REMOTE` para distinguir entre entorno local y remoto, y comprueba si las dependencias ya existen:

```bash
#!/bin/bash
# scripts/install_pkgs.sh
if [ "$CLAUDE_CODE_REMOTE" != "true" ]; then exit 0; fi
if [ ! -d "node_modules" ]; then npm install; fi
if [ ! -d ".venv" ]; then pip install -r requirements.txt; fi
exit 0
```

**Variables de entorno persistentes (`CLAUDE_ENV_FILE`):** al escribir líneas con formato `KEY=value` en `$CLAUDE_ENV_FILE` desde un hook `SessionStart`, todos los comandos Bash posteriores cargarán automáticamente esas variables.

**Cuatro limitaciones en la gestión de dependencias:** (1) los Hooks se ejecutan tanto en local como en remoto, por lo que debes filtrar con `CLAUDE_CODE_REMOTE`; (2) en el modo «Sin internet», los comandos de instalación fallarán; (3) el tráfico saliente remoto pasa por un proxy de seguridad, y Bun es un caso conocido de incompatibilidad; (4) el hook corre en cada sesión (incluidas las reanudadas), así que el script debe verificar si las dependencias ya están instaladas.

---

## 3. Experiencia práctica de hippo

> hippo: Estas son las lecciones de problemas reales que encontré al usarlo en la práctica:

### 3.1 Límites de velocidad en tareas paralelas

`--remote` permite ejecutar múltiples tareas en paralelo, pero todas comparten tu límite de velocidad (rate limit). No es un «paralelismo ilimitado» real: probé a lanzar 5 tareas al mismo tiempo y las últimas quedaron visiblemente en cola. **Recomendación**: el punto óptimo son 2 o 3 tareas en paralelo.

### 3.2 Problemas reales con los scripts de configuración

Dos lecciones clave:

**Primera**: en un script de configuración, **cualquier comando que falle bloqueará el inicio de toda la sesión**. Los comandos no críticos deben llevar `|| true`:

```bash
#!/bin/bash
apt update
apt install -y gh || true        # Continuar incluso si falla la instalación
npm install                       # Comando crítico, sin || true
```

**Segunda**: la variable `CLAUDE_CODE_REMOTE` es fundamental. Al principio no añadí esta comprobación y cada vez que abría Claude Code en local también se disparaba la instalación de dependencias. Asegúrate siempre de verificar al principio del script: `if [ "$CLAUDE_CODE_REMOTE" != "true" ]; then exit 0; fi`.

---

## 4. Preguntas frecuentes

**P: ¿Ejecutar varias tareas en paralelo cuesta más?**
R: El consumo se reparte proporcionalmente dentro de tu límite de velocidad compartido; no es un cobro lineal adicional. Si ejecutas 3 tareas en paralelo, cada una recibe un tercio de la cuota de velocidad.

**P: ¿Cuál es la diferencia entre `--remote` y `/teleport`?**
R: Tienen direcciones opuestas. `--remote` crea una nueva sesión web (terminal → web), mientras que `/teleport` recupera una sesión existente (web → terminal). Solo se puede traer a local, no empujar una sesión local a la web.

**P: ¿La versión web solo admite GitHub?**
R: Por ahora sí; plataformas como GitLab aún no están soportadas.

**P: ¿El script de configuración vuelve a ejecutarse al reanudar una sesión?**
R: No, el script de configuración solo se ejecuta al crear una sesión nueva. En cambio, los SessionStart Hooks se ejecutan siempre; esa es precisamente una diferencia clave entre ambos.

---

## 5. Resumen

**Claude Code en la web = ejecución asíncrona en VM en la nube + cambio fluido entre terminal y web + múltiples tareas en paralelo.** Resulta ideal para correcciones de errores bien acotadas, actualizaciones de documentación o escritura de pruebas: escenarios en los que puedes dejar trabajar a Claude de forma autónoma.

Puntos clave de aislamiento de seguridad: cada sesión se ejecuta en una VM independiente, las credenciales sensibles no entran en el sandbox, las operaciones de GitHub se gestionan a través de un proxy dedicado con credenciales de alcance limitado y `git push` está restringido únicamente a la rama de trabajo actual.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: JetBrains IDEs](/es/2026/03/12/ai-tools/official-docs/jetbrains/)
- Siguiente: [Lectura a fondo de la documentación oficial: Remote Control](/es/2026/03/10/ai-tools/official-docs/remote-control/)

---

*Artículo basado en la lectura a fondo de [Claude Code on the web](https://code.claude.com/docs/es/claude-code-on-the-web)*

*Última actualización: 2026-03-31*
