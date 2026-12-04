---
title: "Construire un backend Go de zéro avec Claude Code"
date: 2026-04-07 12:00:00
updated: 2026-11-30 21:35:00
tags:
  - Claude Code
  - Ingénierie
categories:
  - Outils IA
series: claude-code-advanced
series_index: 7
description: "Démonstration complète de construction d'un backend Go 1.22 + Gin + GORM avec Claude Code : de la rédaction de CLAUDE.md au squelette en couches, aux API CRUD, aux middlewares JWT et aux tests d'intégration locaux, en détaillant à chaque étape ce que l'IA apporte et où l'humain doit intervenir."
cover: /img/covers/claude-practice.webp
---

Les articles précédents portaient sur les pièges rencontrés et les bonnes pratiques. Celui-ci les relie à travers une démonstration complète de workflow sur un backend Go.

La stack retenue est **Go 1.22 + Gin + PostgreSQL + GORM**, avec pour objectif de faire tourner le premier squelette fonctionnel d'un backend de gestion d'équipements IoT : **architecture en couches, modèles de données, API CRUD Device, middlewares JWT et de journalisation, ainsi que les tests d'intégration locaux** (les fonctionnalités métier complexes comme le push temps réel ou le moteur de règles d'alerte sont réservées aux itérations suivantes, sans encombrer l'échafaudage initial). Voici le déroulé étape par étape : comment formuler le prompt, les extraits de code clés, les endroits où des pièges imposent une intervention humaine et les tâches sur lesquelles Claude ne peut pas aider.

<!-- more -->

---

## Étape 0 : Rédiger CLAUDE.md

Avant d'écrire la moindre ligne de code, j'ai d'abord demandé à Claude de générer une première ébauche de `CLAUDE.md`, que j'ai ensuite ajustée manuellement.

**Mauvais exemple de CLAUDE.md** (trop vague, Claude vous posera sans cesse des questions) :

```markdown
# Projet
Projet backend Go, écris du bon code.
```

**Bon exemple de CLAUDE.md** (concret et directement exploitable) :

```markdown
# Informations projet
- Langage : Go 1.22
- Framework : Gin
- Base de données : PostgreSQL (GORM)
- Architecture : en couches handler / service / repository / model

# Conventions de code
- Gestion des erreurs : utiliser les types d'erreur personnalisés d'internal/errors
- Logs : utiliser internal/logger, ne pas appeler fmt.Println directement
- Nommage : conventions Go standard, XxxHandler pour handler, XxxService pour service

# Points d'attention
- Toutes les routes API doivent passer par le middleware auth
- Les accès BDD passent par la couche repository, le handler n'appelle jamais GORM
- Lire la configuration depuis les variables d'environnement, ne rien coder en dur
```

La différence est simple : une consigne vague comme « écris du bon code » ne sert à rien, alors qu'une règle précise comme « toutes les API doivent passer par le middleware auth » encadre réellement le comportement de Claude. Ce fichier `CLAUDE.md` m'a pris 10 minutes, mais il m'a évité des allers-retours à chacune des étapes suivantes.

---

## Étape 1 : Squelette du projet

**Mon prompt** :

> Initialise un projet backend Go avec le framework Gin. Organise-le en couches handler / service / repository / model. Crée le point d'entrée main.go et l'arborescence de base.

Claude a généré l'arborescence complète ainsi que les fichiers de configuration :

```text
l4_cloud/
├── cmd/server/main.go
├── internal/
│   ├── handler/
│   ├── service/
│   ├── repository/
│   ├── model/
│   ├── middleware/
│   └── errors/
├── config/
│   └── config.go
├── Makefile
├── go.mod
└── .env.example
```

Le `Makefile` a également été généré dans la foulée :

```makefile
.PHONY: build run test clean

build:
	go build -o bin/server ./cmd/server

run:
	go run ./cmd/server

test:
	go test ./... -v

clean:
	rm -rf bin/
```

**Mes ajustements** : j'ai conservé la structure Go standard `cmd/server/main.go` (en cohérence avec le `Makefile` ci-dessus) et j'en ai profité pour ajouter dans `.env.example` la chaîne de connexion à la base de données ainsi que le placeholder `JWT_SECRET` qui manquaient.

**Temps passé** : 5 minutes (au moins 30 minutes entièrement à la main)

---

## Étape 2 : Modèles de données

**Mon prompt** :

> Définis les modèles de données suivants : Device (équipement, avec les champs name, type, status) et SensorData (données de capteur, avec device_id, temperature, humidity, timestamp). Utilise les conventions GORM standard et respecte l'architecture en couches décrite dans CLAUDE.md.

