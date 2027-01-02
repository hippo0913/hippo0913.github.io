---
title: "Claude Code Hooks en pratique : notifications automatiques de fin de tâche"
date: 2026-03-25 15:30:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - Hooks et automatisation
categories:
  - Outils IA
series: claude-code
series_index: 30
description: "Mettre en place des notifications bureau et Feishu à la fin d'une tâche grâce aux Hooks de Claude Code, avec la configuration complète et les pièges rencontrés."
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo : Voici un retour d'expérience réel issu de ma configuration des Hooks de Claude Code. Pour passer d'un premier jet « qui fonctionne » à un outil vraiment agréable au quotidien, j'ai rencontré plusieurs pièges : j'espère que ce guide vous les évitera.

---

## 1. Pourquoi avoir besoin de cette fonctionnalité ?

Vous avez sûrement déjà vécu ce scénario :

- Vous confiez une tâche longue à Claude Code (par exemple réécrire 28 articles de blog).
- Vous partez faire autre chose pendant l'exécution...
- À votre retour, la tâche était terminée depuis longtemps, mais vous n'en saviez rien.

**Ce serait tellement plus pratique d'être prévenu automatiquement, non ?**

C'est précisément là que les Hooks entrent en jeu.

<!-- more -->

---

## 2. Résultat final

### Notification bureau

![Aperçu de la notification bureau](/img/claude-code/hooks-desktop-notify.webp)

Affiche un résumé du contenu de la tâche et le nombre d'appels d'outils.

### Notification Feishu

![Aperçu de la carte de notification Feishu](/img/claude-code/hooks-feishu-card.webp)

Format carte interactive, incluant :
- L'heure de fin
- Le nombre d'appels d'outils
- Un résumé du contenu de la tâche

---

## 3. Étapes de mise en place

### 3.1 Créer les scripts de notification

**Script de notification bureau** `.claude/hooks/notify.sh` :

```bash
#!/bin/bash
# Hook de notification bureau pour Claude Code

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# Extraire le dernier message utilisateur depuis la transcription
get_last_user_message() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep '"type":"user"' "$TRANSCRIPT_PATH" 2>/dev/null | \
      jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)' 2>/dev/null | \
      tail -1 | \
      jq -r '.message.content[0].text' 2>/dev/null | \
      cut -c1-80
  fi
}

# Compter le nombre d'appels d'outils
get_tool_count() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep -c '"type":"tool_use"' "$TRANSCRIPT_PATH" 2>/dev/null || echo "0"
  else
    echo "0"
  fi
}

LAST_MESSAGE=$(get_last_user_message)
if [ -z "$LAST_MESSAGE" ] || [ "$LAST_MESSAGE" = "null" ]; then
  LAST_MESSAGE="Tâche terminée"
fi

TOOL_COUNT=$(get_tool_count)

# Notification macOS
if command -v osascript &> /dev/null; then
  osascript -e "display notification \"$LAST_MESSAGE\nAppels d’outils : $TOOL_COUNT\" with title \"✅ Claude Code terminé\"" 2>/dev/null
fi

# Notification Linux (notify-send)
if command -v notify-send &> /dev/null; then
  notify-send "✅ Claude Code terminé" "$LAST_MESSAGE\nAppels d’outils : $TOOL_COUNT" 2>/dev/null
fi

exit 0
```

**Script de notification Feishu** `.claude/hooks/feishu-notify.sh` :

```bash
#!/bin/bash
# Hook de notification Feishu pour Claude Code

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# Lire le Webhook depuis une variable d'environnement (éviter de le coder en dur dans le dépôt)
WEBHOOK_URL="${FEISHU_WEBHOOK_URL:-}"
[ -z "$WEBHOOK_URL" ] && exit 0

# Extraire le message utilisateur et le nombre d'appels d'outils (réutilise les fonctions de notify.sh)
TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
LAST_MESSAGE="${LAST_MESSAGE:-Tâche terminée}"
TOOL_COUNT="${TOOL_COUNT:-0}"

# Construire le JSON avec jq pour éviter les erreurs dues aux guillemets ou sauts de ligne dans le message
PAYLOAD=$(jq -n \
  --arg ts "$TIMESTAMP" \
  --arg count "$TOOL_COUNT" \
  --arg msg "$LAST_MESSAGE" \
  '{
    msg_type: "interactive",
    card: {
      config: { wide_screen_mode: true },
      header: {
        title: { tag: "plain_text", content: "✅ Tâche Claude Code terminée" },
        template: "green"
      },
      elements: [
        {
          tag: "div",
          fields: [
            { is_short: true, text: { tag: "lark_md", content: ("**Heure**\n" + $ts) } },
            { is_short: true, text: { tag: "lark_md", content: ("**Appels d’outils**\n" + $count) } }
          ]
        },
        {
          tag: "div",
          text: { tag: "lark_md", content: ("**Contenu de la tâche**\n" + $msg) }
        }
      ]
    }
  }')

curl -s -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" > /dev/null 2>&1

exit 0
```

### 3.2 Configurer le Hook

Ajoutez la configuration suivante dans `.claude/settings.json` :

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

### 3.3 Obtenir l'URL du Webhook Feishu

1. Dans votre groupe Feishu, cliquez en haut à droite sur « Paramètres » → « Bots de groupe ».
2. Cliquez sur « Ajouter un bot » → sélectionnez « Bot personnalisé ».
3. Copiez l'URL du Webhook.

---

## 4. Pièges rencontrés

