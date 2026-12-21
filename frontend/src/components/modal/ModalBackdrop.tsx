export interface ModalBackdropProps {
  visible: boolean;
  onClick: () => void;
}

/** 登录弹窗展开时的背景遮罩层（点击空白区域关闭并返回湖面） */
export const ModalBackdrop = ({ visible, onClick }: ModalBackdropProps) => (
  <div
    onClick={onClick}
    className={`fixed inset-0 z-20 transition-all duration-500 ${
      visible
        ? 'opacity-100 bg-slate-950/28 backdrop-blur-[3px] pointer-events-auto'
        : 'opacity-0 pointer-events-none'
    }`}
    aria-hidden="true"
  />
);
