const fs = require("fs/promises");
const path = require("path");
const os = require("os");
const { FileStorage } = require("../../../shared/storage/base");

describe("FileStorage", () => {
  let tempDir;
  let storage;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "filestorage-test-"));
    storage = new FileStorage("test.json", tempDir);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  describe("ensureDirectory", () => {
    it("creates the directory if it does not exist", async () => {
      const nested = new FileStorage("deep/nested/test.json", tempDir);
      await nested.ensureDirectory();
      const stat = await fs.stat(path.join(tempDir, "deep", "nested"));
      expect(stat.isDirectory()).toBe(true);
    });

    it("does not throw if directory already exists", async () => {
      await storage.ensureDirectory();
      await expect(storage.ensureDirectory()).resolves.not.toThrow();
    });
  });

  describe("readFile", () => {
    it("returns empty array when file does not exist", async () => {
      const result = await storage.readFile();
      expect(result).toEqual([]);
    });

    it("reads and parses JSON data from file", async () => {
      const data = [{ id: 1, name: "test" }];
      await fs.writeFile(
        path.join(tempDir, "test.json"),
        JSON.stringify(data),
        "utf-8",
      );
      const result = await storage.readFile();
      expect(result).toEqual(data);
    });

    it("rethrows non-ENOENT errors", async () => {
      // Create a directory where the file should be, causing a read error
      await fs.mkdir(path.join(tempDir, "test.json"), { recursive: true });
      await expect(storage.readFile()).rejects.toThrow();
    });
  });

  describe("writeFile", () => {
    it("writes JSON data to file", async () => {
      const data = [{ id: 1, name: "test" }];
      await storage.writeFile(data);
      const content = await fs.readFile(
        path.join(tempDir, "test.json"),
        "utf-8",
      );
      expect(JSON.parse(content)).toEqual(data);
    });

    it("creates parent directories if they do not exist", async () => {
      const nested = new FileStorage("sub/dir/data.json", tempDir);
      await nested.writeFile([1, 2, 3]);
      const content = await fs.readFile(
        path.join(tempDir, "sub", "dir", "data.json"),
        "utf-8",
      );
      expect(JSON.parse(content)).toEqual([1, 2, 3]);
    });

    it("overwrites existing file content", async () => {
      await storage.writeFile([1]);
      await storage.writeFile([2, 3]);
      const result = await storage.readFile();
      expect(result).toEqual([2, 3]);
    });

    it("uses atomic write via temp file rename", async () => {
      await storage.writeFile([{ key: "value" }]);
      // Temp file should be cleaned up (renamed)
      const files = await fs.readdir(tempDir);
      expect(files).not.toContain("test.json.tmp");
      expect(files).toContain("test.json");
    });
  });
});
