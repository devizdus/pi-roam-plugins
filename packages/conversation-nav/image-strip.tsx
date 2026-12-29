import { Composer, type ComposerValue } from "@earendil-works/elanor-react";
import { type WorkspaceId, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { inputMentions } from "@earendil-works/pi-roam/v1/harness";
import { ChatEntry } from "@earendil-works/pi-roam/v1/sessions";
import { createPortal, type EntryRecord, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import styles from "./image-strip.module.css";
import { messages } from "./messages.ts";
import { draftPictures, type ImageFile, imageFile, imageRange } from "./prompt-images.ts";

const CHIP = '[data-mention-type="pi.files.file"]';
const NO_READ = [] as const;
const MAX_BYTES = 25 * 1024 * 1024;
type Item = ImageFile & { chip: HTMLElement; id: string };
type Strip = { host: HTMLElement; items: Item[] };

/** Pi virtualises rows and the editor mounts its chip contents separately. Track only mounted chips. */
function useStrips(root: HTMLElement | null, find: () => Strip[]) {
	const [strips, set] = useState<Strip[]>([]);
	useLayoutEffect(() => {
		if (!root) {
			set([]);
			return;
		}
		const scan = () => {
			const next = find();
			set((old) => (!old.length && !next.length ? old : next));
		};
		scan();
		const watcher = new MutationObserver((changes) => {
			if (
				changes.some((change) =>
					[...change.addedNodes, ...change.removedNodes].some(
						(node) => node instanceof Element && (node.matches(CHIP) || node.querySelector(CHIP)),
					),
				)
			)
				scan();
		});
		watcher.observe(root, { childList: true, subtree: true });
		return () => watcher.disconnect();
	}, [root, find]);
	return strips;
}

export function SentImages({
	workspace,
	scroller,
	entries,
}: {
	workspace: WorkspaceId;
	scroller: HTMLElement | null;
	entries: readonly EntryRecord[];
}) {
	const find = useMemo(() => {
		const rows = new Map(entries.map((entry) => [entry.id as number, entry]));
		return () => {
			const result: Strip[] = [];
			for (const host of scroller?.querySelectorAll<HTMLElement>('[data-transcript-user="own"]') ?? []) {
				const anchor = host.closest<HTMLElement>('[data-scroll-anchor^="entry:"]');
				const entry = rows.get(Number(anchor?.dataset.scrollAnchor?.slice(6)));
				if (!entry) continue;
				const mentions = (ChatEntry.is(entry) ? entry.data.mentions : inputMentions(entry)).filter(
					(m) => m.type === "pi.files.file",
				);
				if (!mentions.length) continue;
				const chips = host.querySelectorAll<HTMLElement>(`[data-mention-open="pi.files.file"] ${CHIP}`);
				// Match the full file sequence, not filenames: pasted pictures often all say image.png.
				if (
					chips.length !== mentions.length ||
					mentions.some(
						(m, i) => chips[i]?.querySelector('[data-file-chip="said"]')?.textContent !== `@${m.label}`,
					)
				)
					continue;
				const items = mentions.flatMap((m, i) => {
					const file = imageFile(m);
					const chip = chips[i];
					return file && chip ? [{ ...file, chip, id: String(m.at) }] : [];
				});
				if (items.length) result.push({ host, items });
			}
			return result;
		};
	}, [scroller, entries]);
	const strips = useStrips(scroller, find);
	return strips.map(({ host, items }) =>
		createPortal(
			<ImageStrip workspace={workspace} items={items} />,
			host,
			host.closest<HTMLElement>("[data-scroll-anchor]")?.dataset.scrollAnchor,
		),
	);
}

export function DraftImages({
	workspace,
	field,
	value,
}: {
	workspace: WorkspaceId;
	field: HTMLElement;
	value: ComposerValue;
}) {
	const actions = Composer.useActions();
	const status = Composer.useStatus();
	const find = useMemo(
		() => () => {
			const pictures = draftPictures(value);
			if (!pictures.length) return [];
			const hosts = new Map(
				[...field.querySelectorAll<HTMLElement>("[data-message] [data-chip-id]")].map((el) => [
					el.dataset.chipId,
					el,
				]),
			);
			const items = pictures.flatMap((p) => {
				const chip = hosts.get(p.id)?.querySelector<HTMLElement>(CHIP);
				return chip ? [{ ...p, chip }] : [];
			});
			return items.length ? [{ host: field, items }] : [];
		},
		[field, value],
	);
	const [strip] = useStrips(field, find);
	function remove(id: string) {
		if (status.disabled || status.readOnly || field.querySelector("[data-composing]")) return;
		const at = imageRange(actions.getValue(), id);
		if (at && actions.insert([], { at })) actions.focus({ at: "caret" });
	}
	return strip
		? createPortal(
				<ImageStrip
					workspace={workspace}
					items={strip.items}
					draft
					remove={status.disabled || status.readOnly ? undefined : remove}
				/>,
				field,
			)
		: null;
}

type Props = { workspace: WorkspaceId; draft?: boolean; remove?: ((id: string) => void) | undefined };
function ImageStrip({ items, ...props }: Props & { items: Item[] }) {
	return (
		<div data-cn-images={props.draft ? "draft" : "sent"} className={styles.strip}>
			{items.map((item, i) => (
				<Thumbnail
					{...props}
					key={JSON.stringify([props.workspace, item.id, item.machine, item.path])}
					item={item}
					number={i + 1}
				/>
			))}
		</div>
	);
}

function Thumbnail({ workspace, draft, remove, item, number }: Props & { item: Item; number: number }) {
	const { t } = useMessages(messages);
	const { chip, path, machine, label } = item;
	const [near, setNear] = useState(!!draft);
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const node = ref.current;
		if (!node || near) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry?.isIntersecting) setNear(true);
			},
			{ rootMargin: "240px" },
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, [near]);
	const hold = useHeld(Files, near ? { workspace, machine } : undefined, NO_READ);
	const files = hold.kind === "ready" ? hold.held.plain : undefined;
	const run = useEffectEvent(useAction().overlap);
	const [url, setUrl] = useState<string>();
	const [failed, setFailed] = useState(false);
	useEffect(() => {
		if (!files) return;
		setFailed(false);
		setUrl(undefined);
		const controller = new AbortController();
		const { signal } = controller;
		let local: string | undefined;
		void run(async (c) => {
			const ctx = withAbortSignal(signal, c);
			const info = await files.info({ path }, ctx);
			if (info.kind !== "file" || info.size > MAX_BYTES) return;
			const download = await files.download({ path, lasts: "once" }, ctx);
			const address = new URL(download.url, location.href);
			if (address.origin !== location.origin) return;
			const response = await fetch(address, { signal, redirect: "error" });
			if (!response.ok) return;
			const blob = await response.blob();
			if (blob.size <= MAX_BYTES && /^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(blob.type)) return blob;
		}).then((result) => {
			if (signal.aborted) return;
			if (result.kind === "done" && result.value) {
				local = URL.createObjectURL(result.value);
				setUrl(local);
			} else setFailed(true);
		});
		return () => {
			controller.abort();
			if (local) URL.revokeObjectURL(local);
		};
	}, [files, path]);
	const hidden = failed || hold.kind === "failed" || hold.kind === "unavailable";
	const mark = `[Image #${number}]`;
	useLayoutEffect(() => {
		if (hidden || !files || !url) return;
		chip.dataset.cnImage = mark;
		return () => {
			delete chip.dataset.cnImage;
		};
	}, [chip, mark, hidden, files, url]);
	if (hidden) return null;
	const body = (
		<>
			{url && files && <img src={url} alt={label} decoding="async" onError={() => setFailed(true)} />}
			<span className={styles.tag}>#{number}</span>
		</>
	);
	return (
		<div ref={ref} className={styles.tile} title={`${mark} ${label}`}>
			{draft ? (
				body
			) : (
				<button
					type="button"
					className={styles.open}
					aria-label={`${mark} ${label}`}
					onClick={() => chip.closest<HTMLElement>("[data-mention-open]")?.click()}
				>
					{body}
				</button>
			)}
			{remove && (
				<button
					type="button"
					aria-label={t("removeImage", number)}
					className={styles.remove}
					onMouseDown={(e) => e.preventDefault()}
					onClick={() => remove(item.id)}
				>
					×
				</button>
			)}
		</div>
	);
}
