import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { escapeHtml } from "./template.mjs";

const HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../content/home");

export const EXAMPLES = [
	{
		file: "hello.wyst",
		title: "Hello, world!",
		layout: "hello.layout",
		guide: "/docs/hello-world/#the-layout",
		label: "qemu / virt",
		result: "Hello, World!",
	},
	{
		file: "uart.wyst",
		title: "Registers",
		guide: "/docs/registers/#reading-and-writing",
		link: "Register access",
		label: "queue full",
		result: "1 read, 0 writes",
	},
	{
		file: "hex.wyst",
		title: "Index proofs",
		guide: "/docs/index-proofs/#what-the-checker-knows",
		link: "How proofs work",
		label: "low_digit(0x2A)",
		result: "'A'",
	},
	{
		file: "bits.wyst",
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

function examplePanel(example, index, highlight) {
	const { file, title, layout, guide, link, label, result } = example;
	const id = path.basename(file, ".wyst");
	const name = layout ? `<a href="/docs/hello-world/">${file}</a>` : `<span>${file}</span>`;
	return `<input class="example-choice visually-hidden" type="radio" name="example" id="select-${id}" aria-controls="panel-${id}"${index === 0 ? " checked" : ""} />
					<label for="select-${id}">${escapeHtml(title)}</label>
					<figure class="example-panel" id="panel-${id}" aria-label="${escapeHtml(title)}">
						<div class="artifact-bar">
							<div class="artifact-actions">
								${name}
								<button class="artifact-copy" type="button" aria-label="Copy ${file}" aria-controls="source-${id}" aria-describedby="status-${id}" data-copy-target="source-${id}" hidden>copy</button>
							</div>
							<a href="${guide}">${escapeHtml(layout ?? link)}</a>
							<span id="status-${id}" class="visually-hidden" role="status"></span>
						</div>
						<div class="source-viewport">
							<pre class="wyst-code" aria-label="${file} source" tabindex="0"><code id="source-${id}">${highlight(exampleSource(file), "wyst")}</code></pre>
							<span class="source-scroll-hint" aria-hidden="true">scroll for more code ↓</span>
						</div>
						<div class="artifact-output">
							<span>${escapeHtml(label)}</span>
							<pre><code>${escapeHtml(result)}</code></pre>
						</div>
					</figure>`;
}

export function homeBody(highlight) {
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
						<p>Vale is an operating system written in Wyst, from the kernel and drivers to the network stack and web engine.</p>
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
					${EXAMPLES.map((example, i) => examplePanel(example, i, highlight)).join("\n\t\t\t\t\t")}
				</fieldset>
			</section>
		</main>`;
}
