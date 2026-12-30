// A bounded interpreter for the playground. It evaluates only the operations
// below. A program has one function, no loops, and no calls to other functions.
const levels = [
	["||"], ["&&"], ["==", "!=", "<", "<=", ">", ">="],
	["|"], ["^"], ["&"], ["<<", ">>"], ["+", "-"], ["*", "/", "%"],
];
const precedence = new Map(levels.flatMap((ops, i) => ops.map(op => [op, i + 1])));
const reserved = new Set((
	"import pub fn struct enum const var if else for break continue return match xfer lend linear asm undo " +
	"bool string never Option Result true false len size_of field_offset static_assert trap load store widen truncate bitcast _"
).split(" "));
const integer = /^[iu](8|16|32|64)$/;
const number = /^(?:0x_*[\da-fA-F][\da-fA-F_]*|0b_*[01][01_]*|\d[\d_]*)$/;
const width = type => Number(type.slice(1));
const wrap = (type, value) => type.startsWith("i")
	? BigInt.asIntN(width(type), value) : BigInt.asUintN(width(type), value);
const maximum = type => (1n << BigInt(width(type) - Number(type.startsWith("i")))) - 1n;

export class PlaygroundError extends Error {
	constructor(message, token) {
		super(message);
		this.offset = token?.index;
		this.length = token?.[0].length;
	}
}

function fail(token, message) {
	throw new PlaygroundError(message, token);
}

function valueAt(token, type, value, constant, bound) {
	if (type === "bool" || type === "string") return { type, value, constant };
	const wrapped = wrap(type, value);
	if (constant && wrapped !== value) fail(token, `The constant ${value} is outside the range of ${type}.`);
	const limit = maximum(type);
	const max = bound !== undefined && bound < limit ? bound : limit;
	return { type, value: wrapped, constant, max: constant ? value : max };
}

// Bounds must hold for every input, even if the current argument fits.
function binary(token, left, right) {
	const { type, value: a, max: x } = left;
	const { value: b, max: y } = right;
	const op = token[0];
	const constant = left.constant && right.constant;
	const bool = v => valueAt(token, "bool", v, constant);
	const result = (v, bound) => valueAt(token, type, v, constant, bound);
	if (op === "&&" || op === "||") {
		if (type !== "bool") fail(token, "Use boolean operands here.");
		return bool(op === "&&" ? a && b : a || b);
	}
	if (!integer.test(type)) fail(token, "Use integer operands here.");
	if ((op === "/" || op === "%") && right.constant && b === 0n) {
		fail(token, "Use a nonzero constant divisor.");
	}
	if (op === "<<" || op === ">>") {
		if (y >= width(type) || b < 0n || (type.startsWith("i") && !right.constant)) {
			fail(token, `Use a shift count from 0 to ${width(type) - 1} for all inputs. Try a constant.`);
		}
	}
	switch (op) {
		case "==": return bool(a === b);
		case "!=": return bool(a !== b);
		case "<": return bool(a < b);
		case "<=": return bool(a <= b);
		case ">": return bool(a > b);
		case ">=": return bool(a >= b);
		case "+": return result(a + b, x + y);
		case "-": return result(a - b);
		case "*": return result(a * b, x * y);
		case "/": return result(b === 0n ? 0n : a / b, right.constant ? x / b : x);
		case "%": return result(b === 0n ? a : a % b, right.constant && b <= x ? b - 1n : x);
		case "&": return result(a & b, x < y ? x : y);
		case "|": return result(a | b);
		case "^": return result(a ^ b);
		case "<<": return result(a << b, x << y);
		case ">>": return result(a >> b, right.constant ? x >> b : x);
	}
}

function evaluate(node, expected) {
	const { token, left, right } = node;
	const type = node.type ?? expected;
	if (!type) fail(token, "Give this constant an integer type, such as u8.");
	if (expected && type !== expected) fail(token, `Expected ${expected} here. This expression gives ${type}.`);
	if (node.binding) return node.binding;
	if (node.table !== undefined) {
		if (!node.table.length) fail(token, "An empty string has no bytes to read.");
		const index = evaluate(right, right.type ?? "u64");
		if (!index.type.startsWith("u")) fail(right.token, "Use an unsigned index.");
		if (index.max >= node.table.length) {
			fail(right.token, `The index can reach ${index.max}. It must stay below ${node.table.length} for every input. Try a smaller mask.`);
		}
		return valueAt(token, "u8", BigInt(node.table.charCodeAt(Number(index.value))), false);
	}
	if (!right) {
		if (!integer.test(type)) fail(token, "Use an integer type for this number.");
		return valueAt(token, type, BigInt(token[0].replaceAll("_", "")), true);
	}
	if (!left) {
		const operand = evaluate(right, type);
		if (token[0] === "!" && type === "bool") return valueAt(token, type, !operand.value, operand.constant);
		if (!integer.test(type) || token[0] === "!") fail(token, `Cannot use ${token[0]} with ${type}.`);
		return valueAt(token, type, token[0] === "-" ? -operand.value : wrap(type, ~operand.value), operand.constant);
	}
	const input = precedence.get(token[0]) === 3 ? left.type ?? right.type : type;
	return binary(token, evaluate(left, input), evaluate(right, input));
}

