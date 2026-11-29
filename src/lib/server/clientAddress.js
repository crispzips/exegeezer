/** The request header holding the client's address as the server sees it (set in hooks.server.js). */
export const CLIENT_ADDRESS_HEADER = 'x-exegeezer-client-address';

/**
 * Who is asking. Behind a proxy, adapter-node must be told which header names them (ADDRESS_HEADER); where that
 * header is missing the answer is "unknown", and all such requests are counted together.
 * @param {{ getClientAddress: () => string }} event
 */
export function addressOf(event) {
	try {
		return event.getClientAddress();
	} catch {
		return 'unknown';
	}
}
