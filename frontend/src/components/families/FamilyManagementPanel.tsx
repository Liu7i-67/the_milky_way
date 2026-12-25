import { useCallback, useEffect, useRef, useState } from 'react';
import { App as AntdApp, Button, Empty, Popconfirm, Space, Spin, Tabs, Tag } from 'antd';
import { Home, KeyRound, Pencil, Plus, RefreshCw, Settings, Trash2, UserPlus, Users } from 'lucide-react';
import { deleteFamily, fetchFamilyDetail, fetchMyFamilies, touchFamily } from '@/api/families';
import { formatApiErrorMessage } from '@/api/client';
import type { FamilyRole, FamilySummary, TimeMode } from '@/types';
import type { FamilyDetail } from '@/types/management';
import { useAuthStore } from '@/stores/useAuthStore';
import { FamilyFormModal, JoinFamilyModal } from './FamilyFormModals';
import { FamilyMembersTab } from './FamilyMembersTab';
import { FamilyInvitationsTab } from './FamilyInvitationsTab';
import { FamilySettingsTab } from './FamilySettingsTab';

export interface FamilyManagementPanelProps {
  /** 当前湖面昼夜主题模式 */
  timeMode: TimeMode;
}

/** 家庭角色标签与配色映射 */
const FAMILY_ROLE_META: Record<FamilyRole, { label: string; color: string }> = {
  owner: { label: '房主', color: 'gold' },
  admin: { label: '管理员', color: 'blue' },
  member: { label: '成员', color: 'default' },
};

