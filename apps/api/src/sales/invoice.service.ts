import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { SaleDto, SaleReturnDto, ShopDto } from '@gestion/shared';
import { formatAr } from '../common/dates';

const STATUS_LABEL: Record<string, string> = {
  PAID: 'Payée',
  PARTIAL: 'Partiellement payée',
  CREDIT: 'À crédit',
  CANCELLED: 'Annulée',
};

const METHOD_LABEL: Record<string, string> = {
  CASH: 'Espèces',
  MOBILE_MONEY: 'Mobile money',
  CARD: 'Carte',
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface InvoiceShopInfo {
  name: string;
  address?: string | null;
  phone?: string | null;
  nif?: string | null;
  stat?: string | null;
}

function shopHeader(doc: PDFKit.PDFDocument, shop: InvoiceShopInfo, left: number): void {
  doc.font('Helvetica-Bold').fontSize(20).fillColor('#0f172a').text(shop.name, left, 50, { width: 300 });
  let y = 76;
  doc.font('Helvetica').fontSize(9).fillColor('#64748b');
  if (shop.address) {
    doc.text(shop.address, left, y, { width: 300 });
    y += 12;
  }
  const contact = [shop.phone, shop.nif ? `NIF : ${shop.nif}` : null, shop.stat ? `STAT : ${shop.stat}` : null]
    .filter(Boolean)
    .join(' · ');
  if (contact) {
    doc.text(contact, left, y, { width: 300 });
  }
}

@Injectable()
export class InvoiceService {
  /** Génère la facture PDF d'une vente (A4). La TVA est détaillée si la vente en porte le taux. */
  build(sale: SaleDto, shop: InvoiceShopInfo | string): Promise<Buffer> {
    const info: InvoiceShopInfo = typeof shop === 'string' ? { name: shop } : shop;
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const left = 50;
      const right = 545;

      // En-tête (nom, adresse, téléphone, NIF et STAT de la boutique).
      shopHeader(doc, info, left);
      doc.font('Helvetica-Bold').fontSize(22).fillColor('#0f766e').text('FACTURE', 350, 50, { width: 195, align: 'right' });
      doc.font('Helvetica').fontSize(10).fillColor('#334155');
      doc.text(`N° ${sale.number}`, 350, 78, { width: 195, align: 'right' });
      doc.text(`Date : ${formatDate(sale.createdAt)}`, 350, 92, { width: 195, align: 'right' });
      if (sale.status === 'CANCELLED') {
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#b91c1c').text('VENTE ANNULÉE', 350, 78, { width: 195, align: 'right' });
        doc.font('Helvetica').fontSize(10).fillColor('#334155');
        doc.text(`N° ${sale.number}`, 350, 94, { width: 195, align: 'right' });
        doc.text(`Date : ${formatDate(sale.createdAt)}`, 350, 108, { width: 195, align: 'right' });
      }

      doc.moveTo(left, 128).lineTo(right, 128).lineWidth(1).strokeColor('#cbd5e1').stroke();

      // Client et vendeur.
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text('Client', left, 140);
      doc.font('Helvetica').fontSize(10).fillColor('#334155').text(sale.customerName ?? 'Client de passage', left, 155);
      doc.font('Helvetica-Bold').fillColor('#0f172a').text('Vendeur', 300, 140);
      doc.font('Helvetica').fillColor('#334155').text(sale.sellerName ?? '—', 300, 155);
      doc.font('Helvetica-Bold').fillColor('#0f172a').text('Statut', 420, 140);
      doc.font('Helvetica').fillColor('#334155').text(STATUS_LABEL[sale.status] ?? sale.status, 420, 155);

      // Tableau des articles.
      let y = 188;
      doc.rect(left, y, right - left, 22).fill('#f1f5f9');
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#334155');
      doc.text('DÉSIGNATION', left + 8, y + 7, { width: 215 });
      doc.text('QTÉ', 280, y + 7, { width: 80, align: 'right' });
      doc.text('PRIX UNIT.', 365, y + 7, { width: 80, align: 'right' });
      doc.text('TOTAL', 450, y + 7, { width: 87, align: 'right' });
      y += 30;

      doc.font('Helvetica').fontSize(9).fillColor('#0f172a');
      for (const item of sale.items) {
        if (y > 700) {
          doc.addPage();
          y = 60;
        }
        doc.text(item.productName, left + 8, y, { width: 210, ellipsis: true, lineBreak: false });
        doc.text(`${item.quantity} ${item.unit}`, 280, y, { width: 80, align: 'right' });
        doc.text(formatAr(item.unitPrice), 365, y, { width: 80, align: 'right' });
        doc.text(formatAr(item.lineTotal), 450, y, { width: 87, align: 'right' });
        y += 18;
        doc.moveTo(left, y - 4).lineTo(right, y - 4).lineWidth(0.5).strokeColor('#e2e8f0').stroke();
      }

      // Totaux.
      y += 10;
      const row = (label: string, value: string, bold = false, color = '#0f172a') => {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(color);
        doc.text(label, 350, y, { width: 90, align: 'right' });
        doc.text(value, 445, y, { width: 92, align: 'right' });
        y += 17;
      };
      const vatRate = sale.vatRate ?? 0;
      if (vatRate > 0) {
        const vat = Math.round((sale.total * vatRate) / (100 + vatRate));
        row('Total hors taxe', formatAr(sale.total - vat));
        row(`TVA (${vatRate} %)`, formatAr(vat));
        row('Total TTC', formatAr(sale.total), true);
      } else {
        row('Total', formatAr(sale.total), true);
      }
      row('Payé', formatAr(sale.paidAmount));
      const remaining = Math.max(0, sale.total - sale.paidAmount);
      row('Reste à payer', formatAr(remaining), true, remaining > 0 ? '#b91c1c' : '#0f766e');
      const returnedTotal = sale.returnedTotal ?? 0;
      if (returnedTotal > 0) {
        row('Retourné (avoir)', formatAr(returnedTotal), true, '#b45309');
      }

      // Paiements.
      if (sale.payments.length > 0) {
        y += 12;
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text('Paiements enregistrés', left, y);
        y += 14;
        doc.font('Helvetica').fontSize(9).fillColor('#334155');
        for (const payment of sale.payments) {
          doc.text(
            `${formatDate(payment.createdAt)} — ${METHOD_LABEL[payment.method] ?? payment.method} — ${formatAr(payment.amount)}`,
            left,
            y,
          );
          y += 13;
        }
      }

      if (sale.cancelledAt) {
        y += 10;
        doc
          .font('Helvetica-Oblique')
          .fontSize(9)
          .fillColor('#b91c1c')
          .text(
            `Vente annulée le ${formatDate(sale.cancelledAt)}${sale.cancelReason ? ` — ${sale.cancelReason}` : ''}.`,
            left,
            y,
            { width: 330 },
          );
      }

      if (sale.note) {
        y += 10;
        doc.font('Helvetica-Oblique').fontSize(9).fillColor('#64748b').text(`Note : ${sale.note}`, left, y, { width: 330 });
      }

      // Pied de page.
      doc.font('Helvetica').fontSize(9).fillColor('#94a3b8').text(
        `Facture générée par Duka le ${formatDate(new Date().toISOString())} — Merci de votre visite.`,
        left,
        780,
        { width: right - left, align: 'center' },
      );

      doc.end();
    });
  }

  /** Génère l'avoir PDF d'un retour (A4). */
  buildCreditNote(ret: SaleReturnDto, sale: SaleDto, shop: InvoiceShopInfo | string): Promise<Buffer> {
    const info: InvoiceShopInfo = typeof shop === 'string' ? { name: shop } : shop;
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const left = 50;
      const right = 545;

      shopHeader(doc, info, left);
      doc.font('Helvetica-Bold').fontSize(22).fillColor('#b45309').text('AVOIR', 350, 50, { width: 195, align: 'right' });
      doc.font('Helvetica').fontSize(10).fillColor('#334155');
      doc.text(`N° ${ret.number}`, 350, 78, { width: 195, align: 'right' });
      doc.text(`Date : ${formatDate(ret.createdAt)}`, 350, 92, { width: 195, align: 'right' });
      doc.text(`Facture d'origine : ${sale.number}`, 350, 106, { width: 195, align: 'right' });

      doc.moveTo(left, 128).lineTo(right, 128).lineWidth(1).strokeColor('#cbd5e1').stroke();

      doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text('Client', left, 140);
      doc.font('Helvetica').fontSize(10).fillColor('#334155').text(sale.customerName ?? 'Client de passage', left, 155);
      doc.font('Helvetica-Bold').fillColor('#0f172a').text('Date de la vente', 300, 140);
      doc.font('Helvetica').fillColor('#334155').text(formatDate(sale.createdAt), 300, 155);

      let y = 188;
      doc.rect(left, y, right - left, 22).fill('#fef3c7');
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#334155');
      doc.text('DÉSIGNATION', left + 8, y + 7, { width: 215 });
      doc.text('QTÉ', 280, y + 7, { width: 80, align: 'right' });
      doc.text('PRIX UNIT.', 365, y + 7, { width: 80, align: 'right' });
      doc.text('TOTAL', 450, y + 7, { width: 87, align: 'right' });
      y += 30;

      doc.font('Helvetica').fontSize(9).fillColor('#0f172a');
      for (const item of ret.items) {
        if (y > 700) {
          doc.addPage();
          y = 60;
        }
        doc.text(item.productName, left + 8, y, { width: 210, ellipsis: true, lineBreak: false });
        doc.text(`${item.quantity} ${item.unit}`, 280, y, { width: 80, align: 'right' });
        doc.text(formatAr(item.unitPrice), 365, y, { width: 80, align: 'right' });
        doc.text(formatAr(item.lineTotal), 450, y, { width: 87, align: 'right' });
        y += 18;
        doc.moveTo(left, y - 4).lineTo(right, y - 4).lineWidth(0.5).strokeColor('#e2e8f0').stroke();
      }

      y += 10;
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a');
      doc.text('Montant de l’avoir', 300, y, { width: 140, align: 'right' });
      doc.text(formatAr(ret.total), 445, y, { width: 92, align: 'right' });
      y += 26;

      doc.font('Helvetica').fontSize(9).fillColor('#334155');
      const text = ret.restocked
        ? 'Les articles retournés ont été remis en stock. Le montant est crédité au compte du client (dette diminuée, puis avoir disponible sur la prochaine vente).'
        : 'Les articles retournés n’ont pas été remis en stock. Le montant est crédité au compte du client (dette diminuée, puis avoir disponible sur la prochaine vente).';
      doc.text(text, left, y, { width: right - left });
      if (ret.reason) {
        y += 34;
        doc.font('Helvetica-Oblique').text(`Motif : ${ret.reason}`, left, y, { width: right - left });
      }

      doc.font('Helvetica').fontSize(9).fillColor('#94a3b8').text(
        `Avoir généré par Duka le ${formatDate(new Date().toISOString())}.`,
        left,
        780,
        { width: right - left, align: 'center' },
      );

      doc.end();
    });
  }
}

export type { ShopDto };
