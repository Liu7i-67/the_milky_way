import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Input, Select, Space, Switch } from 'antd';
import { RotateCcw, Search } from 'lucide-react';
import type { TimeMode } from '@/types';
import type {
  DataDictCategoryDTO,
  DataDictFamilyOption,
  DataDictScope,
} from '@/types/management';
import { fetchUsers } from '@/api/users';
import type { DataDictFilterDraft } from './dataDictHelpers';

export interface DataDictFilterBarProps {
  /** 当前昼夜光影模式 */
  timeMode: TimeMode;
  /** 筛选草稿值（未点查询前不影响已生效结果） */
  draft: DataDictFilterDraft;
  /** 家庭下拉选项列表 */
  families: DataDictFamilyOption[];
  /** 家庭列表是否加载中 */
  familiesLoading: boolean;
  /** 分类下拉选项列表 */
  categories: DataDictCategoryDTO[];
  /** 分类列表是否加载中 */
  categoriesLoading: boolean;
  /** 是否开启分页模式 */
  paginated: boolean;
  /** 更新筛选草稿字段回调 */
  onDraftChange: (patch: Partial<DataDictFilterDraft>) => void;
  /** 触发查询回调 */
  onSearch: () => void;
  /** 重置筛选回调 */
  onReset: () => void;
  /** 切换分页/不分页模式回调 */
  onPaginatedChange: (next: boolean) => void;
}

interface UserOption {
  value: string;
  label: string;
}

const SCOPE_OPTIONS: { value: DataDictScope; label: string }[] = [
  { value: 'all', label: '全部作用域' },
  { value: 'global', label: '系统全局' },
  { value: 'family', label: '家庭私有' },
];

const STATUS_OPTIONS: { value: 'enabled' | 'disabled'; label: string }[] = [
  { value: 'enabled', label: '启用' },
  { value: 'disabled', label: '停用' },
];

