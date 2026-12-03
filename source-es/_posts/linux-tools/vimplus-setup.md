---
title: "Guía de instalación y configuración de vimplus en Ubuntu"
date: 2026-04-01 15:30:00
updated: 2026-11-30 21:35:00
tags:
  - Entorno Linux
categories:
  - Herramientas Linux
series: ubuntu-gnome
series_index: 6
description: "Cómo configurar y adaptar un entorno de desarrollo C/C++ en Vim sobre Ubuntu a partir de vimplus: reemplaza el YCM predeterminado por coc.nvim + clangd, integra markdown-preview.nvim y glow, con instalación de dependencias, configuración personalizada, problemas reales y lista de verificación."
cover: /img/covers/linux-tools.webp
---

> hippo: ¿Quieres programar en C/C++ con Vim sin tener que configurar un conjunto de plugins desde cero? En mi caso tomo `vimplus` como base, reemplazo el motor de autocompletado por uno más ligero (`coc.nvim + clangd`) y, de paso, añado vista previa de Markdown. En esta guía documento el proceso completo de instalación y adaptación.

---

## 1. ¿Qué es esto?

[vimplus](https://github.com/chxuan/vimplus) es un framework de configuración rápida de Vim para C/C++ desarrollado por chxuan, que viene preinstalado con plugins básicos como NERDTree (explorador en árbol de archivos), LeaderF (búsqueda difusa) y Tagbar (esquema de símbolos).

> **Nota (diferencias con la versión original)**: El repositorio original `chxuan/vimplus` lleva tiempo sin mantenimiento activo y su **motor de autocompletado predeterminado es YouCompleteMe (YCM)**; no incluye `coc.nvim` ni plugins de vista previa de Markdown de fábrica. El enfoque de esta guía consiste en **aprovechar la estructura base y los atajos de teclado de vimplus** e integrar **`coc.nvim` + `clangd`** y **`markdown-preview.nvim` + `glow`** mediante `~/.vimrc.custom.plugins` y `~/.vimrc.custom.config`, evitando así los numerosos problemas de dependencias al compilar YCM en versiones recientes de Ubuntu.

Esta guía cubre todo el proceso, desde la instalación de dependencias, la descarga del framework y la configuración de plugins personalizados hasta la verificación final, además de documentar los problemas reales encontrados en el uso diario y sus soluciones.

<!-- more -->

---

## 2. Instalar las dependencias del sistema

Primero instala las dependencias base necesarias para que vimplus y sus plugins funcionen correctamente:

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim terminator
```

A continuación se detalla el propósito de cada paquete:

| Paquete | Propósito |
|---|---|
| build-essential | Cadena de herramientas de compilación (gcc, make, etc.), necesaria para compilar localmente algunos plugins de Vim |
| cmake | Sistema de compilación requerido por proyectos C/C++ y por algunos plugins de Vim que necesitan compilación local |
| python3-dev | Archivos de cabecera de desarrollo de Python, necesarios para compilar ciertos plugins |
| fontconfig | Herramienta de gestión de fuentes, necesaria para actualizar la caché tras instalar Nerd Font |
| universal-ctags | Motor de indexación de símbolos de código, requerido por el plugin tagbar para generar listas de funciones y variables |
| ack-grep | Herramienta de búsqueda en código utilizada por plugins como LeaderF para búsquedas a nivel de proyecto |
| git | Control de versiones; los plugins de vimplus se gestionan mediante git |
| vim | El editor en sí |
| terminator | Emulador de terminal (opcional, pero recomendado para sustituir la terminal predeterminada) |

---

## 3. Instalar Node.js, yarn, clangd y glow

Algunos plugins clave de vimplus requieren dependencias adicionales en tiempo de ejecución:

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

Una vez instalados, verifica las versiones:

```bash
node --version    # 应该是 v22.x
yarn --version    # 1.x 或 4.x 均可
clangd --version  # 任意版本即可
glow --version    # 任意版本即可
```

---

## 4. Instalar vimplus

### 4.1 Ejecutar el script de instalación

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

El script de instalación realiza automáticamente las siguientes tareas:
- Crea la configuración de plugins dentro del directorio `~/.vimplus`
- Crea un enlace simbólico `~/.vimrc` que apunta a `~/.vimplus/.vimrc`
- Genera los dos archivos de configuración personalizada: `.vimrc.custom.config` y `.vimrc.custom.plugins`

Una vez finalizado el script, el gestor de plugins de Vim quedará listo. El siguiente paso es instalar los propios plugins.

### 4.2 Declarar coc.nvim y los plugins de vista previa de Markdown en la configuración personalizada

La versión original de `vimplus` no incluye `coc.nvim` ni `markdown-preview.nvim`, por lo que es necesario declararlos explícitamente en el archivo personalizado generado por el script de instalación:

```vim
" 追加到 ~/.vimrc.custom.plugins
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
```

Si no deseas usar el YouCompleteMe incluido por defecto (y así evitar su lenta compilación local en C++), puedes desactivarlo en `~/.vimrc.custom.plugins` con `UnPlug 'ycm-core/YouCompleteMe'` (o comentar directamente la línea de YCM en `~/.vimplus/.vimrc`).

De paso, configura en `~/.vimrc.custom.config` los atajos `,mp` (vista previa en navegador), `,mv` (renderizado con `glow` en terminal) y los atajos de navegación de `coc.nvim`:

```vim
" 追加到 ~/.vimrc.custom.config
" coc.nvim 常用跳转（gd 跳转定义、gr 查看引用）
nmap <silent> gd <Plug>(coc-definition)
nmap <silent> gr <Plug>(coc-references)

" Markdown 预览快捷键（默认 leader 为逗号 ,）
nnoremap <leader>mp :MarkdownPreview<CR>
nnoremap <leader>mv :!glow %<CR>
```

### 4.3 Instalar los plugins de Vim

```bash
# 批量安装所有插件
vim -c "PlugInstall" -c "q" -c "q"
```

Este comando abre Vim, ejecuta `:PlugInstall` automáticamente para instalar todos los plugins declarados en `.vimrc` y `.vimrc.custom.plugins`, y sale al terminar.

### 4.4 Instalar Nerd Font

vimplus utiliza Nerd Font (una fuente monoespaciada parcheada que incluye iconos de programación). Instálala en el directorio de fuentes del usuario:

```bash
# 安装 Nerd Font 到用户字体目录
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

Después, cambia la fuente en las preferencias de tu terminal a `Droid Sans Mono Nerd Font`; de lo contrario, los iconos del árbol de archivos y de la barra de estado se mostrarán como recuadros vacíos.

---

## 5. Configurar coc.nvim

[coc.nvim](https://github.com/neoclide/coc.nvim) es un cliente LSP (Language Server Protocol, el protocolo estándar que permite a los editores conectarse con servidores de lenguaje) para Vim. Combinado con clangd, ofrece autocompletado inteligente, salto a definición y diagnósticos en tiempo real para C/C++.

Primero crea el archivo de configuración de coc (si el script de instalación no lo generó automáticamente):

```bash
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

A continuación, instala la extensión `coc-clangd` en Vim (añadiendo `-sync` para asegurarte de que la instalación finalice antes de cerrar):

```bash
# 打开任意文件，同步安装 coc-clangd 后退出
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

Una vez instalada, abre un archivo C/C++ para comprobar que clangd funciona correctamente:

```bash
vim test.c
# 在 Vim 中输入 :CocInfo 查看 coc 状态
# 输入 :CocCommand clangd.workspace.diagnostic 检查 clangd 连接
```

---

## 6. Problemas reales y soluciones

### 6.1 Error de yarn en markdown-preview.nvim

Al instalar markdown-preview.nvim con `PlugInstall`, es muy probable que aparezca un error similar al siguiente:

```text
yarn install v1.22.x
error An unexpected error occurred
```

El motivo es que este plugin necesita compilarse manualmente con yarn después de la instalación. Solución:

```bash
# 手动进入插件目录执行 yarn install
cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
```

Una vez completada la compilación, podrás previsualizar archivos Markdown en el navegador usando el atajo `,mp` (o ejecutando `:MarkdownPreview` dentro de Vim).

### 6.2 La fuente no surte efecto

¿Instalaste Nerd Font y la seleccionaste en la configuración de la terminal, pero los iconos siguen apareciendo como recuadros? Comprueba dos cosas:

1. Haber ejecutado `fc-cache -vf ~/.local/share/fonts` (para actualizar la caché de fuentes).
2. **Cerrar la terminal y volver a abrirla** (la terminal carga las fuentes al iniciarse, por lo que cambiar el ajuste en caliente no surte efecto inmediato).

---

## 7. Lista de verificación

Una vez completada la instalación, abre un archivo C/C++ y comprueba cada elemento uno por uno:

| Funcionalidad | Atajo / Comando | Resultado esperado |
|---|---|---|
| Árbol de archivos | `,n` | Abre el explorador de archivos NERDTree en el panel izquierdo |
| Búsqueda difusa de archivos | `,f` | Abre la ventana de búsqueda de archivos de LeaderF |
| Autocompletado de código | Se activa automáticamente al escribir | Muestra el menú de autocompletado con sugerencias de funciones y variables |
| Ir a la definición | `gd` | Mueve el cursor a la definición de la función o variable |
| Ver referencias | `gr` | Muestra todas las referencias del símbolo actual |
| Diagnóstico en tiempo real | Abrir un archivo con errores | Muestra un subrayado rojo ondulado en las ubicaciones con errores |
| Tagbar | `,t` | Abre la lista de símbolos del código (funciones, variables, macros) en el panel derecho |
| Vista previa de Markdown | `,mp` | Abre la vista previa en vivo de Markdown en el navegador |
| Markdown en terminal | `,mv` | Renderiza Markdown dentro de la terminal con glow |
| Edición con múltiples cursores | Seleccionar con `Ctrl+n` → modificar con `c` | Permite editar simultáneamente con múltiples cursores |

Si todas las funciones operan con normalidad, el entorno de desarrollo queda listo.

---

## 8. Ampliar el soporte a otros lenguajes

Si deseas añadir soporte para más lenguajes, basta con instalar la extensión de coc correspondiente:

| Extensión | Lenguaje | Comando de instalación |
|---|---|---|
| coc-pyright | Python | `:CocInstall coc-pyright` |
| coc-json | JSON | `:CocInstall coc-json` |
| coc-html | HTML | `:CocInstall coc-html` |
| coc-css | CSS | `:CocInstall coc-css` |
| coc-sh | Bash | `:CocInstall coc-sh` |

---

## 9. Copia de seguridad y migración

Una vez configurado todo, conviene hacer una copia de seguridad de los siguientes archivos para poder restaurar el entorno rápidamente en una máquina nueva:

```bash
# 打包 vimplus 主目录
tar czf vimplus-backup.tar.gz -C ~ .vimplus

# 备份自定义配置和 coc 配置
cp ~/.vimrc.custom.config ~/vimplus-custom-config.backup
cp ~/.vimrc.custom.plugins ~/vimplus-custom-plugins.backup
cp ~/.vim/coc-settings.json ~/coc-settings.backup
```

Para restaurar la configuración, descomprime el archivo y vuelve a crear los enlaces simbólicos:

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

*Última actualización: 2026-11-30*
