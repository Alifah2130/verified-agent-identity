const fs = require("fs/promises");
const path = require("path");
const os = require("os");

let mockBaseDir = "";

jest.mock("../../../shared/storage/base", () => {
  const originalBase = jest.requireActual("../../../shared/storage/base");
  class PatchedFileStorage extends originalBase.FileStorage {
    constructor(filename) {
      super(filename, mockBaseDir);
    }
  }
  return { FileStorage: PatchedFileStorage };
});

const { KeysFileStorage } = require("../../../shared/storage/keys");

describe("KeysFileStorage", () => {
  let storage;

  beforeEach(async () => {
    mockBaseDir = await fs.mkdtemp(path.join(os.tmpdir(), "keys-test-"));
    storage = new KeysFileStorage("kms.json");
  });

  afterEach(async () => {
    await fs.rm(mockBaseDir, { recursive: true, force: true });
  });

  describe("importKey", () => {
    it("adds a new key entry", async () => {
      await storage.importKey({ alias: "key1", key: "0xprivate1" });
      const keys = await storage.list();
      expect(keys).toEqual([{ alias: "key1", key: "0xprivate1" }]);
    });

    it("updates existing key with same alias", async () => {
      await storage.importKey({ alias: "key1", key: "0xold" });
      await storage.importKey({ alias: "key1", key: "0xnew" });
      const keys = await storage.list();
      expect(keys).toHaveLength(1);
      expect(keys[0].key).toBe("0xnew");
    });

    it("stores multiple keys with different aliases", async () => {
      await storage.importKey({ alias: "key1", key: "0xaaa" });
      await storage.importKey({ alias: "key2", key: "0xbbb" });
      const keys = await storage.list();
      expect(keys).toHaveLength(2);
    });
  });

  describe("get", () => {
    it("returns the private key for a known alias", async () => {
      await storage.importKey({ alias: "mykey", key: "0xsecret" });
      const result = await storage.get({ alias: "mykey" });
      expect(result).toBe("0xsecret");
    });

    it("returns empty string for unknown alias", async () => {
      const result = await storage.get({ alias: "nonexistent" });
      expect(result).toBe("");
    });
  });

  describe("list", () => {
    it("returns empty array when no keys stored", async () => {
      const keys = await storage.list();
      expect(keys).toEqual([]);
    });

    it("returns all stored keys with alias and key fields", async () => {
      await storage.importKey({ alias: "a", key: "1" });
      await storage.importKey({ alias: "b", key: "2" });
      const keys = await storage.list();
      expect(keys).toEqual([
        { alias: "a", key: "1" },
        { alias: "b", key: "2" },
      ]);
    });
  });
});
