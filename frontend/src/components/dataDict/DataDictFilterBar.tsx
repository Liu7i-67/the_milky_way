import { type ComponentProps, useCallback, useEffect, useRef, useState } from 'react';
import { Button, DatePicker, Input, Select, Space, Switch } from 'antd';
import { RotateCcw, Search } from 'lucide-react';

type RangePickerValue = ComponentProps<typeof DatePicker.RangePicker>['value'];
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
  // 直接维护 RangePicker 的受控值（避免显式引入未直接声明的 dayjs 依赖）
  const [createdRange, setCreatedRange] = useState<RangePickerValue>(null);
  const [updatedRange, setUpdatedRange] = useState<RangePickerValue>(null);

  // 点击重置导致外部时间字符串清空时，同步清空日期范围选择器
  useEffect(() => {
    if (!draft.createdFrom && !draft.createdTo) {
      setCreatedRange(null);
    }
  }, [draft.createdFrom, draft.createdTo]);

  useEffect(() => {
    if (!draft.updatedFrom && !draft.updatedTo) {
      setUpdatedRange(null);
    }
  }, [draft.updatedFrom, draft.updatedTo]);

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
      className={`flex flex-col gap-2 px-3.5 py-2.5 rounded-2xl border ${
        isDay ? 'bg-white/55 border-white/75' : 'bg-white/6 border-white/10'
      }`}
    >
      {/* 第一行：作用域、家庭、分类、启用状态、人员筛选（6 列等宽自适应） */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
        <Select<DataDictScope>
          className="w-full"
          value={draft.scope}
          onChange={handleScopeChange}
          options={SCOPE_OPTIONS}
          aria-label="作用域"
        />

        <Select<string>
          allowClear
          showSearch
          optionFilterProp="label"
          className="w-full"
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
          className="w-full"
          placeholder="全部分类"
          loading={categoriesLoading}
          value={draft.categoryId}
          onChange={(val) => onDraftChange({ categoryId: val || undefined })}
          options={categoryOptions}
          aria-label="所属分类"
        />

        <Select<'enabled' | 'disabled'>
          allowClear
          className="w-full"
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
          className="w-full"
          placeholder="创建人"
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
          className="w-full"
          placeholder="最后编辑人"
          loading={userLoading}
          value={draft.updatedBy}
          onSearch={handleUserRemoteSearch}
          onChange={(val) => handleUserSelectChange('updatedBy', val)}
          options={buildUserSelectOptions(draft.updatedBy)}
          aria-label="最后编辑人"
        />
      </div>

      {/* 第二行：模糊文本搜索 + Antd 时间范围选择器 + 查询 / 重置 / 分页开关 */}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          allowClear
          className="h-8 flex-1 min-w-[116px] max-w-[168px]"
          style={{ paddingTop: 0, paddingBottom: 0 }}
          placeholder="标题（模糊）"
          aria-label="标题关键字"
          prefix={<Search className="w-3.5 h-3.5 opacity-50" />}
          value={draft.title}
          onChange={(e) => onDraftChange({ title: e.target.value })}
          onPressEnter={onSearch}
        />

        <Input
          allowClear
          className="h-8 flex-1 min-w-[116px] max-w-[168px]"
          style={{ paddingTop: 0, paddingBottom: 0 }}
          placeholder="参数值（模糊）"
          aria-label="参数值关键字"
          prefix={<Search className="w-3.5 h-3.5 opacity-50" />}
          value={draft.value}
          onChange={(e) => onDraftChange({ value: e.target.value })}
          onPressEnter={onSearch}
        />

        <Input
          allowClear
          className="h-8 flex-1 min-w-[116px] max-w-[168px]"
          style={{ paddingTop: 0, paddingBottom: 0 }}
          placeholder="备注（模糊）"
          aria-label="备注关键字"
          prefix={<Search className="w-3.5 h-3.5 opacity-50" />}
          value={draft.remark}
          onChange={(e) => onDraftChange({ remark: e.target.value })}
          onPressEnter={onSearch}
        />

        <DatePicker.RangePicker
          allowClear
          format="YYYY-MM-DD"
          className="w-[230px]"
          placeholder={['创建开始', '创建结束']}
          aria-label="创建时间范围"
          value={createdRange}
          onChange={(values) => {
            setCreatedRange(values);
            // 仅选择日期粒度：开始时间自动补全 00:00:00，结束时间自动补全 23:59:59
            onDraftChange({
              createdFrom: values?.[0] ? values[0].startOf('day').toISOString() : '',
              createdTo: values?.[1] ? values[1].endOf('day').toISOString() : '',
            });
          }}
        />

        <DatePicker.RangePicker
          allowClear
          format="YYYY-MM-DD"
          className="w-[230px]"
          placeholder={['更新开始', '更新结束']}
          aria-label="更新时间范围"
          value={updatedRange}
          onChange={(values) => {
            setUpdatedRange(values);
            // 仅选择日期粒度：开始时间自动补全 00:00:00，结束时间自动补全 23:59:59
            onDraftChange({
              updatedFrom: values?.[0] ? values[0].startOf('day').toISOString() : '',
              updatedTo: values?.[1] ? values[1].endOf('day').toISOString() : '',
            });
          }}
        />

        <Space size="small" className="ml-auto shrink-0">
          <div className="flex items-center gap-1.5">
            <span className={labelClass}>展示</span>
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
