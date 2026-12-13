# ❄︎ SnowTale for Windows

![platform](https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0078D6?logo=windows)
![license](https://img.shields.io/badge/License-MIT-lightgrey)
![version](https://img.shields.io/badge/version-1.6.0-blue)

> **非官方移植**：本仓库把 macOS 版 [SnowTale](https://github.com/zeyu-snowtale)（Swift + SpriteKit）
> 移植到 Windows。与原项目作者无隶属关系，遵循同一份 **MIT** 许可证，原版权声明完整保留。

原作者 **[zeyu-snowtale](https://github.com/zeyu-snowtale)** · Windows 移植 **[AirFox](https://github.com/ww5803132-code)**

SnowTale for Windows 是一个桌面飘雪与圣诞主题应用：雪花覆盖在桌面窗口上，可滚雪球、布置桌面伙伴、使用圣诞木屋屏保并播放内置音乐。Windows 版由 AirFox 基于原作重新实现渲染层，使用 Electron 与 Canvas；它与 macOS 版观感对齐，但不是逐行等价移植。

## 应用预览

![桌面雪景、圣诞树、雪人和雪橇](preview/overlay-scene.png)

| 桌面飘雪与伙伴 | 控制面板 | 圣诞木屋屏保 |
| --- | --- | --- |
| ![桌面飘雪与伙伴](preview/overlay.png) | ![SnowTale 控制面板](preview/panel.png) | ![圣诞木屋屏保](preview/screensaver.png) |

| 快捷操作与系统设置 | 彩灯亮度 150% | 彩灯亮度 30% |
| --- | --- | --- |
| ![快捷操作与系统设置](preview/panel-bottom.png) | ![较亮的彩灯效果](preview/lights-150.png) | ![较暗的彩灯效果](preview/lights-30.png) |

## 实际桌面效果

两张实机截图中的天气城市名称已打码。

| 桌面飘雪效果 | 圣诞老人送礼效果 |
| --- | --- |
| ![Windows 桌面飘雪效果，天气城市已打码](preview/desktop-snowtale-215711-redacted.png) | ![Windows 桌面圣诞老人送礼效果，天气城市已打码](preview/desktop-snowtale-215755-redacted.png) |

## 下载

**系统要求：Windows 10 / 11 x64。** 从 [GitHub Releases](https://github.com/ww5803132-code/snowtale-windows/releases/latest) 下载：

- `SnowTale-Setup-1.6.0-x64.exe`：安装版，可选择安装目录并创建快捷方式，包含卸载程序。
- `SnowTale-1.6.0-portable.exe`：免安装单文件。

应用未做代码签名。首次运行时，Windows SmartScreen 可能显示“未知发布者”提示；运行前可在 Release 页面核对 SHA-256。

## 来源与许可

- Windows 版移植者：**AirFox**（[GitHub](https://github.com/ww5803132-code)）。
- macOS 原项目作者：**zeyu-snowtale**（[SnowTale 项目](https://github.com/zeyu-snowtale)）。本移植与原作者无隶属关系。
- 代码采用 MIT 许可证，见 [LICENSE](LICENSE)。LICENSE 中原有的 `Copyright (c) 2026 Shi Yike`、`Copyright (c) 2026 SnowTale Contributors` 及末尾 `Windows Port Notice` 均予以保留。
- 内置五首圣诞音乐由 Kevin MacLeod（[incompetech.com](https://incompetech.com/)）创作，采用 CC BY 4.0。具体曲目及归属见 LICENSE。

## 使用说明

安装版可从开始菜单或桌面快捷方式启动；portable 版可直接运行。应用默认在桌面覆盖层点击穿透。按 `Ctrl+Alt+Shift+S` 切换交互模式；面板的“快捷操作”可修改五个全局快捷键。

问题与建议请提交到 [Issues](https://github.com/ww5803132-code/snowtale-windows/issues)。
