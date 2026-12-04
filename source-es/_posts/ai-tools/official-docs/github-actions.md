---
title: "Lectura a fondo de la documentación oficial: Claude Code GitHub Actions"
date: 2026-03-09 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP e Integración de Herramientas
categories: [Herramientas de IA]
series: claude-code
series_index: 20
description: "Claude Code GitHub Actions te permite usar @claude en PR e Issues para que la IA escriba código, corrija errores y cree PR automáticamente. Este artículo analiza a fondo la documentación oficial: configuración en v1, migración de parámetros, despliegue empresarial y problemas reales."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/es/github-actions
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code.

---

## 1. Qué es esta funcionalidad

Claude Code GitHub Actions es una Action oficial que te permite mencionar a `@claude` en los comentarios de un PR o un Issue para invocar a la IA y delegarle trabajo. Entre sus capacidades se incluyen crear PR automáticamente, convertir Issues en código, corregir errores y revisar la calidad del código.

A diferencia de la revisión de código integrada de GitHub, esta Action requiere activación manual mediante `@claude` y no deja comentarios automáticamente en cada uno de tus PR. Claude lee el archivo `CLAUDE.md` en la raíz del repositorio para comprender las normas de tu proyecto, por lo que el estilo del código generado sigue tus reglas y no decisiones arbitrarias.

El código se ejecuta en los servidores de GitHub sin pasar por terceros; además, las empresas pueden conectarlo con AWS Bedrock o Google Vertex AI para controlar la residencia de los datos y la facturación.

<!-- more -->

---

## 2. Lectura a fondo del tutorial oficial

### 2.1 Instalación y configuración

La forma más sencilla es ejecutar el comando de barra diagonal (Skills, es decir, comandos rápidos integrados) en la terminal de Claude Code:

```bash
/install-github-app
```

Te guiará paso a paso en la instalación de la App y la configuración de la API Key. Si la instalación automática falla, sigue estos tres pasos manuales:

1. Visita https://github.com/apps/claude e instala la GitHub App.
2. En el repositorio, ve a Settings → Secrets and variables → Actions y añade `ANTHROPIC_API_KEY`.
3. Crea el archivo de workflow:

```yaml
name: Claude Code

on:
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]

permissions:
  contents: write
  pull-requests: write
  issues: write

jobs:
  claude:
    if: contains(github.event.comment.body, '@claude')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
```

Ten en cuenta que `permissions` debe declarar explícitamente permisos de escritura. La GitHub App también necesita permisos de lectura y escritura para Contents, Issues y Pull requests; de lo contrario, Claude no podrá enviar commits ni crear PR.

### 2.2 Detalle de parámetros de la Action y migración a v1

La versión v1 (GA) simplificó enormemente la configuración: `prompt` unifica los antiguos `direct_prompt` y `override_prompt`, `claude_args` agrupa parámetros como `max_turns`, `model` y `custom_instructions`, y el parámetro `mode` se eliminó directamente para pasar a detección automática.

**Mapa de migración de Beta → v1:**

| Parámetro anterior | Parámetro en v1 | Descripción |
|---|---|---|
| `mode` | Eliminado | Detección automática, no requiere configuración |
| `direct_prompt` | `prompt` | Cambio de nombre del parámetro |
| `override_prompt` | `prompt` + variables de GitHub | Fusionado en `prompt` |
| `custom_instructions` | `claude_args: --append-system-prompt` | Movido a `claude_args` |
| `max_turns` | `claude_args: --max-turns` | Movido a `claude_args` |
| `model` | `claude_args: --model` | Movido a `claude_args` |
| `allowed_tools` | `claude_args: --allowedTools` | Movido a `claude_args` |
| `disallowed_tools` | `claude_args: --disallowedTools` | Movido a `claude_args` |
| `claude_env` | `settings` | Configuración en formato JSON |

**Tabla completa de parámetros de la Action:**

| Parámetro | Descripción | Obligatorio |
|---|---|---|
| `anthropic_api_key` | Clave de la API de Anthropic | Sí (excepto con Bedrock/Vertex) |
| `prompt` | Instrucción para Claude, en texto plano o comando de barra diagonal | No (se puede omitir en escenarios de comentarios) |
| `claude_args` | Cadena de argumentos pasados a la CLI de Claude Code | No |
| `github_token` | Token de la API de GitHub; por defecto `GITHUB_TOKEN` | No |
| `trigger_phrase` | Frase de activación; por defecto `@claude` | No |
| `use_bedrock` | Usar AWS Bedrock | No |
| `use_vertex` | Usar Google Vertex AI | No |
| `settings` | Configuración en formato JSON (sustituye al antiguo `claude_env`) | No |

Algunos de los parámetros CLI más utilizados dentro de `claude_args`:

```yaml
claude_args: |
  --max-turns 10
  --model claude-sonnet-4-6
  --append-system-prompt "Follow our coding standards"
  --allowedTools Read,Write,Edit,Bash,Glob,Grep
  --debug
```

El parámetro `prompt` también admite comandos de barra diagonal (Skills); por ejemplo, `prompt: "/review"` activa la habilidad integrada de revisión de código de Claude Code. Además de indicar instrucciones en `prompt`, puedes definir normas a nivel de proyecto en el archivo `CLAUDE.md` del repositorio, que es la forma principal de personalizar el comportamiento de Claude. Usa `prompt` para instrucciones puntuales a nivel de workflow y `CLAUDE.md` para normas permanentes del proyecto: ambos se combinan y aplican en conjunto.

### 2.3 Casos de uso habituales

**Workflow de revisión de código** — revisión automática al abrir o actualizar un PR:

