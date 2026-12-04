---
title: "Lectura a fondo de la documentación oficial: Descripción general del despliegue empresarial"
date: 2026-03-06 23:00:00
updated: 2026-03-31 14:30:00
tags:
  - Claude Code
  - MCP e Integración de Herramientas
categories: [Herramientas de IA]
series: claude-code
series_index: 23
description: "Claude Code admite múltiples opciones de despliegue empresarial: suscripciones Teams/Enterprise, conexión directa con AWS Bedrock, Google Vertex AI y Microsoft Foundry, junto con proxy corporativo y LLM Gateway. Este artículo detalla la selección de arquitectura, la configuración y la resolución de problemas."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/es/third-party-integrations
---

> hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code.

---

## 1. Qué es esta funcionalidad

Si tu empresa tiene requisitos estrictos de seguridad de red o cumplimiento normativo, conectar Claude Code directamente a la API de Anthropic puede no ser viable. Claude Code ofrece cuatro rutas de despliegue:

1. **Suscripción Teams/Enterprise**: las opciones oficiales de Anthropic para equipos, listas para usar desde el primer momento. Teams cuesta $150 por puesto (nivel Premium), y Enterprise añade además SSO (inicio de sesión único), captura de dominio, permisos basados en roles y políticas administradas.
2. **Conexión directa con proveedor en la nube**: invocar Claude a través de AWS Bedrock, Google Vertex AI o Microsoft Foundry, reutilizando la facturación en la nube y el sistema IAM (gestión de identidades y accesos) existentes.
3. **Proxy corporativo**: usar `HTTPS_PROXY` para dirigir todo el tráfico a través del servidor proxy de la empresa y cumplir con los requisitos de auditoría de seguridad.
4. **LLM Gateway**: añadir una capa de pasarela entre Claude Code y el proveedor de modelos para centralizar la autenticación, el control de tasa (rate limiting) y los registros (logs).

Estas cuatro rutas no son excluyentes entre sí: la conexión directa con un proveedor en la nube puede combinarse con un proxy corporativo o un LLM Gateway. La clave está en tener claros tus requisitos y elegir la combinación adecuada.

<!-- more -->

---

## 2. Lectura a fondo de la guía oficial

### 2.1 Comparativa de las cinco opciones de despliegue

La documentación oficial recomienda a la mayoría de las organizaciones optar directamente por **Claude for Teams** o **Claude for Enterprise**. Sin embargo, si tu empresa ya depende en gran medida de AWS, GCP o Azure, utilizar Bedrock, Vertex o Foundry simplifica mucho la operación. La siguiente tabla compara en detalle las distintas opciones:

| Dimensión | Claude for Teams | Claude for Enterprise | Anthropic Console | Amazon Bedrock | Google Vertex AI | Microsoft Foundry |
|------|---|---|---|---|---|---|
| Escenario ideal | Equipos pequeños con arranque rápido | Grandes empresas con auditoría de cumplimiento | Desarrolladores individuales | Despliegue nativo en AWS | Despliegue nativo en GCP | Despliegue nativo en Azure |
| Modelo de facturación | $150/puesto (Premium) | Contactar con ventas | Pago por uso | Pago por uso en AWS | Pago por uso en GCP | Pago por uso en Azure |
| Autenticación | SSO / correo electrónico | SSO / correo electrónico | API Key | Credenciales de AWS | Credenciales de GCP | API Key / Entra ID |
| Seguimiento de costos | Panel de uso | Panel de uso | Panel de uso | AWS Cost Explorer | GCP Billing | Azure Cost Management |
| Claude en versión web | Incluido | Incluido | No incluido | No incluido | No incluido | No incluido |
| Funciones empresariales | Gestión de equipos, monitoreo de uso | SSO, políticas administradas, API de cumplimiento | Ninguna | IAM, CloudTrail | IAM, Cloud Audit | RBAC, Azure Monitor |

