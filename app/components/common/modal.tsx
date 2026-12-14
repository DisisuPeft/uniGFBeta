import React, { useEffect, useCallback, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

interface ModalProps {
  show: boolean;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl";
  closeable?: boolean;
  onClose: () => void;
  transparent?: boolean;
  children: React.ReactNode;
}

// createPortal necesita `document`: false durante SSR/hidratación, true ya en
// el navegador. Sustituye al antiguo useState+useEffect(setIsMounted(true)),
// que provocaba un render extra en cascada (react-hooks/set-state-in-effect).
const noSuscribir = () => () => {};
function useEnNavegador(): boolean {
  return useSyncExternalStore(noSuscribir, () => true, () => false);
}

type MaxWidthClasses = {
  [key in Required<ModalProps>["maxWidth"]]: string;
};

export const Modal: React.FC<ModalProps> = ({
  show,
  maxWidth = "2xl",
  closeable = true,
  onClose,
  transparent = false,
  children,
}) => {
  const isMounted = useEnNavegador();

  useEffect(() => {
    if (show) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
  }, [show]);

  const close = useCallback(() => {
    if (closeable) {
      onClose();
    }
  }, [closeable, onClose]);

  const closeOnEscape = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape" && show) {
        close();
      }
    },
    [show, close],
  );

  useEffect(() => {
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = "";
    };
  }, [closeOnEscape]);

  const maxWidthClass: MaxWidthClasses = {
    sm: "sm:max-w-sm",
    md: "sm:max-w-md",
    lg: "sm:max-w-lg",
    xl: "sm:max-w-xl",
    "2xl": "sm:max-w-2xl",
  };

  if (!isMounted) return null;

  return createPortal(
    // Cerrado, el modal sigue montado (para la transición): sin role/aria-modal
    // e `inert`, los lectores de pantalla lo anunciaban como un diálogo abierto
    // permanente y su contenido seguía siendo enfocable con Tab.
    <div
      role={show ? "dialog" : undefined}
      aria-modal={show ? true : undefined}
      aria-hidden={show ? undefined : true}
      inert={!show}
      className={`fixed inset-0 z-[9999] flex items-center justify-center px-4 py-[200px] sm:px-0 transition-opacity duration-300 ${
        show ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
      onClick={onClose}
    >
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300"
        aria-hidden="true"
      />
      <div
        className={`relative z-10 w-full sm:mx-auto ${
          maxWidthClass[maxWidth]
        } ${transparent ? "" : "bg-white"} rounded-lg ${transparent ? "overflow-hidden" : "overflow-y-auto"} max-h-[85vh] ${
          transparent ? "shadow-none" : "shadow-2xl"
        } transform transition-all duration-300`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
};
