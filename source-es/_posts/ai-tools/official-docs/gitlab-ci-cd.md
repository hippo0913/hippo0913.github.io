---
title: "Lectura a fondo de la documentación oficial: Claude Code GitLab CI/CD"
date: 2026-03-08 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - MCP e Integración de Herramientas
categories: [Herramientas de IA]
series: claude-code
series_index: 21
description: "Integra Claude Code en GitLab CI/CD para convertir Issues en MR automáticamente y corregir código. Admite tres backends —Claude API, AWS Bedrock y Google Vertex AI— para que las empresas elijan según sus requisitos de residencia de datos."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/es/gitlab-ci-cd
---

> hippo: Imagina esto: mencionas a `@claude` en un Issue y automáticamente analiza los requisitos, escribe el código y abre un MR. No es ciencia ficción; es una capacidad real de GitLab CI/CD + Claude Code.

---

## 1. Qué es esta funcionalidad

Claude Code puede integrarse en GitLab CI/CD para que puedas impulsar tareas de programación con IA simplemente mencionando `@claude`. El flujo completo es el siguiente: mencionas `@claude` en un Issue o MR describiendo el requisito → GitLab dispara un job de CI → Claude Code analiza el código e implementa los cambios en un contenedor aislado → crea automáticamente un MR para entregar el resultado.

Resumen del valor principal:

| Capacidad | Descripción |
|---|---|
| Creación inmediata de MR | Describe el requisito y Claude genera directamente un MR completo |
| Implementación automatizada | Convierte un Issue en código funcional con un solo comando |
| Conciencia del proyecto | Lee el archivo `CLAUDE.md` del repositorio y sigue el estilo de código existente |
| Listo para empresas | Tres backends en la nube disponibles para adaptarse a distintos requisitos de residencia de datos |
| Seguro por defecto | Se ejecuta en contenedores aislados y todos los cambios deben pasar por revisión de MR |

<!-- more -->

---

## 2. Lectura a fondo del tutorial oficial

### 2.1 Cómo funciona: tres mecanismos clave

Para entender cómo opera Claude Code dentro de GitLab CI, la clave está en dominar tres mecanismos.

**Orquestación dirigida por eventos**: GitLab escucha los disparadores que configures (activación manual, eventos de MR, webhooks). Cuando detecta una mención a `@claude`, el job recopila los comentarios y el contexto del hilo, obtiene el código del repositorio y construye un prompt estructurado que envía a Claude.

**Abstracción de proveedores**: Claude Code admite tres backends de IA:

| Proveedor | Método de autenticación | Escenario recomendado |
|---|---|---|
| Claude API (SaaS) | API Key | Inicio rápido, uso individual y equipos pequeños |
| AWS Bedrock | IAM + OIDC (autenticación sin claves estáticas) | Usuarios de AWS y cumplimiento de residencia de datos |
| Google Vertex AI | Workload Identity Federation (autenticación nativa sin claves en GCP) | Entornos GCP y cumplimiento normativo empresarial |

**Ejecución en sandbox**: cada interacción se ejecuta en un contenedor restringido; Claude Code aplica permisos de escritura limitados al espacio de trabajo y todos los cambios deben pasar obligatoriamente por el flujo de MR para fusionarse en la rama principal.

### 2.2 Configuración rápida: en marcha en 5 minutos

**Paso 1**: añade una variable de CI/CD en tu proyecto de GitLab. Ve a Settings → CI/CD → Variables, agrega `ANTHROPIC_API_KEY` y asegúrate de marcar **Mask variable** (enmascarar) y **Protected** (protegida).

**Paso 2**: añade el siguiente job en `.gitlab-ci.yml`:

```yaml
stages:
  - ai

claude:
  stage: ai
  image: node:24-alpine3.21
  rules:
    - if: '$CI_PIPELINE_SOURCE == "web"'
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
  variables:
    GIT_STRATEGY: fetch
  before_script:
    - apk update
    - apk add --no-cache git curl bash
    - curl -fsSL https://claude.ai/install.sh | bash
  script:
    - /bin/gitlab-mcp-server || true
    - echo "$AI_FLOW_INPUT for $AI_FLOW_CONTEXT on $AI_FLOW_EVENT"
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Review this MR and implement the requested changes'}"
      --permission-mode acceptEdits
      --allowedTools "Bash Read Edit Write mcp__gitlab"
      --debug
```

