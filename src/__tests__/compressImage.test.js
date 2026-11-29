/** @jest-environment jsdom */
// src/__tests__/compressImage.test.js

import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";

import {
  MAX_IMAGE_SIZE,
  TARGET_IMAGE_SIZE,
  MAX_IMAGE_DIMENSION,
  MAX_SOURCE_IMAGE_SIZE,
  IMAGE_QUALITY,
  MIN_IMAGE_QUALITY,
  IMAGE_QUALITY_STEP,
  IMAGE_EXTENSIONS,
} from "@/constants/attachments";

import { compressImage } from "@/utils/compressImage";

/* -------------------- HELPERS -------------------- */

let bitmap;
let context;
let canvas;
let createElementSpy;
let originalCreateImageBitmap;

function createImage({
  name = "photo.jpg",
  type = "image/jpeg",
  size = TARGET_IMAGE_SIZE,
} = {}) {
  return new File(
    [new Uint8Array(size)],
    name,
    {
      type,
      lastModified: 123456789,
    }
  );
}

// Lightweight mock blobs for testing compression decisions.
// These avoid allocating large buffers for rejected outputs.
function mockBlob(size, type = "image/webp") {
  return { size, type };
}

// Actual Blob used when the output file is inspected.
function realBlob(size, type = "image/webp") {
  return new Blob(
    [new Uint8Array(size)],
    { type }
  );
}

function setEncodedBlobs(...blobs) {
  canvas.toBlob.mockReset();

  for (const blob of blobs) {
    canvas.toBlob.mockImplementationOnce(
      (callback) => callback(blob)
    );
  }

  const last = blobs.at(-1);

  canvas.toBlob.mockImplementation(
    (callback) => callback(last)
  );
}

function expectCanvasReleased() {
  expect(canvas.width).toBe(0);
  expect(canvas.height).toBe(0);
}

/* -------------------- SETUP -------------------- */

beforeEach(() => {
  bitmap = {
    width: 800,
    height: 600,
    close: jest.fn(),
  };

  context = {
    imageSmoothingEnabled: false,
    imageSmoothingQuality: "low",
    drawImage: jest.fn(),
  };

  canvas = {
    width: 0,
    height: 0,
    getContext: jest.fn().mockReturnValue(context),

    toBlob: jest.fn((callback) => {
      callback(realBlob(100));
    }),
  };

  originalCreateImageBitmap =
    Object.getOwnPropertyDescriptor(
      globalThis,
      "createImageBitmap"
    );

  Object.defineProperty(
    globalThis,
    "createImageBitmap",
    {
      configurable: true,
      writable: true,
      value: jest.fn().mockResolvedValue(bitmap),
    }
  );

  const originalCreateElement =
    document.createElement.bind(document);

  createElementSpy = jest
    .spyOn(document, "createElement")
    .mockImplementation((tag, ...args) => {
      if (tag.toLowerCase() === "canvas") {
        return canvas;
      }

      return originalCreateElement(tag, ...args);
    });
});

afterEach(() => {
  jest.restoreAllMocks();

  if (originalCreateImageBitmap) {
    Object.defineProperty(
      globalThis,
      "createImageBitmap",
      originalCreateImageBitmap
    );
  } else {
    delete globalThis.createImageBitmap;
  }
});

/* -------------------- VALIDATION -------------------- */

