import assert from "node:assert/strict";
import { test } from "node:test";
import { sliceValue, valueLength } from "../editing-model.ts";
import { draftPictures, imageFile, imageRange } from "../prompt-images.ts";

const file = (id: string, name = "image.png") => ({
	kind: "mention",
	id,
	label: name,
	type: "pi.files.file",
	subject: { machine: "test", path: `/uploads/${id}-${name}` },
});
test("same-name images stay in text order and non-image references keep their own positions", () => {
	const value = ["before", file("a"), file("doc", "notes.md"), "and", file("b"), file("c", "three.JPEG")];
	assert.deepEqual(
		draftPictures(value).map((p) => p.path),
		["/uploads/a-image.png", "/uploads/b-image.png", "/uploads/c-three.JPEG"],
	);
	assert.equal(imageRange(value, "doc"), undefined);
	assert.equal(imageRange(value, "absent"), undefined);
});
test("removing a middle picture uses current UTF-16 positions and preserves rich segments", () => {
	const value = ["📷中文", file("one"), file("doc", "notes.txt"), "\n", file("two"), "end", file("three")];
	const at = imageRange(value, "two");
	assert.deepEqual(at, { start: 7, end: 8 });
	const result = [...sliceValue(value, 0, at.start), ...sliceValue(value, at.end, valueLength(value))];
	assert.deepEqual(
		result,
		value.filter((p) => typeof p === "string" || p.id !== "two"),
	);
	assert.deepEqual(
		draftPictures(result).map((p) => p.id),
		["one", "three"],
	);
});
test("never treats pasted words, uploads, folders or non-file mentions as landed images", () => {
	const a = file("a");
	const pending = { kind: "upload", id: "x", label: "image.png" };
	assert.deepEqual(draftPictures(["image.png [Image #1]", pending, { ...a, kind: "paste" }]), []);
	for (const part of [
		{ ...a, type: "pi.sessions.session" },
		{ ...a, subject: null },
		{ ...a, label: "image.png/" },
		file("x", "a.svg"),
		file("y", "a.png.js"),
	])
		assert.equal(imageFile(part), undefined);
});
