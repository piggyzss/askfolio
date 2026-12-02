/**
 * 标签页头部右边、所有图标前面的一个位置, 由外面 (app/(tabs)/_layout.tsx) 放东西进来.
 * 现在放的是星星快用完时的小胶囊 (features/stars/top-chip.tsx): 四个标签页都要有, 又不能让 ui/ 去引用 features/,
 * 所以 TabHeader 只管「这里有个位置」, 放什么由布局决定.
 */

import { createContext, type ReactNode, useContext } from "react";

const Slot = createContext<ReactNode>(null);

export const HeaderSlotProvider = Slot.Provider;

export function useHeaderSlot(): ReactNode {
  return useContext(Slot);
}
