import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { SaleDto } from '@gestion/shared';
import { formatAr } from '../common/dates';

const STATUS_LABEL: Record<string, string> = {
  PAID: 'Payée',
  PARTIAL: 'Partiellement payée',
  CREDIT: 'À crédit',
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

@Injectable()
export class InvoiceService {
  /** Génère la facture PDF d'une vente (A4). La TVA est détaillée si la vente en porte le taux. */
  build(sale: SaleDto, shopName: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const left = 50;
      const right = 545;

      // En-tête.
      doc.font('Helvetica-Bold').fontSize(20).fillColor('#0f172a').text(shopName, left, 50, { width: 300 });
      doc.font('Helvetica').fontSize(10).fillColor('#64748b').text('Gestion de stock et ventes — Duka', left, 76, { width: 300 });
      doc.font('Helvetica-Bold').fontSize(22).fillColor('#0f766e').text('FACTURE', 350, 50, { width: 195, align: 'right' });
      doc.font('Helvetica').fontSize(10).fillColor('#334155');
      doc.text(`N° ${sale.number}`, 350, 78, { width: 195, align: 'right' });
      doc.text(`Date : ${formatDate(sale.createdAt)}`, 350, 92, { width: 195, align: 'right' });

      doc.moveTo(left, 112).lineTo(right, 112).lineWidth(1).strokeColor('#cbd5e1').stroke();

      // Client et vendeur.
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text('Client', left, 126);
      doc.font('Helvetica').fontSize(10).fillColor('#334155').text(sale.customerName ?? 'Client de passage', left, 141);
      doc.font('Helvetica-Bold').fillColor('#0f172a').text('Vendeur', 300, 126);
      doc.font('Helvetica').fillColor('#334155').text(sale.sellerName ?? '—', 300, 141);
      doc.font('Helvetica-Bold').fillColor('#0f172a').text('Statut', 420, 126);
      doc.font('Helvetica').fillColor('#334155').text(STATUS_LABEL[sale.status] ?? sale.status, 420, 141);

      // Tableau des articles.
      let y = 175;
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
}
