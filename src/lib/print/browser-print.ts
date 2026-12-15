/** Cetak hanya struk (1 halaman): salin .receipt-print-area ke root khusus, sembunyikan sisa UI dengan display:none. */
export function printReceiptArea() {
  const src = document.querySelector(".receipt-print-area");
  if (!src) {
    window.print();
    return;
  }
  const root = document.createElement("div");
  root.className = "print-root";
  const clone = src.cloneNode(true) as HTMLElement;
  clone.classList.add("receipt-print-clone");
  root.appendChild(clone);
  document.body.appendChild(root);
  document.body.classList.add("printing-receipt");
  const cleanup = () => {
    document.body.classList.remove("printing-receipt");
    root.remove();
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
}
