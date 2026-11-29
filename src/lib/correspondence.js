/**
 * Where the signed-in user stands with another: `sent` (they have asked), `received` (they are asked), `accepted`
 * (they correspond). `email` is the other's, told only once accepted.
 * @typedef {{ userId: string, name: string, state: 'sent' | 'received' | 'accepted', email: string | null }} Correspondence
 */

/**
 * Ask, withdraw what was asked, accept, or end (which also declines and withdraws).
 * @param {string} userId the other user
 * @param {'request' | 'withdraw' | 'accept' | 'end'} action
 * @returns {Promise<string>} what went wrong, or ''
 */
export async function correspond(userId, action) {
	try {
		const res = await fetch(`/api/correspondence/${encodeURIComponent(userId)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
		if (res.ok) return '';
		return (await res.json().catch(() => null))?.message ?? 'Could not do that.';
	} catch {
		return 'Could not do that.';
	}
}