Modèle `Device` après ajustement :

```go
// internal/model/device.go
package model

import "gorm.io/gorm"

type DeviceStatus string

const (
    DeviceStatusOnline  DeviceStatus = "online"
    DeviceStatusOffline DeviceStatus = "offline"
    DeviceStatusAlarm   DeviceStatus = "alarm"
)

func (s DeviceStatus) IsValid() bool {
    switch s {
    case DeviceStatusOnline, DeviceStatusOffline, DeviceStatusAlarm:
        return true
    default:
        return false
    }
}

type Device struct {
    gorm.Model
    Name   string       `json:"name" gorm:"not null"`
    Type   string       `json:"type" gorm:"not null"`
    Status DeviceStatus `json:"status" gorm:"type:varchar(20);default:'offline'"`
}
```

**Piège n° 1 : le type du champ Status.** Claude avait d'abord typé `Status` comme un simple `string`, ce qui compile mais n'offre aucune contrainte de type. Je l'ai remplacé par un type énuméré dédié `DeviceStatus` accompagné d'une méthode `IsValid()`, puis j'ai validé la valeur dans la couche `service` afin d'empêcher l'écriture de chaînes arbitraires.

**Piège n° 2 : doublon sur le champ timestamp de SensorData.** `gorm.Model` embarque déjà `CreatedAt`, tandis que `SensorData` demande côté métier un horodatage de collecte distinct. Le champ `Timestamp` généré automatiquement par Claude chevauchait sémantiquement `CreatedAt` ; j'ai donc retiré `Timestamp` pour réutiliser l'horodatage fourni par `gorm.Model` :

```go
// internal/model/sensor_data.go
package model

import "gorm.io/gorm"

type SensorData struct {
    gorm.Model
    DeviceID    uint    `json:"device_id" gorm:"index;not null"`
    Temperature float64 `json:"temperature"`
    Humidity    float64 `json:"humidity"`
}
```

**Temps passé** : 10 minutes (ajustements inclus)

---

## Étape 3 : API CRUD

**Mon prompt** :

> Implémente l'API CRUD complète pour le modèle Device. Exigences :
> 1. Respecter les couches handler / service / repository
> 2. Utiliser un groupe de routes Gin avec le middleware auth (un middleware fictif suffit dans un premier temps)
> 3. Uniformiser les réponses d'erreur au format `{ "code": 40001, "message": "xxx" }`
> 4. Écrire des tests unitaires en mockant la couche repository

À cette étape, Claude a généré environ 400 lignes de code, avec une séparation des couches propre. Extraits clés :

**Couche Handler** (endpoint de liste) :

```go
// internal/handler/device.go
func (h *DeviceHandler) List(c *gin.Context) {
    page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
    pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))

    devices, total, err := h.service.List(page, pageSize)
    if err != nil {
        errors.Respond(c, errors.ErrInternal)
        return
    }

    c.JSON(http.StatusOK, gin.H{
        "data":  devices,
        "total": total,
        "page":  page,
    })
}
```

**Format d'erreur unifié** :

```go
// internal/errors/errors.go
package errors

import (
    "net/http"

    "github.com/gin-gonic/gin"
)

type AppError struct {
    HTTPStatus int    `json:"-"`
    Code       int    `json:"code"`
    Message    string `json:"message"`
}

func Respond(c *gin.Context, err *AppError) {
    status := err.HTTPStatus
    if status == 0 {
        status = http.StatusInternalServerError
    }
    c.JSON(status, err)
}

var (
    ErrBadRequest = &AppError{HTTPStatus: http.StatusBadRequest, Code: 40001, Message: "Paramètres de requête invalides"}
    ErrNotFound   = &AppError{HTTPStatus: http.StatusNotFound, Code: 40401, Message: "Ressource introuvable"}
    ErrInternal   = &AppError{HTTPStatus: http.StatusInternalServerError, Code: 50001, Message: "Erreur interne du serveur"}
)
```

**Modification n° 1 : ne pas coder en dur le statut HTTP 400.** Dans la première version, `Respond()` renvoyait systématiquement `http.StatusBadRequest`, si bien que `ErrNotFound` et `ErrInternal` répondaient eux aussi en HTTP 400. En ajoutant à `AppError` un champ `HTTPStatus` exclu de la sérialisation JSON, chaque code métier correspond désormais au bon code de statut HTTP.

**Modification n° 2 : valeur par défaut de pagination et contrôle des bornes.** Claude avait mis la valeur par défaut de `page` à `0`, ce qui est contre-intuitif et laisse passer des valeurs négatives directement jusqu'à la requête en base de données. Je l'ai passée à `1` par défaut avec un garde-fou sur les bornes :

