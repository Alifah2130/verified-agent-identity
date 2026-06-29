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

const {
  IdentitiesFileStorage,
} = require("../../../shared/storage/identities");

describe("IdentitiesFileStorage", () => {
  let storage;

  beforeEach(async () => {
    mockBaseDir = await fs.mkdtemp(path.join(os.tmpdir(), "identities-test-"));
    storage = new IdentitiesFileStorage("identities.json");
  });

  afterEach(async () => {
    await fs.rm(mockBaseDir, { recursive: true, force: true });
  });

  describe("load", () => {
    it("returns empty array when no data exists", async () => {
      const result = await storage.load();
      expect(result).toEqual([]);
    });

    it("returns stored data", async () => {
      await storage.save("id1", { id: "id1", name: "test" });
      const result = await storage.load();
      expect(result).toEqual([{ id: "id1", name: "test" }]);
    });
  });

  describe("save", () => {
    it("adds a new item", async () => {
      await storage.save("id1", { id: "id1", value: "a" });
      const data = await storage.load();
      expect(data).toHaveLength(1);
      expect(data[0]).toEqual({ id: "id1", value: "a" });
    });

    it("updates existing item with same key", async () => {
      await storage.save("id1", { id: "id1", value: "old" });
      await storage.save("id1", { id: "id1", value: "new" });
      const data = await storage.load();
      expect(data).toHaveLength(1);
      expect(data[0].value).toBe("new");
    });

    it("uses custom keyName for matching", async () => {
      await storage.save("k1", { key: "k1", val: "a" }, "key");
      await storage.save("k1", { key: "k1", val: "b" }, "key");
      const data = await storage.load();
      expect(data).toHaveLength(1);
      expect(data[0].val).toBe("b");
    });

    it("stores multiple items with different keys", async () => {
      await storage.save("id1", { id: "id1" });
      await storage.save("id2", { id: "id2" });
      const data = await storage.load();
      expect(data).toHaveLength(2);
    });
  });

  describe("get", () => {
    it("returns item by key", async () => {
      await storage.save("id1", { id: "id1", name: "test" });
      const result = await storage.get("id1");
      expect(result).toEqual({ id: "id1", name: "test" });
    });

    it("returns undefined for missing key", async () => {
      const result = await storage.get("nonexistent");
      expect(result).toBeUndefined();
    });

    it("uses custom keyName for lookup", async () => {
      await storage.save("myalias", { alias: "myalias", data: 42 }, "alias");
      const result = await storage.get("myalias", "alias");
      expect(result).toEqual({ alias: "myalias", data: 42 });
    });
  });

  describe("delete", () => {
    it("removes an existing item", async () => {
      await storage.save("id1", { id: "id1" });
      await storage.delete("id1");
      const data = await storage.load();
      expect(data).toHaveLength(0);
    });

    it("throws when item not found", async () => {
      await expect(storage.delete("nonexistent")).rejects.toThrow(
        "Item with id=nonexistent not found",
      );
    });

    it("uses custom keyName for deletion", async () => {
      await storage.save("a1", { alias: "a1", data: 1 }, "alias");
      await storage.save("a2", { alias: "a2", data: 2 }, "alias");
      await storage.delete("a1", "alias");
      const data = await storage.load();
      expect(data).toHaveLength(1);
      expect(data[0].alias).toBe("a2");
    });
  });
});
