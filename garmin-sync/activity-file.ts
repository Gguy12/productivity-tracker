import { Decoder, Stream, type LapMesg } from "@garmin/fitsdk";
import { inflateRawSync } from "node:zlib";

const ZIP_LOCAL_FILE = 0x04034b50;
const STORED = 0;

// Garmin's activity download is a zip holding one FIT file. Reading the first entry by hand avoids a zip dependency.
function firstZipEntry(bytes: Buffer): Buffer {
  const method = bytes.readUInt16LE(8);
  const compressedSize = bytes.readUInt32LE(18);
  const start = 30 + bytes.readUInt16LE(26) + bytes.readUInt16LE(28);
  // Size 0 means it is only given after the data, so take the rest and let inflate stop at the end of the stream.
  const data = compressedSize === 0 ? bytes.subarray(start) : bytes.subarray(start, start + compressedSize);
  return method === STORED ? data : inflateRawSync(data);
}

/** The laps in an activity's original file, as Garmin's FIT SDK reads them. Accepts the zip Garmin sends or a bare FIT file. */
export function lapsFromActivityFile(file: Uint8Array): LapMesg[] {
  const bytes = Buffer.from(file);
  const fit = bytes.length >= 30 && bytes.readUInt32LE(0) === ZIP_LOCAL_FILE ? firstZipEntry(bytes) : bytes;
  const stream = Stream.fromBuffer(fit);
  if (!Decoder.isFIT(stream)) throw new Error("The activity download is not a FIT file");
  const { messages, errors } = new Decoder(stream).read();
  if (errors.length > 0) throw new Error(`Could not read the FIT file: ${errors.map((e) => e.message).join("; ")}`);
  return messages.lapMesgs ?? [];
}
