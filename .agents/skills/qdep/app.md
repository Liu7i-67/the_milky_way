# qdep App 打包与发布子文档（`app`）

仅在需要打包或发布 `the_milky_way` Flutter App（Android APK）时读取本文档。通用策略与禁止事项见 [SKILL.md](SKILL.md)。

## App 环境信息

| 项目 | 值 |
| --- | --- |
| 本地源码目录 | `app/`（Flutter） |
| 版本号来源 | `app/pubspec.yaml` 中的 `version: <versionName>+<buildNumber>`（例如 `1.0.0+1`） |
| 默认打包架构 | **分架构打包**（`--split-per-abi`：产出 `arm64-v8a`、`armeabi-v7a`、`x86_64` 等独立 APK） |
| Flutter 原始输出目录 | `app/build/app/outputs/flutter-apk/` |
| 本地归档目录（默认） | `local/app-releases/v<versionName>-b<buildNumber>/`（位于 `.gitignore` 忽略的 `local/` 下，不入库） |
| 产物命名规范 | `the_milky_way-v<versionName>-b<buildNumber>-<abi>.apk`（不含 `+`，避免 URL/文件系统转义问题） |
| GitHub 仓库 | `Liu7i-67/the_milky_way` |
| GitHub CLI（`gh`） | 优先读取 `PATH`，未配置时使用 `E:\qbb\gitcli\gh.exe` |
| Release Tag 规范 | `app-v<versionName>`（同版本多次正式包可追加 `-b<buildNumber>`，如 `app-v1.0.0-b2`） |

> **触发模式说明**：
> - **默认模式（本地打包）**：用户仅说「qdep app」「用 qdep 打包 app」等，**未特别说明「正式打包」**时，仅在本地完成分架构打包与带版本号归档，**不创建 GitHub Release、不上传产物**。
> - **正式打包模式（GitHub Release）**：仅当用户**明确特别说明「正式打包」**（或明确要求创建 GitHub Release 并上传产物）时，才在本地构建归档后执行 GitHub Release 创建与产物上传。

## 标准流程

### 1. 递增版本号（默认）并定位 Flutter SDK

- **默认自动递增小版本号**：每次打包时，若用户**未明确指定版本号**或**未说明不递增版本号**，自动将 `app/pubspec.yaml` 中的 `version: <major>.<minor>.<patch>+<buildNumber>` 的小版本号（`patch`）和构建号（`buildNumber`）各 **`+1`**（例如 `1.0.0+1` → `1.0.1+2`）并写回文件后再打包：
  ```powershell
  $pubspecPath = "app/pubspec.yaml"
  $raw = Get-Content -Path $pubspecPath -Raw
  if ($raw -notmatch '(?m)^version:\s*(\d+)\.(\d+)\.(\d+)(?:\+(\d+))?\s*$') {
    throw "无法解析 app/pubspec.yaml 中的 version 字段"
  }
  $major = [int]$Matches[1]
  $minor = [int]$Matches[2]
  $patch = [int]$Matches[3]
  $build = if ($Matches[4]) { [int]$Matches[4] } else { 0 }

  # 若用户未特殊说明，则小版本号与构建号各 +1
  $nextPatch = $patch + 1
  $nextBuild = $build + 1
  $versionName = "$major.$minor.$nextPatch"
  $buildNumber = "$nextBuild"
  $versionLine = "$versionName+$buildNumber"
  $versionTag = "v$versionName-b$buildNumber"

  $updated = [regex]::Replace(
    $raw,
    '(?m)^version:\s*\S+',
    "version: $versionLine",
    1
  )
  [System.IO.File]::WriteAllText((Resolve-Path $pubspecPath), $updated, (New-Object System.Text.UTF8Encoding($false)))
  Write-Host "已递增 App 版本: $major.$minor.$patch+$build -> $versionLine (归档标识: $versionTag)"
  ```
- 若用户明确指定了目标版本号或明确说明本次不递增版本号，则跳过上述 `+1` 步骤，按用户要求使用对应版本号。
- 若当前 shell 中 `flutter` 不在 `PATH`，优先从 `app/android/local.properties`（`flutter.sdk`）、`app/.dart_tool/package_config.json` 或本机常见路径（如 `E:\qbb\soft\flutter\bin\flutter.bat`）定位 `flutter.bat`：
  ```powershell
  $flutterCmd = (Get-Command flutter -ErrorAction SilentlyContinue).Source
  if (-not $flutterCmd -and (Test-Path "app/android/local.properties")) {
    $sdkMatch = Select-String -Path "app/android/local.properties" -Pattern "^flutter\.sdk=(.+)$"
    if ($sdkMatch) {
      $sdkDir = $sdkMatch.Matches[0].Groups[1].Value.Trim() -replace '\\\\', '\'
      $candidate = Join-Path $sdkDir 'bin\flutter.bat'
      if (Test-Path $candidate) { $flutterCmd = $candidate }
    }
  }
  if (-not $flutterCmd -and (Test-Path "app/.dart_tool/package_config.json")) {
    $pkgJson = Get-Content "app/.dart_tool/package_config.json" -Raw | ConvertFrom-Json
    $flutterPkg = $pkgJson.packages | Where-Object { $_.name -eq 'flutter' } | Select-Object -First 1
    if ($flutterPkg) {
      $sdkRoot = ($flutterPkg.rootUri -replace '^file:///', '' -replace '/packages/flutter$', '') -replace '/', '\'
      $candidate = Join-Path $sdkRoot 'bin\flutter.bat'
      if (Test-Path $candidate) { $flutterCmd = $candidate }
    }
  }
  if (-not $flutterCmd) { throw "未找到 Flutter SDK，请先配置 PATH 或检查 app/android/local.properties" }
  Write-Host "使用 Flutter: $flutterCmd"
  ```
