/** @jest-environment jsdom */
// src/__tests__/fileUtils.test.js

import {
  describe,
  test,
  expect,
} from "@jest/globals";

import {
  FILE_TYPES,
  MAX_FILE_SIZE,
  MAX_SOURCE_IMAGE_SIZE,
  ALLOWED_IMAGE_TYPES,
} from "@/constants/attachments";

import {
  getFileInfo,
  isImageFile,
  formatFileSize,
  validateFile,
  validateSourceImage,
  normalizeFile,
} from "@/utils/fileUtils";

/* -------------------- HELPERS -------------------- */

function mockFile(name, size = 1024, type = "") {
  return {
    name,
    size,
    type,
    lastModified: 123456789,
  };
}

function createFile(
  name,
  type = "",
  content = "test content"
) {
  return new File([content], name, {
    type,
    lastModified: 123456789,
  });
}

/* -------------------- FILE INFORMATION -------------------- */

describe("getFileInfo", () => {
  test.each([
    ["photo.jpg", "Image"],
    ["photo.jpeg", "Image"],
    ["photo.png", "Image"],
    ["photo.webp", "Image"],
    ["document.pdf", "PDF document"],
    ["document.doc", "Word document"],
    ["document.docx", "Word document"],
    ["sheet.xls", "Spreadsheet"],
    ["sheet.xlsx", "Spreadsheet"],
    ["sheet.csv", "Spreadsheet"],
    ["slides.ppt", "Presentation"],
    ["slides.pptx", "Presentation"],
    ["music.mp3", "Audio file"],
    ["music.wav", "Audio file"],
    ["music.m4a", "Audio file"],
    ["music.ogg", "Audio file"],
    ["archive.zip", "ZIP archive"],
    ["data.json", "JSON file"],
    ["notes.txt", "Text document"],
  ])("identifies %s as %s", (name, label) => {
    const info = getFileInfo(name);

    expect(info.label).toBe(label);
    expect(info.icon).toBeDefined();
    expect(typeof info.color).toBe("string");
  });

  test("handles uppercase extensions", () => {
    expect(getFileInfo("PHOTO.JPG").label).toBe("Image");
    expect(getFileInfo("REPORT.PDF").label).toBe(
      "PDF document"
    );
  });

  test("uses the final filename extension", () => {
    expect(
      getFileInfo("report.final.version.pdf").label
    ).toBe("PDF document");
  });

  test.each([
    "unknown.xyz",
    "program.exe",
    "filename",
    "filename.",
    "",
    null,
    undefined,
    123,
  ])("returns default information for %p", (name) => {
    expect(getFileInfo(name)).toMatchObject({
      label: "File",
      color: "text-gray-400",
    });
  });

  test("reuses file information objects", () => {
    expect(getFileInfo("first.pdf")).toBe(
      getFileInfo("second.pdf")
    );
  });

  test("reuses information across related extensions", () => {
    expect(getFileInfo("photo.jpg")).toBe(
      getFileInfo("photo.jpeg")
    );
  });

  test("reuses default information", () => {
    expect(getFileInfo("unknown.xyz")).toBe(
      getFileInfo("unknown.abc")
    );
  });

  test("protects shared information objects", () => {
    expect(
      Object.isFrozen(getFileInfo("photo.jpg"))
    ).toBe(true);
  });
});

/* -------------------- IMAGE DETECTION -------------------- */

describe("isImageFile", () => {
  test.each([
    "photo.jpg",
    "photo.jpeg",
    "photo.png",
    "photo.webp",
    "PHOTO.JPG",
  ])("recognises %s as an image", (name) => {
    expect(isImageFile(mockFile(name))).toBe(true);
  });

  test.each([
    "document.pdf",
    "notes.txt",
    "music.mp3",
    "program.exe",
    "filename",
    "photo.svg",
  ])("does not recognise %s as an image", (name) => {
    expect(isImageFile(mockFile(name))).toBe(false);
  });

  test("detects images from extensions rather than MIME types", () => {
    expect(
      isImageFile(
        mockFile("photo.jpg", 1024, "application/octet-stream")
      )
    ).toBe(true);
  });

  test("does not trust an image MIME type alone", () => {
    expect(
      isImageFile(
        mockFile("program.exe", 1024, "image/jpeg")
      )
    ).toBe(false);
  });

  test.each([null, undefined, {}])(
    "handles missing file information %p",
    (file) => {
      expect(isImageFile(file)).toBe(false);
    }
  );
});