La lógica principal de selección es sencilla: **si ya cuentas con infraestructura en la nube, elige tu proveedor cloud; si no, opta por Teams/Enterprise**. Si necesitas capacidades exclusivas de Enterprise como SSO o permisos administrados, Enterprise es la única opción, ya que Bedrock y Vertex AI no ofrecen esas funciones actualmente.

### 2.2 Configuración de proxy corporativo y LLM Gateway

El proxy corporativo y el LLM Gateway actúan como capas intermedias en niveles distintos:

- **Proxy corporativo** (`HTTPS_PROXY`): enruta el tráfico en la capa de red; todas las solicitudes salientes pasan por el servidor proxy. Sirve para monitoreo de seguridad, auditoría de cumplimiento y aplicación de políticas de red.
- **LLM Gateway** (`ANTHROPIC_*_BASE_URL`): gestiona la autenticación y el enrutamiento en la capa de aplicación; Claude Code envía las solicitudes a la pasarela y esta las reenvía al proveedor del modelo. Sirve para seguimiento centralizado del uso, límites de tasa personalizados y gestión unificada de autenticación.

Ambos pueden combinarse: el tráfico pasa primero por el proxy corporativo y después por el LLM Gateway.

**Ejemplo de configuración para Bedrock:**

```bash
# Opción 1: Bedrock + proxy corporativo
export CLAUDE_CODE_USE_BEDROCK=1
export AWS_REGION=us-east-1
export HTTPS_PROXY='https://proxy.example.com:8080'

# Opción 2: Bedrock + gateway de LLM
export CLAUDE_CODE_USE_BEDROCK=1
export ANTHROPIC_BEDROCK_BASE_URL='https://your-llm-gateway.com/bedrock'
export CLAUDE_CODE_SKIP_BEDROCK_AUTH=1  # Omitir autenticación local de AWS cuando el gateway gestiona la autenticación
```

**Ejemplo de configuración para Vertex AI:**

```bash
# Vertex AI + proxy corporativo
export CLAUDE_CODE_USE_VERTEX=1
export CLOUD_ML_REGION=us-east5
export ANTHROPIC_VERTEX_PROJECT_ID=your-project-id
export HTTPS_PROXY='https://proxy.example.com:8080'
```

**Ejemplo de configuración para Foundry:**

```bash
# Foundry + proxy corporativo
export CLAUDE_CODE_USE_FOUNDRY=1
export ANTHROPIC_FOUNDRY_RESOURCE=your-resource
export ANTHROPIC_FOUNDRY_API_KEY=your-api-key  # O bien omítelo para usar Entra ID
export HTTPS_PROXY='https://proxy.example.com:8080'
```

Ten en cuenta que el grupo de variables `CLAUDE_CODE_SKIP_*_AUTH` solo se utiliza en escenarios con LLM Gateway: cuando la pasarela se encarga de autenticar contra el proveedor en la nube, esta variable indica a Claude Code que omita la autenticación local.

**Tabla de referencia rápida de variables de entorno:**

| Variable | Descripción | Escenario aplicable |
|------|------|------|
| `CLAUDE_CODE_USE_BEDROCK` | Establecer en `1` para habilitar Bedrock | AWS Bedrock |
| `CLAUDE_CODE_USE_VERTEX` | Establecer en `1` para habilitar Vertex AI | Google Vertex AI |
| `CLAUDE_CODE_USE_FOUNDRY` | Establecer en `1` para habilitar Foundry | Azure Foundry |
| `HTTPS_PROXY` | Dirección del proxy corporativo HTTP/HTTPS | Común a todas las opciones |
| `ANTHROPIC_BEDROCK_BASE_URL` | Dirección del LLM Gateway para Bedrock | Bedrock + Gateway |
| `ANTHROPIC_VERTEX_BASE_URL` | Dirección del LLM Gateway para Vertex AI | Vertex + Gateway |
| `ANTHROPIC_FOUNDRY_BASE_URL` | Dirección del LLM Gateway para Foundry | Foundry + Gateway |
| `ANTHROPIC_FOUNDRY_RESOURCE` | Nombre del recurso de Azure Foundry | Obligatoria para Foundry |
| `ANTHROPIC_FOUNDRY_API_KEY` | Clave API de Foundry (puede omitirse para usar Entra ID) | Foundry |
| `CLAUDE_CODE_SKIP_*_AUTH` | Omite la autenticación del proveedor en la nube | Escenarios con Gateway |
| `ANTHROPIC_DEFAULT_*_MODEL` | Fija el ID de versión del modelo Opus/Sonnet/Haiku | Despliegue con proveedor cloud |
| `AWS_REGION` | Región de AWS | Obligatoria para Bedrock |
| `CLOUD_ML_REGION` | Región de GCP | Obligatoria para Vertex |
| `ANTHROPIC_VERTEX_PROJECT_ID` | ID del proyecto de GCP | Obligatoria para Vertex |

