import { Encoder, Profile, type FileIdMesg, type LapMesg } from "@garmin/fitsdk";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { lapsFromActivityFile } from "./activity-file";

function mesgNum(name: "FILE_ID" | "LAP"): number {
  const num = Profile.MesgNum[name];
  if (num === undefined) throw new Error(`FIT profile has no ${name} message`);
  return num;
}

// A made-up FIT file with two laps, built with Garmin's own encoder.
function fitWithLaps(): Uint8Array {
  const encoder = new Encoder();
  const start = new Date("2026-12-01T05:30:00Z");
  const fileId: FileIdMesg = { manufacturer: "development", product: 0, timeCreated: start, type: "activity" };
  const laps: LapMesg[] = [
    { timestamp: start, startTime: start, totalTimerTime: 1200, totalDistance: 4000, avgHeartRate: 138 },
    { timestamp: start, startTime: start, totalTimerTime: 1180.5, totalDistance: 4000, avgHeartRate: 143, swimStroke: "drill" },
  ];
  encoder.onMesg(mesgNum("FILE_ID"), fileId);
  for (const lap of laps) encoder.onMesg(mesgNum("LAP"), lap);
  return encoder.close();
}

// The smallest zip that holds one deflated file, as Garmin's download sends it.
function zipOf(name: string, data: Uint8Array): Uint8Array {
  const deflated = deflateRawSync(data);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(8, 8);
  header.writeUInt32LE(deflated.length, 18);
  header.writeUInt32LE(data.length, 22);
  header.writeUInt16LE(name.length, 26);
  return Buffer.concat([header, Buffer.from(name), deflated]);
}

describe("lapsFromActivityFile", () => {
  it("reads every lap from the zipped FIT file", () => {
    const laps = lapsFromActivityFile(zipOf("123_ACTIVITY.fit", fitWithLaps()));
    expect(laps).toHaveLength(2);
    expect(laps[0]).toMatchObject({ totalTimerTime: 1200, totalDistance: 4000, avgHeartRate: 138 });
    expect(laps[1]).toMatchObject({ totalTimerTime: 1180.5, swimStroke: "drill" });
  });

  it("reads a FIT file that was not zipped", () => {
    expect(lapsFromActivityFile(fitWithLaps())).toHaveLength(2);
  });

  it("refuses a file that is neither zip nor FIT", () => {
    expect(() => lapsFromActivityFile(new TextEncoder().encode("<html>not found</html>"))).toThrow(/not a FIT file/);
  });
});
