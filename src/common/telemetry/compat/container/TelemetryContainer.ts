// Common contract for telemetry containers: parsing bytes/text into a raw
// container payload and serializing that payload back. Field names and format
// versions belong to the format layer, not here.
export abstract class TelemetryContainer<TPayload, TSource = string | Uint8Array | ArrayBuffer> {
  abstract readonly id: string;

  abstract parse(input: TSource): TPayload;

  abstract serialize(payload: TPayload): TSource;
}
