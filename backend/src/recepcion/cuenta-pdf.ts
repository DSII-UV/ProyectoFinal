import PDFDocument from 'pdfkit';
import { Cuenta } from './recepcion.types';

const pesos = (n: number) =>
  `$ ${n.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** Genera la cuenta de la estadía (hospedaje + consumos) en PDF. */
export function cuentaPdf(c: Cuenta): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margin: 50 });
    const partes: Buffer[] = [];
    doc.on('data', (p: Buffer) => partes.push(p));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);

    const r = c.reserva;
    doc.info.Title = `Cuenta ${r.codigo} · Hotel Bahía`;

    doc.fontSize(20).text('Hotel Bahía', { align: 'left' });
    doc.fontSize(10).fillColor('#555').text('Cuenta de la estadía');
    doc.moveDown();
    doc.fillColor('#000').fontSize(11);
    doc.text(`Reserva: ${r.codigo}    Estado: ${r.estado}`);
    doc.text(`Huésped: ${r.huesped.nombre} <${r.huesped.email}>`);
    doc.text(
      `Habitación: ${r.habitacion.numero} (${r.habitacion.tipo})    Huéspedes: ${r.huespedes}`,
    );
    doc.text(`Llegada: ${r.llegada}    Salida: ${r.salida}`);
    doc.moveDown();

    const fila = (concepto: string, valor: string, negrita = false) => {
      const y = doc.y;
      doc.font(negrita ? 'Helvetica-Bold' : 'Helvetica');
      doc.text(concepto, 50, y, { width: 380 });
      doc.text(valor, 430, y, { width: 130, align: 'right' });
      doc.font('Helvetica');
    };

    doc.fontSize(13).text('Hospedaje');
    doc.fontSize(11);
    const alta =
      r.nochesTemporadaAlta > 0
        ? ` (${r.nochesTemporadaAlta} en temporada alta, +20 %)`
        : '';
    fila(
      `${r.noches} noche(s) × ${pesos(r.tarifa)}${alta}`,
      pesos(c.hospedaje),
    );
    doc.moveDown();

    doc.fontSize(13).text('Consumos', 50);
    doc.fontSize(11);
    if (c.consumos.length === 0) {
      doc.fillColor('#555').text('Sin consumos registrados.', 50);
      doc.fillColor('#000');
    }
    for (const x of c.consumos) {
      fila(
        `${x.cantidad} × ${x.producto} (${pesos(x.precioUnitario)})`,
        pesos(x.total),
      );
    }
    if (c.cargoCancelacion > 0) {
      doc.moveDown();
      fila('Cargo por cancelación', pesos(c.cargoCancelacion));
    }

    doc.moveDown();
    doc.moveTo(50, doc.y).lineTo(560, doc.y).stroke();
    doc.moveDown(0.5);
    doc.fontSize(14);
    fila('TOTAL', pesos(c.total), true);
    doc.moveDown(2);
    doc
      .fontSize(9)
      .fillColor('#555')
      .text(
        `Generada el ${new Date(c.generadaEn).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}`,
        50,
      );

    doc.end();
  });
}
