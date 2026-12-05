export class NodeImageData {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  colorSpace = "srgb";

  constructor(width: number, height: number, data?: Uint8ClampedArray) {
    this.width = width;
    this.height = height;
    this.data = data ?? new Uint8ClampedArray(width * height * 4);
  }
}

const scope = globalThis as unknown as { ImageData?: typeof NodeImageData };
if (!scope.ImageData) scope.ImageData = NodeImageData;
