import { create } from 'zustand';
import type { MorphState } from '@/types';

interface AnchorPos {
  x: number;
  y: number;
}

interface LakeUiState {
  morphState: MorphState;
  anchorPos: AnchorPos;
  isHovered: boolean;
  activeModuleId: string | null;

  setMorphState: (state: MorphState) => void;
  setAnchorPos: (pos: AnchorPos) => void;
  setIsHovered: (hovered: boolean) => void;
  setActiveModuleId: (id: string | null) => void;
}

export const useLakeStore = create<LakeUiState>((set) => ({
  morphState: 'swimming',
  anchorPos: { x: 300, y: 300 },
  isHovered: false,
  activeModuleId: null,

  setMorphState: (morphState) => set({ morphState }),
  setAnchorPos: (anchorPos) => set({ anchorPos }),
  setIsHovered: (isHovered) => set({ isHovered }),
  setActiveModuleId: (activeModuleId) => set({ activeModuleId }),
}));
