/**
 * How large a request may be. The server as a whole takes what the largest text needs (`BODY_SIZE_LIMIT`, set in the
 * dockerfile); every request but one carrying a text is held to adapter-node's usual cap.
 */

export const USUAL_LIMIT = 512 * 1024;

/** whether this is a text being created or saved @param {string} method @param {string} path */
const carriesText = (method, path) =>
	(method === 'POST' && path === '/api/texts') || (method === 'PUT' && /^\/api\/texts\/[^/]+$/.test(path));

/**
 * The refusal a request earns by its size, before any of its body is read.
 * @param {Request} request
 * @param {string} path
 * @returns {Response | null}
 */
export function overLimit(request, path) {
	if (carriesText(request.method, path)) return null;
	// a body sent without saying its length could be any size
	if (request.headers.has('transfer-encoding') && !request.headers.has('content-length'))
		return Response.json({ message: 'A request must say how long it is.' }, { status: 411 });
	if (Number(request.headers.get('content-length')) > USUAL_LIMIT)
		return Response.json({ message: 'That is too large to send.' }, { status: 413 });
	return null;
}