Hay varios parámetros clave que conviene comprender:

| Parámetro | Descripción |
|---|---|
| `-p` | Prompt en línea; `AI_FLOW_INPUT` recibe las instrucciones del usuario mediante webhook/API |
| `--permission-mode acceptEdits` | Permite que Claude edite archivos automáticamente sin pedir confirmación |
| `--allowedTools` | Lista blanca de herramientas; `mcp__gitlab` permite que Claude opere sobre la API de GitLab |
| `--debug` | Genera registros (logs) detallados, imprescindibles para diagnosticar problemas |
| `AI_FLOW_INPUT` | Texto de la instrucción del usuario recibido por webhook |
| `AI_FLOW_CONTEXT` | Contexto del disparador (número de Issue/MR, etc.) |
| `AI_FLOW_EVENT` | Tipo de evento |

`/bin/gitlab-mcp-server` es el servidor MCP (un protocolo estándar que permite a la IA conectarse con herramientas externas) proporcionado por GitLab, el cual otorga a Claude la capacidad de interactuar con la API de GitLab para escribir comentarios o abrir MR. `|| true` garantiza que, incluso si el servidor MCP falla al iniciarse, el resto del script continúe ejecutándose.

### 2.3 Despliegue empresarial: AWS Bedrock y Google Vertex AI

Los entornos empresariales pueden ejecutar Claude Code íntegramente en su propia infraestructura en la nube sin que los datos pasen por Anthropic. Ambas opciones comparten una característica fundamental: **cero claves estáticas**, ya que obtienen credenciales temporales a través de cadenas de confianza OIDC.

El flujo principal de **AWS Bedrock** es el siguiente: el job de GitLab CI incluye su propio token JWT (`CI_JOB_JWT_V2`) → intercambia ese token con AWS STS por credenciales temporales → utiliza las credenciales temporales para invocar la API de Bedrock. Configura dos variables en GitLab: `AWS_ROLE_TO_ASSUME` (el ARN del rol de IAM) y `AWS_REGION` (por ejemplo, `us-west-2`).

```yaml
claude-bedrock:
  stage: ai
  image: node:24-alpine3.21
  rules:
    - if: '$CI_PIPELINE_SOURCE == "web"'
  before_script:
    - apk add --no-cache bash curl jq git python3 py3-pip
    - pip install --no-cache-dir awscli
    - curl -fsSL https://claude.ai/install.sh | bash
    # Intercambiar el token OIDC de GitLab por credenciales temporales de AWS
    - export AWS_WEB_IDENTITY_TOKEN_FILE="${CI_JOB_JWT_FILE:-/tmp/oidc_token}"
    - if [ -n "${CI_JOB_JWT_V2}" ]; then printf "%s" "$CI_JOB_JWT_V2" > "$AWS_WEB_IDENTITY_TOKEN_FILE"; fi
    - >
      aws sts assume-role-with-web-identity
      --role-arn "$AWS_ROLE_TO_ASSUME"
      --role-session-name "gitlab-claude-$(date +%s)"
      --web-identity-token "file://$AWS_WEB_IDENTITY_TOKEN_FILE"
      --duration-seconds 3600 > /tmp/aws_creds.json
    - export AWS_ACCESS_KEY_ID="$(jq -r .Credentials.AccessKeyId /tmp/aws_creds.json)"
    - export AWS_SECRET_ACCESS_KEY="$(jq -r .Credentials.SecretAccessKey /tmp/aws_creds.json)"
    - export AWS_SESSION_TOKEN="$(jq -r .Credentials.SessionToken /tmp/aws_creds.json)"
  script:
    - /bin/gitlab-mcp-server || true
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Implement the requested changes and open an MR'}"
      --permission-mode acceptEdits
      --allowedTools "Bash Read Edit Write mcp__gitlab"
      --debug
  variables:
    AWS_REGION: "us-west-2"
```

