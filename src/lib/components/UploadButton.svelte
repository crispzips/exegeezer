<script>
	import { Computer } from '@boxicons/svelte';
	import SourceButton from '#lib/components/SourceButton.svelte';
	import { docxToText } from '#lib/utilities/docxToText.js';
	import { PdfError } from '#lib/utilities/pdfToMarkdown.js';

	/** @type {HTMLInputElement | undefined} */
	let fileInput;

	/** @type {{ uploadedfiles?: { name: string, text: string }[], onloaded?: () => void, onclick?: () => void, oncancel?: () => void, small?: boolean, active?: boolean }} */
	let { uploadedfiles = $bindable([]), onloaded, onclick, oncancel, small = false, active = false } = $props();

	/** @type {string} what to tell the user about a file that could not be read (a scanned PDF, say) */
	let problem = $state('');

	/** @param {File} file @returns {Promise<string>} */
	async function readFile(file) {
		const name = file.name.toLowerCase();
		// Word files are converted to text (headings become "#" lines)
		if (name.endsWith('.docx')) return docxToText(file);
		// PDFs are read from their text layer into Markdown (headings become "#" lines); the reader loads on demand
		if (name.endsWith('.pdf')) {
			const { pdfToMarkdown } = await import('#lib/utilities/pdfToMarkdown.js');
			return (await pdfToMarkdown(await file.arrayBuffer())).markdown;
		}
		return file.text();
	}

	/** @param {Event & { currentTarget: HTMLInputElement }} e */
	async function onFilesChosen(e) {
		const input = e.currentTarget; // currentTarget is null after an await
		const chosen = Array.from(input.files ?? []);
		problem = '';
		/** @type {{ name: string, text: string }[]} */
		const loaded = [];
		for (const file of chosen) {
			try {
				// a PDF becomes Markdown, so it is given the name of one
				loaded.push({ name: file.name.replace(/\.pdf$/i, '.md'), text: await readFile(file) });
			} catch (err) {
				problem = `${file.name}: ${err instanceof PdfError ? err.message : 'that file could not be read.'}`;
			}
		}
		if (problem) alert(problem);
		uploadedfiles = [...uploadedfiles, ...loaded];
		input.value = ''; // lets you pick the same file again later
		onloaded?.();
	}
</script>

<input
	bind:this={fileInput}
	type="file"
	accept=".txt,.md,.xml,.docx,.pdf,text/*"
	onchange={onFilesChosen}
	oncancel={() => oncancel?.()}
	class="hidden"
/>

<SourceButton name="Browse Computer" onclick={() => (onclick?.(), fileInput?.click())} {small} {active}>
	<Computer width={small ? 22 : 40} height={small ? 22 : 40} />
</SourceButton>
