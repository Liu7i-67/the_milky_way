# APP 端个人页与 GitHub Release 检查更新实施方案

- 日期：2026-12-29
- 状态：待实施
- 涉及范围：`app`（Flutter 移动端：首页 `SystemMenuScreen`、新增个人页 `ProfileScreen`、GitHub Release 检查更新与 APK 下载安装链路、依赖配置、Android 原生权限与 ABI 读取）
- 目标定位：**自包含、可交付零前置上下文的新对话直接按图施工**

---

## 1. 背景与目标

### 1.1 需求背景
当前 APP 端（`app/`）登录后的首页 `SystemMenuScreen` 在顶部放置了一张完整的用户信息与操作卡片（图标、昵称、可见模块数、昼夜主题切换、退出登录、角色/数据范围/家庭切换徽章），既挤占了模块网格的可视空间，又缺少专门的个人中心承载版本信息与客户端更新入口。

需要新增「个人页」模块，重组首页结构，并参考 `E:\qbb\github\q_the_milky_way\milky_flutter` 实现检查更新与下载安装能力，将更新源切换为当前仓库 `Liu7i-67/the_milky_way` 的 GitHub Release。

### 1.2 实施目标
1. **底部 Dock 改造为个人页入口**：首页底部拓展坞**常驻显示**（即使 `recentModules` 为空也显示），将原本左侧的「最近访问」纯文本槽位替换为可点击的「我的」个人页入口，右侧保留最多 3 个最近访问模块快捷图标。
2. **首页顶部信息与操作迁入个人页**：移除首页顶部整张用户信息毛玻璃卡片，**保留首页搜索框**；将用户头像/昵称/可见模块数、身份与数据范围徽章、多家庭切换、昼夜主题切换、退出登录全部迁移至新建的 `ProfileScreen`。
3. **接入 GitHub Release 检查更新与 APK 下载安装**：
   - 使用与 `milky_flutter` 一致的依赖组合（新增 `dio`、`package_info_plus`、`path_provider`、`open_filex`、`url_launcher`）。
   - 仅检查仓库 `Liu7i-67/the_milky_way` 的最新正式 Release（`GET /releases/latest`）。
   - 支持可选 `v` 前缀的 SemVer 版本比较。
   - Android 端支持按设备 ABI（`arm64-v8a` / `armeabi-v7a` / `x86_64`）优先匹配分架构 APK，未命中回退 universal 或首个 `.apk` 资产；支持下载进度展示、取消下载、半成品清理与调起系统安装。
   - iOS 及非 Android 端点击更新时跳转 GitHub Release 网页。
   - 预留可选 `--dart-define=GITHUB_PROXY_PREFIX=...` 加速代理前缀，默认直连 GitHub。
4. **视觉与主题一致**：个人页与所有更新弹窗均基于现有 `LakeScaffold`、`GlassCard`、`StatusBadge` 和 `ThemeStore.palette` 实现，完整适配日间 / 黄昏 / 夜间三种昼夜模式。

### 1.3 非目标（明确不做）
- **不实现「修改密码」功能**：参考项目 `milky_flutter` 中的「修改密码」本身也是跳回 `/home` 的占位项，本次个人页不放置占位按钮。
- **不实现三击版本号彩蛋**：不包含 `milky_flutter` 中特定于该项目的三击彩蛋文案。
- **不改动后端接口与数据库**：本次纯属 `app/` 端改动，不涉及 `backend/`、`frontend/`、`weapp/`、`web/`。
- **不改变模块网格与最近访问上报逻辑**：`SystemMenuScreen` 内的搜索过滤、`GridView` 模块打开、`auth.recordModuleVisit(mod.code)` 保持现有行为。
- **不将 prerelease / draft 纳入更新检测**：仅检测正式发布版本。

---

## 2. 现状调研与代码依据

### 2.1 当前 `app` 项目基线与可复用设施
- **Git 仓库与远程地址**：`origin` 为 `https://github.com/Liu7i-67/the_milky_way.git`。经只读调用 GitHub REST API 实测：
  - 仓库 `Liu7i-67/the_milky_way` 为公开仓库（`private=false`，默认分支 `master`）。
  - 当前 `GET https://api.github.com/repos/Liu7i-67/the_milky_way/releases?per_page=5` 返回 `200 []`（**暂无任何 Release**，因此调用 `/releases/latest` 当前会返回 `404 Not Found`）。
