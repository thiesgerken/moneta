<script lang="ts">
	import { tick } from 'svelte';
	import { Dropdown } from 'flowbite-svelte';
	import { ChevronDownOutline } from 'flowbite-svelte-icons';
	import { matchingOptions } from './filters';

	interface Option {
		value: string;
		name: string;
		color?: string | null;
	}

	interface Props {
		options: Option[];
		value: string;
		/// for a `<Label for>`
		id?: string;
		error?: boolean;
		placeholder?: string;
		/// what to say when there is nothing to choose from, which is not the same as choosing
		/// nothing -- an account list filtered down to nothing is a different problem
		empty?: string;
	}

	const uid = $props.id();
	let {
		options,
		value = $bindable(),
		id = `${uid}-input`,
		error = false,
		placeholder = 'Auswählen',
		empty = 'Nichts da'
	}: Props = $props();

	const listId = `${uid}-list`;

	let isOpen = $state(false);
	let query = $state('');
	let active = $state(-1);

	const selected = $derived(options.find((option) => option.value === value));
	const matches = $derived(matchingOptions(options, query));

	async function mark(index: number) {
		active = index;
		await tick();
		document.getElementById(`${uid}-${active}`)?.scrollIntoView({ block: 'nearest' });
	}

	/// A search marks its first match. Without one the current choice is marked, so that Enter
	/// changes nothing.
	function markStart() {
		void mark(query.trim() ? 0 : options.findIndex((option) => option.value === value));
	}

	function beforeToggle(event: ToggleEvent) {
		if (event.newState === 'open') markStart();
		else query = '';
	}

	function pick(option: Option) {
		value = option.value;
		isOpen = false;
	}

	function input(event: Event & { currentTarget: HTMLInputElement }) {
		// Closed, the field holds the chosen name, and typing into it starts a search rather than
		// editing that name: only what was just typed counts.
		query = isOpen ? event.currentTarget.value : ((event as Event as InputEvent).data ?? '');
		isOpen = true;
		markStart();
	}

	function keydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			if (!isOpen) {
				isOpen = true;
				return;
			}
			const step = event.key === 'ArrowDown' ? 1 : -1;
			void mark(Math.min(Math.max(active + step, 0), matches.length - 1));
		} else if (event.key === 'Enter') {
			// the picker sits in a form, and picking from a list must not submit it
			event.preventDefault();
			if (!isOpen) isOpen = true;
			else if (matches[active]) pick(matches[active]);
		} else if (event.key === 'Escape' && isOpen) {
			// one Escape for the list, the next one for the dialog around it
			event.preventDefault();
			event.stopPropagation();
			isOpen = false;
		}
	}
</script>

<!--
	A select that can show what colour a thing is, and that can be searched.

	A native `<select>` cannot: the option list is drawn by the operating system and takes no
	styling at all, so the one thing that identifies an account or a category in every other
	place in this app -- its colour -- was the one thing missing from the list where you pick
	it. Dozens of accounts as identical black text is a list you read rather than recognise.

	The field is the search as well as the value, since searching is how you choose. While the
	list is open the current choice stands in as the placeholder, so there is nothing to delete
	before typing. The field and each row carry the dot the lists draw in front of the name.
-->
<div class="relative rounded-lg {error ? 'ring-2 ring-red-500' : ''}">
	{#if selected?.color}
		<span
			class="pointer-events-none absolute top-1/2 left-2.5 h-2 w-2 -translate-y-1/2 rounded-full"
			style:background-color={selected.color}
		></span>
	{/if}
	<ChevronDownOutline
		class="pointer-events-none absolute top-1/2 right-2.5 h-3 w-3 -translate-y-1/2 opacity-60"
	/>
	<!-- The element right before the Dropdown, which hangs itself off its previous sibling and
	     toggles on every press there. In an open field a press moves the caret, so it is stopped
	     on its way down, before the Dropdown's own listener on this element. -->
	<input
		{id}
		type="text"
		role="combobox"
		autocomplete="off"
		aria-expanded={isOpen}
		aria-controls={listId}
		aria-autocomplete="list"
		aria-activedescendant={isOpen && matches[active] ? `${uid}-${active}` : undefined}
		value={isOpen ? query : (selected?.name ?? '')}
		placeholder={selected?.name ?? placeholder}
		oninput={input}
		onkeydown={keydown}
		onmousedowncapture={(event) => isOpen && event.stopPropagation()}
		class="focus:border-primary-500 focus:ring-primary-500 block w-full cursor-pointer truncate rounded-lg border border-gray-300 bg-gray-50 py-2.5 pr-7 text-sm dark:border-gray-600 dark:bg-gray-700 {selected?.color
			? 'pl-6.5'
			: 'pl-2.5'}"
	/>
	<!-- tabindex because a browser puts whatever scrolls into the tab order by itself, and Tab from
	     the field would stop on the list before it reached the next field. A press anywhere in the
	     list leaves the focus in the field, where the keys are handled: with the focus on the list,
	     Escape would close the dialog around it. -->
	<Dropdown
		bind:isOpen
		id={listId}
		role="listbox"
		tabindex={-1}
		placement="bottom-start"
		triggerDelay={0}
		class="max-h-72 w-72 divide-y-0 overflow-y-auto p-1 text-sm text-gray-700 dark:text-gray-200"
		onmousedown={(event: MouseEvent) => event.preventDefault()}
		onbeforetoggle={beforeToggle}
	>
		{#each matches as option, i (option.value)}
			<!-- Out of the tab order: the arrow keys move through the list from the field, and Tab goes
			     on to the next one. `mousemove` because `mouseenter` also fires when the rows move
			     under a pointer at rest, which would take the mark away from the keyboard. -->
			<button
				type="button"
				id="{uid}-{i}"
				role="option"
				aria-selected={option.value === value}
				tabindex="-1"
				onmousemove={() => (active = i)}
				onclick={() => pick(option)}
				class="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left {i ===
				active
					? 'bg-gray-100 dark:bg-gray-600'
					: ''} {option.value === value ? 'font-medium' : ''}"
			>
				<!-- a dot rather than a tinted row: forty rows of full-strength colour is a paint chart -->
				<span
					class="h-2 w-2 shrink-0 rounded-full"
					style="background-color: {option.color ?? 'transparent'}"
				></span>
				<span class="truncate">{option.name}</span>
			</button>
		{:else}
			<span class="block px-2 py-1.5 text-gray-500 dark:text-gray-400">
				{options.length ? 'Kein Treffer.' : empty}
			</span>
		{/each}
	</Dropdown>
</div>
