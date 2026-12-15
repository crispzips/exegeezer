// The app's own OCR for scanned PDFs: ocrmypdf (Tesseract inside) adds a text layer to a PDF that has none,
// and pdfToMarkdown then reads it like any other. Needs `ocrmypdf` and `tesseract` installed on the server.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export class OcrError extends Error {
	/** @param {'unavailable' | 'failed' | 'timeout'} code @param {string} message */
	constructor(code, message) {
		super(message);
		this.code = code;
	}
}

/** ISO 639-3 (as Zenodo gives) and 639-1 codes → Tesseract language names. */
const TESSERACT = /** @type {Record<string, string>} */ ({
	en: 'eng', eng: 'eng',
	la: 'lat', lat: 'lat',
	el: 'ell', ell: 'ell', gre: 'ell', grc: 'grc',
	he: 'heb', heb: 'heb',
	de: 'deu', deu: 'deu', ger: 'deu',
	fr: 'fra', fra: 'fra', fre: 'fra',
	it: 'ita', ita: 'ita',
	es: 'spa', spa: 'spa',
	sa: 'san', san: 'san',
	ar: 'ara', ara: 'ara'
});

/** @type {Promise<Set<string> | null> | undefined} */
let installed;

/** The language packs Tesseract has, or null when OCR is not installed here. */
function availableLanguages() {
	installed ??= new Promise((resolve) => {
		execFile('tesseract', ['--list-langs'], { timeout: 10000 }, (err, out) => {
			if (err) return resolve(null);
			execFile('ocrmypdf', ['--version'], { timeout: 10000 }, (err2) => {
				resolve(err2 ? null : new Set(out.split('\n').slice(1).map((s) => s.trim()).filter(Boolean)));
			});
		});
	});
	return installed;
}

/** Whether the server can do OCR at all. */
export async function ocrAvailable() {
	return (await availableLanguages()) !== null;
}

/**
 * Adds a text layer to a scanned PDF.
 * @param {Uint8Array | ArrayBuffer} data the PDF file
 * @param {{ languages?: string[], timeoutMs?: number }} [options] language codes (639-1 or 639-3); English is always tried
 * @returns {Promise<Uint8Array>} the PDF with a text layer
 * @throws {OcrError}
 */
export async function ocrPdf(data, { languages = [], timeoutMs = 20 * 60 * 1000 } = {}) {
	const have = await availableLanguages();
	if (!have) throw new OcrError('unavailable', 'This server has no OCR installed (ocrmypdf and tesseract).');
	const wanted = ['eng', ...languages.map((l) => TESSERACT[l.toLowerCase().trim()]).filter(Boolean)];
	const langs = [...new Set(wanted)].filter((l) => have.has(l));
	if (!langs.length) langs.push('eng');
	const dir = await mkdtemp(join(tmpdir(), 'exegeezer-ocr-'));
	try {
		const src = join(dir, 'in.pdf');
		const dst = join(dir, 'out.pdf');
		await writeFile(src, data instanceof Uint8Array ? data : new Uint8Array(data));
		await new Promise((resolve, reject) => {
			execFile(
				'ocrmypdf',
				['--skip-text', '--rotate-pages', '--deskew', '--optimize', '0', '--output-type', 'pdf', '-l', langs.join('+'), src, dst],
				{ timeout: timeoutMs, maxBuffer: 1 << 20 },
				(err, _out, stderr) => {
					if (!err) return resolve(undefined);
					if (/** @type {any} */ (err).killed) return reject(new OcrError('timeout', 'OCR took too long.'));
					reject(new OcrError('failed', `OCR failed: ${String(stderr).trim().split('\n').pop() || err.message}`));
				}
			);
		});
		return new Uint8Array(await readFile(dst));
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}