function argument(text, type, name) {
	const raw = text.trim();
	if (type === "bool") {
		if (raw === "true" || raw === "false") return raw === "true";
		fail(null, `Enter true or false for ${name}.`);
	}
	const magnitude = raw.replace(/^-/, "");
	if (!number.test(magnitude)) fail(null, `Enter an integer for ${name}.`);
	const value = BigInt(magnitude.replaceAll("_", "")) * (raw.startsWith("-") ? -1n : 1n);
	if (wrap(type, value) !== value) {
		const max = maximum(type);
		fail(null, `Enter a value from ${type.startsWith("i") ? -max - 1n : 0} to ${max} for ${name} (${type}).`);
	}
	return value;
}

export function run(source, args) {
	if (source.length > 4096 || args.length > 256) fail(null, "Use up to 4096 source characters and 256 argument characters.");
	const tokens = [];
	for (const match of source.matchAll(/\/\/[^\n]*|"[^"\n]*"|\w+|->|<<|>>|==|!=|<=|>=|&&|\|\||\S/g)) {
		if (match[0].startsWith("//")) continue;
		if (tokens.length === 384) fail(match, "Use at most 384 tokens in the playground.");
		tokens.push(match);
	}
	tokens.push(Object.assign([""], { index: source.length }));
	let pos = 0;
	const here = () => tokens[pos];
	const peek = () => here()[0];
	function take(word) {
		if (peek() !== word) return false;
		pos++;
		return true;
	}
	function need(word) {
		if (!take(word)) fail(here(), `Expected “${word}” here.`);
	}
	const values = new Map();
	function name() {
		const id = peek();
		if (!/^[a-zA-Z_]\w*$/.test(id) || integer.test(id) || reserved.has(id)) fail(here(), "Choose a name for this declaration.");
		if (values.has(id)) fail(here(), `The name ${id} is already in use.`);
		pos++;
		return id;
	}
	function scalar() {
		if (!integer.test(peek()) && peek() !== "bool") fail(here(), "Use bool or an 8, 16, 32, or 64-bit integer type.");
		return tokens[pos++][0];
	}
	function atom() {
		const token = here();
		const text = peek();
		if (take("(")) {
			const node = expression();
			need(")");
			return node;
		}
		if (take("-") || take("~") || take("!")) {
			const right = atom();
			return { token, right, type: text === "!" ? "bool" : right.type };
		}
		if (take("load")) {
			need("(");
			need("@");
			const table = values.get(peek());
			if (table?.type !== "string") fail(here(), "Use a constant string for this lookup.");
			pos++;
			need("[");
			const right = expression();
			need("]");
			need(")");
			return { token, right, table: table.value, type: "u8" };
		}
		if (number.test(text)) {
			pos++;
			return { token };
		}
		if (text.startsWith('"')) {
			if (!/^"[ -~]*"$/.test(text) || text.includes("\\")) fail(token, "Use plain ASCII text without escapes.");
			pos++;
			return { token, type: "string", binding: valueAt(token, "string", text.slice(1, -1), true) };
		}
		const binding = ["true", "false"].includes(text) ? valueAt(token, "bool", text === "true", true) : values.get(text);
		if (!binding) fail(token, text ? `Unknown name or unsupported expression “${text}”.` : "Enter an expression.");
		pos++;
		return { token, type: binding.type, binding };
	}
	function expression(min = 1) {
		let left = atom();
		while (precedence.get(peek()) >= min) {
			const level = precedence.get(peek());
			const token = tokens[pos++];
			const right = expression(level + 1);
			left = { left, token, right, type: level <= 3 ? "bool" : left.type ?? right.type };
		}
		return left;
	}
	const trace = [];
	function declaration(module) {
		const id = name();
		let type;
		if (take(":")) type = take("string") ? "string" : scalar();
		need("=");
		const node = expression();
		const binding = evaluate(node, type);
		if (module && !binding.constant) fail(node.token, "Use a constant expression outside the function.");
		values.set(id, binding);
		if (!module && !result) trace.push([id, binding.value]);
	}
	let result;
	while (take("const")) declaration(true);
	take("pub");
	need("fn");
	const fn = name();
	need("(");
	const params = [];
	while (peek() !== ")") {
		const id = name();
		need(":");
		const type = scalar();
		params.push({ id, type });
		values.set(id, null);
		if (!take(",")) break;
	}
	need(")");
	need("->");
	const type = scalar();
	need("{");
	const inputs = args.trim() ? args.split(",") : [];
	if (inputs.length !== params.length) fail(null, `Enter ${params.length} arguments for ${fn} (${params.map(p => p.id).join(", ")}).`);
	for (const [i, { id, type }] of params.entries()) {
		const value = argument(inputs[i], type, id);
		values.set(id, valueAt(null, type, value, false));
		trace.push([id, value]);
	}
	// Check every expression, but show only the path that ran.
	while (peek() !== "return") {
		if (take("const")) {
			declaration(false);
		} else if (take("if")) {
			const condition = evaluate(expression(), "bool");
			need("{");
			need("return");
			const early = evaluate(expression(), type);
			need("}");
			if (!result) {
				trace.push(["if", condition.value]);
				if (condition.value) result = early;
			}
		} else {
			fail(here(), "Use const, if with an early return, or a final return in the playground.");
		}
	}
	need("return");
	const last = evaluate(expression(), type);
	need("}");
	if (peek()) fail(here(), "The playground takes one function.");
	return { fn, type, value: (result ?? last).value, trace };
}