```go
page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
if page < 1 {
    page = 1
}
if pageSize < 1 || pageSize > 100 {
    pageSize = 20
}
```

**Code de test** (mock du repository, avec protection contre le dépassement d'indice en pagination afin d'éviter un panic de slice lorsque `start > len(m.devices)`) :

```go
// internal/handler/device_test.go
type mockRepo struct {
    devices []model.Device
}

func (m *mockRepo) List(page, pageSize int) ([]model.Device, int64, error) {
    total := int64(len(m.devices))
    start := (page - 1) * pageSize
    if start < 0 {
        start = 0
    }
    if start >= len(m.devices) {
        return []model.Device{}, total, nil
    }
    end := start + pageSize
    if end > len(m.devices) {
        end = len(m.devices)
    }
    return m.devices[start:end], total, nil
}
```

**Temps passé** : 15 minutes (au moins 2 heures entièrement à la main)

---

## Étape 4 : Middlewares

**Mon prompt** :

> Écris deux middlewares :
> 1. Middleware auth : extraire le Bearer token depuis l'en-tête HTTP, vérifier le JWT et injecter les informations utilisateur dans le context
> 2. Middleware de journalisation : enregistrer la méthode, le chemin, la durée et le code de statut de chaque requête
> Respecte le style du code existant.

Middleware `auth` généré par Claude :

```go
// internal/middleware/auth.go
func AuthMiddleware(jwtSecret string) gin.HandlerFunc {
    return func(c *gin.Context) {
        authHeader := c.GetHeader("Authorization")
        if authHeader == "" {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "Informations d'authentification manquantes",
            })
            return
        }

        tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
        claims, err := parseToken(tokenStr, jwtSecret)
        if err != nil {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "Token invalide ou expiré",
            })
            return
        }

        c.Set("userID", claims.UserID)
        c.Next()
    }
}
```

**Piège : secret codé en dur.** Au départ, Claude avait défini `jwtSecret` comme constante directement dans le fichier. Je l'ai modifié pour qu'il soit injecté depuis la configuration (en paramètre de fonction), celle-ci étant lue depuis les variables d'environnement :

```go
// config/config.go
type Config struct {
    JWTSecret  string `env:"JWT_SECRET" required:"true"`
    DBHost     string `env:"DB_HOST" default:"localhost"`
    DBPort     string `env:"DB_PORT" default:"5432"`
    DBName     string `env:"DB_NAME" default:"l4_cloud"`
}
```

Aucun souci côté middleware de journalisation : Claude a directement réutilisé le package `internal/logger` déjà présent dans le projet, avec un format de sortie homogène :

```go
// internal/middleware/logger.go
func LoggerMiddleware() gin.HandlerFunc {
    return func(c *gin.Context) {
        start := time.Now()
        c.Next()
        logger.Info("%s %s %d %v",
            c.Request.Method,
            c.Request.URL.Path,
            c.Writer.Status(),
            time.Since(start),
        )
    }
}
```

**Temps passé** : 10 minutes

---

## Étape 5 : Intégration et tests locaux

À ce stade, l'aide de Claude reste limitée, car il faut faire tourner les vrais services et la base de données.

**Démarrer PostgreSQL** :

```bash
docker run -d --name l4-postgres \
  -e POSTGRES_PASSWORD=secret \
  -e POSTGRES_DB=l4_cloud \
  -p 5432:5432 \
  postgres:16
```

**Lancer les tests** :

```bash
make test
# === RUN   TestListDevices
# --- PASS: TestListDevices (0.00s)
# === RUN   TestCreateDevice
# --- PASS: TestCreateDevice (0.00s)
# ok      l4_cloud/internal/handler   0.012s
```

**Tester avec curl** :

```bash
# Créer un appareil
curl -X POST http://localhost:8080/api/v1/devices \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"sensor-01","type":"temperature"}'

# Lister les appareils
curl http://localhost:8080/api/v1/devices?page=1&page_size=10 \
  -H "Authorization: Bearer <token>"
```

