import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { escapeHtml } from "./template.mjs";

const HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../content/home");

export const EXAMPLES = [
	{
		file: "hello.wyst",
		symbol: "hello.init",
		note: "Each <code>str</code> writes one register. The <code>ldr</code> and <code>tbnz</code> instructions repeat until the UART is idle.",
		change: ["uart.IBRD.write(DIVINT = 13)", "uart.IBRD.write(DIVINT = 65536)"],
		fix: "DIVINT is a 16-bit field. Its largest value is 65535. Use 13 with the fractional divisor 1 for about 115200 baud.",
		title: "Hello, world!",
		layout: "hello.layout",
		guide: "/docs/hello-world/#the-layout",
		label: "qemu / virt",
		result: "Hello, World!",
	},
	{
		file: "uart.wyst",
		symbol: "uart.try_write",
		note: "<code>ldr</code> reads the flags once. If bit 5 is clear, <code>tbz</code> branches to the store. Otherwise the function returns false.",
		change: ["uart.DR.write(DATA = byte)", "uart.FR.write(TXFF = true)"],
		fix: "The UART sets TXFF. Read that flag in FR and write the byte to the data register DR.",
		title: "Registers",
		guide: "/docs/registers/#reading-and-writing",
		link: "Register access",
		label: "queue full",
		result: "1 read, 0 writes",
	},
	{
		file: "hex.wyst",
		symbol: "hex.low_digit",
		note: "<code>and</code> keeps the low four bits. The compiler proves the index is in bounds, so <code>ldrb</code> can load the byte without a run-time check.",
		change: ["const index = byte & 0x0f", "const index = (byte & 0x0f) + 1"],
		fix: "Adding one can give index 16. The last digit is at index 15. Use the masked value directly.",
		title: "Index proofs",
		playground: true,
		guide: "/docs/index-proofs/#what-the-checker-knows",
		link: "How proofs work",
		label: "low_digit(0x2A)",
		result: "'A'",
	},
	{
		file: "bits.wyst",
		symbol: "bits.swap",
		note: "<code>rev</code> reverses the four bytes. Then <code>ubfx</code> takes the low 32 bits for the return value.",
		change: ["rev out.w, word.w", "rev out.w, word.x"],
		fix: "Both operands of rev must have the same width. Use .w for both to reverse a 32-bit word.",
		title: "Assembly",
		guide: "/docs/assembly/#outputs",
		link: "Assembly outputs",
		label: "swap(0x1234_5678)",
		result: "0x7856_3412",
	},
];

export function exampleSource(file) {
	return fs.readFileSync(path.join(HOME, file), "utf8");
}

function view(id, { kind, title, name, copy, guide }, body) {
	const key = `${kind}-${id}`;
	return `<input class="view-choice visually-hidden" type="radio" name="view-${id}" id="show-${key}" aria-controls="view-${key}"${kind === "source" ? " checked" : ""} />
		<label for="show-${key}">${title}</label>
		<div class="example-view" id="view-${key}">
			<div class="artifact-bar">
				<div class="artifact-actions">
					${name}
					<button class="artifact-copy" type="button" aria-label="Copy ${copy}" aria-controls="${key}" aria-describedby="status-${key}" data-copy-target="${key}" hidden>copy</button>
				</div>
				${guide}
				<span id="status-${key}" class="visually-hidden" role="status"></span>
			</div>
			${body}
		</div>`;
}

function examplePanel(example, index, output, highlight) {
	const { file, title, layout, guide, link, label, result, symbol, change, fix, note } = example;
	const id = path.basename(file, ".wyst");
	const name = layout ? `<a href="/docs/hello-world/">${file}</a>` : `<span>${file}</span>`;
	const source = view(id, {
		kind: "source", title: "Source", name, copy: file,
		guide: `<a href="${guide}">${escapeHtml(layout ?? link)}</a>`,
	},
		`<div class="source-viewport">
			<pre class="wyst-code" aria-label="${file} source" tabindex="0"><code id="source-${id}">${highlight(exampleSource(file), "wyst")}</code></pre>
			<span class="source-scroll-hint" aria-hidden="true">scroll for more code ↓</span>
		</div>
		<div class="artifact-output">
			<span>${escapeHtml(label)}</span>
			${example.playground ? '<a href="/playground/">Edit and run</a>' : ""}
			<pre><code>${escapeHtml(result)}</code></pre>
		</div>`);

	const instructions = output.assembly.map((line) => escapeHtml(line).replace(
		/^(\w+:)( +)(\w+)/, '<span class="address">$1</span>$2<span class="opcode">$3</span>',
	)).join("\n");
	const machine = view(id, {
		kind: "arm64", title: "ARM64", name: symbol, copy: "ARM64 assembly",
		guide: '<a href="/docs/code-generation/">Code generation</a>',
	},
		`<div class="compiler-output">
			<h3>Generated assembly for <code>${symbol}</code></h3>
			<pre><code id="arm64-${id}">${instructions}</code></pre>
			<p>${note}</p>
		</div>`);

	const [good, bad] = change;
	const diagnostic = view(id, {
		kind: "error", title: "Diagnostics", name: file, copy: "compiler error",
		guide: '<a href="/docs/compiler/#errors">Compiler errors</a>',
	},
		`<div class="compiler-output">
			<h3>Changed line</h3>
			<pre class="wyst-code"><code>${highlight(bad, "wyst")}</code></pre>
			<h3>Error from wync</h3>
			<pre class="diagnostic"><code id="error-${id}">${escapeHtml(output.diagnostic)}</code></pre>
			<h3>Correct line</h3>
			<pre class="wyst-code"><code>${highlight(good, "wyst")}</code></pre>
			<p>${escapeHtml(fix)}</p>
		</div>`);

	return `<input class="example-choice visually-hidden" type="radio" name="example" id="select-${id}" aria-controls="panel-${id}"${index === 0 ? " checked" : ""} />
					<label for="select-${id}">${escapeHtml(title)}</label>
					<figure class="example-panel" id="panel-${id}" aria-label="${escapeHtml(title)}">
						<fieldset class="example-views">
							<legend class="visually-hidden">View for ${file}</legend>
							${source}
							${machine}
							${diagnostic}
						</fieldset>
					</figure>`;
}