**Google Vertex AI** utiliza Workload Identity Federation (WIF) para lograr una autenticación sin claves equivalente. Es necesario configurar un WIF Provider en GCP que confíe en el OIDC de GitLab y luego obtener tokens de acceso mediante la suplantación de una cuenta de servicio. En GitLab se configuran tres variables: `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT` y `CLOUD_ML_REGION`.

Comparativa de variables de CI/CD entre los tres backends:

| Variable | Claude API | AWS Bedrock | Vertex AI |
|---|---|---|---|
| Variable de autenticación | `ANTHROPIC_API_KEY` | `AWS_ROLE_TO_ASSUME` | `GCP_WORKLOAD_IDENTITY_PROVIDER` |
| Variable de región | — | `AWS_REGION` | `CLOUD_ML_REGION` |
| Variable adicional | — | — | `GCP_SERVICE_ACCOUNT` |
| ¿Requiere enmascarado? | Sí (API Key) | No (OIDC) | No (WIF) |

---

## 3. Casos de uso típicos y configuración avanzada

### 3.1 Tres casos de uso típicos

**De Issue a MR** — en un comentario de Issue:

```text
@claude implement this feature based on the issue description
```

Claude analiza el Issue y la base de código, implementa los cambios en una rama y abre un MR listo para revisión.

**Solicitar ayuda en la discusión de un MR** — en un hilo del MR:

```text
@claude suggest a concrete approach to cache the results of this API call
```

Claude propone una solución, añade el código correspondiente y actualiza el MR.

**Corrección rápida de errores** — en un comentario de Issue o MR:

```text
@claude fix the TypeError in the user dashboard component
```

Claude localiza el error, implementa la corrección y actualiza la rama o abre un nuevo MR.

### 3.2 Personalización del comportamiento y optimización del rendimiento

**`CLAUDE.md` es la pieza clave en la que invertir.** Coloca un archivo `CLAUDE.md` en la raíz del repositorio especificando los estándares de código, las convenciones del proyecto y los requisitos de seguridad; Claude lo leerá automáticamente en tiempo de ejecución y seguirá esas directrices.

Existen dos formas de personalizar el prompt: usar `-p` en línea para instrucciones breves, o `--prompt-file` para pasar instrucciones complejas desde un archivo (por ejemplo, una lista de verificación de seguridad). Para equipos que necesitan controlar costos, los parámetros clave son `--max-turns` (limita el número de iteraciones de la IA) y `--timeout_minutes` (limita el tiempo de ejecución):

```yaml
claude:
  stage: ai
  timeout: 30m
  script:
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Implement the requested changes'}"
      --permission-mode acceptEdits
      --max-turns 10
      --timeout-minutes 20
      --allowedTools "Bash Read Edit Write mcp__gitlab"
```

Resumen de parámetros y variables de uso frecuente:

| Parámetro / Variable | Descripción |
|---|---|
| `-p` | Texto del prompt en línea |
| `--prompt-file` | Lee el prompt desde un archivo |
| `--max-turns` | Limita las iteraciones internas de Claude (control de costos) |
| `--timeout-minutes` | Limita el tiempo total de ejecución |
| `GIT_STRATEGY` | Estrategia de obtención de Git; se recomienda `fetch` (incremental) |
| `GITLAB_ACCESS_TOKEN` | Opcional; token de acceso del proyecto para sustituir `CI_JOB_TOKEN`, requiere el alcance `api` |

---

## 4. Experiencia práctica de hippo

> hippo: A continuación comparto los problemas reales con los que me topé en la práctica y mis recomendaciones.

### 4.1 Problemas reales encontrados

**`@claude` no responde**: las tres causas más comunes son que el pipeline ni siquiera se haya disparado (revisa si `CI_PIPELINE_SOURCE` en `rules` coincide), que la variable de la API Key esté enmascarada (enmascararla y marcarla como «Protected» no entra en conflicto, pero confirma que la variable realmente existe) o haber escrito `/claude` en lugar de `@claude` (`/` es un comando de barra diagonal, mientras que `@` es la mención que activa el flujo).

