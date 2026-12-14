export function useWindowActions(): {
  focusAndSync: (id: string) => void;
  closeAndSync: (id: string) => void;
  minimizeAndSync: (id: string) => void;
};
