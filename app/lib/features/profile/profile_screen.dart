import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../core/config/app_config.dart';
import '../../core/theme/app_theme.dart';
import '../../core/theme/theme_store.dart';
import '../../core/utils/apk_installer.dart';
import '../../core/utils/device_abi_helper.dart';
import '../../core/utils/version_utils.dart';
import '../../core/widgets/common_widgets.dart';
import '../../core/widgets/glass_card.dart';
import '../../core/widgets/theme_switcher.dart';
import '../../models/github_release_model.dart';
import '../../services/app_update_api.dart';
import '../../stores/auth_store.dart';
import '../menu/module_registry.dart';
import 'widgets/update_confirm_dialog.dart';
import 'widgets/update_progress_dialog.dart';

/// 个人中心页面：承接原首页顶部信息与操作，并提供版本号展示与 GitHub Release 检查更新
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final AppUpdateApi _updateApi = AppUpdateApi();
  PackageInfo? _packageInfo;
  bool _packageInfoFailed = false;
  bool _isChecking = false;
  bool _isDownloading = false;
  CancelToken? _activeCancelToken;

  @override
  void initState() {
    super.initState();
    _loadPackageInfo();
  }

  @override
  void dispose() {
    // 页面销毁时取消仍在进行的下载任务，防止泄漏或残留半成品
    _activeCancelToken?.cancel('page_disposed');
    super.dispose();
  }

  Future<void> _loadPackageInfo() async {
    try {
      final info = await PackageInfo.fromPlatform();
      if (!mounted) return;
      setState(() {
        _packageInfo = info;
        _packageInfoFailed = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _packageInfoFailed = true);
    }
  }

  int _resolveVisibleModuleCount(AuthStore auth) {
    if (auth.access != null) {
      return auth.access!.menus.length;
    }
    if (auth.isSuperAdmin) {
      return ModuleRegistry.fallbackModules.length;
    }
    return 0;
  }

  String _timeModeLabel(TimeMode mode) {
    switch (mode) {
      case TimeMode.day:
        return '日间';
      case TimeMode.dusk:
        return '黄昏';
      case TimeMode.night:
        return '夜间';
    }
  }

  String _versionDisplayText() {
    final info = _packageInfo;
    if (info != null) {
      final build = info.buildNumber.trim();
      final display = formatVersionDisplay(info.version);
      return build.isNotEmpty ? '$display ($build)' : display;
    }
    return _packageInfoFailed ? '未知' : '读取中...';
  }

  Future<void> _confirmLogout() async {
    final ok = await showConfirmDialog(
      context,
      title: '退出登录',
      content: '确定要退出当前账号吗？',
      confirmText: '退出',
      destructive: true,
    );
    if (!ok || !mounted) return;

    // 先捕获 Navigator，logout 后显式退回根路由以防二级页面滞留栈顶
    final navigator = Navigator.of(context);
    await context.read<AuthStore>().logout();
    if (navigator.mounted) {
      navigator.popUntil((route) => route.isFirst);
    }
  }

  Future<void> _showFamilyPicker() async {
    final auth = context.read<AuthStore>();
    final palette = context.read<ThemeStore>().palette;
    if (auth.families.length <= 1) return;
    final activeId = auth.activeFamily?.id;

    final selected = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 4, 20, 12),
              child: Text(
                '切换当前家庭',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
              ),
            ),
            ...auth.families.map((family) {
              final isCurrent = family.id == activeId;
              return ListTile(
                leading: CircleAvatar(
                  backgroundColor: palette.accentSoft,
                  child: Icon(Icons.home_rounded, color: palette.accent),
                ),
                title: Text(
                  family.name,
                  style: TextStyle(
                    fontWeight: isCurrent ? FontWeight.w700 : FontWeight.w500,
                  ),
                ),
                subtitle:
                    Text('${family.myRoleLabel} · ${family.memberCount} 位成员'),
                trailing: isCurrent
                    ? Icon(Icons.check_circle_rounded, color: palette.accent)
                    : null,
                onTap: () => Navigator.of(ctx).pop(family.id),
              );
            }),
            const SizedBox(height: 12),
          ],
        ),
      ),
    );

    if (selected != null && selected != activeId && mounted) {
      final target = auth.families.firstWhere((f) => f.id == selected);
      await auth.setCurrentFamilyId(selected, touch: true);
      if (mounted) {
        showAppToast(context, '已切换至「${target.name}」');
      }
    }
  }

  Future<void> _checkUpdate() async {
    if (_isChecking || _isDownloading) return;

    // 若尚未读取到当前版本号，先补读一次，严禁用 0.0.0 误比对
    if (_packageInfo == null) {
      await _loadPackageInfo();
      if (!mounted) return;
      if (_packageInfo == null) {
        showAppToast(context, '无法读取当前应用版本，请稍后重试', isError: true);
        return;
      }
    }

    setState(() => _isChecking = true);
    try {
      final currentVersion = _packageInfo!.version;
      final release = await _updateApi.fetchLatestRelease();
      if (!mounted) return;

      if (release == null) {
        showAppToast(context, '暂无已发布的正式版本');
        return;
      }

      final cmp = compareVersions(
        latest: release.tagName,
        current: currentVersion,
      );
      if (cmp == null) {
        showAppToast(
          context,
          '无法识别最新版本号：${release.tagName}',
          isError: true,
        );
        return;
      }
      if (cmp <= 0) {
        showAppToast(
          context,
          '当前已是最新版本（${formatVersionDisplay(currentVersion)}）',
        );
        return;
      }

      final isAndroid =
          !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
      GithubReleaseAsset? selectedAsset;
      if (isAndroid) {
        final abis = await DeviceAbiHelper.getSupportedAbis();
        selectedAsset = selectApkAsset(release.assets, abis);
      }
      if (!mounted) return;

      final canInAppDownload = isAndroid && selectedAsset != null;
      final action = await showDialog<UpdateDialogAction>(
        context: context,
        builder: (_) => UpdateConfirmDialog(
          currentVersion: currentVersion,
          newVersion: release.tagName,
          changelog: release.body,
          assetName: selectedAsset?.name,
          assetSize: selectedAsset?.size ?? 0,
          canInAppDownload: canInAppDownload,
        ),
      );

      if (!mounted || action == null || action == UpdateDialogAction.cancel) {
        return;
      }

      if (action == UpdateDialogAction.openReleasePage) {
        await _openExternalUrl(release.htmlUrl);
      } else if (action == UpdateDialogAction.downloadAndInstall &&
          selectedAsset != null) {
        await _downloadAndInstall(release, selectedAsset);
      }
    } catch (err) {
      if (!mounted) return;
      showAppToast(context, '检查更新失败：$err', isError: true);
    } finally {
      if (mounted) {
        setState(() => _isChecking = false);
      }
    }
  }

  Future<void> _openExternalUrl(String url) async {
    final uri = Uri.tryParse(url.trim());
    if (uri == null || (uri.scheme != 'https' && uri.scheme != 'http')) {
      showAppToast(context, '无效的发布页地址', isError: true);
      return;
    }
    try {
      final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!mounted) return;
      if (!ok) {
        showAppToast(
          context,
          '无法打开页面，请手动访问 GitHub Release',
          isError: true,
        );
      }
    } catch (_) {
      if (mounted) {
        showAppToast(
          context,
          '无法打开页面，请手动访问 GitHub Release',
          isError: true,
        );
      }
    }
  }

  Future<void> _downloadAndInstall(
    GithubReleaseInfo release,
    GithubReleaseAsset asset,
  ) async {
    setState(() => _isDownloading = true);
    final installer = ApkInstaller(_updateApi.dio);
    final cancelToken = CancelToken();
    _activeCancelToken = cancelToken;

    final progressState =
        ValueNotifier<({int progress, int received, int total})>(
      (progress: 0, received: 0, total: asset.size),
    );
    var lastReportedPercent = -2;
    var userCancelled = false;
    var dialogClosed = false;
    BuildContext? dialogCtx;

    void closeDialogSafely() {
      if (dialogClosed) return;
      dialogClosed = true;
      final ctx = dialogCtx;
      if (ctx != null && ctx.mounted) {
        Navigator.of(ctx).pop();
      }
    }

    try {
      final savePath = await installer.tempApkPath(release.tagName);
      if (!mounted) return;

      showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (ctx) {
          dialogCtx = ctx;
          return ValueListenableBuilder<
              ({int progress, int received, int total})>(
            valueListenable: progressState,
            builder: (_, state, _) {
              return UpdateProgressDialog(
                progress: state.progress,
                receivedBytes: state.received,
                totalBytes: state.total,
                onCancel: () {
                  userCancelled = true;
                  cancelToken.cancel('user_cancelled');
                  closeDialogSafely();
                },
              );
            },
          );
        },
      );

      final downloadUrl =
          AppConfig.resolveGithubDownloadUrl(asset.browserDownloadUrl);
      await installer.download(
        url: downloadUrl,
        savePath: savePath,
        cancelToken: cancelToken,
        onProgress: (percent, received, total) {
          if (percent != lastReportedPercent || percent == 100) {
            lastReportedPercent = percent;
            progressState.value = (
              progress: percent,
              received: received,
              total: total > 0 ? total : asset.size,
            );
          }
        },
      );

      closeDialogSafely();
      if (!mounted) return;

      final openResult = await installer.install(savePath);
      if (!mounted) return;
      if (openResult.type != ResultType.done) {
        final msg = openResult.message.trim();
        showAppToast(
          context,
          msg.isNotEmpty ? '无法调起安装：$msg' : '无法调起系统安装界面',
          isError: true,
        );
      }
    } catch (err) {
      closeDialogSafely();
      if (!mounted) return;
      if (userCancelled ||
          (err is DioException && CancelToken.isCancel(err))) {
        showAppToast(context, '已取消下载');
      } else {
        showAppToast(context, '下载失败，请检查网络后重试', isError: true);
      }
    } finally {
      _activeCancelToken = null;
      progressState.dispose();
      if (mounted) {
        setState(() => _isDownloading = false);
      }
    }
  }

  Widget _buildAvatar(String? avatarUrl, LakePalette palette) {
    final hasNetworkAvatar = avatarUrl != null &&
        (avatarUrl.startsWith('http://') || avatarUrl.startsWith('https://'));

    Widget fallbackIcon() => Image.asset(
          'assets/icons/app-icon.png',
          fit: BoxFit.cover,
          errorBuilder: (_, _, _) => Icon(
            Icons.person_rounded,
            size: 28,
            color: palette.accent,
          ),
        );

    return Container(
      width: 56,
      height: 56,
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: palette.inputFill,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: palette.glassBorder),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(14),
        child: hasNetworkAvatar
            ? Image.network(
                avatarUrl,
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) => fallbackIcon(),
              )
            : fallbackIcon(),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthStore>();
    final themeStore = context.watch<ThemeStore>();
    final palette = themeStore.palette;
    final user = auth.user;
    final access = auth.access;
    final activeFamily = auth.activeFamily;
    final visibleModuleCount = _resolveVisibleModuleCount(auth);
    final canSwitchFamily = auth.families.length > 1;
    final busyCheckingOrDownloading = _isChecking || _isDownloading;

    return LakeScaffold(
      appBar: AppBar(title: const Text('个人中心')),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          onRefresh: () async {
            await Future.wait([
              auth.refreshAccess(),
              auth.refreshFamilies(),
            ]);
          },
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // 用户信息主卡片（从原首页顶部迁入）
                GlassCard(
                  padding: const EdgeInsets.all(16),
                  borderRadius: 22,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          _buildAvatar(user?.avatar, palette),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  user?.displayName ?? '湖畔访客',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 18,
                                    fontWeight: FontWeight.w800,
                                    color: palette.textPrimary,
                                  ),
                                ),
                                const SizedBox(height: 3),
                                Text(
                                  user != null
                                      ? '@${user.username} · 可见 $visibleModuleCount 个功能模块'
                                      : '可见 $visibleModuleCount 个功能模块',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    color: palette.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          StatusBadge(
                            label: auth.isSuperAdmin ? '超级管理员' : '普通用户',
                            color: auth.isSuperAdmin
                                ? const Color(0xFFD97706)
                                : palette.textSecondary,
                            icon: auth.isSuperAdmin
                                ? Icons.workspace_premium_rounded
                                : Icons.person_rounded,
                          ),
                          if (access != null)
                            StatusBadge(
                              label:
                                  '数据：${access.dataScope == 'all' ? '全部' : '我创建的'}',
                              color: palette.accent,
                            ),
                          if (activeFamily != null)
                            StatusBadge(
                              label: activeFamily.name,
                              color: palette.success,
                              icon: Icons.home_rounded,
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),

                // 当前家庭与切换卡片
                GlassCard(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                  borderRadius: 20,
                  onTap: canSwitchFamily ? _showFamilyPicker : null,
                  child: Row(
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: palette.accentSoft,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Icon(Icons.home_rounded, color: palette.accent),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              activeFamily?.name ?? '暂无所属家庭',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w700,
                                color: palette.textPrimary,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              activeFamily != null
                                  ? '${activeFamily.myRoleLabel} · ${activeFamily.memberCount} 位成员'
                                  : '请联系管理员加入家庭',
                              style: TextStyle(
                                fontSize: 12.5,
                                color: palette.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (canSwitchFamily)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 6,
                          ),
                          decoration: BoxDecoration(
                            color: palette.chipBg,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                '切换',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: palette.textPrimary,
                                ),
                              ),
                              const SizedBox(width: 2),
                              Icon(
                                Icons.swap_horiz_rounded,
                                size: 16,
                                color: palette.textPrimary,
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),

                // 偏好设置卡片（复用原首页主题切换器）
                GlassCard(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                  borderRadius: 20,
                  child: Row(
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: palette.chipBg,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Icon(
                          Icons.palette_outlined,
                          color: palette.textPrimary,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '昼夜主题',
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w700,
                                color: palette.textPrimary,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '当前：${_timeModeLabel(themeStore.timeMode)}模式',
                              style: TextStyle(
                                fontSize: 12.5,
                                color: palette.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const ThemeSwitcherButton(),
                    ],
                  ),
                ),
                const SizedBox(height: 12),

                // 关于与检查更新卡片
                GlassCard(
                  padding: EdgeInsets.zero,
                  borderRadius: 20,
                  child: Column(
                    children: [
                      InkWell(
                        borderRadius: const BorderRadius.vertical(
                          top: Radius.circular(20),
                        ),
                        onTap: busyCheckingOrDownloading ? null : _checkUpdate,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 14,
                          ),
                          child: Row(
                            children: [
                              Container(
                                width: 40,
                                height: 40,
                                decoration: BoxDecoration(
                                  color: palette.accentSoft,
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: Icon(
                                  Icons.system_update_rounded,
                                  color: palette.accent,
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '检查更新',
                                      style: TextStyle(
                                        fontSize: 15,
                                        fontWeight: FontWeight.w700,
                                        color: palette.textPrimary,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      '从 GitHub Release 获取最新版本',
                                      style: TextStyle(
                                        fontSize: 12.5,
                                        color: palette.textSecondary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              if (busyCheckingOrDownloading)
                                SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    valueColor: AlwaysStoppedAnimation<Color>(
                                      palette.accent,
                                    ),
                                  ),
                                )
                              else
                                Icon(
                                  Icons.chevron_right_rounded,
                                  color: palette.textSecondary,
                                ),
                            ],
                          ),
                        ),
                      ),
                      Divider(height: 1, indent: 68, color: palette.divider),
                      Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 14,
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 40,
                              height: 40,
                              decoration: BoxDecoration(
                                color: palette.chipBg,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Icon(
                                Icons.info_outline_rounded,
                                color: palette.textSecondary,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                '当前版本',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w700,
                                  color: palette.textPrimary,
                                ),
                              ),
                            ),
                            Text(
                              _versionDisplayText(),
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w600,
                                color: palette.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),

                // 退出登录操作按钮
                SizedBox(
                  height: 48,
                  child: OutlinedButton.icon(
                    onPressed: _confirmLogout,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: palette.danger,
                      side: BorderSide(
                        color: palette.danger.withValues(alpha: 0.45),
                      ),
                      backgroundColor: palette.danger.withValues(alpha: 0.08),
                    ),
                    icon: const Icon(Icons.logout_rounded, size: 19),
                    label: const Text(
                      '退出登录',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
