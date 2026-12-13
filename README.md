# ❄︎ SnowTale for Windows

![platform](https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0078D6?logo=windows)
![electron](https://img.shields.io/badge/Electron-33-47848F?logo=electron)
![license](https://img.shields.io/badge/License-MIT-lightgrey)
![version](https://img.shields.io/badge/version-1.6.0-blue)

> **非官方移植**：本仓库把 macOS 版 [SnowTale](https://github.com/zeyu-snowtale)（Swift + SpriteKit）
> 移植到 Windows。与原项目作者无隶属关系，遵循同一份 **MIT** 许可证，原版权声明完整保留。

原作者 **[zeyu-snowtale](https://github.com/zeyu-snowtale)** · Windows 移植 **[AirFox](https://github.com/ww5803132-code)**

![桌面效果](preview/overlay-scene.png)

---

## 这是什么

SnowTale 在你的桌面上下雪：雪花飘在所有窗口之上，在屏幕底部、任务栏与窗口顶部堆积；
你可以滚雪球、堆雪人、拖拽圣诞桌面伙伴，看圣诞老人驾雪橇飞过、铲雪车清雪，听内置圣诞八音盒。

macOS 版的安装包是 Mach-O 的 `.app`（arm64 + x86_64），Windows 既不能运行也无法"转换"，
因此本仓库用**同一份源码 + 同一批素材**（`AppIcon.icns`、木屋背景、5 首 CC-BY 4.0 圣诞曲），
以 Electron + Canvas 重写渲染层，并由 electron-builder 生成 NSIS 安装包。

| 桌面飘雪 | 控制面板 | 木屋屏保 |
| --- | --- | --- |
| ![](preview/overlay.png) | ![](preview/panel.png) | ![](preview/screensaver.png) |

---

## 下载与安装

**系统要求**：Windows 10 / 11（x64），约 220 MB 磁盘空间，无需安装 .NET 或运行时。

| 包 | 说明 |
| --- | --- |
| `SnowTale-Setup-1.6.0-x64.exe` | 安装版：可选安装目录、桌面 / 开始菜单快捷方式、带卸载程序 |
| `SnowTale-1.6.0-portable.exe` | 免安装单文件，双击即用 |

> ⚠️ 未做代码签名，首次运行 SmartScreen 会提示「未知发布者」：
> 点「更多信息」→「仍要运行」即可。也可以校验 Release 页面给出的 SHA-256。

安装后托盘出现 `❄︎` 图标；卸载时**不会**删除 `%APPDATA%\snowtale\settings.json`（配置可保留）。

---

## 功能对照（macOS → Windows）

| macOS 版（Swift / SpriteKit） | Windows 版（Electron / Canvas） |
| --- | --- |
| 三层景深飘雪、六角冰晶、落地暖金微闪 | `engine.js` `updateFlakes()` |
| 积雪高度图、风向、雪量 40–950 | `pile` 高度图 + 面板「雪花天气」 |
| 窗口顶部积雪 | `win-windows.ps1` 采样窗口矩形 → `shelves`（可开关） |
| 滚雪球、抛掷、三球合成雪人 | 交互模式下鼠标滚雪 / 抛出 / 自动合成 |
| 6 位圣诞桌面伙伴（0–3 只） | `pets` + `drawPet_*`，可拖拽 |
| 4 款铲雪车 + 定时出车 | `snowplow`（经典黄 / 圣诞红 / 姜饼糖 / 冰晶雪） |
| 彩灯串 4 套配色 | `lights.palette` |
| 彩灯亮度（0–150%，真实影响灯泡与光晕） | `lights.brightness` |
| 彩灯闪烁频率（0–3×，0 = 常亮） | `lights.blink` |
| 圣诞树随礼物长大、挂满抖落 | `drawTree()` |
| 圣诞老人 + 4 驯鹿 + 撒礼物 | `drawSanta()` |
| 圣诞八音盒（5 首内置 + 导入本地） | `boot.js` `MusicBox` |
| 菜单栏 ❄︎ + Bento 面板 | 托盘 ❄︎ + `panel/` |
| LaunchAgent 开机自启 | `app.setLoginItemSettings()` |
| 木屋实景屏保 | `screensaver/` |
| — | 5 个可自定义**全局快捷键** |

---

## 使用

- 托盘 `❄︎`：左键开控制面板，右键开菜单。
- 覆盖层默认**点击穿透**，不挡你操作电脑；要滚雪球 / 拖伙伴时按 `Ctrl+Alt+Shift+S`
  切换「交互模式」，或从面板、托盘切换。
- 「节日装饰」里的**彩灯亮度**（0–150%）与**闪烁频率**（0–3×）是真实渲染参数：
  亮度 0% 熄灯只剩灯壳、100% 为原设计、150% 灯泡更大外发光更强；频率 0 为常亮。
- 面板「快捷操作」可改 5 个全局快捷键（点按键框后直接按新组合键，`Esc` 取消）：

  | 功能 | 默认组合 |
  | --- | --- |
  | 交互模式 | `Ctrl+Alt+Shift+S` |
  | 打开控制面板 | `Ctrl+Alt+Shift+P` |
  | 下雪开 / 关 | `Ctrl+Alt+Shift+N` |
  | 圣诞木屋屏保 | `Ctrl+Alt+Shift+K` |
  | 音乐播放 / 暂停 | `Ctrl+Alt+Shift+M` |

  组合需含 `Ctrl / Alt / Shift / Win` 之一，主键为字母、数字或 `F1`–`F12`；
  被系统或其它程序占用时会提示「未能生效」，可一键「恢复默认快捷键」。
- 配置文件：`%APPDATA%\snowtale\settings.json`
- 安装版素材目录：`<安装目录>\resources\assets\`

---

## 从源码构建

前置：**Node.js ≥ 18**、**Windows x64**（打包 NSIS 需要 Windows；CI 见 `.github/workflows/build.yml`）。

```powershell
npm ci              # 安装依赖
npm run icon        # 由 assets/AppIcon.icns 生成 icon.ico 与 icons/*.png
npm run dist        # 生成 dist\SnowTale-Setup-*.exe 与 dist\SnowTale-*-portable.exe
```

国内网络下载 Electron 较慢时，可临时指定镜像（不要提交到仓库）：

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
```

其它命令：

```powershell
npm start           # 开发模式运行
npm run pack:dir    # 只生成 dist\win-unpacked（不打包安装器）
npm run capture     # 重新生成 preview\ 下的界面截图
npm run verify      # 校验面板署名 / 原作者与移植者链接
npm run clean       # 删除 dist
```

**自检模式**（用于 CI 冒烟测试，不会真的打开浏览器或修改系统）：

```powershell
$env:SNOWTALE_SELFTEST=1
.\dist\win-unpacked\SnowTale.exe
```

---

## 目录结构

```text
SnowTale-Windows/
├── src/
│   ├── main.js              # 主进程：透明穿透覆盖层、托盘、面板、屏保、设置、全局快捷键
│   ├── preload.js           # contextBridge API（contextIsolation）
│   ├── win-windows.ps1      # Win32 EnumWindows 采样窗口矩形（窗口顶积雪）
│   ├── overlay/             # 透明覆盖层：engine.js 为飘雪/雪球/伙伴/铲雪车/灯光主逻辑
│   ├── panel/               # 磨砂 Bento 控制面板
│   └── screensaver/         # 圣诞木屋屏保
├── assets/                  # 与 macOS 版相同的素材（图标、木屋背景、5 首 MP3）
├── preview/                 # README 用的界面截图
├── scripts/                 # 图标生成、截图、署名校验
├── .github/workflows/       # GitHub Actions 自动构建
├── LICENSE                  # MIT（含原版权声明 + Windows Port Notice）
└── README.md
```

---

## 已知限制

- **未签名**：SmartScreen / 部分杀软会拦截；仓库不提供签名证书。
- **仅验证过 x64 Windows 10/11**；未提供 ARM64 或 32 位构建。
- 仅做过自动化冒烟自检（窗口创建、面板 DOM、素材可读、快捷键注册、链接接线）。
  **音频实际出声、多窗口顶部积雪、开机自启、卸载流程、长时间挂机**尚未做长期人工验证，
  遇到问题请开 issue 并附上系统版本与 `%APPDATA%\snowtale\settings.json`。
- 窗口顶积雪依赖 PowerShell 调用 `EnumWindows`，个别安全软件可能提示脚本行为。
- 与 macOS 版**不是逐行等价移植**：物理与美术为 Canvas 重实现，观感对齐但非字节级一致。
- 全屏视频识别（`hideFullscreen`）目前只是配置项占位，尚未接入检测逻辑。

---

## 许可证与素材

- 代码：**MIT**，见 [LICENSE](LICENSE)。文件内保留原项目版权声明：
  `Copyright (c) 2026 Shi Yike` / `Copyright (c) 2026 SnowTale Contributors`，
  末尾追加 `Windows Port Notice`（原作者 zeyu-snowtale、移植者 AirFox）。
- 内置 5 首圣诞曲（*We Wish You a Merry Christmas*、*Jingle Bells*、*Deck the Halls B*、
  *Silent Night*、*Dance of the Sugar Plum Fairies*）由 **Kevin MacLeod**
  ([incompetech.com](https://incompetech.com/)) 创作，**CC BY 4.0**。
- 应用图标由原项目 `AppIcon.icns` 转换而来；`screensaver_bg.jpg` 沿用原项目素材。
- 原 macOS 版附带的打赏二维码图片**已从本仓库移除**，界面中的「原作者 GitHub」按钮
  直接跳转 <https://github.com/zeyu-snowtale>。

## 反馈

问题与建议请提交到 [Issues](https://github.com/ww5803132-code/snowtale-windows/issues)。
如果这个移植对你有帮助，也请给原项目 [zeyu-snowtale/SnowTale](https://github.com/zeyu-snowtale) 点个 star。
