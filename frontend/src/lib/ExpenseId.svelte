<script lang="ts">
	import { CheckOutline, ClipboardOutline } from 'flowbite-svelte-icons';

	interface Props {
		id: string;
	}
	let { id }: Props = $props();

	/// How the last copy went. An object, so that copying again is a change even when it goes the
	/// same way, and the check mark starts its time anew.
	let copy = $state.raw<{ failed: boolean } | undefined>(undefined);

	async function copyId() {
		try {
			await navigator.clipboard.writeText(id);
			copy = { failed: false };
		} catch {
			copy = { failed: true };
		}
	}

	// The check mark is gone after a moment. A failure stays, since there is something to do about it.
	$effect(() => {
		if (!copy || copy.failed) return;

		const timer = setTimeout(() => (copy = undefined), 2000);
		return () => clearTimeout(timer);
	});

	const copied = $derived(copy?.failed === false);
</script>

<!-- A component rather than markup in the row's detail, because several rows are open at once and
     each has feedback of its own that ends with the row. -->
<div class="flex items-start gap-1 text-gray-600 dark:text-gray-300">
	<span class="font-mono text-xs wrap-anywhere select-all">{id}</span>
	<!-- as tall as the line of text it stands beside, with the padding reaching past it -->
	<button
		type="button"
		aria-label={copied ? 'ID kopiert' : 'ID kopieren'}
		title={copied ? 'ID kopiert' : 'ID kopieren'}
		onclick={copyId}
		class="-my-1.5 shrink-0 rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:text-gray-500 dark:hover:bg-gray-700 dark:hover:text-gray-300"
	>
		{#if copied}
			<CheckOutline class="h-4 w-4" />
		{:else}
			<ClipboardOutline class="h-4 w-4" />
		{/if}
	</button>
</div>
{#if copy?.failed}
	<p role="alert" class="mt-1 text-xs text-red-700 dark:text-red-300">
		Kopieren nicht möglich. Markiere und kopiere die ID manuell.
	</p>
{/if}
