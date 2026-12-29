import type { ComposerValue } from "@earendil-works/elanor-react";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";

export type ImageFile = { machine: MachineId; path: string; label: string };
type Part = { type?: unknown; subject?: unknown; label: string };

/** Only actual file mentions. Upload chips stay native until they land (including errors/retry). */
export function imageFile(part: Part): ImageFile | undefined {
	const { subject, label } = part;
	if (
		part.type !== "pi.files.file" ||
		label.endsWith("/") ||
		!subject ||
		typeof subject !== "object" ||
		!("machine" in subject) ||
		!("path" in subject)
	)
		return;
	const { machine, path } = subject;
	if (
		typeof machine !== "string" ||
		!machine ||
		typeof path !== "string" ||
		!/\.(?:png|jpe?g|webp|gif|avif|bmp)$/i.test(path)
	)
		return;
	return { machine: machine as MachineId, path, label };
}
export function draftPictures(value: ComposerValue) {
	return value.flatMap((part) => {
		if (typeof part === "string" || !("kind" in part) || part.kind !== "mention") return [];
		const file = imageFile(part);
		return file ? [{ ...file, id: part.id }] : [];
	});
}
/** Editor offsets count an attachment as one unit, even when its displayed number has two digits. */
export function imageRange(value: ComposerValue, id: string) {
	let start = 0;
	for (const part of value) {
		if (typeof part === "string") start += part.length;
		else {
			if (part.id === id) return imageFile(part) ? { start, end: start + 1 } : undefined;
			start++;
		}
	}
	return undefined;
}
