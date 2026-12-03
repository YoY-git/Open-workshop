// Polyfill minimal de FileReader pour GLTFExporter sous Node (tests seulement).
class NodeFileReader {
  result: ArrayBuffer | string | null = null;
  onloadend: ((this: NodeFileReader) => void) | null = null;
  onload: ((this: NodeFileReader) => void) | null = null;

  readAsArrayBuffer(blob: Blob) {
    void blob.arrayBuffer().then(buffer => this.finish(buffer));
  }

  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then(buffer => this.finish(`data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buffer).toString('base64')}`));
  }

  private finish(result: ArrayBuffer | string) {
    this.result = result;
    this.onload?.call(this);
    this.onloadend?.call(this);
  }
}

if (typeof globalThis.FileReader === 'undefined') {
  (globalThis as unknown as { FileReader: unknown }).FileReader = NodeFileReader;
}