/** 数据字典多条件筛选栏（支持人员远程搜索与分页模式切换） */
export const DataDictFilterBar = ({
  timeMode,
  draft,
  families,
  familiesLoading,
  categories,
  categoriesLoading,
  paginated,
  onDraftChange,
  onSearch,
  onReset,
  onPaginatedChange,
}: DataDictFilterBarProps) => {
  const isDay = timeMode === 'day';

  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [userLoading, setUserLoading] = useState(false);
  // 递增请求序号，防止远程搜索人员时旧响应覆盖新结果
  const userSearchReqIdRef = useRef(0);
  const searchTimerRef = useRef<number | null>(null);
  // 缓存已选人员 option，避免在另一个人员框远程搜索覆盖 userOptions 后退回显示 UUID
  const selectedUserOptionMapRef = useRef<Map<string, UserOption>>(new Map());

  const loadUserOptions = useCallback(async (keyword?: string) => {
    const reqId = ++userSearchReqIdRef.current;
    setUserLoading(true);
    try {
      const res = await fetchUsers({
        limit: 50,
        search: keyword?.trim() || undefined,
      });
      if (reqId !== userSearchReqIdRef.current) return;
      const nextOptions = res.items.map((u) => {
        const display = u.nickname?.trim() || u.username;
        return {
          value: u.id,
          label: display !== u.username ? `${display}（${u.username}）` : u.username,
        };
      });
      // 若新结果集中包含已缓存的人员，顺带刷新其展示名
      for (const opt of nextOptions) {
        if (selectedUserOptionMapRef.current.has(opt.value)) {
          selectedUserOptionMapRef.current.set(opt.value, opt);
        }
      }
      setUserOptions(nextOptions);
    } catch {
      // 人员选项加载失败时不阻断主筛选栏使用，403 由主面板统一兜底
    } finally {
      if (reqId === userSearchReqIdRef.current) {
        setUserLoading(false);
      }
    }
  }, []);

  /** 合并当前远程搜索结果与对应已选人员缓存（按 value 去重） */
  const buildUserSelectOptions = (selectedValue?: string): UserOption[] => {
    if (!selectedValue) return userOptions;
    const cached = selectedUserOptionMapRef.current.get(selectedValue);
    if (!cached || userOptions.some((opt) => opt.value === selectedValue)) {
      return userOptions;
    }
    return [cached, ...userOptions];
  };

  /** 选中人员时写入缓存并更新筛选草稿 */
  const handleUserSelectChange = (field: 'createdBy' | 'updatedBy', val?: string) => {
    if (val) {
      const matched = userOptions.find((opt) => opt.value === val);
      if (matched) {
        selectedUserOptionMapRef.current.set(val, matched);
      }
    }
    onDraftChange({ [field]: val || undefined });
  };

  useEffect(() => {
    void loadUserOptions();
    return () => {
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
      }
    };
  }, [loadUserOptions]);

  const handleUserRemoteSearch = (keyword: string) => {
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
    }
    searchTimerRef.current = window.setTimeout(() => {
      void loadUserOptions(keyword);
    }, 250);
  };

  const handleScopeChange = (nextScope: DataDictScope) => {
    onDraftChange({
      scope: nextScope,
      familyId: nextScope === 'global' ? undefined : draft.familyId,
      categoryId: undefined,
    });
  };

  const handleFamilyChange = (nextFamilyId?: string) => {
    onDraftChange({
      familyId: nextFamilyId || undefined,
      categoryId: undefined,
    });
  };

  const statusValue: 'enabled' | 'disabled' | undefined =
    draft.status === 'all' ? undefined : draft.status;

  const familyNameMap = new Map(families.map((f) => [f.id, f.name]));

  const familyOptions = families.map((f) => ({
    value: f.id,
    label: f.isActive ? f.name : `${f.name}（已停用）`,
  }));

  const categoryOptions = categories.map((c) => {
    let suffix = '';
    if (draft.scope === 'all') {
      suffix = c.familyId
        ? `（家庭：${familyNameMap.get(c.familyId) ?? '私有'}）`
        : '（全局）';
    }
    return {
      value: c.id,
      label: `${c.name}${suffix}`,
    };
  });

  const labelClass = `text-xs shrink-0 ${isDay ? 'text-slate-500' : 'text-white/55'}`;

  return (
    <div
      className={`flex flex-col gap-3 px-4 py-3 rounded-2xl border ${
        isDay ? 'bg-white/55 border-white/75' : 'bg-white/6 border-white/10'
      }`}
    >
      {/* 第一行：作用域、家庭、分类、启用状态、人员筛选 */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Select<DataDictScope>
          className="w-32"
          value={draft.scope}
          onChange={handleScopeChange}
          options={SCOPE_OPTIONS}
          aria-label="作用域"
        />

        <Select<string>
          allowClear
          showSearch
          optionFilterProp="label"
          className="w-48"
          placeholder="全部所属家庭"
          loading={familiesLoading}
          disabled={draft.scope === 'global'}
          value={draft.scope === 'global' ? undefined : draft.familyId}
          onChange={handleFamilyChange}
          options={familyOptions}
          aria-label="所属家庭"
        />

        <Select<string>
          allowClear
          showSearch
          optionFilterProp="label"
          className="w-48"
          placeholder="全部分类"
          loading={categoriesLoading}
          value={draft.categoryId}
          onChange={(val) => onDraftChange({ categoryId: val || undefined })}
          options={categoryOptions}
          aria-label="所属分类"
        />

        <Select<'enabled' | 'disabled'>
          allowClear
          className="w-28"
          placeholder="全部状态"
          value={statusValue}
          onChange={(val) =>
            onDraftChange({
              status: val ?? 'all',
            })
          }
          options={STATUS_OPTIONS}
          aria-label="启用状态"
        />

        <Select<string>
          allowClear
          showSearch
          optionFilterProp="label"
          filterOption={false}
          className="w-44"
          placeholder="创建人（可搜索）"
          loading={userLoading}
          value={draft.createdBy}
          onSearch={handleUserRemoteSearch}
          onChange={(val) => handleUserSelectChange('createdBy', val)}
          options={buildUserSelectOptions(draft.createdBy)}
          aria-label="创建人"
        />

        <Select<string>
          allowClear
          showSearch
          optionFilterProp="label"
          filterOption={false}
          className="w-44"
          placeholder="最后编辑人（可搜索）"
          loading={userLoading}
          value={draft.updatedBy}
          onSearch={handleUserRemoteSearch}
          onChange={(val) => handleUserSelectChange('updatedBy', val)}
          options={buildUserSelectOptions(draft.updatedBy)}
          aria-label="最后编辑人"
        />
      </div>

      {/* 第二行：模糊文本搜索 */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Input
          allowClear
          className="w-full sm:w-52"
          placeholder="标题关键字（模糊）"
          aria-label="标题关键字"
          prefix={<Search className="w-3.5 h-3.5 opacity-50" />}
          value={draft.title}
          onChange={(e) => onDraftChange({ title: e.target.value })}
          onPressEnter={onSearch}
        />

        <Input
          allowClear
          className="w-full sm:w-52"
          placeholder="参数值关键字（模糊）"
          aria-label="参数值关键字"
          prefix={<Search className="w-3.5 h-3.5 opacity-50" />}
          value={draft.value}
          onChange={(e) => onDraftChange({ value: e.target.value })}
          onPressEnter={onSearch}
        />

        <Input
          allowClear
          className="w-full sm:w-52"
          placeholder="备注关键字（模糊）"
          aria-label="备注关键字"
          prefix={<Search className="w-3.5 h-3.5 opacity-50" />}
          value={draft.remark}
          onChange={(e) => onDraftChange({ remark: e.target.value })}
          onPressEnter={onSearch}
        />
      </div>

      {/* 第三行：时间范围筛选 + 查询 / 重置 / 分页开关 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className={labelClass}>创建时间</span>
            <Input
              type="datetime-local"
              className="w-44"
              aria-label="创建开始时间"
              value={draft.createdFrom}
              onChange={(e) => onDraftChange({ createdFrom: e.target.value })}
              onPressEnter={onSearch}
            />
            <span className={labelClass}>至</span>
            <Input
              type="datetime-local"
              className="w-44"
              aria-label="创建结束时间"
              value={draft.createdTo}
              onChange={(e) => onDraftChange({ createdTo: e.target.value })}
              onPressEnter={onSearch}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className={labelClass}>更新时间</span>
            <Input
              type="datetime-local"
              className="w-44"
              aria-label="更新开始时间"
              value={draft.updatedFrom}
              onChange={(e) => onDraftChange({ updatedFrom: e.target.value })}
              onPressEnter={onSearch}
            />
            <span className={labelClass}>至</span>
            <Input
              type="datetime-local"
              className="w-44"
              aria-label="更新结束时间"
              value={draft.updatedTo}
              onChange={(e) => onDraftChange({ updatedTo: e.target.value })}
              onPressEnter={onSearch}
            />
          </div>
        </div>

        <Space size="small" wrap>
          <div className="flex items-center gap-1.5 mr-1">
            <span className={labelClass}>展示模式</span>
            <Switch
              checked={paginated}
              checkedChildren="分页"
              unCheckedChildren="不分页"
              onChange={onPaginatedChange}
            />
          </div>
          <Button type="primary" icon={<Search className="w-3.5 h-3.5" />} onClick={onSearch}>
            查询
          </Button>
          <Button icon={<RotateCcw className="w-3.5 h-3.5" />} onClick={onReset}>
            重置
          </Button>
        </Space>
      </div>
    </div>
  );
};