- **SDK 与依赖**（[app/pubspec.yaml](file:///e:/qbb/github/the_milky_way/app/pubspec.yaml#L19-L41)）：
  - `version: 1.0.0+1`，Dart SDK `^3.13.5`。
  - 现有运行时依赖：`cupertino_icons: ^1.0.8`、`http: ^1.7.0`、`provider: ^6.1.6`、`shared_preferences: ^2.5.6`、`intl: ^0.20.3`。
  - 尚无 `dio`、`package_info_plus`、`path_provider`、`open_filex`、`url_launcher`。
- **代码规范**（[app/analysis_options.yaml](file:///e:/qbb/github/the_milky_way/app/analysis_options.yaml#L10)）：启用 `package:flutter_lints/flutter.yaml`。
- **入口与登录态闸门**（[app/lib/main.dart](file:///e:/qbb/github/the_milky_way/app/lib/main.dart#L1-L86)）：
  - `MilkyWayApp` 使用 `MultiProvider` 注入 `ThemeStore` 和 `AuthStore`。
  - `_AuthGate` 作为 `MaterialApp.home`，根据 `auth.isAuthenticated` 在 `SystemMenuScreen` 与 `LoginScreen` 之间切换。
  - **关键发现**：`_AuthGate` 仅切换根路由 `home`，不会自动清理通过 `Navigator.push` 压在根路由之上的二级页面！因此在个人页执行退出登录后，**必须显式将路由栈退回根路由**（见 §6.1）。
- **首页现状**（[app/lib/features/menu/system_menu_screen.dart](file:///e:/qbb/github/the_milky_way/app/lib/features/menu/system_menu_screen.dart#L1-L542)）：
  - `_resolveVisibleModules(AuthStore auth)`（第 34-42 行）：优先取 `auth.access!.menus`，否则超管回退 `ModuleRegistry.fallbackModules`，其他返回空列表。
  - `_confirmLogout()`（第 79-90 行）：弹二次确认对话框后调用 `auth.logout()`。
  - `_showFamilyPicker()`（第 92-146 行）：多家庭（`auth.families.length > 1`）底部选择面板，选中后调用 `auth.setCurrentFamilyId(selected, touch: true)`。
  - 顶部用户卡片（第 174-280 行）：应用图标、`你好，${user?.displayName ?? '湖畔访客'}`、`可见 ${allModules.length} 个功能模块`、`ThemeSwitcherButton`、退出登录按钮、角色/数据范围/家庭 `StatusBadge`。
  - 搜索框（第 282-301 行）：`TextField` 绑定 `_searchController`。
  - 模块网格（第 303-351 行）：`RefreshIndicator` + `GridView.builder`，底部内边距目前为 `dockItems.isNotEmpty ? 108 : 24`。
  - 底部最近访问拓展坞（第 355-445 行）：目前受 `if (dockItems.isNotEmpty)` 包裹；左侧为纯文本 `Text('最近访问')` + 竖线分割线 + 最多 3 个 `dockItems`。
- **可复用全局组件与状态**：
  - `LakeScaffold`、`GlassCard`：[app/lib/core/widgets/glass_card.dart](file:///e:/qbb/github/the_milky_way/app/lib/core/widgets/glass_card.dart)
  - `ThemeSwitcherButton`：[app/lib/core/widgets/theme_switcher.dart](file:///e:/qbb/github/the_milky_way/app/lib/core/widgets/theme_switcher.dart)
  - `StatusBadge`、`showAppToast`、`showConfirmDialog`：[app/lib/core/widgets/common_widgets.dart](file:///e:/qbb/github/the_milky_way/app/lib/core/widgets/common_widgets.dart)
  - `AuthStore`：[app/lib/stores/auth_store.dart](file:///e:/qbb/github/the_milky_way/app/lib/stores/auth_store.dart)（`user`、`access`、`families`、`activeFamily`、`isSuperAdmin`、`recentModules`、`setCurrentFamilyId`、`refreshAccess`、`refreshFamilies`、`logout`）
  - `ThemeStore` & `LakePalette`：[app/lib/core/theme/theme_store.dart](file:///e:/qbb/github/the_milky_way/app/lib/core/theme/theme_store.dart)、[app/lib/core/theme/app_theme.dart](file:///e:/qbb/github/the_milky_way/app/lib/core/theme/app_theme.dart)
  - `AppConfig`：[app/lib/core/config/app_config.dart](file:///e:/qbb/github/the_milky_way/app/lib/core/config/app_config.dart)
  - 应用默认图标资源：`assets/icons/app-icon.png`（`app/pubspec.yaml` 已声明 `assets/icons/`）。
- **Android / iOS 原生现状**：
  - [app/android/app/src/main/AndroidManifest.xml](file:///e:/qbb/github/the_milky_way/app/android/app/src/main/AndroidManifest.xml)：仅声明了 `android.permission.INTERNET`；未声明 `REQUEST_INSTALL_PACKAGES`，`<queries>` 中未声明 `https` `VIEW` intent。
  - [app/android/app/src/main/kotlin/cn/llylq/the_milky_way/MainActivity.kt](file:///e:/qbb/github/the_milky_way/app/android/app/src/main/kotlin/cn/llylq/the_milky_way/MainActivity.kt)：纯空壳 `class MainActivity : FlutterActivity()`，包名 `cn.llylq.the_milky_way`。
  - [app/android/app/build.gradle.kts](file:///e:/qbb/github/the_milky_way/app/android/app/build.gradle.kts#L24-L29)：已使用 `flutter.versionCode` / `flutter.versionName`，注释注明支持分架构打包（`split APKs`）。
  - [app/ios/Runner/Info.plist](file:///e:/qbb/github/the_milky_way/app/ios/Runner/Info.plist)：标准配置，无特殊跳转限制。

### 2.2 关联调用方与影响面排查
经全局搜索 `app/lib/` 与 `app/test/`：
- `SystemMenuScreen` 仅在 [app/lib/main.dart](file:///e:/qbb/github/the_milky_way/app/lib/main.dart#L82) 被 `_AuthGate` 引用，无其他页面直接导航或依赖其内部 Widget。
- `ThemeSwitcherButton` 仅在 `SystemMenuScreen` 中使用（迁移至 `ProfileScreen` 后无外部影响）。
- `recentModules`、`recordModuleVisit` 仅在 `rbac_models.dart`、`auth_store.dart` 和 `SystemMenuScreen` 中引用；本次仅改变展示区域布局，不改数据模型与上报逻辑。
- `user.avatar` 目前在 `app/lib/` 中仅于模型（`auth_models.dart`、`management_models.dart`）解析，尚未在任何 UI 页面渲染。
- 现有测试 [app/test/widget_test.dart](file:///e:/qbb/github/the_milky_way/app/test/widget_test.dart) 仅验证未登录渲染登录页，不受本次改动破坏。

### 2.3 参考项目 `milky_flutter` 调研要点与差异修正
参考文件：`UPDATE.md`、`lib/api/update_api.dart`、`lib/utils/apk_installer.dart`、`lib/components/update_confirm_dialog.dart`、`lib/components/update_progress_dialog.dart`、`lib/pages/profile/profile.dart`、`android/app/src/main/AndroidManifest.xml`。

| 参考项目实现点 | 本项目迁移决策 / 安全与兼容修正 |
| --- | --- |
| 依赖 `dio` + `package_info_plus` + `path_provider` + `open_filex` + `url_launcher` | 按用户确认 **完整引入这 5 个依赖**（版本对齐参考项目，最终以 `flutter pub get` 兼容解析为准）。 |
| 请求 midway `POST /app_version/check`（带 `isqbb: true` 头） | 改为请求 GitHub REST API `GET /repos/Liu7i-67/the_milky_way/releases/latest`（带 `Accept: application/vnd.github+json`、`X-GitHub-Api-Version: 2022-11-28`、`User-Agent: the-milky-way-app`）。 |
| 服务端比较版本 | 改为客户端 `version_utils.dart` 进行 SemVer 版本比较（支持可选 `v` 前缀，忽略 `+build`）。 |
| `badCertificateCallback => true`（禁用 TLS 校验） | **严禁照抄！** GitHub API 与下载域名均为标准可信 HTTPS，必须保留系统默认 TLS 校验。 |
| `receiveTimeout: 10s` 与下载复用同一超时 | **修正**：区分检查 API 超时（15s）与 APK 文件下载超时（连接 15s / 读取超时 5min，避免慢网大包中断）。 |
| 使用 `WillPopScope` 拦截进度弹窗返回键 | **修正**：`WillPopScope` 在新版本 Flutter 中已弃用，统一改为 `PopScope(canPop: false)`。 |
| `Platform.isIOS` 裸调用 | **修正**：使用 `kIsWeb` 与 `defaultTargetPlatform` 判断平台，避免 Web / 桌面端崩溃。 |
| `info.downloadUrl!` 强制解包与 `Navigator.canPop(context)` 关闭弹窗 | **修正**：无 APK 资产时引导打开 Release 网页；进度弹窗使用独立 `dialogContext` 与状态守卫关闭，避免误 pop 下层页面。 |
| 忽略 `OpenFilex.open()` 返回值 | **修正**：检查 `OpenResult.type != ResultType.done` 并 toast 错误原因。 |
| 暖棕写死配色（`0xFFfce1c9`）与 `WRITE_EXTERNAL_STORAGE` 权限 | **修正**：改用 `ThemeStore.palette` 适配三态昼夜主题；仅下载至应用私有临时目录，不声明 `WRITE_EXTERNAL_STORAGE`。 |

---

## 3. 已确认的决策与前提假设

### 3.1 已与用户确认的决策
1. **首页与底部 Dock 形态**：移走首页顶部整张用户信息卡片，保留首页搜索框；底部 Dock 常驻显示（无最近访问时也显示），将原「最近访问」纯文本槽位替换为「个人页」按钮，右侧保留最多 3 个最近访问模块图标。
2. **网络与更新依赖选型**：完全对齐 `milky_flutter`，在 `app/pubspec.yaml` 中新增 `dio`、`package_info_plus`、`path_provider`、`open_filex`、`url_launcher`。
3. **GitHub Release 匹配规则**：仅查正式 Release（`/releases/latest`），tag 支持可选 `v` 前缀按 SemVer 比较；多 ABI 包按设备架构优先匹配（`arm64-v8a` / `armeabi-v7a` / `x86_64`），未命中则回退 universal 或首个 `.apk`。
4. **个人页范围与网络/iOS 策略**：仅包含移入的首页顶部信息/操作（昵称/头像、角色与数据范围、家庭切换、昼夜主题、退出登录）+ 版本号展示 + 检查更新（直连 GitHub，`--dart-define` 预留代理前缀；iOS 打开 Release 页），不含修改密码占位项与三击彩蛋。

### 3.2 前提假设
- GitHub 仓库 `Liu7i-67/the_milky_way` 保持公开访问（无需 Token 认证）。
- 后续发布 GitHub Release 时，建议 tag 遵循 `v1.0.1` 或 `1.0.1` 格式，Release 附件上传 `.apk` 文件（若分架构打包，文件名应包含 `arm64-v8a`、`armeabi-v7a`、`x86_64` 或 `universal` 字样，Flutter 默认 `--split-per-abi` 产物天然满足该命名规则）。
- 本机当前 PATH 未检测到 `flutter` 命令（见 §7.2），施工对话需确认可用 Flutter SDK 路径后再执行 `flutter pub get`、`flutter analyze`、`flutter test` 与打包验证。

---

## 4. 总体设计方案

### 4.1 页面与导航结构

```mermaid
flowchart TD
    AuthGate["_AuthGate (MaterialApp.home)"]
    Login["LoginScreen"]
    Home["SystemMenuScreen\n(顶部搜索框 + 模块网格 + 常驻底部 Dock)"]
    Profile["ProfileScreen\n(用户信息 + 家庭切换 + 主题切换 + 检查更新/版本号 + 退出登录)"]
    ModulePages["业务模块页 (users / families / roles / ...)"]
    UpdateConfirm["UpdateConfirmDialog"]
    UpdateProgress["UpdateProgressDialog"]
    SystemInstaller["系统安装界面 (OpenFilex)"]
    ExternalBrowser["外部浏览器 (url_launcher -> Release 页)"]

    AuthGate -- 未登录 --> Login
    AuthGate -- 已登录 --> Home
    Home -- "点击 Dock「我的」" --> Profile
    Home -- "点击网格或 Dock 最近访问图标" --> ModulePages
    Profile -- "点击「退出登录」并确认\nlogout() + popUntil(isFirst)" --> AuthGate
    Profile -- "点击「检查更新」" --> UpdateConfirm
    UpdateConfirm -- "Android 且有匹配 APK" --> UpdateProgress
    UpdateProgress -- "下载完成" --> SystemInstaller
    UpdateConfirm -- "iOS / 非 Android / 无 APK 资产" --> ExternalBrowser
```

### 4.2 检查更新与安装时序

```mermaid
sequenceDiagram
    participant U as 用户
    participant P as ProfileScreen
    participant A as AppUpdateApi (独立 Dio)
    participant GH as GitHub REST API
    participant V as VersionUtils & ApkSelector
    participant I as ApkInstaller

    U->>P: 点击「检查更新」
    P->>P: _isChecking 防重入守卫
    P->>A: fetchLatestRelease()
    A->>GH: GET /repos/Liu7i-67/the_milky_way/releases/latest
    alt HTTP 404 (暂无 Release)
        GH-->>A: 404
        A-->>P: 返回 null
        P-->>U: Toast「暂无已发布的正式版本」
    else HTTP 403/429 (限流)
        GH-->>A: 403/429
        A-->>P: 抛出 AppUpdateException(rateLimited)
        P-->>U: Toast 友好提示
    else HTTP 200
        GH-->>A: Release JSON
        A-->>P: GithubReleaseInfo
        P->>V: isNewerVersion(latest: tagName, current: version)
        alt 无新版本
            P-->>U: Toast「当前已是最新版本」
        else 发现新版本
            P->>V: 获取设备 ABI + selectApkAsset(assets, abis)
            P-->>U: 弹出 UpdateConfirmDialog
            alt 用户取消
                U->>P: 稍后再说
            else iOS / 非 Android / 无匹配 APK
                U->>P: 前往 Release 页
                P-->>U: launchUrl(htmlUrl, externalApplication)
            else Android 且有匹配 APK
                U->>P: 立即更新
                P-->>U: 弹出不可取消遮罩的 UpdateProgressDialog
                P->>I: download(downloadUrl, tempApkPath, cancelToken, onProgress)
                alt 用户点击取消
                    U->>I: cancelToken.cancel()
                    I->>I: 删除半成品 APK
                    P-->>U: 安全关闭进度弹窗 + Toast「已取消下载」
                else 下载成功
                    P-->>U: 安全关闭进度弹窗
                    P->>I: install(savePath) -> OpenFilex.open()
                    opt result.type != ResultType.done
                        P-->>U: Toast「无法调起安装：...」
                    end
                else 下载异常
                    I->>I: 删除半成品 APK
                    P-->>U: 安全关闭进度弹窗 + Toast「下载失败：...」
                end
            end
        end
    end
```

### 4.3 模块拆分设计
不引入额外状态管理框架（项目当前使用 `Provider` + `ChangeNotifier`），`AppUpdateApi` 作为轻量无状态服务类直接按需实例化（也可在单测中注入自定义 `Dio`），保持最小侵入：

- `app/lib/core/config/app_config.dart`：集中存放 GitHub 仓库坐标、API/网页地址、可选代理前缀、超时常量。
- `app/lib/core/utils/version_utils.dart`：纯 Dart 工具函数（SemVer 规范化与比较、文件名安全清洗、字节大小格式化、APK 资产匹配）。
- `app/lib/core/utils/device_abi_helper.dart`：通过 `MethodChannel('cn.llylq.the_milky_way/device_info')` 读取 Android `Build.SUPPORTED_ABIS`，非 Android/异常优雅降级返回空列表。
- `app/lib/core/utils/apk_installer.dart`：APK 临时路径生成、带进度与取消的 `Dio` 下载、失败/取消半成品清理、调起 `OpenFilex` 安装。
- `app/lib/models/github_release_model.dart`：`GithubReleaseAsset`、`GithubReleaseInfo`、`AppUpdateException` 数据模型与防御性 JSON 解析。
- `app/lib/services/app_update_api.dart`：独立 `Dio` 客户端（不走项目 `ApiClient`，避免注入 Bearer JWT 及触发 401 刷新逻辑），请求 GitHub `/releases/latest` 并转换友好错误；暴露 `dio` 给 `ApkInstaller` 复用。
- `app/lib/features/profile/profile_screen.dart`：个人页主体。
- `app/lib/features/profile/widgets/update_confirm_dialog.dart`：发现新版本确认弹窗（适配昼夜主题，支持多动作枚举）。
- `app/lib/features/profile/widgets/update_progress_dialog.dart`：下载进度弹窗（使用 `PopScope(canPop: false)`，适配昼夜主题）。
- `app/lib/features/menu/system_menu_screen.dart`：移除顶部用户卡片与已迁出的操作方法，保留搜索框与模块网格，底部 Dock 常驻显示并将「最近访问」槽位替换为「我的」入口。
- `app/android/app/src/main/kotlin/cn/llylq/the_milky_way/MainActivity.kt`：注册 `getSupportedAbis` MethodChannel。
- `app/android/app/src/main/AndroidManifest.xml`：新增 `REQUEST_INSTALL_PACKAGES` 权限与 `<queries>` `https` `VIEW` intent。

---

## 5. 详细改动清单

### 5.1 依赖与原生配置

#### 5.1.1 [app/pubspec.yaml](file:///e:/qbb/github/the_milky_way/app/pubspec.yaml)（修改）
在 `dependencies:` 下新增（版本号参考 `milky_flutter`，以实际 `flutter pub get` 解析为准）：
```yaml
  dio: ^5.9.0
  package_info_plus: ^9.0.0
  path_provider: ^2.1.5
  open_filex: ^4.5.0
  url_launcher: ^6.3.0
```
- **注意**：中文注释风格遵循项目 `AGENTS.md` 规范，补充简明中文注释说明新增依赖用途。

#### 5.1.2 [app/android/app/src/main/AndroidManifest.xml](file:///e:/qbb/github/the_milky_way/app/android/app/src/main/AndroidManifest.xml)（修改）
1. 在 `<uses-permission android:name="android.permission.INTERNET"/>` 下方新增：
   ```xml
   <!-- 允许在应用内下载 APK 后调起系统安装界面（Android 8.0+） -->
   <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES"/>
   ```
2. 在 `<queries>` 标签内新增 `https` 链接打开声明（兼容 Android 11+ 包可见性）：
   ```xml
   <intent>
       <action android:name="android.intent.action.VIEW"/>
       <data android:scheme="https"/>
   </intent>
   ```
3. **不添加** `WRITE_EXTERNAL_STORAGE` 及 `requestLegacyExternalStorage`。

#### 5.1.3 [app/android/app/src/main/kotlin/cn/llylq/the_milky_way/MainActivity.kt](file:///e:/qbb/github/the_milky_way/app/android/app/src/main/kotlin/cn/llylq/the_milky_way/MainActivity.kt)（修改）
重写 `configureFlutterEngine(flutterEngine: FlutterEngine)`，注册通道 `cn.llylq.the_milky_way/device_info`：
- 处理方法 `"getSupportedAbis"`：返回 `Build.SUPPORTED_ABIS.toList()`（`List<String>`）。
- 其余方法调用 `result.notImplemented()`。
- **保留** `super.configureFlutterEngine(flutterEngine)`。

### 5.2 全局配置与数据模型

#### 5.2.1 [app/lib/core/config/app_config.dart](file:///e:/qbb/github/the_milky_way/app/lib/core/config/app_config.dart)（修改）
新增常量（全部附中文注释）：
```dart
  /// GitHub Release 更新源配置
  static const String githubRepoOwner = 'Liu7i-67';
  static const String githubRepoName = 'the_milky_way';
  static const String githubLatestReleaseUrl =
      'https://api.github.com/repos/$githubRepoOwner/$githubRepoName/releases/latest';
  static const String githubReleasesPageUrl =
      'https://github.com/$githubRepoOwner/$githubRepoName/releases';

  /// 可选 GitHub 下载加速代理前缀（默认直连，通过 --dart-define=GITHUB_PROXY_PREFIX=... 注入）
  static const String githubProxyPrefix = String.fromEnvironment(
    'GITHUB_PROXY_PREFIX',
    defaultValue: '',
  );

  /// 拼接可选代理前缀后的下载地址（去除代理前缀末尾多余斜杠）
  static String resolveGithubDownloadUrl(String rawUrl) {
    final prefix = githubProxyPrefix.trim();
    if (prefix.isEmpty) return rawUrl;
    final normalizedPrefix =
        prefix.endsWith('/') ? prefix.substring(0, prefix.length - 1) : prefix;
    return '$normalizedPrefix/$rawUrl';
  }

  /// 更新检查与 APK 下载超时配置（两者分离，避免大包慢网中断）
  static const Duration updateCheckTimeout = Duration(seconds: 15);
  static const Duration apkDownloadReceiveTimeout = Duration(minutes: 5);
```
> 注：仅对 APK 文件下载 URL 调用 `resolveGithubDownloadUrl`；API 请求默认直连 `api.github.com`（多数镜像代理仅代理 release 下载流而非 REST API）。若未来代理同时支持 API，再另增配置项。

#### 5.2.2 `app/lib/models/github_release_model.dart`（新增）
定义以下类型：
1. **`GithubReleaseAsset`**：
   - `final String name;`
   - `final String browserDownloadUrl;`
   - `final int size;`（字节数，缺失兜底 `0`）
   - `final String contentType;`
   - `fromJson(Map<String, dynamic> json)`：防御性解析字段类型。
2. **`GithubReleaseInfo`**：
   - `final String tagName;`（如 `v1.0.1`）
   - `final String name;`（Release 标题，为空可回退 `tagName`）
   - `final String body;`（Markdown 更新说明，缺失兜底 `''`）
   - `final String htmlUrl;`（Release 网页地址，缺失回退 `AppConfig.githubReleasesPageUrl`）
   - `final bool draft;`
   - `final bool prerelease;`
   - `final DateTime? publishedAt;`（`DateTime.tryParse`）
   - `final List<GithubReleaseAsset> assets;`
   - `fromJson(Map<String, dynamic> json)`：防御性过滤非 `Map` 元素。
3. **`enum AppUpdateErrorType { network, timeout, rateLimited, invalidResponse, server }` + `AppUpdateException implements Exception`**：
   - 字段 `final AppUpdateErrorType type;`、`final String message;`、`final int? statusCode;`
   - `@override String toString() => message;`

### 5.3 核心工具与更新服务

#### 5.3.1 `app/lib/core/utils/version_utils.dart`（新增）
纯 Dart 工具函数（不依赖 `dart:io` 或 Flutter UI，便于单元测试）：
1. `List<int>? parseSemVerParts(String raw)`：
   - 去除首尾空白；
   - 若匹配 `^[vV](?=\d)`，去掉首字符 `v`/`V`；
   - 截取首个 `+` 与首个 `-` 之前的核心版本段；
   - 若核心段为空返回 `null`；
   - 按 `.` 分割，每段执行 `int.tryParse`（若任一段解析失败或为负数则返回 `null`）；
   - 返回整数列表（如 `v1.2.3+4` → `[1, 2, 3]`，`1.2` → `[1, 2]`）。
2. `bool? compareVersions({required String latest, required String current})`（或返回 `int?`，建议返回 `int?`：`>0` 表示 latest 更新，`0` 相等，`<0` latest 更旧，`null` 无法解析）：
   - 对两个数组按较长长度右侧补 `0`，逐段比较整数大小。
3. `String formatVersionDisplay(String raw)`：统一展示（去掉重复前缀 `v`/`V`，非空时返回 `v${clean}`，例如 `v1.0.0` 或 `1.0.0` 均规范显示为 `v1.0.0`）。
4. `String sanitizeFileNameSegment(String raw)`：替换所有非 `[a-zA-Z0-9._-]` 字符为 `_`，长度超过 64 时截断，为空时返回 `'unknown'`，防止路径穿越。
5. `String formatBytes(int bytes)`：`<= 0` 返回 `''`；`< 1024 * 1024` 返回 `KB`；否则保留 1 位小数返回 `MB`（如 `24.6 MB`）。
6. `GithubReleaseAsset? selectApkAsset(List<GithubReleaseAsset> assets, List<String> supportedAbis)`：
   - 过滤 `name.toLowerCase().endsWith('.apk') && browserDownloadUrl.trim().isNotEmpty`；为空返回 `null`。
   - 若仅 1 个候选，直接返回。
   - 已知 ABI 别名表：
     - `'arm64-v8a'`: `['arm64-v8a', 'arm64', 'aarch64']`
     - `'armeabi-v7a'`: `['armeabi-v7a', 'armv7', 'armeabi']`
     - `'x86_64'`: `['x86_64', 'x64']`
     - `'x86'`: `['x86']`（注意判定 `x86` 时排除已包含 `x86_64` 的文件名，避免误命中！）
   - 按 `supportedAbis` 顺序匹配对应关键字，命中即返回。
   - 未命中时优先匹配文件名包含 `universal` 或 `all` 的资产；再优先匹配不含任何已知 ABI 关键字的通用 `.apk`。
   - 仍未命中则回退返回第一个 `.apk` 资产。

#### 5.3.2 `app/lib/core/utils/device_abi_helper.dart`（新增）
- 定义 `const MethodChannel _channel = MethodChannel('cn.llylq.the_milky_way/device_info');`
- `static Future<List<String>> getSupportedAbis()`：
  - 若 `kIsWeb || defaultTargetPlatform != TargetPlatform.android`，直接返回 `const []`。
  - 调用 `_channel.invokeMethod<List<dynamic>>('getSupportedAbis')`，转为 `List<String>`。
  - 捕获 `MissingPluginException`、`PlatformException` 等任何异常，返回 `const []`（优雅降级）。

#### 5.3.3 `app/lib/services/app_update_api.dart`（新增）
- 内部持有独立 `Dio` 实例，支持可选构造注入（便于单元测试 mock）：`AppUpdateApi({Dio? dio}) : _dio = dio ?? _buildDio();`
- `_buildDio()`：
  - `connectTimeout: AppConfig.updateCheckTimeout`
  - `receiveTimeout: AppConfig.updateCheckTimeout`
  - **严禁** 设置 `badCertificateCallback => true`！保持默认安全 TLS 校验。
  - **不挂载** 任何业务鉴权拦截器（不带 `Authorization`、`isqbb` 等无关头）。
- `Future<GithubReleaseInfo?> fetchLatestRelease()`：
  - 发起 `GET AppConfig.githubLatestReleaseUrl`，请求头：
    ```dart
    {
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'the-milky-way-app',
    }
    ```
  - 使用 `validateStatus: (status) => status != null && status < 600` 或在 `catch (DioException)` 中精确分支：
    - `404` → 返回 `null`（代表仓库尚无正式 Release）。
    - `403` / `429` 且 `x-ratelimit-remaining == '0'` 或响应体包含 `rate limit` → 抛出 `AppUpdateException(type: rateLimited, message: 'GitHub API 请求频率受限，请稍后再试', statusCode: status)`。
    - 非 `200` → 抛出 `AppUpdateException(type: server, message: '检查更新失败（HTTP $status）', statusCode: status)`。
    - 响应体非 `Map` 或 `tag_name` 为空 → 抛出 `AppUpdateException(type: invalidResponse, message: '更新信息格式异常')`。
    - 解析出 `GithubReleaseInfo`，若 `info.draft || info.prerelease` → 防御性返回 `null`。
    - `DioExceptionType.connectionTimeout / sendTimeout / receiveTimeout` → 抛出 `timeout` 类型提示。
    - 其他网络异常 → 抛出 `network` 类型提示「无法连接 GitHub，请检查网络后重试」。
- 暴露 `Dio get dio => _dio;` 供 `ApkInstaller` 复用。

#### 5.3.4 `app/lib/core/utils/apk_installer.dart`（新增）
- `final Dio dio;`
- `Future<String> tempApkPath(String version)`：
  - 获取 `getTemporaryDirectory()`，使用 `sanitizeFileNameSegment(version)` 拼接 `${dir.path}/the-milky-way-update-$safeVersion.apk`。
- `Future<void> download({required String url, required String savePath, required void Function(int progress, int received, int total) onProgress, required CancelToken cancelToken})`:
  - 若 `File(savePath)` 已存在先删除。
  - 若 `File(savePath).parent` 不存在确保创建。
  - 调用 `dio.download(...)`：
    - `options: Options(followRedirects: true, receiveTimeout: AppConfig.apkDownloadReceiveTimeout, headers: const {'User-Agent': 'the-milky-way-app'})`
    - 在 `onReceiveProgress` 中：
      - `total <= 0` → `progress = -1`；
      - `total > 0` → `progress = ((received / total) * 100).floor().clamp(0, 100)`；
      - 调用方仅在 `progress != lastProgress`（或字节大幅变化）时触发 UI 通知。
  - `catch` 中若文件已存在则 `try { await file.delete(); } catch (_) {}` 后 `rethrow`。
- `Future<OpenResult> install(String savePath)`：
  - 返回 `OpenFilex.open(savePath, type: 'application/vnd.android.package-archive')`。

### 5.4 UI 页面与组件

#### 5.4.1 `app/lib/features/profile/widgets/update_confirm_dialog.dart`（新增）
- 定义结果枚举：
  ```dart
  enum UpdateDialogAction { cancel, downloadAndInstall, openReleasePage }
  ```
- Props：
  - `String currentVersion`
  - `String newVersion`
  - `String changelog`
  - `String? assetName`（Android 匹配到 APK 时展示）
  - `int assetSize`（`> 0` 时展示格式化体积）
  - `bool canInAppDownload`（仅 Android 且匹配到 APK 时为 `true`）
- 样式：复用 `ThemeStore.palette`（`textPrimary`、`textSecondary`、`accent`、`chipBg`、`divider`），不写死暖棕色；更新说明使用 `SingleChildScrollView` + `ConstrainedBox(maxHeight: 260)` 支持长日志滚动且防止小屏溢出。
- 按钮：
  - 次按钮：`稍后再说` → `Navigator.of(ctx).pop(UpdateDialogAction.cancel)`
  - 主按钮：`canInAppDownload ? '立即更新' : '前往 Release 页'` → 返回对应枚举。

#### 5.4.2 `app/lib/features/profile/widgets/update_progress_dialog.dart`（新增）
- **使用 `PopScope(canPop: false)` 替代 `WillPopScope`**，禁止返回键或遮罩误关闭。
- Props：`int progress`、`int receivedBytes`、`int totalBytes`、`VoidCallback onCancel`。
- 进度条：`LinearProgressIndicator(value: progress < 0 ? null : progress.clamp(0, 100) / 100)`，配色使用 `palette.accent` 与 `palette.chipBg`。
- 文本：未知总大小显示 `下载中...`（若有 `receivedBytes > 0` 可追加已下载大小）；已知总大小显示 `${clamped}%` 与 `已下载 / 总大小`。
- 按钮：`取消` → 调用 `onCancel`。

#### 5.4.3 `app/lib/features/profile/profile_screen.dart`（新增）
`StatefulWidget`，使用 `LakeScaffold` + 透明 `AppBar(title: const Text('个人中心'))`：
- **状态字段**：
  - `PackageInfo? _packageInfo;`
  - `bool _isChecking = false;`
  - `bool _isDownloading = false;`（防止重复启动下载）
  - `bool _packageInfoFailed = false;`
  - `final AppUpdateApi _updateApi = AppUpdateApi();`（或在 `dispose()` 中安全关闭 `_updateApi.dio.close(force: false)`？**注意**：若下载中途返回页面应先取消或不要强关导致未完请求异常；更稳妥做法是持有 `CancelToken? _activeCancelToken`，在 `dispose()` 中如未完成则取消，且 `_updateApi.dio` 不强关或仅在无活跃请求时关闭——详细见 §6.2。）
- **`initState()`**：异步读取 `PackageInfo.fromPlatform()`，失败时置 `_packageInfoFailed = true`（不崩溃）。
- **页面结构**（`RefreshIndicator` + `SingleChildScrollView(physics: AlwaysScrollableScrollPhysics())` + `SafeArea(top: false)`）：
  1. **用户信息卡片（`GlassCard`）**：
     - 头像（`56x56` 圆角容器）：若 `user?.avatar` 以 `http://` 或 `https://` 开头，使用 `Image.network`（`errorBuilder` 回退 `assets/icons/app-icon.png`）；否则直接展示 `assets/icons/app-icon.png`（再兜底 `Icons.person_rounded`）。
     - 标题：`user?.displayName ?? '湖畔访客'`。
     - 副标题：`@${user.username}`（`user != null` 时）与 `可见 $visibleCount 个功能模块`（口径同原首页）。
     - 标签 `Wrap`（复用 `StatusBadge`）：
       - `超级管理员` / `普通用户`
       - `数据：全部` / `数据：我创建的`（`access != null`）
       - 当前家庭名称（`activeFamily != null`，纯展示；切换操作放在下方专门卡片避免重复难找）。
  2. **当前家庭卡片（`GlassCard`）**：
     - 左侧图标 `Icons.home_rounded`，展示 `activeFamily.name` 与 `${activeFamily.myRoleLabel} · ${activeFamily.memberCount} 位成员`（无家庭时显示「暂无所属家庭」）。
     - 当 `auth.families.length > 1` 时，右侧显示「切换」胶囊/按钮，点击调用 `_showFamilyPicker()`（从原 `SystemMenuScreen` 迁入，选择后调用 `auth.setCurrentFamilyId(selected, touch: true)` 并 toast）。
  3. **偏好设置卡片（`GlassCard`）**：
     - 左侧 `Icons.palette_outlined` + `昼夜主题` 标题与副标题 `当前：${modeLabel}`；右侧直接复用 `const ThemeSwitcherButton()`。
  4. **关于与应用更新卡片（`GlassCard`）**：
     - 「检查更新」列表项（`Icons.system_update_rounded`）：`_isChecking || _isDownloading` 时禁用点击并显示 `18x18` `CircularProgressIndicator`；否则显示 `Icons.chevron_right_rounded`。
     - 分割线 `Divider(height: 1)`。
     - 「当前版本」列表项（`Icons.info_outline_rounded`）：右侧显示版本文案（加载中显示「读取中...」，失败显示「未知」，成功显示 `v${info.version}` 或带构建号 `v${info.version} (${info.buildNumber})`）。
  5. **退出登录卡片/按钮**：
     - `SizedBox(width: double.infinity, height: 48)` 危险色描边或毛玻璃卡片按钮（图标 `Icons.logout_rounded` + 文案 `退出登录`）。
     - 点击触发 `_confirmLogout()`：
       ```dart
       final ok = await showConfirmDialog(
         context,
         title: '退出登录',
         content: '确定要退出当前账号吗？',
         confirmText: '退出',
         destructive: true,
       );
       if (!ok || !mounted) return;
       final navigator = Navigator.of(context);
       await context.read<AuthStore>().logout();
       if (navigator.mounted) {
         navigator.popUntil((route) => route.isFirst);
       }
       ```
- **`_checkUpdate()` 核心流程**：
  1. 若 `_isChecking || _isDownloading` 直接返回。
  2. `if (_packageInfo == null)` 时先尝试重新调用一次 `PackageInfo.fromPlatform()`；若仍失败，toast「无法读取当前应用版本」并终止（防止以 `'0.0.0'` 误判导致死循环提示更新！）。
  3. 置 `_isChecking = true`，调用 `await _updateApi.fetchLatestRelease()`。
  4. 若返回 `null` → `showAppToast(context, '暂无已发布的正式版本')` 并返回。
  5. 调用 `compareVersions(latest: release.tagName, current: currentVersion)`：
     - 返回 `null` → toast「无法识别最新版本号：${release.tagName}」并返回。
     - 返回 `<= 0` → toast「当前已是最新版本（v$currentVersion）」并返回。
  6. 判断是否支持应用内下载：
     - `final isAndroid = !kIsWeb && defaultTargetPlatform == TargetPlatform.android;`
     - `isAndroid` 时调用 `DeviceAbiHelper.getSupportedAbis()` 并执行 `selectApkAsset(release.assets, abis)`；其他平台 `selectedAsset = null`。
     - `canInAppDownload = isAndroid && selectedAsset != null`。
  7. 弹出 `UpdateConfirmDialog`：
     - `UpdateDialogAction.cancel` / `null` → 返回。
     - `UpdateDialogAction.openReleasePage` → 调用 `_openExternalUrl(release.htmlUrl)`。
     - `UpdateDialogAction.downloadAndInstall` → 调用 `_downloadAndInstall(release, selectedAsset!)`。
- **`_downloadAndInstall(GithubReleaseInfo release, GithubReleaseAsset asset)` 核心流程**：
  1. 置 `_isDownloading = true`。
  2. 计算最终下载 URL：`final downloadUrl = AppConfig.resolveGithubDownloadUrl(asset.browserDownloadUrl);`
  3. 申请临时路径：`final savePath = await installer.tempApkPath(release.tagName);`
  4. 创建 `cancelToken = CancelToken()`（存入 `_activeCancelToken`）、`progressState = ValueNotifier<({int progress, int received, int total})>((progress: 0, received: 0, total: asset.size))`。
  5. **使用独立 `BuildContext? dialogCtx` 管理进度弹窗关闭**：
     - `showDialog<void>(..., barrierDismissible: false, builder: (ctx) { dialogCtx = ctx; ... })`
     - 定义幂等关闭闭包 `void closeDialogSafely() { if (dialogClosed) return; dialogClosed = true; if (dialogCtx != null && dialogCtx!.mounted) { Navigator.of(dialogCtx!).pop(); } }`
  6. 仅在整数百分比变化或完成时更新 `progressState.value`，避免无谓 rebuild。
  7. 取消回调：`userCancelled = true; cancelToken.cancel('user_cancelled'); closeDialogSafely();`。
  8. 下载完成：调用 `closeDialogSafely()`，随后调用 `final result = await installer.install(savePath);`；若 `result.type != ResultType.done && mounted`，弹出错误 toast「无法调起安装：${result.message}」。
  9. 异常处理：先调用 `closeDialogSafely()`；若 `mounted`，区分 `userCancelled`（toast「已取消下载」）与真实失败（toast「下载失败：...」）。
  10. `finally`：清理 `_activeCancelToken = null`、`progressState.dispose()`，并在 `mounted` 时置 `_isDownloading = false`。
- **`_openExternalUrl(String url)`**：
  - `Uri.tryParse(url)` 校验非空且为 `http`/`https` scheme；调用 `launchUrl(uri, mode: LaunchMode.externalApplication)`；失败时 `showAppToast(context, '无法打开页面，请手动访问 GitHub Release', isError: true)`。

#### 5.4.4 [app/lib/features/menu/system_menu_screen.dart](file:///e:/qbb/github/the_milky_way/app/lib/features/menu/system_menu_screen.dart)（修改）
1. **删除顶部整张用户信息卡片**（原第 174-280 行）。
2. **删除已迁移的私有方法与无用 import**：
   - 删除 `_confirmLogout()`（第 79-90 行）
   - 删除 `_showFamilyPicker()`（第 92-146 行）
   - 删除无用 import：`../../core/widgets/theme_switcher.dart`（如仍有其他引用则保留；经核查仅顶部卡片使用了 `ThemeSwitcherButton`）
   - 新增 import：`../profile/profile_screen.dart`
   - 保留 `build()` 中 `final user = auth.user;` 用于 Dock「我的」头像渲染（`access` 与 `activeFamily` 如不再使用需一并删除变量声明，避免 lint 警告）。
3. **保留搜索框**：顶部内边距从 `EdgeInsets.symmetric(horizontal: 16, vertical: 6)` 调整为 `EdgeInsets.fromLTRB(16, 14, 16, 6)`。
4. **模块网格底部留白固定**：`padding: const EdgeInsets.fromLTRB(16, 8, 16, 108)`，防止最后一行被常驻 Dock 遮挡。
5. **底部 Dock 改为常驻渲染**（移除 `if (dockItems.isNotEmpty)` 外层条件）：
   - 左侧原「最近访问」纯文本替换为 `_ProfileDockButton`（`InkWell`，`borderRadius: BorderRadius.circular(14)`）：
     - 上方 `36x36` 圆形/圆角头像（优先 `http/https` 网络图，失败或无头像显示 `assets/icons/app-icon.png`，再兜底 `Icons.person_rounded`）。
     - 下方 `2px` 间距 + `Text('我的', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: palette.textPrimary))`。
     - `onTap`：`Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const ProfileScreen()))`。
   - 仅在 `dockItems.isNotEmpty` 时渲染中间竖线分割线（`1x26`）及最多 3 个最近访问模块快捷按钮。
   - **视觉对称校验**：当 `dockItems` 为空时，Dock 自动收缩为居中胶囊（只含「我的」按钮），水平内边距 `horizontal: 20, vertical: 8` 保证不显得过窄。

---

## 6. 边界条件、异常处理与防新 Bug 设计

### 6.1 对照防新 Bug 自检表

| 检查维度 | 潜在风险 | 落地方案 |
| --- | --- | --- |
| **调用方全覆盖** | 移除 `SystemMenuScreen` 顶部卡片及 `_confirmLogout` / `_showFamilyPicker` 后是否破坏其他调用方？ | 全库搜索确认 `SystemMenuScreen` 仅由 `main.dart` `_AuthGate` 实例化，无外部调用方；`ThemeSwitcherButton` 完整复用在 `ProfileScreen`。 |
| **路由栈与登出一致性** | 在 `ProfileScreen` 退出登录后，`_AuthGate` 切换了 `home` 但已 `push` 的 `ProfileScreen` 留在栈顶导致界面卡死。 | **核心防 Bug 点**：在 `ProfileScreen._confirmLogout()` 中，提前捕获 `navigator = Navigator.of(context)`，`await auth.logout()` 后执行 `if (navigator.mounted) navigator.popUntil((route) => route.isFirst);`。 |
| **状态与数据一致** | 个人页切换家庭 / 主题后返回首页，首页是否同步？检查更新是否会并发重复请求？ | 家庭与主题均由全局 `AuthStore` / `ThemeStore` 驱动，自动同步；`_isChecking` 与 `_isDownloading` 双重守卫防重复点击。 |
| **边界与异常输入** | ① GitHub 仓库目前无 Release 返回 `404`；② API 限流 `403/429`；③ `tag_name` 非 SemVer；④ `PackageInfo` 失败；⑤ `release` 无 `.apk` 附件；⑥ `tag_name` 含 `/` 等非法文件名字符；⑦ `avatar` 非完整 URL 或加载失败。 | ① `404` 专门返回 `null` 友好提示「暂无已发布的正式版本」；② 识别限流头提示稍后再试；③ `compareVersions` 返回 `null` 安全中断；④ 拒绝以 `'0.0.0'` 误比对；⑤ 自动降级为「前往 Release 页」；⑥ `sanitizeFileNameSegment` 清洗文件名；⑦ 仅对 `http/https` 使用 `Image.network` 并配 `errorBuilder`。 |
| **向后兼容与多平台安全** | ① `dart:io` 的 `Platform` 在 Flutter Web 崩；② `WillPopScope` 在 Flutter 3.13+ 弃用；③ Android 11+ `url_launcher` 无 `<queries>` 导致 `launchUrl` 返回 `false`；④ 未知来源安装权限未声明；⑤ 热重载未重编原生导致 `MethodChannel` 抛 `MissingPluginException`。 | ① 统一用 `kIsWeb` + `defaultTargetPlatform`；② 改用 `PopScope(canPop: false)`；③ `AndroidManifest.xml` 补齐 `<queries>` `https` intent；④ 补齐 `REQUEST_INSTALL_PACKAGES`；⑤ `DeviceAbiHelper` 捕获异常降级返回空列表。 |
| **生命周期与资源释放** | ① 检查更新或下载未结束时用户按返回退出个人页，回调触发 `setState` on disposed 或 `pop` 误弹页面；② 取消/失败遗留残缺 APK；③ `ValueNotifier` 泄漏。 | ① 所有异步回调整段校验 `mounted`；② 进度弹窗用独立 `dialogCtx` + `dialogClosed` 幂等关闭；③ `ProfileScreen.dispose()` 取消活跃 `_activeCancelToken`；④ `ApkInstaller.download()` 异常/取消必删半成品；⑤ `finally` 释放 `progressState.dispose()`。 |
| **存量路径防回归** | ① 无最近访问记录时底部无个人页入口；② 底部 Dock 遮挡模块网格最后一行；③ 首页搜索过滤失效；④ `SystemMenuScreen` 留有 unused import/variable 导致 `flutter analyze` 警告。 | ① 移除 `if (dockItems.isNotEmpty)` 外层守卫；② `GridView` 底部 `padding` 固定为 `108`；③ 完整保留搜索栏逻辑；④ 清理迁出后的死代码并跑 `flutter analyze`。 |

### 6.2 下载中途返回 / 取消的细节保障
- 进度弹窗使用 `PopScope(canPop: false)` + `barrierDismissible: false`，正常情况下用户必须点击弹窗上的「取消」才能关闭，因此不会在下载进行中直接退回 `ProfileScreen`。
- 若因极端情况（如 `ProfileScreen` 宿主被外部移除/强制退出登录导致路由销毁）触发 `dispose()`，则调用 `_activeCancelToken?.cancel('page_disposed')`，触发 `ApkInstaller.download()` 的清理分支，保证不留脏文件、不产生未捕获异常。
- 若使用 `GITHUB_PROXY_PREFIX` 且代理下载失败，直接给出失败 toast（不自动静默回退切换未知来源 URL，避免用户误解或安全边界模糊）。

### 6.3 历史数据与旧客户端兼容
- 本次改动不修改本地 `SharedPreferences` 既有键名与结构（`milky_way_auth_tokens`、`milky_way_current_family_id`、`milky_way_theme_preference` 等）。
- 不修改服务端任何 API 契约，旧版 APP 仍可正常登录和使用业务模块。

---

## 7. 实施注意事项与约束红线

> 本节面向零前置上下文直接接手施工的新对话，务必逐条遵守。

### 7.1 禁止触碰与范围红线
- **只改 `app/` 目录**：严禁修改 `backend/`、`frontend/`、`weapp/`、`web/`、`docs/time.json`（工时记录只通过 `.agents/skills/task-time-tracker/scripts/record_time.py` 维护）。
- **严禁禁用 TLS 校验**：`AppUpdateApi` 中绝对不要复制 `milky_flutter` 的 `client.badCertificateCallback = (cert, host, port) => true;`。
- **严禁照抄 `milky_flutter` 的 `isqbb: true` 头与 `WRITE_EXTERNAL_STORAGE` 权限**。
- **严禁添加占位功能**：不要在个人页添加「修改密码」假入口或「三击版本号彩蛋」。
- **不要改动 `ApiClient`（`app/lib/core/network/api_client.dart`）**：检查更新必须走独立的 `AppUpdateApi`（独立 `Dio`），以免携带业务 Bearer Token 给 GitHub 或在非 200 时误触发业务 refreshToken/登出。
- **不要在本次顺手升级 `app/pubspec.yaml` 中无关的现有依赖版本或修改 `android/app/build.gradle.kts` 签名配置**。
- **遵守项目 `AGENTS.md` 强制要求**：
  - 任务开始/结束必须调用 `record_time.py start` / `finish` 记录工时。
  - 所有新增/修改代码与配置注释必须优先使用清晰、准确的**简体中文**。

### 7.2 环境、配置与前置依赖
- **Flutter SDK 路径提醒**：本轮调研环境中系统 `PATH` 未包含 `flutter` 命令，也未在常见路径（`E:\flutter`、`C:\flutter`、`C:\src\flutter`、`D:\flutter`）命中。施工对话在执行 `flutter pub get` / `flutter analyze` / `flutter test` / `flutter build` 前，需先确认本机 Flutter SDK 实际安装路径（或让用户提供），再加入当前会话 PATH 执行。
- **GitHub 仓库当前状态**：实测 `Liu7i-67/the_milky_way` 为 public 仓库，但**目前没有任何 Release**（`GET /releases/latest` 返回 `404`）。因此联调测试时：
  - 未发版状态预期弹出「暂无已发布的正式版本」toast（这是**正常预期**，并非 bug）。
  - 完整验证「发现新版本 → 下载 → 安装」闭环时，可通过临时降低本地测试版本号（仅测试时用 `--build-name` 或单测 mock `Dio`）+ 真实创建测试 Release 或在单测中 mock 响应完成验证。
- **国内网络与代理参数**：构建支持可选参数：
  ```powershell
  flutter build apk --split-per-abi --dart-define=GITHUB_PROXY_PREFIX=https://你的代理域名
  ```
  不传时默认直连 GitHub。
- **Android 打包签名一致性提醒**：Android 系统要求覆盖安装的新旧 APK 签名一致。目前 `app/android/app/build.gradle.kts` 的 `release` 构建仍使用 `debug` 签名（见第 33-37 行 `signingConfig = signingConfigs.getByName("debug")`）。若后续切换为正式 keystore，请确保所有发布包统一签名，否则下载覆盖安装会被系统拒绝。

### 7.3 易错点与调研踩坑提醒
1. **`ProfileScreen` 登出必须 `popUntil(isFirst)`**：`main.dart` 的 `_AuthGate` 不会自动弹出二级路由！漏做会导致退出登录后停留在个人页。
2. **`WillPopScope` 已弃用**：必须使用 `PopScope(canPop: false)` 替代 `milky_flutter` 里的旧写法。
3. **Android 端 `MainActivity.kt` 修改需完整重启编译**：仅热重载（Hot Reload）不会生效新的 `MethodChannel`，验证 ABI 匹配时须重新 `flutter run` / `flutter build`。
4. **`x86` vs `x86_64` 文件名子串误命中**：`'app-x86_64-release.apk'.contains('x86')` 为 `true`！匹配 `x86` 时必须显式排除包含 `x86_64` 的项。
5. **Android `open_filex` 与 `FileProvider`**：施工后务必在 Android 真机（Android 8+ / 11+）测试一次「调起安装界面」，确认系统正常弹出「安装未知应用」授权或安装确认页。
6. **GitHub API 请求头必带 `User-Agent`**：缺失会被 GitHub 直接拒绝（403）。
7. **无 `recentModules` 时的 Dock 布局**：注意移除 `if (dockItems.isNotEmpty)` 后，空状态下的分割线也必须隐藏，避免孤立竖线。
8. **`SystemMenuScreen` 清理死变量**：迁走顶部卡片后检查 `access`、`activeFamily`、`ThemeSwitcherButton` 等是否变更为未使用，确保 `flutter analyze` 零 warning。
9. **遵循 `AGENTS.md` 筛选抽屉规则**：本次个人页与首页均未新增业务筛选控件，搜索框为原首页既有功能保持不动。

### 7.4 本轮沟通的补充约定
- 首页顶部卡片移走，**搜索框保留在首页**。
- 底部 Dock **常驻显示**，替换「最近访问」文字位为「我的」入口，保留最多 3 个最近访问模块图标。
- 更新依赖完全对齐 `milky_flutter`（引入 `dio`、`package_info_plus`、`path_provider`、`open_filex`、`url_launcher`）。
- 仅检查 GitHub 正式 Release（`/releases/latest`），支持可选 `v` 前缀 SemVer 比较、多 ABI 优先匹配并回退 universal / 首个 `.apk`。
- 个人页不包含「修改密码」占位项与三击彩蛋；默认直连 GitHub，`--dart-define` 预留代理前缀；iOS 跳转 Release 网页。

---

## 8. 分步实施计划

- **Step 1：依赖与 Android 原生配置**
  - 修改 `app/pubspec.yaml`、`app/android/app/src/main/AndroidManifest.xml`、`app/android/app/src/main/kotlin/cn/llylq/the_milky_way/MainActivity.kt`。
  - 前置依赖：无。
  - 自检：执行 `flutter pub get` 成功无冲突。

- **Step 2：配置、模型与纯工具层**
  - 修改 `app/lib/core/config/app_config.dart`。
  - 新增 `app/lib/models/github_release_model.dart`、`app/lib/core/utils/version_utils.dart`、`app/lib/core/utils/device_abi_helper.dart`。
  - 前置依赖：Step 1。
  - 自检：逻辑无 `dart:io` 直接依赖，可独立单测。

- **Step 3：更新 API 服务与 APK 下载安装器**
  - 新增 `app/lib/services/app_update_api.dart`、`app/lib/core/utils/apk_installer.dart`。
  - 前置依赖：Step 1、Step 2。
  - 自检：确认无 `badCertificateCallback => true`，无 `isqbb` 头，超时分离，半成品异常清理完整。

- **Step 4：更新弹窗组件与个人页**
  - 新增 `app/lib/features/profile/widgets/update_confirm_dialog.dart`、`app/lib/features/profile/widgets/update_progress_dialog.dart`、`app/lib/features/profile/profile_screen.dart`。
  - 前置依赖：Step 2、Step 3。
  - 自检：确认使用 `PopScope(canPop: false)`、登出调用 `popUntil((route) => route.isFirst)`、主题三态全部适配。

- **Step 5：改造首页 `SystemMenuScreen`**
  - 移除顶部用户卡片及已迁出方法与无用 import，保留搜索框，固定网格底部 `padding: 108`，底部 Dock 常驻显示并将「最近访问」槽位替换为「我的」入口跳转 `ProfileScreen`。
  - 前置依赖：Step 4。
  - 自检：无死代码/unused import 警告。

- **Step 6：补充单元测试并执行全量校验**
  - 新增 `app/test/version_utils_test.dart`、`app/test/github_release_model_test.dart`（可选补充 `SystemMenuScreen` / `ProfileScreen` widget 测试）。
  - 执行 `flutter analyze` 与 `flutter test`（以及具备环境时构建 Android APK 真机自测）。
  - 前置依赖：Step 5。
  - 自检：`flutter analyze` 0 error / 0 warning，全部测试通过。

---

## 9. 测试与验收方案

### 9.1 新增功能测试用例

**单元测试（自动化）**：
1. `version_utils_test.dart`：
   - `parseSemVerParts`：`v1.2.3`、`V1.2.3+5`、`1.2`、`1.0.0-beta.1`、非法字符串（`nightly`、`''`、`v-1.0`）。
   - `compareVersions`：`1.0.1 > 1.0.0`、`v1.2 > 1.1.9`、`1.0 == 1.0.0`、`v1.0.0+10 == 1.0.0+1`、`0.9.9 < 1.0.0`、无法解析返回 `null`。
   - `sanitizeFileNameSegment`：过滤 `/`、`\`、`:`、`..`、空格与超长字符串。
   - `selectApkAsset`：空列表返回 `null`；单 APK 直接返回；`['arm64-v8a']` 精确匹配 arm64 包；`['x86']` 不误命中 `x86_64`；未知 ABI 回退 `universal` 包；无 `universal` 回退不含 ABI 的通用包或首个 `.apk`；忽略非 `.apk` 附件（如 `.sha256`、`.zip`）。
2. `github_release_model_test.dart`：
   - 完整 GitHub `/releases/latest` JSON 解析。
   - 字段缺失（缺 `body`、`assets`、`html_url`、`size`）时兜底不崩溃。
   - `assets` 中混入异常元素时防御过滤。

**Widget / 手动验收（正常路径 + 边界异常）**：
1. **首页改造**：
   - 顶部不再显示用户信息卡片，仅保留搜索框与模块网格。
   - 搜索框仍可按名称/描述/编码过滤模块。
   - 当 `recentModules` 为空时，底部 Dock 仍居中显示「我的」入口且无孤立竖线；当有 1~3 个最近访问时，左侧为「我的」入口，中间有竖线，右侧展示对应图标且点击可正常进入模块。
   - 模块网格滚动到底部时，最后一行卡片不被 Dock 遮挡。
2. **个人页迁移功能**：
   - 点击「我的」进入个人页，展示昵称、用户名、可见模块数、超级管理员/普通用户徽章、数据范围徽章、当前家庭信息。
   - 昼夜主题切换（自动/日间/黄昏/夜间）在个人页实时生效，返回首页后同步保持。
   - 多家庭账号点击「切换」弹出底部面板，切换成功 toast 提示，返回首页后状态同步；单家庭账号不显示「切换」操作。
   - 点击「退出登录」→ 取消则停留个人页；确认则清理登录态并回到小黄鸭湖面登录页（**重点核验不卡在个人页**）。
   - 下拉刷新可正常刷新权限与家庭列表。
3. **检查更新链路**：
   - 当前无 Release（404）：点击检查更新提示「暂无已发布的正式版本」，无异常红框或崩溃。
   - 已是最新或高于线上版本：提示「当前已是最新版本」。
   - 有新版本（Mock 或测试 Release）：弹出确认框展示当前/最新版本号、包名/大小与更新日志；长更新日志可滚动不溢出。
   - 有新版本但无 APK 资产（或 iOS/Web）：主按钮显示「前往 Release 页」，点击拉起外部浏览器打开 Release 网页。
   - Android 正常下载：进度弹窗实时刷新进度、屏蔽返回键与遮罩点击；点击取消可立即中止、关闭弹窗、清理临时 APK 并提示「已取消下载」。
   - Android 下载完成：自动关闭进度弹窗并调起系统安装界面；模拟未授权安装未知应用时弹出错误提示不静默失败。
   - 断网 / 超时 / API 限流：均有清晰的中文提示，且 `_isChecking` / `_isDownloading` 正常复位允许重试。

### 9.2 存量功能回归检查清单
- 未登录启动显示小黄鸭湖面登录页（`app/test/widget_test.dart`）。
- 登录后进入各业务模块（`users`、`families`、`roles`、`permissions`、`data_dict`、`diary`）正常，访问上报后返回首页底部 Dock 实时更新最近访问图标。
- 昼夜主题本地持久化，重启 APP 后保持所选模式。

### 9.3 自动化校验命令
在 `e:\qbb\github\the_milky_way\app` 目录下执行（确保 `flutter` 已在 PATH 中）：
```powershell
flutter pub get
flutter analyze
flutter test
# 若需构建验证 Android 原生（含 MainActivity.kt 与 Manifest）：
flutter build apk --split-per-abi
```

---

## 10. 风险评估与回滚方案

| 风险 | 影响 | 缓解措施 |
| --- | --- | --- |
| 国内直连 GitHub 慢或不稳定 | 检查更新超时或 APK 下载中断 | 检查与下载超时分离（15s / 5min）；已预留 `--dart-define=GITHUB_PROXY_PREFIX=...` 构建期注入加速代理；异常友好提示且不留半成品。 |
| GitHub 未认证 API 限流（60 次/小时/IP） | 同一网络出口频繁点击检查更新返回 403/429 | 本方案仅手动点击触发检查，不做启动自动轮询；捕获限流状态给予明确提示。 |
| 新旧包签名不一致导致覆盖安装失败 | Android 系统提示「签名冲突/应用未安装」 | 提醒发版流程保持同一 keystore（当前 `release` 为 `debug` 签名，切换正式签名需通知用户卸载重装一次）。 |
| `open_filex` 在特定 Android 机型调起失败 | 下载完成后无安装界面 | 检查 `OpenResult.type != ResultType.done` 并 toast 具体错误信息，同时确保 `REQUEST_INSTALL_PACKAGES` 已声明。 |
| `flutter pub get` 依赖版本与 Dart 3.13.5 存在微调 | 安装依赖失败 | 若某插件版本约束冲突，在保持同五大依赖的前提下按 `pub` 提示升级至最新兼容版本，并在 PR/提交说明中记录。 |

### 回滚方案
本次改造**完全局限在 `app/` 客户端**，无后端、数据库或存量本地存储结构变更。如发现严重回归，直接通过 Git 回滚本次提交即可恢复首页与无依赖状态（`git revert <commit>`），零数据残留风险。
