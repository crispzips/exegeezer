/**
 * Puts the editing cursor in a text field, after the last character.
 * Also a Svelte action: `use:caretAtEnd` does it as the field appears.
 * @param {HTMLInputElement | HTMLTextAreaElement} node
 */
export function caretAtEnd(node) {
	node.focus();
	node.setSelectionRange(node.value.length, node.value.length);
}
