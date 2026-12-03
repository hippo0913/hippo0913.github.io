---
title: "Guide d'installation et de configuration de vimplus sur Ubuntu"
date: 2026-04-01 15:30:00
updated: 2026-11-30 21:35:00
tags:
  - Environnement Linux
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 6
description: "Mettre en place et personnaliser un environnement de développement Vim C/C++ basé sur vimplus sous Ubuntu : remplacer YCM par coc.nvim + clangd, intégrer markdown-preview.nvim et glow, avec installation des dépendances, configuration personnalisée, pièges rencontrés et liste de vérification."
cover: /img/covers/linux-tools.webp
---

> hippo : Vous voulez coder en C/C++ avec Vim sans assembler toute une pile de plugins à partir de zéro ? J'utilise `vimplus` comme base, je remplace le moteur de complétion par l'ensemble plus léger `coc.nvim + clangd`, et j'ajoute l'aperçu Markdown au passage. Cet article détaille l'intégralité de la procédure d'installation et d'adaptation.

---

## 1. De quoi s'agit-il ?

[vimplus](https://github.com/chxuan/vimplus) est un framework de configuration clé en main pour Vim orienté C/C++, développé par chxuan. Il préinstalle des plugins essentiels comme NERDTree (explorateur d'arborescence de fichiers), LeaderF (recherche floue) et Tagbar (plan des symboles).

> **Remarque (différences par rapport à la version amont)** : le dépôt amont `chxuan/vimplus` n'est plus activement maintenu depuis longtemps. Son **moteur de complétion par défaut est YouCompleteMe (YCM)** et il n'intègre ni `coc.nvim` ni plugin d'aperçu Markdown. L'approche suivie dans cet article consiste à **réutiliser la structure de base et les raccourcis clavier de vimplus**, puis à y greffer **`coc.nvim` + `clangd`** ainsi que **`markdown-preview.nvim` + `glow`** via `~/.vimrc.custom.plugins` et `~/.vimrc.custom.config`, afin d'éviter la cascade de problèmes de dépendances liée à la compilation de YCM sur les versions récentes d'Ubuntu.

Cet article couvre tout le parcours : installation des dépendances, récupération du framework, configuration personnalisée des plugins et vérification finale, en documentant également les pièges rencontrés en pratique et leurs solutions.

<!-- more -->

---

## 2. Installer les dépendances système

Commencez par installer les dépendances de base indispensables au fonctionnement de vimplus et de ses plugins :

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim terminator
```

Rôle de chaque paquet :

| Paquet | Rôle |
|---|---|
| build-essential | Chaîne de compilation (gcc, make, etc.), nécessaire pour compiler certains plugins Vim en local |
| cmake | Système de build, requis pour les projets C/C++ et certains plugins Vim à compiler localement |
| python3-dev | Fichiers d'en-tête de développement Python, exigés lors de la compilation de certains plugins |
| fontconfig | Outil de gestion des polices, utilisé pour rafraîchir le cache après l'installation d'une Nerd Font |
| universal-ctags | Moteur d'indexation de symboles de code, utilisé par tagbar pour générer la liste des fonctions et variables |
| ack-grep | Outil de recherche dans le code, invoqué par LeaderF et d'autres plugins pour la recherche à l'échelle du projet |
| git | Gestionnaire de versions, utilisé par vimplus pour gérer les plugins |
| vim | L'éditeur lui-même |
| terminator | Émulateur de terminal (facultatif, mais recommandé pour remplacer le terminal par défaut) |

---

## 3. Installer Node.js, yarn, clangd et glow

Plusieurs plugins clés de vimplus reposent sur des dépendances d'exécution supplémentaires :

```bash
# 安装 Node.js v22 LTS（通过 NodeSource）
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 安装 yarn（markdown-preview.nvim 插件依赖它构建）
sudo npm install -g yarn

# 安装 clangd（C/C++ 语言服务器，提供智能补全、跳转、诊断）
sudo apt install -y clangd

# 安装 glow（终端 Markdown 渲染器，,mp 和 ,mv 快捷键依赖）
sudo snap install glow
```

Vérifiez ensuite les versions installées :

```bash
node --version    # 应该是 v22.x
yarn --version    # 1.x 或 4.x 均可
clangd --version  # 任意版本即可
glow --version    # 任意版本即可
```

---

## 4. Installer vimplus

### 4.1 Lancer le script d'installation en une commande

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

Le script d'installation effectue automatiquement les opérations suivantes :
- Crée la configuration des plugins dans le répertoire `~/.vimplus`
- Crée un lien symbolique `~/.vimrc` pointant vers `~/.vimplus/.vimrc`
- Génère deux fichiers de configuration personnalisés : `.vimrc.custom.config` et `.vimrc.custom.plugins`

Une fois le script terminé, l'ossature de gestion des plugins Vim est en place. Il reste à installer les plugins eux-mêmes.

### 4.2 Déclarer coc.nvim et le plugin d'aperçu Markdown dans la configuration personnalisée

La version d'origine de `vimplus` n'inclut ni `coc.nvim` ni `markdown-preview.nvim` ; il faut donc les déclarer explicitement dans le fichier personnalisé généré par le script d'installation :

```vim
" 追加到 ~/.vimrc.custom.plugins
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
```

Si vous ne souhaitez pas utiliser YouCompleteMe fourni par défaut (et éviter une compilation C++ locale chronophage), vous pouvez le désactiver dans `~/.vimrc.custom.plugins` à l'aide de `UnPlug 'ycm-core/YouCompleteMe'` (ou commenter directement la ligne YCM dans `~/.vimplus/.vimrc`).

Profitez-en pour associer dans `~/.vimrc.custom.config` les raccourcis `,mp` (aperçu dans le navigateur), `,mv` (rendu dans le terminal avec `glow`) ainsi que les raccourcis de navigation de `coc.nvim` :

```vim
" 追加到 ~/.vimrc.custom.config
" coc.nvim 常用跳转（gd 跳转定义、gr 查看引用）
nmap <silent> gd <Plug>(coc-definition)
nmap <silent> gr <Plug>(coc-references)

" Markdown 预览快捷键（默认 leader 为逗号 ,）
nnoremap <leader>mp :MarkdownPreview<CR>
nnoremap <leader>mv :!glow %<CR>
```

### 4.3 Installer les plugins Vim

```bash
# 批量安装所有插件
vim -c "PlugInstall" -c "q" -c "q"
```

Cette commande ouvre Vim, lance automatiquement `:PlugInstall` pour installer l'ensemble des plugins déclarés dans `.vimrc` et `.vimrc.custom.plugins`, puis quitte automatiquement une fois l'installation terminée.

### 4.4 Installer une Nerd Font

vimplus s'appuie sur une Nerd Font (une police à chasse fixe enrichie d'icônes de développement). Installez-la dans le répertoire des polices de l'utilisateur :

```bash
# 安装 Nerd Font 到用户字体目录
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

Ensuite, sélectionnez la police `Droid Sans Mono Nerd Font` dans les préférences de votre terminal, faute de quoi les icônes de l'arborescence de fichiers et de la barre d'état s'afficheront sous forme de carrés.

---

## 5. Configurer coc.nvim

[coc.nvim](https://github.com/neoclide/coc.nvim) est un client LSP pour Vim (Language Server Protocol, un protocole standard permettant à un éditeur de communiquer avec un serveur de langage). Associé à clangd, il fournit l'autocomplétion intelligente, l'accès à la définition et les diagnostics en temps réel pour C/C++.

Créez d'abord le fichier de configuration de coc (si le script d'installation ne l'a pas généré automatiquement) :

```bash
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

Installez ensuite l'extension `coc-clangd` dans Vim (l'option `-sync` garantit que Vim attend la fin de l'installation avant de quitter) :

```bash
# 打开任意文件，同步安装 coc-clangd 后退出
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

Une fois l'installation terminée, ouvrez un fichier C/C++ pour vérifier que clangd fonctionne correctement :

```bash
vim test.c
# 在 Vim 中输入 :CocInfo 查看 coc 状态
# 输入 :CocCommand clangd.workspace.diagnostic 检查 clangd 连接
```

---

## 6. Pièges rencontrés et solutions

### 6.1 Erreur yarn lors de l'installation de markdown-preview.nvim

Lorsque `PlugInstall` installe markdown-preview.nvim, il est très fréquent de rencontrer une erreur de ce type :

```text
yarn install v1.22.x
error An unexpected error occurred
```

Ce plugin doit en effet être construit manuellement avec yarn après son installation. Solution :

```bash
# 手动进入插件目录执行 yarn install
cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
```

Une fois le build terminé, le raccourci `,mp` (ou la commande `:MarkdownPreview` dans Vim) permet d'afficher l'aperçu d'un fichier Markdown dans le navigateur.

### 6.2 La police ne s'applique pas

Vous avez installé la Nerd Font et l'avez sélectionnée dans les paramètres du terminal, mais les icônes restent des carrés ? Vérifiez deux points :

1. La commande `fc-cache -vf ~/.local/share/fonts` a bien été exécutée (rafraîchissement du cache des polices).
2. **Fermez complètement le terminal puis rouvrez-le** (le terminal charge les polices au démarrage ; un changement en cours de session ne prend pas effet immédiatement).

---

## 7. Liste de vérification

Une fois l'installation terminée, ouvrez un fichier C/C++ et contrôlez chaque fonctionnalité :

| Fonctionnalité | Raccourci / commande | Résultat attendu |
|---|---|---|
| Arborescence de fichiers | `,n` | Ouvre l'explorateur NERDTree sur la gauche |
| Recherche floue de fichiers | `,f` | Ouvre la fenêtre de recherche de fichiers LeaderF |
| Complétion de code | Déclenchée automatiquement à la saisie | Affiche le menu de complétion avec les fonctions et variables proposées |
| Aller à la définition | `gd` | Place le curseur sur la définition de la fonction ou de la variable |
| Afficher les références | `gr` | Liste toutes les références du symbole courant |
| Diagnostics en temps réel | Ouvrir un fichier contenant une erreur | Affiche un soulignement ondulé rouge à l'emplacement de l'erreur |
| Tagbar | `,t` | Ouvre la liste des symboles du code à droite (fonctions, variables, macros) |
| Aperçu Markdown | `,mp` | Ouvre l'aperçu Markdown en direct dans le navigateur |
| Markdown dans le terminal | `,mv` | Affiche le rendu Markdown dans le terminal via glow |
| Édition multi-curseurs | `Ctrl+n` pour sélectionner → `c` pour modifier | Permet d'éditer simultanément avec plusieurs curseurs |

Si toutes ces fonctionnalités répondent comme prévu, votre environnement de développement est prêt.

---

## 8. Ajouter d'autres langages

Pour prendre en charge d'autres langages, il suffit d'installer l'extension coc correspondante :

| Extension | Langage | Commande d'installation |
|---|---|---|
| coc-pyright | Python | `:CocInstall coc-pyright` |
| coc-json | JSON | `:CocInstall coc-json` |
| coc-html | HTML | `:CocInstall coc-html` |
| coc-css | CSS | `:CocInstall coc-css` |
| coc-sh | Bash | `:CocInstall coc-sh` |

---

## 9. Sauvegarde et migration

Une fois la configuration finalisée, il est conseillé de sauvegarder les fichiers suivants afin de pouvoir la restaurer rapidement sur une nouvelle machine :

```bash
# 打包 vimplus 主目录
tar czf vimplus-backup.tar.gz -C ~ .vimplus

# 备份自定义配置和 coc 配置
cp ~/.vimrc.custom.config ~/vimplus-custom-config.backup
cp ~/.vimrc.custom.plugins ~/vimplus-custom-plugins.backup
cp ~/.vim/coc-settings.json ~/coc-settings.backup
```

Pour restaurer l'environnement, décompressez l'archive et recréez les liens symboliques :

```bash
tar xzf vimplus-backup.tar.gz -C ~
rm -f ~/.vimrc && ln -s ~/.vimplus/.vimrc ~/.vimrc
cp ~/vimplus-custom-plugins.backup ~/.vimrc.custom.plugins
cp ~/vimplus-custom-config.backup ~/.vimrc.custom.config
mkdir -p ~/.vim
ln -sf ~/.vimplus/colors ~/.vim/colors
ln -sf ~/.vimplus/ftplugin ~/.vim/ftplugin
ln -sf ~/.vimplus/autoload ~/.vim/autoload
cp ~/coc-settings.backup ~/.vim/coc-settings.json
vim -c "PlugInstall" -c "q" -c "q"
```

---

*Dernière mise à jour : 2026-11-30*
