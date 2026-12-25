/** the elements holding a passage of the text, in the various views */
export const BLOCKS = '.md, [data-para] p, [data-node] p, p.para-text';

/** A block's text, and a way to turn places in it back into a range. @param {Element} block
 * @param {string} [skip] the elements whose text is left out */
export function readBlock(block, skip = 'code, pre, button, sup, .footnote-ref, .katex, math') {
	const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
		acceptNode: (n) => (n.parentElement?.closest(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
	});
	/** @type {{ node: Node, at: number }[]} */
	const nodes = [];
	let text = '';
	for (let n = walker.nextNode(); n; n = walker.nextNode()) {
		nodes.push({ node: n, at: text.length });
		text += n.textContent;
	}
	/** @param {number} start @param {number} end */
	const range = (start, end) => {
		const r = document.createRange();
		const from = /** @type {{ node: Node, at: number }} */ (nodes.findLast((n) => n.at <= start));
		const to = /** @type {{ node: Node, at: number }} */ (nodes.findLast((n) => n.at < end));
		r.setStart(from.node, start - from.at);
		r.setEnd(to.node, end - to.at);
		return r;
	};
	/** the place in the text of a place in one of its nodes, or -1 @param {Node} node @param {number} offset */
	const at = (node, offset) => {
		const found = nodes.find((n) => n.node === node);
		return found ? found.at + offset : -1;
	};
	return { text, range, at };
}