```yaml
name: Code Review
on:
  pull_request:
    types: [opened, synchronize]

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Review this pull request for code quality and security"
          claude_args: "--max-turns 5"
```

**Tareas programadas** — informes diarios o semanales activados mediante cron:

```yaml
name: Daily Report
on:
  schedule:
    - cron: "0 9 * * *"

jobs:
  report:
    runs-on: ubuntu-latest
    steps:
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Generate a summary of yesterday's commits and open issues"
          claude_args: "--model opus"
```

**Comandos habituales en comentarios:**

- `@claude implement this feature` — pedir a Claude que implemente una funcionalidad
- `@claude fix the failing test` — corregir un error o una prueba fallida
- `@claude how should I handle error cases?` — hacer preguntas y pedir orientación

En esencia, la combinación de `prompt` + `claude_args` puede cubrir cualquier workflow que necesites. El repositorio oficial ofrece más plantillas en el [directorio examples](https://github.com/anthropics/claude-code-action/tree/main/examples).

### 2.4 Despliegue empresarial: Bedrock y Vertex AI

Las empresas pueden utilizar AWS Bedrock o Google Vertex AI en lugar de la API directa de Anthropic, autenticándose mediante OIDC (OpenID Connect, un protocolo de autenticación federada de identidades), sin necesidad de API Key. Las diferencias clave de configuración entre ambos son:

**AWS Bedrock** — requiere configurar primero las credenciales de AWS:

```yaml
- name: Configure AWS credentials
  uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: arn:aws:iam::ACCOUNT_ID:role/ClaudeCodeRole
    aws-region: us-east-1

- name: Run Claude Code
  uses: anthropics/claude-code-action@v1
  with:
    use_bedrock: true
```

**Google Vertex AI** — requiere autenticarse primero en GCP:

```yaml
- name: Authenticate to Google Cloud
  uses: google-github-actions/auth@v2
  with:
    workload_identity_provider: 'projects/NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER'
    service_account: 'claude-code@PROJECT_ID.iam.gserviceaccount.com'

- name: Run Claude Code
  uses: anthropics/claude-code-action@v1
  with:
    use_vertex: true
```

Lo que ambos tienen en común: los dos requieren añadir `id-token: write` en `permissions` para habilitar OIDC, y ninguno necesita `anthropic_api_key`.

---

## 3. Experiencia práctica

> 💬 hippo: A continuación comparto los problemas reales que encontré al usarlo en la práctica.

**La CI no se dispara con los commits de Claude**: este es el problema más frecuente. Los eventos generados por el `GITHUB_TOKEN` predeterminado no vuelven a disparar otros workflows, por lo que el `push` de Claude no ejecutará tu pipeline de CI. La solución consiste en usar un token generado por una GitHub App en lugar del `GITHUB_TOKEN` predeterminado.

**`CLAUDE.md` es fundamental**: recomiendo encarecidamente colocar un archivo `CLAUDE.md` en la raíz del repositorio para definir el estilo de código, los criterios de revisión y las reglas del proyecto. Claude seguirá estrictamente esas normas; sin este archivo, solo podrá adivinar. `prompt` sirve para instrucciones puntuales y `CLAUDE.md` para normas permanentes; ambos se aplican de forma acumulativa.

**Tres medidas clave para controlar costos**:

```yaml
# 1. Limitar el número de rondas de iteración
claude_args: "--max-turns 5"

# 2. Configurar el tiempo de espera (timeout) del workflow
jobs:
  claude:
    timeout-minutes: 10

# 3. Control de concurrencia: ejecutar solo una tarea de Claude por PR
concurrency:
  group: claude-${{ github.event.issue.number || github.event.pull_request.number }}
  cancel-in-progress: true
```

---

## 4. Preguntas frecuentes

**P: ¿Por qué Claude no responde al comando `@claude`?**

R: Comprueba en este orden: si la App está instalada en el repositorio → si el archivo de workflow está dentro de `.github/workflows/` → si `ANTHROPIC_API_KEY` está configurada en Secrets → y asegúrate de haber escrito `@claude` y no `/claude`.

**P: ¿Por qué los commits de Claude no disparan mi CI?**

R: Utiliza un token generado por la GitHub App o por una App personalizada, no el usuario predeterminado de Actions. Además, verifica que los disparadores del workflow incluyan el evento `pull_request`.

**P: ¿Por qué falla la autenticación con la API?**

R: Si te conectas directamente a la API de Anthropic, verifica la validez de la clave y el saldo disponible; si usas Bedrock o Vertex AI, revisa las credenciales de la nube y la configuración de roles IAM.

**P: ¿De qué se compone el costo?**

R: De dos partes: los minutos de GitHub Actions (el costo del propio runner) + el consumo de tokens de la API (según la complejidad de la tarea y el tamaño del repositorio). Limitar `--max-turns` y configurar tiempos de espera máximos (`timeout-minutes`) son las principales formas de controlar el gasto.

---

## 5. Resumen

El flujo principal es: instalar la App → configurar la clave → crear el workflow → activar con `@claude`. Claves de configuración: definir las normas del proyecto en `CLAUDE.md`, controlar los costos con `--max-turns` y, en entornos empresariales, usar Bedrock o Vertex AI para controlar la residencia de los datos. Encontrarás más ejemplos en el [directorio examples](https://github.com/anthropics/claude-code-action/tree/main/examples) oficial.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Remote Control](/es/2026/03/10/ai-tools/official-docs/remote-control/)
- Siguiente: [Lectura a fondo de la documentación oficial: Claude Code GitLab CI/CD](/es/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/)

---

*Artículo basado en la lectura a fondo de [Claude Code GitHub Actions - Claude Code Docs](https://code.claude.com/docs/es/github-actions)*

*Última actualización: 2026-03-31*
