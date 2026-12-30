// The homepage: the introduction and the hello example, which is the
// files `hello.wyst` and `hello.layout` in content/home/.
// `npm run check:examples` builds the example with wync.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../content/home");

export const EXAMPLE = { file: "hello.wyst", layout: "hello.layout" };

export function exampleSource() {
	return fs.readFileSync(path.join(HOME, EXAMPLE.file), "utf8");
}

export function exampleLayout() {
	return fs.readFileSync(path.join(HOME, EXAMPLE.layout), "utf8");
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
						<p><a href="/docs/overview/">Explore Wyst</a> · <a href="/docs/code-generation/#an-example">See the machine code</a></p>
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
				<h2 id="example-title" class="visually-hidden">A Wyst example</h2>
				<figure class="artifact source-artifact">
					<div class="artifact-bar">
						<div class="artifact-actions">
							<a href="/docs/hello-world/">${EXAMPLE.file}</a>
							<button class="artifact-copy" type="button" aria-label="Copy ${EXAMPLE.file}" aria-controls="example-source" aria-describedby="example-copy-status" data-copy-target="example-source">copy</button>
						</div>
						<a href="/docs/hello-world/#the-layout">${EXAMPLE.layout}</a>
						<span id="example-copy-status" class="visually-hidden" role="status" aria-live="polite" aria-atomic="true"></span>
					</div>
					<div class="source-viewport">
						<pre class="wyst-code" aria-label="Wyst source" aria-describedby="example-scroll-hint" tabindex="0"><code id="example-source">${highlight(exampleSource(), "wyst")}</code></pre>
						<span id="example-scroll-hint" class="source-scroll-hint">scroll for more code ↓</span>
					</div>
					<div class="artifact-output">
						<span>qemu / virt</span>
						<pre aria-label="QEMU output"><code>Hello, World!</code></pre>
					</div>
					<figcaption class="visually-hidden">Hello, world! in Wyst and its output on QEMU.</figcaption>
				</figure>
			</section>
		</main>`;
}