/* -------------------- FILE SIZE FORMATTING -------------------- */

describe("formatFileSize", () => {
  test.each([
    [0, "0 B"],
    [1, "1 B"],
    [512, "512 B"],
    [1023, "1023 B"],
    [1024, "1.0 KB"],
    [1536, "1.5 KB"],
    [2048, "2.0 KB"],
    [1024 ** 2, "1.0 MB"],
    [1.5 * 1024 ** 2, "1.5 MB"],
    [20 * 1024 ** 2, "20.0 MB"],
    ["1024", "1.0 KB"],
  ])("formats %p as %s", (bytes, expected) => {
    expect(formatFileSize(bytes)).toBe(expected);
  });

  test.each([
    null,
    undefined,
    -1,
    NaN,
    Infinity,
    -Infinity,
    "invalid",
  ])("rejects invalid size %p", (bytes) => {
    expect(formatFileSize(bytes)).toBe("");
  });
});

/* -------------------- FILE VALIDATION -------------------- */

describe("validateFile", () => {
  test.each(Object.entries(FILE_TYPES))(
    "accepts configured extension %s",
    (extension, mimeType) => {
      expect(
        validateFile(mockFile(`attachment.${extension}`))
      ).toEqual({
        extension: extension === "jpeg" ? "jpg" : extension,
        mimeType,
        isImage: ALLOWED_IMAGE_TYPES.includes(mimeType),
      });
    }
  );

  test("normalises JPEG extensions to jpg", () => {
    expect(
      validateFile(mockFile("photo.jpeg")).extension
    ).toBe("jpg");
  });

  test("handles uppercase extensions", () => {
    expect(
      validateFile(mockFile("PHOTO.PNG")).extension
    ).toBe("png");
  });

  test("returns the configured MIME type", () => {
    expect(
      validateFile(
        mockFile("report.pdf", 1024, "text/plain")
      ).mimeType
    ).toBe(FILE_TYPES.pdf);
  });

  test.each([null, undefined])(
    "rejects missing file %p",
    (file) => {
      expect(() => validateFile(file)).toThrow(
        "No file selected"
      );
    }
  );

  test.each([
    "program.exe",
    "script.js",
    "filename",
    "filename.",
    "file.unknown",
    "file.constructor",
    "file.__proto__",
    "file.toString",
  ])("rejects unsupported filename %s", (name) => {
    expect(() =>
      validateFile(mockFile(name))
    ).toThrow("Unsupported file format");
  });

  test.each([0, -1, NaN, Infinity, undefined])(
    "rejects invalid file size %p",
    (size) => {
      const file = {
        name: "report.pdf",
        size,
      };

      expect(() => validateFile(file)).toThrow(
        "The selected file is empty or invalid"
      );
    }
  );

  test("rejects non-numeric file sizes", () => {
    expect(() =>
      validateFile(mockFile("report.pdf", "1024"))
    ).toThrow("The selected file is empty or invalid");
  });

  test("accepts a file at the exact maximum size", () => {
    expect(() =>
      validateFile(
        mockFile("report.pdf", MAX_FILE_SIZE)
      )
    ).not.toThrow();
  });

  test("rejects a file one byte above the maximum", () => {
    expect(() =>
      validateFile(
        mockFile("report.pdf", MAX_FILE_SIZE + 1)
      )
    ).toThrow(
      `File exceeds the ${formatFileSize(MAX_FILE_SIZE)} limit`
    );
  });
});

/* -------------------- SOURCE IMAGE VALIDATION -------------------- */

