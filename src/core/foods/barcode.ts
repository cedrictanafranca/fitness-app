/** UPC-A and its zero-prefixed EAN-13 encode the same product. */
export const normalizeBarcode = (digits: string) => /^\d{12}$/.test(digits) ? '0' + digits : digits;
