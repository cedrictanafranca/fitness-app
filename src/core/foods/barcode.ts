/** UPC-A and its zero-prefixed EAN-13 encode the same product. */
export const normalizeBarcode = (digits: string) => /^\d{12}$/.test(digits) ? '0' + digits : digits;

/** Expand only a scan the decoder identified as UPC-E. An EAN-8 also has eight digits. */
export function expandUpce(code: string): string {
  if (!/^[01]\d{7}$/.test(code)) throw new Error('The UPC-E scan was incomplete.');
  const body = code.slice(1, 7);
  const last = body[5];
  let expanded: string;
  if (last <= '2') expanded = body.slice(0, 2) + last + '0000' + body.slice(2, 5);
  else if (last === '3') expanded = body.slice(0, 3) + '00000' + body.slice(3, 5);
  else if (last === '4') expanded = body.slice(0, 4) + '00000' + body[4];
  else expanded = body.slice(0, 5) + '0000' + last;
  return code[0] + expanded + code[7];
}