**El job no puede escribir comentarios ni abrir MR**: es posible que los permisos predeterminados de `CI_JOB_TOKEN` sean insuficientes. Si notas que Claude se ejecuta pero no logra escribir de vuelta en GitLab, revisa dos puntos: si `mcp__gitlab` está habilitado en `--allowedTools` y si necesitas configurar `GITLAB_ACCESS_TOKEN` en lugar del job token predeterminado.

**Error de autenticación OIDC**: si en la política de confianza OIDC de AWS Bedrock escribes mal el campo `project_path` (por ejemplo, si olvidas el prefijo del grupo), `AssumeRoleWithWebIdentity` fallará de inmediato, aunque el mensaje de error solo dirá «not authorized». Conviene inspeccionar primero el valor real del claim `sub` en AWS CloudTrail y luego contrastarlo con la política de confianza.

### 4.2 Mis recomendaciones de uso

**Valida primero el flujo con Claude API y después migra al backend empresarial.** La configuración mediante API Key es la más sencilla: asegúrate primero de que toda la cadena `@claude` → ejecución de CI → creación del MR funcione sin problemas y, solo entonces, dedica tiempo a configurar el OIDC de Bedrock o Vertex AI. De lo contrario, si algo falla, no sabrás si el problema está en Claude Code o en la configuración de OIDC.

**`CLAUDE.md` es la configuración con mayor retorno de inversión.** En lugar de invertir tiempo ajustando parámetros, conviene dejar muy claros los estándares de código del proyecto, los requisitos de pruebas y las operaciones prohibidas. Un buen `CLAUDE.md` eleva la calidad de la salida de Claude de «utilizable» a «prácticamente lista para fusionar».

**Revisa siempre los MR de forma manual.** Que el código escrito por Claude funcione no significa que esté bien. Especialmente en código que involucre operaciones de base de datos, validaciones de permisos o concurrencia, revísalo línea por línea. Trátalo como a un desarrollador junior competente que ocasionalmente comete errores básicos.

---

## 5. Seguridad y costos

**Cuatro principios de seguridad**: no subas secretos al repositorio (usa variables de CI/CD), prioriza OIDC (no almacenes claves de larga duración), limita los permisos del job (establece un `timeout` y restringe la concurrencia) y revisa los MR de Claude igual que revisarías los de un colaborador humano.

El costo se compone de dos partes: los minutos de cómputo de GitLab Runner + el consumo de tokens de la API de IA. Medidas efectivas para controlar el costo:

| Medida | Descripción |
|---|---|
| `--max-turns` | Limita el número de iteraciones para evitar ejecuciones descontroladas |
| `--timeout-minutes` | Límite estricto de tiempo de ejecución |
| Instrucciones `@claude` concretas | Reduce rondas innecesarias causadas por requisitos ambiguos |
| Dividir tareas complejas en Issues pequeños | Cuanto más acotada sea la tarea, más predecible será el consumo de tokens |

Referencia de costos por escenario:

| Escenario | Consumo estimado de tokens | Descripción |
|---|---|---|
| Revisión de código sencilla | 5,000 - 15,000 | Lectura de pocos archivos y generación de comentarios |
| Corrección de errores | 10,000 - 30,000 | Localización del problema + generación de la corrección |
| Implementación de funcionalidades | 30,000 - 100,000+ | Depende del tamaño de la base de código |

---

## 6. Resumen

**GitLab CI/CD + Claude Code = mencionar `@claude` en un Issue para que la IA analice, escriba código y abra un MR automáticamente.** Tres backends en la nube a elegir, OIDC sin claves estáticas y revisión obligatoria mediante MR. Pon primero en marcha el flujo básico, redacta un buen `CLAUDE.md` y escala gradualmente.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Claude Code GitHub Actions](/es/2026/03/09/ai-tools/official-docs/github-actions/)
- Siguiente: [Lectura a fondo de la documentación oficial: Claude Code en Slack](/es/2026/03/07/ai-tools/official-docs/slack/)

---

*Artículo basado en la lectura a fondo de la [documentación oficial de Claude Code GitLab CI/CD](https://code.claude.com/docs/es/gitlab-ci-cd)*

*Última actualización: 2026-03-31*