/** 家庭管理主面板（左右分栏：左侧家庭列表 + 右侧详情与页签工作区） */
export const FamilyManagementPanel = ({ timeMode }: FamilyManagementPanelProps) => {
  const { message } = AntdApp.useApp();
  const user = useAuthStore((s) => s.user);
  const currentFamilyId = useAuthStore((s) => s.currentFamilyId);
  const setCurrentFamilyId = useAuthStore((s) => s.setCurrentFamilyId);
  const setFamiliesInStore = useAuthStore((s) => s.setFamilies);
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canJoinByCode = hasPermission('families', 'join_by_code');
  const canCreateFamily = hasPermission('families', 'create');
  const canEditFamilyPerm = hasPermission('families', 'edit_family');
  const canDeleteFamilyPerm = hasPermission('families', 'delete_family');

  const [families, setFamilies] = useState<FamilySummary[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState<string | null>(
    () => currentFamilyId,
  );
  const [detail, setDetail] = useState<FamilyDetail | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState('members');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingFamily, setEditingFamily] = useState<FamilyDetail | null>(null);
  const [joinModalOpen, setJoinModalOpen] = useState(false);

  const detailReqIdRef = useRef(0);
  const isDay = timeMode === 'day';

  /** 拉取当前用户所属家庭列表并同步至全局 Store */
  const syncFamilies = useCallback(
    async (preferredId?: string | null) => {
      setListLoading(true);
      try {
        const list = await fetchMyFamilies();
        setFamilies(list);
        setFamiliesInStore(list);
        const preferred =
          preferredId !== undefined ? preferredId : useAuthStore.getState().currentFamilyId;
        const resolved =
          preferred && list.some((item) => item.id === preferred)
            ? preferred
            : (list[0]?.id ?? null);
        setSelectedFamilyId(resolved);
        setCurrentFamilyId(resolved);
        return list;
      } catch (err) {
        message.error(formatApiErrorMessage(err));
        return null;
      } finally {
        setListLoading(false);
      }
    },
    [message, setFamiliesInStore, setCurrentFamilyId],
  );

  /** 拉取指定家庭详情，并按需静默上报最近访问 */
  const loadDetail = useCallback(
    async (familyId: string, shouldTouch: boolean) => {
      const reqId = ++detailReqIdRef.current;
      setDetailLoading(true);
      try {
        const data = await fetchFamilyDetail(familyId);
        if (detailReqIdRef.current === reqId) {
          setDetail(data);
        }
      } catch (err) {
        if (detailReqIdRef.current === reqId) {
          setDetail(null);
          message.error(formatApiErrorMessage(err));
        }
      } finally {
        if (detailReqIdRef.current === reqId) {
          setDetailLoading(false);
        }
      }

      if (shouldTouch) {
        // 静默更新最近访问时间，失败不阻断详情展示
        touchFamily(familyId).catch(() => {});
      }
    },
    [message],
  );

  useEffect(() => {
    void syncFamilies();
  }, [syncFamilies]);

  // 顶部全局切换家庭时，同步右侧家庭详情面板选中项
  useEffect(() => {
    if (
      currentFamilyId &&
      families.some((f) => f.id === currentFamilyId) &&
      currentFamilyId !== selectedFamilyId
    ) {
      setSelectedFamilyId(currentFamilyId);
    }
  }, [currentFamilyId, families, selectedFamilyId]);

  useEffect(() => {
    if (!selectedFamilyId) {
      setDetail(null);
      return;
    }
    void loadDetail(selectedFamilyId, true);
  }, [selectedFamilyId, loadDetail]);

  const handleRefresh = async () => {
    const list = await syncFamilies();
    if (list && selectedFamilyId && list.some((f) => f.id === selectedFamilyId)) {
      await loadDetail(selectedFamilyId, false);
    }
  };

  const openCreateModal = () => {
    setEditingFamily(null);
    setFormModalOpen(true);
  };

  const openEditModal = () => {
    if (!detail) return;
    setEditingFamily(detail);
    setFormModalOpen(true);
  };

  const handleFamilySaved = async (saved: FamilyDetail) => {
    setDetail(saved);
    setSelectedFamilyId(saved.id);
    await syncFamilies(saved.id);
  };

  const handleFamilyJoined = async (joined: FamilyDetail) => {
    setDetail(joined);
    setSelectedFamilyId(joined.id);
    await syncFamilies(joined.id);
  };

  const handleDeleteFamily = async (familyId: string) => {
    setDeleting(true);
    try {
      await deleteFamily(familyId);
      message.success('家庭已删除');
      const list = await syncFamilies(null);
      if (!list || list.length === 0) {
        setDetail(null);
        setSelectedFamilyId(null);
      }
    } catch (err) {
      message.error(formatApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleMembersChanged = useCallback(async () => {
    if (!selectedFamilyId) return;
    const list = await syncFamilies(selectedFamilyId);
    if (list && list.some((f) => f.id === selectedFamilyId)) {
      await loadDetail(selectedFamilyId, false);
    }
  }, [selectedFamilyId, syncFamilies, loadDetail]);

  const selectedSummary = families.find((f) => f.id === selectedFamilyId) ?? null;
  const activeRole = detail?.myRole ?? selectedSummary?.myRole ?? 'member';
  const canEdit = (activeRole === 'owner' || activeRole === 'admin') && canEditFamilyPerm;
  const canDelete = activeRole === 'owner' && canDeleteFamilyPerm;

  const cardSurface = isDay
    ? 'bg-white/65 border-white/80'
    : 'bg-slate-900/45 border-white/12';

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* 顶部工具栏 */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border ${
          isDay ? 'bg-white/60 border-white/80' : 'bg-white/8 border-white/12'
        }`}
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <Home className="w-5 h-5 text-orange-500" />
          <span className="font-semibold text-sm sm:text-base">家庭管理</span>
          <Tag color="orange" variant="filled" className="!m-0 !rounded-full">
            {families.length} 个家庭
          </Tag>
        </div>

        <Space wrap>
          <Button icon={<RefreshCw className="w-4 h-4" />} loading={listLoading || detailLoading} onClick={() => void handleRefresh()}>
            刷新
          </Button>
          {canJoinByCode && (
            <Button icon={<UserPlus className="w-4 h-4" />} onClick={() => setJoinModalOpen(true)}>
              邀请码加入
            </Button>
          )}
          {canCreateFamily && (
            <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>
              创建家庭
            </Button>
          )}
        </Space>
      </div>

      {/* 主体区域：空态或左右分栏 */}
      {!listLoading && families.length === 0 ? (
        <div className={`rounded-2xl border py-14 px-6 ${cardSurface}`}>
          <Empty
            description={
              <span className={isDay ? 'text-slate-600' : 'text-white/70'}>
                您尚未加入任何家庭，立即创建一个新家庭或使用邀请码加入吧
              </span>
            }
          >
            <Space wrap>
              {canCreateFamily && (
                <Button type="primary" icon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>
                  创建家庭
                </Button>
              )}
              {canJoinByCode && (
                <Button icon={<UserPlus className="w-4 h-4" />} onClick={() => setJoinModalOpen(true)}>
                  邀请码加入
                </Button>
              )}
            </Space>
          </Empty>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4">
          {/* 左侧家庭卡片列表 */}
          <div className={`rounded-2xl border p-3 flex flex-col gap-2 ${cardSurface}`}>
            <Spin spinning={listLoading && families.length === 0}>
              <div className="flex flex-col gap-2">
                {families.map((family) => {
                  const isSelected = family.id === selectedFamilyId;
                  const roleMeta = FAMILY_ROLE_META[family.myRole];
                  const initial = family.name.trim().charAt(0).toUpperCase() || '家';

                  return (
                    <button
                      key={family.id}
                      type="button"
                      onClick={() => {
                        setSelectedFamilyId(family.id);
                        setCurrentFamilyId(family.id);
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? isDay
                            ? 'bg-orange-50/90 border-orange-300 shadow-sm'
                            : 'bg-orange-500/20 border-orange-400/50 shadow-sm'
                          : isDay
                            ? 'bg-white/55 border-slate-200/70 hover:bg-white/85'
                            : 'bg-white/5 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center font-semibold text-sm ${
                            isSelected
                              ? 'bg-gradient-to-br from-orange-500 to-amber-500 text-white'
                              : isDay
                                ? 'bg-slate-200/80 text-slate-700'
                                : 'bg-white/15 text-white/90'
                          }`}
                        >
                          {initial}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`font-semibold text-sm truncate ${
                                isDay ? 'text-slate-800' : 'text-white/95'
                              }`}
                            >
                              {family.name}
                            </span>
                            <Tag color={roleMeta.color} variant="filled" className="!m-0 !rounded-full !text-[11px] shrink-0">
                              {roleMeta.label}
                            </Tag>
                          </div>

                          <div
                            className={`mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${
                              isDay ? 'text-slate-500' : 'text-white/60'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3.5 h-3.5" />
                              {family.memberCount} 人
                            </span>
                            {family.myAlias && (
                              <span className="truncate max-w-[140px]">
                                别名：{family.myAlias}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Spin>
          </div>

          {/* 右侧详情与页签工作区 */}
          <div className="flex flex-col gap-4 min-w-0">
            <Spin spinning={detailLoading}>
              {detail ? (
                <div className="flex flex-col gap-4">
                  {/* 顶部概览卡片 */}
                  <div className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3
                            className={`text-lg font-semibold m-0 truncate ${
                              isDay ? 'text-slate-800' : 'text-white/95'
                            }`}
                          >
                            {detail.name}
                          </h3>
                          <Tag
                            color={FAMILY_ROLE_META[detail.myRole].color}
                            variant="filled"
                            className="!m-0 !rounded-full"
                          >
                            {FAMILY_ROLE_META[detail.myRole].label}
                          </Tag>
                          <Tag variant="filled" className="!m-0 !rounded-full">
                            {detail.memberCount} 名成员
                          </Tag>
                        </div>

                        <p
                          className={`mt-2 mb-0 text-sm break-words ${
                            isDay ? 'text-slate-600' : 'text-white/70'
                          }`}
                        >
                          {detail.description || '暂无家庭简介'}
                        </p>
                      </div>

                      {(canEdit || canDelete) && (
                        <Space wrap>
                          {canEdit && (
                            <Button icon={<Pencil className="w-4 h-4" />} onClick={openEditModal}>
                              编辑
                            </Button>
                          )}
                          {canDelete && (
                            <Popconfirm
                              title={`确定删除家庭「${detail.name}」？`}
                              description="删除后家庭成员关系、邀请码与设置将被清除且不可恢复。"
                              okText="确认删除"
                              cancelText="取消"
                              okButtonProps={{ danger: true, loading: deleting }}
                              onConfirm={() => void handleDeleteFamily(detail.id)}
                            >
                              <Button danger icon={<Trash2 className="w-4 h-4" />} loading={deleting}>
                                删除家庭
                              </Button>
                            </Popconfirm>
                          )}
                        </Space>
                      )}
                    </div>
                  </div>

                  {/* 子功能页签 */}
                  <div className={`rounded-2xl border px-4 pt-2 pb-4 ${cardSurface}`}>
                    <Tabs
                      activeKey={activeTab}
                      onChange={setActiveTab}
                      items={[
                        {
                          key: 'members',
                          label: (
                            <span className="inline-flex items-center gap-1.5">
                              <Users className="w-4 h-4" />
                              成员管理
                            </span>
                          ),
                          children: (
                            <FamilyMembersTab
                              familyId={detail.id}
                              myRole={detail.myRole}
                              currentUserId={user?.id ?? ''}
                              timeMode={timeMode}
                              onChanged={() => void handleMembersChanged()}
                            />
                          ),
                        },
                        {
                          key: 'invitations',
                          label: (
                            <span className="inline-flex items-center gap-1.5">
                              <KeyRound className="w-4 h-4" />
                              邀请码管理
                            </span>
                          ),
                          children: (
                            <FamilyInvitationsTab
                              familyId={detail.id}
                              myRole={detail.myRole}
                              timeMode={timeMode}
                            />
                          ),
                        },
                        {
                          key: 'settings',
                          label: (
                            <span className="inline-flex items-center gap-1.5">
                              <Settings className="w-4 h-4" />
                              家庭设置
                            </span>
                          ),
                          children: (
                            <FamilySettingsTab
                              familyId={detail.id}
                              myRole={detail.myRole}
                              timeMode={timeMode}
                            />
                          ),
                        },
                      ]}
                    />
                  </div>
                </div>
              ) : (
                <div className={`rounded-2xl border py-14 px-6 ${cardSurface}`}>
                  <Empty description="请在左侧选择一个家庭查看详情" />
                </div>
              )}
            </Spin>
          </div>
        </div>
      )}

      {/* 创建 / 编辑家庭弹窗 */}
      <FamilyFormModal
        open={formModalOpen}
        editingFamily={editingFamily}
        onClose={() => setFormModalOpen(false)}
        onSaved={(saved) => void handleFamilySaved(saved)}
      />

      {/* 邀请码加入家庭弹窗 */}
      <JoinFamilyModal
        open={joinModalOpen}
        onClose={() => setJoinModalOpen(false)}
        onJoined={(joined) => void handleFamilyJoined(joined)}
      />
    </div>
  );
};
