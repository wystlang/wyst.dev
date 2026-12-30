// Match literal Wyst syntax as well as words. A heading outranks a mention
// in prose, and a phrase outranks the same words in different places.
export function search(sections, query) {
	const phrase = query.trim().toLowerCase().replace(/\s+/g, " ");
	if (!phrase) return [];
	const terms = phrase.split(" ");
	const matches = [];
	for (const section of sections) {
		const name = (section.heading || section.title).toLowerCase();
		const body = section.text.toLowerCase();
		const context = section.title.toLowerCase();
		const inSection = (term) => name.includes(term) || body.includes(term);
		// A page title alone must not return every section of that page.
		if (!terms.some(inSection)) continue;
		if (!terms.every((term) => inSection(term) || context.includes(term))) continue;

		const hasPhrase = body.includes(phrase);
		let score = 0;
		if (name === phrase) score = 6;
		else if (name.startsWith(phrase)) score = 5;
		else if (name.includes(phrase)) score = 4;
		else if (terms.every((term) => name.includes(term))) score = 3;
		else if (hasPhrase) score = 2;
		else if (terms.some((term) => name.includes(term))) score = 1;

		const match = hasPhrase ? phrase : terms.find((term) => body.includes(term));
		const position = match ? body.indexOf(match) : -1;
		matches.push({ section, score, position, length: match?.length ?? 0 });
	}
	return matches.sort((a, b) => b.score - a.score || a.position - b.position);
}

function resultLink({ section, position, length }) {
	const link = document.createElement("a");
	link.href = section.url;
	if (section.heading) {
		const page = document.createElement("small");
		page.textContent = section.title;
		link.append(page);
	}
	link.append(section.heading || section.title);

	const snippet = document.createElement("span");
	const text = section.text;
	const start = position > 42 ? text.indexOf(" ", position - 42) + 1 : 0;
	const from = start > position || !start ? Math.max(0, position - 42) : start;
	const end = from + Math.max(145, length + 64);
	if (position >= 0) {
		const mark = document.createElement("mark");
		mark.textContent = text.slice(position, position + length);
		snippet.append(from ? "…" : "", text.slice(from, position), mark);
	}
	snippet.append(text.slice(Math.max(0, position + length), end), text.length > end ? "…" : "");
	link.append(snippet);
	return link;
}

function setupSearch(dialog) {
	const trigger = document.querySelector(".search-open");
	const input = dialog.querySelector("input");
	const start = dialog.querySelector(".search-start");
	const status = dialog.querySelector(".search-status");
	const results = dialog.querySelector(".search-results");
	let sections;

	function update() {
		const query = input.value.trim();
		start.hidden = Boolean(query);
		results.replaceChildren();
		status.textContent = "";
		if (!query) return;
		if (!sections) {
			status.textContent = "Loading documentation…";
			return;
		}
		const matches = search(sections, query);
		status.textContent = matches.length
			? matches.length + (matches.length === 1 ? " result" : " results")
			: "No results. Try a shorter phrase or a Wyst keyword.";
		for (const match of matches) {
			const item = document.createElement("li");
			item.append(resultLink(match));
			results.append(item);
		}
		results.scrollTop = 0;
	}

	async function open() {
		dialog.showModal();
		input.select();
		if (sections || input.disabled) return;
		try {
			sections = (await import(dialog.dataset.index)).default;
		} catch {
			start.hidden = true;
			input.disabled = true;
			status.textContent = "Search could not load. Reload the page or ";
			const link = document.createElement("a");
			link.href = "/docs/";
			link.textContent = "browse the docs";
			status.append(link, ".");
			return;
		}
		update();
	}

	trigger.hidden = false;
	if (/Mac|iPhone|iPad/.test(navigator.platform)) trigger.querySelector("kbd").textContent = "⌘ K";
	trigger.addEventListener("click", open);
	document.addEventListener("keydown", (event) => {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
			event.preventDefault();
			if (dialog.open) input.select();
			else open();
		}
	});
	input.addEventListener("input", update);
	start.addEventListener("click", (event) => {
		if (!event.target.matches("button")) return;
		input.value = event.target.textContent;
		input.focus();
		update();
	});
	dialog.addEventListener("click", (event) => {
		if (event.target === dialog || event.target.closest(".search-bar button, a")) dialog.close();
	});
	dialog.addEventListener("keydown", (event) => {
		if (event.isComposing) return;
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			dialog.close();
		} else if (event.target === input && event.key === "Enter") {
			event.preventDefault();
			results.querySelector("a")?.click();
		} else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			const links = [...results.querySelectorAll("a")];
			const index = links.indexOf(event.target);
			if (!links.length || (index < 0 && event.target !== input)) return;
			event.preventDefault();
			if (event.key === "ArrowDown") (links[index + 1] || input).focus();
			else (index < 0 ? links.at(-1) : links[index - 1] || input).focus();
		}
	});
}

if (typeof document !== "undefined") setupSearch(document.querySelector(".search"));