### Piège 1 : Stop vs SessionEnd

Au début, j'avais utilisé `SessionEnd`, avec ce résultat :
- La notification ne se déclenchait qu'à la fin de la session (sortie, `/clear`)
- Et non à chaque fin de tâche

**La bonne approche** : utilisez l'événement `Stop`, qui se déclenche dès que Claude termine sa réponse.

| Événement | Moment de déclenchement | Usage |
|-----------|-------------------------|-------|
| `Stop` | Claude termine sa réponse | ✅ Notification de fin de tâche |
| `SessionEnd` | Fin de session | Tâches de nettoyage (timeout de 1,5 s seulement) |

### Piège 2 : l'événement Stop ne possède pas de champ reason

Dans la documentation officielle, `SessionEnd` comporte un champ `reason`, mais pas `Stop`.

Au départ, j'ai essayé de lire `reason` depuis l'événement `Stop`, et j'obtenais systématiquement `unknown`.

**La bonne approche** : le format d'entrée de l'événement `Stop` est le suivant :

```json
{
  "hook_event_name": "Stop",
  "session_id": "xxx",
  "transcript_path": "/path/to/transcript.jsonl",
  "stop_hook_active": false
}
```

Il faut donc extraire le contenu de la tâche depuis `transcript_path`, plutôt que de chercher à lire `reason`.

### Piège 3 : les messages utilisateur dans le transcript ne sont pas tous des saisies humaines

Dans le fichier transcript, les enregistrements `type: "user"` englobent :
- Les vraies saisies de l'utilisateur
- Les résultats retournés par les outils (`tool_result`)
- Les messages automatiques de l'IDE (comme `<ide_opened_file>`)

**La bonne approche** : filtrez tout ce qui ne correspond pas à une vraie saisie utilisateur :

```bash
grep '"type":"user"' "$TRANSCRIPT_PATH" | \
  jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)'
```

### Piège 4 : le format des messages Feishu

Les bots Feishu prennent en charge deux formats de message :
- `text` : texte brut, simple mais peu esthétique
- `interactive` : format carte, bien plus lisible mais à la structure plus complexe

Mon premier essai de carte comportait une erreur de structure et le message n'était pas envoyé. J'ai fini par découvrir que `fields` dans `elements` doit être un tableau.

**Le bon format** :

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

### Piège 5 : redémarrer la session après avoir modifié la configuration d'un Hook

Il s'agit d'un mécanisme de sécurité officiel :
- Un instantané de la configuration des Hooks est capturé au démarrage de la session
- C'est cette version figée qui reste utilisée pendant toute la session
- Les modifications externes ne prennent pas effet immédiatement

**La bonne approche** : après avoir modifié la configuration d'un Hook, redémarrez la session ou exécutez `/hooks` pour confirmer la prise en compte.


### Piège 6 : Codes de sortie et garde-fou `stop_hook_active` (révision 2027-01)

Lorsque `Stop` et `PreToolUse` passent d'une simple notification à un véritable verrou qualité, deux règles de contrat sont essentielles :

1. **Rôle des codes de sortie** : `exit 0` autorise l'exécution ; `exit 2` **bloque l'action et renvoie `stderr` à Claude** afin qu'il corrige le problème ; tout autre code non nul reste non bloquant.
2. **Éviter les boucles `Stop`** : Si un hook `Stop` retourne `exit 2` en cas d'échec des tests, vérifiez d'abord `stop_hook_active` dans le JSON reçu sur stdin et quittez avec `exit 0` dès qu'il vaut `true`.
---

## 5. Astuces de débogage

### Tester le script manuellement

```bash
# Simuler l'entrée d'un événement Stop
echo '{"hook_event_name": "Stop", "transcript_path": "/path/to/transcript.jsonl"}' | \
  bash .claude/hooks/notify.sh
```

### Vérifier le Webhook Feishu

```bash
export FEISHU_WEBHOOK_URL="https://open.feishu.cn/open-apis/bot/v2/hook/votre-webhook"
curl -X POST "$FEISHU_WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{"msg_type":"text","content":{"text":"Message de test"}}'
```

Une réponse `{"StatusCode":0}` indique que l'envoi a réussi.

---

## 6. En résumé

Cette mise en pratique m'a permis de retenir trois enseignements majeurs :

1. **Les Hooks sont contraignants** : Claude peut « oublier » une règle écrite dans `CLAUDE.md`, alors qu'un Hook s'exécute systématiquement à 100 %.
2. **La documentation officielle mérite une lecture attentive** : la différence entre `Stop` et `SessionEnd`, ainsi que le format des entrées, y sont expliqués très clairement.
3. **Le débogage demande de la patience** : le format du transcript est complexe et nécessite de vérifier la sortie étape par étape.

---

## Articles connexes

- [Lecture approfondie de la doc officielle : Référence des Hooks](/fr/2026/03/27/ai-tools/official-docs/hooks/) — Analyse complète de la documentation officielle sur les Hooks
- [Bien utiliser Claude Code : synthèse de mes meilleures pratiques](/fr/2026/03/12/ai-tools/claude-code-best-practice/) — Mon retour d'expérience personnel sur le terrain

---

*Dernière mise à jour : 2027-01-02*

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Précédent : [Aide-mémoire CLI Claude Code](/fr/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)
- Suivant : [Claude Code Subagent en pratique : réécrire 20 articles de blog en parallèle](/fr/2026/03/25/ai-tools/claude-code-subagent-practice/)