describe("validateSourceImage", () => {
  test.each(["jpg", "jpeg", "png", "webp"])(
    "accepts source image extension %s",
    (extension) => {
      expect(
        validateSourceImage(
          mockFile(`photo.${extension}`)
        )
      ).toMatchObject({
        isImage: true,
        mimeType: FILE_TYPES[extension],
      });
    }
  );

  test("rejects supported non-image files", () => {
    expect(() =>
      validateSourceImage(mockFile("report.pdf"))
    ).toThrow("Please select a JPEG, PNG or WebP image");
  });

  test("rejects unsupported formats", () => {
    expect(() =>
      validateSourceImage(mockFile("photo.exe"))
    ).toThrow("Unsupported file format");
  });

  test("rejects missing files", () => {
    expect(() =>
      validateSourceImage(null)
    ).toThrow("No file selected");
  });

  test("rejects empty images", () => {
    expect(() =>
      validateSourceImage(mockFile("photo.jpg", 0))
    ).toThrow("The selected file is empty or invalid");
  });

  test("accepts images at the source size limit", () => {
    expect(() =>
      validateSourceImage(
        mockFile("photo.jpg", MAX_SOURCE_IMAGE_SIZE)
      )
    ).not.toThrow();
  });

  test("rejects images exceeding the source size limit", () => {
    expect(() =>
      validateSourceImage(
        mockFile("photo.jpg", MAX_SOURCE_IMAGE_SIZE + 1)
      )
    ).toThrow(
      `Original image must not exceed ${formatFileSize(
        MAX_SOURCE_IMAGE_SIZE
      )}`
    );
  });

  test("uses the separate source image size limit", () => {
    expect(MAX_SOURCE_IMAGE_SIZE).toBeGreaterThan(
      MAX_FILE_SIZE
    );

    const file = mockFile(
      "photo.jpg",
      MAX_FILE_SIZE + 1
    );

    expect(() => validateFile(file)).toThrow();

    expect(() =>
      validateSourceImage(file)
    ).not.toThrow();
  });
});

/* -------------------- FILE NORMALISATION -------------------- */

describe("normalizeFile", () => {
  test("preserves files with the correct MIME type", () => {
    const file = createFile(
      "report.pdf",
      FILE_TYPES.pdf
    );

    expect(normalizeFile(file)).toBe(file);
  });

  test("corrects an incorrect MIME type", () => {
    const file = createFile(
      "report.pdf",
      "application/octet-stream"
    );

    const normalized = normalizeFile(file);

    expect(normalized).not.toBe(file);
    expect(normalized).toBeInstanceOf(File);
    expect(normalized.type).toBe(FILE_TYPES.pdf);
  });

  test("corrects a missing MIME type", () => {
    const file = createFile("photo.jpg");

    expect(normalizeFile(file).type).toBe(FILE_TYPES.jpg);
  });

  test("preserves the original filename", () => {
    const file = createFile("REPORT.PDF");

    expect(normalizeFile(file).name).toBe("REPORT.PDF");
  });

  test("preserves the last modified timestamp", () => {
    const file = createFile("report.pdf");

    expect(normalizeFile(file).lastModified).toBe(
      file.lastModified
    );
  });

  test("preserves the original file size", () => {
    const file = createFile("report.pdf");

    expect(normalizeFile(file).size).toBe(file.size);
  });

  test("preserves the original file contents", async () => {
    const content = "Original document contents";
    const file = createFile("notes.txt", "", content);

    const normalized = normalizeFile(file);

    const result = await new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);

      reader.readAsText(normalized);
    });

    expect(result).toBe(content);
  });

  test("does not mutate the original file", () => {
    const file = createFile("report.pdf", "text/plain");

    normalizeFile(file);

    expect(file.type).toBe("text/plain");
  });

  test("accepts previously validated information", () => {
    const file = createFile("photo.jpg");

    const info = validateSourceImage(file);

    expect(normalizeFile(file, info).type).toBe(
      FILE_TYPES.jpg
    );
  });

  test("rejects unsupported files without validation info", () => {
    const file = createFile("program.exe");

    expect(() =>
      normalizeFile(file)
    ).toThrow("Unsupported file format");
  });

  test("rejects empty files", () => {
    const file = createFile("report.pdf", "", "");

    expect(() =>
      normalizeFile(file)
    ).toThrow("The selected file is empty or invalid");
  });
});