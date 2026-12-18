// FeedEntity field order is not guaranteed by protobuf. Use small known fields
// here so the message lengths and field keys all fit in a single byte.
import assert from "node:assert/strict";
import test from "node:test";
import { decodeFeed } from "../site/js/gtfsrt.js";

const block = (num, data) => [8 * num + 2, data.length, ...data];
const text = (num, value) => block(num, new TextEncoder().encode(value));
function coordinate(num, value) {
  const bytes = new DataView(new ArrayBuffer(4));
  bytes.setFloat32(0, value, true);
  return [8 * num + 5, ...new Uint8Array(bytes.buffer)];
}
const header = block(1, [...text(1, "2.0"), 24, 1]);
const position = block(2, [...coordinate(1, 35.5), ...coordinate(2, -80.625)]);
function bus(id, idLast, descriptor) {
  const name = text(1, id);
  const record = block(4, [...position, ...(descriptor ? block(8, text(1, descriptor)) : [])]);
  return block(2, idLast ? [...record, ...name] : [...name, ...record]);
}

test("vehicle position can precede the entity ID without losing the popup fallback", () => {
  const data = decodeFeed(new Uint8Array([...header, ...bus("East", false), ...bus("West", true)]));
  assert.deepEqual(data.vehicles.map(v => [v.id, v.lat, v.lon]), [
    ["East", 35.5, -80.625], ["West", 35.5, -80.625],
  ]);
});

test("a vehicle descriptor remains authoritative in either field order", () => {
  for (const last of [false, true]) {
    const data = decodeFeed(new Uint8Array([...header, ...bus("East", last, "Bus 42")]));
    assert.equal(data.vehicles[0].id, "Bus 42");
  }
});
