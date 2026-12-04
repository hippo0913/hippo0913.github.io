---
title: "Lectura a fondo de la documentación oficial: Aspectos legales y cumplimiento"
date: 2026-03-02 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - Ingeniería Práctica
categories: [Herramientas de IA]
series: claude-code
series_index: 27
description: "Lectura a fondo de la documentación oficial de Claude Code sobre aspectos legales y cumplimiento: términos de licencia, reglas de aplicabilidad de acuerdos comerciales, condiciones de cumplimiento BAA para el sector salud y las restricciones de autenticación y credenciales que suelen pasarse por alto."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/es/legal-and-compliance
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code. Aunque el contenido tiene un enfoque más «legal» y puede parecer árido a primera vista, si utilizas Claude Code en un entorno empresarial, esta información puede determinar directamente si puedes usarlo de forma legal y conforme a las normativas en tus proyectos. En particular, presta especial atención a las restricciones de autenticación y credenciales: es el punto donde los desarrolladores cometen errores con mayor frecuencia.

---

## 1. ¿Qué cubre este documento?

En pocas palabras, este documento oficial responde a una pregunta central: **al usar Claude Code en una empresa, ¿qué aspectos legales debes tener en cuenta?**

Abarca cuatro áreas:

1. **Términos de licencia**: ¿Qué modelo de licencia se aplica a Claude Code? Los usuarios de distintos planes se rigen por términos diferentes.
2. **Acuerdos comerciales**: Al acceder a través de distintos canales (API directa, AWS Bedrock, Google Vertex), ¿en qué cambian los términos aplicables?
3. **Cumplimiento en el sector salud**: ¿Cómo pueden los clientes del sector sanitario lograr que un BAA (Business Associate Agreement, Acuerdo de Asociado Comercial) cubra Claude Code?
4. **Política de uso y seguridad**: ¿Qué restricciones existen para la autenticación? ¿Se pueden reutilizar credenciales en herramientas propias? ¿Cómo reportar vulnerabilidades de seguridad?

<!-- more -->

---

## 2. Lectura a fondo de la documentación oficial

### 2.1 Licencias y acuerdos comerciales

Claude Code no es software de código abierto. Su uso está regulado por dos conjuntos de términos, según el tipo de cuenta:

| Tipo de usuario | Términos aplicables | Cómo se obtiene |
|---|---|---|
| Usuarios de Team, Enterprise y Claude API | [Términos Comerciales](https://www.anthropic.com/terms) | Anthropic Console o contrato empresarial |
| Usuarios de Free, Pro y Max | [Términos de Servicio para Consumidores](https://www.anthropic.com/terms) | claude.ai o inicio de sesión en Claude Code |

Un concepto clave es la diferencia entre **1P (First Party)** y **3P (Third Party)**:

| Método de uso | Término | Explicación |
|---|---|---|
| Uso directo de Anthropic API | 1P | Conexión directa con Anthropic; se aplica el acuerdo comercial con Anthropic |
| A través de AWS Bedrock | 3P | AWS actúa como intermediario; se aplica tu acuerdo con AWS |
| A través de Google Vertex | 3P | Google actúa como intermediario; se aplica tu acuerdo con GCP |

> 💬 hippo: Ten en cuenta que la documentación oficial solo menciona expresamente dos canales 3P: AWS Bedrock y Google Vertex. Si accedes a través de otro proveedor de nube, deberás confirmar por separado qué términos resultan aplicables.

**Regla fundamental**: Salvo que ambas partes acuerden lo contrario, tu acuerdo comercial existente cubre automáticamente el uso de Claude Code. Esto significa que no necesitas firmar un contrato adicional solo para empezar a utilizarlo.

### 2.2 Cumplimiento en el sector salud (BAA + ZDR)

Para los clientes del sector salud, este es un requisito de cumplimiento crítico.

El **BAA (Business Associate Agreement, Acuerdo de Asociado Comercial)** es un documento exigido por HIPAA (Ley de Portabilidad y Responsabilidad del Seguro Médico de Estados Unidos) que regula cómo los proveedores de servicios externos tratan los datos sanitarios. Para que el BAA cubra Claude Code, deben cumplirse simultáneamente dos condiciones:

```yaml
# Condiciones para que el BAA cubra Claude Code (traducción oficial)
conditions:
  - BAA firmado: Business Associate Agreement firmado con Anthropic
  - ZDR activado: Zero Data Retention (retención cero de datos) habilitado
  # Nota: ZDR se activa a nivel de organización; cada organización debe habilitarlo por separado

effect:
  - El BAA se extiende automáticamente para cubrir Claude Code
  - Cubre el tráfico de API que fluye a través de Claude Code
```

**¿Qué es ZDR?** Zero Data Retention (retención cero de datos) es una funcionalidad empresarial ofrecida por Anthropic. Una vez activada, Anthropic no conserva los datos de tus solicitudes a la API para el entrenamiento de modelos. Se trata de un requisito de cumplimiento habitual en sectores sensibles como salud y finanzas.

**Detalle importante**: ZDR se activa a **nivel de organización (organization-level)**, no por proyecto ni por usuario. Si tu organización cuenta con varios equipos, basta con habilitar ZDR a nivel organizacional para que todos los equipos queden cubiertos.

### 2.3 Política de uso: autenticación y credenciales

> 💬 hippo: Esta es la sección de la documentación oficial que **más fácilmente se pasa por alto, pero conlleva el mayor riesgo de incumplimiento**. Muchos desarrolladores tienden por instinto a reutilizar las credenciales de Claude Code en otras herramientas, pero eso está explícitamente prohibido por los términos.

Claude Code admite dos métodos de autenticación con escenarios de uso y restricciones completamente distintos:

| Dimensión | Token OAuth (Free/Pro/Max) | Clave de API (API Key) |
|---|---|---|
| Cómo se obtiene | Se obtiene automáticamente al iniciar sesión en claude.ai | Se crea desde Claude Console o el proveedor de nube |
| Planes aplicables | Planes Free, Pro y Max | Planes Team, Enterprise y API |
| **Alcance permitido** | **Exclusivamente Claude Code y Claude.ai** | Permitida para desarrollar productos y servicios |
| ¿Se puede usar con Agent SDK? | No | Sí |
| ¿Se puede usar en herramientas propias? | No | Sí |

**Restricciones clave**:

1. **Los tokens OAuth son de uso exclusivo para Claude Code y Claude.ai**. No puedes utilizar tokens OAuth en otros productos ni herramientas, incluido el Agent SDK de Anthropic. No es una limitación técnica, sino una regla estricta establecida en los términos.

2. **Los desarrolladores externos no pueden enrutar solicitudes de usuarios mediante credenciales Free/Pro/Max**. En términos sencillos, no puedes crear un servicio proxy intermedio para que usuarios finales accedan a Claude a través de tu cuenta Pro o Max.

3. **Al desarrollar productos, se debe autenticar con claves de API**. Si estás construyendo un producto que interactúa con Claude, la forma correcta es integrarte mediante claves de API en lugar de reutilizar credenciales OAuth de consumidor.

4. **Anthropic se reserva el derecho de hacer cumplir estas restricciones** y puede tomar medidas ante usos indebidos sin previo aviso.

---

## 3. Experiencia práctica de hippo

> 💬 hippo: A continuación comparto algunas observaciones y aprendizajes reales al usar Claude Code en entornos empresariales.

### 3.1 Confirmar el origen de la API durante el proceso de compra empresarial

Participé en un proyecto donde, durante la revisión de compras, el equipo necesitaba confirmar por qué ruta saldría el tráfico de API de Claude Code. Esa verificación determina directamente qué acuerdo comercial se aplica: si la empresa ya tiene un acuerdo empresarial con AWS, usar Claude Code a través de Bedrock evita tener que negociar un contrato aparte con Anthropic.

**Recomendación**: En el proceso de adquisición, confirma primero si el acceso a la API será directo (1P) o a través de un proveedor de nube (3P), y luego verifica la versión correspondiente del acuerdo comercial. Por lo general, el equipo técnico y el equipo de compras deben validar esta información en conjunto.

### 3.2 El riesgo real de infringir las normas de autenticación

He visto un caso real: alguien extrajo el token OAuth de una cuenta Pro y lo integró en una herramienta interna de automatización para que todo el equipo compartiera ese mismo token y accediera a Claude. Puede parecer una solución «ingeniosa», pero en realidad infringe los Términos de Servicio para Consumidores: los tokens OAuth solo están permitidos en Claude Code y Claude.ai.

**Consecuencia**: Anthropic tiene derecho a suspender cuentas infractoras sin previo aviso. Para un usuario Pro o Max, esto implica perder tanto el acceso a la suscripción como todo el historial de conversaciones.

**Enfoque correcto**: El uso en equipo debe gestionarse mediante un plan Team o Enterprise con autenticación por claves de API. Las cuentas personales deben mantenerse estrictamente para uso individual.

### 3.3 Lista de verificación previa al despliegue en sectores regulados

Si trabajas en el sector salud o financiero, revisa punto por punto lo siguiente antes de desplegar Claude Code:

```markdown
## Resumen de cumplimiento de Claude Code (listo para el equipo legal/compliance)

**Proveedor del servicio**: Anthropic PBC
**Modelo de licencia**: Términos de servicio comerciales (no open source)
  - Usuarios Team/Enterprise/API → Términos Comerciales de Anthropic
  - Usuarios Free/Pro/Max → Términos de Servicio para Consumidores de Anthropic
**Retención de datos**: Soporta Zero Data Retention (requiere cuenta Enterprise, habilitado por organización)
**Certificaciones de seguridad**: SOC 2 Type II y otras (detalles en trust.anthropic.com)
**Reporte de vulnerabilidades**: Programa de recompensas en HackerOne
**Restricciones de uso**:
  - Los tokens OAuth solo pueden usarse en Claude Code y Claude.ai
  - Los productos construidos encima deben autenticarse con API keys
  - Está prohibido enrutar peticiones usando credenciales Pro/Max de usuarios
```

---

## 4. Preguntas frecuentes

**P: Soy desarrollador independiente, ¿tengo que preocuparme por esto?**

R: Los términos de servicio siguen aplicándose, aunque lo más importante para ti son las restricciones de uso del token OAuth. No reutilices tus credenciales de inicio de sesión en herramientas propias ni en otros proyectos; aunque sea técnicamente posible, infringe los Términos de Servicio para Consumidores.

**P: ¿Cómo se activa ZDR?**

R: ZDR (Zero Data Retention) es una funcionalidad de nivel empresarial que requiere contactar al equipo de ventas de Anthropic para su activación. Se habilita a nivel de organización y no está disponible por defecto en cuentas individuales estándar.

**P: ¿Puedo usar el token OAuth de Claude Code en una herramienta propia?**

R: No. Los tokens OAuth son de uso exclusivo para Claude Code y Claude.ai; utilizarlos en otras herramientas (incluido el Agent SDK) constituye una infracción explícita de los términos. Para desarrollar productos debes usar claves de API.

**P: Al usar AWS Bedrock o Google Vertex, ¿los datos siguen pasando por Anthropic?**

R: Sí, las solicitudes de API de Claude Code terminan llegando a los servicios de Anthropic. Sin embargo, los términos comerciales aplicables se rigen por tu acuerdo con el proveedor de nube, en lugar de un contrato firmado directamente con Anthropic.

**P: ¿Cómo puedo reportar una vulnerabilidad de seguridad?**

R: Envíala a través de la página de [HackerOne](https://hackerone.com/anthropic-vdp) de Anthropic. No divulgues vulnerabilidades públicamente: usar el canal oficial te permite seguir el programa formal de recompensas por vulnerabilidades (bug bounty) y optar a una recompensa.

---

## 5. Resumen

El marco legal y de cumplimiento de Claude Code puede resumirse en tres ideas: dos conjuntos de términos para dos categorías de usuarios, cobertura automática bajo acuerdos comerciales existentes sin necesidad de firmar un contrato adicional, y la combinación BAA + ZDR para el cumplimiento en el sector salud. Aun así, la restricción que resulta más fácil pasar por alto —que los tokens OAuth solo pueden usarse en Claude Code y Claude.ai, y en ningún otro lugar— es precisamente la que conlleva el mayor riesgo de incumplimiento.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Extender Claude Code](/es/2026/03/03/ai-tools/official-docs/features-overview/)
- Siguiente: [Lectura a fondo de la documentación oficial: Scheduled Tasks - Ejecutar prompts de forma programada](/es/2026/03/27/ai-tools/official-docs/scheduled-tasks/)

---

*Artículo basado en la lectura a fondo de [Aspectos legales y cumplimiento](https://code.claude.com/docs/es/legal-and-compliance)*

*Última actualización: 2026-03-31*
