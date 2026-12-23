import { jsPDF } from 'jspdf';
import supabase from '../../../core/config/supabaseClient';

/**
 * Generates a Purchase Order PDF matching the Sainy Couture PO Document UI,
 * uploads it to Supabase Storage, and returns the public .pdf URL.
 */
export async function generateAndUploadPoPdf({
  poNumber,
  vendorName,
  vendorPhone = '',
  vendorAddress = '',
  vendorGst = '',
  vendorContactPerson = '',
  paymentTerm = '',
  deliveryDate = '',
  items = [],
  subtotal = 0,
  taxAmount = 0,
  grandTotal = 0,
  notes = ''
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  let y = 16;

  // Brand Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(67, 16, 33);
  doc.text('SAINY COUTURE', pageW / 2, y, { align: 'center' });
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(120, 113, 108);
  doc.text('LUXURY HAUTE COUTURE ATELIER • PROCUREMENT DESK', pageW / 2, y, { align: 'center' });
  y += 9;

  // PO Title & Meta
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(67, 16, 33);
  doc.text('PURCHASE ORDER', 14, y);
  doc.setFontSize(9.5);
  doc.text(`PO No: ${poNumber}`, pageW - 14, y, { align: 'right' });
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(120, 113, 108);
  doc.text('ORIGINAL FOR TRADER / TRANSPORTER / SUPPLIER', 14, y);
  doc.text(`PO Date: ${new Date().toLocaleDateString('en-GB')}`, pageW - 14, y, { align: 'right' });
  y += 3;
  doc.setDrawColor(67, 16, 33);
  doc.setLineWidth(0.6);
  doc.line(14, y, pageW - 14, y);
  y += 6;

  // Vendor & Ship To Rounded Cards
  const cardW = (pageW - 32) / 2;
  const cardH = 38;
  doc.setDrawColor(232, 223, 211);
  doc.setFillColor(250, 246, 240);
  doc.roundedRect(14, y, cardW, cardH, 2.5, 2.5, 'FD');
  doc.roundedRect(18 + cardW, y, cardW, cardH, 2.5, 2.5, 'FD');

  // Vendor Card Content
  let vy = y + 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(120, 113, 108);
  doc.text('VENDOR', 18, vy);
  vy += 5.5;
  doc.setFontSize(9.5);
  doc.setTextColor(67, 16, 33);
  doc.text(`${vendorName || '—'} ${vendorPhone ? `(${vendorPhone})` : ''}`, 18, vy);
  vy += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(87, 83, 78);
  doc.text(`Address: ${vendorAddress || '—'}`, 18, vy);
  vy += 4.2;
  doc.text(`GSTIN: ${vendorGst || '—'}`, 18, vy);
  vy += 4.2;
  doc.text(`Contact Name: ${vendorContactPerson || '—'}`, 18, vy);
  vy += 4.2;
  doc.text(`Contact: ${vendorPhone || '—'}`, 18, vy);
  vy += 4.2;
  doc.text(`Payment Term: ${paymentTerm || '—'}`, 18, vy);

  // Ship To Card Content
  let sy = y + 5;
  const sx = 22 + cardW;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(120, 113, 108);
  doc.text('SHIP TO:', sx, sy);
  sy += 5.5;
  doc.setFontSize(9.5);
  doc.setTextColor(67, 16, 33);
  doc.text('SAINY COUTURE ATELIER', sx, sy);
  sy += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(87, 83, 78);
  doc.text('Address: Sainy Couture Atelier, Main Avenue,', sx, sy);
  sy += 4;
  doc.text('Civil Lines, Raipur, Chhattisgarh - 492001', sx, sy);
  sy += 4.2;
  doc.text('GSTIN: 22AAAAA0000A1Z5', sx, sy);
  sy += 4.2;
  doc.text('Contact: +91 1234567890', sx, sy);
  sy += 4.2;
  doc.text('Email: purchase@sainycouture.com', sx, sy);
  sy += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.text(`Expected Delivery: ${deliveryDate || '—'}`, sx, sy);

  y += cardH + 7;

  // Items Table
  const tableStartY = y;
  doc.setFillColor(250, 246, 240);
  doc.rect(14, y, pageW - 28, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(87, 83, 78);
  const ty = y + 5;
  doc.text('S.NO', 16, ty);
  doc.text('INDENT NO.', 26, ty);
  doc.text('MATERIAL', 48, ty);
  doc.text('COLOR', 84, ty);
  doc.text('APPR. QTY', 112, ty, { align: 'right' });
  doc.text('PO QTY', 127, ty, { align: 'right' });
  doc.text('UOM', 131, ty);
  doc.text('RATE (Rs.)', 158, ty, { align: 'right' });
  doc.text('TAX%', 172, ty, { align: 'right' });
  doc.text('TOTAL (Rs.)', pageW - 16, ty, { align: 'right' });
  y += 7.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  items.forEach((it, idx) => {
    const ry = y + 5;
    const apprQty = Number(it.approvedQuantity ?? it.quantity ?? 0);
    const qty = Number(it.quantity ?? it.approvedQuantity ?? 0);
    const rate = Number(it.rate ?? 0);
    const tax = Number(it.tax ?? 0);
    const rowTotal = qty * rate * (1 + tax / 100);

    doc.setTextColor(120, 113, 108);
    doc.text(String(idx + 1), 16, ry);
    doc.setTextColor(91, 23, 46);
    doc.text(String(it.indentNumber || '—'), 26, ry);
    doc.setTextColor(40, 40, 40);
    doc.text(String(it.materialName || '—').slice(0, 20), 48, ry);
    doc.text(String(it.color || '—').slice(0, 10), 84, ry);
    doc.setTextColor(4, 120, 87);
    doc.text(String(apprQty), 112, ry, { align: 'right' });
    doc.setTextColor(40, 40, 40);
    doc.text(String(qty), 127, ry, { align: 'right' });
    doc.text(String(it.uom || '—'), 131, ry);
    doc.text(`Rs.${rate}`, 158, ry, { align: 'right' });
    doc.text(`${tax}%`, 172, ry, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(67, 16, 33);
    doc.text(`Rs.${rowTotal.toFixed(2)}`, pageW - 16, ry, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    y += 7.5;
    doc.setDrawColor(232, 223, 211);
    doc.line(14, y, pageW - 14, y);
  });

  doc.setDrawColor(232, 223, 211);
  doc.roundedRect(14, tableStartY, pageW - 28, y - tableStartY, 2, 2, 'S');
  y += 8;

  // Terms & Summary of Charges
  const leftW = (pageW - 32) * 0.56;
  const rightW = (pageW - 32) * 0.44;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(120, 113, 108);
  doc.text('TERMS & SPECIAL NOTES', 14, y);

  doc.setFillColor(250, 246, 240);
  doc.setDrawColor(232, 223, 211);
  doc.roundedRect(14, y + 2, leftW, 24, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(87, 83, 78);
  doc.text(doc.splitTextToSize(notes || 'Please supply strictly as per specifications.', leftW - 6), 17, y + 7.5);

  const rx = 18 + leftW;
  doc.setFillColor(250, 246, 240);
  doc.setDrawColor(232, 223, 211);
  doc.roundedRect(rx, y, rightW, 26, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(67, 16, 33);
  doc.text('Summary of Charges', rx + 4, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(87, 83, 78);
  doc.text('Taxable Subtotal:', rx + 4, y + 11.5);
  doc.text(`Rs.${Number(subtotal).toFixed(2)}`, rx + rightW - 4, y + 11.5, { align: 'right' });
  doc.text('Tax Amount:', rx + 4, y + 16.5);
  doc.text(`Rs.${Number(taxAmount).toFixed(2)}`, rx + rightW - 4, y + 16.5, { align: 'right' });
  doc.setDrawColor(232, 223, 211);
  doc.line(rx + 4, y + 18.5, rx + rightW - 4, y + 18.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(67, 16, 33);
  doc.text('Grand Total:', rx + 4, y + 23.5);
  doc.text(`Rs.${Number(grandTotal).toFixed(2)}`, rx + rightW - 4, y + 23.5, { align: 'right' });

  y += 42;

  // Signatures
  doc.setDrawColor(200, 195, 190);
  doc.line(18, y, pageW / 2 - 10, y);
  doc.line(pageW / 2 + 10, y, pageW - 18, y);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(120, 113, 108);
  doc.text(`${vendorName || 'Vendor'}'s Sign & Stamp`, 14 + cardW / 2, y - 2, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(67, 16, 33);
  doc.text('For SAINY COUTURE', pageW - 14 - cardW / 2, y - 2, { align: 'center' });

  y += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(40, 40, 40);
  doc.text('Vendor Acceptance', 14 + cardW / 2, y, { align: 'center' });
  doc.text('Authorized Signatory', pageW - 14 - cardW / 2, y, { align: 'center' });
  y += 3.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(120, 113, 108);
  doc.text('Date & Stamp', 14 + cardW / 2, y, { align: 'center' });
  doc.text('Purchase Department', pageW - 14 - cardW / 2, y, { align: 'center' });

  const pdfBlob = doc.output('blob');
  const filePath = `po-files/${poNumber}_${Date.now()}.pdf`;
  const { error: uploadErr } = await supabase.storage
    .from('order-images')
    .upload(filePath, pdfBlob, {
      contentType: 'application/pdf',
      upsert: true
    });
  if (uploadErr) throw uploadErr;

  const { data: urlData } = supabase.storage.from('order-images').getPublicUrl(filePath);
  return urlData?.publicUrl || '';
}