describe("compressImage validation", () => {
  test("rejects missing files before decoding", async () => {
    await expect(
      compressImage(null)
    ).rejects.toThrow("No file selected");

    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  test("rejects unsupported file formats", async () => {
    const file = createImage({
      name: "program.exe",
    });

    await expect(
      compressImage(file)
    ).rejects.toThrow("Unsupported file format");

    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  test("rejects non-image attachments", async () => {
    const file = createImage({
      name: "report.pdf",
      type: "application/pdf",
    });

    await expect(
      compressImage(file)
    ).rejects.toThrow(
      "Please select a JPEG, PNG or WebP image"
    );

    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  test("rejects empty images", async () => {
    const file = createImage({ size: 0 });

    await expect(
      compressImage(file)
    ).rejects.toThrow(
      "The selected file is empty or invalid"
    );

    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  test("rejects oversized source images before decoding", async () => {
    const file = {
      name: "photo.jpg",
      type: "image/jpeg",
      size: MAX_SOURCE_IMAGE_SIZE + 1,
    };

    await expect(
      compressImage(file)
    ).rejects.toThrow("Original image must not exceed");

    expect(createImageBitmap).not.toHaveBeenCalled();
  });
});

/* -------------------- SMALL IMAGES -------------------- */

describe("small image handling", () => {
  test("preserves images already within the target size", async () => {
    const file = createImage({
      size: TARGET_IMAGE_SIZE - 1,
    });

    expect(await compressImage(file)).toBe(file);

    expect(createImageBitmap).toHaveBeenCalledWith(file);
    expect(createElementSpy).not.toHaveBeenCalledWith(
      "canvas"
    );
  });

  test("preserves images at the exact target size", async () => {
    const file = createImage({
      size: TARGET_IMAGE_SIZE,
    });

    expect(await compressImage(file)).toBe(file);

    expect(canvas.toBlob).not.toHaveBeenCalled();
  });

  test("closes the decoded bitmap on early return", async () => {
    await compressImage(createImage());

    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  test("normalises MIME types before decoding", async () => {
    const file = createImage({
      type: "application/octet-stream",
    });

    const result = await compressImage(file);

    expect(result.type).toBe("image/jpeg");
    expect(result).not.toBe(file);

    expect(createImageBitmap).toHaveBeenCalledWith(
      result
    );
  });

  test("preserves images at the exact dimension limit", async () => {
    bitmap.width = MAX_IMAGE_DIMENSION;
    bitmap.height = MAX_IMAGE_DIMENSION;

    const file = createImage();

    expect(await compressImage(file)).toBe(file);

    expect(canvas.toBlob).not.toHaveBeenCalled();
  });
});

/* -------------------- IMAGE RESIZING -------------------- */

describe("image resizing", () => {
  test("resizes oversized landscape images proportionally", async () => {
    bitmap.width = MAX_IMAGE_DIMENSION * 2;
    bitmap.height = MAX_IMAGE_DIMENSION;

    await compressImage(createImage());

    expect(context.drawImage).toHaveBeenCalledWith(
      bitmap,
      0,
      0,
      MAX_IMAGE_DIMENSION,
      Math.round(MAX_IMAGE_DIMENSION / 2)
    );

    expectCanvasReleased();
  });

  test("resizes oversized portrait images proportionally", async () => {
    bitmap.width = MAX_IMAGE_DIMENSION;
    bitmap.height = MAX_IMAGE_DIMENSION * 2;

    await compressImage(createImage());

    expect(context.drawImage).toHaveBeenCalledWith(
      bitmap,
      0,
      0,
      Math.round(MAX_IMAGE_DIMENSION / 2),
      MAX_IMAGE_DIMENSION
    );
  });

  test("resizes square images", async () => {
    bitmap.width = MAX_IMAGE_DIMENSION * 2;
    bitmap.height = MAX_IMAGE_DIMENSION * 2;

    await compressImage(createImage());

    expect(context.drawImage).toHaveBeenCalledWith(
      bitmap,
      0,
      0,
      MAX_IMAGE_DIMENSION,
      MAX_IMAGE_DIMENSION
    );
  });

  test("does not upscale small images during compression", async () => {
    bitmap.width = 100;
    bitmap.height = 50;

    await compressImage(
      createImage({
        size: TARGET_IMAGE_SIZE + 1,
      })
    );

    expect(context.drawImage).toHaveBeenCalledWith(
      bitmap,
      0,
      0,
      100,
      50
    );
  });

  test("keeps dimensions at least one pixel wide", async () => {
    bitmap.width = 1;
    bitmap.height = MAX_IMAGE_DIMENSION * 100;

    await compressImage(createImage());

    expect(context.drawImage).toHaveBeenCalledWith(
      bitmap,
      0,
      0,
      1,
      MAX_IMAGE_DIMENSION
    );
  });

  test("enables high-quality image smoothing", async () => {
    await compressImage(
      createImage({
        size: TARGET_IMAGE_SIZE + 1,
      })
    );

    expect(context.imageSmoothingEnabled).toBe(true);
    expect(context.imageSmoothingQuality).toBe("high");
  });

  test("releases the bitmap before encoding", async () => {
    canvas.toBlob.mockImplementation((callback) => {
      expect(bitmap.close).toHaveBeenCalledTimes(1);

      callback(realBlob(100));
    });

    await compressImage(
      createImage({
        size: TARGET_IMAGE_SIZE + 1,
      })
    );

    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });
});

/* -------------------- COMPRESSION QUALITY -------------------- */

describe("compression quality", () => {
  test("starts at the configured initial quality", async () => {
    await compressImage(
      createImage({
        size: TARGET_IMAGE_SIZE + 1,
      })
    );

    expect(canvas.toBlob).toHaveBeenCalledWith(
      expect.any(Function),
      "image/webp",
      IMAGE_QUALITY
    );
  });

  test("reduces quality when the target size is exceeded", async () => {
    setEncodedBlobs(
      mockBlob(TARGET_IMAGE_SIZE + 100),
      realBlob(100)
    );

    await compressImage(
      createImage({
        size: TARGET_IMAGE_SIZE + 200,
      })
    );

    expect(canvas.toBlob).toHaveBeenCalledTimes(2);

    expect(canvas.toBlob).toHaveBeenNthCalledWith(
      2,
      expect.any(Function),
      "image/webp",
      Math.max(
        MIN_IMAGE_QUALITY,
        Number(
          (IMAGE_QUALITY - IMAGE_QUALITY_STEP).toFixed(2)
        )
      )
    );
  });

  test("stops when the target size is reached", async () => {
    setEncodedBlobs(
      mockBlob(TARGET_IMAGE_SIZE + 100),
      realBlob(TARGET_IMAGE_SIZE)
    );

    const result = await compressImage(
      createImage({
        size: TARGET_IMAGE_SIZE + 200,
      })
    );

    expect(canvas.toBlob).toHaveBeenCalledTimes(2);
    expect(result.size).toBe(TARGET_IMAGE_SIZE);
  });

  test("never encodes below the minimum quality", async () => {
    const file = createImage({
      size: TARGET_IMAGE_SIZE + 100,
    });

    setEncodedBlobs(
      mockBlob(TARGET_IMAGE_SIZE + 200)
    );

    expect(await compressImage(file)).toBe(file);

    const qualities = canvas.toBlob.mock.calls.map(
      ([, , quality]) => quality
    );

    expect(qualities.at(-1)).toBe(MIN_IMAGE_QUALITY);

    expect(
      qualities.every(
        (quality) => quality >= MIN_IMAGE_QUALITY
      )
    ).toBe(true);
  });

  test("decreases encoding quality on every retry", async () => {
    setEncodedBlobs(
      mockBlob(TARGET_IMAGE_SIZE + 200)
    );

    await compressImage(
      createImage({
        size: TARGET_IMAGE_SIZE + 100,
      })
    );

    const qualities = canvas.toBlob.mock.calls.map(
      ([, , quality]) => quality
    );

    for (let index = 1; index < qualities.length; index++) {
      expect(qualities[index]).toBeLessThan(
        qualities[index - 1]
      );
    }
  });

  test("retains the smallest encoded candidate", async () => {
    const smallest = realBlob(TARGET_IMAGE_SIZE + 10);

    setEncodedBlobs(
      mockBlob(TARGET_IMAGE_SIZE + 500),
      smallest,
      mockBlob(TARGET_IMAGE_SIZE + 1000)
    );

    const result = await compressImage(
      createImage({
        size: TARGET_IMAGE_SIZE + 2000,
      })
    );

    expect(result.size).toBe(smallest.size);
  });

  test("keeps the original when compression increases its size", async () => {
    const file = createImage({
      size: TARGET_IMAGE_SIZE + 100,
    });

    setEncodedBlobs(
      mockBlob(file.size + 100)
    );

    expect(await compressImage(file)).toBe(file);
  });

  test("keeps the original when compression produces the same size", async () => {
    const file = createImage({
      size: TARGET_IMAGE_SIZE + 100,
    });

    setEncodedBlobs(mockBlob(file.size));

    expect(await compressImage(file)).toBe(file);
  });

  test("uses the resized output even if it is larger", async () => {
    bitmap.width = MAX_IMAGE_DIMENSION * 2;

    const file = createImage({ size: 100 });

    setEncodedBlobs(realBlob(200));

    const result = await compressImage(file);

    expect(result).not.toBe(file);
    expect(result.size).toBe(200);
  });
});

/* -------------------- OUTPUT FILES -------------------- */

describe("compressed output files", () => {
  test("returns a WebP File", async () => {
    const result = await compressImage(
      createImage({
        size: TARGET_IMAGE_SIZE + 1,
      })
    );

    expect(result).toBeInstanceOf(File);
    expect(result.type).toBe("image/webp");

    expect(result.name).toBe(
      `photo.${IMAGE_EXTENSIONS["image/webp"]}`
    );
  });

  test("preserves filenames containing multiple periods", async () => {
    const result = await compressImage(
      createImage({
        name: "holiday.photo.final.jpg",
        size: TARGET_IMAGE_SIZE + 1,
      })
    );

    expect(result.name).toBe(
      `holiday.photo.final.${IMAGE_EXTENSIONS["image/webp"]}`
    );
  });

  test("preserves the last modified timestamp", async () => {
    const file = createImage({
      size: TARGET_IMAGE_SIZE + 1,
    });

    const result = await compressImage(file);

    expect(result.lastModified).toBe(file.lastModified);
  });

  test("supports PNG fallback encoding", async () => {
    bitmap.width = MAX_IMAGE_DIMENSION * 2;

    setEncodedBlobs(realBlob(100, "image/png"));

    const result = await compressImage(createImage());

    expect(result.type).toBe("image/png");

    expect(result.name).toBe(
      `photo.${IMAGE_EXTENSIONS["image/png"]}`
    );

    expect(canvas.toBlob).toHaveBeenCalledTimes(1);
  });

  test("does not retry quality for oversized PNG fallback", async () => {
    bitmap.width = MAX_IMAGE_DIMENSION * 2;

    setEncodedBlobs(
      realBlob(TARGET_IMAGE_SIZE + 100, "image/png")
    );

    await compressImage(createImage());

    expect(canvas.toBlob).toHaveBeenCalledTimes(1);
  });

  test("rejects unsupported compressed output formats", async () => {
    bitmap.width = MAX_IMAGE_DIMENSION * 2;

    setEncodedBlobs(
      realBlob(100, "application/octet-stream")
    );

    await expect(
      compressImage(createImage())
    ).rejects.toThrow(
      "Unsupported compressed image format"
    );

    expectCanvasReleased();
  });

  test("accepts output at the exact maximum image size", async () => {
    bitmap.width = MAX_IMAGE_DIMENSION * 2;

    setEncodedBlobs(realBlob(MAX_IMAGE_SIZE));

    const result = await compressImage(createImage());

    expect(result.size).toBe(MAX_IMAGE_SIZE);
  });

  test("rejects output exceeding the maximum image size", async () => {
    bitmap.width = MAX_IMAGE_DIMENSION * 2;

    setEncodedBlobs(mockBlob(MAX_IMAGE_SIZE + 1));

    await expect(
      compressImage(createImage())
    ).rejects.toThrow(
      "Image is too large after compression"
    );

    expectCanvasReleased();
  });
});

/* -------------------- ERROR HANDLING -------------------- */

describe("compression errors", () => {
  test("propagates image decoding failures", async () => {
    createImageBitmap.mockRejectedValue(
      new Error("Unable to decode image")
    );

    await expect(
      compressImage(createImage())
    ).rejects.toThrow("Unable to decode image");

    expect(createElementSpy).not.toHaveBeenCalledWith(
      "canvas"
    );
  });

  test("rejects missing canvas rendering contexts", async () => {
    canvas.getContext.mockReturnValue(null);

    await expect(
      compressImage(
        createImage({
          size: TARGET_IMAGE_SIZE + 1,
        })
      )
    ).rejects.toThrow("Unable to process image");

    expect(bitmap.close).toHaveBeenCalledTimes(1);
    expectCanvasReleased();
  });

  test("handles canvas drawing errors", async () => {
    context.drawImage.mockImplementation(() => {
      throw new Error("Drawing failed");
    });

    await expect(
      compressImage(
        createImage({
          size: TARGET_IMAGE_SIZE + 1,
        })
      )
    ).rejects.toThrow("Drawing failed");

    expect(bitmap.close).toHaveBeenCalledTimes(1);
    expectCanvasReleased();
  });

  test("rejects null encoded blobs", async () => {
    setEncodedBlobs(null);

    await expect(
      compressImage(
        createImage({
          size: TARGET_IMAGE_SIZE + 1,
        })
      )
    ).rejects.toThrow("Image compression failed");

    expect(bitmap.close).toHaveBeenCalledTimes(1);
    expectCanvasReleased();
  });

  test("rejects empty encoded blobs", async () => {
    setEncodedBlobs(realBlob(0));

    await expect(
      compressImage(
        createImage({
          size: TARGET_IMAGE_SIZE + 1,
        })
      )
    ).rejects.toThrow("Image compression failed");

    expectCanvasReleased();
  });

  test("handles encoder exceptions", async () => {
    canvas.toBlob.mockImplementation(() => {
      throw new Error("Encoding failed");
    });

    await expect(
      compressImage(
        createImage({
          size: TARGET_IMAGE_SIZE + 1,
        })
      )
    ).rejects.toThrow("Encoding failed");

    expectCanvasReleased();
  });

  test("handles failures during subsequent encoding attempts", async () => {
    setEncodedBlobs(
      mockBlob(TARGET_IMAGE_SIZE + 100),
      null
    );

    await expect(
      compressImage(
        createImage({
          size: TARGET_IMAGE_SIZE + 200,
        })
      )
    ).rejects.toThrow("Image compression failed");

    expectCanvasReleased();
  });
});

/* -------------------- RESOURCE CLEANUP -------------------- */

describe("compression resource cleanup", () => {
  test("releases canvas memory after successful compression", async () => {
    await compressImage(
      createImage({
        size: TARGET_IMAGE_SIZE + 1,
      })
    );

    expectCanvasReleased();
  });

  test("releases canvas memory when retaining the original", async () => {
    const file = createImage({
      size: TARGET_IMAGE_SIZE + 100,
    });

    setEncodedBlobs(mockBlob(file.size + 100));

    expect(await compressImage(file)).toBe(file);

    expectCanvasReleased();
  });

  test("does not close the bitmap twice", async () => {
    await compressImage(
      createImage({
        size: TARGET_IMAGE_SIZE + 1,
      })
    );

    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });
});