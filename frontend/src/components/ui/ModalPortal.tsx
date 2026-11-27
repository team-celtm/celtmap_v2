import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface ModalPortalProps {
  isOpen: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  backdropClassName?: string;
}

export const ModalPortal: React.FC<ModalPortalProps> = ({
  isOpen,
  onClose,
  children,
  backdropClassName = 'bg-black/70 backdrop-blur-md',
}) => {
  useEffect(() => {
    if (!isOpen) return;

    // Listen for Escape key to close modal on desktop
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    // Lock background scrolling while modal is open
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) {
          onClose();
        }
      }}
      className={`fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 ${backdropClassName} animate-fadeIn celtm-modal-portal`}
      style={{
        margin: 0,
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
      }}
    >
      {children}
    </div>,
    document.body
  );
};
