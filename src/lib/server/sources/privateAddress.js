import { BlockList, isIP } from 'node:net';

/** IPv4 that isn't a public web server: this machine, private networks, and ranges set aside for other uses */
const reserved4 = new BlockList();
for (const [net, bits] of /** @type {const} */ ([
	['0.0.0.0', 8],
	['10.0.0.0', 8],
	['100.64.0.0', 10],
	['127.0.0.0', 8],
	['169.254.0.0', 16],
	['172.16.0.0', 12],
	['192.0.0.0', 24],
	['192.0.2.0', 24],
	['192.88.99.0', 24],
	['192.168.0.0', 16],
	['198.18.0.0', 15],
	['198.51.100.0', 24],
	['203.0.113.0', 24],
	['224.0.0.0', 3]
]))
	reserved4.addSubnet(net, bits, 'ipv4');

/**
 * IPv6 is the other way about: only "global unicast" is public. That leaves out this machine (::1), private and
 * link-local addresses, and every form that carries an IPv4 address inside it as ::ffff:127.0.0.1 does.
 */
const public6 = new BlockList();
public6.addSubnet('2000::', 3, 'ipv6');

/** ranges inside global unicast that aren't public servers (2001::/23 and 2002::/16 can carry an IPv4 address) */
const reserved6 = new BlockList();
for (const [net, bits] of /** @type {const} */ ([
	['2001::', 23],
	['2001:db8::', 32],
	['2002::', 16],
	['3fff::', 20]
]))
	reserved6.addSubnet(net, bits, 'ipv6');

/**
 * Whether an address is not on the public internet. Anything that isn't an address at all counts as private.
 * @param {string} ip an IPv4 or IPv6 address, without brackets
 */
export function isPrivateAddress(ip) {
	const family = isIP(ip);
	if (family === 4) return reserved4.check(ip, 'ipv4');
	if (family !== 6) return true;
	// (a zone, "%en0", only ever follows a link-local address)
	return ip.includes('%') || !public6.check(ip, 'ipv6') || reserved6.check(ip, 'ipv6');
}
