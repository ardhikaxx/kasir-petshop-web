"use client";

import Swal from "sweetalert2";

export const toast = {
  success(title: string) {
    return Swal.fire({
      toast: true,
      position: "top-end",
      icon: "success",
      title,
      showConfirmButton: false,
      timer: 2600,
      timerProgressBar: true,
      background: "#FFFFFF",
      color: "#2D1E1A",
      iconColor: "#8C5647",
    });
  },
  error(title: string) {
    return Swal.fire({
      toast: true,
      position: "top-end",
      icon: "error",
      title,
      showConfirmButton: false,
      timer: 3500,
      timerProgressBar: true,
      background: "#FFFFFF",
      color: "#2D1E1A",
    });
  },
  info(title: string) {
    return Swal.fire({
      toast: true,
      position: "top-end",
      icon: "info",
      title,
      showConfirmButton: false,
      timer: 2800,
      background: "#FFFFFF",
      color: "#2D1E1A",
      iconColor: "#B58476",
    });
  },
};

export async function confirmDialog(opts: {
  title: string;
  text: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}): Promise<boolean> {
  const res = await Swal.fire({
    title: opts.title,
    text: opts.text,
    icon: opts.danger ? "warning" : "question",
    showCancelButton: true,
    confirmButtonText: opts.confirmText ?? "Ya, Lanjutkan",
    cancelButtonText: opts.cancelText ?? "Batal",
    confirmButtonColor: opts.danger ? "#B91C1C" : "#8C5647",
    cancelButtonColor: "#B58476",
    background: "#FFFFFF",
    color: "#2D1E1A",
  });
  return res.isConfirmed;
}
