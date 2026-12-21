export interface LakeHintProps {
  /** 弹窗展开时淡出备案信息 */
  isExpanded: boolean;
}

/** 底部正中 ICP 备案号与工信部跳转链接 */
export const LakeHint = ({ isExpanded }: LakeHintProps) => (
  <footer
    className={`fixed bottom-5 sm:bottom-7 left-0 w-full flex items-center justify-center z-20 pointer-events-none transition-opacity duration-500 ${
      isExpanded ? 'opacity-0' : 'opacity-85 hover:opacity-100'
    }`}
  >
    <a
      href="https://beian.miit.gov.cn"
      target="_blank"
      rel="noopener noreferrer"
      className={`text-xs sm:text-sm !text-white/90 hover:!text-white no-underline tracking-wide drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)] transition-colors ${
        isExpanded ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      蜀ICP备20010725号-4
    </a>
  </footer>
);
