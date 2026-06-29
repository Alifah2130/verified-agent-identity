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

const { DidsFileStorage } = require("../../../shared/storage/did");

describe("DidsFileStorage", () => {
  let storage;

  beforeEach(async () => {
    mockBaseDir = await fs.mkdtemp(path.join(os.tmpdir(), "did-test-"));
    storage = new DidsFileStorage("defaultDid.json");
  });

  afterEach(async () => {
    await fs.rm(mockBaseDir, { recursive: true, force: true });
  });

  describe("save", () => {
    it("saves a new DID entry", async () => {
      await storage.save({
        did: "did:test:1",
        publicKeyHex: "0x04abc",
        isDefault: true,
      });
      const entries = await storage.list();
      expect(entries).toHaveLength(1);
      expect(entries[0]).toEqual({
        did: "did:test:1",
        publicKeyHex: "0x04abc",
        isDefault: true,
      });
    });

    it("updates existing DID entry", async () => {
      await storage.save({
        did: "did:test:1",
        publicKeyHex: "0x04old",
        isDefault: true,
      });
      await storage.save({
        did: "did:test:1",
        publicKeyHex: "0x04new",
        isDefault: true,
      });
      const entries = await storage.list();
      expect(entries).toHaveLength(1);
      expect(entries[0].publicKeyHex).toBe("0x04new");
    });

    it("unsets other defaults when saving a new default", async () => {
      await storage.save({
        did: "did:test:1",
        publicKeyHex: "0x01",
        isDefault: true,
      });
      await storage.save({
        did: "did:test:2",
        publicKeyHex: "0x02",
        isDefault: true,
      });
      const entries = await storage.list();
      expect(entries[0].isDefault).toBe(false);
      expect(entries[1].isDefault).toBe(true);
    });

    it("does not unset other defaults when isDefault is false", async () => {
      await storage.save({
        did: "did:test:1",
        publicKeyHex: "0x01",
        isDefault: true,
      });
      await storage.save({
        did: "did:test:2",
        publicKeyHex: "0x02",
        isDefault: false,
      });
      const entries = await storage.list();
      expect(entries[0].isDefault).toBe(true);
      expect(entries[1].isDefault).toBe(false);
    });
  });

  describe("find", () => {
    it("finds a DID by string", async () => {
      await storage.save({
        did: "did:test:1",
        publicKeyHex: "0x01",
        isDefault: false,
      });
      const entry = await storage.find("did:test:1");
      expect(entry.did).toBe("did:test:1");
    });

    it("returns undefined for unknown DID", async () => {
      const entry = await storage.find("did:test:unknown");
      expect(entry).toBeUndefined();
    });
  });

  describe("getDefault", () => {
    it("returns the default DID entry", async () => {
      await storage.save({
        did: "did:test:1",
        publicKeyHex: "0x01",
        isDefault: false,
      });
      await storage.save({
        did: "did:test:2",
        publicKeyHex: "0x02",
        isDefault: true,
      });
      const def = await storage.getDefault();
      expect(def.did).toBe("did:test:2");
    });

    it("returns undefined when no default exists", async () => {
      await storage.save({
        did: "did:test:1",
        publicKeyHex: "0x01",
        isDefault: false,
      });
      const def = await storage.getDefault();
      expect(def).toBeUndefined();
    });
  });

  describe("list", () => {
    it("returns empty array when no entries", async () => {
      const entries = await storage.list();
      expect(entries).toEqual([]);
    });

    it("returns all stored entries", async () => {
      await storage.save({
        did: "did:1",
        publicKeyHex: "0x01",
        isDefault: true,
      });
      await storage.save({
        did: "did:2",
        publicKeyHex: "0x02",
        isDefault: false,
      });
      const entries = await storage.list();
      expect(entries).toHaveLength(2);
    });
  });
});
