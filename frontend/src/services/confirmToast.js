import { toast } from "sonner";

/**
 * Prompt confirmation using Sonner toast before performing a destructive/modifying action.
 * @param {string} message - Main confirmation question
 * @param {Function} onConfirm - Callback executed when user clicks confirm
 * @param {Object} options - Extra configuration options
 */
export const confirmWithToast = (message, onConfirm, options = {}) => {
  const toastId = toast(message || "Are you sure you want to perform this action?", {
    description: options.description || "Please confirm to proceed or cancel.",
    duration: options.duration || 10000,
    action: {
      label: options.confirmText || "Confirm",
      onClick: async (event) => {
        if (event && event.stopPropagation) event.stopPropagation();
        toast.dismiss(toastId);
        try {
          await onConfirm();
        } catch (err) {
          console.error("Action confirmed error:", err);
        }
      },
    },
    cancel: {
      label: options.cancelText || "Cancel",
      onClick: (event) => {
        if (event && event.stopPropagation) event.stopPropagation();
        toast.dismiss(toastId);
        if (options.onCancel) options.onCancel();
      },
    },
  });
  return toastId;
};

export default confirmWithToast;