const VALE_SCREENS = [
	{
		id: "columns", title: "Columns",
		alt: "A list of links on the left and the selected page in the next column.",
		caption: "Middle-click a link to open it in a new column. The original page stays in place.",
	},
	{
		id: "launcher", title: "Launcher",
		alt: "The launcher in the dark theme, with an address field and three test sites.",
		caption: "Select + to open the launcher. Enter an address or choose a site from the list.",
	},
	{
		id: "recovery", title: "Recovery",
		alt: "The second column shows a Reload button. The first page is still visible.",
		caption: "When a page stops, select Reload to start a new viewer for that column. The other columns stay open.",
	},
];

function valeScreen({ id, title, alt, caption }, index) {
	const image = `/assets/vale-${id}.png`;
	return `<input class="example-choice visually-hidden" type="radio" name="vale" id="show-${id}" aria-controls="vale-${id}"${index === 0 ? " checked" : ""} />
					<label for="show-${id}">${title}</label>
					<figure class="example-panel" id="vale-${id}">
						<img src="${image}" width="1280" height="800" loading="lazy" alt="${escapeHtml(alt)}" />
						<figcaption>${escapeHtml(caption)} <a href="${image}">View full size</a></figcaption>
					</figure>`;
}

export function homeBody(highlight) {
	const output = JSON.parse(exampleSource("output.json"));
	return `		<main id="main" class="home-split">
			<section class="notebook-hero" aria-labelledby="page-title">
				<h1 id="page-title">
					<img class="hero-wordmark" src="/assets/wordmark-accent.svg" width="87" height="48" alt="Wyst" />
				</h1>
				<div class="project-introduction">
					<p class="project-lede">Wyst is a systems language for ARM64 kernels, boot code, and device drivers.</p>
					<div class="notebook-intro">
						<p>Declare a device register as read-only. The compiler rejects writes to it. Each read becomes one load instruction.</p>
						<p>Wyst checks your assembly and proves that each array index is in bounds before the program runs.</p>
						<p><a href="/docs/tour/">Ten-minute tour</a> · <a href="/docs/code-generation/#an-example">Machine code</a></p>
						<p><a href="#vale">Explore Vale</a>, a personal operating system written in Wyst.</p>
						<p>Wyst is experimental. <a href="/docs/status/#availability">The wync compiler is private.</a></p>
					</div>
				</div>
				<p class="project-meta">
					<span>Direct AArch64 code generation</span>
					<span>no LLVM</span>
					<span>ELF or raw image</span>
				</p>
			</section>
			<section class="notebook-section" aria-labelledby="example-title">
				<h2 id="example-title" class="visually-hidden">Wyst examples</h2>
				<fieldset class="artifact source-artifact">
					<legend class="visually-hidden">Choose a code example</legend>
					${EXAMPLES.map((example, i) => examplePanel(example, i, output[example.file], highlight)).join("\n\t\t\t\t\t")}
				</fieldset>
			</section>
			<section class="vale-showcase" id="vale" aria-labelledby="vale-title">
				<div>
					<h2 id="vale-title">Vale</h2>
					<p class="project-lede">The browser is the shell.</p>
					<div class="notebook-intro">
						<p>Each page opens in a column. Resize columns to read pages side by side, or scroll across the strip to see more.</p>
						<p>The kernel, drivers, network stack, and web engine are written in Wyst. Each page runs in its own domain with its own address space.</p>
						<p>Vale runs on a Mac Studio with the M1 Ultra and on QEMU. The screenshots come from the QEMU tests.</p>
						<p><a href="/docs/vale/">How Vale uses Wyst</a></p>
					</div>
				</div>
				<fieldset class="artifact vale-gallery">
					<legend class="visually-hidden">Vale screenshots from QEMU tests</legend>
					${VALE_SCREENS.map(valeScreen).join("\n\t\t\t\t\t")}
				</fieldset>
			</section>
		</main>`;
}
