import { PlaygroundError, run } from "./interpreter.mjs";

const sample = document.querySelector("#sample");
const source = document.querySelector("#source");
const args = document.querySelector("#arguments");
const output = document.querySelector("#output");
const locate = document.querySelector("#locate");
const drafts = new Map();
let selected = sample.value;
let timer;

function line(tag, text) {
	const element = document.createElement(tag);
	element.textContent = text;
	output.append(element);
}

function update() {
	clearTimeout(timer);
	output.replaceChildren();
	locate.hidden = true;
	source.removeAttribute("aria-invalid");
	args.removeAttribute("aria-invalid");
	try {
		const { fn, type, value, trace } = run(source.value, args.value);
		line("p", fn + " → " + type);
		line("strong", String(value));
		if (type !== "bool") {
			const width = Number(type.slice(1));
			const bits = BigInt.asUintN(width, value);
			const hex = bits.toString(16).toUpperCase().padStart(width / 4, "0");
			const ascii = type === "u8" && bits >= 32n && bits <= 126n ? "   '" + String.fromCharCode(Number(bits)) + "'" : "";
			line("code", "0x" + hex + ascii);
			line("code", bits.toString(2).padStart(width, "0").match(/.{8}/g).join(" "));
		}
		if (trace.length) {
			line("h3", "Steps");
			for (const [name, value] of trace) line("code", name + " = " + value);
		}
	} catch (error) {
		if (!(error instanceof PlaygroundError)) throw error;
		const { offset, length } = error;
		const field = offset == null ? args : source;
		field.setAttribute("aria-invalid", "true");
		const rows = source.value.slice(0, offset).split("\n");
		line("b", field === args ? "Arguments" : `Line ${rows.length}, column ${rows.at(-1).length + 1}`);
		line("p", error.message);
		locate.hidden = false;
		locate.onclick = () => {
			field.focus();
			if (field === args) field.select();
			else field.setSelectionRange(offset, offset + length);
		};
	}
}

function load() {
	const defaults = sample.selectedOptions[0].dataset;
	const draft = drafts.get(sample.value) ?? defaults;
	selected = sample.value;
	source.value = draft.source;
	args.value = draft.args;
	document.querySelector("#hint").textContent = defaults.hint;
	update();
}

sample.addEventListener("change", () => {
	drafts.set(selected, { source: source.value, args: args.value });
	load();
});
document.querySelector("#reset").addEventListener("click", () => {
	drafts.delete(selected);
	load();
});
document.querySelector("#run").addEventListener("click", update);
for (const field of [source, args]) {
	field.addEventListener("input", () => {
		locate.hidden = true;
		clearTimeout(timer);
		timer = setTimeout(update, 250);
	});
	field.addEventListener("keydown", event => {
		if (event.key === "Enter" && (event.metaKey || event.ctrlKey || field === args)) {
			event.preventDefault();
			update();
		}
	});
}
load();
