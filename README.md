# 📧 Open Mail

一个基于 Electron 的现代 Windows 邮件客户端，支持 IMAP/POP3/SMTP 协议。

## ✨ 功能特性

- 📥 **IMAP / POP3 / SMTP** 协议支持
- 👥 **多账户管理** - 同时管理多个邮箱账户
- 📁 **文件夹管理** - 收件箱、已发送、草稿等
- ✏️ **富文本编辑** - 写邮件支持富文本格式
- 📎 **附件管理** - 添加、下载、保存附件
- 🔍 **全文搜索** - 基于 SQLite FTS5 快速搜索邮件
- 💾 **离线缓存** - 邮件本地存储，离线可读
- 🔄 **自动同步** - 定时后台同步新邮件
- ⭐ **星标标记** - 标记重要邮件
- ⚙️ **设置管理** - 账户配置、删除等

## 🚀 快速开始

### 开发模式

```bash
npm install
npm run dev
```

### 构建生产版本

```bash
npm run build
```

### 打包 Windows 安装包

```bash
npm run dist:win
```

## 📦 GitHub Actions 自动构建

项目已配置 GitHub Actions 工作流：

- **`.github/workflows/build.yml`** - 推送 `v*` 标签时自动构建并发布到 GitHub Release
- **`.github/workflows/dev-build.yml`** - 推送 main 分支时自动构建验证

### 发布新版本

```bash
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions 会自动构建 Windows 安装包并上传到 Release。

## 🏗️ 技术栈

| 类别 | 技术 |
|---|---|
| 桌面框架 | Electron |
| 语言 | TypeScript |
| UI | React 18 + Vite |
| 状态管理 | Zustand |
| IMAP | imapflow |
| SMTP | nodemailer |
| POP3 | 自定义实现 |
| 数据库 | better-sqlite3 + FTS5 |
| 打包 | electron-builder |

## 📁 项目结构

```
open-mail/
├── .github/workflows/    # GitHub Actions 工作流
├── electron/             # 主进程
│   ├── main.ts           # 入口
│   ├── preload.ts        # 预加载脚本
│   ├── db/               # SQLite 数据层
│   ├── ipc/              # IPC 处理器
│   ├── mail/             # IMAP/SMTP/POP3 封装
│   └── sync/             # 后台同步
├── src/                  # 渲染进程 (React)
│   ├── components/       # UI 组件
│   ├── store/            # Zustand 状态管理
│   └── styles/           # 全局样式
├── package.json
└── vite.config.ts
```

## 🔧 支持的邮箱服务

自动配置以下邮箱服务：

- Gmail
- Outlook / Hotmail
- QQ 邮箱
- 163 / 126 邮箱
- Foxmail
- 阿里云邮箱
- iCloud

## 📄 License

MIT