**Piège : faute de frappe dans un tag JSON.** Lors du premier test d'intégration, l'API a renvoyé `{"devie_id": 1}` au lieu de `device_id`, parce que la struct `SensorData` générée initialement contenait le tag JSON `` `json:"devie_id"` `` (la version présentée à l'étape 2 ci-dessus est déjà corrigée). Ce genre de typo passe facilement inaperçu à la relecture, mais un simple appel `curl` le révèle immédiatement.

**Piège : confondre absence d'enregistrement et erreur de base de données.** Lors de la récupération d'un équipement par identifiant, renvoyer un 404 pour tout `err != nil` masque les vraies pannes de connexion à la base ; à l'inverse, si certaines branches du repository renvoient `(nil, nil)`, la sérialisation directe posera également problème. J'ai donc explicitement distingué `gorm.ErrRecordNotFound` des erreurs internes, avec une vérification de secours `device == nil` :

```go
device, err := h.service.GetByID(id)
if err != nil {
    if stderrors.Is(err, gorm.ErrRecordNotFound) {
        errors.Respond(c, errors.ErrNotFound)
        return
    }
    errors.Respond(c, errors.ErrInternal)
    return
}
if device == nil {
    errors.Respond(c, errors.ErrNotFound)
    return
}
```

**Temps passé** : 30 minutes

---

## Comparaison des temps

| Étape | Estimation à la main | Avec Claude Code | Gain |
|---|---|---|---|
| Squelette du projet | 30 min | 5 min | 83 % |
| Modèles de données | 20 min | 10 min | 50 % |
| API CRUD | 2 h | 15 min | 87 % |
| Middlewares | 1 h | 10 min | 83 % |
| Intégration et tests locaux | 1 h | 30 min | 50 % |
| **Total** | **~5 h** | **~1 h 10 min** | **~76 %** |

Le gain le plus spectaculaire concerne l'API CRUD : pour ce type de code aux motifs bien établis et à la séparation en couches claire, Claude produit presque du premier coup un résultat juste. Les modèles de données et l'intégration affichent le pourcentage d'économie le plus faible, car ils exigent vos arbitrages métier et une vérification sur l'environnement réel.

---

## Là où Claude ne peut pas vous aider

Franchement, pour les points ci-dessous, je fais presque tout moi-même. J'en ai tiré un cadre de décision simple :

**Ce que Claude sait bien faire** (motifs clairs, déductibles de `CLAUDE.md`) :
- Code suivant un pattern établi (CRUD, middlewares, chargement de configuration)
- Squelette de projet et arborescence de répertoires
- Tests unitaires et mocks
- Correction de bugs identifiés (il suffit de lui coller le message d'erreur)

**Là où Claude ne peut pas vous aider** (contexte métier ou validation d'environnement requis) :

| Domaine | Pourquoi il ne peut pas aider | Votre parade |
|---|---|---|
| Conception d'architecture | Les choix dépendent de la taille du métier, des compétences de l'équipe et des contraintes d'exploitation | Décidez vous-même, puis faites implémenter par Claude |
| Seuils métier | Il ne peut pas deviner « au bout de combien de temps hors ligne un équipement passe en anomalie » | Définissez les règles, laissez Claude écrire la logique de détection |
| Configuration de déploiement | Docker Compose et Nginx doivent être validés sur un environnement réel | Écrivez et déboguez vous-même |
| Revue d'architecture du code | Juger que « ce service porte trop de responsabilités » relève d'une appréciation d'ingénierie | Faites la revue vous-même, Claude ne le repérera pas |

**Critère simple** : si votre décision suppose de savoir « combien d'équipements l'entreprise gère », « quel est le débit approximatif en QPS » ou « qui est responsable de quoi dans l'équipe », alors Claude ne pourra pas trancher. Si elle ne dépend que de « quel framework utiliser », « comment organiser les couches » ou « quelles conventions de nommage suivre », un fichier `CLAUDE.md` bien rédigé suffit.

---

## Retours d'expérience clés

**1. CLAUDE.md représente les 10 minutes les plus rentables du projet.** Plus il est concret, moins vous paierez en coût de communication à chaque étape suivante. « Écris du bon code » ne sert à rien ; « le handler n'appelle jamais GORM directement » est une vraie consigne exploitable.

**2. Une architecture en couches se prête naturellement à l'assistance IA.** Chaque couche ayant une responsabilité nette, les prompts deviennent limpides : « ajoute un champ à la couche model », « gère la pagination dans le handler ». Sur du code spaghetti, Claude ne saura pas non plus par où commencer.

**3. Concentrez votre relecture sur la logique métier ; côté syntaxe, vous pouvez globalement lui faire confiance.** Claude fait très rarement d'erreurs de syntaxe, mais les cas limites métier (pagination qui commence à 0 ou à 1, gestion d'un pointeur nul) exigent votre vigilance. Prenez l'habitude : laissez-le écrire, puis passez un coup de `curl`.

---

## Navigation dans la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article précédent : [Ma SOP quotidienne avec Claude Code : procédure opérationnelle standard](/fr/2026/04/07/ai-tools/claude-code-mindset-daily-sop/)
- Article suivant : [Mon workflow complet de blogging avec Claude Code](/fr/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