### 2.3 Fijación de versiones de modelos y políticas de seguridad

Al desplegar mediante Bedrock, Vertex o Foundry, **se recomienda encarecidamente fijar las versiones de los modelos**. Si no lo haces, los alias de modelo de Claude Code (como `sonnet`) se resolverán hacia la versión más reciente: cuando Anthropic publique un modelo nuevo que aún no esté habilitado en tu cuenta en la nube, obtendrás un error inmediato.

```bash
# Fijar la versión del modelo (evita problemas al publicarse nuevos modelos)
export ANTHROPIC_DEFAULT_OPUS_MODEL=your-opus-model-id
export ANTHROPIC_DEFAULT_SONNET_MODEL=your-sonnet-model-id
export ANTHROPIC_DEFAULT_HAIKU_MODEL=your-haiku-model-id
```

En estos valores debes indicar el ID de modelo del proveedor en la nube (en Bedrock, el Inference Profile ARN; en Vertex, el ID del endpoint del modelo), no el nombre de modelo de la API de Anthropic.

**Los permisos administrados de Enterprise (Managed Permissions)** son una funcionalidad exclusiva del plan Enterprise. El equipo de seguridad puede definir desde el panel de administración qué puede y qué no puede hacer Claude Code —por ejemplo, prohibir la ejecución de ciertos comandos o restringir el acceso a archivos—; una vez distribuidas estas reglas, la configuración local no puede sobrescribirlas. Si tu empresa tiene requisitos estrictos de auditoría de seguridad, esta capacidad resulta fundamental.

**Recomendación de integración con MCP**: la documentación oficial aconseja que un equipo central configure de forma unificada los servidores MCP (Model Context Protocol, el protocolo estándar que permite a la IA conectarse con herramientas externas) y guarde el archivo `.mcp.json` en el repositorio de código. Así, los miembros del equipo pueden usarlo en cuanto clonen el repositorio, sin necesidad de configurarlo por separado.

---

## 3. Experiencia práctica de hippo

> hippo: A continuación comparto los problemas reales que encontré en el uso diario:

### 3.1 Problemas de certificados del proxy en redes corporativas

En una red corporativa usando Claude Code + Bedrock, me encontré con un error de certificado SSL en Node.js. La causa era que el proxy de la empresa utilizaba un certificado CA autofirmado en el que Node.js no confía por defecto.

La solución consiste en especificar la ruta al paquete de certificados CA corporativos:

```bash
export NODE_EXTRA_CA_CERTS=/path/to/corporate-ca-bundle.pem
```

Conviene añadir esta variable a `.bashrc` o `.zshrc` para hacerla persistente; de lo contrario, tendrás que volver a ejecutar `export` cada vez que abras una terminal.

### 3.2 Modelos no disponibles en determinadas regiones de Bedrock

Al usar Bedrock fuera de las regiones de Estados Unidos, es posible que ciertos modelos no estén habilitados. Pasos de diagnóstico:

