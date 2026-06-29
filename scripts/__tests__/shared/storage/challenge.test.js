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

const { ChallengeFileStorage } = require("../../../shared/storage/challenge");

describe("ChallengeFileStorage", () => {
  let storage;

  beforeEach(async () => {
    mockBaseDir = await fs.mkdtemp(path.join(os.tmpdir(), "challenge-test-"));
    storage = new ChallengeFileStorage("challenges.json");
  });

  afterEach(async () => {
    await fs.rm(mockBaseDir, { recursive: true, force: true });
  });

  describe("save", () => {
    it("saves a new challenge entry", async () => {
      await storage.save("did:test:1", "challenge123");
      const entry = await storage.find("did:test:1");
      expect(entry.did).toBe("did:test:1");
      expect(entry.challenge).toBe("challenge123");
      expect(entry.created_at).toBeDefined();
    });

    it("updates existing challenge for same DID", async () => {
      await storage.save("did:test:1", "old-challenge");
      await storage.save("did:test:1", "new-challenge");
      const entries = await storage.list();
      expect(entries).toHaveLength(1);
      expect(entries[0].challenge).toBe("new-challenge");
    });

    it("stores multiple challenges for different DIDs", async () => {
      await storage.save("did:test:1", "c1");
      await storage.save("did:test:2", "c2");
      const entries = await storage.list();
      expect(entries).toHaveLength(2);
    });
  });

  describe("find", () => {
    it("returns the entry for a known DID", async () => {
      await storage.save("did:test:1", "challenge-val");
      const entry = await storage.find("did:test:1");
      expect(entry.challenge).toBe("challenge-val");
    });

    it("returns undefined for unknown DID", async () => {
      const entry = await storage.find("did:test:unknown");
      expect(entry).toBeUndefined();
    });
  });

  describe("getChallenge", () => {
    it("returns the challenge string for a known DID", async () => {
      await storage.save("did:test:1", "the-challenge");
      const challenge = await storage.getChallenge("did:test:1");
      expect(challenge).toBe("the-challenge");
    });

    it("returns undefined for unknown DID", async () => {
      const challenge = await storage.getChallenge("did:test:nope");
      expect(challenge).toBeUndefined();
    });
  });

  describe("list", () => {
    it("returns empty array when no challenges", async () => {
      const entries = await storage.list();
      expect(entries).toEqual([]);
    });

    it("returns all stored challenges", async () => {
      await storage.save("did:1", "c1");
      await storage.save("did:2", "c2");
      const entries = await storage.list();
      expect(entries).toHaveLength(2);
    });
  });

  describe("delete", () => {
    it("removes an existing challenge and returns true", async () => {
      await storage.save("did:test:1", "c1");
      const result = await storage.delete("did:test:1");
      expect(result).toBe(true);
      const entries = await storage.list();
      expect(entries).toHaveLength(0);
    });

    it("returns false when DID not found", async () => {
      const result = await storage.delete("did:test:nonexistent");
      expect(result).toBe(false);
    });

    it("only removes the targeted entry", async () => {
      await storage.save("did:1", "c1");
      await storage.save("did:2", "c2");
      await storage.delete("did:1");
      const entries = await storage.list();
      expect(entries).toHaveLength(1);
      expect(entries[0].did).toBe("did:2");
    });
  });
});
