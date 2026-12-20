import { test } from 'node:test';
import assert from 'node:assert/strict';
import MarkdownIt from 'markdown-it';
import markdownMath from './markdownMath.js';

const md = new MarkdownIt({ html: false }).use(markdownMath);
const has = (/** @type {string} */ s, /** @type {string} */ what) => assert.ok(s.includes(what), `${what} in ${s.slice(0, 200)}`);

test('inline dollars are typeset', () => {
	const out = md.render('Let $x^2 + y_1$ be small.');
	has(out, 'class="katex"');
	assert.ok(!out.includes('katex-display'));
});
test('underscores and stars inside a formula are not emphasis', () => {
	const out = md.render('$a_1 * b_2 * c_3$');
	assert.ok(!out.includes('<em>'));
});
test('prices are not formulae', () => {
	const out = md.render('It cost $5 and then $6 more.');
	assert.ok(!out.includes('katex'));
	has(out, '$5 and then $6');
});
test('an escaped dollar is a dollar', () => {
	const out = md.render('Pay \\$5 and \\$6.');
	assert.ok(!out.includes('katex'));
});
test('display forms', () => {
	has(md.render('Here $$E=mc^2$$ now'), 'katex-display');
	has(md.render('\\(a+b\\) and \\[c+d\\]'), 'katex-display');
	const block = md.render('$$\n\\int_0^1 x\\,dx\n= \\frac12\n$$');
	has(block, 'math-block');
	has(block, 'katex-display');
});
test('bad TeX does not throw', () => {
	has(md.render('$\\frac{1$'), 'katex-error');
});
test('raw html stays off', () => {
	const out = md.render('<b>x</b> $a<b$');
	assert.ok(!out.includes('<b>x'));
});

test('MathML is kept, cleaned', () => {
	const out = md.render('So <math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><mi>a</mi><mn>2</mn></mfrac></math> here.');
	has(out, '<math><mfrac><mi>a</mi><mn>2</mn></mfrac></math>');
	const block = md.render('<math display="block">\n<mi>x</mi>\n<mo>&lt;</mo>\n<mn>1</mn>\n</math>');
	has(block, '<math display="block">');
	has(block, '&lt;');
});
test('MathML with anything unsafe stays plain text', () => {
	for (const bad of [
		'<math><script>alert(1)</script></math>',
		'<math><mi onclick="x()">a</mi></math>',
		'<math><mi style="x">a</mi></math>',
		'<math><mi width="1&quot; onload=&quot;x">a</mi></math>',
		'<math><mrow><mi>a</mi></math>',
		'<math><a href="javascript:x">a</a></math>',
		'<math><mtext><img src=x></mtext></math>'
	]) {
		const out = md.render(bad);
		assert.ok(!/<(script|a|img)\b|<[^>]*\s(onclick|onload|style)=/.test(out), out);
		if (!/onclick|style|onload|<img/.test(bad)) assert.ok(!out.includes('<math'), out);
	}
});
test('MathML attributes outside the list are dropped, not trusted', () => {
	const out = md.render('<math><mi onclick="x()" style="color:red" mathvariant="bold">a</mi></math>');
	has(out, '<mi mathvariant="bold">a</mi>');
});
test('MathML drops its annotations', () => {
	const out = md.render('<math><semantics><mi>a</mi><annotation encoding="application/x-tex">a</annotation></semantics></math>');
	has(out, '<semantics><mi>a</mi></semantics>');
	assert.ok(!out.includes('annotation'));
});