1. Ejecuta `/status` dentro de Claude Code para comprobar la configuración activa de autenticación, proxy y URL.
2. Activa los registros (logs) de depuración para inspeccionar la solicitud completa: `export ANTHROPIC_LOG=debug`.
3. Comprueba si la región de destino dispone del perfil de inferencia para ese modelo: `aws bedrock list-inference-profiles --region your-region`.
4. Si no está disponible, cambia a una región compatible (por lo general, `us-east-1` o `us-west-2` ofrecen la mejor disponibilidad).

### 3.3 Decisiones para elegir el despliegue

En la práctica, elegir la arquitectura se reduce a tres preguntas:

- **¿Dispones de infraestructura en la nube?** Si ya usas AWS, GCP o Azure, opta por Bedrock, Vertex o Foundry para reutilizar la facturación e IAM existentes y evitar trámites adicionales de aprobación.
- **¿Necesitas un proxy corporativo?** Si la empresa exige que todo el tráfico saliente pase por un proxy, añade `HTTPS_PROXY`; si no existe ese requisito, no añadas complejidad innecesaria.
- **¿Requieres gestión centralizada?** Si varios equipos comparten el acceso y necesitas límites de tasa y seguimiento de uso unificados, incorpora un LLM Gateway; para equipos pequeños no hace falta.

---

## 4. Preguntas frecuentes

**P: ¿Cómo elegir la opción de despliegue?**

R: Segmenta la decisión según el tamaño del equipo y los requisitos de cumplimiento:
- Equipos pequeños de menos de 5 personas → Claude for Teams, listo para usar.
- Organizaciones medianas o grandes con requisitos de SSO y cumplimiento normativo → Claude for Enterprise.
- Empresas que ya cuentan con infraestructura en AWS, GCP o Azure → proveedor cloud correspondiente para reutilizar IAM y gestión de costos.
- Necesidad de seguimiento centralizado del uso y control de tasa → añadir un LLM Gateway sobre el proveedor en la nube.

**P: ¿Qué hacer ante el error "on-demand throughput isn't supported"?**

R: El modo on-demand de Bedrock no está disponible en todas las regiones ni para todos los modelos. Existen dos soluciones:
- Utilizar un Inference Profile ID en lugar del ARN directo del modelo.
- Cambiar a una región que admita el modo on-demand (por ejemplo, `us-east-1`).

**P: ¿Qué dominios deben incluirse en la lista blanca de red?**

Si tu empresa aplica políticas de lista blanca en la salida de red, Claude Code necesita acceso a los siguientes dominios:

| Dominio | Propósito |
|------|------|
| `api.anthropic.com` | Endpoint de la API de Claude (escenario de conexión directa) |
| `statsig.anthropic.com` | Telemetría y notificación de feature flags |
| `sentry.io` | Informes de errores |

Si utilizas Bedrock, Vertex o Foundry, también deberás permitir los dominios de API del proveedor en la nube correspondiente.

---

## 5. Resumen

En esencia, el despliegue empresarial de Claude Code es la combinación de tres capacidades: **origen del modelo** (Teams/Enterprise/Bedrock/Vertex/Foundry), **capa de red** (conexión directa o proxy corporativo) y **capa de aplicación** (conexión directa o LLM Gateway). Una vez que tienes claras tus necesidades de autenticación, cumplimiento normativo y gestión de costos, elegir la arquitectura es simplemente cuestión de combinar las piezas adecuadas.

No olvides fijar las versiones de los modelos: es el problema más común al desplegar sobre proveedores en la nube.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Claude Code en Slack](/es/2026/03/07/ai-tools/official-docs/slack/)
- Siguiente: [Lectura a fondo de la documentación oficial: Solución de problemas](/es/2026/03/05/ai-tools/official-docs/troubleshooting/)

---

*Artículo basado en la lectura a fondo de [Descripción general del despliegue empresarial - Claude Code Docs](https://code.claude.com/docs/es/third-party-integrations)*

*Última actualización: 2026-03-31*