- 若为**正式打包**，请在汇报中注明本次自动递增前后的版本号变化（若用户明确指定版本则按指定值处理）。

### 2. 分架构打包（Android Release APK）

- 进入 `app/` 目录执行分架构 Release 打包：
  ```powershell
  Push-Location app
  try {
    & $flutterCmd build apk --release --split-per-abi
    if ($LASTEXITCODE -ne 0) { throw "Flutter 打包失败，退出码: $LASTEXITCODE" }
  } finally {
    Pop-Location
  }
  ```
- 常见说明：
  - 当前 `app/android/app/build.gradle.kts` 默认使用 debug 签名配置；如用户后续配置了正式签名（`key.properties` / keystore），按项目 Gradle 配置自动生效。
  - 若需要指定生产后端地址，可附加 `--dart-define=API_BASE_URL=https://api.llylq.cn`（默认已指向 `https://api.llylq.cn`）。

### 3. 按版本号重命名并归档到本地

- 将本次分架构构建产物复制到 `local/app-releases/v<versionName>-b<buildNumber>/`，并统一重命名为包含当前版本号的文件名：
  ```powershell
  $srcDir = "app/build/app/outputs/flutter-apk"
  $outDir = "local/app-releases/$versionTag"
  if (Test-Path $outDir) { Remove-Item -Path "$outDir/*" -Force }
  New-Item -ItemType Directory -Path $outDir -Force | Out-Null

  $abiApks = Get-ChildItem -Path $srcDir -Filter "app-*-release.apk"
  if (-not $abiApks) { throw "未在 $srcDir 找到分架构 release APK 产物" }

  $archivedFiles = @()
  foreach ($apk in $abiApks) {
    # 提取架构名（例如 app-arm64-v8a-release.apk -> arm64-v8a）
    if ($apk.Name -match '^app-(.+)-release\.apk$') {
      $abi = $Matches[1]
    } else {
      $abi = $apk.BaseName
    }
    $targetName = "the_milky_way-$versionTag-$abi.apk"
    $targetPath = Join-Path $outDir $targetName
    Copy-Item -Path $apk.FullName -Destination $targetPath -Force
    $hash = (Get-FileHash -Path $targetPath -Algorithm SHA256).Hash.ToLower()
    $sizeMB = [math]::Round((Get-Item $targetPath).Length / 1MB, 2)
    Write-Host "已归档: $targetPath ($sizeMB MB) SHA256=$hash"
    $archivedFiles += $targetPath
  }
  ```
- 若本次**未说明「正式打包」**，至此流程结束：向用户汇报当前版本号、归档目录、各架构 APK 文件名、体积与 SHA256，并明确说明仅在本地打包，未创建 GitHub Release。

### 4. 创建 GitHub Release 并上传产物（仅「正式打包」时执行）

- **前置检查**：
  1. 检查本地是否存在未提交的代码改动（尤其是 `app/`）：如有，先提示用户确认是否需要通过 `/qgit` 提交推送后再打正式 Release（避免代码与 Release 不一致）。
  2. 定位并检查 GitHub CLI（`gh`）是否已完成鉴权（`PATH` 中未找到时回退到 `E:\qbb\gitcli\gh.exe`）：
     ```powershell
     $ghCmd = (Get-Command gh -ErrorAction SilentlyContinue).Source
     if (-not $ghCmd -and (Test-Path "E:\qbb\gitcli\gh.exe")) {
       $ghCmd = "E:\qbb\gitcli\gh.exe"
     }
     if (-not $ghCmd) { throw "未找到 gh CLI，请先安装或确认 E:\qbb\gitcli\gh.exe 存在" }
     & $ghCmd --version
     & $ghCmd auth status
     ```
     - 若 `gh` 未登录，**立即停止并明确提示用户**：可运行 `& "$ghCmd" auth login` 完成登录，或提供具备 `repo` 权限的 Token 后再继续通过 GitHub REST API 上传。**禁止**在无鉴权条件下伪造发布结果。
- **创建 Release 并上传全部架构 APK**：
  ```powershell
  $releaseTag = "app-v$versionName"
  $releaseTitle = "App v$versionName ($buildNumber)"
  $notes = "本次构建包含分架构 Android Release APK（版本：$versionName+$buildNumber）。"
  # 若同名 Tag 的 Release 已存在，先停下向用户确认是否改用 app-v<versionName>-b<buildNumber> 或覆盖附件
  & $ghCmd release create $releaseTag $archivedFiles `
    --repo "Liu7i-67/the_milky_way" `
    --title $releaseTitle `
    --notes $notes
  if ($LASTEXITCODE -ne 0) { throw "GitHub Release 创建或上传失败，退出码: $LASTEXITCODE" }
  ```
- **校验发布结果**：
  ```powershell
  & $ghCmd release view $releaseTag --repo "Liu7i-67/the_milky_way" --json url,tagName,assets
  ```
- 向用户简洁汇报：
  - 模式（正式打包 / GitHub Release）
  - 版本号与 Release Tag、标题
  - 本地归档路径、各架构 APK 文件名、体积与 SHA256
  - GitHub Release 页面链接及已上传附件清单

## App 打包禁止事项

- 禁止在用户未特别说明「正式打包」时擅自创建 GitHub Release 或上传产物。
- 禁止将 `.apk` 构建产物或 `local/app-releases/` 提交到 Git 仓库。
- 禁止使用 `universal` 单包替代分架构打包（除非用户明确要求）。
- 禁止在同名 Release Tag 已存在时擅自删除或覆盖线上已发布 Release；必须先向用户确认。
- 禁止未经用户确认擅自修改签名配置，或在用户明确指定版本号/要求不递增时擅自改动 `app/pubspec.yaml` 版本号。
