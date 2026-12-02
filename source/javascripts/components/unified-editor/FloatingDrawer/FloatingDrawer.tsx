import { BitkitDrawer, BitkitDrawerContentProps, rem } from '@bitrise/bitkit-v2';
import { Portal } from '@chakra-ui/react/portal';
import { createContext, ReactNode, RefObject, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { isFloatingDrawerSwitch } from './drawerSwitch';

type FloatingDrawerProps = {
  children: ReactNode;
  isOpen: boolean;
  onClose: () => void;
  onCloseComplete?: () => void;
};

// Every entity's drawer (Workflow, Step, Step bundle, Pipeline, …) is the same width, so moving between
// them never resizes the panel. Pages that keep content beside a drawer reserve this much room.
const FLOATING_DRAWER_WIDTH = 'clamp(420px, 40vw, 700px)';

// The same width in pixels plus the drawer's 16px margin: how much of the page's right side an open
// drawer covers. Below the tablet breakpoint the drawer comes up from the bottom instead, covering none.
const floatingDrawerCoveredWidth = () =>
  window.innerWidth < 768 ? 0 : Math.min(Math.max(420, window.innerWidth * 0.4), 700) + 16;

// A click anywhere else in the editor closes the drawer. The drawer, its menus, tooltips and confirmation
// dialogs are portalled out of #root, so clicks on them never count. The close waits for the click to do
// its own thing first: if that opened another drawer, this one is already on its way out (they swap in
// place) and stays out of the way. A drag to pan a canvas isn't a click.
const useCloseOnClickOutside = (isOpen: boolean, onClose: () => void) => {
  const isOpenRef = useRef(isOpen);
  useLayoutEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handleClick = (event: MouseEvent) => {
      if (!(event.target as Element | null)?.closest('#root')) {
        return;
      }
      timer = setTimeout(() => {
        if (isOpenRef.current) {
          onClose();
        }
      });
    };
    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
      clearTimeout(timer);
    };
  }, [isOpen, onClose]);
};

const FloatingDrawerContext = createContext<RefObject<HTMLDivElement> | undefined>(undefined);

/**
 * A non-modal floating drawer: the canvas and the page header stay usable while it is open, so
 * selecting another Step or saving does not need the drawer closed first. That is why it has no
 * backdrop and starts below the page header.
 * Opening it focuses the panel itself (or a field inside that took focus on mount) rather than its
 * first button, the close button.
 */
const FloatingDrawer = ({ children, isOpen, onClose, onCloseComplete }: FloatingDrawerProps) => {
  const contentRef = useRef<HTMLDivElement>(null);
  useCloseOnClickOutside(isOpen, onClose);

  // The dialog listens for Escape on the document before anything inside sees the key, so an Escape
  // that closes Monaco's suggestions would close the drawer too. For a key from an editor, close only
  // once it bubbles out of the editor: Monaco stops the key when it uses it.
  const handleEscapeKeyDown = (event: KeyboardEvent) => {
    const content = contentRef.current;
    if (!content || !(event.target instanceof Element) || !event.target.closest('.monaco-editor')) {
      return;
    }

    event.preventDefault();
    const closeIfUnused = (bubbled: Event) => {
      if (bubbled === event) {
        onClose();
      }
    };
    content.addEventListener('keydown', closeIfUnused, { once: true });
    setTimeout(() => content.removeEventListener('keydown', closeIfUnused));
  };

  return (
    <BitkitDrawer.Root
      lazyMount
      unmountOnExit
      modal={false}
      trapFocus={false}
      preventScroll={false}
      closeOnInteractOutside={false}
      open={isOpen}
      variant="floating"
      initialFocusEl={() => {
        const { activeElement } = document;
        // Keep an `autoFocus` field (the Step selector's search) focused.
        return activeElement instanceof HTMLElement && contentRef.current?.contains(activeElement)
          ? activeElement
          : contentRef.current;
      }}
      onEscapeKeyDown={handleEscapeKeyDown}
      onExitComplete={onCloseComplete}
      onOpenChange={({ open }) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <Portal>
        {/* 8px higher than the tab line's top edge, so the drawer reads as floating above the page. */}
        <BitkitDrawer.Positioner paddingBlockStart={rem(64)} paddingInlineEnd="16" paddingBlockEnd="16">
          <FloatingDrawerContext.Provider value={contentRef}>{children}</FloatingDrawerContext.Provider>
        </BitkitDrawer.Positioner>
      </Portal>
    </BitkitDrawer.Root>
  );
};

const FloatingDrawerContent = (props: BitkitDrawerContentProps) => {
  const contentRef = useContext(FloatingDrawerContext);
  // Decided once, on mount: a drawer that replaces another appears in place.
  const [isSwappedIn] = useState(isFloatingDrawerSwitch);
  return (
    <BitkitDrawer.Content
      ref={contentRef}
      width={{ tablet: FLOATING_DRAWER_WIDTH }}
      minWidth="min(100%, 420px)"
      maxWidth="100%"
      _open={isSwappedIn ? { animationDuration: '0s' } : undefined}
      {...props}
    />
  );
};

const FloatingDrawerBody = BitkitDrawer.Body;
const FloatingDrawerCloseButton = BitkitDrawer.CloseButton;
const FloatingDrawerHeader = BitkitDrawer.Header;
const FloatingDrawerTitle = BitkitDrawer.Title;

export {
  FLOATING_DRAWER_WIDTH,
  FloatingDrawerBody,
  FloatingDrawerCloseButton,
  FloatingDrawerContent,
  floatingDrawerCoveredWidth,
  FloatingDrawerHeader,
  FloatingDrawerProps,
  FloatingDrawerTitle,
};

export default FloatingDrawer;
