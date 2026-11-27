import { useEffect, useCallback } from 'react';

/**
 * Custom hook that listens for the 'Escape' key on desktop/window
 * and triggers the provided callback when active.
 *
 * @param onEscape Callback function to run when Escape key is pressed
 * @param isEnabled Whether the listener is active (defaults to true)
 */
export function useEscapeKey(onEscape: () => void, isEnabled: boolean = true) {
  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Esc') {
        onEscape();
      }
    },
    [onEscape]
  );

  useEffect(() => {
    if (!isEnabled) return;

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown, isEnabled]);
}

