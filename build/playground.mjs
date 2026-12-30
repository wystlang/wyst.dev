import fs from "node:fs";
import { exampleSource } from "./home.mjs";
import { escapeHtml } from "./template.mjs";

export const samples = [
	{
		file: "hex.wyst", title: "Hex digit", args: "0x2A", source: exampleSource("hex.wyst"),
		hint: "Change 0x0f to 0x07. Then try 0x1f to see why the lookup needs a bound.",
	},
	{
		file: "wrap.wyst", title: "Byte addition", args: "255, 1",
		hint: "Change all three u8 types to u16. What happens at 255 + 1?",
	},
	{
		file: "page.wyst", title: "Page address", args: "0x1234_5678",
		hint: "Change the shift from 12 to 14 to align the address to a 16 KiB page.",
	},
	{
		file: "guard.wyst", title: "Range check", args: "-1, 8",
		hint: "Try 8, 8. Then change the last comparison to include the upper limit.",
	},
].map(sample => ({
	...sample,
	source: sample.source ?? fs.readFileSync(new URL(`../content/playground/${sample.file}`, import.meta.url), "utf8"),
}));

export function playgroundBody() {
	const options = samples.map(({ file, title, source, args, hint }) =>
		`<option value="${file}" data-source="${escapeHtml(source)}" data-args="${args}" data-hint="${escapeHtml(hint)}">${title}</option>`,
	);
	return `		<main id="main" class="wrap playground">
			<h1>Wyst playground</h1>
			<p>Edit a function and its arguments. A small interpreter runs a subset of Wyst in your browser. Your code stays here.</p>
			<noscript>Enable JavaScript to run code, or read the <a href="/docs/tour/">language tour</a>.</noscript>
			<div class="workbench">
				<section class="editor" aria-label="Editor">
					<div class="play-bar">
						<select aria-label="Example" id="sample">${options.join("\n")}</select>
						<button id="reset" type="button">Reset</button>
					</div>
					<textarea id="source" aria-label="Wyst source" maxlength="4096" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" wrap="soft">${escapeHtml(samples[0].source)}</textarea>
					<div class="play-bar">
						<label for="arguments">Arguments</label>
						<input id="arguments" value="${samples[0].args}" maxlength="256" spellcheck="false" autocapitalize="off" autocomplete="off" />
						<button id="run" type="button" aria-keyshortcuts="Control+Enter Meta+Enter">Run</button>
					</div>
				</section>
				<section class="results" aria-labelledby="result-title">
					<h2 id="result-title">Result</h2>
					<div id="output" role="status" aria-atomic="true"></div>
					<button id="locate" type="button" hidden>Go to error</button>
				</section>
			</div>
			<p class="experiment"><strong>Try it</strong> <span id="hint">${samples[0].hint}</span></p>
			<details>
				<summary>What can I run?</summary>
				<p>Write one function with integer or boolean parameters and a return value. Separate arguments with commas. Use decimal, hexadecimal, binary, <code>true</code> or <code>false</code>. Leave the field empty for a function with no parameters.</p>
				<p>Use <a href="/docs/values/">8, 16, 32 or 64-bit integers</a>, <a href="/docs/operators/">operators</a>, <code>const</code>, <code>if</code> with an early return and a final <code>return</code>. You can read a byte from a plain ASCII string with <code>load(@name[index])</code>.</p>
				<p>The interpreter checks simple <a href="/docs/index-proofs/">index bounds</a>. It can miss proofs that <a href="/docs/status/">the private wync compiler</a> accepts. Messages come from the playground. It cannot run loops, hardware access or assembly, or generate machine code.</p>
				<p>Use up to 4096 characters and 384 tokens. Run with Ctrl+Enter or Command+Enter. Switching examples keeps edits until you leave this page.</p>
			</details>
		</main>`;
}
