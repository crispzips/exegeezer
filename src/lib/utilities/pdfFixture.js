/**
 * Builds small PDFs for the tests: each page is a list of text lines `[text, size, x, y]` set in Helvetica
 * (no fonts embedded, which is all text extraction needs). A page with no lines is a blank, as a scan would be.
 * @param {[string, number, number, number][][]} pages @returns {Uint8Array}
 */
export function makePdf(pages) {
	/** @type {string[]} */
	const objects = [];
	const add = (/** @type {string} */ s) => objects.push(s) && objects.length;
	const catalog = add('<< /Type /Catalog /Pages 2 0 R >>');
	const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
	add(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
	add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
	for (const lines of pages) {
		const content = lines
			.map(([t, size, x, y]) => `BT /F1 ${size} Tf ${x} ${y} Td (${t.replace(/[()\\]/g, '\\$&')}) Tj ET`)
			.join('\n');
		const n = objects.length + 1;
		add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${n + 1} 0 R >>`);
		add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
	}
	let pdf = '%PDF-1.4\n';
	const offsets = [];
	objects.forEach((o, i) => {
		offsets.push(pdf.length);
		pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
	});
	const xref = pdf.length;
	pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
	pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
	return new TextEncoder().encode(pdf);
}
