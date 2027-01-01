/* PDF und Excel aus fertigen Blättern. Wird erst beim Exportieren geladen.
   Ein Blatt: { name, spalten: [[Titel, Art, Breite]], zeilen: [[Wert, …]], summe: [Wert, …] }, Art: text | geld | zahl | datum */
(() => {
  const xml = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const datumZahl = d => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5);
  const buchstabe = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s };

  /* ---------- Zip ohne Verdichtung ---------- */
  const TAB = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = TAB[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 };
  function zip(dateien) {
    const teile = [], ende = []; let pos = 0;
    for (const [name, text] of dateien) {
      const n = new TextEncoder().encode(name), b = new TextEncoder().encode(text), c = crc(b);
      const kopf = (z, sig) => { const v = new DataView(new ArrayBuffer(z ? 46 : 30)); let p = 0; const w = (x, g) => { g === 4 ? v.setUint32(p, x, true) : v.setUint16(p, x, true); p += g };
        w(sig, 4); if (z) w(20, 2); w(20, 2); w(0x800, 2); w(0, 2); w(0, 2); w(0x5821, 2); w(c, 4); w(b.length, 4); w(b.length, 4); w(n.length, 2); w(0, 2); if (z) { w(0, 2); w(0, 2); w(0, 2); w(0, 4); w(pos, 4) } return new Uint8Array(v.buffer) };
      ende.push(kopf(true, 0x02014b50), n); const k = kopf(false, 0x04034b50); teile.push(k, n, b); pos += k.length + n.length + b.length;
    }
    const gr = ende.reduce((s, x) => s + x.length, 0), v = new DataView(new ArrayBuffer(22));
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, dateien.length, true); v.setUint16(10, dateien.length, true); v.setUint32(12, gr, true); v.setUint32(16, pos, true);
    return new Blob([...teile, ...ende, new Uint8Array(v.buffer)]);
  }

  function xlsx(blaetter) {
    const ART = { text: 2, geld: 3, zahl: 4, datum: 5, mess: 8 }, H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', M = NS + 'spreadsheetml/2006/main';
    const zelle = (w, s, z, art, fett) => { const r = buchstabe(s) + z, st = fett && art === 'geld' ? 6 : fett ? 7 : ART[art];
      if (w == null || w === '') return `<c r="${r}" s="${st}"/>`; if (w instanceof Date) return `<c r="${r}" s="${st}"><v>${datumZahl(w)}</v></c>`; if (typeof w === 'number') return `<c r="${r}" s="${st}"><v>${w}</v></c>`;
      return `<c r="${r}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${xml(w)}</t></is></c>` };
    const blatt = b => { const n = b.spalten.length, letzte = b.zeilen.length + 1;
      return H + `<worksheet xmlns="${M}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${b.spalten.map((s, i) => `<col min="${i + 1}" max="${i + 1}" width="${s[2]}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${b.spalten.map((s, i) => `<c r="${buchstabe(i)}1" s="1" t="inlineStr"><is><t>${xml(s[0])}</t></is></c>`).join('')}</row>${b.zeilen.map((z, i) => `<row r="${i + 2}">${z.map((w, s) => zelle(w, s, i + 2, b.spalten[s][1])).join('')}</row>`).join('')}${b.summe ? `<row r="${letzte + 1}">${b.summe.map((w, s) => zelle(w, s, letzte + 1, b.spalten[s][1], true)).join('')}</row>` : ''}</sheetData><autoFilter ref="A1:${buchstabe(n - 1)}${letzte}"/><pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>` };
    const rand = '<border><left/><right/><top/><bottom/><diagonal/></border>', al = '<alignment vertical="top" wrapText="1"/>';
    const stil = H + `<styleSheet xmlns="${M}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF3A3D40"/></patternFill></fill></fills><borders count="2">${rand}<border><left/><right/><top style="thin"><color rgb="FF3A3D40"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="9"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf><xf applyAlignment="1">${al}</xf><xf numFmtId="164" applyNumberFormat="1" applyAlignment="1">${al}</xf><xf numFmtId="3" applyNumberFormat="1" applyAlignment="1">${al}</xf><xf numFmtId="14" applyNumberFormat="1" applyAlignment="1">${al.replace('/>', ' horizontal="left"/>')}</xf><xf fontId="2" borderId="1" numFmtId="164" applyFont="1" applyBorder="1" applyNumberFormat="1"/><xf fontId="2" borderId="1" applyFont="1" applyBorder="1"/><xf applyAlignment="1">${al}</xf></cellXfs><cellStyles count="1"><cellStyle name="Standard" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    const R = NS + 'officeDocument/2006/relationships', CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return new Blob([zip([
      ['[Content_Types].xml', H + `<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}styles+xml"/>${blaetter.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', H + `<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', H + `<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${blaetter.map((b, i) => `<sheet name="${xml(b.name.replace(/[\\/*?:[\]]/g, ' ').slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${blaetter.map((b, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(b.name.replace(/[\\/*?:[\]]/g, ' ').slice(0, 31).replace(/'/g, "''"))}'!$A$1:$${buchstabe(b.spalten.length - 1)}$${b.zeilen.length + 1}</definedName>`).join('')}</definedNames></workbook>`],
      ['xl/_rels/workbook.xml.rels', H + `<Relationships xmlns="${NS}package/2006/relationships">${blaetter.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${blaetter.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', stil], ...blaetter.map((b, i) => [`xl/worksheets/sheet${i + 1}.xml`, blatt(b)])
    ])], { type: CT + 'sheet' });
  }

  const lade = u => new Promise((ja, nein) => { const s = document.createElement('script'); s.src = u; s.onload = ja; s.onerror = nein; document.head.append(s) });
  async function pdf(blaetter, stand) {
    if (!window.jspdf) await lade('lib/jspdf.js');
    if (!window.jspdf.jsPDF.API.autoTable) await lade('lib/autotable.js');
    const d = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' }), B = d.internal.pageSize.getWidth(), H = d.internal.pageSize.getHeight(), R = 14;
    /* Die eingebaute Schrift kennt nur westeuropäische Zeichen */
    const t = s => String(s ?? '').replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[^\n\u0020-\u007e\u00a1-\u00ff€„“”‘’‚–—…•™ŠšŽžŒœŸ]/gu, '');
    const w = (v, art) => v == null || v === '' ? '' : v instanceof Date ? v.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : t(typeof v === 'number' ? art === 'geld' ? v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' }) : v.toLocaleString('de-DE') : v);
    d.setFont('helvetica', 'bold').setFontSize(20).setTextColor(43, 45, 47).text('Bürozettel', R, 20);
    d.setFont('helvetica', 'normal').setFontSize(10).setTextColor(93, 97, 100).text('Stand ' + stand, R, 26);
    let y = 36;
    for (const b of blaetter) {
      if (y > H - 45) { d.addPage(); y = 18 }
      d.setFont('helvetica', 'bold').setFontSize(13).setTextColor(43, 45, 47).text(t(b.name), R, y);
      const ges = b.spalten.reduce((s, x) => s + x[2], 0), rechts = i => /geld|zahl|mess/.test(b.spalten[i][1]);
      d.autoTable({ startY: y + 3, margin: { left: R, right: R, top: 16, bottom: 16 }, head: [b.spalten.map(s => t(s[0]))], body: b.zeilen.map(z => z.map((v, i) => w(v, b.spalten[i][1]))), foot: b.summe ? [b.summe.map((v, i) => w(v, b.spalten[i][1]))] : undefined, showFoot: 'lastPage', theme: 'plain', rowPageBreak: 'avoid',
        styles: { font: 'helvetica', fontSize: 9, cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 }, textColor: [43, 45, 47], overflow: 'linebreak', valign: 'top', lineColor: [217, 219, 220], lineWidth: { bottom: .2 } },
        headStyles: { fillColor: [58, 61, 64], textColor: 255, fontStyle: 'bold' }, footStyles: { fontStyle: 'bold', lineColor: [58, 61, 64], lineWidth: { top: .4 } },
        columnStyles: Object.fromEntries(b.spalten.map((s, i) => [i, { cellWidth: s[2] / ges * (B - 2 * R) }])), didParseCell: c => { if (rechts(c.column.index)) c.cell.styles.halign = 'right' } });
      y = d.lastAutoTable.finalY + 14;
    }
    const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i); d.setFont('helvetica', 'normal').setFontSize(8).setTextColor(93, 97, 100).text(`Seite ${i} von ${n}`, B - R, H - 8, { align: 'right' }) }
    return d.output('blob');
  }
  window.BZX = { xlsx, pdf, zip };
})();
